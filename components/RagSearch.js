"use client";
import { useState } from "react";
import styles from "./RagSearch.module.css";

export default function RagSearch({ defaultQuestion = "" }) {
  const [q, setQ] = useState(defaultQuestion);
  const [loading, setLoading] = useState(false);
  const [answer, setAnswer] = useState("");
  const [sources, setSources] = useState([]);

  async function ask() {
    if (!q.trim()) return;
    setLoading(true);
    setAnswer("");
    setSources([]);
    try {
      const res = await fetch("/api/kb/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Query failed");
      setAnswer(data.answer || "");
      setSources(data.sources || []);
    } catch (e) {
      setAnswer(`Error: ${e.message}`);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className={styles.wrap}>
      <div className={styles.row}>
        <input
          className={styles.input}
          placeholder="Ask your emails (e.g., What GST updates did Taxsutra send last month?)"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && ask()}
        />
        <button className={styles.btn} onClick={ask} disabled={loading}>
          {loading ? "Searching..." : "Ask"}
        </button>
      </div>

      {answer && (
        <div className={styles.answerBox}>
          <div style={{ whiteSpace: "pre-wrap" }}>{answer}</div>
          {sources?.length > 0 && (
            <div className={styles.sources}>
              <div>Sources:</div>
              <ul>
                {sources.map((s, idx) => (
                  <li key={idx}>
                    {s.uri || "(no uri)"}
                    {s?.metadata?.messageId ? ` • ${s.metadata.messageId}` : ""}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
