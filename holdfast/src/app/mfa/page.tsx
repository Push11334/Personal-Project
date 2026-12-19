import { redirect } from "next/navigation";
import { signOut } from "@/app/actions";
import { Logo } from "@/components/Logo";
import { MfaChallengeForm } from "@/components/Security";
import { isDemo } from "@/lib/env";
import { mfaStatus } from "@/lib/server/mfa";
import { getStore } from "@/lib/server/session";

export const metadata = { title: "Enter your code" };

export default async function MfaPage() {
  const store = await getStore();
  if (!store) redirect("/login");
  const profile = await store.getProfile();
  if (!profile) redirect("/login");
  const status = await mfaStatus(profile);
  if (!status.enabled || status.verified) redirect("/dashboard");

  return (
    <div className="grid min-h-dvh place-items-center px-5 py-10">
      <div className="w-full max-w-sm">
        <Logo />
        <div className="card mt-6 space-y-4 p-5">
          <h1 className="text-3xl">Enter your code</h1>
          <p className="text-mute">Open your authenticator app and enter the 6-digit code for TrowelPay.</p>
          <MfaChallengeForm />
        </div>
        {!isDemo && (
          <form action={signOut} className="mt-4 text-center">
            <button className="text-sm font-semibold text-brand2">Sign out</button>
          </form>
        )}
      </div>
    </div>
  );
}
