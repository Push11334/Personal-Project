import Link from "next/link";
import { ReminderButtons, SettingsForm } from "@/components/SettingsForms";
import { PageTitle, Pill } from "@/components/ui";
import { features, isDemo } from "@/lib/env";
import { requireSession } from "@/lib/server/session";
import { signOut } from "@/app/actions";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { store, profile, mfa } = await requireSession();
  const log = await store.listNotifications(30);
  return (
    <div className="max-w-3xl">
      <PageTitle title="Settings" />
      <Link href="/settings/security" className="card mb-6 flex items-center justify-between gap-3 p-4 hover:bg-hov">
        <span>
          <span className="block font-display text-xl font-bold">Security and two-step login</span>
          <span className="text-sm text-mute">Protect your account with a code from your phone.</span>
        </span>
        {mfa.enabled ? <Pill tone="good">On</Pill> : <Pill tone="warn">Off</Pill>}
      </Link>
      <SettingsForm profile={profile} emailLive={features.email} smsLive={features.sms} />

      <section className="mt-8">
        <h2 className="text-2xl">Reminder outbox</h2>
        <p className="mb-3 text-mute">
          {features.email || features.sms
            ? "Reminders TrowelPay has sent you."
            : "Email and text aren't connected yet, so reminders are listed here instead of being sent."}{" "}
          TrowelPay checks every morning.
        </p>
        <ReminderButtons />
        {log.length === 0 ? (
          <p className="card mt-3 p-4 text-mute">No reminders yet.</p>
        ) : (
          <ul className="card mt-3 overflow-hidden">
            {log.map((n) => (
              <li key={n.id} className="border-b border-line px-4 py-3 last:border-b-0">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <Pill tone="ok">{n.channel === "sms" ? "Text" : "Email"}</Pill>
                  <Pill tone={n.status === "sent" ? "good" : n.status === "failed" ? "bad" : "mute"}>
                    {n.status === "sent" ? "Sent" : n.status === "failed" ? "Failed" : "Not sent (demo)"}
                  </Pill>
                  <span className="text-mute">
                    {new Date(n.created_at).toLocaleString("en-CA", { timeZone: "America/Toronto", dateStyle: "medium", timeStyle: "short" })} to{" "}
                    {n.to}
                  </span>
                </div>
                <p className="mt-1">{n.body}</p>
                {n.error && <p className="text-sm text-badink">{n.error}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>

      {!isDemo && (
        <section className="mt-8 flex flex-wrap gap-3">
          <Link href="/settings/password" className="btn-secondary">
            Change password
          </Link>
          <form action={signOut}>
            <button className="btn-secondary">Sign out</button>
          </form>
        </section>
      )}
    </div>
  );
}
