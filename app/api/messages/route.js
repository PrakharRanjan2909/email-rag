// Messages API route
import { requireSession } from "@/lib/auth/session";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export async function GET(req) {
  try {
    await requireSession();
    const { searchParams } = new URL(req.url);
    const page = parseInt(searchParams.get("page") || "1", 10);
    const pageSize = parseInt(searchParams.get("pageSize") || "20", 10);
    const sender = (searchParams.get("sender") || "").toLowerCase();
    const hasAttachments = searchParams.get("attachments");
    const forwarded = searchParams.get("forwarded");
    const from = searchParams.get("from");
    const to = searchParams.get("to");

    const where = {};
    if (sender)
      where.OR = [
        { fromAddress: sender },
        { textBody: { contains: sender, mode: "insensitive" } },
        { htmlBody: { contains: sender, mode: "insensitive" } },
      ];
    if (hasAttachments === "true") where.hasAttachments = true;
    if (forwarded === "true") where.isForwarded = true;
    if (from) where.sentAt = { gte: new Date(from) };
    if (to) where.sentAt = { ...(where.sentAt || {}), lte: new Date(to) };

    const [total, items] = await Promise.all([
      prisma.email.count({ where }),
      prisma.email.findMany({
        where,
        orderBy: { sentAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { summaries: { orderBy: { createdAt: "desc" }, take: 1 } },
      }),
    ]);

    return Response.json({
      page,
      pageSize,
      total,
      items: items.map((e) => ({
        id: e.id,
        subject: e.subject,
        from: e.fromAddress,
        sentAt: e.sentAt,
        snippet: e.snippet,
        isForwarded: e.isForwarded,
        hasAttachments: e.hasAttachments,
        summary: e.summaries?.[0]?.summaryText || null,
        model: e.summaries?.[0]?.model || null, // ← add this
      })),
    });
  } catch (e) {
    const status = e.status || 500;
    return new Response(JSON.stringify({ ok: false, error: e.message }), {
      status,
    });
  }
}
