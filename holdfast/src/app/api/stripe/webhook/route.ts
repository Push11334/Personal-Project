import { NextResponse, type NextRequest } from "next/server";
import type Stripe from "stripe";
import { env, features } from "@/lib/env";
import { planForPrice, stripe } from "@/lib/server/stripe";
import { adminClient } from "@/lib/server/supabase";

// Stripe tells us when a subscription starts, changes or ends. We copy the plan and status onto the company.
export async function POST(request: NextRequest) {
  if (!features.stripe || !env.stripeWebhookSecret) {
    return NextResponse.json({ error: "Stripe not configured" }, { status: 400 });
  }
  const body = await request.text();
  let event: Stripe.Event;
  try {
    event = stripe().webhooks.constructEvent(body, request.headers.get("stripe-signature") || "", env.stripeWebhookSecret);
  } catch (e) {
    return NextResponse.json({ error: `Bad signature: ${String(e)}` }, { status: 400 });
  }

  if (
    event.type === "customer.subscription.created" ||
    event.type === "customer.subscription.updated" ||
    event.type === "customer.subscription.deleted"
  ) {
    const sub = event.data.object as Stripe.Subscription;
    const customer = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
    const plan = planForPrice(sub.items.data[0]?.price.id);
    const { error } = await adminClient()
      .from("companies")
      .update({
        plan,
        subscription_status: sub.status,
        stripe_subscription_id: sub.id,
      })
      .eq("stripe_customer_id", customer);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}
