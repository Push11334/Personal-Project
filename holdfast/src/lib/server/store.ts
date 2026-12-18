import "server-only";
import { promises as fs } from "fs";
import path from "path";
import { randomUUID } from "crypto";
import { gunzipSync, gzipSync } from "zlib";
import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import { env } from "../env";
import { TRIAL_DAYS } from "../plans";
import type { Invoice, Job, NotificationLog, Profile } from "../types";

export type JobInput = Omit<Job, "id" | "user_id" | "created_at">;
export type InvoiceInput = Omit<Invoice, "id" | "user_id" | "created_at">;
export type NotificationInput = Omit<NotificationLog, "id" | "user_id" | "created_at">;

/** Everything Holdfast reads and writes for one user. */
export interface Store {
  userId: string;
  getProfile(): Promise<Profile | null>;
  updateProfile(patch: Partial<Profile>): Promise<void>;
  listJobs(): Promise<Job[]>;
  getJob(id: string): Promise<Job | null>;
  createJob(input: JobInput): Promise<Job>;
  updateJob(id: string, patch: Partial<JobInput>): Promise<void>;
  deleteJob(id: string): Promise<void>;
  listInvoices(jobId?: string): Promise<Invoice[]>;
  createInvoice(input: InvoiceInput): Promise<Invoice>;
  updateInvoice(id: string, patch: Partial<InvoiceInput>): Promise<void>;
  deleteInvoice(id: string): Promise<void>;
  listNotifications(limit?: number): Promise<NotificationLog[]>;
  hasNotification(dedupeKey: string): Promise<boolean>;
  logNotification(input: NotificationInput): Promise<void>;
}

// ---------------------------------------------------------------- Supabase

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const toJob = (r: Job): Job => ({
  ...r,
  contract_value: Number(r.contract_value),
  holdback_percent: Number(r.holdback_percent),
  holdback_received: Number(r.holdback_received),
});
const toInvoice = (r: Invoice): Invoice => ({ ...r, amount: Number(r.amount), paid_amount: num(r.paid_amount) });

export function supabaseStore(db: SupabaseClient, userId: string): Store {
  return {
    userId,
    async getProfile() {
      return check(await db.from("profiles").select("*").eq("id", userId).maybeSingle()) as Profile | null;
    },
    async updateProfile(patch) {
      const { id: _id, created_at: _c, ...rest } = patch;
      void _id;
      void _c;
      check(await db.from("profiles").update(rest).eq("id", userId));
    },
    async listJobs() {
      return (check(await db.from("jobs").select("*").eq("user_id", userId).order("created_at", { ascending: false })) as Job[]).map(toJob);
    },
    async getJob(id) {
      const row = check(await db.from("jobs").select("*").eq("user_id", userId).eq("id", id).maybeSingle()) as Job | null;
      return row ? toJob(row) : null;
    },
    async createJob(input) {
      return toJob(check(await db.from("jobs").insert({ ...input, user_id: userId }).select().single()) as Job);
    },
    async updateJob(id, patch) {
      check(await db.from("jobs").update(patch).eq("user_id", userId).eq("id", id));
    },
    async deleteJob(id) {
      check(await db.from("jobs").delete().eq("user_id", userId).eq("id", id));
    },
    async listInvoices(jobId) {
      let q = db.from("invoices").select("*").eq("user_id", userId);
      if (jobId) q = q.eq("job_id", jobId);
      return (check(await q.order("invoice_date", { ascending: true })) as Invoice[]).map(toInvoice);
    },
    async createInvoice(input) {
      return toInvoice(check(await db.from("invoices").insert({ ...input, user_id: userId }).select().single()) as Invoice);
    },
    async updateInvoice(id, patch) {
      check(await db.from("invoices").update(patch).eq("user_id", userId).eq("id", id));
    },
    async deleteInvoice(id) {
      check(await db.from("invoices").delete().eq("user_id", userId).eq("id", id));
    },
    async listNotifications(limit = 30) {
      return check(
        await db.from("notifications").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(limit),
      ) as NotificationLog[];
    },
    async hasNotification(dedupeKey) {
      const rows = check(
        await db.from("notifications").select("id").eq("user_id", userId).eq("dedupe_key", dedupeKey).neq("status", "failed").limit(1),
      ) as { id: string }[];
      return rows.length > 0;
    },
    async logNotification(input) {
      check(await db.from("notifications").insert({ ...input, user_id: userId }));
    },
  };
}

// ---------------------------------------------------------------- Demo (local file)

export const DEMO_USER_ID = "00000000-0000-4000-8000-000000000000";

interface DemoData {
  profile: Profile;
  jobs: Job[];
  invoices: Invoice[];
  notifications: NotificationLog[];
}

function demoFile() {
  return path.join(env.demoDataDir || path.join(process.cwd(), ".data"), "demo.json");
}

// On a hosted preview (Vercel) there is no lasting disk, so each visitor's demo data
// is kept in their own browser, compressed into a few cookies.
const useCookies = !!process.env.VERCEL || process.env.DEMO_STORAGE === "cookie";
const COOKIE = "hf_demo";
const CHUNK = 3500;
const MAX_CHUNKS = 8;

let writeChain: Promise<unknown> = Promise.resolve();

async function readDemo(): Promise<DemoData> {
  if (useCookies) {
    const jar = await cookies();
    const parts: string[] = [];
    for (let i = 0; i < MAX_CHUNKS; i++) {
      const v = jar.get(`${COOKIE}_${i}`)?.value;
      if (!v) break;
      parts.push(v);
    }
    if (parts.length) {
      try {
        return JSON.parse(gunzipSync(Buffer.from(parts.join(""), "base64url")).toString("utf8")) as DemoData;
      } catch {
        // Fall through to fresh sample data.
      }
    }
    return seedDemo();
  }
  try {
    return JSON.parse(await fs.readFile(demoFile(), "utf8")) as DemoData;
  } catch {
    const data = seedDemo();
    await saveDemo(data);
    return data;
  }
}

async function saveDemo(data: DemoData) {
  if (useCookies) {
    data.notifications = data.notifications.slice(-40);
    const packed = gzipSync(JSON.stringify(data)).toString("base64url");
    const jar = await cookies();
    const opts = { httpOnly: true, sameSite: "lax" as const, secure: true, path: "/", maxAge: 60 * 60 * 24 * 60 };
    for (let i = 0; i < MAX_CHUNKS; i++) {
      const part = packed.slice(i * CHUNK, (i + 1) * CHUNK);
      if (part) jar.set(`${COOKIE}_${i}`, part, opts);
      else if (jar.get(`${COOKIE}_${i}`)) jar.delete(`${COOKIE}_${i}`);
    }
    return;
  }
  const file = demoFile();
  writeChain = writeChain.then(async () => {
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, JSON.stringify(data, null, 2));
  });
  await writeChain;
}

async function mutate<T>(fn: (d: DemoData) => T): Promise<T> {
  const data = await readDemo();
  const out = fn(data);
  await saveDemo(data);
  return out;
}

export function demoStore(): Store {
  const userId = DEMO_USER_ID;
  return {
    userId,
    async getProfile() {
      return (await readDemo()).profile;
    },
    async updateProfile(patch) {
      await mutate((d) => {
        d.profile = { ...d.profile, ...patch, id: d.profile.id };
      });
    },
    async listJobs() {
      return (await readDemo()).jobs.slice().sort((a, b) => b.created_at.localeCompare(a.created_at));
    },
    async getJob(id) {
      return (await readDemo()).jobs.find((j) => j.id === id) ?? null;
    },
    async createJob(input) {
      return mutate((d) => {
        const job: Job = { ...input, id: randomUUID(), user_id: userId, created_at: new Date().toISOString() };
        d.jobs.push(job);
        return job;
      });
    },
    async updateJob(id, patch) {
      await mutate((d) => {
        d.jobs = d.jobs.map((j) => (j.id === id ? { ...j, ...patch } : j));
      });
    },
    async deleteJob(id) {
      await mutate((d) => {
        d.jobs = d.jobs.filter((j) => j.id !== id);
        d.invoices = d.invoices.filter((i) => i.job_id !== id);
      });
    },
    async listInvoices(jobId) {
      return (await readDemo()).invoices
        .filter((i) => !jobId || i.job_id === jobId)
        .sort((a, b) => a.invoice_date.localeCompare(b.invoice_date));
    },
    async createInvoice(input) {
      return mutate((d) => {
        const inv: Invoice = { ...input, id: randomUUID(), user_id: userId, created_at: new Date().toISOString() };
        d.invoices.push(inv);
        return inv;
      });
    },
    async updateInvoice(id, patch) {
      await mutate((d) => {
        d.invoices = d.invoices.map((i) => (i.id === id ? { ...i, ...patch } : i));
      });
    },
    async deleteInvoice(id) {
      await mutate((d) => {
        d.invoices = d.invoices.filter((i) => i.id !== id);
      });
    },
    async listNotifications(limit = 30) {
      return (await readDemo()).notifications
        .slice()
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .slice(0, limit);
    },
    async hasNotification(key) {
      return (await readDemo()).notifications.some((n) => n.dedupe_key === key && n.status !== "failed");
    },
    async logNotification(input) {
      await mutate((d) => {
        d.notifications.push({ ...input, id: randomUUID(), user_id: userId, created_at: new Date().toISOString() });
      });
    },
  };
}

/** Sample data so the demo shows something useful straight away. Dates are relative to today. */
function seedDemo(): DemoData {
  const now = new Date();
  const iso = (offsetDays: number) => {
    const d = new Date(now.getTime() + offsetDays * 86400000);
    return d.toISOString().slice(0, 10);
  };
  const created = now.toISOString();
  const job = (id: string, j: Partial<Job>): Job => ({
    id,
    user_id: DEMO_USER_ID,
    name: "",
    payer_name: null,
    address: null,
    role: "sub",
    contract_value: 0,
    holdback_percent: 10,
    contract_date: iso(-200),
    substantial_performance_date: null,
    completion_date: null,
    last_supply_date: null,
    holdback_received: 0,
    archived: false,
    notes: null,
    created_at: created,
    ...j,
  });
  const inv = (id: string, job_id: string, number: string, amount: number, dateOffset: number, paidOffset?: number): Invoice => ({
    id,
    job_id,
    user_id: DEMO_USER_ID,
    number,
    amount,
    invoice_date: iso(dateOffset),
    paid_date: paidOffset === undefined ? null : iso(paidOffset),
    paid_amount: paidOffset === undefined ? null : Math.round(amount * 0.9 * 100) / 100,
    created_at: created,
  });
  const jobs = [
    job("demo-job-1", {
      name: "Lakeview Plaza, electrical rough-in",
      payer_name: "Northshore Builders",
      address: "Lakeview Plaza, Ajax ON",
      contract_value: 186000,
      contract_date: iso(-380),
    }),
    job("demo-job-2", {
      name: "Ajax townhomes, phase 2",
      payer_name: "Brightview Homes",
      contract_value: 240000,
      contract_date: iso(-150),
      last_supply_date: iso(-20),
    }),
    job("demo-job-3", {
      name: "Oshawa medical office",
      payer_name: "Durham Health Properties",
      role: "gc",
      contract_value: 620000,
      contract_date: iso(-90),
    }),
  ];
  const invoices = [
    inv("demo-inv-1", "demo-job-1", "LP-14", 48000, -300, -262),
    inv("demo-inv-2", "demo-job-1", "LP-15", 52000, -200, -165),
    inv("demo-inv-3", "demo-job-1", "LP-16", 24000, -30),
    inv("demo-inv-4", "demo-job-2", "AT-07", 61000, -110, -76),
    inv("demo-inv-5", "demo-job-2", "AT-08", 24166, -44),
    inv("demo-inv-6", "demo-job-3", "OMO-2", 135000, -40, -15),
    inv("demo-inv-7", "demo-job-3", "OMO-3", 98000, -9),
  ];
  const profile: Profile = {
    id: DEMO_USER_ID,
    email: "you@example.com",
    company_name: "Sample Electric Ltd.",
    full_name: "Demo User",
    phone: null,
    cc_email: null,
    email_reminders: true,
    sms_reminders: true,
    reminder_days: [7, 2, 0],
    trial_ends_at: new Date(now.getTime() + TRIAL_DAYS * 86400000).toISOString(),
    plan: null,
    subscription_status: null,
    stripe_customer_id: null,
    stripe_subscription_id: null,
    created_at: created,
  };
  return { profile, jobs, invoices, notifications: [] };
}

export async function resetDemo() {
  await saveDemo(seedDemo());
}
