"""Financial Earnings Call & Quarterly Filing Sentiment, Red-Flag Detection, and Grounded Q&A."""

import re

_POSITIVE_LEXICON = {
    "growth", "expanded", "expansion", "strong", "record", "beat", "outperformed",
    "momentum", "acceleration", "resilient", "robust", "margin", "profitability",
    "dividend", "upgrade", "demand", "pipeline", "deal", "wins", "efficiency", "free cash flow",
}
_NEGATIVE_LEXICON = {
    "headwind", "headwinds", "decline", "declined", "contraction", "compression", "attrition",
    "slowdown", "weakness", "delay", "delayed", "uncertainty", "cautious", "cut", "downgrade",
    "litigation", "penalty", "regulatory", "default", "impairment", "write-off", "churn",
    "pressure", "macro", "shortfall", "restructuring", "layoff", "debt",
}

_RED_FLAG_PATTERNS: list[tuple[str, str, re.Pattern[str]]] = [
    ("Margin Compression", "High", re.compile(r"(margin\s+(?:compression|pressure|decline|contraction)|ebitda\s+fell)", re.I)),
    ("Guidance Cut / Cautious Outlook", "High", re.compile(r"(guidance\s+(?:cut|lowered|revised\s+down)|cautious\s+outlook|macro\s+headwind)", re.I)),
    ("Client / Deal Delay", "Medium", re.compile(r"(deal\s+(?:delay|deferral|slippage)|client\s+spend\s+pause|discretionary\s+spend\s+cut)", re.I)),
    ("Regulatory / Legal Risk", "High", re.compile(r"(regulatory\s+(?:action|penalty|scrutiny)|litigation|sebi\s+notice|compliance\s+issue)", re.I)),
    ("Attrition / Restructuring", "Medium", re.compile(r"(attrition|restructuring|layoff|workforce\s+reduction)", re.I)),
]


def split_filing_chunks(content: str) -> list[str]:
    paras = [p.strip() for p in re.split(r"\r?\n\s*\r?\n", content.strip()) if p.strip()]
    if len(paras) >= 2:
        return paras
    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", content.strip()) if s.strip()]
    chunks: list[str] = []
    buf: list[str] = []
    for sent in sentences:
        buf.append(sent)
        if len(buf) >= 3:
            chunks.append(" ".join(buf))
            buf = []
    if buf:
        chunks.append(" ".join(buf))
    return chunks or [content.strip()]


def analyze_filing_text(content: str) -> dict:
    lower = content.lower()
    pos_hits = sum(lower.count(term) for term in _POSITIVE_LEXICON)
    neg_hits = sum(lower.count(term) for term in _NEGATIVE_LEXICON)
    total = pos_hits + neg_hits
    score = round((pos_hits - neg_hits) / total, 3) if total > 0 else 0.0
    tone = "Bullish" if score >= 0.18 else "Cautious / Bearish" if score <= -0.15 else "Neutral / Balanced"

    chunks = split_filing_chunks(content)
    flags = []
    for flag_name, severity, pattern in _RED_FLAG_PATTERNS:
        for idx, chunk in enumerate(chunks, start=1):
            if pattern.search(chunk):
                flags.append(
                    {
                        "flag": flag_name,
                        "severity": severity,
                        "section": f"Section {idx}",
                        "excerpt": chunk[:220],
                    }
                )
                break

    return {
        "sentiment_score": score,
        "tone_label": tone,
        "positive_signals": pos_hits,
        "negative_signals": neg_hits,
        "risk_flags": flags,
        "chunk_count": len(chunks),
    }


def ask_filing(content: str, question: str) -> dict:
    chunks = split_filing_chunks(content)
    q_tokens = set(re.findall(r"[a-z0-9]{2,}", question.lower()))
    scored = []
    for idx, chunk in enumerate(chunks, start=1):
        c_tokens = set(re.findall(r"[a-z0-9]{2,}", chunk.lower()))
        overlap = len(q_tokens & c_tokens)
        if overlap > 0:
            scored.append((overlap, idx, chunk))

    scored.sort(key=lambda item: -item[0])
    top = scored[:3] if scored else [(0, 1, chunks[0])]

    citations = [
        {"section": f"Section {idx}", "match_score": score, "excerpt": text[:280]}
        for score, idx, text in top
    ]
    answer = "\n\n".join(f"- **[Section {idx}]** {text[:280]}" for _, idx, text in top)
    return {"question": question, "answer": answer, "citations": citations}


def compare_filings(
    older_meta: dict,
    older_flags: list[dict],
    newer_meta: dict,
    newer_flags: list[dict],
) -> dict:
    """Computes Quarter-over-Quarter sentiment drift and red-flag diff (New, Resolved, Persistent)."""
    old_map = {f["flag"]: f for f in older_flags}
    new_map = {f["flag"]: f for f in newer_flags}

    new_flags = [new_map[k] for k in new_map if k not in old_map]
    resolved_flags = [old_map[k] for k in old_map if k not in new_map]
    persistent_flags = [new_map[k] for k in new_map if k in old_map]

    delta = round(float(newer_meta["sentiment_score"]) - float(older_meta["sentiment_score"]), 3)
    if delta >= 0.08 and len(new_flags) == 0:
        drift_label = "Improving Tone"
    elif delta <= -0.08 or len(new_flags) >= 2:
        drift_label = "Deteriorating Tone"
    else:
        drift_label = "Mixed / Watchlist"

    return {
        "older": older_meta,
        "newer": newer_meta,
        "sentiment_delta": delta,
        "drift_label": drift_label,
        "new_red_flags": new_flags,
        "resolved_red_flags": resolved_flags,
        "persistent_red_flags": persistent_flags,
    }
