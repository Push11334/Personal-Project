import { PageTitle } from "@/components/ui";
import { RULES, RULES_REVIEWED_BY_LAWYER } from "@/lib/deadlines";

export const metadata = { title: "How dates are worked out" };

export default function RulesPage() {
  return (
    <div className="max-w-3xl">
      <PageTitle title="How dates are worked out" sub="The Ontario Construction Act rules TrowelPay uses, in plain language." />
      {!RULES_REVIEWED_BY_LAWYER && (
        <p className="mb-5 rounded-md bg-warnbg px-4 py-3 text-warnink">
          <b>Waiting for a lawyer&apos;s review.</b> These rules were written from public summaries of the Act and the
          January 1, 2026 changes. They haven&apos;t been checked by a construction lawyer yet, so treat every date as an
          estimate and confirm anything important.
        </p>
      )}
      <ol className="space-y-3">
        {RULES.map((r, i) => (
          <li key={r.id} className="card p-4">
            <h2 className="text-xl">
              {i + 1}. {r.title}
            </h2>
            <p className="mt-1">{r.summary}</p>
            <p className="mt-2 text-sm text-mute">{r.source}</p>
          </li>
        ))}
      </ol>
      <div className="card mt-5 p-4 text-sm text-mute">
        <p>
          <b className="text-ink">Things TrowelPay can&apos;t know.</b> Your contract may set shorter payment terms, the
          owner may publish notices late, and a lien or dispute can hold up holdback. Dates are counted in calendar days;
          the Act moves a deadline that falls on a weekend or holiday, which TrowelPay doesn&apos;t do yet. Contracts from
          before July 1, 2018 fall under the old Construction Lien Act, so TrowelPay doesn&apos;t show prompt payment dates
          for them.
        </p>
      </div>
    </div>
  );
}
