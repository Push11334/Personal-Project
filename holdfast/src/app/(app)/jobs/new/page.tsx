import Link from "next/link";
import { createJob } from "@/app/actions";
import { JobForm } from "@/components/forms";
import { PageTitle } from "@/components/ui";
import { requireSession } from "@/lib/server/session";

export const metadata = { title: "Add a job" };

export default async function NewJob() {
  const { access } = await requireSession();
  if (!access.canEdit) {
    return (
      <>
        <PageTitle title="Add a job" />
        <p className="card p-4">
          Your free trial has ended.{" "}
          <Link href="/billing" className="font-semibold text-brand2 underline">
            Pick a plan
          </Link>{" "}
          to add jobs.
        </p>
      </>
    );
  }
  return (
    <div className="max-w-3xl">
      <PageTitle title="Add a job" sub="About 2 minutes. You can add invoices on the next screen." />
      <JobForm action={createJob} submitLabel="Save job" />
    </div>
  );
}
