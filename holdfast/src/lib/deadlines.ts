/**
 * The TrowelPay deadline engine.
 *
 * Works out payment, holdback, lien and adjudication deadlines for a job under
 * Ontario's Construction Act (as amended January 1, 2026).
 *
 * IMPORTANT: these rules are a plain-language simplification written by a
 * non-lawyer and have NOT been reviewed by a construction lawyer yet. Every
 * rule is listed in RULES below so a lawyer can check them one by one.
 * Pure functions only: no I/O, so it is easy to test (see deadlines.test.ts).
 */
import { addDays, addYears, daysBetween, minDate, prettyDate, type ISODate } from "./dates";
import type { Invoice, Job } from "./types";

export const RULES_REVIEWED_BY_LAWYER = false;

/** Day counts used by the engine, in one place so a lawyer can check them. */
export const DAYS = {
  deficiencyNotice: 7, // owner must flag a deficient invoice within 7 days or it is deemed proper
  ownerNonPaymentNotice: 14, // owner's notice of non-payment, from receipt of proper invoice
  ownerPays: 28, // owner pays contractor, from receipt of proper invoice
  contractorPaysSub: 7, // contractor pays sub, from receiving owner's payment
  contractorNoticeToSub: 35, // contractor's notice of non-payment to sub, from giving owner the proper invoice
  annualNoticePublish: 14, // owner publishes annual holdback notice, after each contract anniversary
  annualPayLatest: 74, // owner pays annual holdback 60 to 74 days after notice
  holdbackFlowDown: 14, // contractor pays subs their holdback, after receiving it
  lienPreserve: 60, // preserve a lien, after the trigger (substantial performance, completion, last supply)
  lienPerfect: 90, // perfect a preserved lien, after the last day it could have been preserved
  holdbackAfterLiensExpire: 14, // owner pays holdback after lien period expires (s. 31 as amended)
  adjudicationWindow: 90, // start adjudication, after completion / abandonment / termination / last supply
} as const;

export const ANNUAL_RELEASE_START: ISODate = "2026-01-01";
export const PROMPT_PAYMENT_START: ISODate = "2018-07-01";

export interface RuleInfo {
  id: string;
  title: string;
  summary: string;
  source: string;
}

export const RULES: RuleInfo[] = [
  {
    id: "proper-invoice",
    title: "Proper invoice deficiency notice",
    summary: `An invoice is deemed proper unless the owner gives written notice of what is wrong within ${DAYS.deficiencyNotice} days of receiving it.`,
    source: "Construction Act s. 6.2 (as amended Jan 1, 2026)",
  },
  {
    id: "owner-pays",
    title: "Owner pays the contractor",
    summary: `The owner must pay a proper invoice within ${DAYS.ownerPays} days of receiving it, unless it gives a notice of non-payment within ${DAYS.ownerNonPaymentNotice} days.`,
    source: "Construction Act s. 6.4",
  },
  {
    id: "contractor-pays-sub",
    title: "Contractor pays its subcontractors",
    summary: `A contractor must pay its subs within ${DAYS.contractorPaysSub} days of being paid by the owner. If the owner does not pay, the contractor must give subs a notice of non-payment within ${DAYS.contractorNoticeToSub} days of giving the owner its proper invoice. For subs, TrowelPay assumes your invoice went into the GC's proper invoice the same day, so it estimates your payment by day ${DAYS.contractorNoticeToSub}.`,
    source: "Construction Act s. 6.5",
  },
  {
    id: "annual-holdback",
    title: "Annual holdback release",
    summary: `For contracts entered on or after Jan 1, 2026, the owner publishes a notice within ${DAYS.annualNoticePublish} days after each contract anniversary and pays the year's holdback 60 to ${DAYS.annualPayLatest} days after the notice. Contracts entered before 2026 start at the second anniversary after Jan 1, 2026. Each tier then pays down within ${DAYS.holdbackFlowDown} days.`,
    source: "Construction Act s. 26.1 (as amended Jan 1, 2026)",
  },
  {
    id: "lien",
    title: "Lien preservation and perfection",
    summary: `A lien must be preserved (registered) within ${DAYS.lienPreserve} days of the earliest of: publication of the certificate of substantial performance, completion/abandonment/termination, or (subs) your last day of supply. A preserved lien must be perfected within ${DAYS.lienPerfect} days after the last day it could have been preserved.`,
    source: "Construction Act ss. 31 and 36",
  },
  {
    id: "final-holdback",
    title: "Holdback after liens expire",
    summary: `Once the lien period expires, the owner pays the remaining holdback within ${DAYS.holdbackAfterLiensExpire} days, and each tier pays down within a further ${DAYS.holdbackFlowDown} days.`,
    source: "Construction Act ss. 26.1 and 31 (as amended)",
  },
  {
    id: "adjudication",
    title: "Adjudication window",
    summary: `A party can start adjudication up to ${DAYS.adjudicationWindow} days after completion, abandonment or termination (for subs, also last supply).`,
    source: "Construction Act s. 13.5 (as amended Jan 1, 2026)",
  },
];

export type DeadlineKind = "payment" | "notice" | "holdback" | "lien" | "adjudication";
export type DeadlineStatus = "done" | "overdue" | "passed" | "soon" | "upcoming";

export interface Deadline {
  key: string; // stable id, used to avoid sending the same reminder twice
  job_id: string;
  job_name: string;
  invoice_id?: string;
  date: ISODate;
  kind: DeadlineKind;
  title: string;
  detail: string;
  amount?: number;
  /** "you" = something you must do; "payer" = something your payer must do. */
  actor: "you" | "payer";
  /** Can TrowelPay tell when this is done (e.g. invoice marked paid)? */
  trackable: boolean;
  done: boolean;
  estimate: boolean;
  critical: boolean;
  rule: string; // RuleInfo id
  status: DeadlineStatus;
  days_until: number;
}

export interface JobSummary {
  invoiced: number;
  holdback_total: number;
  holdback_held: number;
  unpaid_net: number;
  owed_to_you: number;
  /** Contract value not invoiced yet. */
  unbilled: number;
  /** Paid to you so far, including holdback released. */
  paid: number;
  overdue_amount: number;
  lien_trigger: ISODate | null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

function hbRate(job: Job) {
  return (job.holdback_percent ?? 10) / 100;
}

export function netOfHoldback(job: Job, amount: number) {
  return round2(amount * (1 - hbRate(job)));
}

/** The date that starts the lien clock, if TrowelPay knows it. */
export function lienTrigger(job: Job): ISODate | null {
  if (job.role === "sub") {
    return minDate(job.substantial_performance_date, job.completion_date, job.last_supply_date);
  }
  return minDate(job.substantial_performance_date, job.completion_date);
}

/** Anniversaries that trigger an annual holdback release for this job. */
export function annualReleaseAnniversaries(job: Job, horizon: ISODate): ISODate[] {
  if (job.contract_date < PROMPT_PAYMENT_START) return [];
  const stop = minDate(job.substantial_performance_date, job.completion_date);
  const out: ISODate[] = [];
  let skipFirstAfter2026 = job.contract_date < ANNUAL_RELEASE_START;
  for (let n = 1; n < 60; n++) {
    const a = addYears(job.contract_date, n);
    if (a > horizon) break;
    if (stop && a >= stop) break;
    if (a < ANNUAL_RELEASE_START) continue;
    if (skipFirstAfter2026) {
      // Pre-2026 contracts: the first anniversary after Jan 1, 2026 does not count.
      skipFirstAfter2026 = false;
      continue;
    }
    out.push(a);
  }
  return out;
}

export function summarizeJob(job: Job, invoices: Invoice[], today: ISODate): JobSummary {
  const rate = hbRate(job);
  const invoiced = round2(invoices.reduce((s, i) => s + i.amount, 0));
  const holdback_total = round2(invoiced * rate);
  const holdback_held = Math.max(0, round2(holdback_total - (job.holdback_received || 0)));
  let unpaid_net = 0;
  let overdue_amount = 0;
  const dueAfter = job.role === "gc" ? DAYS.ownerPays : DAYS.contractorNoticeToSub;
  for (const inv of invoices) {
    if (inv.paid_date) {
      // A short payment still leaves money owing.
      const short = round2(netOfHoldback(job, inv.amount) - (inv.paid_amount ?? netOfHoldback(job, inv.amount)));
      if (short > 0) unpaid_net += short;
      continue;
    }
    const net = netOfHoldback(job, inv.amount);
    unpaid_net += net;
    if (daysBetween(today, addDays(inv.invoice_date, dueAfter)) < 0) overdue_amount += net;
  }
  unpaid_net = round2(unpaid_net);
  return {
    invoiced,
    holdback_total,
    holdback_held,
    unpaid_net,
    owed_to_you: round2(unpaid_net + holdback_held),
    unbilled: Math.max(0, round2((job.contract_value || 0) - invoiced)),
    paid: round2(
      invoices.reduce((s, i) => s + (i.paid_date ? (i.paid_amount ?? netOfHoldback(job, i.amount)) : 0), 0) + (job.holdback_received || 0),
    ),
    overdue_amount: round2(overdue_amount),
    lien_trigger: lienTrigger(job),
  };
}

type Draft = Omit<Deadline, "status" | "days_until" | "job_id" | "job_name">;

export function computeDeadlines(job: Job, invoices: Invoice[], today: ISODate): Deadline[] {
  const drafts: Draft[] = [];
  const isGC = job.role === "gc";
  const payer = job.payer_name || (isGC ? "The owner" : "The general contractor");
  const summary = summarizeJob(job, invoices, today);
  const rate = hbRate(job);
  const promptPaymentApplies = job.contract_date >= PROMPT_PAYMENT_START;

  // ---- Invoices: prompt payment ----
  if (promptPaymentApplies) {
    for (const inv of invoices) {
      const label = inv.number ? `Invoice ${inv.number}` : `Invoice of ${money(inv.amount)}`;
      const paid = !!inv.paid_date;
      const net = netOfHoldback(job, inv.amount);
      if (isGC) {
        if (!paid) {
          drafts.push({
            key: `inv:${inv.id}:deficiency`,
            invoice_id: inv.id,
            date: addDays(inv.invoice_date, DAYS.deficiencyNotice),
            kind: "notice",
            title: `${label}: owner's last day to flag problems`,
            detail: `If the owner hasn't told you in writing what's wrong with the invoice by this date, it counts as a proper invoice.`,
            actor: "payer",
            trackable: false,
            done: false,
            estimate: false,
            critical: false,
            rule: "proper-invoice",
          });
          drafts.push({
            key: `inv:${inv.id}:nonpayment`,
            invoice_id: inv.id,
            date: addDays(inv.invoice_date, DAYS.ownerNonPaymentNotice),
            kind: "notice",
            title: `${label}: owner's last day to dispute`,
            detail: `After this date the owner can't send a notice of non-payment and must pay in full by day ${DAYS.ownerPays}.`,
            actor: "payer",
            trackable: false,
            done: false,
            estimate: false,
            critical: false,
            rule: "owner-pays",
          });
        }
        drafts.push({
          key: `inv:${inv.id}:payment`,
          invoice_id: inv.id,
          date: addDays(inv.invoice_date, DAYS.ownerPays),
          kind: "payment",
          title: `${label}: ${payer} must pay you`,
          detail: `${money(net)} is due (the invoice less ${job.holdback_percent}% holdback).`,
          amount: net,
          actor: "payer",
          trackable: true,
          done: paid,
          estimate: false,
          critical: true,
          rule: "owner-pays",
        });
        if (paid) {
          drafts.push({
            key: `inv:${inv.id}:paysubs`,
            invoice_id: inv.id,
            date: addDays(inv.paid_date!, DAYS.contractorPaysSub),
            kind: "payment",
            title: `${label}: pay your subs from this payment`,
            detail: `You were paid on this invoice, so your subs' share is due within ${DAYS.contractorPaysSub} days.`,
            actor: "you",
            trackable: false,
            done: false,
            estimate: false,
            critical: true,
            rule: "contractor-pays-sub",
          });
        } else {
          drafts.push({
            key: `inv:${inv.id}:subnotice`,
            invoice_id: inv.id,
            date: addDays(inv.invoice_date, DAYS.contractorNoticeToSub),
            kind: "notice",
            title: `${label}: notify your subs if you can't pay them`,
            detail: `If the owner still hasn't paid, send your subs a notice of non-payment by this date.`,
            actor: "you",
            trackable: false,
            done: false,
            estimate: false,
            critical: false,
            rule: "contractor-pays-sub",
          });
        }
      } else {
        drafts.push({
          key: `inv:${inv.id}:payment`,
          invoice_id: inv.id,
          date: addDays(inv.invoice_date, DAYS.contractorNoticeToSub),
          kind: "payment",
          title: `${label}: ${payer} should pay you`,
          detail: `${money(net)} is due (less ${job.holdback_percent}% holdback). By this date the GC must pay you or send you a notice of non-payment. Estimate: assumes your invoice went to the owner the same day.`,
          amount: net,
          actor: "payer",
          trackable: true,
          done: paid,
          estimate: true,
          critical: true,
          rule: "contractor-pays-sub",
        });
      }
    }
  }

  // ---- Annual holdback release ----
  const horizon = addDays(today, 400);
  const anniversaries = annualReleaseAnniversaries(job, horizon);
  let prevA: ISODate | null = null;
  for (const a of anniversaries) {
    // Holdback built up on invoices received before this anniversary (and after the previous one).
    const yearInvoices = invoices.filter((i) => i.invoice_date < a && (!prevA || i.invoice_date >= prevA));
    const cumulative = round2(invoices.filter((i) => i.invoice_date < a).reduce((s, i) => s + i.amount, 0) * rate);
    const yearAmount = round2(yearInvoices.reduce((s, i) => s + i.amount, 0) * rate);
    const isFuture = a > today;
    const received = (job.holdback_received || 0) >= cumulative && cumulative > 0;
    const ownerPays = addDays(a, DAYS.annualNoticePublish + DAYS.annualPayLatest);
    const amountText = isFuture
      ? "the holdback built up by then"
      : yearAmount > 0
        ? money(yearAmount)
        : "this year's holdback";
    if (isGC) {
      drafts.push({
        key: `hb:annual:${a}:pay`,
        date: ownerPays,
        kind: "holdback",
        title: `Annual holdback release: ${payer} pays you`,
        detail: `Contract anniversary ${prettyDate(a)}. The owner publishes a notice within ${DAYS.annualNoticePublish} days, then pays ${amountText} 60 to ${DAYS.annualPayLatest} days later. This is the latest date if the notice comes on time.`,
        amount: yearAmount || undefined,
        actor: "payer",
        trackable: true,
        done: received,
        estimate: true,
        critical: true,
        rule: "annual-holdback",
      });
      drafts.push({
        key: `hb:annual:${a}:paysubs`,
        date: addDays(ownerPays, DAYS.holdbackFlowDown),
        kind: "holdback",
        title: `Annual holdback: pay your subs their share`,
        detail: `Pay each sub their holdback within ${DAYS.holdbackFlowDown} days of the owner paying you. This date assumes the owner pays on the last allowed day.`,
        actor: "you",
        trackable: false,
        done: false,
        estimate: true,
        critical: false,
        rule: "annual-holdback",
      });
    } else {
      drafts.push({
        key: `hb:annual:${a}:pay`,
        date: addDays(ownerPays, DAYS.holdbackFlowDown),
        kind: "holdback",
        title: `Annual holdback release: ${payer} pays you`,
        detail: `Contract anniversary ${prettyDate(a)}. The owner releases holdback up to ${DAYS.annualNoticePublish + DAYS.annualPayLatest} days after the anniversary and the GC has ${DAYS.holdbackFlowDown} more days to pay you ${amountText}. Ask for it in writing.`,
        amount: yearAmount || undefined,
        actor: "payer",
        trackable: true,
        done: received,
        estimate: true,
        critical: true,
        rule: "annual-holdback",
      });
    }
    prevA = a;
  }

  // ---- Lien deadlines ----
  const trigger = summary.lien_trigger;
  // Money still at stake: invoiced but unpaid, holdback held, and contract work not invoiced yet.
  const atStake = round2(summary.owed_to_you + summary.unbilled);
  if (trigger) {
    const preserveBy = addDays(trigger, DAYS.lienPreserve);
    const nothingOwed = atStake <= 0;
    drafts.push({
      key: `lien:${trigger}:preserve`,
      date: preserveBy,
      kind: "lien",
      title: "Last day to preserve a lien",
      detail: nothingOwed
        ? "Everything on this job is invoiced and paid, so you shouldn't need a lien."
        : `${money(atStake)} on this job isn't paid yet (${stakeParts(summary)}). If it isn't paid, a lien must be registered on title by this date or you lose it. Talk to a lawyer well before.`,
      amount: atStake || undefined,
      actor: "you",
      trackable: true,
      done: nothingOwed,
      estimate: false,
      critical: true,
      rule: "lien",
    });
    if (!nothingOwed) {
      drafts.push({
        key: `lien:${trigger}:perfect`,
        date: addDays(preserveBy, DAYS.lienPerfect),
        kind: "lien",
        title: "Last day to perfect a registered lien",
        detail: `Only if you registered a lien: your lawyer must start a court action and register a certificate by this date.`,
        actor: "you",
        trackable: false,
        done: false,
        estimate: false,
        critical: false,
        rule: "lien",
      });
    }
  }

  // ---- Holdback when liens expire ----
  const finalTrigger = minDate(job.substantial_performance_date, job.completion_date);
  if (finalTrigger && summary.holdback_total > 0) {
    const ownerPays = addDays(finalTrigger, DAYS.lienPreserve + DAYS.holdbackAfterLiensExpire);
    const done = summary.holdback_held <= 0;
    drafts.push({
      key: `hb:final:${finalTrigger}:pay`,
      date: isGC ? ownerPays : addDays(ownerPays, DAYS.holdbackFlowDown),
      kind: "holdback",
      title: `Remaining holdback: ${payer} pays you`,
      detail: `Once the ${DAYS.lienPreserve}-day lien period ends with no liens, ${money(summary.holdback_held)} of holdback should be released to you.`,
      amount: summary.holdback_held || undefined,
      actor: "payer",
      trackable: true,
      done,
      estimate: true,
      critical: true,
      rule: "final-holdback",
    });
    if (isGC) {
      drafts.push({
        key: `hb:final:${finalTrigger}:paysubs`,
        date: addDays(ownerPays, DAYS.holdbackFlowDown),
        kind: "holdback",
        title: "Remaining holdback: pay your subs their share",
        detail: `Pay subs their holdback within ${DAYS.holdbackFlowDown} days of receiving it from the owner.`,
        actor: "you",
        trackable: false,
        done: false,
        estimate: true,
        critical: false,
        rule: "final-holdback",
      });
    }
  }

  // ---- Adjudication window ----
  const adjTrigger = isGC ? job.completion_date : minDate(job.completion_date, job.last_supply_date);
  if (adjTrigger && summary.unpaid_net > 0) {
    drafts.push({
      key: `adj:${adjTrigger}:start`,
      date: addDays(adjTrigger, DAYS.adjudicationWindow),
      kind: "adjudication",
      title: "Last day to start adjudication",
      detail: `Adjudication is a fast, cheaper way to settle a payment dispute. ${money(summary.unpaid_net)} is still unpaid on this job.`,
      actor: "you",
      trackable: false,
      done: false,
      estimate: false,
      critical: false,
      rule: "adjudication",
    });
  }

  return drafts
    .map((d) => withStatus({ ...d, job_id: job.id, job_name: job.name }, today))
    .sort((a, b) => a.date.localeCompare(b.date) || a.key.localeCompare(b.key));
}

function stakeParts(s: JobSummary): string {
  const parts = [
    s.unpaid_net > 0 ? "unpaid invoices" : "",
    s.holdback_held > 0 ? "holdback" : "",
    s.unbilled > 0 ? "work not invoiced yet" : "",
  ].filter(Boolean);
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0] || "";
}

function withStatus(d: Omit<Deadline, "status" | "days_until">, today: ISODate): Deadline {
  const days_until = daysBetween(today, d.date);
  let status: DeadlineStatus;
  if (d.done) status = "done";
  else if (days_until < 0) status = d.trackable ? "overdue" : "passed";
  else if (days_until <= 7) status = "soon";
  else status = "upcoming";
  return { ...d, status, days_until };
}

/** Deadlines that still matter: not done, and not quietly passed. */
export function openDeadlines(list: Deadline[]): Deadline[] {
  return list.filter((d) => d.status === "overdue" || d.status === "soon" || d.status === "upcoming");
}

export function money(n: number): string {
  return n.toLocaleString("en-CA", { style: "currency", currency: "CAD", maximumFractionDigits: n % 1 === 0 ? 0 : 2 });
}
