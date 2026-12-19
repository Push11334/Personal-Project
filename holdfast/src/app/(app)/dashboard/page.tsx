import Link from "next/link";
import { DeadlineList, Kpi, LegalNote, PageTitle, Pill } from "@/components/ui";
import { prettyDate } from "@/lib/dates";
import { money } from "@/lib/deadlines";
import { loadJobViews, totals } from "@/lib/server/data";
import { requireSession } from "@/lib/server/session";

export const metadata = { title: "Dashboard" };

export default async function Dashboard() {
  const { store, profile } = await requireSession();
  const views = await loadJobViews(store);
  const t = totals(views);
  const active = views.filter((v) => !v.job.archived);

  return (
    <>
      <PageTitle
        title={`Hi${profile.full_name ? `, ${profile.full_name.split(" ")[0]}` : ""}`}
        sub="What's owed to you and what's due next."
        action={
          <Link href="/jobs/new" className="btn-primary hidden md:inline-flex">
            Add a job
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Owed to you" value={money(t.owed)} />
        <Kpi label="Holdback held" value={money(t.holdback)} />
        <Kpi label="Overdue" value={money(t.overdue)} tone={t.overdue > 0 ? "bad" : undefined} />
        <Kpi label="Due this week" value={`${t.thisWeek.length} ${t.thisWeek.length === 1 ? "action" : "actions"}`} tone={t.thisWeek.length ? "hot" : undefined} />
      </div>

      {active.length === 0 ? (
        <div className="card mt-6 p-6 text-center">
          <h2 className="text-2xl">Add your first job</h2>
          <p className="mx-auto mt-2 max-w-md text-mute">
            Enter the contract and your invoices, and TrowelPay works out every payment, holdback and lien date for you.
          </p>
          <Link href="/jobs/new" className="btn-primary mt-4">
            Add a job
          </Link>
        </div>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <section>
            <div className="mb-2 flex items-baseline justify-between">
              <h2 className="text-2xl">Coming up</h2>
              <Link href="/deadlines" className="text-sm font-semibold text-brand2">
                All deadlines
              </Link>
            </div>
            <DeadlineList items={t.open.slice(0, 6)} empty="Nothing due. Add invoices to your jobs to see payment dates." />
          </section>
          <section>
            <div className="mb-2 flex items-baseline justify-between">
              <h2 className="text-2xl">Jobs</h2>
              <Link href="/jobs" className="text-sm font-semibold text-brand2">
                All jobs
              </Link>
            </div>
            <ul className="card overflow-hidden">
              {active.map((v) => (
                <li key={v.job.id} className="border-b border-line last:border-b-0">
                  <Link href={`/jobs/${v.job.id}`} className="block px-4 py-3 hover:bg-hov">
                    <div className="flex items-start justify-between gap-3">
                      <p className="min-w-0 font-semibold">{v.job.name}</p>
                      {v.invoices.length ? (
                        <p className="font-display text-lg font-bold whitespace-nowrap">{money(v.summary.owed_to_you)}</p>
                      ) : (
                        <Pill tone="warn">No invoices yet</Pill>
                      )}
                    </div>
                    <p className="mt-0.5 text-sm text-mute">
                      {v.next ? (
                        <>
                          {v.next.status === "overdue" ? <Pill tone="bad">Overdue</Pill> : null} Next: {v.next.title} ·{" "}
                          {prettyDate(v.next.date, false)}
                        </>
                      ) : v.invoices.length ? (
                        "No open deadlines"
                      ) : (
                        "Add an invoice to see payment dates"
                      )}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
      <LegalNote />
    </>
  );
}
