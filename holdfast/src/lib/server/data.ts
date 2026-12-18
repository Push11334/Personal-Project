import "server-only";
import { todayInOntario } from "../dates";
import { computeDeadlines, openDeadlines, summarizeJob, type Deadline, type JobSummary } from "../deadlines";
import type { Invoice, Job } from "../types";
import type { Store } from "./store";

export interface JobView {
  job: Job;
  invoices: Invoice[];
  summary: JobSummary;
  deadlines: Deadline[];
  next: Deadline | null;
}

/** All jobs with their invoices, totals and deadlines worked out. */
export async function loadJobViews(store: Store, today = todayInOntario()): Promise<JobView[]> {
  const [jobs, invoices] = await Promise.all([store.listJobs(), store.listInvoices()]);
  return jobs.map((job) => {
    const mine = invoices.filter((i) => i.job_id === job.id);
    const deadlines = computeDeadlines(job, mine, today);
    return { job, invoices: mine, summary: summarizeJob(job, mine, today), deadlines, next: openDeadlines(deadlines)[0] ?? null };
  });
}

export function totals(views: JobView[]) {
  const active = views.filter((v) => !v.job.archived);
  const open = active.flatMap((v) => openDeadlines(v.deadlines)).sort((a, b) => a.date.localeCompare(b.date));
  return {
    owed: active.reduce((s, v) => s + v.summary.owed_to_you, 0),
    holdback: active.reduce((s, v) => s + v.summary.holdback_held, 0),
    overdue: active.reduce((s, v) => s + v.summary.overdue_amount, 0),
    open,
    thisWeek: open.filter((d) => d.status === "overdue" || d.status === "soon"),
  };
}
