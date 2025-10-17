// // // // import { requireSession } from "@/lib/auth/session";
// // // // import {
// // // //   graphDeltaInbox,
// // // //   graphGetAttachments,
// // // //   graphListMessagesBySender,
// // // // } from "@/lib/graph";
// // // // import { parseForwardInfo } from "@/lib/mail/forwardParse";
// // // // import { sanitizeEmailHtml, snippetFromText } from "@/lib/mail/sanitize";
// // // // import { summarizeEmailWithProvider, summarizeEmail } from "@/lib/llm";
// // // // import { PrismaClient } from "@prisma/client";

// // // // const prisma = new PrismaClient();

// // // // export async function POST(req) {
// // // //   try {
// // // //     const session = await requireSession();
// // // //     const { senderEmail, mode = "backfill", provider } = await req.json();
// // // //     if (!senderEmail) {
// // // //       return new Response(
// // // //         JSON.stringify({ ok: false, error: "senderEmail is required" }),
// // // //         { status: 400 }
// // // //       );
// // // //     }

// // // //     // 1) Ensure user + mailbox rows
// // // //     const user = await prisma.user.upsert({
// // // //       where: { email: session.user.email },
// // // //       update: { provider: "azure-ad", tenantId: session.tenantId || "" },
// // // //       create: {
// // // //         email: session.user.email,
// // // //         provider: "azure-ad",
// // // //         tenantId: session.tenantId || "",
// // // //       },
// // // //     });

// // // //     const mailbox = await prisma.mailbox.upsert({
// // // //       where: { userId: user.id },
// // // //       update: {},
// // // //       create: { userId: user.id },
// // // //     });

// // // //     let fetched = 0;
// // // //     let summarized = 0;
// // // //     let updatedDeltaToken = mailbox.deltaToken;

// // // //     // Keep a list of Email DB IDs that need summarization
// // // //     const toSummarizeIds = new Set();

// // // //     if (mode === "backfill") {
// // // //       let page = await graphListMessagesBySender(
// // // //         session.accessToken,
// // // //         senderEmail,
// // // //         25
// // // //       );
// // // //       while (true) {
// // // //         for (const m of page.value || []) {
// // // //           const result = await upsertMessage(
// // // //             prisma,
// // // //             user.id,
// // // //             m,
// // // //             session.accessToken,
// // // //             null,
// // // //             senderEmail
// // // //           );
// // // //           if (result?.emailId) {
// // // //             fetched++;
// // // //             if (result.needsSummary) toSummarizeIds.add(result.emailId);
// // // //           }
// // // //         }
// // // //         if (!page["@odata.nextLink"]) break;
// // // //         const next = page["@odata.nextLink"].replace(
// // // //           "https://graph.microsoft.com/v1.0",
// // // //           ""
// // // //         );
// // // //         page = await fetchNext(session.accessToken, next);
// // // //       }
// // // //     } else if (mode === "delta") {
// // // //       let page = await (async () => {
// // // //         if (mailbox.deltaToken)
// // // //           return fetchNext(
// // // //             session.accessToken,
// // // //             mailbox.deltaToken.replace("https://graph.microsoft.com/v1.0", "")
// // // //           );
// // // //         return graphDeltaInbox(session.accessToken);
// // // //       })();

// // // //       while (true) {
// // // //         for (const m of page.value || []) {
// // // //           const result = await upsertMessage(
// // // //             prisma,
// // // //             user.id,
// // // //             m,
// // // //             session.accessToken,
// // // //             senderEmail,
// // // //             senderEmail
// // // //           );
// // // //           if (result?.emailId) {
// // // //             fetched++;
// // // //             if (result.needsSummary) toSummarizeIds.add(result.emailId);
// // // //           }
// // // //         }
// // // //         if (page["@odata.nextLink"]) {
// // // //           page = await fetchNext(
// // // //             session.accessToken,
// // // //             page["@odata.nextLink"].replace(
// // // //               "https://graph.microsoft.com/v1.0",
// // // //               ""
// // // //             )
// // // //           );
// // // //         } else if (page["@odata.deltaLink"]) {
// // // //           updatedDeltaToken = page["@odata.deltaLink"];
// // // //           break;
// // // //         } else {
// // // //           break;
// // // //         }
// // // //       }
// // // //     }

// // // //     // Summarize any emails that lack summaries (new OR previously unsummarized)
// // // //     if (toSummarizeIds.size > 0) {
// // // //       const ids = Array.from(toSummarizeIds);
// // // //       const emails = await prisma.email.findMany({
// // // //         where: { id: { in: ids } },
// // // //       });

// // // //       for (const e of emails) {
// // // //         // If a summary already exists (race or prior run), skip
// // // //         const has = await prisma.emailSummary.findFirst({
// // // //           where: { emailId: e.id },
// // // //         });
// // // //         if (has) continue;

// // // //         const fn = provider ? summarizeEmailWithProvider : summarizeEmail;
// // // //         const sum = await fn({
// // // //           subject: e.subject,
// // // //           text: e.textBody,
// // // //           html: e.htmlBody,
// // // //           ...(provider ? { provider } : {}),
// // // //         });

// // // //         await prisma.emailSummary.create({
// // // //           data: {
// // // //             emailId: e.id,
// // // //             summaryText: sum.summaryText,
// // // //             actionsJson: sum.actionsJson,
// // // //             entitiesJson: sum.entitiesJson,
// // // //             model: sum.model,
// // // //             promptHash: sum.promptHash,
// // // //           },
// // // //         });
// // // //         summarized++;
// // // //       }
// // // //     }

// // // //     if (updatedDeltaToken && updatedDeltaToken !== mailbox.deltaToken) {
// // // //       await prisma.mailbox.update({
// // // //         where: { id: mailbox.id },
// // // //         data: { deltaToken: updatedDeltaToken, lastSyncedAt: new Date() },
// // // //       });
// // // //     }

// // // //     return Response.json({ ok: true, fetched, summarized });
// // // //   } catch (e) {
// // // //     const status = e.status || 500;
// // // //     return new Response(JSON.stringify({ ok: false, error: e.message }), {
// // // //       status,
// // // //     });
// // // //   }
// // // // }

// // // // async function fetchNext(accessToken, relativePath) {
// // // //   const res = await fetch(`https://graph.microsoft.com/v1.0${relativePath}`, {
// // // //     headers: { Authorization: `Bearer ${accessToken}` },
// // // //   });
// // // //   if (!res.ok) throw new Error(`Graph paging error: ${res.status}`);
// // // //   return res.json();
// // // // }

// // // // /**
// // // //  * Upserts a message.
// // // //  * Returns: { emailId, needsSummary } when email matches sender criteria
// // // //  * - needsSummary true if this is new or has no summary yet
// // // //  */
// // // // async function upsertMessage(
// // // //   prisma,
// // // //   userId,
// // // //   m,
// // // //   accessToken,
// // // //   filterSender,
// // // //   indexSender
// // // // ) {
// // // //   const fromAddr = (m.from?.emailAddress?.address || "").toLowerCase();
// // // //   const toAddrs = (m.toRecipients || [])
// // // //     .map((r) => r.emailAddress?.address)
// // // //     .filter(Boolean)
// // // //     .join(", ");
// // // //   const ccAddrs = (m.ccRecipients || [])
// // // //     .map((r) => r.emailAddress?.address)
// // // //     .filter(Boolean)
// // // //     .join(", ");

// // // //   // Sanitize and extract snippet
// // // //   const htmlBody =
// // // //     m.body?.contentType === "html" ? m.body?.content || null : null;
// // // //   const textBody =
// // // //     m.body?.contentType === "text" ? m.body?.content || null : null;

// // // //   const cleanHtml = htmlBody ? sanitizeEmailHtml(htmlBody) : null;
// // // //   const snippet = snippetFromText(textBody || strip(cleanHtml || ""));

// // // //   // Forward detection
// // // //   const { isForwarded, embeddedFrom } = parseForwardInfo({
// // // //     subject: m.subject || "",
// // // //     textBody: textBody || "",
// // // //     htmlBody: cleanHtml || "",
// // // //   });

// // // //   // In delta mode with filterSender, skip if not matching sender (including embedded)
// // // //   if (filterSender) {
// // // //     const s = filterSender.toLowerCase();
// // // //     const containsSender =
// // // //       fromAddr === s ||
// // // //       (embeddedFrom && embeddedFrom === s) ||
// // // //       (textBody && textBody.toLowerCase().includes(s)) ||
// // // //       (cleanHtml && cleanHtml.toLowerCase().includes(s));
// // // //     if (!containsSender) return null;
// // // //   }

// // // //   // Attachments (optional detail)
// // // //   let hasAttachments = !!m.hasAttachments;
// // // //   if (m.hasAttachments) {
// // // //     try {
// // // //       const att = await graphGetAttachments(accessToken, m.id);
// // // //       hasAttachments = Array.isArray(att?.value) && att.value.length > 0;
// // // //     } catch {
// // // //       /* ignore attachment errors */
// // // //     }
// // // //   }

// // // //   // Upsert the email
// // // //   const existing = await prisma.email.findUnique({
// // // //     where: { messageId: m.internetMessageId },
// // // //   });
// // // //   const data = {
// // // //     userId,
// // // //     threadId: m.conversationId || null,
// // // //     subject: m.subject || "",
// // // //     fromAddress: fromAddr,
// // // //     toAddresses: toAddrs,
// // // //     ccAddresses: ccAddrs || null,
// // // //     sentAt: m.sentDateTime ? new Date(m.sentDateTime) : new Date(),
// // // //     isForwarded,
// // // //     hasAttachments,
// // // //     rawHeaders: JSON.stringify({
// // // //       internetMessageHeaders: m.internetMessageHeaders || [],
// // // //     }),
// // // //     htmlBody: cleanHtml,
// // // //     textBody: textBody || null,
// // // //     snippet,
// // // //     providerUid: m.id,
// // // //   };

// // // //   let emailId;
// // // //   if (existing) {
// // // //     const updated = await prisma.email.update({
// // // //       where: { messageId: m.internetMessageId },
// // // //       data,
// // // //     });
// // // //     emailId = updated.id;
// // // //   } else {
// // // //     const created = await prisma.email.create({
// // // //       data: {
// // // //         ...data,
// // // //         messageId: m.internetMessageId,
// // // //       },
// // // //     });
// // // //     emailId = created.id;
// // // //   }

// // // //   // Determine if this email needs a summary
// // // //   const hasSummary = await prisma.emailSummary.findFirst({
// // // //     where: { emailId },
// // // //   });
// // // //   return { emailId, needsSummary: !hasSummary };
// // // // }

// // // // function strip(html) {
// // // //   return (html || "")
// // // //     .replace(/<style[\s\S]*?<\/style>/gi, " ")
// // // //     .replace(/<script[\s\S]*?<\/script>/gi, " ")
// // // //     .replace(/<[^>]+>/g, " ")
// // // //     .replace(/\s+/g, " ")
// // // //     .trim();
// // // // }
// // // // app/api/fetch/route.js
// // // import { requireSession } from "@/lib/auth/session";
// // // import {
// // //   graphDeltaInbox,
// // //   graphGetAttachments,
// // //   graphListMessagesBySender,
// // // } from "@/lib/graph";
// // // import { parseForwardInfo } from "@/lib/mail/forwardParse";
// // // import { sanitizeEmailHtml, snippetFromText } from "@/lib/mail/sanitize";
// // // import { summarizeEmailWithProvider, summarizeEmail } from "@/lib/llm";
// // // import { exportEmailToS3 } from "@/lib/kb/export";
// // // import { bedrockAgent, StartIngestionJobCommand } from "@/lib/aws";
// // // import { PrismaClient } from "@prisma/client";

// // // const prisma = new PrismaClient();

// // // export async function POST(req) {
// // //   try {
// // //     const session = await requireSession();
// // //     const { senderEmail, mode = "backfill", provider } = await req.json();

// // //     if (!senderEmail) {
// // //       return new Response(
// // //         JSON.stringify({ ok: false, error: "senderEmail is required" }),
// // //         { status: 400 }
// // //       );
// // //     }

// // //     // 1) Ensure user + mailbox rows
// // //     const user = await prisma.user.upsert({
// // //       where: { email: session.user.email },
// // //       update: { provider: "azure-ad", tenantId: session.tenantId || "" },
// // //       create: {
// // //         email: session.user.email,
// // //         provider: "azure-ad",
// // //         tenantId: session.tenantId || "",
// // //       },
// // //     });

// // //     const mailbox = await prisma.mailbox.upsert({
// // //       where: { userId: user.id },
// // //       update: {},
// // //       create: { userId: user.id },
// // //     });

// // //     let fetched = 0;
// // //     let summarized = 0;
// // //     let exported = 0;
// // //     let updatedDeltaToken = mailbox.deltaToken;

// // //     // Track processed emails (for S3 export) and those needing summaries
// // //     const toExportIds = new Set();
// // //     const toSummarizeIds = new Set();

// // //     if (mode === "backfill") {
// // //       let page = await graphListMessagesBySender(
// // //         session.accessToken,
// // //         senderEmail,
// // //         25
// // //       );

// // //       while (true) {
// // //         for (const m of page.value || []) {
// // //           const result = await upsertMessage(
// // //             prisma,
// // //             user.id,
// // //             m,
// // //             session.accessToken,
// // //             null,
// // //             senderEmail
// // //           );
// // //           if (result?.emailId) {
// // //             fetched++;
// // //             toExportIds.add(result.emailId);
// // //             if (result.needsSummary) toSummarizeIds.add(result.emailId);
// // //           }
// // //         }

// // //         if (!page["@odata.nextLink"]) break;
// // //         const next = page["@odata.nextLink"].replace(
// // //           "https://graph.microsoft.com/v1.0",
// // //           ""
// // //         );
// // //         page = await fetchNext(session.accessToken, next);
// // //       }
// // //     } else if (mode === "delta") {
// // //       let page = await (async () => {
// // //         if (mailbox.deltaToken)
// // //           return fetchNext(
// // //             session.accessToken,
// // //             mailbox.deltaToken.replace("https://graph.microsoft.com/v1.0", "")
// // //           );
// // //         return graphDeltaInbox(session.accessToken);
// // //       })();

// // //       while (true) {
// // //         for (const m of page.value || []) {
// // //           const result = await upsertMessage(
// // //             prisma,
// // //             user.id,
// // //             m,
// // //             session.accessToken,
// // //             senderEmail,
// // //             senderEmail
// // //           );
// // //           if (result?.emailId) {
// // //             fetched++;
// // //             toExportIds.add(result.emailId);
// // //             if (result.needsSummary) toSummarizeIds.add(result.emailId);
// // //           }
// // //         }

// // //         if (page["@odata.nextLink"]) {
// // //           page = await fetchNext(
// // //             session.accessToken,
// // //             page["@odata.nextLink"].replace(
// // //               "https://graph.microsoft.com/v1.0",
// // //               ""
// // //             )
// // //           );
// // //         } else if (page["@odata.deltaLink"]) {
// // //           updatedDeltaToken = page["@odata.deltaLink"];
// // //           break;
// // //         } else {
// // //           break;
// // //         }
// // //       }
// // //     }

// // //     // 2) Summarize any emails that lack summaries (new OR previously unsummarized)
// // //     if (toSummarizeIds.size > 0) {
// // //       const ids = Array.from(toSummarizeIds);
// // //       const emails = await prisma.email.findMany({
// // //         where: { id: { in: ids } },
// // //       });

// // //       for (const e of emails) {
// // //         // If a summary already exists (race or prior run), skip
// // //         const has = await prisma.emailSummary.findFirst({
// // //           where: { emailId: e.id },
// // //         });
// // //         if (has) continue;

// // //         const fn = provider ? summarizeEmailWithProvider : summarizeEmail;
// // //         const sum = await fn({
// // //           subject: e.subject,
// // //           text: e.textBody,
// // //           html: e.htmlBody,
// // //           ...(provider ? { provider } : {}),
// // //         });

// // //         await prisma.emailSummary.create({
// // //           data: {
// // //             emailId: e.id,
// // //             summaryText: sum.summaryText,
// // //             actionsJson: sum.actionsJson,
// // //             entitiesJson: sum.entitiesJson,
// // //             model: sum.model,
// // //             promptHash: sum.promptHash,
// // //           },
// // //         });
// // //         summarized++;
// // //       }
// // //     }

// // //     // 3) Export processed emails (full text + metadata sidecar) to S3 for KB
// // //     let ingestionJobId = null;
// // //     const kbConfigured =
// // //       !!process.env.S3_BUCKET &&
// // //       !!process.env.KB_ID &&
// // //       !!process.env.KB_DATA_SOURCE_ID;

// // //     if (toExportIds.size > 0 && kbConfigured) {
// // //       const ids = Array.from(toExportIds);
// // //       // Include user so export can set recipient metadata
// // //       const emails = await prisma.email.findMany({
// // //         where: { id: { in: ids } },
// // //         include: { user: true },
// // //       });

// // //       for (const e of emails) {
// // //         try {
// // //           await exportEmailToS3(process.env.S3_BUCKET, e);
// // //           exported++;
// // //         } catch (err) {
// // //           // Don't fail the whole request if one upload fails
// // //           console.error("S3 export failed for", e.id, err.message);
// // //         }
// // //       }

// // //       // 4) Kick a KB ingestion job if anything was exported
// // //       if (exported > 0) {
// // //         try {
// // //           const start = await bedrockAgent.send(
// // //             new StartIngestionJobCommand({
// // //               knowledgeBaseId: process.env.KB_ID,
// // //               dataSourceId: process.env.KB_DATA_SOURCE_ID,
// // //             })
// // //           );
// // //           ingestionJobId = start?.ingestionJob?.ingestionJobId || null;
// // //         } catch (err) {
// // //           console.error("KB StartIngestionJob error:", err.message);
// // //         }
// // //       }
// // //     }

// // //     // 5) Update delta token if changed
// // //     if (updatedDeltaToken && updatedDeltaToken !== mailbox.deltaToken) {
// // //       await prisma.mailbox.update({
// // //         where: { id: mailbox.id },
// // //         data: { deltaToken: updatedDeltaToken, lastSyncedAt: new Date() },
// // //       });
// // //     }

// // //     return Response.json({
// // //       ok: true,
// // //       fetched,
// // //       summarized,
// // //       exported,
// // //       ingestionJobId,
// // //       kbConfigured,
// // //     });
// // //   } catch (e) {
// // //     const status = e.status || 500;
// // //     return new Response(JSON.stringify({ ok: false, error: e.message }), {
// // //       status,
// // //     });
// // //   }
// // // }

// // // async function fetchNext(accessToken, relativePath) {
// // //   const res = await fetch(`https://graph.microsoft.com/v1.0${relativePath}`, {
// // //     headers: { Authorization: `Bearer ${accessToken}` },
// // //   });
// // //   if (!res.ok) throw new Error(`Graph paging error: ${res.status}`);
// // //   return res.json();
// // // }

// // // /**
// // //  * Upserts a message.
// // //  * Returns: { emailId, needsSummary } when email matches sender criteria
// // //  * - needsSummary true if this is new or has no summary yet
// // //  */
// // // async function upsertMessage(
// // //   prisma,
// // //   userId,
// // //   m,
// // //   accessToken,
// // //   filterSender,
// // //   indexSender
// // // ) {
// // //   const fromAddr = (m.from?.emailAddress?.address || "").toLowerCase();
// // //   const toAddrs = (m.toRecipients || [])
// // //     .map((r) => r.emailAddress?.address)
// // //     .filter(Boolean)
// // //     .join(", ");
// // //   const ccAddrs = (m.ccRecipients || [])
// // //     .map((r) => r.emailAddress?.address)
// // //     .filter(Boolean)
// // //     .join(", ");

// // //   // Sanitize and extract snippet
// // //   const htmlBody =
// // //     m.body?.contentType === "html" ? m.body?.content || null : null;
// // //   const textBody =
// // //     m.body?.contentType === "text" ? m.body?.content || null : null;

// // //   const cleanHtml = htmlBody ? sanitizeEmailHtml(htmlBody) : null;
// // //   const snippet = snippetFromText(textBody || strip(cleanHtml || ""));

// // //   // Forward detection
// // //   const { isForwarded, embeddedFrom } = parseForwardInfo({
// // //     subject: m.subject || "",
// // //     textBody: textBody || "",
// // //     htmlBody: cleanHtml || "",
// // //   });

// // //   // In delta mode with filterSender, skip if not matching sender (including embedded)
// // //   if (filterSender) {
// // //     const s = filterSender.toLowerCase();
// // //     const containsSender =
// // //       fromAddr === s ||
// // //       (embeddedFrom && embeddedFrom === s) ||
// // //       (textBody && textBody.toLowerCase().includes(s)) ||
// // //       (cleanHtml && cleanHtml.toLowerCase().includes(s));
// // //     if (!containsSender) return null;
// // //   }

// // //   // Attachments (optional detail)
// // //   let hasAttachments = !!m.hasAttachments;
// // //   if (m.hasAttachments) {
// // //     try {
// // //       const att = await graphGetAttachments(accessToken, m.id);
// // //       hasAttachments = Array.isArray(att?.value) && att.value.length > 0;
// // //     } catch {
// // //       /* ignore attachment errors */
// // //     }
// // //   }

// // //   // Upsert the email
// // //   const existing = await prisma.email.findUnique({
// // //     where: { messageId: m.internetMessageId },
// // //   });

// // //   const data = {
// // //     userId,
// // //     threadId: m.conversationId || null,
// // //     subject: m.subject || "",
// // //     fromAddress: fromAddr,
// // //     toAddresses: toAddrs,
// // //     ccAddresses: ccAddrs || null,
// // //     sentAt: m.sentDateTime ? new Date(m.sentDateTime) : new Date(),
// // //     isForwarded,
// // //     hasAttachments,
// // //     rawHeaders: JSON.stringify({
// // //       internetMessageHeaders: m.internetMessageHeaders || [],
// // //     }),
// // //     htmlBody: cleanHtml,
// // //     textBody: textBody || null,
// // //     snippet,
// // //     providerUid: m.id,
// // //   };

// // //   let emailId;
// // //   if (existing) {
// // //     const updated = await prisma.email.update({
// // //       where: { messageId: m.internetMessageId },
// // //       data,
// // //     });
// // //     emailId = updated.id;
// // //   } else {
// // //     const created = await prisma.email.create({
// // //       data: {
// // //         ...data,
// // //         messageId: m.internetMessageId,
// // //       },
// // //     });
// // //     emailId = created.id;
// // //   }

// // //   // Determine if this email needs a summary
// // //   const hasSummary = await prisma.emailSummary.findFirst({
// // //     where: { emailId },
// // //   });
// // //   return { emailId, needsSummary: !hasSummary };
// // // }

// // // function strip(html) {
// // //   return (html || "")
// // //     .replace(/<style[\s\S]*?<\/style>/gi, " ")
// // //     .replace(/<script[\s\S]*?<\/script>/gi, " ")
// // //     .replace(/<[^>]+>/g, " ")
// // //     .replace(/\s+/g, " ")
// // //     .trim();
// // // }
// // import { requireSession } from "@/lib/auth/session";
// // import {
// //   graphDeltaInbox,
// //   graphGetAttachments,
// //   graphListMessagesBySender,
// // } from "@/lib/graph";
// // import { parseForwardInfo } from "@/lib/mail/forwardParse";
// // import { sanitizeEmailHtml, snippetFromText } from "@/lib/mail/sanitize";
// // import { summarizeEmailWithProvider, summarizeEmail } from "@/lib/llm";
// // import { exportEmailToS3 } from "@/lib/kb/export";
// // import { bedrockAgent, StartIngestionJobCommand } from "@/lib/aws";
// // import { PrismaClient } from "@prisma/client";

// // const prisma = new PrismaClient();

// // export const runtime = "nodejs";
// // export const dynamic = "force-dynamic";

// // /** Parse "YYYY-MM-DD" or ISO; returns Date or null */
// // function parseDateSafe(s) {
// //   if (!s || typeof s !== "string") return null;
// //   const d = new Date(s);
// //   return isNaN(d.getTime()) ? null : d;
// // }
// // /** Clamp to day start/end for inclusive filtering */
// // function dayStart(d) {
// //   const x = new Date(d);
// //   x.setHours(0, 0, 0, 0);
// //   return x;
// // }
// // function dayEnd(d) {
// //   const x = new Date(d);
// //   x.setHours(23, 59, 59, 999);
// //   return x;
// // }

// // /** Check if ISO string or Date falls within [from,to] inclusive */
// // function isWithin(dateLike, from, to) {
// //   const t = new Date(dateLike);
// //   if (isNaN(t.getTime())) return false;
// //   if (from && t < from) return false;
// //   if (to && t > to) return false;
// //   return true;
// // }

// // export async function POST(req) {
// //   try {
// //     const session = await requireSession();
// //     const body = await req.json();
// //     const {
// //       senderEmail,
// //       mode = "backfill",
// //       provider,
// //       dateFrom,
// //       dateTo,
// //     } = body || {};

// //     if (!senderEmail) {
// //       return new Response(
// //         JSON.stringify({ ok: false, error: "senderEmail is required" }),
// //         { status: 400 }
// //       );
// //     }

// //     // Optional date filter (inclusive)
// //     const fromRaw = parseDateSafe(dateFrom);
// //     const toRaw = parseDateSafe(dateTo);
// //     const fromInc = fromRaw ? dayStart(fromRaw) : null;
// //     const toInc = toRaw ? dayEnd(toRaw) : null;

// //     // 1) Ensure user + mailbox rows
// //     const user = await prisma.user.upsert({
// //       where: { email: session.user.email },
// //       update: { provider: "azure-ad", tenantId: session.tenantId || "" },
// //       create: {
// //         email: session.user.email,
// //         provider: "azure-ad",
// //         tenantId: session.tenantId || "",
// //       },
// //     });

// //     // Use find/create to avoid unique constraint assumptions after resets
// //     let mailbox = await prisma.mailbox.findFirst({
// //       where: { userId: user.id },
// //     });
// //     if (!mailbox)
// //       mailbox = await prisma.mailbox.create({ data: { userId: user.id } });

// //     let fetched = 0;
// //     let summarized = 0;
// //     let exported = 0;
// //     let skippedOutOfRange = 0;
// //     let updatedDeltaToken = mailbox.deltaToken;

// //     // Track processed emails (for S3 export) and those needing summaries
// //     const toExportIds = new Set();
// //     const toSummarizeIds = new Set();

// //     if (mode === "backfill") {
// //       // You can also push date filtering down into Graph with $filter on sentDateTime,
// //       // but we apply a robust guard in our code path too.
// //       let page = await graphListMessagesBySender(
// //         session.accessToken,
// //         senderEmail,
// //         25
// //       );

// //       while (true) {
// //         for (const m of page.value || []) {
// //           // Skip early if out of user-provided date window
// //           const sentAt = m.sentDateTime || m.receivedDateTime;
// //           if ((fromInc || toInc) && !isWithin(sentAt, fromInc, toInc)) {
// //             skippedOutOfRange++;
// //             continue;
// //           }

// //           const result = await upsertMessage(
// //             prisma,
// //             user.id,
// //             m,
// //             session.accessToken,
// //             null, // filterSender handled below in delta
// //             senderEmail
// //           );
// //           if (result?.emailId) {
// //             fetched++;
// //             toExportIds.add(result.emailId);
// //             if (result.needsSummary) toSummarizeIds.add(result.emailId);
// //           }
// //         }

// //         if (!page["@odata.nextLink"]) break;
// //         const next = page["@odata.nextLink"].replace(
// //           "https://graph.microsoft.com/v1.0",
// //           ""
// //         );
// //         page = await fetchNext(session.accessToken, next);
// //       }
// //     } else if (mode === "delta") {
// //       let page = await (async () => {
// //         if (mailbox.deltaToken)
// //           return fetchNext(
// //             session.accessToken,
// //             mailbox.deltaToken.replace("https://graph.microsoft.com/v1.0", "")
// //           );
// //         return graphDeltaInbox(session.accessToken);
// //       })();

// //       while (true) {
// //         for (const m of page.value || []) {
// //           // Sender + date filtering for delta pages
// //           const sentAt = m.sentDateTime || m.receivedDateTime;
// //           if ((fromInc || toInc) && !isWithin(sentAt, fromInc, toInc)) {
// //             skippedOutOfRange++;
// //             continue;
// //           }

// //           const result = await upsertMessage(
// //             prisma,
// //             user.id,
// //             m,
// //             session.accessToken,
// //             senderEmail, // filter sender in delta mode
// //             senderEmail
// //           );
// //           if (result?.emailId) {
// //             fetched++;
// //             toExportIds.add(result.emailId);
// //             if (result.needsSummary) toSummarizeIds.add(result.emailId);
// //           }
// //         }

// //         if (page["@odata.nextLink"]) {
// //           page = await fetchNext(
// //             session.accessToken,
// //             page["@odata.nextLink"].replace(
// //               "https://graph.microsoft.com/v1.0",
// //               ""
// //             )
// //           );
// //         } else if (page["@odata.deltaLink"]) {
// //           updatedDeltaToken = page["@odata.deltaLink"];
// //           break;
// //         } else {
// //           break;
// //         }
// //       }
// //     }

// //     // 2) Summarize any emails that lack summaries (new OR previously unsummarized)
// //     if (toSummarizeIds.size > 0) {
// //       const ids = Array.from(toSummarizeIds);
// //       const emails = await prisma.email.findMany({
// //         where: { id: { in: ids } },
// //       });

// //       for (const e of emails) {
// //         const has = await prisma.emailSummary.findFirst({
// //           where: { emailId: e.id },
// //         });
// //         if (has) continue;

// //         const fn = provider ? summarizeEmailWithProvider : summarizeEmail;
// //         const sum = await fn({
// //           subject: e.subject,
// //           text: e.textBody,
// //           html: e.htmlBody,
// //           ...(provider ? { provider } : {}),
// //         });

// //         await prisma.emailSummary.create({
// //           data: {
// //             emailId: e.id,
// //             summaryText: sum.summaryText,
// //             actionsJson: sum.actionsJson,
// //             entitiesJson: sum.entitiesJson,
// //             model: sum.model,
// //             promptHash: sum.promptHash,
// //           },
// //         });
// //         summarized++;
// //       }
// //     }

// //     // 3) Export processed emails (full text + metadata) to S3 for KB
// //     let ingestionJobId = null;
// //     const kbConfigured =
// //       !!process.env.S3_BUCKET &&
// //       !!process.env.KB_ID &&
// //       !!process.env.KB_DATA_SOURCE_ID;

// //     if (toExportIds.size > 0 && kbConfigured) {
// //       const ids = Array.from(toExportIds);
// //       const emails = await prisma.email.findMany({
// //         where: { id: { in: ids } },
// //         include: { user: true },
// //       });

// //       for (const e of emails) {
// //         try {
// //           await exportEmailToS3(process.env.S3_BUCKET, e);
// //           exported++;
// //         } catch (err) {
// //           console.error("S3 export failed for", e.id, err.message);
// //         }
// //       }

// //       if (exported > 0) {
// //         try {
// //           const start = await bedrockAgent.send(
// //             new StartIngestionJobCommand({
// //               knowledgeBaseId: process.env.KB_ID,
// //               dataSourceId: process.env.KB_DATA_SOURCE_ID,
// //             })
// //           );
// //           ingestionJobId = start?.ingestionJob?.ingestionJobId || null;
// //         } catch (err) {
// //           console.error("KB StartIngestionJob error:", err.message);
// //         }
// //       }
// //     }

// //     // 4) Update delta token if changed
// //     if (updatedDeltaToken && updatedDeltaToken !== mailbox.deltaToken) {
// //       await prisma.mailbox.update({
// //         where: { id: mailbox.id },
// //         data: { deltaToken: updatedDeltaToken, lastSyncedAt: new Date() },
// //       });
// //     }

// //     return Response.json({
// //       ok: true,
// //       fetched,
// //       summarized,
// //       exported,
// //       skippedOutOfRange,
// //       ingestionJobId,
// //       kbConfigured,
// //       dateFilter: {
// //         from: fromInc ? fromInc.toISOString() : null,
// //         to: toInc ? toInc.toISOString() : null,
// //       },
// //     });
// //   } catch (e) {
// //     const status = e.status || 500;
// //     return new Response(JSON.stringify({ ok: false, error: e.message }), {
// //       status,
// //     });
// //   }
// // }

// // async function fetchNext(accessToken, relativePath) {
// //   const res = await fetch(`https://graph.microsoft.com/v1.0${relativePath}`, {
// //     headers: { Authorization: `Bearer ${accessToken}` },
// //   });
// //   if (!res.ok) throw new Error(`Graph paging error: ${res.status}`);
// //   return res.json();
// // }

// // /**
// //  * Upserts a message.
// //  * Returns: { emailId, needsSummary } when email matches criteria
// //  */
// // async function upsertMessage(
// //   prisma,
// //   userId,
// //   m,
// //   accessToken,
// //   filterSender, // when set, skip non-matching senders (delta mode)
// //   indexSender
// // ) {
// //   const fromAddr = (m.from?.emailAddress?.address || "").toLowerCase();
// //   const toAddrs = (m.toRecipients || [])
// //     .map((r) => r.emailAddress?.address)
// //     .filter(Boolean)
// //     .join(", ");
// //   const ccAddrs = (m.ccRecipients || [])
// //     .map((r) => r.emailAddress?.address)
// //     .filter(Boolean)
// //     .join(", ");

// //   // Sanitize and extract snippet
// //   const htmlBody =
// //     m.body?.contentType === "html" ? m.body?.content || null : null;
// //   const textBody =
// //     m.body?.contentType === "text" ? m.body?.content || null : null;

// //   const cleanHtml = htmlBody ? sanitizeEmailHtml(htmlBody) : null;
// //   const snippet = snippetFromText(textBody || strip(cleanHtml || ""));

// //   // Forward detection
// //   const { isForwarded, embeddedFrom } = parseForwardInfo({
// //     subject: m.subject || "",
// //     textBody: textBody || "",
// //     htmlBody: cleanHtml || "",
// //   });

// //   // In delta mode with filterSender, skip if not matching sender (including embedded)
// //   if (filterSender) {
// //     const s = filterSender.toLowerCase();
// //     const containsSender =
// //       fromAddr === s ||
// //       (embeddedFrom && embeddedFrom === s) ||
// //       (textBody && textBody.toLowerCase().includes(s)) ||
// //       (cleanHtml && cleanHtml.toLowerCase().includes(s));
// //     if (!containsSender) return null;
// //   }

// //   // Attachments (optional detail)
// //   let hasAttachments = !!m.hasAttachments;
// //   if (m.hasAttachments) {
// //     try {
// //       const att = await graphGetAttachments(accessToken, m.id);
// //       hasAttachments = Array.isArray(att?.value) && att.value.length > 0;
// //     } catch {
// //       /* ignore */
// //     }
// //   }

// //   // Upsert the email
// //   const existing = await prisma.email.findUnique({
// //     where: { messageId: m.internetMessageId },
// //   });

// //   const data = {
// //     userId,
// //     threadId: m.conversationId || null,
// //     subject: m.subject || "",
// //     fromAddress: fromAddr,
// //     toAddresses: toAddrs,
// //     ccAddresses: ccAddrs || null,
// //     sentAt: m.sentDateTime ? new Date(m.sentDateTime) : new Date(),
// //     isForwarded,
// //     hasAttachments,
// //     rawHeaders: JSON.stringify({
// //       internetMessageHeaders: m.internetMessageHeaders || [],
// //     }),
// //     htmlBody: cleanHtml,
// //     textBody: textBody || null,
// //     snippet,
// //     providerUid: m.id,
// //   };

// //   let emailId;
// //   if (existing) {
// //     const updated = await prisma.email.update({
// //       where: { messageId: m.internetMessageId },
// //       data,
// //     });
// //     emailId = updated.id;
// //   } else {
// //     const created = await prisma.email.create({
// //       data: { ...data, messageId: m.internetMessageId },
// //     });
// //     emailId = created.id;
// //   }

// //   const hasSummary = await prisma.emailSummary.findFirst({
// //     where: { emailId },
// //   });
// //   return { emailId, needsSummary: !hasSummary };
// // }

// // function strip(html) {
// //   return (html || "")
// //     .replace(/<style[\s\S]*?<\/style>/gi, " ")
// //     .replace(/<script[\s\S]*?<\/script>/gi, " ")
// //     .replace(/<[^>]+>/g, " ")
// //     .replace(/\s+/g, " ")
// //     .trim();
// // }
// // app/api/fetch/route.js
// export const runtime = "nodejs";
// export const dynamic = "force-dynamic";

// import { requireSession } from "@/lib/auth/session";
// import {
//   graphDeltaInbox,
//   graphGetAttachments,
//   graphListMessagesBySender,
// } from "@/lib/graph";
// import { parseForwardInfo } from "@/lib/mail/forwardParse";
// import { sanitizeEmailHtml, snippetFromText } from "@/lib/mail/sanitize";
// import { summarizeEmailWithProvider, summarizeEmail } from "@/lib/llm";
// import { exportEmailToS3 } from "@/lib/kb/export";
// import { bedrockAgent, StartIngestionJobCommand } from "@/lib/aws";
// import { PrismaClient } from "@prisma/client";

// const prisma = new PrismaClient();

// /** Parse "YYYY-MM-DD" or ISO; returns Date or null */
// function parseDateSafe(s) {
//   if (!s || typeof s !== "string") return null;
//   const d = new Date(s);
//   return isNaN(d.getTime()) ? null : d;
// }
// function dayStart(d) {
//   const x = new Date(d);
//   x.setHours(0, 0, 0, 0);
//   return x;
// }
// function dayEnd(d) {
//   const x = new Date(d);
//   x.setHours(23, 59, 59, 999);
//   return x;
// }
// function isWithin(dateLike, from, to) {
//   const t = new Date(dateLike);
//   if (isNaN(t.getTime())) return false;
//   if (from && t < from) return false;
//   if (to && t > to) return false;
//   return true;
// }

// export async function POST(req) {
//   try {
//     const session = await requireSession();
//     const body = await req.json();
//     const {
//       senderEmail,
//       mode = "backfill",
//       provider,
//       dateFrom,
//       dateTo,
//     } = body || {};

//     if (!senderEmail) {
//       return new Response(
//         JSON.stringify({ ok: false, error: "senderEmail is required" }),
//         { status: 400 }
//       );
//     }

//     const fromRaw = parseDateSafe(dateFrom);
//     const toRaw = parseDateSafe(dateTo);
//     const fromInc = fromRaw ? dayStart(fromRaw) : null;
//     const toInc = toRaw ? dayEnd(toRaw) : null;

//     // User
//     const user = await prisma.user.upsert({
//       where: { email: session.user.email },
//       update: { provider: "azure-ad", tenantId: session.tenantId || "" },
//       create: {
//         email: session.user.email,
//         provider: "azure-ad",
//         tenantId: session.tenantId || "",
//       },
//     });

//     // Mailbox (find-or-create avoids unique-upsert issues after reset)
//     let mailbox = await prisma.mailbox.findFirst({
//       where: { userId: user.id },
//     });
//     if (!mailbox)
//       mailbox = await prisma.mailbox.create({ data: { userId: user.id } });

//     let fetched = 0;
//     let summarized = 0;
//     let exported = 0;
//     let skippedOutOfRange = 0;
//     let updatedDeltaToken = mailbox.deltaToken;

//     const toExportIds = new Set();
//     const toSummarizeIds = new Set();

//     if (mode === "backfill") {
//       let page = await graphListMessagesBySender(
//         session.accessToken,
//         senderEmail,
//         25
//       );

//       while (true) {
//         for (const m of page.value || []) {
//           const sentAt = m.sentDateTime || m.receivedDateTime;
//           if ((fromInc || toInc) && !isWithin(sentAt, fromInc, toInc)) {
//             skippedOutOfRange++;
//             continue;
//           }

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
//             toExportIds.add(result.emailId);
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
//           const sentAt = m.sentDateTime || m.receivedDateTime;
//           if ((fromInc || toInc) && !isWithin(sentAt, fromInc, toInc)) {
//             skippedOutOfRange++;
//             continue;
//           }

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
//             toExportIds.add(result.emailId);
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

//     // Summarize
//     if (toSummarizeIds.size > 0) {
//       const ids = Array.from(toSummarizeIds);
//       const emails = await prisma.email.findMany({
//         where: { id: { in: ids } },
//       });

//       for (const e of emails) {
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

//     // Export to S3 + start KB ingestion (non-fatal w/ diagnostics)
//     const s3Errors = [];
//     const kbErrors = [];
//     let ingestionJobId = null;

//     const kbConfigured =
//       !!process.env.S3_BUCKET &&
//       !!process.env.KB_ID &&
//       !!process.env.KB_DATA_SOURCE_ID;

//     if (toExportIds.size > 0 && kbConfigured) {
//       const ids = Array.from(toExportIds);
//       const emails = await prisma.email.findMany({
//         where: { id: { in: ids } },
//         include: { user: true },
//       });

//       for (const e of emails) {
//         try {
//           await exportEmailToS3(process.env.S3_BUCKET, e);
//           exported++;
//         } catch (err) {
//           s3Errors.push({
//             emailId: e.id,
//             message: err?.message || String(err),
//           });
//           // continue
//         }
//       }

//       if (exported > 0) {
//         try {
//           const start = await bedrockAgent.send(
//             new StartIngestionJobCommand({
//               knowledgeBaseId: process.env.KB_ID,
//               dataSourceId: process.env.KB_DATA_SOURCE_ID,
//             })
//           );
//           ingestionJobId = start?.ingestionJob?.ingestionJobId || null;
//         } catch (err) {
//           kbErrors.push({ message: err?.message || String(err) });
//         }
//       }
//     }

//     // Update delta token
//     if (updatedDeltaToken && updatedDeltaToken !== mailbox.deltaToken) {
//       await prisma.mailbox.update({
//         where: { id: mailbox.id },
//         data: { deltaToken: updatedDeltaToken, lastSyncedAt: new Date() },
//       });
//     }

//     return Response.json({
//       ok: true,
//       fetched,
//       summarized,
//       exported,
//       skippedOutOfRange,
//       ingestionJobId,
//       kbConfigured,
//       s3Errors,
//       kbErrors,
//       dateFilter: {
//         from: fromInc ? fromInc.toISOString() : null,
//         to: toInc ? toInc.toISOString() : null,
//       },
//     });
//   } catch (e) {
//     console.error("FETCH /api/fetch error:", e);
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

// async function upsertMessage(prisma, userId, m, accessToken, filterSender) {
//   const fromAddr = (m.from?.emailAddress?.address || "").toLowerCase();
//   const toAddrs = (m.toRecipients || [])
//     .map((r) => r.emailAddress?.address)
//     .filter(Boolean)
//     .join(", ");
//   const ccAddrs = (m.ccRecipients || [])
//     .map((r) => r.emailAddress?.address)
//     .filter(Boolean)
//     .join(", ");

//   const htmlBody =
//     m.body?.contentType === "html" ? m.body?.content || null : null;
//   const textBody =
//     m.body?.contentType === "text" ? m.body?.content || null : null;

//   const cleanHtml = htmlBody ? sanitizeEmailHtml(htmlBody) : null;
//   const snippet = snippetFromText(textBody || strip(cleanHtml || ""));

//   const { isForwarded, embeddedFrom } = parseForwardInfo({
//     subject: m.subject || "",
//     textBody: textBody || "",
//     htmlBody: cleanHtml || "",
//   });

//   if (filterSender) {
//     const s = filterSender.toLowerCase();
//     const containsSender =
//       fromAddr === s ||
//       (embeddedFrom && embeddedFrom === s) ||
//       (textBody && textBody.toLowerCase().includes(s)) ||
//       (cleanHtml && cleanHtml.toLowerCase().includes(s));
//     if (!containsSender) return null;
//   }

//   let hasAttachments = !!m.hasAttachments;
//   if (m.hasAttachments) {
//     try {
//       const att = await graphGetAttachments(accessToken, m.id);
//       hasAttachments = Array.isArray(att?.value) && att.value.length > 0;
//     } catch {}
//   }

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
//       data: { ...data, messageId: m.internetMessageId },
//     });
//     emailId = created.id;
//   }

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
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { requireSession } from "@/lib/auth/session";
import {
  graphDeltaInbox,
  graphGetAttachments,
  graphListMessagesBySender,
  graphListAllMessagesBySender,
} from "@/lib/graph";
import { parseForwardInfo } from "@/lib/mail/forwardParse";
import { sanitizeEmailHtml, snippetFromText } from "@/lib/mail/sanitize";
// NOTE: no summarize imports here anymore
import { exportEmailToS3 } from "@/lib/kb/export";
import { bedrockAgent, StartIngestionJobCommand } from "@/lib/aws";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

/** Parse "YYYY-MM-DD" or ISO; returns Date or null */
function parseDateSafe(s) {
  if (!s || typeof s !== "string") return null;
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}
function dayStart(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}
function dayEnd(d) {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
}
function isWithin(dateLike, from, to) {
  const t = new Date(dateLike);
  if (isNaN(t.getTime())) return false;
  if (from && t < from) return false;
  if (to && t > to) return false;
  return true;
}

export async function POST(req) {
  try {
    const session = await requireSession();
    const body = await req.json();
    const { senderEmail, mode = "backfill", dateFrom, dateTo } = body || {};

    if (!senderEmail) {
      return new Response(
        JSON.stringify({ ok: false, error: "senderEmail is required" }),
        { status: 400 }
      );
    }

    // Optional inclusive date filter
    const fromRaw = parseDateSafe(dateFrom);
    const toRaw = parseDateSafe(dateTo);
    const fromInc = fromRaw ? dayStart(fromRaw) : null;
    const toInc = toRaw ? dayEnd(toRaw) : null;

    // Ensure user + mailbox rows
    const user = await prisma.user.upsert({
      where: { email: session.user.email },
      update: { provider: "azure-ad", tenantId: session.tenantId || "" },
      create: {
        email: session.user.email,
        provider: "azure-ad",
        tenantId: session.tenantId || "",
      },
    });

    // Robust find-or-create (avoids unique upsert assumptions)
    let mailbox = await prisma.mailbox.findFirst({
      where: { userId: user.id },
    });
    if (!mailbox)
      mailbox = await prisma.mailbox.create({ data: { userId: user.id } });

    let fetched = 0;
    let exported = 0;
    let summarized = 0; // stays 0 (no auto-summarization)
    let skippedOutOfRange = 0;
    let updatedDeltaToken = mailbox.deltaToken;

    const toExportIds = new Set();

    if (mode === "backfill") {
      let page = await graphListMessagesBySender(
        session.accessToken,
        senderEmail,
        1000
      );

      while (true) {
        for (const m of page.value || []) {
          // Date filter (includes receivedDateTime fallback)
          const sentAt = m.sentDateTime || m.receivedDateTime;
          if ((fromInc || toInc) && !isWithin(sentAt, fromInc, toInc)) {
            skippedOutOfRange++;
            continue;
          }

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
          const sentAt = m.sentDateTime || m.receivedDateTime;
          if ((fromInc || toInc) && !isWithin(sentAt, fromInc, toInc)) {
            skippedOutOfRange++;
            continue;
          }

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

    // Export to S3 + start KB ingestion (non-fatal + diagnostics)
    const s3Errors = [];
    const kbErrors = [];
    let ingestionJobId = null;

    const kbConfigured =
      !!process.env.S3_BUCKET &&
      !!process.env.KB_ID &&
      !!process.env.KB_DATA_SOURCE_ID;

    if (toExportIds.size > 0 && kbConfigured) {
      const ids = Array.from(toExportIds);
      const emails = await prisma.email.findMany({
        where: { id: { in: ids } },
        include: { user: true },
      });

      for (const e of emails) {
        try {
          await exportEmailToS3(process.env.S3_BUCKET, e);
          exported++;
        } catch (err) {
          s3Errors.push({
            emailId: e.id,
            message: err?.message || String(err),
          });
        }
      }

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
          kbErrors.push({ message: err?.message || String(err) });
        }
      }
    }

    // Update delta token
    if (updatedDeltaToken && updatedDeltaToken !== mailbox.deltaToken) {
      await prisma.mailbox.update({
        where: { id: mailbox.id },
        data: { deltaToken: updatedDeltaToken, lastSyncedAt: new Date() },
      });
    }

    return Response.json({
      ok: true,
      fetched,
      summarized, // always 0 here
      exported,
      skippedOutOfRange,
      ingestionJobId,
      kbConfigured,
      s3Errors,
      kbErrors,
      dateFilter: {
        from: fromInc ? fromInc.toISOString() : null,
        to: toInc ? toInc.toISOString() : null,
      },
    });
  } catch (e) {
    console.error("FETCH /api/fetch error:", e);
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
 * Returns: { emailId } when email matches criteria
 */
async function upsertMessage(
  prisma,
  userId,
  m,
  accessToken,
  filterSender // when set, skip non-matching senders (delta mode)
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
      /* ignore */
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
      data: { ...data, messageId: m.internetMessageId },
    });
    emailId = created.id;
  }

  return { emailId };
}

function strip(html) {
  return (html || "")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
