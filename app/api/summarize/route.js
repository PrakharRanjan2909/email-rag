import { requireSession } from "@/lib/auth/session";
import { PrismaClient } from "@prisma/client";
import { summarizeEmailWithProvider, summarizeEmail } from "@/lib/llm";

const prisma = new PrismaClient();

export async function POST(req) {
  try {
    await requireSession();
    const { emailIds = [], provider } = await req.json();

    if (!Array.isArray(emailIds) || emailIds.length === 0) {
      return new Response(
        JSON.stringify({ ok: false, error: "emailIds required" }),
        { status: 400 }
      );
    }

    const emails = await prisma.email.findMany({
      where: { id: { in: emailIds } },
    });
    const results = [];

    for (const e of emails) {
      const fn = provider ? summarizeEmailWithProvider : summarizeEmail;
      const sum = await fn({
        subject: e.subject,
        text: e.textBody,
        html: e.htmlBody,
        ...(provider ? { provider } : {}),
      });

      const row = await prisma.emailSummary.create({
        data: {
          emailId: e.id,
          summaryText: sum.summaryText,
          actionsJson: sum.actionsJson,
          entitiesJson: sum.entitiesJson,
          model: sum.model,
          promptHash: sum.promptHash,
        },
      });

      results.push({
        emailId: e.id,
        summaryId: row.id,
        summaryText: row.summaryText,
        model: row.model,
      });
    }

    return Response.json({ ok: true, results });
  } catch (e) {
    const status = e.status || 500;
    return new Response(JSON.stringify({ ok: false, error: e.message }), {
      status,
    });
  }
}
