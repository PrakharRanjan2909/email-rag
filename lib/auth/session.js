import { auth } from "@/auth";

export async function getSession() {
  return auth();
}

export async function requireSession() {
  const session = await auth();
  if (!session?.accessToken) {
    const err = new Error("Unauthorized");
    err.status = 401;
    throw err;
  }
  return session;
}
