import Link from "next/link";
import { PageTitle, Pill } from "@/components/ui";
import { prettyDate } from "@/lib/dates";
import { money } from "@/lib/deadlines";
import { loadJobViews } from "@/lib/server/data";
import { requireSession } from "@/lib/server/session";

export const metadata = { title: "Jobs" };

export default async function JobsPage({ searchParams }: PageProps<"/jobs">) {
  const { store, access } = await requireSession();
  const show = (await searchParams).show === "archived" ? "archived" : "active";
  const views = (await loadJobViews(store)).filter((v) => (show === "archived" ? v.job.archived : !v.job.archived));
  const tabs = [
    ["active", "Active"],
    ["archived", "Archived"],
  ] as const;

  return (
    <>
      <PageTitle
        title="Jobs"
        sub={access.maxJobs !== null ? `Your plan covers ${access.maxJobs} active jobs.` : undefined}
        action={
          <Link href="/jobs/new" className="btn-primary">
            Add a job
          </Link>
        }
      />
      <div className="mb-4 flex gap-2" role="tablist">
        {tabs.map(([key, label]) => (
          <Link
            key={key}
            href={key === "active" ? "/jobs" : "/jobs?show=archived"}
            role="tab"
            aria-selected={show === key}
            className={`rounded-full px-4 py-2 text-sm font-semibold ${show === key ? "bg-deep text-white" : "bg-panel text-ink border border-line"}`}
          >
            {label}
          </Link>
        ))}
      </div>

      {views.length === 0 ? (
        <p className="card p-4 text-mute">{show === "archived" ? "No archived jobs." : "No jobs yet. Add your first one."}</p>
      ) : (
        <>
          {/* Phone: cards */}
          <ul className="grid gap-3 md:hidden">
            {views.map((v) => (
              <li key={v.job.id}>
                <Link href={`/jobs/${v.job.id}`} className="card block p-4 active:bg-hov">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold">{v.job.name}</p>
                      <p className="text-sm text-mute">
                        {v.job.payer_name || "No payer set"} · {v.job.role === "gc" ? "GC" : "Sub"}
                      </p>
                    </div>
                    {v.invoices.length ? (
                      <p className="font-display text-xl font-bold whitespace-nowrap">{money(v.summary.owed_to_you)}</p>
                    ) : (
                      <Pill tone="warn">No invoices yet</Pill>
                    )}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                    {v.summary.overdue_amount > 0 && <Pill tone="bad">{money(v.summary.overdue_amount)} overdue</Pill>}
                    <span className="text-mute">
                      Holdback {money(v.summary.holdback_held)} · {money(v.summary.unbilled)} left to invoice
                    </span>
                  </div>
                  {v.next && (
                    <p className="mt-2 border-t border-line pt-2 text-sm">
                      <b>{prettyDate(v.next.date, false)}:</b> {v.next.title}
                    </p>
                  )}
                </Link>
              </li>
            ))}
          </ul>

          {/* Desktop: table */}
          <div className="card hidden overflow-x-auto md:block">
            <table className="w-full text-left">
              <thead className="border-b border-line text-sm text-mute">
                <tr>
                  <th className="px-4 py-3 font-semibold">Job</th>
                  <th className="px-4 py-3 font-semibold">Next deadline</th>
                  <th className="px-4 py-3 text-right font-semibold">Owed to you</th>
                  <th className="px-4 py-3 text-right font-semibold">Holdback held</th>
                </tr>
              </thead>
              <tbody>
                {views.map((v) => (
                  <tr key={v.job.id} className="border-b border-line last:border-b-0 hover:bg-hov">
                    <td className="px-4 py-3">
                      <Link href={`/jobs/${v.job.id}`} className="font-semibold text-brand2 hover:underline">
                        {v.job.name}
                      </Link>
                      <p className="text-sm text-mute">
                        {v.job.payer_name || "No payer set"} · {v.job.role === "gc" ? "General contractor" : "Subcontractor"}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-sm">
                      {v.next ? (
                        <>
                          {v.next.status === "overdue" && <Pill tone="bad">Overdue</Pill>} <b>{prettyDate(v.next.date)}</b>
                          <br />
                          {v.next.title}
                        </>
                      ) : (
                        <span className="text-mute">None</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-display text-xl font-bold">
                      {v.invoices.length ? money(v.summary.owed_to_you) : <Pill tone="warn">No invoices yet</Pill>}
                      {v.summary.overdue_amount > 0 && (
                        <p className="font-sans text-xs font-bold text-badink">{money(v.summary.overdue_amount)} overdue</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">{money(v.summary.holdback_held)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
