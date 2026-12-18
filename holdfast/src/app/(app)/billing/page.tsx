import { PageTitle, Pill } from "@/components/ui";
import { features } from "@/lib/env";
import { PLANS } from "@/lib/plans";
import { requireSession } from "@/lib/server/session";

export const metadata = { title: "Plan and billing" };

export default async function BillingPage({ searchParams }: PageProps<"/billing">) {
  const { profile, access } = await requireSession();
  const sp = await searchParams;
  const live = features.stripe;

  return (
    <div className="max-w-4xl">
      <PageTitle title="Plan and billing" sub="Monthly plans in Canadian dollars, plus HST. Cancel anytime." />

      {sp.success && <p className="mb-4 rounded-md bg-goodbg px-4 py-3 text-goodink">Thanks! Your plan is set up.</p>}
      {!live && (
        <p className="mb-4 rounded-md bg-okbg px-4 py-3 text-okink">
          <b>Payments aren&apos;t connected yet.</b> This page shows the plans, but the buttons don&apos;t take payment.
          Nobody can be charged until Stripe is set up.
        </p>
      )}

      <div className="card mb-6 p-4">
        <p className="text-sm text-mute">Your plan</p>
        <p className="font-display text-2xl font-bold">{access.planName}</p>
        {access.state === "trial" && (
          <p className="text-mute">
            {access.trialDaysLeft} {access.trialDaysLeft === 1 ? "day" : "days"} left in your free trial. You won&apos;t be
            charged until it ends.
          </p>
        )}
        {access.state === "expired" && <p className="text-warnink">Your trial has ended. Pick a plan to turn reminders back on.</p>}
        {live && profile.stripe_customer_id && (
          <form action="/api/stripe/portal" method="post" className="mt-3">
            <button className="btn-secondary">Manage billing and invoices</button>
          </form>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {PLANS.map((p) => {
          const current = profile.plan === p.id && access.state !== "trial" && access.state !== "expired";
          return (
            <div key={p.id} className={`card flex flex-col p-5 ${p.id === "crew" ? "border-2 border-acc" : ""}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-2xl">{p.name}</h2>
                {p.id === "crew" && <Pill tone="warn">Most popular</Pill>}
              </div>
              <p className="mt-1 text-mute">{p.blurb}</p>
              <p className="my-4">
                <span className="font-display text-4xl font-bold">${p.price}</span>
                <span className="text-mute">/month</span>
              </p>
              <ul className="mb-5 space-y-1 text-sm">
                <li>Every payment, holdback and lien date</li>
                <li>Email and text reminders</li>
                <li>Dashboard of money owed</li>
              </ul>
              {current ? (
                <p className="btn-secondary mt-auto cursor-default">Current plan</p>
              ) : live ? (
                <form action="/api/stripe/checkout" method="post" className="mt-auto">
                  <input type="hidden" name="plan" value={p.id} />
                  <button className="btn-primary w-full">Choose {p.name}</button>
                </form>
              ) : (
                <button disabled className="btn-primary mt-auto w-full" title="Payments aren't connected yet">
                  Choose {p.name}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
