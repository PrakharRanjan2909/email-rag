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
  top = 999
) {
  // $search requires ConsistencyLevel: eventual
  const query = `$search="from:${senderEmail}"&$top=${top}`;
  return graphGet("/me/messages", accessToken, {
    headers: { ConsistencyLevel: "eventual" },
    query,
  });
}

export async function graphListAllMessagesBySender(
  accessToken,
  senderEmail,
  maxEmails = 1000 // Set a reasonable limit
) {
  let allMessages = [];
  let nextLink = null;
  let pageCount = 0;

  do {
    let result;
    if (nextLink) {
      // Use the @odata.nextLink for subsequent pages
      const path = nextLink.replace(GRAPH_BASE, "");
      result = await graphGet(path, accessToken);
    } else {
      // First page
      const query = `$search="from:${senderEmail}"&$top=999`;
      result = await graphGet("/me/messages", accessToken, {
        headers: { ConsistencyLevel: "eventual" },
        query,
      });
    }

    allMessages = allMessages.concat(result.value || []);
    nextLink = result["@odata.nextLink"];
    pageCount++;

    console.log(
      `Page ${pageCount}: Fetched ${
        result.value?.length || 0
      } messages, total: ${allMessages.length}`
    );

    // Safety break to avoid infinite loops
    if (allMessages.length >= maxEmails) {
      console.log(`Reached maximum limit of ${maxEmails} emails`);
      break;
    }
  } while (nextLink && pageCount < 10); // Limit to 10 pages as safety

  return { value: allMessages };
}

export async function graphListMessagesBySenderAndDateRange(
  accessToken,
  senderEmail,
  dateFrom,
  dateTo,
  maxEmails = 1000
) {
  // Convert dates to ISO format for Graph API
  const fromISO = new Date(dateFrom).toISOString();
  const toISO = new Date(dateTo + "T23:59:59").toISOString();

  let allMessages = [];
  let nextLink = null;
  let pageCount = 0;

  do {
    let result;
    if (nextLink) {
      const path = nextLink.replace(GRAPH_BASE, "");
      result = await graphGet(path, accessToken);
    } else {
      // Search with sender and date range
      const searchQuery = `from:${senderEmail} AND received>=${fromISO} AND received<=${toISO}`;
      const query = `$search="${searchQuery}"&$top=999`;
      result = await graphGet("/me/messages", accessToken, {
        headers: { ConsistencyLevel: "eventual" },
        query,
      });
    }

    allMessages = allMessages.concat(result.value || []);
    nextLink = result["@odata.nextLink"];
    pageCount++;

    console.log(
      `Page ${pageCount}: Fetched ${
        result.value?.length || 0
      } messages, total: ${allMessages.length}`
    );

    if (allMessages.length >= maxEmails) break;
  } while (nextLink && pageCount < 20);

  return { value: allMessages };
}

export async function graphDeltaInbox(accessToken, deltaLink = null) {
  const path = deltaLink ? "" : "/me/mailFolders/Inbox/messages/delta";
  const url = deltaLink ? deltaLink.replace(GRAPH_BASE, "") : path;
  return graphGet(url, accessToken);
}

export async function graphGetAttachments(accessToken, messageId) {
  return graphGet(`/me/messages/${messageId}/attachments`, accessToken);
}
