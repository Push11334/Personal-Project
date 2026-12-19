"use client";

import { useActionState, useState } from "react";
import { resetPassword, signIn, signUp } from "@/app/actions";
import { Message, Submit } from "./forms";

export function AuthForm() {
  const [mode, setMode] = useState<"in" | "up" | "reset">("in");
  const [inState, inAction] = useActionState(signIn, undefined);
  const [upState, upAction] = useActionState(signUp, undefined);
  const [resetState, resetAction] = useActionState(resetPassword, undefined);

  return (
    <div>
      {mode !== "reset" && (
        <div className="mb-5 grid grid-cols-2 rounded-full bg-alt p-1" role="tablist">
          {(
            [
              ["up", "Start free trial"],
              ["in", "Sign in"],
            ] as const
          ).map(([m, label]) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              className={`min-h-11 rounded-full font-semibold ${mode === m ? "bg-panel shadow" : "text-mute"}`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {mode === "in" && (
        <form action={inAction} className="space-y-4">
          <label className="block">
            <span className="label">Email</span>
            <input name="email" type="email" required autoComplete="email" className="field" />
          </label>
          <label className="block">
            <span className="label">Password</span>
            <input name="password" type="password" required autoComplete="current-password" className="field" />
          </label>
          <Message state={inState} />
          <Submit className="btn-primary w-full">Sign in</Submit>
          <button type="button" onClick={() => setMode("reset")} className="w-full py-2 text-sm font-semibold text-brand2">
            Forgot your password?
          </button>
        </form>
      )}

      {mode === "up" && (
        <form action={upAction} className="space-y-4">
          <label className="block">
            <span className="label">Your name</span>
            <input name="full_name" required autoComplete="name" className="field" />
          </label>
          <label className="block">
            <span className="label">Company name</span>
            <input name="company_name" autoComplete="organization" className="field" />
          </label>
          <label className="block">
            <span className="label">Email</span>
            <input name="email" type="email" required autoComplete="email" className="field" />
          </label>
          <label className="block">
            <span className="label">Password</span>
            <input name="password" type="password" required minLength={8} autoComplete="new-password" className="field" />
            <span className="hint">At least 8 characters.</span>
          </label>
          <Message state={upState} />
          <Submit className="btn-primary w-full">Start my 14-day free trial</Submit>
          <p className="text-center text-sm text-mute">No card needed. You won&apos;t be charged during the trial.</p>
        </form>
      )}

      {mode === "reset" && (
        <form action={resetAction} className="space-y-4">
          <p className="text-mute">Enter your email and we&apos;ll send you a link to set a new password.</p>
          <label className="block">
            <span className="label">Email</span>
            <input name="email" type="email" required autoComplete="email" className="field" />
          </label>
          <Message state={resetState} />
          <Submit className="btn-primary w-full">Send reset link</Submit>
          <button type="button" onClick={() => setMode("in")} className="w-full py-2 text-sm font-semibold text-brand2">
            Back to sign in
          </button>
        </form>
      )}
    </div>
  );
}
