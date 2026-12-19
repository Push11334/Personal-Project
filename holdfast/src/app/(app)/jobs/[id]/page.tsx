import Link from "next/link";
import { notFound } from "next/navigation";
import { addInvoice, deleteInvoice, deleteJob, markPaid, markUnpaid } from "@/app/actions";
import { ConfirmButton, InvoiceForm, MarkPaidForm } from "@/components/forms";
import { DeadlineList, Kpi, LegalNote, Pill } from "@/components/ui";
import { addDays, prettyDate, todayInOntario } from "@/lib/dates";
import { computeDeadlines, DAYS, money, netOfHoldback, openDeadlines, summarizeJob } from "@/lib/deadlines";
import { requireSession } from "@/lib/server/session";

export default async function JobPage({ params, searchParams }: PageProps<"/jobs/[id]">) {
  const { id } = await params;
  const isNew = (await searchParams).new === "1";
  const { store, access } = await requireSession();
  const job = await store.getJob(id);
  if (!job) notFound();
  const invoices = await store.listInvoices(job.id);
  const today = todayInOntario();
  const summary = summarizeJob(job, invoices, today);
  const all = computeDeadlines(job, invoices, today);
  const open = openDeadlines(all);
  const past = all.filter((d) => !open.includes(d)).reverse();
  const dueDays = job.role === "gc" ? DAYS.ownerPays : DAYS.contractorNoticeToSub;

  return (
    <>
      <nav className="mb-3 text-sm">
        <Link href="/jobs" className="font-semibold text-brand2">
          ← Jobs
        </Link>
      </nav>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-3xl md:text-4xl">{job.name}</h1>
          <p className="mt-1 text-mute">
            {job.role === "gc" ? "You're the general contractor" : "You're a subcontractor"}
            {job.payer_name && <> · paid by {job.payer_name}</>} · contract {money(job.contract_value)} from{" "}
            {prettyDate(job.contract_date)}
          </p>
          {job.archived && <Pill tone="mute">Archived</Pill>}
        </div>
        {access.canEdit && (
          <Link href={`/jobs/${job.id}/edit`} className="btn-secondary">
            Edit job
          </Link>
        )}
      </div>

      {isNew && (
        <p className="mb-4 rounded-md bg-goodbg px-4 py-3 text-goodink">
          Job saved. Now add the invoices you&apos;ve sent so TrowelPay can work out when you should be paid.
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Owed to you" value={money(summary.owed_to_you)} tone={summary.overdue_amount > 0 ? "bad" : undefined} />
        <Kpi label="Holdback held" value={money(summary.holdback_held)} />
        <Kpi label="Paid to you" value={money(summary.paid)} />
        <Kpi label="Left to invoice" value={money(summary.unbilled)} />
      </div>

      <ContractBar value={job.contract_value} invoiced={summary.invoiced} paid={summary.paid} />

      {summary.overdue_amount > 0 && (
        <p className="mt-4 rounded-md bg-badbg px-4 py-3 text-sm font-semibold text-badink">
          {money(summary.overdue_amount)} is overdue on this job.
        </p>
      )}

      {invoices.length === 0 && (
        <p className="mt-4 rounded-md bg-warnbg px-4 py-3 text-sm text-warnink">
          <b>No invoices yet.</b> Money only counts as owed once you&apos;ve invoiced it, so add each invoice you send
          below. That&apos;s what starts the payment clock.
        </p>
      )}

      {!summary.lien_trigger && (
        <p className="mt-4 rounded-md bg-okbg px-4 py-3 text-sm text-okink">
          Lien dates appear once you add{" "}
          {job.role === "sub" ? "your last day of supply, the substantial performance date or the completion date" : "the substantial performance or completion date"}{" "}
          in{" "}
          <Link href={`/jobs/${job.id}/edit`} className="font-semibold underline">
            Edit job
          </Link>
          .
        </p>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section>
          <h2 className="mb-2 text-2xl">Deadlines</h2>
          <DeadlineList items={open} showJob={false} empty="No open deadlines. Add an invoice to see when you should be paid." />
          {past.length > 0 && (
            <details className="mt-3">
              <summary className="cursor-pointer py-2 text-sm font-semibold text-brand2">Done and past ({past.length})</summary>
              <DeadlineList items={past} showJob={false} empty="" />
            </details>
          )}
        </section>

        <section className="space-y-4">
          <h2 className="text-2xl">Invoices</h2>
          {invoices.length === 0 ? (
            <p className="card p-4 text-mute">No invoices yet.</p>
          ) : (
            <ul className="card overflow-hidden">
              {invoices
                .slice()
                .reverse()
                .map((inv) => {
                  const net = netOfHoldback(job, inv.amount);
                  const due = addDays(inv.invoice_date, dueDays);
                  const late = !inv.paid_date && due < today;
                  return (
                    <li key={inv.id} className="border-b border-line px-4 py-3 last:border-b-0">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-semibold">{inv.number ? `Invoice ${inv.number}` : "Invoice"}</p>
                          <p className="text-sm text-mute">
                            Received {prettyDate(inv.invoice_date)} · {money(inv.amount)} less holdback = {money(net)}
                          </p>
                        </div>
                        {inv.paid_date ? (
                          <Pill tone="good">Paid {prettyDate(inv.paid_date, false)}</Pill>
                        ) : late ? (
                          <Pill tone="bad">Late</Pill>
                        ) : (
                          <Pill tone="ok">Due {prettyDate(due, false)}</Pill>
                        )}
                      </div>
                      {inv.paid_date && inv.paid_amount !== null && inv.paid_amount < net && (
                        <p className="mt-1 text-sm font-semibold text-badink">Short paid by {money(net - inv.paid_amount)}</p>
                      )}
                      {access.canEdit && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {inv.paid_date ? (
                            <form action={markUnpaid.bind(null, inv.id)}>
                              <button className="btn-secondary">Mark unpaid</button>
                            </form>
                          ) : (
                            <MarkPaidForm action={markPaid.bind(null, inv.id)} net={net} />
                          )}
                          <ConfirmButton action={deleteInvoice.bind(null, inv.id)} label="Delete" confirmText="Delete this invoice?" />
                        </div>
                      )}
                    </li>
                  );
                })}
            </ul>
          )}

          {access.canEdit && (
            <div className="card p-4">
              <h3 className="mb-3 text-xl">Add an invoice</h3>
              <InvoiceForm action={addInvoice.bind(null, job.id)} />
            </div>
          )}

          {job.notes && (
            <div className="card p-4">
              <h3 className="text-xl">Notes</h3>
              <p className="mt-1 whitespace-pre-wrap text-mute">{job.notes}</p>
            </div>
          )}

          {access.canEdit && (
            <div className="pt-2">
              <ConfirmButton action={deleteJob.bind(null, job.id)} label="Delete job" confirmText="Delete this job and its invoices?" />
            </div>
          )}
        </section>
      </div>
      <LegalNote />
    </>
  );
}

function ContractBar({ value, invoiced, paid }: { value: number; invoiced: number; paid: number }) {
  if (!value) return null;
  const pct = (n: number) => Math.min(100, Math.max(0, (n / value) * 100));
  return (
    <div className="card mt-3 p-4">
      <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm">
        <span>
          <b>{money(invoiced)}</b> of {money(value)} invoiced ({Math.round(pct(invoiced))}%)
        </span>
        <span className="text-mute">{money(paid)} paid to you</span>
      </div>
      <div className="relative mt-2 h-3 overflow-hidden rounded-full bg-line" aria-hidden="true">
        <div className="absolute inset-y-0 left-0 bg-brand2/40" style={{ width: `${pct(invoiced)}%` }} />
        <div className="absolute inset-y-0 left-0 bg-brand2" style={{ width: `${pct(paid)}%` }} />
      </div>
    </div>
  );
}
