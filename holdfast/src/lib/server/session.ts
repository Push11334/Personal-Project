import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { isDemo } from "../env";
import { accessFor, type Access } from "../plans";
import type { Profile } from "../types";
import { demoStore, supabaseStore, type Store } from "./store";
import { userClient } from "./supabase";

export interface Session {
  store: Store;
  profile: Profile;
  access: Access;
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

export const requireSession = cache(async (): Promise<Session> => {
  const store = await getStore();
  if (!store) redirect("/login");
  const profile = await store.getProfile();
  if (!profile) redirect("/login?error=profile");
  return { store, profile, access: accessFor(profile) };
});
