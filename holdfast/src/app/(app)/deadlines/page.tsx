import { DeadlineList, LegalNote, PageTitle } from "@/components/ui";
import { loadJobViews, totals } from "@/lib/server/data";
import { requireSession } from "@/lib/server/session";

export const metadata = { title: "Deadlines" };

export default async function DeadlinesPage() {
  const { store } = await requireSession();
  const { open } = totals(await loadJobViews(store));
  const groups = [
    { title: "Overdue", items: open.filter((d) => d.status === "overdue") },
    { title: "Next 7 days", items: open.filter((d) => d.status === "soon") },
    { title: "Next 30 days", items: open.filter((d) => d.status === "upcoming" && d.days_until <= 30) },
    { title: "Later", items: open.filter((d) => d.status === "upcoming" && d.days_until > 30) },
  ].filter((g) => g.items.length > 0);

  return (
    <>
      <PageTitle title="Deadlines" sub="Every payment, holdback and lien date across your active jobs." />
      {groups.length === 0 && <p className="card p-4 text-mute">Nothing coming up. Add jobs and invoices to see deadlines.</p>}
      <div className="space-y-6">
        {groups.map((g) => (
          <section key={g.title}>
            <h2 className="mb-2 text-2xl">
              {g.title} <span className="text-mute">({g.items.length})</span>
            </h2>
            <DeadlineList items={g.items} empty="" />
          </section>
        ))}
      </div>
      <LegalNote />
    </>
  );
}
