import type { PlanId, Profile } from "./types";

export const TRIAL_DAYS = 14;

export const PLANS: { id: PlanId; name: string; price: number; maxJobs: number | null; blurb: string }[] = [
  { id: "starter", name: "Starter", price: 99, maxJobs: 5, blurb: "1 to 5 active jobs" },
  { id: "crew", name: "Crew", price: 199, maxJobs: 20, blurb: "6 to 20 active jobs" },
  { id: "pro", name: "Pro", price: 299, maxJobs: null, blurb: "More than 20 active jobs" },
];

export type Access = {
  state: "trial" | "active" | "past_due" | "expired";
  canEdit: boolean;
  remindersOn: boolean;
  trialDaysLeft: number;
  maxJobs: number | null;
  planName: string;
};

export function accessFor(p: Profile, now: Date = new Date()): Access {
  const active = p.subscription_status === "active" || p.subscription_status === "trialing";
  const plan = PLANS.find((x) => x.id === p.plan);
  const msLeft = new Date(p.trial_ends_at).getTime() - now.getTime();
  const trialDaysLeft = Math.max(0, Math.ceil(msLeft / 86400000));
  if (active && plan) {
    return { state: "active", canEdit: true, remindersOn: true, trialDaysLeft, maxJobs: plan.maxJobs, planName: plan.name };
  }
  if (p.subscription_status === "past_due" && plan) {
    return { state: "past_due", canEdit: true, remindersOn: true, trialDaysLeft, maxJobs: plan.maxJobs, planName: plan.name };
  }
  if (msLeft > 0) {
    return { state: "trial", canEdit: true, remindersOn: true, trialDaysLeft, maxJobs: null, planName: "Free trial" };
  }
  return { state: "expired", canEdit: false, remindersOn: false, trialDaysLeft: 0, maxJobs: 0, planName: "Trial ended" };
}
