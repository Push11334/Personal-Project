"use client";

import { useActionState, useState, useTransition } from "react";
import { confirmMfaSetup, disableMfa, startMfaSetup, verifyMfaSignIn, type MfaSetupState } from "@/app/actions";
import { Message, Submit } from "./forms";

function CodeInput() {
  return (
    <label className="block">
      <span className="label">6-digit code from the app</span>
      <input
        name="code"
        required
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9 ]{6,7}"
        maxLength={7}
        placeholder="123 456"
        className="field max-w-48 text-center font-display text-2xl tracking-[0.3em]"
      />
    </label>
  );
}

export function MfaSetupPanel() {
  const [setup, setSetup] = useState<MfaSetupState>(undefined);
  const [pending, start] = useTransition();
  const [state, confirm] = useActionState(confirmMfaSetup, undefined);

  if (!setup?.qr) {
    return (
      <div className="space-y-3">
        <button
          type="button"
          disabled={pending}
          onClick={() => start(async () => setSetup(await startMfaSetup()))}
          className="btn-primary"
        >
          {pending ? "Starting..." : "Set up two-step login"}
        </button>
        <Message state={setup} />
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <ol className="list-decimal space-y-2 pl-5">
        <li>
          Open an authenticator app on your phone, such as Google Authenticator, Microsoft Authenticator or 1Password.
        </li>
        <li>Add an account and scan this code. On the same phone, tap and hold the key below to copy it instead.</li>
      </ol>
      <div className="flex flex-wrap items-center gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={setup.qr} alt="QR code to scan with your authenticator app" width={180} height={180} className="rounded-md bg-white p-2" />
        <p className="min-w-0 text-sm">
          <span className="text-mute">Setup key</span>
          <br />
          <code className="font-mono text-base break-all select-all">{setup.secret}</code>
        </p>
      </div>
      <form action={confirm} className="space-y-3">
        <p>3. Enter the code the app shows to finish.</p>
        <input type="hidden" name="factorId" value={setup.factorId} />
        <CodeInput />
        <Message state={state} />
        <Submit>Turn on two-step login</Submit>
      </form>
    </div>
  );
}

export function MfaDisablePanel() {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(disableMfa, undefined);
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn-secondary">
        Turn off two-step login
      </button>
    );
  return (
    <form action={action} className="space-y-3">
      <p className="text-mute">Enter a current code to turn it off.</p>
      <CodeInput />
      <Message state={state} />
      <div className="flex gap-2">
        <Submit className="btn-danger">Turn off</Submit>
        <button type="button" onClick={() => setOpen(false)} className="btn-secondary">
          Cancel
        </button>
      </div>
    </form>
  );
}

export function MfaChallengeForm() {
  const [state, action] = useActionState(verifyMfaSignIn, undefined);
  return (
    <form action={action} className="space-y-4">
      <CodeInput />
      <Message state={state} />
      <Submit className="btn-primary w-full">Continue</Submit>
    </form>
  );
}
