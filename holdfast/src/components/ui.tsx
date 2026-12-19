import Link from "next/link";
import { prettyDate, relativeDays } from "@/lib/dates";
import { money, RULES_REVIEWED_BY_LAWYER, type Deadline, type DeadlineStatus } from "@/lib/deadlines";

export function PageTitle({ title, sub, action }: { title: string; sub?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-3xl md:text-4xl">{title}</h1>
        {sub && <p className="mt-1 text-mute">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export function Kpi({ label, value, tone }: { label: string; value: string; tone?: "hot" | "bad" }) {
  return (
    <div className="card p-3 md:p-4">
      <p className="text-sm text-mute">{label}</p>
      <p
        className={`font-display text-2xl font-bold md:text-3xl ${
          tone === "hot" ? "text-accink" : tone === "bad" ? "text-badink" : ""
        }`}
      >
        {value}
      </p>
    </div>
  );
}

const STATUS: Record<DeadlineStatus, { label: string; cls: string }> = {
  overdue: { label: "Overdue", cls: "bg-badbg text-badink" },
  soon: { label: "This week", cls: "bg-warnbg text-warnink" },
  upcoming: { label: "Upcoming", cls: "bg-okbg text-okink" },
  done: { label: "Done", cls: "bg-goodbg text-goodink" },
  passed: { label: "Passed", cls: "bg-alt text-mute" },
};

export function StatusBadge({ status }: { status: DeadlineStatus }) {
  const s = STATUS[status];
  return <span className={`inline-block rounded px-2 py-0.5 text-xs font-bold whitespace-nowrap ${s.cls}`}>{s.label}</span>;
}

export function Pill({ children, tone = "ok" }: { children: React.ReactNode; tone?: "ok" | "warn" | "bad" | "good" | "mute" }) {
  const cls = {
    ok: "bg-okbg text-okink",
    warn: "bg-warnbg text-warnink",
    bad: "bg-badbg text-badink",
    good: "bg-goodbg text-goodink",
    mute: "bg-alt text-mute",
  }[tone];
  return <span className={`inline-block rounded px-2 py-0.5 text-xs font-bold whitespace-nowrap ${cls}`}>{children}</span>;
}

export function DeadlineItem({ d, showJob = true }: { d: Deadline; showJob?: boolean }) {
  const when = d.status === "overdue" ? `${-d.days_until} days late` : relativeDays(d.days_until);
  return (
    <li className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-3 border-b border-line px-3 py-3 last:border-b-0 md:grid-cols-[6rem_minmax(0,1fr)_auto] md:px-4">
      <div className="leading-tight">
        <p className={`font-display text-xl font-bold ${d.critical ? "text-accink" : "text-brand2"}`}>{prettyDate(d.date, false)}</p>
        <p className="text-xs text-mute">{d.date.slice(0, 4)}</p>
      </div>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={d.status} />
          <span className="text-sm text-mute">{when}</span>
          {d.actor === "you" && <Pill tone="warn">Your move</Pill>}
          {d.estimate && <Pill tone="mute">Estimate</Pill>}
        </div>
        <p className="mt-1 font-semibold">{d.title}</p>
        {showJob && (
          <Link href={`/jobs/${d.job_id}`} className="text-sm text-brand2 underline-offset-2 hover:underline">
            {d.job_name}
          </Link>
        )}
        <p className="mt-1 text-sm text-mute">{d.detail}</p>
        {d.amount ? <p className="mt-1 font-semibold md:hidden">{money(d.amount)}</p> : null}
      </div>
      <p className="hidden text-right font-display text-xl font-bold md:block">{d.amount ? money(d.amount) : ""}</p>
    </li>
  );
}

export function DeadlineList({ items, showJob = true, empty }: { items: Deadline[]; showJob?: boolean; empty: string }) {
  if (items.length === 0) return <p className="card p-4 text-mute">{empty}</p>;
  return (
    <ul className="card overflow-hidden">
      {items.map((d) => (
        <DeadlineItem key={`${d.job_id}:${d.key}`} d={d} showJob={showJob} />
      ))}
    </ul>
  );
}

export function LegalNote() {
  if (RULES_REVIEWED_BY_LAWYER) return null;
  return (
    <p className="mt-6 rounded-md bg-warnbg px-4 py-3 text-sm text-warnink">
      <b>Not legal advice.</b> Deadlines are estimates under Ontario&apos;s Construction Act and haven&apos;t been checked by a
      lawyer yet. Confirm anything important, especially lien deadlines, with a construction lawyer.{" "}
      <Link href="/rules" className="font-semibold underline">
        How dates are worked out
      </Link>
    </p>
  );
}
