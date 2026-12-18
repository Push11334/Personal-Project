import { NextResponse, type NextRequest } from "next/server";
import { env, features } from "@/lib/env";
import { requireSession } from "@/lib/server/session";
import { stripe } from "@/lib/server/stripe";
import { adminClient } from "@/lib/server/supabase";
import type { PlanId } from "@/lib/types";

export async function POST(request: NextRequest) {
  const form = await request.formData();
  const plan = String(form.get("plan")) as PlanId;
  const price = env.stripePrices[plan];
  if (!features.stripe || !price) {
    return NextResponse.redirect(new URL("/billing?error=stripe", request.url), 303);
  }
  const { profile } = await requireSession();
  if (profile.role !== "owner") return NextResponse.redirect(new URL("/billing?error=owner", request.url), 303);

  let customer = profile.stripe_customer_id;
  if (!customer) {
    const c = await stripe().customers.create({
      email: profile.email,
      name: profile.company_name || profile.full_name || undefined,
      metadata: { company_id: profile.company_id },
    });
    customer = c.id;
    await adminClient().from("companies").update({ stripe_customer_id: customer }).eq("id", profile.company_id);
  }

  // Keep whatever is left of the free trial: no charge until it ends.
  // Stripe needs a trial end at least 48 hours away.
  const trialEnd = Math.floor(new Date(profile.trial_ends_at).getTime() / 1000);
  const minTrial = Math.floor(Date.now() / 1000) + 49 * 3600;

  const session = await stripe().checkout.sessions.create({
    mode: "subscription",
    customer,
    line_items: [{ price, quantity: 1 }],
    subscription_data: {
      metadata: { company_id: profile.company_id },
      ...(trialEnd > minTrial ? { trial_end: trialEnd } : {}),
    },
    automatic_tax: { enabled: false },
    allow_promotion_codes: true,
    client_reference_id: profile.company_id,
    success_url: `${env.appUrl}/billing?success=1`,
    cancel_url: `${env.appUrl}/billing`,
  });
  return NextResponse.redirect(session.url!, 303);
}
