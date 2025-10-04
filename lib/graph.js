// Graph library
const GRAPH_BASE = "https://graph.microsoft.com/v1.0";

export async function graphGet(
  path,
  accessToken,
  { headers = {}, query = "" } = {}
) {
  const url = `${GRAPH_BASE}${path}${query ? `?${query}` : ""}`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...headers,
    },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Graph error ${res.status}: ${text}`);
  }
  return res.json();
}

export async function graphListMessagesBySender(
  accessToken,
  senderEmail,
  top = 25
) {
  // $search requires ConsistencyLevel: eventual
  const query = `$search="from:${senderEmail}"&$top=${top}`;
  return graphGet("/me/messages", accessToken, {
    headers: { ConsistencyLevel: "eventual" },
    query,
  });
}

export async function graphDeltaInbox(accessToken, deltaLink = null) {
  const path = deltaLink ? "" : "/me/mailFolders/Inbox/messages/delta";
  const url = deltaLink ? deltaLink.replace(GRAPH_BASE, "") : path;
  return graphGet(url, accessToken);
}

export async function graphGetAttachments(accessToken, messageId) {
  return graphGet(`/me/messages/${messageId}/attachments`, accessToken);
}
