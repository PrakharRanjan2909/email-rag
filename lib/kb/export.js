import { s3, PutObjectCommand } from "@/lib/aws";

/** crude HTML -> text fallback */
function strip(html = "") {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Turn an Email row into clean text */
export function emailToText(email) {
  if (email?.textBody && email.textBody.trim().length > 0)
    return email.textBody;
  if (email?.htmlBody) return strip(email.htmlBody);
  return `${email.subject || ""}\n\n${email.snippet || ""}`.trim();
}

/** S3 key prefix using sender + date partitioning */
function s3PrefixFor(email) {
  const d = new Date(email.sentAt);
  const yyyy = d.toISOString().slice(0, 10); // YYYY-MM-DD
  const sender = (email.fromAddress || "unknown").toLowerCase();
  return `emails/sender=${sender}/date=${yyyy}`;
}

/** Upload one email (text + metadata sidecar) */
export async function exportEmailToS3(bucket, email) {
  const prefix = s3PrefixFor(email);
  const textKey = `${prefix}/${email.messageId}.txt`;
  const metaKey = `${textKey}.metadata.json`;

  const bodyText = emailToText(email) || "(empty)";

  // 1) text
  await s3.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: textKey,
      Body: bodyText,
      ContentType: "text/plain; charset=utf-8",
    })
  );

  // 2) metadata sidecar (filterable fields)
  const sentNum = Number(
    new Date(email.sentAt).toISOString().slice(0, 10).replace(/-/g, "")
  ); // e.g. 20250829

  const sidecar = {
    metadataAttributes: {
      messageId: {
        value: { type: "STRING", stringValue: email.messageId },
        includeForEmbedding: false,
      },
      sender: {
        value: {
          type: "STRING",
          stringValue: (email.fromAddress || "").toLowerCase(),
        },
        includeForEmbedding: true,
      },
      recipient: {
        value: { type: "STRING", stringValue: email.user?.email || "" },
        includeForEmbedding: false,
      },
      sentAt: {
        value: { type: "NUMBER", numberValue: sentNum },
        includeForEmbedding: false,
      },
      isForwarded: {
        value: { type: "STRING", stringValue: String(!!email.isForwarded) },
        includeForEmbedding: false,
      },
      hasAttach: {
        value: { type: "STRING", stringValue: String(!!email.hasAttachments) },
        includeForEmbedding: false,
      },
    },
  };

  await s3.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: metaKey,
      Body: JSON.stringify(sidecar),
      ContentType: "application/json",
    })
  );

  return { textKey, metaKey };
}
