// app/page.js (server component)
import Link from "next/link";
import { auth } from "@/auth";

export default async function HomePage() {
  const session = await auth();
  const href = session ? "/dashboard" : "/login";

  return (
    <main className="p-8">
      <h1 className="text-2xl font-semibold mb-4">TS Mail Summarizer</h1>
      <p className="mb-6">
        Sign in with your company account to view summaries.
      </p>
      <Link href={href} className="underline">
        Go to Dashboard
      </Link>
    </main>
  );
}
