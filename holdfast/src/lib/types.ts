import type { ISODate } from "./dates";

/** Who the user is on this job. */
export type JobRole = "gc" | "sub";

export type PlanId = "starter" | "crew" | "pro";

export type MemberRole = "owner" | "admin" | "member";

/**
 * The signed-in person plus their company. In the database these are separate
 * tables (profiles, companies, company_members); the app reads them together.
 */
export interface Profile {
  id: string;
  email: string;
  company_id: string;
  role: MemberRole;
  /** Company setting: owners must use two-step login. */
  require_owner_mfa: boolean;
  company_name: string | null;
  full_name: string | null;
  phone: string | null;
  /** Extra address that gets a copy of email reminders, e.g. a bookkeeper. */
  cc_email: string | null;
  email_reminders: boolean;
  sms_reminders: boolean;
  /** Days before a deadline to send reminders, e.g. [7, 2, 0]. */
  reminder_days: number[];
  trial_ends_at: string; // ISO timestamp
  plan: PlanId | null;
  subscription_status: string | null; // Stripe status: trialing, active, past_due, canceled...
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  created_at: string;
}

export interface Job {
  id: string;
  company_id: string;
  name: string;
  /** The party that pays the user: the owner (if GC) or the general contractor (if sub). */
  payer_name: string | null;
  address: string | null;
  role: JobRole;
  contract_value: number;
  holdback_percent: number; // usually 10
  /** Date the contract (or subcontract's prime contract) was entered into. Drives annual holdback release. */
  contract_date: ISODate;
  /** Date the certificate of substantial performance was published, if any. */
  substantial_performance_date: ISODate | null;
  /** Date the contract was completed, abandoned or terminated, if known. */
  completion_date: ISODate | null;
  /** Subcontractors: last day you supplied services or materials. */
  last_supply_date: ISODate | null;
  /** Holdback already paid out to the user on this job. */
  holdback_received: number;
  archived: boolean;
  notes: string | null;
  created_at: string;
}

export interface Invoice {
  id: string;
  company_id: string;
  job_id: string;
  number: string | null;
  /** Full invoice amount before holdback, excluding HST. */
  amount: number;
  /** Date the payer received the proper invoice. */
  invoice_date: ISODate;
  paid_date: ISODate | null;
  paid_amount: number | null;
  created_at: string;
}

export interface NotificationLog {
  id: string;
  user_id: string;
  company_id: string;
  channel: "email" | "sms";
  to: string;
  subject: string | null;
  body: string;
  dedupe_key: string;
  /** sent, logged (no provider configured) or failed */
  status: "sent" | "logged" | "failed";
  error: string | null;
  created_at: string;
}
