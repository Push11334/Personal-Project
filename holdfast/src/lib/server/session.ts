import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { isDemo } from "../env";
import { accessFor, type Access } from "../plans";
import type { Profile } from "../types";
import { demoStore, supabaseStore, type Store } from "./store";
import { userClient } from "./supabase";
import { mfaStatus, type MfaStatus } from "./mfa";

export interface Session {
  store: Store;
  profile: Profile;
  access: Access;
  mfa: MfaStatus;
}

/** The signed-in user's store, or null if nobody is signed in. Cached per request. */
export const getStore = cache(async (): Promise<Store | null> => {
  // Always render per request: these pages show live, per-user data.
  await connection();
  if (isDemo) return demoStore();
  const db = await userClient();
  const { data } = await db.auth.getUser();
  if (!data.user) return null;
  return supabaseStore(db, data.user.id);
});

/**
 * The signed-in person, their company and their plan. Sends them to sign in, to the
 * two-step login prompt, or to set up two-step login (owners, when required) first.
 * Pass allowMfaSetup = true only on the page where they set it up.
 */
export const requireSession = cache(async (allowMfaSetup: boolean = false): Promise<Session> => {
  const store = await getStore();
  if (!store) redirect("/login");
  const profile = await store.getProfile();
  if (!profile) redirect("/login?error=profile");
  const mfa = await mfaStatus(profile);
  if (mfa.enabled && !mfa.verified) redirect("/mfa");
  if (mfa.required && !mfa.enabled && !allowMfaSetup) redirect("/settings/security?required=1");
  return { store, profile, access: accessFor(profile), mfa };
});
