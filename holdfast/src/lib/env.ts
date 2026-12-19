// Central place for configuration. TrowelPay runs without any outside accounts
// ("demo mode"); each service switches on as soon as its keys are set.

export const env = {
  appUrl: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "",
  supabaseServiceKey: process.env.SUPABASE_SERVICE_ROLE_KEY || "",
  postmarkToken: process.env.POSTMARK_SERVER_TOKEN || "",
  emailFrom: process.env.EMAIL_FROM || "",
  twilioSid: process.env.TWILIO_ACCOUNT_SID || "",
  twilioToken: process.env.TWILIO_AUTH_TOKEN || "",
  twilioFrom: process.env.TWILIO_FROM_NUMBER || "",
  stripeSecret: process.env.STRIPE_SECRET_KEY || "",
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET || "",
  stripePrices: {
    starter: process.env.STRIPE_PRICE_STARTER || "",
    crew: process.env.STRIPE_PRICE_CREW || "",
    pro: process.env.STRIPE_PRICE_PRO || "",
  },
  cronSecret: process.env.CRON_SECRET || "",
  demoDataDir: process.env.DEMO_DATA_DIR || "",
};

export const features = {
  supabase: !!(env.supabaseUrl && env.supabaseAnonKey),
  email: !!(env.postmarkToken && env.emailFrom),
  sms: !!(env.twilioSid && env.twilioToken && env.twilioFrom),
  stripe: !!(env.stripeSecret && env.stripePrices.starter && env.stripePrices.crew && env.stripePrices.pro),
};

/** Demo mode: no Supabase keys, so data is kept in a local file for one demo user. */
export const isDemo = !features.supabase;
