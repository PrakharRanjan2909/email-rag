// Forward parse utility
// Heuristics to detect forwards and extract embedded original sender lines.

const FROM_LINE = /^From:\s*(.+?)\s*<([^>]+)>/im;
const SIMPLE_FROM = /^From:\s*([^<\r\n]+@[^>\r\n]+)\s*$/im;

export function parseForwardInfo({
  subject = "",
  textBody = "",
  htmlBody = "",
}) {
  let isForwarded = /^(\s*fw:|\s*fwd:)/i.test(subject);
  let embeddedFrom = null;

  const bodyText = textBody || htmlToText(htmlBody || "");
  const m1 = bodyText.match(FROM_LINE);
  if (m1) {
    isForwarded = true;
    embeddedFrom = m1[2].trim().toLowerCase();
  } else {
    const m2 = bodyText.match(SIMPLE_FROM);
    if (m2) {
      isForwarded = true;
      embeddedFrom = m2[1].trim().toLowerCase();
    }
  }

  return { isForwarded, embeddedFrom };
}

function htmlToText(html) {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
