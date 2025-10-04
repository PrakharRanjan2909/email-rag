// Message by ID API route
import { requireSession } from "@/lib/auth/session";
import { PrismaClient } from "@prisma/client";
import { sanitizeEmailHtml } from "@/lib/mail/sanitize";

const prisma = new PrismaClient();

export async function GET(_req, { params }) {
  try {
    await requireSession();
    const email = await prisma.email.findUnique({
      where: { id: params.id },
      include: {
        attachments: true,
        summaries: { orderBy: { createdAt: "desc" }, take: 1 },
      },
    });
    if (!email) return new Response("Not found", { status: 404 });

    return Response.json({
      ...email,
      htmlBody: sanitizeEmailHtml(email.htmlBody || ""),
    });
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, error: e.message }), {
      status: 500,
    });
  }
}
