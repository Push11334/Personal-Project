import Link from "next/link";

export default function NotFound() {
  return (
    <div className="grid min-h-dvh place-items-center p-6 text-center">
      <div>
        <h1 className="text-4xl">Not found</h1>
        <p className="mt-2 text-mute">That page or job doesn&apos;t exist.</p>
        <Link href="/dashboard" className="btn-primary mt-4">
          Back to dashboard
        </Link>
      </div>
    </div>
  );
}
