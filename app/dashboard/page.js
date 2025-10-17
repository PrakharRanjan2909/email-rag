"use client";
import { useEffect, useState } from "react";
import Header from "@/components/Header";
import Filters from "@/components/Filters";
import EmailCard from "@/components/EmailCard";
import styles from "./DashboardPage.module.css";
import RagSearch from "@/components/RagSearch";

export default function DashboardPage() {
  const [sender, setSender] = useState("");
  const [loadingFetch, setLoadingFetch] = useState(false);
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState([]);
  const [provider, setProvider] = useState("azure"); // 'azure' | 'gemini'

  const [dateFrom, setDateFrom] = useState("2025-08-01");
  const [dateTo, setDateTo] = useState("2025-09-08"); // Current date
  const [filters, setFilters] = useState({
    attachments: false,
    forwarded: false,
    from: "",
    to: "",
  });
  function handleSummaryUpdated({ emailId, summary, model }) {
    setItems((prev) =>
      prev.map((i) => (i.id === emailId ? { ...i, summary, model } : i))
    );
  }

  async function load() {
    setLoading(true);
    const params = new URLSearchParams();
    if (sender) params.set("sender", sender);
    if (filters.attachments) params.set("attachments", "true");
    if (filters.forwarded) params.set("forwarded", "true");
    if (filters.from) params.set("from", filters.from);
    if (filters.to) params.set("to", filters.to);
    const res = await fetch(`/api/messages?${params.toString()}`);
    const data = await res.json();
    setItems(data.items || []);
    setLoading(false);
  }

  useEffect(() => {
    load(); /* initial */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <main className={styles.shell}>
      <Header />
      <RagSearch />
      <section className={styles.toolbar}>
        <input
          placeholder="Sender email e.g. taxsutra@taxsutra.com"
          value={sender}
          onChange={(e) => setSender(e.target.value)}
          className={styles.input}
        />

        {/* Add date inputs */}
        <input
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          className={styles.input}
          title="From date"
        />

        <input
          type="date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          className={styles.input}
          title="To date"
        />

        {/* Provider select */}
        <select
          className={styles.select}
          value={provider}
          onChange={(e) => setProvider(e.target.value)}
          title="Choose the model used for (re)generating summaries"
        >
          <option value="azure">Azure OpenAI (GPT)</option>
          <option value="gemini">Google Gemini</option>
        </select>

        <button
          onClick={async () => {
            setLoadingFetch(true);
            const requestBody = {
              senderEmail: sender,
              mode: "backfill",
              provider,
              dateFrom,
              dateTo,
            };
            console.log("Fetching emails with params:", requestBody);
            // console.log("Sending request:", requestBody); // Debug log
            // await fetch("/api/fetch", {
            //   method: "POST",
            //   headers: { "Content-Type": "application/json" },
            //   body: JSON.stringify({
            //     senderEmail: sender,
            //     mode: "backfill",
            //     provider,
            //     dateFrom: "2025-08-01",
            //     dateTo: "2025-09-08",
            //   }),
            // });
            // setLoadingFetch(false);
            // await load();
            // const response = await fetch("/api/fetch", {
            //   method: "POST",
            //   headers: { "Content-Type": "application/json" },
            //   body: JSON.stringify(requestBody),
            // });

            // const result = await response.json();
            // console.log("Response:", result); // Debug log

            // setLoadingFetch(false);
            // await load();

            try {
              const response = await fetch("/api/fetch", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(requestBody),
              });

              if (!response.ok) {
                console.error(
                  "Fetch failed:",
                  response.status,
                  response.statusText
                );
              }

              const result = await response.json();
              console.log("Fetch result:", result);
            } catch (error) {
              console.error("Fetch error:", error);
            }

            setLoadingFetch(false);
            await load();
          }}
          className={`${styles.btn} ${styles.btnPrimary}`}
          disabled={!sender || loadingFetch}
          title={!sender ? "Enter a sender email first" : "Backfill emails"}
        >
          {loadingFetch ? "Fetching..." : "Fetch"}
        </button>

        <button
          onClick={async () => {
            setLoadingFetch(true);
            await fetch("/api/fetch", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                senderEmail: sender,
                mode: "delta",
                provider,
                dateFrom,
                dateTo,
              }),
            });
            setLoadingFetch(false);
            await load();
          }}
          className={`${styles.btn} ${styles.btnSuccess}`}
          disabled={!sender || loadingFetch}
          title={
            !sender ? "Enter a sender email first" : "Fetch only new emails"
          }
        >
          Fetch New
        </button>
      </section>

      <section className={styles.filters}>
        <Filters value={filters} onChange={setFilters} onApply={load} />
      </section>

      <section className={styles.results}>
        {loading ? (
          <div className={styles.spinnerWrap}>
            <div className={styles.spinner} aria-label="Loading" />
            <p className={styles.muted}>Loading…</p>
          </div>
        ) : (
          <>
            <div className={styles.grid}>
              {/* {items.map((i) => (
                <EmailCard key={i.id} item={i} provider={provider} />
              ))} */}

              {items.map((i) => (
                <EmailCard
                  key={i.id}
                  item={i}
                  provider={provider}
                  onSummaryUpdated={handleSummaryUpdated}
                />
              ))}
            </div>
            {items.length === 0 && (
              <p className={styles.muted}>No emails found.</p>
            )}
          </>
        )}
      </section>
    </main>
  );
}
