import { NextResponse, type NextRequest } from "next/server";
import { env, isDemo } from "@/lib/env";
import { runRemindersFor } from "@/lib/server/reminders";
import { demoStore, supabaseStore } from "@/lib/server/store";
import { adminClient } from "@/lib/server/supabase";
import type { Profile } from "@/lib/types";

// Called once a day by Vercel Cron (see vercel.json). Vercel sends the CRON_SECRET as a bearer token.
export async function GET(request: NextRequest) {
  if (!env.cronSecret || request.headers.get("authorization") !== `Bearer ${env.cronSecret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  if (isDemo) {
    const store = demoStore();
    const profile = await store.getProfile();
    const run = profile ? await runRemindersFor(store, profile) : null;
    return NextResponse.json({ mode: "demo", run });
  }

  const db = adminClient();
  const { data, error } = await db.from("profiles").select("*");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const results: { user: string; items: number; error?: string }[] = [];
  for (const profile of data as Profile[]) {
    try {
      const run = await runRemindersFor(supabaseStore(db, profile.id), profile);
      results.push({ user: profile.id, items: run.items });
    } catch (e) {
      results.push({ user: profile.id, items: 0, error: String(e) });
    }
  }
  return NextResponse.json({ users: results.length, sent: results.filter((r) => r.items > 0).length, errors: results.filter((r) => r.error) });
}
