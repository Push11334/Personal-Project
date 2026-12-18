import "server-only";
import Stripe from "stripe";
import { env } from "../env";
import type { PlanId } from "../types";

let client: Stripe | null = null;
export function stripe(): Stripe {
  if (!client) client = new Stripe(env.stripeSecret);
  return client;
}

export function planForPrice(priceId: string | undefined): PlanId | null {
  if (!priceId) return null;
  const hit = (Object.entries(env.stripePrices) as [PlanId, string][]).find(([, id]) => id === priceId);
  return hit ? hit[0] : null;
}
