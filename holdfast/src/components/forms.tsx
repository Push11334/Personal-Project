"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import type { FormState } from "@/app/actions";
import { todayInOntario } from "@/lib/dates";
import type { Job } from "@/lib/types";

type Action = (state: FormState, form: FormData) => Promise<FormState>;

export function Submit({ children, className = "btn-primary" }: { children: React.ReactNode; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={className}>
      {pending ? "Saving..." : children}
    </button>
  );
}

export function Message({ state }: { state: FormState }) {
  if (!state) return null;
  if (state.error)
    return (
      <p role="alert" className="rounded-md bg-badbg px-3 py-2 text-sm font-semibold text-badink">
        {state.error}
      </p>
    );
  if (state.ok)
    return (
      <p role="status" className="rounded-md bg-goodbg px-3 py-2 text-sm font-semibold text-goodink">
        {state.ok}
      </p>
    );
  return null;
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint && <span className="hint">{hint}</span>}
    </label>
  );
}

export function JobForm({ action, job, submitLabel }: { action: Action; job?: Job; submitLabel: string }) {
  const [state, formAction] = useActionState(action, undefined);
  const [role, setRole] = useState<"gc" | "sub">(job?.role ?? "sub");
  const today = todayInOntario();

  return (
    <form action={formAction} className="space-y-6">
      <fieldset className="card space-y-4 p-4 md:p-5">
        <legend className="sr-only">Your role</legend>
        <p className="label">On this job, you are the...</p>
        <div className="grid gap-2 sm:grid-cols-2" role="radiogroup">
          {(
            [
              ["sub", "Subcontractor", "A general contractor pays you"],
              ["gc", "General contractor", "The owner pays you, and you pay subs"],
            ] as const
          ).map(([value, title, text]) => (
            <label
              key={value}
              className={`flex cursor-pointer items-start gap-3 rounded-md border p-3 ${
                role === value ? "border-acc bg-warnbg/40" : "border-line"
              }`}
            >
              <input
                type="radio"
                name="role"
                value={value}
                checked={role === value}
                onChange={() => setRole(value)}
                className="mt-1 h-5 w-5 accent-[#ff6a13]"
              />
              <span>
                <span className="block font-semibold">{title}</span>
                <span className="text-sm text-mute">{text}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="card grid gap-4 p-4 md:grid-cols-2 md:p-5">
        <legend className="sr-only">Job details</legend>
        <div className="md:col-span-2">
          <Field label="Job name">
            <input name="name" required defaultValue={job?.name} placeholder="e.g. Lakeview Plaza, electrical" className="field" />
          </Field>
        </div>
        <Field label={role === "gc" ? "Owner (who pays you)" : "General contractor (who pays you)"}>
          <input name="payer_name" defaultValue={job?.payer_name ?? ""} className="field" autoComplete="organization" />
        </Field>
        <Field label="Site address" hint="Optional">
          <input name="address" defaultValue={job?.address ?? ""} className="field" autoComplete="street-address" />
        </Field>
        <Field label="Contract value (before HST)">
          <input name="contract_value" required inputMode="decimal" defaultValue={job?.contract_value ?? ""} placeholder="$" className="field" />
        </Field>
        <Field label="Holdback %" hint="Ontario's holdback is 10%.">
          <input name="holdback_percent" required inputMode="decimal" defaultValue={job?.holdback_percent ?? 10} className="field" />
        </Field>
        <div className="md:col-span-2">
          <Field
            label="Contract date"
            hint={
              role === "sub"
                ? "The date of the GC's contract with the owner, if you know it. Otherwise your subcontract date. It sets the yearly holdback release."
                : "The date your contract with the owner was signed. It sets the yearly holdback release."
            }
          >
            <input name="contract_date" type="date" required defaultValue={job?.contract_date ?? today} className="field" />
          </Field>
        </div>
      </fieldset>

      <fieldset className="card grid gap-4 p-4 md:grid-cols-2 md:p-5">
        <legend className="px-1 font-display text-xl font-bold">When the work wraps up</legend>
        <p className="text-sm text-mute md:col-span-2">
          Leave these blank until they happen. They start the lien clock and the final holdback release.
        </p>
        {role === "sub" && (
          <Field label="Last day you supplied work or materials">
            <input name="last_supply_date" type="date" defaultValue={job?.last_supply_date ?? ""} className="field" />
          </Field>
        )}
        <Field label="Certificate of substantial performance published">
          <input name="substantial_performance_date" type="date" defaultValue={job?.substantial_performance_date ?? ""} className="field" />
        </Field>
        <Field label={role === "sub" ? "Your subcontract completed, abandoned or ended" : "Contract completed, abandoned or ended"}>
          <input name="completion_date" type="date" defaultValue={job?.completion_date ?? ""} className="field" />
        </Field>
        <Field label="Holdback already paid to you" hint="Total holdback released to you so far.">
          <input name="holdback_received" inputMode="decimal" defaultValue={job?.holdback_received ?? 0} className="field" />
        </Field>
      </fieldset>

      <fieldset className="card space-y-4 p-4 md:p-5">
        <legend className="sr-only">Notes</legend>
        <Field label="Notes" hint="Optional">
          <textarea name="notes" rows={3} defaultValue={job?.notes ?? ""} className="field" />
        </Field>
        {job && (
          <label className="flex items-center gap-3">
            <input type="checkbox" name="archived" defaultChecked={job.archived} className="h-5 w-5" />
            <span>Archive this job (finished and fully paid). Archived jobs don&apos;t send reminders.</span>
          </label>
        )}
      </fieldset>

      <Message state={state} />
      <div className="flex flex-wrap gap-3">
        <Submit>{submitLabel}</Submit>
      </div>
    </form>
  );
}

export function InvoiceForm({ action }: { action: Action }) {
  const [state, formAction] = useActionState(action, undefined);
  const [paid, setPaid] = useState(false);
  const today = todayInOntario();
  return (
    <form action={formAction} className="grid gap-4 sm:grid-cols-2">
      <Field label="Invoice number" hint="Optional">
        <input name="number" className="field" />
      </Field>
      <Field label="Amount (before holdback and HST)">
        <input name="amount" required inputMode="decimal" placeholder="$" className="field" />
      </Field>
      <div className="sm:col-span-2">
        <Field label="Date your payer received it" hint="The payment clock starts when a proper invoice is received.">
          <input name="invoice_date" type="date" required defaultValue={today} className="field" />
        </Field>
      </div>
      <label className="flex items-center gap-3 sm:col-span-2">
        <input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} className="h-5 w-5" />
        <span>Already paid</span>
      </label>
      {paid && (
        <>
          <Field label="Date paid">
            <input name="paid_date" type="date" required defaultValue={today} className="field" />
          </Field>
          <Field label="Amount paid" hint="Leave blank if paid in full (less holdback).">
            <input name="paid_amount" inputMode="decimal" placeholder="$" className="field" />
          </Field>
        </>
      )}
      <div className="space-y-3 sm:col-span-2">
        <Message state={state} />
        <Submit>Add invoice</Submit>
      </div>
    </form>
  );
}

export function MarkPaidForm({ action, net }: { action: Action; net: number }) {
  const [state, formAction] = useActionState(action, undefined);
  const [open, setOpen] = useState(false);
  const today = todayInOntario();
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn-secondary">
        Mark paid
      </button>
    );
  return (
    <form action={formAction} className="mt-2 grid w-full gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <Field label="Date paid">
        <input name="paid_date" type="date" required defaultValue={today} className="field" />
      </Field>
      <Field label="Amount paid">
        <input name="paid_amount" inputMode="decimal" defaultValue={net} className="field" />
      </Field>
      <div className="flex gap-2">
        <Submit>Save</Submit>
        <button type="button" onClick={() => setOpen(false)} className="btn-secondary">
          Cancel
        </button>
      </div>
      <div className="sm:col-span-3">
        <Message state={state} />
      </div>
    </form>
  );
}

export function ConfirmButton({
  action,
  label,
  confirmText,
  className = "btn-danger",
}: {
  action: () => Promise<void>;
  label: string;
  confirmText: string;
  className?: string;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking)
    return (
      <button type="button" onClick={() => setAsking(true)} className={className}>
        {label}
      </button>
    );
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <span className="text-sm font-semibold">{confirmText}</span>
      <Submit className="btn-danger">Yes, {label.toLowerCase()}</Submit>
      <button type="button" onClick={() => setAsking(false)} className="btn-secondary">
        Cancel
      </button>
    </form>
  );
}
