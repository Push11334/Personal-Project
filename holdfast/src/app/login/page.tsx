import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";
import { Logo } from "@/components/Logo";
import { isDemo } from "@/lib/env";
import { getStore } from "@/lib/server/session";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  if (!isDemo && (await getStore())) redirect("/dashboard");

  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <section
        className="hidden flex-col justify-center bg-deep p-12 text-white lg:flex"
        style={{
          backgroundImage:
            "linear-gradient(rgba(255,255,255,.06) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.06) 1px,transparent 1px)",
          backgroundSize: "32px 32px",
        }}
      >
        <Logo />
        <h1 className="mt-10 max-w-lg text-5xl">Get paid on every job, including the 10% they hold back</h1>
        <p className="mt-4 max-w-md text-lg opacity-90">
          TrowelPay tracks every payment, holdback and lien deadline under Ontario&apos;s Construction Act and reminds you
          before you lose the right to collect.
        </p>
      </section>

      <section className="flex flex-col justify-center px-5 py-10 sm:px-10">
        <div className="mx-auto w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <Logo />
            <p className="mt-3 text-mute">Payment and holdback deadlines for Ontario contractors and subcontractors.</p>
          </div>
          {sp.error === "link" && (
            <p className="mb-4 rounded-md bg-badbg px-3 py-2 text-sm text-badink">That link has expired. Please try again.</p>
          )}
          {isDemo ? (
            <div className="card space-y-4 p-5">
              <h2 className="text-2xl">Demo mode</h2>
              <p className="text-mute">
                Sign-in isn&apos;t connected yet, so TrowelPay opens straight into a demo account with sample jobs. Your
                changes are saved in this browser only.
              </p>
              <Link href="/dashboard" className="btn-primary w-full">
                Open the demo
              </Link>
            </div>
          ) : (
            <AuthForm />
          )}
        </div>
      </section>
    </div>
  );
}
