# TrowelPay (step one)

TrowelPay was called Holdfast until Dec 19, 2026. The code folder is still named `holdfast/` because the Vercel project points at it.

Payment and holdback deadline tracking for Ontario general contractors and subcontractors.

This is the first working version: accounts, jobs, invoices, the deadline engine, a dashboard,
email and text reminders, and plans with a 14-day free trial. It works on phones and computers,
and can be added to a phone's home screen like an app.

> **Not legal advice.** The deadline rules in `src/lib/deadlines.ts` were written from public
> summaries of the Construction Act and the January 1, 2026 amendments. They have **not** been
> reviewed by a construction lawyer. The app says so on every deadline screen. After a lawyer
> signs off, set `RULES_REVIEWED_BY_LAWYER = true` in that file.

## Try it (demo mode, no accounts needed)

```bash
cd holdfast
npm install
npm run dev
```

Open http://localhost:3000. With no keys set, TrowelPay runs in **demo mode**:

- You're signed in straight away as a demo user with three sample jobs.
- Data is saved in `holdfast/.data/demo.json` on your computer ("Reset sample data" restores it).
- Reminders aren't sent. They appear in **Settings > Reminder outbox** instead.
- The plan page shows the three plans, but nothing can be charged.

To see it on your phone, run `npm run dev -- -H 0.0.0.0` and open `http://<your computer's IP>:3000`
on a phone on the same Wi-Fi.

Run the deadline engine tests with `npm test`.

## What's in it

| Area | Where |
| --- | --- |
| Deadline engine (payment, holdback, lien, adjudication dates) | `src/lib/deadlines.ts`, tests in `src/lib/deadlines.test.ts` |
| Plain-language rules page for the lawyer check | `/rules` in the app |
| Dashboard, jobs, job detail, deadlines, settings, billing pages | `src/app/(app)/` |
| Sign in, sign up, password reset (Supabase) | `src/app/login`, `src/app/actions.ts` |
| Database tables and security rules | `supabase/migrations/0001_init.sql` |
| Daily reminders (Postmark email, Twilio text) | `src/lib/server/reminders.ts`, `src/app/api/cron/reminders` |
| Stripe checkout, billing portal, webhook | `src/app/api/stripe/` |

### How the deadlines work

For each invoice, TrowelPay works out when the payer must pay (28 days for an owner paying a GC;
an estimated 35 days for a GC paying a sub), the owner's dispute windows, and the GC's
pay-your-subs and notice dates. For each job it works out the annual holdback release dates
(new for contracts from 2026), the final holdback release after liens expire, and the lien
preservation (60 days) and perfection (90 more days) deadlines, plus the 90-day adjudication
window. See the **How dates are worked out** page in the app for the full list.

Known simplifications: deadlines falling on weekends or holidays aren't moved; contract terms
that shorten payment periods aren't read; contracts before July 1, 2018 get no prompt payment dates.

## Going live later: accounts and keys

Nothing below is needed to try the app. Each service switches on by itself once its keys are set
(copy `.env.example` to `.env.local` locally, or add them in Vercel > Project > Settings >
Environment Variables).

1. **Supabase** (free tier): sign-in and database.
   - Create a project in the Canada (Central) region.
   - In SQL Editor, run `supabase/migrations/0001_init.sql`.
   - In Authentication > URL Configuration, set the Site URL to your app address and add
     `<app address>/auth/callback` as a redirect URL.
   - Copy the Project URL, anon key and service role key into the three `SUPABASE` variables.
2. **Vercel** (free Hobby plan to start): hosting.
   - Import the `personal-project` repo, set **Root Directory** to `holdfast`.
   - Add the environment variables, including `NEXT_PUBLIC_APP_URL` and a random `CRON_SECRET`.
   - `vercel.json` runs the reminder job daily at 12:00 UTC (7 a.m. Toronto in winter).
3. **Postmark** (email): verify your sending domain, create a server, and set
   `POSTMARK_SERVER_TOKEN` and `EMAIL_FROM`.
4. **Twilio** (texts): buy a Canadian number and set the three `TWILIO` variables.
   Canadian business texting may need sender registration first.
5. **Stripe** (payments):
   - Create one product with three monthly CAD prices ($99, $199, $299) and copy the price IDs
     into `STRIPE_PRICE_STARTER`, `STRIPE_PRICE_CREW` and `STRIPE_PRICE_PRO`.
   - Add a webhook to `<app address>/api/stripe/webhook` for `customer.subscription.created`,
     `customer.subscription.updated` and `customer.subscription.deleted`, and copy its signing
     secret into `STRIPE_WEBHOOK_SECRET`.
   - Turn on the Customer Portal (Settings > Billing > Customer portal).
   - Set up HST collection in Stripe Tax before charging real customers.

## Security

- **Company data walls.** Every job, invoice and reminder belongs to a company. Postgres row level
  security (in `supabase/migrations/0001_init.sql`) only lets members of that company read or
  change it, even if the app code has a bug. Only owners can rename the company or change billing.
- **Two-step login.** Account owners must set up an authenticator app (Google Authenticator,
  1Password, Authy) before they can use the app. The database also refuses an owner's changes
  unless their session passed the code check (Supabase `aal2`). Other members can turn it on in
  Settings > Security. `REQUIRE_OWNER_MFA=false` switches the owner rule off for testing.
- **Tests.** `npm test` checks the deadline engine and the code generator. `scripts/test-rls.sh`
  spins up a throwaway local Postgres and runs 21 checks that one company can't see or change
  another's data (needs `postgresql` installed; run as a non-root user).
- **Headers.** `next.config.ts` sets HSTS, blocks framing, and limits where forms can post.
- **Dependabot** (`.github/dependabot.yml`) opens weekly pull requests for package updates.
- **Secrets** live only in environment variables. The service role key and Stripe secret are
  only read on the server. Never commit `.env.local`.

When you create the Supabase project, also turn on: Authentication > Providers > Email >
leaked password protection and a minimum password length of 10; Authentication > Multi-factor >
TOTP enabled; Authentication > Rate limits (defaults are fine); and point-in-time backups once on
a paid plan. Turn on two-step login for your own Supabase, Vercel, Stripe and GitHub accounts.

### How the trial and plans work

Everyone gets 14 days of full access from sign-up, with no card. Picking a plan during the trial
opens Stripe Checkout with the rest of the trial kept, so the first charge lands when the trial
ends. When a trial ends with no plan, jobs become read-only and reminders pause. Plans cap active
jobs: Starter 5, Crew 20, Pro unlimited.
