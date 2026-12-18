"use client";

import { useActionState } from "react";
import { runRemindersNow, sendTest, updatePassword, updateSettings, type FormState } from "@/app/actions";
import type { Profile } from "@/lib/types";
import { Message, Submit } from "./forms";

const DAY_OPTIONS = [14, 7, 3, 2, 1, 0];

export function SettingsForm({ profile, emailLive, smsLive }: { profile: Profile; emailLive: boolean; smsLive: boolean }) {
  const [state, action] = useActionState(updateSettings, undefined);
  const phone = profile.phone?.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, "$1 $2 $3") ?? "";
  return (
    <form action={action} className="space-y-6">
      <fieldset className="card grid gap-4 p-4 md:grid-cols-2 md:p-5">
        <legend className="px-1 font-display text-xl font-bold">You and your company</legend>
        <label>
          <span className="label">Your name</span>
          <input name="full_name" defaultValue={profile.full_name ?? ""} className="field" autoComplete="name" />
        </label>
        <label>
          <span className="label">Company name</span>
          <input
            name="company_name"
            defaultValue={profile.company_name ?? ""}
            readOnly={profile.role !== "owner"}
            className={`field ${profile.role !== "owner" ? "opacity-70" : ""}`}
            autoComplete="organization"
          />
          {profile.role !== "owner" && <span className="hint">Only the account owner can change this.</span>}
        </label>
        <label>
          <span className="label">Email</span>
          <input value={profile.email} readOnly className="field opacity-70" />
        </label>
        <label>
          <span className="label">Mobile number for texts</span>
          <input name="phone" type="tel" defaultValue={phone} placeholder="905 555 0142" className="field" autoComplete="tel" />
        </label>
        <label className="md:col-span-2">
          <span className="label">Copy email reminders to</span>
          <input name="cc_email" type="email" defaultValue={profile.cc_email ?? ""} placeholder="bookkeeper@example.com" className="field" />
          <span className="hint">Optional. For example your bookkeeper or office manager.</span>
        </label>
      </fieldset>

      <fieldset className="card space-y-4 p-4 md:p-5">
        <legend className="px-1 font-display text-xl font-bold">Reminders</legend>
        <label className="flex items-center gap-3">
          <input type="checkbox" name="email_reminders" defaultChecked={profile.email_reminders} className="h-5 w-5" />
          <span>Email reminders {!emailLive && <span className="text-sm text-mute">(not connected yet: shown below instead)</span>}</span>
        </label>
        <label className="flex items-center gap-3">
          <input type="checkbox" name="sms_reminders" defaultChecked={profile.sms_reminders} className="h-5 w-5" />
          <span>Text reminders {!smsLive && <span className="text-sm text-mute">(not connected yet: shown below instead)</span>}</span>
        </label>
        <div>
          <p className="label">Remind me this many days before each deadline</p>
          <div className="flex flex-wrap gap-2">
            {DAY_OPTIONS.map((d) => (
              <label key={d} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-line px-3 has-[:checked]:border-acc has-[:checked]:bg-warnbg/40">
                <input type="checkbox" name="reminder_days" value={d} defaultChecked={profile.reminder_days.includes(d)} className="h-5 w-5" />
                {d === 0 ? "On the day" : d === 1 ? "1 day" : `${d} days`}
              </label>
            ))}
          </div>
          <p className="hint">You also get one alert when a payment becomes overdue.</p>
        </div>
      </fieldset>
      <Message state={state} />
      <Submit>Save settings</Submit>
    </form>
  );
}

function ActionButton({ action, label, className }: { action: () => Promise<FormState>; label: string; className?: string }) {
  const [state, run] = useActionState(action, undefined);
  return (
    <form action={run} className="space-y-2">
      <Submit className={className}>{label}</Submit>
      <Message state={state} />
    </form>
  );
}

export function ReminderButtons() {
  return (
    <div className="flex flex-wrap items-start gap-3">
      <ActionButton action={sendTest} label="Send me a test reminder" className="btn-secondary" />
      <ActionButton action={runRemindersNow} label="Check for reminders now" className="btn-secondary" />
    </div>
  );
}

export function PasswordForm() {
  const [state, action] = useActionState(updatePassword, undefined);
  return (
    <form action={action} className="card max-w-md space-y-4 p-4">
      <label className="block">
        <span className="label">New password</span>
        <input name="password" type="password" minLength={8} required className="field" autoComplete="new-password" />
      </label>
      <Message state={state} />
      <Submit>Update password</Submit>
    </form>
  );
}
