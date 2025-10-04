"use client";
import { useState, useEffect } from "react";
import styles from "./EmailCard.module.css";

export default function EmailCard({
  item,
  provider = "azure",
  onSummaryUpdated,
}) {
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState(null);
  const [summarizing, setSummarizing] = useState(false);

  // Local states so the tile updates instantly
  const [localSummary, setLocalSummary] = useState(item.summary || null);
  const [model, setModel] = useState(item.model || null);

  useEffect(() => {
    if (!open) return;
    (async () => {
      const res = await fetch(`/api/message/${item.id}`);
      const data = await res.json();
      setDetail(data);
      const latestModel = data?.summaries?.[0]?.model || model;
      if (latestModel) setModel(latestModel);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, item.id]);

  async function regenerate() {
    try {
      setSummarizing(true);
      const resp = await fetch("/api/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emailIds: [item.id], provider }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.ok) {
        throw new Error(data?.error || `Summarize failed (${resp.status})`);
      }
      const { summaryText, model: newModel } = data.results[0] || {};
      if (summaryText) setLocalSummary(summaryText);
      if (newModel) setModel(newModel);

      // Let parent update its list too (so pagination/search stays correct)
      onSummaryUpdated?.({
        emailId: item.id,
        summary: summaryText,
        model: newModel,
      });

      // Refresh the detail panel for sanitized HTML, etc.
      const res2 = await fetch(`/api/message/${item.id}`);
      setDetail(await res2.json());
    } catch (err) {
      alert(err.message || "Failed to regenerate summary");
    } finally {
      setSummarizing(false);
    }
  }

  return (
    <div className={styles.card}>
      <div className={styles.row}>
        <div>
          <div className={styles.subject}>{item.subject}</div>
          <div className={styles.meta}>
            {new Date(item.sentAt).toLocaleString()}
          </div>

          {localSummary ? (
            <p className={styles.summary}>{localSummary}</p>
          ) : (
            <p className={styles.summary} style={{ color: "var(--muted)" }}>
              {item.snippet}
            </p>
          )}

          <div className={styles.tags}>
            {model && (
              <span className={`${styles.tag} ${styles.tagModel}`}>
                {model}
              </span>
            )}
            {item.isForwarded && (
              <span className={`${styles.tag} ${styles.tagWarn}`}>
                Forwarded
              </span>
            )}
            {item.hasAttachments && (
              <span className={`${styles.tag} ${styles.tagInfo}`}>
                Attachments
              </span>
            )}
          </div>
        </div>

        <button
          onClick={() => setOpen((v) => !v)}
          className={styles.viewBtn}
          aria-expanded={open}
          aria-controls={`email-detail-${item.id}`}
        >
          {open ? "Hide" : "View"}
        </button>
      </div>

      {open && detail && (
        <>
          <div className={styles.divider} />
          <div className={styles.detail} id={`email-detail-${item.id}`}>
            <div className={styles.kv}>
              <b>From:</b> <span>{detail.fromAddress}</span>
              <b>To:</b> <span>{detail.toAddresses}</span>
              {detail.ccAddresses && (
                <>
                  <b>CC:</b> <span>{detail.ccAddresses}</span>
                </>
              )}
            </div>

            <div
              className={styles.htmlBody}
              dangerouslySetInnerHTML={{
                __html: detail.htmlBody || "<p>(no HTML)</p>",
              }}
            />

            <div className={styles.actions}>
              <button
                onClick={regenerate}
                className={styles.regenBtn}
                disabled={summarizing}
                title={`Summarize with ${
                  provider === "gemini" ? "Gemini" : "Azure OpenAI"
                }`}
              >
                {summarizing ? "Summarizing..." : "Regenerate summary"}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
