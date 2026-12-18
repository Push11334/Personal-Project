import { NextResponse, type NextRequest } from "next/server";
import { env, features } from "@/lib/env";
import { requireSession } from "@/lib/server/session";
import { stripe } from "@/lib/server/stripe";

export async function POST(request: NextRequest) {
  const { profile } = await requireSession();
  if (!features.stripe || !profile.stripe_customer_id || profile.role !== "owner") {
    return NextResponse.redirect(new URL("/billing?error=stripe", request.url), 303);
  }
  const session = await stripe().billingPortal.sessions.create({
    customer: profile.stripe_customer_id,
    return_url: `${env.appUrl}/billing`,
  });
  return NextResponse.redirect(session.url, 303);
}
