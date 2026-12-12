---
title: "Build vs Buy Enterprise RAG in 2026"
summary: "A plain decision guide for enterprise RAG: what you own in each option, the five variables that decide it, and the three-year cost of getting it wrong."
author: "Owadokun Tosin Tobi"
publishedAt: "2026-12-12"
category: "Strategy"
coverImage: "/insights/build-vs-buy-rag.png"
tags: ["rag", "build-vs-buy", "procurement", "enterprise-search", "architecture"]
---

The build-versus-buy question usually arrives after the demo. The vendor has a
working assistant, your engineers say they can build it, and both sides are
describing a different part of the system.

The vendor is selling the visible layer: search, chat, connectors, a polished
interface. Your engineers are estimating the invisible layer: identity, ACLs,
evaluation, deletion, on-call, and the connector that breaks when the source API
changes. Neither estimate is wrong. They are pricing different jobs.

Separate the jobs before you compare prices. What each option makes you own matters
more than the licence, and the decision has to survive a CFO and a security reviewer.

## The short answer

Buy the commodity layer. Build the proof layer.

If your sources are standard, your identity model is ordinary, and you need
value inside 90 days, buy an assistant or a managed retrieval platform. If
retrieval, workflow, or domain reasoning is the product, build on a platform
instead of from scratch. In both cases, keep the evaluation harness, permission
tests, deletion receipts, and cost model in-house.

The proof layer is yours either way. A vendor can host the index; it cannot
carry your audit finding.

## What you are actually deciding

The licence is the smallest part of the decision. The question is who owns
the work after go-live.

| Layer | If you buy | If you build |
|---|---|---|
| Connectors | Vendor maintains the supported list | You own every API, rate limit, and schema change |
| Identity and ACLs | Vendor syncs and filters | You write the query-time filter and group resolution |
| Retrieval | Managed index and ranking | You tune chunking, hybrid search, and reranking |
| Generation | Vendor routes models | You choose models, prompts, and fallbacks |
| Evaluation | Vendor dashboard | You build the harness |
| Deletion | Vendor policy and tooling | You own the pipeline and the receipt |
| On-call | Vendor SLA for the platform | You carry the pager |
| Roadmap | Vendor priority | Your team priority |

These stay in-house either way: source scope, the four-persona test, the golden
question set, the faithfulness and abstention rubric, the deletion policy, the
escalation path, and the business outcome.

A buy decision that ignores the right column is a licence with an operations
plan missing. A build decision that ignores the left column is a six-month
connector project with a demo at the end.

## The five variables

Five variables decide most cases. Score them before you compare prices.

### 1. Source estate

Standard sources with supported connectors push toward buy. A Microsoft-heavy
estate with SharePoint and OneDrive is the easiest case for Microsoft Copilot.
A Google Workspace estate is the easiest case for Gemini Enterprise. Fragmented SaaS estates with Confluence, Slack, Notion, and a dozen niche tools
pushes toward a connector-heavy platform such as Glean or Onyx, or toward a
retrieval platform where you own the ingestion.

Unusual sources push toward build. If the answer lives in scanned claims, CAD
files, lab notebooks, or a homegrown system with no API, the connector is the
project. A vendor's supported-connector list will not save you.

### 2. Identity model

Simple Active Directory or Google Workspace groups with clean ownership push
toward buy. Nested groups, external contractors, shared service accounts, and a
history of oversharing push toward a platform with explicit ACL testing.

Every option still needs the [four-persona permission
test](/insights/rag-permission-test). Buyers should ask whether the vendor's
connector syncs document-level ACLs and how quickly a revocation reaches
retrieval. A vendor that cannot answer both questions has not earned the pilot.

### 3. Differentiation

If the assistant is a utility, buy it. If the retrieval or the workflow is the
product, build it.

A law firm that competes on contract review may need its own clause taxonomy,
citation rules, and reviewer workflow. A manufacturer that competes on service
may need a retrieval layer wired into a technician app. Those are build
decisions, even when the underlying index is bought.

The test is simple: would a competitor gain an advantage if they had your
retrieval layer? If yes, build. If the retrieval layer is infrastructure, buy.

### 4. Team and appetite

A buy decision needs an owner for configuration, content, evaluation, and
vendor management. A build decision needs a platform team with search, identity,
and on-call experience, plus a security reviewer who can look at retrieval and
prompt injection.

If the team has never run a search service, a build estimate that assumes one
engineer will "just wire it up" is not an estimate. It is a wish.

### 5. Time and regulatory pressure

A 90-day deadline with a standard corpus pushes toward buy. A 12-month horizon
with an unusual corpus or air-gap requirement pushes toward build or a private
deployment.

Regulation changes the calculus. Data residency, right to erasure, and audit
evidence do not disappear because the vendor hosts the index. The [freshness and
deletion guide](/insights/rag-freshness-deletion) covers the copies you still
have to control.

## When buying wins

Buy when the system is a utility and the vendor's connectors cover your estate.
The case is strongest when:

- the sources are standard and the connector list matches them;
- the identity model is clean and document-level ACLs are supported;
- the team is small and the deadline is short;
- the workflow is generic knowledge lookup, not a differentiated process;
- the vendor can show a deletion receipt and a permission test;
- the three-year cost is lower than the build and operate estimate.

The risks are real. Seat pricing can make broad deployment expensive. Custom
connectors can become a professional-services project. The vendor's roadmap may
not include your source system. A platform that is cheap at 100 seats can be
expensive at 1,000. The [pricing guide](/insights/enterprise-rag-pricing) covers
the meters to compare.

Buying also does not remove the content problem. A vendor can index a
contradictory policy faster than your team can reconcile it. The corpus owner
stays in-house.

## When building wins

Build when retrieval or workflow is the product, or when the source estate is
unusual enough that connectors become the project. The case is strongest when:

- the corpus, taxonomy, or citation rules are specific to your business;
- data residency or air-gap rules rule out the managed options;
- query volume is high enough that per-seat or per-query pricing dominates;
- the team already runs search, identity, and on-call;
- the workflow needs custom agents, tools, or review paths;
- the vendor's roadmap cannot reach the required behavior.

The build estimate has to include the boring parts: connector maintenance,
permission sync, deletion, evaluation, observability, security review, and a
named on-call owner. A build that budgets for the index and the model but not the
connectors is underfunded before the first sprint.

The [60-question pilot scorecard](/insights/rag-pilot-scorecard) is a useful
build gate. If the team cannot pass the permission, deletion, and abstention
sections, the build is not ready for production, regardless of answer quality.

## Hybrid is the normal answer

Most enterprises end up with a hybrid, even when the contract says buy or build.

| Hybrid pattern | What you buy | What you build |
|---|---|---|
| Managed retrieval, own application | Index, ranking, parsing, model APIs | UX, workflow, evaluation, agents |
| Packaged assistant, own proof | Seats, connectors, UI | Permission tests, deletion checks, eval harness |
| Self-hosted framework, managed models | Model APIs, object storage, monitoring | Connectors, index operations, security |
| Buy parsing, build retrieval | OCR and document extraction | Chunking, ranking, citations, evaluation |

Each pattern buys the part that is the same for every company and builds the
part that carries the workflow or the risk.

The hybrid puts each cost where it belongs. Buy the parts that are the same for
every company. Build the parts that carry your advantage or your risk.

## A three-year cost comparison

The numbers below are illustrative, not a quote. They use a 1,000-person company
with 250 knowledge workers, 2 million documents, and 300,000 queries a month.
They exclude the business outcome, which is the only number that matters in the
end.

| Cost line | Buy | Build |
|---|---:|---:|
| Platform or infrastructure, year one | $63K to $90K seats plus usage | $40K to $80K infrastructure |
| Implementation and integration | $50K to $150K | $250K to $400K engineering |
| Identity, permissions, and security | $20K to $50K | $80K to $150K |
| Evaluation and observability | $20K to $50K | $60K to $120K |
| Content cleanup | $50K to $100K | $50K to $100K |
| Ongoing operations, per year | $80K to $200K | $180K to $300K |
| Three-year total, rough | $400K to $800K | $900K to $1.5M |

The buy range is wider because seat and usage pricing vary. The build range is
wider because team cost and scope vary. One column is not always cheaper. The build column includes work the buy column
hides in a vendor contract, and the buy column includes a margin the build column
hides in salaries.

Run the model with your own seat count, query volume, and loaded engineering
cost. If the totals are close, the decision moves to control, risk, and time to
value, not price.

## The decision matrix

Score each criterion from 1 to 5 for buy, hybrid, and build. Weight the criteria
before you score; changing weights after the totals is how a decision becomes a
presentation.

| Criterion (weight) | Buy | Hybrid | Build |
|---|---|---|---|
| Time to first useful answer (20%) | 5 | 3 | 1 |
| Fit to source estate (20%) | 4 | 4 | 5 |
| Control over retrieval and workflow (15%) | 2 | 4 | 5 |
| Permission and deletion evidence (20%) | 3 | 4 | 4 |
| Three-year cost at your volume (15%) | 4 | 3 | 2 |
| Team and on-call burden (10%) | 5 | 3 | 1 |

The weights are a starting point. A regulated insurer may put more weight on
permission and deletion. A product company may put more weight on control. The
matrix is useful because it forces the trade to be explicit.

## Three scenarios

### Microsoft-heavy insurer, 90-day deadline

Buy Microsoft Copilot or a comparable assistant, keep the evaluation harness
in-house, and run the four-persona test before broad rollout. Build the
connectors for the claims system only if the supported list cannot reach it.
The differentiated work is the claims workflow and the audit evidence, not the
index.

### SaaS company with fragmented sources

Buy a connector-heavy assistant such as Glean or Onyx, or buy a retrieval
platform and build the application. The deciding question is whether the
employee experience or the retrieval layer is the product. If the product is
the workflow, build the workflow and buy the index.

### Air-gapped defense contractor

Build or self-host, and buy the model and parsing components that can run inside
the boundary. The constraint is deployment, not features. Budget for identity,
connector maintenance, and on-call from the first month; the air gap does not
remove the operational work.

## What to put in the contract

A buy decision either keeps the proof layer or loses it in the terms. Put these
clauses in writing, even when the vendor calls them standard.

| Clause | Ask for | Why it matters |
|---|---|---|
| Pilot conversion | The production price, not the pilot price | A pilot discount can hide a production overage |
| Connector scope | Named sources, custom connector price, and who maintains them | "Supported" does not mean your source |
| Permission test | The four-persona test in the acceptance criteria | A feature demo is not a control |
| Deletion test | A per-document receipt and a tested restore | Deletion is a pipeline, not a setting |
| Usage and overage | Rate card, cap, alert threshold, and a true-up example | Seats plus usage can double-bill |
| Price protection | Renewal cap and notice window | A discount can be lost at renewal |
| Roadmap | A dated commitment with a remedy, or a workaround | A roadmap slide is not a delivery date |
| Exit | Export format, index rebuild, deletion certificate, termination help | A system you cannot leave is a system you do not control |

## Ten questions, plain answers

| Question | Plain answer |
|---|---|
| Can we buy the outcome? | Yes, if the workflow is generic and the connectors cover your sources. |
| What will we own after go-live? | The corpus, the evaluation, the permission test, the deletion policy, and the vendor relationship. |
| Who owns connectors? | The vendor only for supported sources. Everything else is yours, even when the contract says buy. |
| Who owns evaluation? | You do. A vendor dashboard is not your pass/fail rubric. |
| What breaks at 10x volume? | Usually the connector queue, the permission sync, or the cost model, not the model. |
| What does exit cost? | Export format, index rebuild, deletion certificate, and the staff time to migrate. Ask before you sign. |
| What is the three-year total? | Seats, usage, implementation, operations, and exit. The licence is one line. |
| Can we staff on-call? | If not, buy the platform and keep the evaluation. A build without an owner becomes an orphan. |
| Is our identity model standard? | If not, budget for query-time ACL work in either option. |
| What is the cost of waiting? | A quarter of manual work, shadow AI, and a corpus that gets messier. Put a number on it. |

## What to do in the next 30 days

1. Inventory the sources, owners, and identity model for the first use case.
2. Write 20 real questions, including five with no answer in the corpus.
3. Run the [60-question scorecard](/insights/rag-pilot-scorecard) against one
   buy candidate and one build spike.
4. Get three-year quotes at two seat counts and two query volumes.
5. Decide with the matrix, not the demo. Name the risk owner and the review
   date.

## Questions buyers ask

### Is building always cheaper at scale?

No. Engineering salaries, connector maintenance, and on-call can exceed a
vendor contract. Build becomes cheaper when the workload is large, the source
estate is stable, and the team already has the platform skills.

### Does buying lock us in?

It can. Ask for export formats, index rebuild support, deletion certificates,
and a termination plan. A vendor that cannot explain the exit has not earned the
entry.

### Can we start with buy and build later?

Yes, if the retrieval layer is separable from the application. That is why the
hybrid pattern matters. Keep the evaluation and content ownership in-house so a
later migration is a project, not a restart.

### Do we need a platform team to buy?

You need an owner for configuration, content, evaluation, and vendor
management. That can be one experienced person, not a platform team. You do need
more than a procurement contact.

### What if the vendor's roadmap is slow?

Put the required behavior in the contract as a test, not a promise. If the
roadmap item is essential, assume it will arrive late and plan the workaround.

### How do we compare a buy quote with a build estimate?

Use the same three-year window, the same volume, and the same scope. Include
connectors, identity, evaluation, deletion, security, and on-call in both. The
[pricing guide](/insights/enterprise-rag-pricing) has the line items.

## Where to go next

- [Enterprise RAG solutions](/insights/enterprise-rag-solutions) covers the
  platform layers and the 2026 shortlist.
- [Enterprise RAG pricing](/insights/enterprise-rag-pricing) covers seats,
  usage, hidden costs, and the three quotes to request.
- [The RAG Permission Test](/insights/rag-permission-test) covers the gate that
  decides most pilots.
- [RAG freshness and deletion](/insights/rag-freshness-deletion) covers the
  lifecycle work that remains after go-live.
- [The 60-Question RAG Pilot Scorecard](/insights/rag-pilot-scorecard) gives you
  the evaluation gate.
- [The RAG Permission Test Kit](/resources/rag-permission-test-kit) gives you
  the runnable permission test.

## The decision

Buy the layer that is the same for every company. Build the layer that carries
your advantage, your data, or your risk. Keep the proof in-house either way.

If you want the decision tested against your own sources and identity model, the
[AI Proof Audit](/services/ai-proof-audit) is the two-week version. If you
already know the gap and want the build, [Evidence-Gated
RAG](/services/evidence-gated-rag) ships the harness and the tests together.
