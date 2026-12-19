import Link from "next/link";
import { lockApp } from "@/app/actions";
import { MfaDisablePanel, MfaSetupPanel } from "@/components/Security";
import { PageTitle, Pill } from "@/components/ui";
import { isDemo } from "@/lib/env";
import { ownerMfaEnforced } from "@/lib/server/mfa";
import { requireSession } from "@/lib/server/session";

export const metadata = { title: "Security" };

export default async function SecurityPage({ searchParams }: PageProps<"/settings/security">) {
  const sp = await searchParams;
  const { profile, mfa } = await requireSession(true);
  return (
    <div className="max-w-2xl">
      <nav className="mb-3 text-sm">
        <Link href="/settings" className="font-semibold text-brand2">
          ← Settings
        </Link>
      </nav>
      <PageTitle title="Security" />

      {sp.required && !mfa.enabled && (
        <p className="mb-4 rounded-md bg-warnbg px-4 py-3 text-warnink">
          <b>One more step.</b> As the account owner, you need two-step login before you can use TrowelPay. It keeps
          your company&apos;s jobs and invoices safe even if someone gets your password.
        </p>
      )}
      {sp.off && !mfa.enabled && <p className="mb-4 rounded-md bg-goodbg px-4 py-3 text-goodink">Two-step login is off.</p>}
      {sp.done && <p className="mb-4 rounded-md bg-goodbg px-4 py-3 text-goodink">Two-step login is on.</p>}

      <section className="card space-y-4 p-4 md:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-2xl">Two-step login</h2>
          {mfa.enabled ? <Pill tone="good">On</Pill> : <Pill tone="warn">Off</Pill>}
        </div>
        <p className="text-mute">
          After your password, TrowelPay asks for a 6-digit code from an authenticator app on your phone. Someone with
          only your password can&apos;t get in.
        </p>
        {mfa.enabled ? (
          <div className="flex flex-wrap gap-3">
            {!mfa.required && <MfaDisablePanel />}
            {isDemo && (
              <form action={lockApp}>
                <button className="btn-secondary">Try the sign-in code prompt</button>
              </form>
            )}
          </div>
        ) : (
          <MfaSetupPanel />
        )}
        {mfa.required && mfa.enabled && <p className="text-sm text-mute">Account owners must keep two-step login on.</p>}
      </section>

      <section className="card mt-4 space-y-2 p-4 text-sm md:p-5">
        <h2 className="text-xl">How your data is protected</h2>
        <ul className="list-disc space-y-1 pl-5 text-mute">
          <li>
            Each company&apos;s jobs, invoices and reminders are walled off in the database itself. Only people in{" "}
            {profile.company_name || "your company"} can see them.
          </li>
          <li>
            {ownerMfaEnforced() || isDemo
              ? "Account owners must use two-step login."
              : "Two-step login is optional for everyone."}{" "}
            {isDemo && "(Required once real sign-in is connected.)"}
          </li>
          <li>Everything travels over an encrypted connection (HTTPS).</li>
          <li>Card details are handled by Stripe and never stored by TrowelPay.</li>
        </ul>
      </section>
    </div>
  );
}
