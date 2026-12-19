import "server-only";
import { createHmac } from "crypto";
import { cookies } from "next/headers";
import QRCode from "qrcode";
import { isDemo } from "../env";
import type { Profile } from "../types";
import { getDemoMfa, setDemoMfa } from "./store";
import { userClient } from "./supabase";
import { newSecret, otpauthUri, verifyCode } from "./totp";

/**
 * Two-step login with an authenticator app (Google Authenticator, 1Password, Authy...).
 * With Supabase connected, Supabase stores the secret and checks codes, and the
 * database itself refuses company data until the second step is done.
 * In demo mode the same flow runs locally so it can be tried without accounts.
 */

export interface MfaStatus {
  /** This person has an authenticator app set up. */
  enabled: boolean;
  /** This sign-in has passed the second step. */
  verified: boolean;
  /** Their company requires owners to use it and they are an owner. */
  required: boolean;
}

export interface MfaSetup {
  factorId: string;
  qr: string; // image data URL
  secret: string;
}

const DEMO_COOKIE = "hf_mfa";

function demoToken(secret: string) {
  return createHmac("sha256", secret).update("trowelpay-mfa-ok").digest("base64url");
}

async function setDemoVerified(secret: string | null) {
  const jar = await cookies();
  if (secret) {
    jar.set(DEMO_COOKIE, demoToken(secret), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 12 });
  } else {
    jar.delete(DEMO_COOKIE);
  }
}

/** Owner two-step login is enforced once real sign-in is connected (it can't be skipped in the database). */
export function ownerMfaEnforced() {
  return !isDemo && process.env.REQUIRE_OWNER_MFA !== "false";
}

export async function mfaStatus(profile: Profile): Promise<MfaStatus> {
  const required = ownerMfaEnforced() && profile.role === "owner" && profile.require_owner_mfa;
  if (isDemo) {
    const { secret } = await getDemoMfa();
    const token = (await cookies()).get(DEMO_COOKIE)?.value;
    return { enabled: !!secret, verified: !!secret && token === demoToken(secret), required };
  }
  const db = await userClient();
  const { data, error } = await db.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error) throw new Error(error.message);
  return {
    enabled: data.nextLevel === "aal2",
    verified: data.currentLevel === "aal2",
    required,
  };
}

/** Step 1 of setting up: make a new secret and a QR code to scan. */
export async function startSetup(profile: Profile): Promise<MfaSetup> {
  if (isDemo) {
    const secret = newSecret();
    const mfa = await getDemoMfa();
    await setDemoMfa({ ...mfa, pending: secret });
    const qr = await QRCode.toDataURL(otpauthUri(secret, profile.email), { margin: 1, width: 220 });
    return { factorId: "demo", qr, secret };
  }
  const db = await userClient();
  // Clear out any half-finished setup first.
  const { data: list } = await db.auth.mfa.listFactors();
  for (const f of list?.all ?? []) {
    if (f.factor_type === "totp" && f.status === "unverified") await db.auth.mfa.unenroll({ factorId: f.id });
  }
  const { data, error } = await db.auth.mfa.enroll({ factorType: "totp", friendlyName: `TrowelPay ${new Date().toISOString().slice(0, 10)}` });
  if (error) throw new Error(error.message);
  return { factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
}

/** Step 2: check the first code from the app, which turns two-step login on. */
export async function finishSetup(factorId: string, code: string): Promise<string | null> {
  if (isDemo) {
    const mfa = await getDemoMfa();
    if (!mfa.pending || !verifyCode(mfa.pending, code)) return "That code didn't match. Check the app and try the newest code.";
    await setDemoMfa({ secret: mfa.pending, pending: null });
    await setDemoVerified(mfa.pending);
    return null;
  }
  const db = await userClient();
  const { error } = await db.auth.mfa.challengeAndVerify({ factorId, code: code.replace(/\D/g, "") });
  return error ? "That code didn't match. Check the app and try the newest code." : null;
}

/** The second step at sign-in. */
export async function verifySignIn(code: string): Promise<string | null> {
  if (isDemo) {
    const { secret } = await getDemoMfa();
    if (!secret || !verifyCode(secret, code)) return "That code didn't match. Try the newest code in your app.";
    await setDemoVerified(secret);
    return null;
  }
  const db = await userClient();
  const { data } = await db.auth.mfa.listFactors();
  const factor = data?.totp?.[0];
  if (!factor) return "No authenticator app is set up on this account.";
  const { error } = await db.auth.mfa.challengeAndVerify({ factorId: factor.id, code: code.replace(/\D/g, "") });
  return error ? "That code didn't match. Try the newest code in your app." : null;
}

/** Turn two-step login off. Needs a current code, so a stolen password alone can't do it. */
export async function disable(profile: Profile, code: string): Promise<string | null> {
  if (ownerMfaEnforced() && profile.role === "owner" && profile.require_owner_mfa) {
    return "Account owners must keep two-step login on.";
  }
  if (isDemo) {
    const mfa = await getDemoMfa();
    if (!mfa.secret || !verifyCode(mfa.secret, code)) return "That code didn't match.";
    await setDemoMfa({ secret: null, pending: null });
    await setDemoVerified(null);
    return null;
  }
  const err = await verifySignIn(code);
  if (err) return err;
  const db = await userClient();
  const { data } = await db.auth.mfa.listFactors();
  for (const f of data?.totp ?? []) {
    const { error } = await db.auth.mfa.unenroll({ factorId: f.id });
    if (error) return error.message;
  }
  return null;
}

/** Demo only: forget that this browser passed the second step, to try the sign-in prompt. */
export async function lockDemo() {
  if (isDemo) await setDemoVerified(null);
}
