import "server-only";
import { prettyDate, relativeDays, todayInOntario, type ISODate } from "../dates";
import { computeDeadlines, money, openDeadlines, type Deadline } from "../deadlines";
import { env, features } from "../env";
import { accessFor } from "../plans";
import type { Profile } from "../types";
import type { Store } from "./store";

type SendResult = { status: "sent" | "logged" | "failed"; error: string | null };

export async function sendEmail(to: string, subject: string, text: string, cc?: string | null): Promise<SendResult> {
  if (!features.email) {
    console.log(`[email not configured] to=${to} subject=${subject}\n${text}`);
    return { status: "logged", error: null };
  }
  try {
    const res = await fetch("https://api.postmarkapp.com/email", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "X-Postmark-Server-Token": env.postmarkToken,
      },
      body: JSON.stringify({
        From: env.emailFrom,
        To: to,
        Cc: cc || undefined,
        Subject: subject,
        TextBody: text,
        MessageStream: "outbound",
      }),
    });
    if (!res.ok) return { status: "failed", error: `Postmark ${res.status}: ${await res.text()}` };
    return { status: "sent", error: null };
  } catch (e) {
    return { status: "failed", error: String(e) };
  }
}

export async function sendSms(to: string, text: string): Promise<SendResult> {
  if (!features.sms) {
    console.log(`[sms not configured] to=${to}\n${text}`);
    return { status: "logged", error: null };
  }
  try {
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${env.twilioSid}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: "Basic " + Buffer.from(`${env.twilioSid}:${env.twilioToken}`).toString("base64"),
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ To: to, From: env.twilioFrom, Body: text }),
    });
    if (!res.ok) return { status: "failed", error: `Twilio ${res.status}: ${await res.text()}` };
    return { status: "sent", error: null };
  } catch (e) {
    return { status: "failed", error: String(e) };
  }
}

/** Which open deadlines should trigger a reminder today, and the dedupe key for each. */
export function dueReminders(deadlines: Deadline[], reminderDays: number[]): { d: Deadline; key: string }[] {
  const days = new Set(reminderDays);
  const out: { d: Deadline; key: string }[] = [];
  for (const d of openDeadlines(deadlines)) {
    if (d.status === "overdue") {
      // One "overdue" alert per deadline, then it stays on the dashboard.
      out.push({ d, key: `${d.job_id}:${d.key}:overdue` });
    } else if (days.has(d.days_until)) {
      out.push({ d, key: `${d.job_id}:${d.key}:${d.days_until}` });
    }
  }
  return out;
}

function line(d: Deadline) {
  const when = d.status === "overdue" ? `OVERDUE since ${prettyDate(d.date, false)}` : `${relativeDays(d.days_until)} (${prettyDate(d.date, false)})`;
  const amt = d.amount ? `, ${money(d.amount)}` : "";
  return `${d.job_name}: ${d.title}${amt}. ${when}.`;
}

export interface ReminderRun {
  items: number;
  email: SendResult | null;
  sms: SendResult | null;
}

/** Send today's reminders for one user. Safe to run more than once a day. */
export async function runRemindersFor(store: Store, profile: Profile, today: ISODate = todayInOntario()): Promise<ReminderRun> {
  const result: ReminderRun = { items: 0, email: null, sms: null };
  if (!accessFor(profile).remindersOn) return result;

  const [jobs, invoices] = await Promise.all([store.listJobs(), store.listInvoices()]);
  const all: Deadline[] = [];
  for (const job of jobs.filter((j) => !j.archived)) {
    all.push(...computeDeadlines(job, invoices.filter((i) => i.job_id === job.id), today));
  }
  const due = dueReminders(all, profile.reminder_days?.length ? profile.reminder_days : [7, 2, 0]);

  const channels: { channel: "email" | "sms"; to: string }[] = [];
  if (profile.email_reminders && profile.email) channels.push({ channel: "email", to: profile.email });
  if (profile.sms_reminders && profile.phone) channels.push({ channel: "sms", to: profile.phone });

  for (const { channel, to } of channels) {
    const fresh: typeof due = [];
    for (const item of due) {
      if (!(await store.hasNotification(`${channel}:${item.key}`))) fresh.push(item);
    }
    if (fresh.length === 0) continue;
    result.items = Math.max(result.items, fresh.length);

    const lines = fresh.map((f) => line(f.d));
    let send: SendResult;
    let subject: string | null = null;
    if (channel === "email") {
      subject =
        fresh.length === 1 ? `TrowelPay: ${fresh[0].d.title}` : `TrowelPay: ${fresh.length} payment and holdback deadlines coming up`;
      const body = [
        `Hi ${profile.full_name || "there"},`,
        "",
        "Here's what's coming up on your jobs:",
        "",
        ...lines.map((l) => `- ${l}`),
        "",
        `See every deadline: ${env.appUrl}/deadlines`,
        "",
        "Deadlines are estimates under Ontario's Construction Act and are not legal advice. Check anything important, especially lien deadlines, with a construction lawyer.",
        `Change reminder settings: ${env.appUrl}/settings`,
      ].join("\n");
      send = await sendEmail(to, subject, body, profile.cc_email);
      result.email = send;
    } else {
      const head = fresh.length === 1 ? lines[0] : `${fresh.length} deadlines: ${lines.slice(0, 2).join(" ")}${fresh.length > 2 ? " ..." : ""}`;
      send = await sendSms(to, `TrowelPay: ${head} ${env.appUrl}/deadlines Reply STOP to opt out.`);
      result.sms = send;
    }
    for (const item of fresh) {
      await store.logNotification({
        channel,
        to,
        subject,
        body: line(item.d),
        dedupe_key: `${channel}:${item.key}`,
        status: send.status,
        error: send.error,
      });
    }
  }
  return result;
}

export async function sendTestReminder(store: Store, profile: Profile) {
  const stamp = new Date().toISOString();
  const out: SendResult[] = [];
  if (profile.email) {
    const r = await sendEmail(
      profile.email,
      "TrowelPay test reminder",
      "This is a test reminder from TrowelPay. Your real reminders will look like this, listing each deadline coming up on your jobs.",
      profile.cc_email,
    );
    await store.logNotification({ channel: "email", to: profile.email, subject: "TrowelPay test reminder", body: "Test reminder", dedupe_key: `test:${stamp}:email`, status: r.status, error: r.error });
    out.push(r);
  }
  if (profile.phone) {
    const r = await sendSms(profile.phone, "TrowelPay: this is a test reminder. Reply STOP to opt out.");
    await store.logNotification({ channel: "sms", to: profile.phone, subject: null, body: "Test reminder", dedupe_key: `test:${stamp}:sms`, status: r.status, error: r.error });
    out.push(r);
  }
  return out;
}
