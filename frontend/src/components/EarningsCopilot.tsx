"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, FileText, GitCompare, Send, Trash2, Upload } from "lucide-react";
import { api, type FilingCompareResult, type FilingItem, type FilingQAResult } from "@/lib/api";

interface Props {
  filings: FilingItem[];
  onFilingAdded: (item: FilingItem) => void;
  onFilingDeleted: (id: string) => void;
}

export function EarningsCopilot({ filings, onFilingAdded, onFilingDeleted }: Props) {
  const [selectedId, setSelectedId] = useState<string>(filings[0]?.id ?? "");
  const [ticker, setTicker] = useState("INFY.NS");
  const [quarter, setQuarter] = useState("Q3 FY26");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [question, setQuestion] = useState("");
  const [qa, setQa] = useState<FilingQAResult | null>(null);
  const [olderId, setOlderId] = useState<string>(filings[1]?.id ?? "");
  const [newerId, setNewerId] = useState<string>(filings[0]?.id ?? "");
  const [diffResult, setDiffResult] = useState<FilingCompareResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const active = filings.find((f) => f.id === selectedId) ?? filings[0] ?? null;

  useEffect(() => {
    if (filings.length >= 2) {
      const oId = olderId && filings.some((f) => f.id === olderId) ? olderId : filings[filings.length - 1].id;
      const nId = newerId && filings.some((f) => f.id === newerId) ? newerId : filings[0].id;
      if (oId !== nId) {
        setOlderId(oId);
        setNewerId(nId);
        void api.compareFilings(oId, nId).then(setDiffResult).catch(() => {});
      }
    } else {
      setDiffResult(null);
    }
  }, [filings.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleCompare = async (oId: string, nId: string) => {
    setOlderId(oId);
    setNewerId(nId);
    if (!oId || !nId || oId === nId) return;
    try {
      const res = await api.compareFilings(oId, nId);
      setDiffResult(res);
    } catch {
      // ignore invalid pair
    }
  };

  const handleAnalyzePaste = async (e: React.FormEvent) => {
    e.preventDefault();
    if (content.trim().length < 20) {
      setErr("Please paste at least a short paragraph of earnings commentary.");
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      const created = await api.analyzeFiling({
        ticker: ticker || "NSE",
        quarter: quarter || "Q3 FY26",
        title: title.trim() || `${ticker} ${quarter} Transcript`,
        content,
      });
      onFilingAdded(created);
      setSelectedId(created.id);
      setTitle("");
      setContent("");
      setQa(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to analyze filing.");
    } finally {
      setBusy(false);
    }
  };

  const handleFileUpload = async (file: File) => {
    setBusy(true);
    setErr(null);
    try {
      const created = await api.uploadFilingPdf(file, ticker || "NSE", quarter || "Q3 FY26");
      onFilingAdded(created);
      setSelectedId(created.id);
      setQa(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to parse uploaded filing.");
    } finally {
      setBusy(false);
    }
  };

  const handleAsk = async (q: string) => {
    if (!active || !q.trim()) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await api.askFiling(active.id, q.trim());
      setQa(res);
      setQuestion(q);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Query failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteFiling = async (id: string) => {
    setBusy(true);
    setErr(null);
    try {
      await api.deleteFiling(id);
      onFilingDeleted(id);
      if (selectedId === id) {
        setSelectedId("");
        setQa(null);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Delete failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Left: Filing Selector & Ingest */}
      <div className="lg:col-span-5 space-y-4">
        <div className="paper-card p-4 sm:p-5">
          <div className="flex items-center justify-between border-b border-[#d5cab8] pb-3 mb-3">
            <div>
              <p className="text-[11px] uppercase tracking-[0.16em] text-[#544e46] font-semibold">
                Filing Archive
              </p>
              <h2 className="font-editorial text-lg font-bold">Analyzed Transcripts</h2>
            </div>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={busy}
              className="paper-btn-outline px-2.5 py-1.5 text-xs font-num font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload PDF/TXT
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,.txt,.md"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleFileUpload(f);
                e.target.value = "";
              }}
            />
          </div>

          {filings.length === 0 ? (
            <p className="text-xs text-[#544e46]">
              No transcripts ingested yet. Load the NSE Demo or paste/upload a quarterly filing below.
            </p>
          ) : (
            <div className="space-y-2">
              {filings.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(f.id);
                    setQa(null);
                  }}
                  className={`w-full text-left p-3 border cursor-pointer ${
                    active?.id === f.id
                      ? "border-[#171614] bg-[#ece4d6]"
                      : "border-[#d5cab8] bg-[#fbf8f2] hover:bg-[#f2ebde]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-num text-xs font-bold text-[#171614]">
                      {f.ticker} · {f.quarter}
                    </span>
                    <span
                      className={`text-[10px] font-num px-1.5 py-0.5 border font-semibold ${
                        f.sentiment_score >= 0.18
                          ? "border-[#1b5e3a] text-[#1b5e3a] bg-[#eaf4ee]"
                          : f.sentiment_score <= -0.15
                            ? "border-[#b53724] text-[#b53724] bg-[#fbece9]"
                            : "border-[#a6631b] text-[#a6631b] bg-[#fbf3e4]"
                      }`}
                    >
                      {f.tone_label}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-1">
                    <p className="text-xs font-semibold text-[#171614] line-clamp-1">{f.title}</p>
                    <span
                      role="button"
                      tabIndex={0}
                      title="Delete filing"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleDeleteFiling(f.id);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.stopPropagation();
                          void handleDeleteFiling(f.id);
                        }
                      }}
                      className="p-1 text-[#b53724] hover:bg-[#fbece9]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </span>
                  </div>
                  <p className="text-[11px] font-num text-[#544e46] mt-0.5">
                    {f.risk_flags.length} Red Flags · {f.chunk_count} Indexed Sections
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Paste New Transcript */}
        <form onSubmit={handleAnalyzePaste} className="paper-card p-4 sm:p-5 space-y-3">
          <p className="text-[11px] uppercase tracking-[0.16em] text-[#544e46] font-semibold">
            Ingest New Filing or Earnings Call
          </p>
          <div className="grid grid-cols-2 gap-2">
            <input
              value={ticker}
              onChange={(e) => setTicker(e.target.value)}
              placeholder="Ticker (e.g. INFY.NS)"
              className="border border-[#171614] bg-[#fbf8f2] px-2.5 py-1.5 text-xs font-num"
            />
            <input
              value={quarter}
              onChange={(e) => setQuarter(e.target.value)}
              placeholder="Quarter (Q3 FY26)"
              className="border border-[#171614] bg-[#fbf8f2] px-2.5 py-1.5 text-xs font-num"
            />
          </div>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Filing headline (optional)"
            className="w-full border border-[#171614] bg-[#fbf8f2] px-2.5 py-1.5 text-xs"
          />
          <textarea
            rows={4}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Paste management commentary, SEBI filing excerpts, or earnings call Q&A..."
            className="w-full border border-[#171614] bg-[#fbf8f2] p-2.5 text-xs leading-relaxed"
          />
          {err && <p className="text-xs text-[#b53724] font-semibold">{err}</p>}
          <button
            type="submit"
            disabled={busy}
            className="paper-btn w-full py-2 text-xs font-num font-semibold cursor-pointer"
          >
            {busy ? "Scanning Filing..." : "Run Red-Flag & Sentiment Scan"}
          </button>
        </form>
      </div>

      {/* Right: Red-Flag Dossier + Grounded Q&A */}
      <div className="lg:col-span-7 space-y-4">
        {active ? (
          <>
            <div className="paper-card p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#d5cab8] pb-3 mb-4">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.16em] text-[#544e46] font-semibold inline-flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5" />
                    {active.ticker} · {active.quarter}
                  </p>
                  <h2 className="font-editorial text-xl font-bold text-[#171614] mt-0.5">
                    {active.title}
                  </h2>
                </div>
                <div className="text-right font-num">
                  <div className="text-[10px] uppercase text-[#544e46]">Sentiment Index</div>
                  <div className="text-xl font-bold text-[#171614]">
                    {active.sentiment_score > 0 ? "+" : ""}
                    {active.sentiment_score.toFixed(2)}
                  </div>
                  <div className="text-[11px] text-[#544e46]">{active.tone_label}</div>
                </div>
              </div>

              <h3 className="text-xs uppercase tracking-[0.14em] font-semibold text-[#544e46] mb-2.5">
                Automated Risk & Red-Flag Detection ({active.risk_flags.length})
              </h3>
              {active.risk_flags.length === 0 ? (
                <div className="p-3 bg-[#eaf4ee] border border-[#1b5e3a] text-xs text-[#114027]">
                  No high-severity earnings red flags detected across {active.chunk_count} sections.
                </div>
              ) : (
                <div className="space-y-3">
                  {active.risk_flags.map((flag, i) => (
                    <div
                      key={i}
                      className="p-3.5 bg-[#fbece9] border-[1.5px] border-[#b53724]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#68190d]">
                        <span className="inline-flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          {flag.flag}
                        </span>
                        <div className="flex items-center gap-1.5 font-num text-[10px] uppercase">
                          <span className="px-2 py-0.5 bg-[#b53724] text-[#fbf8f2] font-bold">
                            {flag.severity}
                          </span>
                          <span className="px-2 py-0.5 border border-[#b53724] text-[#68190d]">
                            {flag.section}
                          </span>
                        </div>
                      </div>
                      <p className="text-xs text-[#3b201c] mt-2 leading-relaxed">
                        &ldquo;{flag.excerpt}...&rdquo;
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Grounded Citation Q&A */}
            <div className="paper-card p-4 sm:p-5">
              <p className="text-[11px] uppercase tracking-[0.16em] text-[#544e46] font-semibold">
                Zero-Hallucination Grounded Financial RAG
              </p>
              <h3 className="font-editorial text-lg font-bold text-[#171614] mb-3">
                Ask the Filing (With Exact Section Citations)
              </h3>

              <div className="flex flex-wrap gap-1.5 mb-3">
                {[
                  "Why is there margin pressure?",
                  "What did management say about deal wins and AI pipeline?",
                  "How is free cash flow and attrition trending?",
                ].map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void handleAsk(prompt)}
                    className="text-[11px] px-2.5 py-1 border border-[#c8bca6] bg-[#f5efe4] hover:bg-[#ece4d6] text-[#171614] cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleAsk(question);
                }}
                className="flex gap-2"
              >
                <input
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Ask about margins, guidance, cash flow, or regulatory risk..."
                  className="flex-1 border border-[#171614] bg-[#fbf8f2] px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="paper-btn px-3.5 py-2 text-xs font-num font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  Ask
                </button>
              </form>

              {qa && (
                <div className="mt-4 space-y-2.5 border-t border-[#d5cab8] pt-3.5">
                  <p className="text-[11px] uppercase tracking-wider font-semibold text-[#544e46]">
                    Grounded Excerpts for &ldquo;{qa.question}&rdquo;
                  </p>
                  {qa.citations.map((c, idx) => (
                    <div key={idx} className="paper-card-soft p-3 text-xs leading-relaxed">
                      <span className="font-num text-[10px] font-bold uppercase px-1.5 py-0.5 bg-[#171614] text-[#fbf8f2] mr-2">
                        {c.section}
                      </span>
                      <span className="text-[#171614]">{c.excerpt}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Quarter-over-Quarter Tone Drift & Red-Flag Diff */}
            {filings.length >= 2 && (
              <div className="paper-card p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#d5cab8] pb-3 mb-3">
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.16em] text-[#544e46] font-semibold inline-flex items-center gap-1.5">
                      <GitCompare className="w-3.5 h-3.5" />
                      Quarter-over-Quarter Earnings Diff
                    </p>
                    <h3 className="font-editorial text-lg font-bold text-[#171614]">
                      Management Tone Drift &amp; Red-Flag Changes
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs font-num">
                    <select
                      aria-label="Older Quarter Filing"
                      value={olderId}
                      onChange={(e) => void handleCompare(e.target.value, newerId)}
                      className="border border-[#171614] bg-[#fbf8f2] px-2 py-1 text-xs"
                    >
                      {filings.map((f) => (
                        <option key={f.id} value={f.id}>
                          Base: {f.ticker} {f.quarter}
                        </option>
                      ))}
                    </select>
                    <span className="text-[#544e46]">→</span>
                    <select
                      aria-label="Newer Quarter Filing"
                      value={newerId}
                      onChange={(e) => void handleCompare(olderId, e.target.value)}
                      className="border border-[#171614] bg-[#fbf8f2] px-2 py-1 text-xs"
                    >
                      {filings.map((f) => (
                        <option key={f.id} value={f.id}>
                          Latest: {f.ticker} {f.quarter}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {diffResult && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-[#f5efe4] border border-[#d5cab8] font-num text-xs">
                      <span>
                        Sentiment: <strong>{diffResult.older.sentiment_score.toFixed(2)}</strong> ({diffResult.older.quarter}) →{" "}
                        <strong>{diffResult.newer.sentiment_score.toFixed(2)}</strong> ({diffResult.newer.quarter})
                      </span>
                      <span
                        className={`px-2 py-0.5 font-bold border ${
                          diffResult.sentiment_delta >= 0.05
                            ? "border-[#1b5e3a] bg-[#eaf4ee] text-[#1b5e3a]"
                            : "border-[#b53724] bg-[#fbece9] text-[#b53724]"
                        }`}
                      >
                        Δ {diffResult.sentiment_delta >= 0 ? "+" : ""}
                        {diffResult.sentiment_delta.toFixed(2)} · {diffResult.drift_label}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
                      <div className="p-3 bg-[#fbece9] border-[1.5px] border-[#b53724]">
                        <div className="font-num text-[10px] uppercase font-bold text-[#b53724] mb-1.5">
                          Newly Emerged ({diffResult.new_red_flags.length})
                        </div>
                        {diffResult.new_red_flags.length === 0 ? (
                          <p className="text-[#544e46]">No new red flags.</p>
                        ) : (
                          <ul className="space-y-1 font-semibold text-[#68190d]">
                            {diffResult.new_red_flags.map((f, i) => (
                              <li key={i}>+ {f.flag}</li>
                            ))}
                          </ul>
                        )}
                      </div>

                      <div className="p-3 bg-[#fbf3e4] border-[1.5px] border-[#a6631b]">
                        <div className="font-num text-[10px] uppercase font-bold text-[#a6631b] mb-1.5">
                          Persistent ({diffResult.persistent_red_flags.length})
                        </div>
                        {diffResult.persistent_red_flags.length === 0 ? (
                          <p className="text-[#544e46]">None carried over.</p>
                        ) : (
                          <ul className="space-y-1 font-semibold text-[#5c3308]">
                            {diffResult.persistent_red_flags.map((f, i) => (
                              <li key={i}>• {f.flag}</li>
                            ))}
                          </ul>
                        )}
                      </div>

                      <div className="p-3 bg-[#eaf4ee] border-[1.5px] border-[#1b5e3a]">
                        <div className="font-num text-[10px] uppercase font-bold text-[#1b5e3a] mb-1.5">
                          Resolved ({diffResult.resolved_red_flags.length})
                        </div>
                        {diffResult.resolved_red_flags.length === 0 ? (
                          <p className="text-[#544e46]">None resolved yet.</p>
                        ) : (
                          <ul className="space-y-1 font-semibold text-[#114027]">
                            {diffResult.resolved_red_flags.map((f, i) => (
                              <li key={i}>✓ {f.flag}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        ) : (
          <div className="paper-card p-8 text-center text-sm text-[#544e46]">
            Select or ingest an earnings transcript to unlock Red-Flag detection and grounded Q&A.
          </div>
        )}
      </div>
    </div>
  );
}
