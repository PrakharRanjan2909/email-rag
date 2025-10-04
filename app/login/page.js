// Login page
"use client";
import { signIn } from "next-auth/react";

export default function LoginPage() {
  return (
    <main className="p-8 flex items-center justify-center min-h-[60vh]">
      <button
        onClick={() => signIn("azure-ad")}
        className="px-4 py-2 rounded-md bg-black text-white"
      >
        Sign in with Microsoft
      </button>
    </main>
  );
}
