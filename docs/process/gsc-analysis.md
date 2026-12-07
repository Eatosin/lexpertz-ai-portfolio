# Google Search Console analysis

How to turn a GSC export into a decision, and what the export cannot support.
The tool lives at `.dsh/bin/gsc-report.py`; the output is a Markdown report and
an opportunities CSV.

```bash
npm run gsc:report -- path/to/export.zip
npm run gsc:report -- path/to/export.zip --out .tmp/gsc-report
npm run gsc:report -- path/to/combined.csv --min-impressions 50
npm run gsc:report -- path/to/export.zip --json
```

The default threshold is 20 impressions. The default output directory is
`.tmp/gsc-report/`, which is gitignored.

## What GSC actually measures

| Metric | Definition | What it does not mean |
|---|---|---|
| Clicks | A click from a Google search result to the property | A visit that converted, or a human rather than a bot |
| Impressions | The property appeared in results | That the result was seen, or that the query had demand |
| CTR | Clicks divided by impressions | A quality score; SERP features and intent change it |
| Average position | Average of the topmost position for the property or page | A stable rank; it is an average over the period |

Two aggregation modes matter. By property, multiple pages from the site for one
query count as one impression and the topmost position is reported. By page,
each URL is counted separately. CTR and position are generally higher in the
property view when several pages rank together, so do not compare a property
total with a page total as if they were the same measurement.

Sources: [Performance report overview](https://support.google.com/webmasters/answer/7576553?hl=en),
[About the data](https://support.google.com/webmasters/answer/17011364?hl=en),
[Dimensions and data groupings](https://support.google.com/webmasters/answer/17011259?hl=en).

## The five limits that change conclusions

1. **Rare queries are anonymized.** Query rows omit queries searched very few
   times, but the chart totals can still include them. A query table will not
   add up to the chart, and a "missing" query is not necessarily a missing
   ranking.
2. **The table is truncated.** The UI shows at most 1,000 rows. The API allows
   25,000 rows per request with `startRow` pagination, but still returns the
   most important rows rather than a guaranteed complete set. BigQuery bulk
   export is the complete path.
3. **The UI separates Queries and Pages.** To see pages for one query, filter
   the query and open the Pages tab, but the export is still one dimension at a
   time. Combined Query + Page rows need the API or BigQuery, and that grouping
   is one of the most expensive API queries.
4. **Data is not final immediately.** Most data appears in 2 to 3 days, the
   newest days can be preliminary, and dates are Pacific Time. A weekly report
   that includes today is a report with holes.
5. **Position is not rank, and AI results are not separated.** Average position
   is the topmost position over the period. The official Search appearance list
   (checked December 2026) does not include AI Overviews or AI Mode as a
   distinct type, so the standard export cannot tell you directly whether an AI
   answer absorbed the click. Check the live
   SERP for the query before rewriting a title because the CTR looks low.

Sources: [Troubleshooting discrepancies](https://support.google.com/webmasters/answer/17010575?hl=en),
[Search Analytics API](https://developers.google.com/webmaster-tools/v1/searchanalytics/query),
[API limits](https://developers.google.com/webmaster-tools/limits),
[Bulk export](https://support.google.com/webmasters/answer/12917675?hl=en).

## What the most valuable analysis looks like

Most GSC reporting stops at "clicks are up." The useful layers are:

1. **Scope.** Is the export filtered? How many active days? How many
   impressions? What share of chart impressions does the query table cover?
2. **Demand split.** Branded vs non-branded. Brand traffic measures recognition;
   non-branded traffic measures acquisition. A rise in brand queries with flat
   non-branded is not organic growth.
3. **Query-page ownership.** For each query, which page ranks? Two pages for one
   query is a cannibalization review, not automatically a redirect. One page
   ranking for many unrelated queries is an intent review.
4. **Opportunity scoring.** Striking distance (positions 4 to 15), high
   impressions with low CTR, and zero-click queries. Score by expected clicks
   left on the table, then discount by sample size.
5. **Decay and seasonality.** Compare equal windows, not a partial month. A
   page that lost 40% year over year is a refresh candidate; a page that lost
   40% from December to January may be seasonal.
6. **Conversion.** Join the query or landing page to kit requests, contact
   submissions, and booked calls. A high-traffic page with no conversions is a
   different problem from a low-traffic page with intent.
7. **SERP context.** A position-2 result with a 1% CTR can be a title problem,
   an AI Overview, a shopping carousel, or a query with no click demand. Look at
   the SERP before changing the page.

Ahrefs' GSC guide is a useful practical reference for the striking-distance and
low-CTR workflows, with the caveat that its CTR figures are directional:
[How to Use Google Search Console](https://ahrefs.com/blog/google-search-console/).

## Reading the report

The tool emits:

| File | Contains |
|---|---|
| `report.md` | Scope, warnings, totals, top queries/pages, opportunities, brand split, devices/countries, cannibalization, limits, next moves |
| `opportunities.csv` | One row per opportunity with metrics, expected CTR, gap, potential clicks, confidence, bucket, intent, and action |

Potential clicks are:

```
impressions × max(0, benchmark CTR at the current position − actual CTR)
```

The benchmark curve is directional, not Google data, and not a promise. The
confidence column is the guard:

| Impressions | Confidence | Use |
|---|---|---|
| under 50 | insufficient | Inspect only; do not set strategy |
| 50 to 249 | low | Pair with a second data source |
| 250 to 999 | medium | Reasonable for a page-level action |
| 1,000+ | high | Strong enough for prioritization, still not causality |

The tool prefers the chart for totals, the query table for query analysis, and
combined Query + Page rows for cannibalization. It does not invent search
volume, competitor data, or conversion data.

## Export recipes

### UI export

Performance → Search results → date range (use the longest window available) →
no Query/Page filter → export each tab: Queries, Pages, Countries, Devices,
Search appearance, Dates. The export includes a `Filters.csv`; the tool reads
it and warns when the slice is filtered.

### API

Use `searchAnalytics.query` with `dimensions: ["query","page"]` for pairs,
`rowLimit` up to 25,000, and `startRow` pagination. Use `dataState: "all"` only
when you need fresh data; the default final data is more stable. Read
`metadata.first_incomplete_date` when grouping by date. Combined query + page
requests are expensive; cache the response rather than re-querying.

### BigQuery bulk export

The bulk export is the complete daily dataset and avoids the UI row cap. Setup
happens in Search Console → Settings → Bulk data export; the first export can
take up to 48 hours. Historical data before setup comes from the API or the
UI reports.

## Monthly loop

1. Export the longest clean window with no query or page filter.
2. Run `npm run gsc:report -- path/to/export.zip`.
3. Read the warnings first. A filtered export or a 3-day burst is not a trend.
4. Pick at most three opportunities with medium/high confidence.
5. Make one change per page, annotate the date, and compare equal windows.
6. Join the results to Vercel Analytics or GA4 for kit requests and contact
   submissions. GSC stops at the click.

## What this cannot tell you

- Search volume, keyword difficulty, or who outranks you.
- Whether an AI Overview or AI Mode answered the query before the click.
- Why a user did not click.
- Which query produced a lead, unless you join it to analytics.
- The complete query universe when the export is a UI download.

Treat a GSC export as evidence about the slice it covers, not as a site-wide
verdict.
