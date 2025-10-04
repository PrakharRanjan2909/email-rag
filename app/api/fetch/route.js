// import { requireSession } from "@/lib/auth/session";
// import {
//   graphDeltaInbox,
//   graphGetAttachments,
//   graphListMessagesBySender,
// } from "@/lib/graph";
// import { parseForwardInfo } from "@/lib/mail/forwardParse";
// import { sanitizeEmailHtml, snippetFromText } from "@/lib/mail/sanitize";
// import { summarizeEmailWithProvider, summarizeEmail } from "@/lib/llm";
// import { PrismaClient } from "@prisma/client";

// const prisma = new PrismaClient();

// export async function POST(req) {
//   try {
//     const session = await requireSession();
//     const { senderEmail, mode = "backfill", provider } = await req.json();
//     if (!senderEmail) {
//       return new Response(
//         JSON.stringify({ ok: false, error: "senderEmail is required" }),
//         { status: 400 }
//       );
//     }

//     // 1) Ensure user + mailbox rows
//     const user = await prisma.user.upsert({
//       where: { email: session.user.email },
//       update: { provider: "azure-ad", tenantId: session.tenantId || "" },
//       create: {
//         email: session.user.email,
//         provider: "azure-ad",
//         tenantId: session.tenantId || "",
//       },
//     });

//     const mailbox = await prisma.mailbox.upsert({
//       where: { userId: user.id },
//       update: {},
//       create: { userId: user.id },
//     });

//     let fetched = 0;
//     let summarized = 0;
//     let updatedDeltaToken = mailbox.deltaToken;

//     // Keep a list of Email DB IDs that need summarization
//     const toSummarizeIds = new Set();

//     if (mode === "backfill") {
//       let page = await graphListMessagesBySender(
//         session.accessToken,
//         senderEmail,
//         25
//       );
//       while (true) {
//         for (const m of page.value || []) {
//           const result = await upsertMessage(
//             prisma,
//             user.id,
//             m,
//             session.accessToken,
//             null,
//             senderEmail
//           );
//           if (result?.emailId) {
//             fetched++;
//             if (result.needsSummary) toSummarizeIds.add(result.emailId);
//           }
//         }
//         if (!page["@odata.nextLink"]) break;
//         const next = page["@odata.nextLink"].replace(
//           "https://graph.microsoft.com/v1.0",
//           ""
//         );
//         page = await fetchNext(session.accessToken, next);
//       }
//     } else if (mode === "delta") {
//       let page = await (async () => {
//         if (mailbox.deltaToken)
//           return fetchNext(
//             session.accessToken,
//             mailbox.deltaToken.replace("https://graph.microsoft.com/v1.0", "")
//           );
//         return graphDeltaInbox(session.accessToken);
//       })();

//       while (true) {
//         for (const m of page.value || []) {
//           const result = await upsertMessage(
//             prisma,
//             user.id,
//             m,
//             session.accessToken,
//             senderEmail,
//             senderEmail
//           );
//           if (result?.emailId) {
//             fetched++;
//             if (result.needsSummary) toSummarizeIds.add(result.emailId);
//           }
//         }
//         if (page["@odata.nextLink"]) {
//           page = await fetchNext(
//             session.accessToken,
//             page["@odata.nextLink"].replace(
//               "https://graph.microsoft.com/v1.0",
//               ""
//             )
//           );
//         } else if (page["@odata.deltaLink"]) {
//           updatedDeltaToken = page["@odata.deltaLink"];
//           break;
//         } else {
//           break;
//         }
//       }
//     }

//     // Summarize any emails that lack summaries (new OR previously unsummarized)
//     if (toSummarizeIds.size > 0) {
//       const ids = Array.from(toSummarizeIds);
//       const emails = await prisma.email.findMany({
//         where: { id: { in: ids } },
//       });

//       for (const e of emails) {
//         // If a summary already exists (race or prior run), skip
//         const has = await prisma.emailSummary.findFirst({
//           where: { emailId: e.id },
//         });
//         if (has) continue;

//         const fn = provider ? summarizeEmailWithProvider : summarizeEmail;
//         const sum = await fn({
//           subject: e.subject,
//           text: e.textBody,
//           html: e.htmlBody,
//           ...(provider ? { provider } : {}),
//         });

//         await prisma.emailSummary.create({
//           data: {
//             emailId: e.id,
//             summaryText: sum.summaryText,
//             actionsJson: sum.actionsJson,
//             entitiesJson: sum.entitiesJson,
//             model: sum.model,
//             promptHash: sum.promptHash,
//           },
//         });
//         summarized++;
//       }
//     }

//     if (updatedDeltaToken && updatedDeltaToken !== mailbox.deltaToken) {
//       await prisma.mailbox.update({
//         where: { id: mailbox.id },
//         data: { deltaToken: updatedDeltaToken, lastSyncedAt: new Date() },
//       });
//     }

//     return Response.json({ ok: true, fetched, summarized });
//   } catch (e) {
//     const status = e.status || 500;
//     return new Response(JSON.stringify({ ok: false, error: e.message }), {
//       status,
//     });
//   }
// }

// async function fetchNext(accessToken, relativePath) {
//   const res = await fetch(`https://graph.microsoft.com/v1.0${relativePath}`, {
//     headers: { Authorization: `Bearer ${accessToken}` },
//   });
//   if (!res.ok) throw new Error(`Graph paging error: ${res.status}`);
//   return res.json();
// }

// /**
//  * Upserts a message.
//  * Returns: { emailId, needsSummary } when email matches sender criteria
//  * - needsSummary true if this is new or has no summary yet
//  */
// async function upsertMessage(
//   prisma,
//   userId,
//   m,
//   accessToken,
//   filterSender,
//   indexSender
// ) {
//   const fromAddr = (m.from?.emailAddress?.address || "").toLowerCase();
//   const toAddrs = (m.toRecipients || [])
//     .map((r) => r.emailAddress?.address)
//     .filter(Boolean)
//     .join(", ");
//   const ccAddrs = (m.ccRecipients || [])
//     .map((r) => r.emailAddress?.address)
//     .filter(Boolean)
//     .join(", ");

//   // Sanitize and extract snippet
//   const htmlBody =
//     m.body?.contentType === "html" ? m.body?.content || null : null;
//   const textBody =
//     m.body?.contentType === "text" ? m.body?.content || null : null;

//   const cleanHtml = htmlBody ? sanitizeEmailHtml(htmlBody) : null;
//   const snippet = snippetFromText(textBody || strip(cleanHtml || ""));

//   // Forward detection
//   const { isForwarded, embeddedFrom } = parseForwardInfo({
//     subject: m.subject || "",
//     textBody: textBody || "",
//     htmlBody: cleanHtml || "",
//   });

//   // In delta mode with filterSender, skip if not matching sender (including embedded)
//   if (filterSender) {
//     const s = filterSender.toLowerCase();
//     const containsSender =
//       fromAddr === s ||
//       (embeddedFrom && embeddedFrom === s) ||
//       (textBody && textBody.toLowerCase().includes(s)) ||
//       (cleanHtml && cleanHtml.toLowerCase().includes(s));
//     if (!containsSender) return null;
//   }

//   // Attachments (optional detail)
//   let hasAttachments = !!m.hasAttachments;
//   if (m.hasAttachments) {
//     try {
//       const att = await graphGetAttachments(accessToken, m.id);
//       hasAttachments = Array.isArray(att?.value) && att.value.length > 0;
//     } catch {
//       /* ignore attachment errors */
//     }
//   }

//   // Upsert the email
//   const existing = await prisma.email.findUnique({
//     where: { messageId: m.internetMessageId },
//   });
//   const data = {
//     userId,
//     threadId: m.conversationId || null,
//     subject: m.subject || "",
//     fromAddress: fromAddr,
//     toAddresses: toAddrs,
//     ccAddresses: ccAddrs || null,
//     sentAt: m.sentDateTime ? new Date(m.sentDateTime) : new Date(),
//     isForwarded,
//     hasAttachments,
//     rawHeaders: JSON.stringify({
//       internetMessageHeaders: m.internetMessageHeaders || [],
//     }),
//     htmlBody: cleanHtml,
//     textBody: textBody || null,
//     snippet,
//     providerUid: m.id,
//   };

//   let emailId;
//   if (existing) {
//     const updated = await prisma.email.update({
//       where: { messageId: m.internetMessageId },
//       data,
//     });
//     emailId = updated.id;
//   } else {
//     const created = await prisma.email.create({
//       data: {
//         ...data,
//         messageId: m.internetMessageId,
//       },
//     });
//     emailId = created.id;
//   }

//   // Determine if this email needs a summary
//   const hasSummary = await prisma.emailSummary.findFirst({
//     where: { emailId },
//   });
//   return { emailId, needsSummary: !hasSummary };
// }

// function strip(html) {
//   return (html || "")
//     .replace(/<style[\s\S]*?<\/style>/gi, " ")
//     .replace(/<script[\s\S]*?<\/script>/gi, " ")
//     .replace(/<[^>]+>/g, " ")
//     .replace(/\s+/g, " ")
//     .trim();
// }
// app/api/fetch/route.js
import { requireSession } from "@/lib/auth/session";
import {
  graphDeltaInbox,
  graphGetAttachments,
  graphListMessagesBySender,
} from "@/lib/graph";
import { parseForwardInfo } from "@/lib/mail/forwardParse";
import { sanitizeEmailHtml, snippetFromText } from "@/lib/mail/sanitize";
import { summarizeEmailWithProvider, summarizeEmail } from "@/lib/llm";
import { exportEmailToS3 } from "@/lib/kb/export";
import { bedrockAgent, StartIngestionJobCommand } from "@/lib/aws";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export async function POST(req) {
  try {
    const session = await requireSession();
    const { senderEmail, mode = "backfill", provider } = await req.json();

    if (!senderEmail) {
      return new Response(
        JSON.stringify({ ok: false, error: "senderEmail is required" }),
        { status: 400 }
      );
    }

    // 1) Ensure user + mailbox rows
    const user = await prisma.user.upsert({
      where: { email: session.user.email },
      update: { provider: "azure-ad", tenantId: session.tenantId || "" },
      create: {
        email: session.user.email,
        provider: "azure-ad",
        tenantId: session.tenantId || "",
      },
    });

    const mailbox = await prisma.mailbox.upsert({
      where: { userId: user.id },
      update: {},
      create: { userId: user.id },
    });

    let fetched = 0;
    let summarized = 0;
    let exported = 0;
    let updatedDeltaToken = mailbox.deltaToken;

    // Track processed emails (for S3 export) and those needing summaries
    const toExportIds = new Set();
    const toSummarizeIds = new Set();

    if (mode === "backfill") {
      let page = await graphListMessagesBySender(
        session.accessToken,
        senderEmail,
        25
      );

      while (true) {
        for (const m of page.value || []) {
          const result = await upsertMessage(
            prisma,
            user.id,
            m,
            session.accessToken,
            null,
            senderEmail
          );
          if (result?.emailId) {
            fetched++;
            toExportIds.add(result.emailId);
            if (result.needsSummary) toSummarizeIds.add(result.emailId);
          }
        }

        if (!page["@odata.nextLink"]) break;
        const next = page["@odata.nextLink"].replace(
          "https://graph.microsoft.com/v1.0",
          ""
        );
        page = await fetchNext(session.accessToken, next);
      }
    } else if (mode === "delta") {
      let page = await (async () => {
        if (mailbox.deltaToken)
          return fetchNext(
            session.accessToken,
            mailbox.deltaToken.replace("https://graph.microsoft.com/v1.0", "")
          );
        return graphDeltaInbox(session.accessToken);
      })();

      while (true) {
        for (const m of page.value || []) {
          const result = await upsertMessage(
            prisma,
            user.id,
            m,
            session.accessToken,
            senderEmail,
            senderEmail
          );
          if (result?.emailId) {
            fetched++;
            toExportIds.add(result.emailId);
            if (result.needsSummary) toSummarizeIds.add(result.emailId);
          }
        }

        if (page["@odata.nextLink"]) {
          page = await fetchNext(
            session.accessToken,
            page["@odata.nextLink"].replace(
              "https://graph.microsoft.com/v1.0",
              ""
            )
          );
        } else if (page["@odata.deltaLink"]) {
          updatedDeltaToken = page["@odata.deltaLink"];
          break;
        } else {
          break;
        }
      }
    }

    // 2) Summarize any emails that lack summaries (new OR previously unsummarized)
    if (toSummarizeIds.size > 0) {
      const ids = Array.from(toSummarizeIds);
      const emails = await prisma.email.findMany({
        where: { id: { in: ids } },
      });

      for (const e of emails) {
        // If a summary already exists (race or prior run), skip
        const has = await prisma.emailSummary.findFirst({
          where: { emailId: e.id },
        });
        if (has) continue;

        const fn = provider ? summarizeEmailWithProvider : summarizeEmail;
        const sum = await fn({
          subject: e.subject,
          text: e.textBody,
          html: e.htmlBody,
          ...(provider ? { provider } : {}),
        });

        await prisma.emailSummary.create({
          data: {
            emailId: e.id,
            summaryText: sum.summaryText,
            actionsJson: sum.actionsJson,
            entitiesJson: sum.entitiesJson,
            model: sum.model,
            promptHash: sum.promptHash,
          },
        });
        summarized++;
      }
    }

    // 3) Export processed emails (full text + metadata sidecar) to S3 for KB
    let ingestionJobId = null;
    const kbConfigured =
      !!process.env.S3_BUCKET &&
      !!process.env.KB_ID &&
      !!process.env.KB_DATA_SOURCE_ID;

    if (toExportIds.size > 0 && kbConfigured) {
      const ids = Array.from(toExportIds);
      // Include user so export can set recipient metadata
      const emails = await prisma.email.findMany({
        where: { id: { in: ids } },
        include: { user: true },
      });

      for (const e of emails) {
        try {
          await exportEmailToS3(process.env.S3_BUCKET, e);
          exported++;
        } catch (err) {
          // Don't fail the whole request if one upload fails
          console.error("S3 export failed for", e.id, err.message);
        }
      }

      // 4) Kick a KB ingestion job if anything was exported
      if (exported > 0) {
        try {
          const start = await bedrockAgent.send(
            new StartIngestionJobCommand({
              knowledgeBaseId: process.env.KB_ID,
              dataSourceId: process.env.KB_DATA_SOURCE_ID,
            })
          );
          ingestionJobId = start?.ingestionJob?.ingestionJobId || null;
        } catch (err) {
          console.error("KB StartIngestionJob error:", err.message);
        }
      }
    }

    // 5) Update delta token if changed
    if (updatedDeltaToken && updatedDeltaToken !== mailbox.deltaToken) {
      await prisma.mailbox.update({
        where: { id: mailbox.id },
        data: { deltaToken: updatedDeltaToken, lastSyncedAt: new Date() },
      });
    }

    return Response.json({
      ok: true,
      fetched,
      summarized,
      exported,
      ingestionJobId,
      kbConfigured,
    });
  } catch (e) {
    const status = e.status || 500;
    return new Response(JSON.stringify({ ok: false, error: e.message }), {
      status,
    });
  }
}

async function fetchNext(accessToken, relativePath) {
  const res = await fetch(`https://graph.microsoft.com/v1.0${relativePath}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`Graph paging error: ${res.status}`);
  return res.json();
}

/**
 * Upserts a message.
 * Returns: { emailId, needsSummary } when email matches sender criteria
 * - needsSummary true if this is new or has no summary yet
 */
async function upsertMessage(
  prisma,
  userId,
  m,
  accessToken,
  filterSender,
  indexSender
) {
  const fromAddr = (m.from?.emailAddress?.address || "").toLowerCase();
  const toAddrs = (m.toRecipients || [])
    .map((r) => r.emailAddress?.address)
    .filter(Boolean)
    .join(", ");
  const ccAddrs = (m.ccRecipients || [])
    .map((r) => r.emailAddress?.address)
    .filter(Boolean)
    .join(", ");

  // Sanitize and extract snippet
  const htmlBody =
    m.body?.contentType === "html" ? m.body?.content || null : null;
  const textBody =
    m.body?.contentType === "text" ? m.body?.content || null : null;

  const cleanHtml = htmlBody ? sanitizeEmailHtml(htmlBody) : null;
  const snippet = snippetFromText(textBody || strip(cleanHtml || ""));

  // Forward detection
  const { isForwarded, embeddedFrom } = parseForwardInfo({
    subject: m.subject || "",
    textBody: textBody || "",
    htmlBody: cleanHtml || "",
  });

  // In delta mode with filterSender, skip if not matching sender (including embedded)
  if (filterSender) {
    const s = filterSender.toLowerCase();
    const containsSender =
      fromAddr === s ||
      (embeddedFrom && embeddedFrom === s) ||
      (textBody && textBody.toLowerCase().includes(s)) ||
      (cleanHtml && cleanHtml.toLowerCase().includes(s));
    if (!containsSender) return null;
  }

  // Attachments (optional detail)
  let hasAttachments = !!m.hasAttachments;
  if (m.hasAttachments) {
    try {
      const att = await graphGetAttachments(accessToken, m.id);
      hasAttachments = Array.isArray(att?.value) && att.value.length > 0;
    } catch {
      /* ignore attachment errors */
    }
  }

  // Upsert the email
  const existing = await prisma.email.findUnique({
    where: { messageId: m.internetMessageId },
  });

  const data = {
    userId,
    threadId: m.conversationId || null,
    subject: m.subject || "",
    fromAddress: fromAddr,
    toAddresses: toAddrs,
    ccAddresses: ccAddrs || null,
    sentAt: m.sentDateTime ? new Date(m.sentDateTime) : new Date(),
    isForwarded,
    hasAttachments,
    rawHeaders: JSON.stringify({
      internetMessageHeaders: m.internetMessageHeaders || [],
    }),
    htmlBody: cleanHtml,
    textBody: textBody || null,
    snippet,
    providerUid: m.id,
  };

  let emailId;
  if (existing) {
    const updated = await prisma.email.update({
      where: { messageId: m.internetMessageId },
      data,
    });
    emailId = updated.id;
  } else {
    const created = await prisma.email.create({
      data: {
        ...data,
        messageId: m.internetMessageId,
      },
    });
    emailId = created.id;
  }

  // Determine if this email needs a summary
  const hasSummary = await prisma.emailSummary.findFirst({
    where: { emailId },
  });
  return { emailId, needsSummary: !hasSummary };
}

function strip(html) {
  return (html || "")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
