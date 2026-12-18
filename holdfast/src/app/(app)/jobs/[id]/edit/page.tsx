import { notFound } from "next/navigation";
import { updateJob } from "@/app/actions";
import { JobForm } from "@/components/forms";
import { PageTitle } from "@/components/ui";
import { requireSession } from "@/lib/server/session";

export const metadata = { title: "Edit job" };

export default async function EditJob({ params }: PageProps<"/jobs/[id]/edit">) {
  const { id } = await params;
  const { store } = await requireSession();
  const job = await store.getJob(id);
  if (!job) notFound();
  return (
    <div className="max-w-3xl">
      <PageTitle title="Edit job" sub={job.name} />
      <JobForm action={updateJob.bind(null, job.id)} job={job} submitLabel="Save changes" />
    </div>
  );
}
