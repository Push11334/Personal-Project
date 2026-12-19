import Link from "next/link";
import { signOut, resetDemoData } from "@/app/actions";
import { Logo } from "@/components/Logo";
import { BottomNav, Sidebar } from "@/components/Nav";
import { isDemo } from "@/lib/env";
import { requireSession } from "@/lib/server/session";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const { profile, access } = await requireSession(true);
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[260px_minmax(0,1fr)]">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line bg-panel p-4 md:flex">
        <Link href="/dashboard" className="mb-6 px-2">
          <Logo />
        </Link>
        <Sidebar />
        <div className="mt-auto space-y-2 border-t border-line pt-4 text-sm">
          <p className="truncate px-2 font-semibold">{profile.company_name || profile.email}</p>
          <p className="truncate px-2 text-mute">{access.planName}</p>
          {!isDemo && (
            <form action={signOut}>
              <button className="btn-secondary w-full">Sign out</button>
            </form>
          )}
        </div>
      </aside>

      <div className="flex min-h-dvh flex-col">
        {/* Phone header */}
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-line bg-panel/95 px-4 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] backdrop-blur md:hidden">
          <Link href="/dashboard" aria-label="TrowelPay dashboard">
            <Logo />
          </Link>
          <Link href="/billing" className="rounded-full bg-okbg px-3 py-1.5 text-sm font-semibold text-okink">
            {access.state === "trial" ? `Trial: ${access.trialDaysLeft} days left` : access.planName}
          </Link>
        </header>

        {isDemo && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 bg-deep px-4 py-2 text-sm text-white md:px-8">
            <span>
              <b>Demo mode.</b> No accounts are connected yet, so sample jobs are filled in and your changes are saved in this browser only.
            </span>
            <form action={resetDemoData}>
              <button className="underline underline-offset-2">Reset sample data</button>
            </form>
          </div>
        )}
        {access.state === "trial" && (
          <div className="hidden bg-okbg px-8 py-2 text-sm text-okink md:block">
            Free trial: {access.trialDaysLeft} {access.trialDaysLeft === 1 ? "day" : "days"} left.{" "}
            <Link href="/billing" className="font-semibold underline">
              Pick a plan
            </Link>{" "}
            any time. You won&apos;t be charged until the trial ends.
          </div>
        )}
        {access.state === "expired" && (
          <div className="bg-warnbg px-4 py-2 text-sm text-warnink md:px-8">
            Your free trial has ended, so reminders are paused and jobs are read-only.{" "}
            <Link href="/billing" className="font-semibold underline">
              Pick a plan to keep going
            </Link>
            .
          </div>
        )}
        {access.state === "past_due" && (
          <div className="bg-warnbg px-4 py-2 text-sm text-warnink md:px-8">
            Your last payment didn&apos;t go through.{" "}
            <Link href="/billing" className="font-semibold underline">
              Update your card
            </Link>{" "}
            to keep reminders on.
          </div>
        )}

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-5 pb-28 md:px-8 md:pt-8 md:pb-12">{children}</main>
      </div>
      <BottomNav />
    </div>
  );
}
