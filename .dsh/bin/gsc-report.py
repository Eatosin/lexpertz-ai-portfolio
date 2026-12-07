#!/usr/bin/env python3
"""Turn a Google Search Console performance export into a decision report.

GSC exports are not a site-wide truth by default: the UI table caps at 1,000
rows, rare queries are anonymized, and a filtered export can contain one query.
This tool reads the CSVs, states what the export can and cannot support, and
ranks the opportunities that survive the sample-size check.

Usage:
    python3 .dsh/bin/gsc-report.py path/to/export.zip
    python3 .dsh/bin/gsc-report.py path/to/export.zip --out .tmp/gsc-report
    python3 .dsh/bin/gsc-report.py path/to/export.zip --json
    python3 .dsh/bin/gsc-report.py path/to/combined.csv --min-impressions 50

Supported inputs: a GSC export ZIP, a directory of CSVs, or one CSV. A combined
CSV with both Query and Page columns (API or BigQuery) enables cannibalization
and query-page mapping; the UI ZIP does not contain those pairs.

Outputs (unless --json):
    <out>/report.md
    <out>/opportunities.csv

No third-party dependencies.
"""

from __future__ import annotations

import argparse
import csv
import io
import json
import re
import sys
import zipfile
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import date
from pathlib import Path
from typing import Iterable
from urllib.parse import urlparse

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------

DEFAULT_BRAND_TERMS = (
    "lexpertz",
    "lexpertz ai",
    "lexpertzai",
    "owadokun",
    "tosin",
    "dshify",
    "axiom verify",
)

# Directional CTR benchmarks by average position. These are not Google data and
# not a promise: they exist to rank pages against each other, not to score them.
CTR_CURVE = (
    (1, 0.28),
    (2, 0.15),
    (3, 0.10),
    (4, 0.07),
    (5, 0.05),
    (6, 0.04),
    (7, 0.03),
    (8, 0.025),
    (9, 0.02),
    (10, 0.015),
    (20, 0.010),
)

HEADER_ALIASES = {
    "query": "query",
    "queries": "query",
    "top queries": "query",
    "page": "page",
    "pages": "page",
    "top pages": "page",
    "date": "date",
    "country": "country",
    "device": "device",
    "search appearance": "search_appearance",
    "search_appearance": "search_appearance",
    "filter": "filter",
    "value": "value",
    "clicks": "clicks",
    "impressions": "impressions",
    "ctr": "ctr",
    "position": "position",
    "brandedclassification": "branded_classification",
    "branded classification": "branded_classification",
}

# ---------------------------------------------------------------------------
# Data model
# ---------------------------------------------------------------------------


@dataclass
class MetricRow:
    keys: dict[str, str]
    clicks: float
    impressions: float
    position: float | None

    @property
    def ctr(self) -> float:
        return self.clicks / self.impressions if self.impressions else 0.0

    def get(self, key: str, default: str = "") -> str:
        return self.keys.get(key, default)

    @property
    def label(self) -> str:
        return self.get("query") or self.get("page") or self.get("country") or self.get("device") or ""


@dataclass
class Export:
    source: str
    filters: list[tuple[str, str]] = field(default_factory=list)
    chart: list[MetricRow] = field(default_factory=list)
    queries: list[MetricRow] = field(default_factory=list)
    pages: list[MetricRow] = field(default_factory=list)
    pairs: list[MetricRow] = field(default_factory=list)
    countries: list[MetricRow] = field(default_factory=list)
    devices: list[MetricRow] = field(default_factory=list)
    appearances: list[MetricRow] = field(default_factory=list)
    unknown_tables: list[str] = field(default_factory=list)


# ---------------------------------------------------------------------------
# Parsing
# ---------------------------------------------------------------------------


def parse_number(value: str | None) -> float:
    if value is None:
        return 0.0
    text = str(value).strip().replace(",", "").replace("%", "")
    if text in {"", "-", "~", "—", "N/A", "n/a"}:
        return 0.0
    try:
        return float(text)
    except ValueError:
        return 0.0


def parse_position(value: str | None) -> float | None:
    if value is None:
        return None
    text = str(value).strip().replace(",", "")
    if text in {"", "-", "~", "—", "N/A", "n/a"}:
        return None
    try:
        return float(text)
    except ValueError:
        return None


def canonical_header(header: str) -> str:
    clean = header.strip().lstrip("\ufeff").lower()
    return HEADER_ALIASES.get(clean, re.sub(r"\s+", "_", clean))


def parse_csv(text: str) -> tuple[list[str], list[dict[str, str]]]:
    reader = csv.DictReader(io.StringIO(text))
    if not reader.fieldnames:
        return [], []
    headers = [canonical_header(h) for h in reader.fieldnames]
    rows: list[dict[str, str]] = []
    for raw in reader:
        row: dict[str, str] = {}
        for original, canonical in zip(reader.fieldnames, headers):
            row[canonical] = (raw.get(original) or "").strip()
        rows.append(row)
    return headers, rows


def read_csvs(path: Path) -> dict[str, str]:
    """Return {filename: text} for a zip, directory, or single CSV."""
    if path.is_dir():
        return {p.name: p.read_text(encoding="utf-8-sig") for p in sorted(path.glob("*.csv"))}
    if zipfile.is_zipfile(path):
        result: dict[str, str] = {}
        with zipfile.ZipFile(path) as archive:
            for name in archive.namelist():
                if name.lower().endswith(".csv"):
                    result[name] = archive.read(name).decode("utf-8-sig")
        return result
    if path.suffix.lower() == ".csv":
        return {path.name: path.read_text(encoding="utf-8-sig")}
    raise ValueError(f"Unsupported input: {path}. Use a ZIP, a directory, or a CSV.")


def table_kind(headers: Iterable[str]) -> str | None:
    columns = set(headers)
    if {"query", "page"} <= columns:
        return "pairs"
    if "date" in columns and {"clicks", "impressions"} & columns:
        return "chart"
    if "query" in columns:
        return "queries"
    if "page" in columns:
        return "pages"
    if "country" in columns:
        return "countries"
    if "device" in columns:
        return "devices"
    if "search_appearance" in columns:
        return "appearances"
    if "filter" in columns:
        return "filters"
    return None


def parse_export(path: Path) -> Export:
    export = Export(source=str(path))
    for name, text in read_csvs(path).items():
        headers, raw_rows = parse_csv(text)
        kind = table_kind(headers)
        if kind is None:
            export.unknown_tables.append(name)
            continue

        if kind == "filters":
            for row in raw_rows:
                filter_name = row.get("filter", "").strip()
                value = row.get("value", "").strip()
                if filter_name or value:
                    export.filters.append((filter_name, value))
            continue

        rows = [
            MetricRow(
                keys={k: v for k, v in row.items() if k not in {"clicks", "impressions", "ctr", "position"}},
                clicks=parse_number(row.get("clicks")),
                impressions=parse_number(row.get("impressions")),
                position=parse_position(row.get("position")),
            )
            for row in raw_rows
        ]
        target = {
            "chart": export.chart,
            "queries": export.queries,
            "pages": export.pages,
            "pairs": export.pairs,
            "countries": export.countries,
            "devices": export.devices,
            "appearances": export.appearances,
        }[kind]
        target.extend(rows)
    return export


# ---------------------------------------------------------------------------
# Metrics
# ---------------------------------------------------------------------------


def weighted_position(rows: Iterable[MetricRow]) -> float | None:
    numerator = 0.0
    denominator = 0.0
    for row in rows:
        if row.position is None or row.impressions <= 0:
            continue
        numerator += row.position * row.impressions
        denominator += row.impressions
    return numerator / denominator if denominator else None


def totals(rows: Iterable[MetricRow]) -> tuple[float, float]:
    clicks = sum(r.clicks for r in rows)
    impressions = sum(r.impressions for r in rows)
    return clicks, impressions


def aggregate_pair_rows(pairs: Iterable[MetricRow]) -> list[MetricRow]:
    """Collapse date-level Query + Page rows into one row per query/page pair."""
    grouped: dict[tuple[str, str], list[MetricRow]] = defaultdict(list)
    for row in pairs:
        grouped[(row.get("query"), row.get("page"))].append(row)
    aggregated: list[MetricRow] = []
    for (query, page), rows in grouped.items():
        aggregated.append(
            MetricRow(
                keys={"query": query, "page": page},
                clicks=sum(row.clicks for row in rows),
                impressions=sum(row.impressions for row in rows),
                position=weighted_position(rows),
            )
        )
    return aggregated


def aggregate_pairs(pairs: Iterable[MetricRow], key: str) -> list[MetricRow]:
    """Collapse combined Query + Page rows into one row per query or page."""
    grouped: dict[str, list[MetricRow]] = defaultdict(list)
    for row in pairs:
        grouped[row.get(key)].append(row)
    aggregated: list[MetricRow] = []
    for label, rows in grouped.items():
        clicks = sum(row.clicks for row in rows)
        impressions = sum(row.impressions for row in rows)
        aggregated.append(
            MetricRow(
                keys={key: label},
                clicks=clicks,
                impressions=impressions,
                position=weighted_position(rows),
            )
        )
    return aggregated


def expected_ctr(position: float | None) -> float | None:
    if position is None:
        return None
    bounded = min(max(position, 1.0), 20.0)
    for max_position, ctr in CTR_CURVE:
        if bounded <= max_position:
            return ctr
    return 0.010


def confidence(impressions: float) -> str:
    if impressions >= 1000:
        return "high"
    if impressions >= 250:
        return "medium"
    if impressions >= 50:
        return "low"
    return "insufficient"


def page_label(url: str) -> str:
    parsed = urlparse(url)
    if parsed.scheme or parsed.netloc:
        return parsed.path or "/"
    return url


def is_branded(query: str, brand_terms: Iterable[str]) -> bool:
    lowered = query.lower()
    return any(term in lowered for term in brand_terms)


def classify_intent(query: str) -> str:
    lowered = query.lower().strip()
    if re.match(r"^(how|what|why|when|where|who|which|can|does|do|is|are|should|will)\b", lowered):
        return "question"
    if re.search(r"\b(vs|versus|compare|comparison|alternative|alternatives|best|top)\b", lowered):
        return "comparison"
    if re.search(r"\b(price|pricing|cost|buy|vendor|platform|software|tool|service|consultant)\b", lowered):
        return "commercial"
    if re.search(r"\b(how|guide|tutorial|what|why)\b", lowered):
        return "informational"
    return "other"


def query_brand(row: MetricRow, brand_terms: Iterable[str]) -> str:
    explicit = row.get("branded_classification").upper()
    if explicit in {"BRANDED", "BRAND"}:
        return "branded"
    if explicit in {"NON_BRANDED", "NON-BRANDED", "NONBRANDED"}:
        return "non-branded"
    return "branded" if is_branded(row.get("query"), brand_terms) else "non-branded"


# ---------------------------------------------------------------------------
# Opportunities
# ---------------------------------------------------------------------------


def opportunity_for(row: MetricRow, kind: str, min_impressions: int) -> dict[str, object] | None:
    if row.impressions < min_impressions or row.position is None:
        return None

    expected = expected_ctr(row.position)
    if expected is None:
        return None

    actual = row.ctr
    gap = max(0.0, expected - actual)
    potential = row.impressions * gap
    position = row.position
    level = confidence(row.impressions)

    target = "the queries this page ranks for" if kind == "page" else "this query"
    if position <= 3 and actual < expected * 0.6:
        bucket = "snippet"
        action = f"Check the live SERP snippet and title against {target} before rewriting."
    elif 3 < position <= 15:
        bucket = "striking_distance"
        action = f"Improve the page for {target} and add descriptive internal links."
    elif actual == 0 and row.impressions >= min_impressions * 2:
        bucket = "zero_click"
        action = f"Check intent mismatch, snippet quality, and whether a SERP feature answers {target}."
    elif position > 15:
        bucket = "low_position"
        action = "Do not optimize for CTR yet; the page is not in the click zone."
    else:
        bucket = "monitor"
        action = "Monitor; the gap is not large enough to prioritize."

    if level == "insufficient":
        action = f"{action} Sample is too small to act on alone."

    return {
        "type": kind,
        "key": page_label(row.get("page")) if kind == "page" else row.label,
        "page": page_label(row.get("page")) if kind in {"page", "pairs"} else "",
        "clicks": row.clicks,
        "impressions": row.impressions,
        "ctr": actual,
        "position": position,
        "expected_ctr": expected,
        "ctr_gap": gap,
        "potential_clicks": potential,
        "confidence": level,
        "bucket": bucket,
        "action": action,
        "query": row.get("query"),
        "intent": classify_intent(row.get("query")) if row.get("query") else "",
    }


def build_opportunities(rows: Iterable[MetricRow], kind: str, min_impressions: int) -> list[dict[str, object]]:
    opportunities = [
        opportunity
        for row in rows
        if (opportunity := opportunity_for(row, kind, min_impressions)) is not None
    ]
    opportunities.sort(key=lambda o: (float(o["potential_clicks"]), float(o["impressions"])), reverse=True)
    return opportunities


def summarize_brand(rows: Iterable[MetricRow], brand_terms: Iterable[str]) -> dict[str, dict[str, float]]:
    summary: dict[str, dict[str, float]] = {
        "branded": {"queries": 0, "clicks": 0.0, "impressions": 0.0},
        "non-branded": {"queries": 0, "clicks": 0.0, "impressions": 0.0},
    }
    for row in rows:
        label = query_brand(row, brand_terms)
        summary[label]["queries"] += 1
        summary[label]["clicks"] += row.clicks
        summary[label]["impressions"] += row.impressions
    return summary


def cannibalization(pairs: Iterable[MetricRow], min_impressions: int) -> list[dict[str, object]]:
    grouped: dict[str, list[MetricRow]] = defaultdict(list)
    for row in aggregate_pair_rows(pairs):
        grouped[row.get("query")].append(row)

    candidates = []
    for query, rows in grouped.items():
        eligible = [
            row
            for row in rows
            if row.impressions >= max(1, min_impressions // 2)
            and row.position is not None
            and row.position <= 20
        ]
        if len(eligible) >= 2:
            eligible.sort(key=lambda r: r.impressions, reverse=True)
            candidates.append(
                {
                    "query": query,
                    "pages": [
                        {
                            "page": page_label(row.get("page")),
                            "clicks": row.clicks,
                            "impressions": row.impressions,
                            "position": row.position,
                        }
                        for row in eligible
                    ],
                }
            )
    candidates.sort(key=lambda c: sum(float(p["impressions"]) for p in c["pages"]), reverse=True)
    return candidates


# ---------------------------------------------------------------------------
# Report
# ---------------------------------------------------------------------------


def number(value: float) -> str:
    return f"{int(value):,}" if float(value).is_integer() else f"{value:,.1f}"


def percent(value: float) -> str:
    return f"{value * 100:.1f}%"


def shorten(text: str, length: int = 80) -> str:
    text = text.replace("|", "\\|")
    return text if len(text) <= length else f"{text[: length - 1]}…"


def markdown_table(headers: list[str], rows: list[list[str]]) -> str:
    if not rows:
        return "_No rows._"
    lines = ["| " + " | ".join(headers) + " |", "|" + "|".join(["---"] * len(headers)) + "|"]
    for row in rows:
        lines.append("| " + " | ".join(row) + " |")
    return "\n".join(lines)


def build_report(export: Export, args: argparse.Namespace) -> tuple[str, dict[str, object], list[dict[str, object]]]:
    brand_terms = [term.strip().lower() for term in args.brand.split(",") if term.strip()]
    query_rows = export.queries or aggregate_pairs(export.pairs, "query")
    page_rows = export.pages or aggregate_pairs(export.pairs, "page")
    chart_clicks, chart_impressions = totals(export.chart)
    _, query_impressions = totals(query_rows)

    if export.chart:
        clicks, impressions = chart_clicks, chart_impressions
    elif query_rows:
        clicks, impressions = totals(query_rows)
    elif page_rows:
        clicks, impressions = totals(page_rows)
    else:
        clicks, impressions = totals(export.pairs)
    ctr = clicks / impressions if impressions else 0.0
    position = weighted_position(export.chart) or weighted_position(query_rows) or weighted_position(page_rows)

    date_rows = export.chart or export.pairs
    dates = sorted(
        {
            row.get("date")
            for row in date_rows
            if re.fullmatch(r"\d{4}-\d{2}-\d{2}", row.get("date"))
        }
    )
    active_days = len(
        {
            row.get("date")
            for row in date_rows
            if row.impressions > 0 and re.fullmatch(r"\d{4}-\d{2}-\d{2}", row.get("date"))
        }
    )
    start_date = dates[0] if dates else ""
    end_date = dates[-1] if dates else ""
    span_days = 0
    if start_date and end_date:
        try:
            span_days = (date.fromisoformat(end_date) - date.fromisoformat(start_date)).days + 1
        except ValueError:
            span_days = 0

    opportunities = build_opportunities(query_rows, "query", args.min_impressions)
    page_opportunities = build_opportunities(page_rows, "page", args.min_impressions)
    all_opportunities = opportunities + page_opportunities
    all_opportunities.sort(key=lambda o: (float(o["potential_clicks"]), float(o["impressions"])), reverse=True)
    cannibalized = cannibalization(export.pairs, args.min_impressions)

    filters_text = ", ".join(f"{name}={value}" for name, value in export.filters) or "none detected"
    filtered_dimensions = {
        name.lower()
        for name, _ in export.filters
        if name.lower() in {"query", "page", "queries", "pages"}
    }

    warnings: list[dict[str, str]] = []

    def warn(level: str, message: str) -> None:
        warnings.append({"level": level, "message": message})

    if filtered_dimensions:
        warn(
            "critical",
            "This export is filtered by "
            + ", ".join(sorted(filtered_dimensions))
            + ". It describes the filtered slice, not the site.",
        )
    if not export.chart:
        warn("high", "No Chart.csv. Totals are summed from tables and may differ from the property total.")
    if not dates:
        warn("medium", "No date rows. This report cannot show trend, decay, or seasonality.")
    if impressions < 100:
        warn("high", f"Only {number(impressions)} impressions. Treat every CTR conclusion as directional.")
    if 0 < active_days < 14:
        warn("high", f"Impressions occurred on only {active_days} day(s). Short bursts are not a trend.")
    if 0 < span_days < 28:
        warn("medium", f"The export covers {span_days} day(s); seasonality and decay need a longer window.")
    if len(query_rows) == 1:
        warn("high", "The query table contains one row. This is a page-level check, not a site audit.")
    if len(query_rows) >= 1000:
        warn("high", "Query rows reached 1,000, the UI table cap. Use BigQuery or API pagination for the long tail.")
    if len(page_rows) >= 1000:
        warn("high", "Page rows reached 1,000, the UI table cap. Use BigQuery or API pagination.")
    if not export.pairs:
        warn(
            "medium",
            "No combined Query + Page rows. Cannibalization and query-to-page mapping need the API, BigQuery, or a combined CSV.",
        )
    if export.chart and query_rows and query_impressions < chart_impressions * 0.95:
        warn(
            "medium",
            f"Query rows cover {percent(query_impressions / chart_impressions)} of chart impressions. Rare queries are anonymized or truncated.",
        )
    if end_date:
        try:
            lag = (date.today() - date.fromisoformat(end_date)).days
            if lag <= 3 and lag >= 0:
                warn("medium", f"The export ends {lag} day(s) ago. The newest 2 to 3 days can still change.")
        except ValueError:
            pass

    top_queries = sorted(query_rows, key=lambda r: (r.clicks, r.impressions), reverse=True)[: args.top]
    top_pages = sorted(page_rows, key=lambda r: (r.clicks, r.impressions), reverse=True)[: args.top]
    top_countries = sorted(export.countries, key=lambda r: r.impressions, reverse=True)[: args.top]
    top_devices = sorted(export.devices, key=lambda r: r.impressions, reverse=True)
    top_appearances = sorted(export.appearances, key=lambda r: r.impressions, reverse=True)[: args.top]
    brand_summary = summarize_brand(query_rows, brand_terms)

    lines: list[str] = []
    lines.append("# Google Search Console report")
    lines.append("")
    lines.append(f"**Source:** `{export.source}`")
    lines.append(f"**Date range:** {start_date or 'unknown'} to {end_date or 'unknown'}")
    lines.append(f"**Filters:** {filters_text}")
    lines.append("")

    lines.append("## Scope and confidence")
    lines.append("")
    lines.append(markdown_table(
        ["Metric", "Value"],
        [
            ["Clicks", number(clicks)],
            ["Impressions", number(impressions)],
            ["CTR", percent(ctr)],
            ["Average position", f"{position:.2f}" if position is not None else "n/a"],
            ["Active days with impressions", str(active_days)],
            ["Calendar days in export", str(span_days) or "n/a"],
            ["Query rows", number(len(query_rows))],
            ["Page rows", number(len(page_rows))],
            ["Query + Page rows", number(len(export.pairs))],
        ],
    ))
    lines.append("")
    if warnings:
        for item in warnings:
            lines.append(f"- **{item['level']}**: {item['message']}")
        lines.append("")
    else:
        lines.append("No structural warnings. Sample size still matters; read the confidence column.")
        lines.append("")

    lines.append("## Top queries")
    lines.append("")
    lines.append(markdown_table(
        ["Query", "Clicks", "Impressions", "CTR", "Position", "Confidence"],
        [
            [
                shorten(row.get("query")),
                number(row.clicks),
                number(row.impressions),
                percent(row.ctr),
                f"{row.position:.1f}" if row.position is not None else "n/a",
                confidence(row.impressions),
            ]
            for row in top_queries
        ],
    ))
    lines.append("")

    lines.append("## Opportunities")
    lines.append("")
    lines.append(
        "Potential clicks are `impressions × (benchmark CTR at the current position − actual CTR)`. "
        "The benchmark is directional and the confidence column decides whether to act."
    )
    lines.append("")
    lines.append(markdown_table(
        ["Type", "Query / page", "Impr.", "Clicks", "CTR", "Pos.", "Potential", "Confidence", "Action"],
        [
            [
                str(item["type"]),
                shorten(str(item["query"] or item["page"] or item["key"])),
                number(float(item["impressions"])),
                number(float(item["clicks"])),
                percent(float(item["ctr"])),
                f"{float(item['position']):.1f}",
                f"{float(item['potential_clicks']):.1f}",
                str(item["confidence"]),
                shorten(str(item["action"]), 95),
            ]
            for item in all_opportunities[: args.top]
        ],
    ))
    lines.append("")

    lines.append("## Top pages")
    lines.append("")
    lines.append(markdown_table(
        ["Page", "Clicks", "Impressions", "CTR", "Position", "Confidence"],
        [
            [
                shorten(page_label(row.get("page"))),
                number(row.clicks),
                number(row.impressions),
                percent(row.ctr),
                f"{row.position:.1f}" if row.position is not None else "n/a",
                confidence(row.impressions),
            ]
            for row in top_pages
        ],
    ))
    lines.append("")

    lines.append("## Brand vs non-brand")
    lines.append("")
    brand_rows = []
    for label in ("branded", "non-branded"):
        data = brand_summary[label]
        brand_rows.append(
            [
                label,
                number(data["queries"]),
                number(data["clicks"]),
                number(data["impressions"]),
                percent(data["clicks"] / data["impressions"]) if data["impressions"] else "0.0%",
            ]
        )
    lines.append(markdown_table(["Segment", "Queries", "Clicks", "Impressions", "CTR"], brand_rows))
    lines.append("")
    lines.append(
        "Brand is a heuristic from `--brand` unless the export has a `brandedClassification` column. "
        "Google's own brand filter is not available for every property."
    )
    lines.append("")

    lines.append("## Devices and countries")
    lines.append("")
    device_rows = [
        [
            row.get("device") or row.label,
            number(row.clicks),
            number(row.impressions),
            percent(row.ctr),
            f"{row.position:.1f}" if row.position is not None else "n/a",
        ]
        for row in top_devices
    ]
    lines.append(markdown_table(["Device", "Clicks", "Impressions", "CTR", "Position"], device_rows))
    lines.append("")
    country_rows = [
        [
            row.get("country") or row.label,
            number(row.clicks),
            number(row.impressions),
            percent(row.ctr),
            f"{row.position:.1f}" if row.position is not None else "n/a",
        ]
        for row in top_countries
    ]
    lines.append(markdown_table(["Country", "Clicks", "Impressions", "CTR", "Position"], country_rows))
    lines.append("")

    if top_appearances:
        lines.append("## Search appearance")
        lines.append("")
        lines.append(markdown_table(
            ["Appearance", "Clicks", "Impressions", "CTR", "Position"],
            [
                [
                    row.get("search_appearance") or row.label,
                    number(row.clicks),
                    number(row.impressions),
                    percent(row.ctr),
                    f"{row.position:.1f}" if row.position is not None else "n/a",
                ]
                for row in top_appearances
            ],
        ))
        lines.append("")

    lines.append("## Cannibalization")
    lines.append("")
    if cannibalized:
        for candidate in cannibalized[: args.top]:
            lines.append(f"**{shorten(str(candidate['query']), 100)}**")
            lines.append("")
            lines.append(markdown_table(
                ["Page", "Clicks", "Impressions", "Position"],
                [
                    [
                        shorten(str(page["page"])),
                        number(float(page["clicks"])),
                        number(float(page["impressions"])),
                        f"{float(page['position']):.1f}",
                    ]
                    for page in candidate["pages"]
                ],
            ))
            lines.append("")
    else:
        lines.append(
            "_Not computed: this export has no combined Query + Page rows._"
            if not export.pairs
            else "_No query has two eligible pages at this threshold._"
        )
        lines.append("")

    lines.append("## What this cannot tell you")
    lines.append("")
    lines.append("- Search volume, competitor rankings, or whether a SERP feature answered the query.")
    lines.append("- Why a user did not click. GSC's standard export does not label AI Overviews or AI Mode separately, so a low CTR can have a SERP cause the data does not show.")
    lines.append("- Whether a click became a lead. Join this with Vercel Analytics or GA4 for conversion data.")
    lines.append("- The full query universe. Rare queries are anonymized and the UI table is capped at 1,000 rows.")
    if not export.pairs:
        lines.append("- Query-to-page ownership. The UI export separates Queries and Pages; use the API or BigQuery for pairs.")
    lines.append("")

    lines.append("## Recommended next moves")
    lines.append("")
    step = 1
    if filtered_dimensions or len(query_rows) == 1:
        lines.append(f"{step}. Re-export without the Query or Page filter before drawing a site-level conclusion.")
        step += 1
    if impressions < 100 or 0 < active_days < 14:
        lines.append(f"{step}. Let the data accumulate to at least 100 impressions across 14 or more active days.")
        step += 1
    if all_opportunities:
        seen_targets: set[str] = set()
        for item in all_opportunities:
            target = str(item["query"] or item["page"] or item["key"])
            if target in seen_targets:
                continue
            seen_targets.add(target)
            lines.append(f"- {item['action']} Target: `{shorten(target, 100)}`.")
            if len(seen_targets) == 3:
                break
    else:
        lines.append(f"{step}. No action passes the current threshold. Lower `--min-impressions` only to inspect the sample, not to set strategy.")
    lines.append("")

    summary = {
        "source": export.source,
        "filters": export.filters,
        "date_range": {"start": start_date, "end": end_date, "span_days": span_days, "active_days": active_days},
        "totals": {"clicks": clicks, "impressions": impressions, "ctr": ctr, "position": position},
        "warnings": warnings,
        "opportunities": all_opportunities[: args.top],
        "brand": brand_summary,
        "cannibalization": cannibalized[: args.top],
    }
    return "\n".join(lines), summary, all_opportunities


def write_outputs(report: str, opportunities: list[dict[str, object]], out_dir: Path) -> tuple[Path, Path]:
    out_dir.mkdir(parents=True, exist_ok=True)
    report_path = out_dir / "report.md"
    csv_path = out_dir / "opportunities.csv"
    report_path.write_text(report, encoding="utf-8")

    columns = [
        "type",
        "key",
        "query",
        "page",
        "clicks",
        "impressions",
        "ctr",
        "position",
        "expected_ctr",
        "ctr_gap",
        "potential_clicks",
        "confidence",
        "bucket",
        "intent",
        "action",
    ]
    with csv_path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=columns, extrasaction="ignore")
        writer.writeheader()
        for item in opportunities:
            row = dict(item)
            for key in ("ctr", "position", "expected_ctr", "ctr_gap", "potential_clicks"):
                if isinstance(row.get(key), float):
                    row[key] = round(row[key], 4)
            writer.writerow(row)
    return report_path, csv_path


def main() -> int:
    parser = argparse.ArgumentParser(description="Analyze a Google Search Console performance export.")
    parser.add_argument("export", type=Path, help="GSC export ZIP, directory of CSVs, or one CSV.")
    parser.add_argument("--out", type=Path, default=Path(".tmp/gsc-report"), help="Output directory.")
    parser.add_argument("--min-impressions", type=int, default=20, help="Minimum impressions to rank an opportunity.")
    parser.add_argument("--top", type=int, default=10, help="Rows per report table.")
    parser.add_argument("--brand", default=",".join(DEFAULT_BRAND_TERMS), help="Comma-separated brand terms.")
    parser.add_argument("--json", action="store_true", help="Print JSON summary instead of writing files.")
    args = parser.parse_args()

    if not args.export.exists():
        parser.error(f"No such file or directory: {args.export}")
    if args.min_impressions < 1:
        parser.error("--min-impressions must be at least 1")
    if args.top < 1:
        parser.error("--top must be at least 1")

    try:
        export = parse_export(args.export)
    except (ValueError, zipfile.BadZipFile) as error:
        print(f"gsc-report: {error}", file=sys.stderr)
        return 2

    if not any([export.chart, export.queries, export.pages, export.pairs, export.countries, export.devices]):
        print("gsc-report: no recognized GSC tables found.", file=sys.stderr)
        return 2

    report, summary, opportunities = build_report(export, args)

    if args.json:
        print(json.dumps(summary, indent=2, ensure_ascii=False, default=str))
        return 0

    report_path, csv_path = write_outputs(report, opportunities, args.out)
    print(f"Wrote {report_path}")
    print(f"Wrote {csv_path}")
    print(
        f"{len(summary['warnings'])} warning(s); "
        f"{len(opportunities)} opportunity row(s); "
        f"clicks={summary['totals']['clicks']}, impressions={summary['totals']['impressions']}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
