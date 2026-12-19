"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { env, isDemo } from "@/lib/env";
import { runRemindersFor, sendTestReminder } from "@/lib/server/reminders";
import * as mfa from "@/lib/server/mfa";
import { getStore, requireSession } from "@/lib/server/session";
import { resetDemo, type JobInput } from "@/lib/server/store";
import { userClient } from "@/lib/server/supabase";
import type { JobRole } from "@/lib/types";

export type FormState = { error?: string; ok?: string } | undefined;

// ---------------------------------------------------------------- helpers

function str(form: FormData, key: string): string {
  return String(form.get(key) ?? "").trim();
}
function optStr(form: FormData, key: string): string | null {
  return str(form, key) || null;
}
function amount(form: FormData, key: string): number | null {
  const raw = str(form, key).replace(/[$,\s]/g, "");
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : NaN;
}
function date(form: FormData, key: string): string | null {
  const v = str(form, key);
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}

async function editableSession() {
  const s = await requireSession();
  if (!s.access.canEdit) redirect("/billing?expired=1");
  return s;
}

function readJob(form: FormData): JobInput | string {
  const name = str(form, "name");
  if (!name) return "Give the job a name.";
  const role = (str(form, "role") === "gc" ? "gc" : "sub") as JobRole;
  const contract_date = date(form, "contract_date");
  if (!contract_date) return "Enter the contract date.";
  const contract_value = amount(form, "contract_value");
  if (contract_value === null || Number.isNaN(contract_value)) return "Enter the contract value as a number.";
  const holdback = amount(form, "holdback_percent");
  if (holdback === null || Number.isNaN(holdback) || holdback > 100) return "Holdback should be a percentage, usually 10.";
  const received = amount(form, "holdback_received") ?? 0;
  if (Number.isNaN(received)) return "Holdback received should be a number.";
  return {
    name,
    role,
    payer_name: optStr(form, "payer_name"),
    address: optStr(form, "address"),
    contract_value,
    holdback_percent: holdback,
    contract_date,
    substantial_performance_date: date(form, "substantial_performance_date"),
    completion_date: date(form, "completion_date"),
    last_supply_date: role === "sub" ? date(form, "last_supply_date") : null,
    holdback_received: received,
    archived: form.get("archived") === "on",
    notes: optStr(form, "notes"),
  };
}

// ---------------------------------------------------------------- jobs

export async function createJob(_: FormState, form: FormData): Promise<FormState> {
  const { store, access } = await editableSession();
  const input = readJob(form);
  if (typeof input === "string") return { error: input };
  if (access.maxJobs !== null) {
    const active = (await store.listJobs()).filter((j) => !j.archived).length;
    if (active >= access.maxJobs) {
      return { error: `Your ${access.planName} plan covers ${access.maxJobs} active jobs. Archive a finished job or change plan.` };
    }
  }
  const job = await store.createJob(input);
  revalidatePath("/", "layout");
  redirect(`/jobs/${job.id}?new=1`);
}

export async function updateJob(jobId: string, _: FormState, form: FormData): Promise<FormState> {
  const { store } = await editableSession();
  const input = readJob(form);
  if (typeof input === "string") return { error: input };
  await store.updateJob(jobId, input);
  revalidatePath("/", "layout");
  redirect(`/jobs/${jobId}`);
}

export async function deleteJob(jobId: string) {
  const { store } = await editableSession();
  await store.deleteJob(jobId);
  revalidatePath("/", "layout");
  redirect("/jobs");
}

// ---------------------------------------------------------------- invoices

export async function addInvoice(jobId: string, _: FormState, form: FormData): Promise<FormState> {
  const { store } = await editableSession();
  const amt = amount(form, "amount");
  if (amt === null || Number.isNaN(amt) || amt <= 0) return { error: "Enter the invoice amount." };
  const invoice_date = date(form, "invoice_date");
  if (!invoice_date) return { error: "Enter the date your payer received the invoice." };
  const paid_date = date(form, "paid_date");
  const paid_amount = amount(form, "paid_amount");
  if (Number.isNaN(paid_amount)) return { error: "Amount paid should be a number." };
  await store.createInvoice({
    job_id: jobId,
    number: optStr(form, "number"),
    amount: amt,
    invoice_date,
    paid_date,
    paid_amount: paid_date ? paid_amount : null,
  });
  revalidatePath("/", "layout");
  return { ok: "Invoice added." };
}

export async function markPaid(invoiceId: string, _: FormState, form: FormData): Promise<FormState> {
  const { store } = await editableSession();
  const paid_date = date(form, "paid_date");
  if (!paid_date) return { error: "Pick the date you were paid." };
  const paid_amount = amount(form, "paid_amount");
  if (Number.isNaN(paid_amount)) return { error: "Amount paid should be a number." };
  await store.updateInvoice(invoiceId, { paid_date, paid_amount });
  revalidatePath("/", "layout");
  return { ok: "Marked paid." };
}

export async function markUnpaid(invoiceId: string) {
  const { store } = await editableSession();
  await store.updateInvoice(invoiceId, { paid_date: null, paid_amount: null });
  revalidatePath("/", "layout");
}

export async function deleteInvoice(invoiceId: string) {
  const { store } = await editableSession();
  await store.deleteInvoice(invoiceId);
  revalidatePath("/", "layout");
}

// ---------------------------------------------------------------- settings and reminders

export async function updateSettings(_: FormState, form: FormData): Promise<FormState> {
  const { store, profile } = await requireSession();
  const phone = str(form, "phone").replace(/[^\d+]/g, "");
  let e164: string | null = null;
  if (phone) {
    const digits = phone.replace(/\D/g, "");
    if (digits.length === 10) e164 = `+1${digits}`;
    else if (digits.length === 11 && digits.startsWith("1")) e164 = `+${digits}`;
    else return { error: "Enter a 10-digit Canadian mobile number, like 905 555 0142." };
  }
  const days = form
    .getAll("reminder_days")
    .map((d) => Number(d))
    .filter((d) => Number.isInteger(d) && d >= 0 && d <= 60)
    .sort((a, b) => b - a);
  const sms = form.get("sms_reminders") === "on";
  if (sms && !e164) return { error: "Add a mobile number to get text reminders." };
  const companyName = optStr(form, "company_name");
  await store.updateProfile({
    company_name: profile.role === "owner" && companyName !== profile.company_name ? companyName : undefined,
    full_name: optStr(form, "full_name"),
    phone: e164,
    cc_email: optStr(form, "cc_email"),
    email_reminders: form.get("email_reminders") === "on",
    sms_reminders: sms,
    reminder_days: days.length ? days : [7, 2, 0],
  });
  revalidatePath("/", "layout");
  return { ok: "Settings saved." };
}

export async function sendTest(): Promise<FormState> {
  const { store, profile } = await requireSession();
  const res = await sendTestReminder(store, profile);
  revalidatePath("/settings");
  if (res.length === 0) return { error: "Add an email or phone number first." };
  if (res.some((r) => r.status === "failed")) return { error: res.find((r) => r.error)?.error || "Sending failed." };
  if (res.every((r) => r.status === "logged")) return { ok: "Email and text aren't connected yet, so the test was logged below instead of sent." };
  return { ok: "Test reminder sent." };
}

export async function runRemindersNow(): Promise<FormState> {
  const { store, profile } = await requireSession();
  const run = await runRemindersFor(store, profile);
  revalidatePath("/settings");
  if (run.items === 0) return { ok: "Nothing new to remind you about today." };
  return { ok: `Reminders done for ${run.items} deadline${run.items === 1 ? "" : "s"}.` };
}

export async function resetDemoData() {
  if (!isDemo) return;
  await resetDemo();
  revalidatePath("/", "layout");
  redirect("/dashboard");
}

// ---------------------------------------------------------------- auth

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  if (isDemo) redirect("/dashboard");
  const db = await userClient();
  const { error } = await db.auth.signInWithPassword({ email: str(form, "email"), password: str(form, "password") });
  if (error) return { error: error.message };
  redirect("/dashboard");
}

export async function signUp(_: FormState, form: FormData): Promise<FormState> {
  if (isDemo) redirect("/dashboard");
  const password = str(form, "password");
  if (password.length < 8) return { error: "Use a password of at least 8 characters." };
  const db = await userClient();
  const { data, error } = await db.auth.signUp({
    email: str(form, "email"),
    password,
    options: {
      emailRedirectTo: `${env.appUrl}/auth/callback`,
      data: { company_name: str(form, "company_name"), full_name: str(form, "full_name") },
    },
  });
  if (error) return { error: error.message };
  if (!data.session) return { ok: "Check your email for a link to confirm your account, then sign in." };
  redirect("/dashboard?welcome=1");
}

export async function resetPassword(_: FormState, form: FormData): Promise<FormState> {
  if (isDemo) return { ok: "Demo mode has no passwords." };
  const db = await userClient();
  const { error } = await db.auth.resetPasswordForEmail(str(form, "email"), {
    redirectTo: `${env.appUrl}/auth/callback?next=/settings/password`,
  });
  if (error) return { error: error.message };
  return { ok: "If that email has an account, a reset link is on its way." };
}

export async function updatePassword(_: FormState, form: FormData): Promise<FormState> {
  if (isDemo) return { ok: "Demo mode has no passwords." };
  const password = str(form, "password");
  if (password.length < 8) return { error: "Use a password of at least 8 characters." };
  const db = await userClient();
  const { error } = await db.auth.updateUser({ password });
  if (error) return { error: error.message };
  return { ok: "Password updated." };
}

export async function signOut() {
  if (!isDemo) {
    const db = await userClient();
    await db.auth.signOut();
  }
  redirect("/login");
}

// ---------------------------------------------------------------- two-step login

export type MfaSetupState = { error?: string; ok?: string; factorId?: string; qr?: string; secret?: string } | undefined;

export async function startMfaSetup(): Promise<MfaSetupState> {
  const { profile } = await requireSession(true);
  try {
    const setup = await mfa.startSetup(profile);
    return { ...setup };
  } catch (e) {
    return { error: String(e instanceof Error ? e.message : e) };
  }
}

export async function confirmMfaSetup(_: FormState, form: FormData): Promise<FormState> {
  await requireSession(true);
  const err = await mfa.finishSetup(str(form, "factorId"), str(form, "code"));
  if (err) return { error: err };
  revalidatePath("/", "layout");
  redirect("/settings/security?done=1");
}

export async function verifyMfaSignIn(_: FormState, form: FormData): Promise<FormState> {
  const store = await getStore();
  if (!store) redirect("/login");
  const err = await mfa.verifySignIn(str(form, "code"));
  if (err) return { error: err };
  redirect("/dashboard");
}

export async function disableMfa(_: FormState, form: FormData): Promise<FormState> {
  const { profile } = await requireSession(true);
  const err = await mfa.disable(profile, str(form, "code"));
  if (err) return { error: err };
  revalidatePath("/", "layout");
  redirect("/settings/security?off=1");
}

export async function lockApp() {
  await mfa.lockDemo();
  redirect("/mfa");
}
