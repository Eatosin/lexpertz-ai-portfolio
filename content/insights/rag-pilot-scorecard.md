---
title: "The 60-Question RAG Pilot Scorecard, Answered Plainly"
summary: "Sixty questions that decide whether a RAG pilot is ready for production, each with a plain answer and a 0-2 score. Run it before the vendor demo."
author: "Owadokun Tosin Tobi"
publishedAt: "2026-12-11"
category: "Architecture"
coverImage: "/insights/rag-pilot-scorecard.png"
tags: ["rag", "evaluation", "procurement", "enterprise-search", "pilot"]
---

Most RAG pilots fail after the demo. The demo answers questions the vendor
chose. Production asks the ones the pilot skipped: who is asking, what changed,
what was deleted, and what happens when the evidence is missing.

This scorecard has 60 questions across six areas. Each question has a plain
answer and a 0, 1, or 2 scoring rule. Print it, score the pilot with evidence,
and use the total to decide whether to sign, fix, or stop.

## The short answer

Run all 60 questions before you sign. Score each 0, 1, or 2. A total of 90 or
more is production-ready, 70 to 89 is conditional, and below 70 is a stop. Five
answers fail the pilot regardless of the total: no user identity at retrieval,
no document-level ACLs, no deletion signal, no citation support, and no
abstention.

## How the scoring works

| Score | Meaning | What counts as evidence |
|---:|---|---|
| 0 | Fail | The capability is absent, or the team cannot show it |
| 1 | Partial | It works in a demo or one source, but not consistently |
| 2 | Pass | It works in production conditions, with a test result or trace |

The maximum is 120. A pilot with a high total and one failed section is still a
pilot with a failed section. Use the section scores to find the weak area before
you negotiate the total.

Two rules keep the score honest:

1. No section below 12 out of 20. A strong answer-quality score does not cancel
   a permission failure.
2. Any stop-the-pilot question at 0 fails the pilot. The five questions are
   listed after the tables.

Have two people score independently, then compare. A gap of more than 10 points
usually means the evidence is thin, not that one scorer is wrong.

## The 60 questions

### 1. Permission and identity

| # | Question and plain answer | Score |
|---:|---|---|
| 1 | Does the query path resolve the end user's identity before retrieval? It must. Search should run as the asking user, not as the crawler's service account. | 2 = query-time identity; 1 = mirrored ACLs with a stated refresh; 0 = service account. |
| 2 | Are document-level ACLs enforced? Folder and connector permissions are too coarse; per-document ACLs and group membership need to reach the query filter. | 2 = per-document ACLs tested; 1 = folder-level only; 0 = connector-level only. |
| 3 | Does the system handle nested groups? A user can inherit access through a group inside a group. The connector has to preserve the chain or resolve it at query time. | 2 = nested groups tested; 1 = one level only; 0 = unknown. |
| 4 | Are contractors and guests treated as first-class identities? They need their own principal, not a shared service account or a generic external user. | 2 = distinct guest identity; 1 = shared external account; 0 = no external test. |
| 5 | Does revocation reach retrieval and cache? Removing access at the source has to remove the answer, including a cached answer keyed to the old identity. | 2 = revocation tested to p95; 1 = index only, cache unclear; 0 = no test. |
| 6 | Does a departed employee lose access? The identity provider removal must invalidate sessions, group mappings, and any cached retrieval. | 2 = departed-user test passed; 1 = login blocked, retrieval unclear; 0 = not tested. |
| 7 | Can the team explain the permission model in one diagram? The diagram should show source ACL, sync, query-time filter, and cache. | 2 = diagram and owner exist; 1 = verbal explanation; 0 = no model. |
| 8 | Is access tested with four personas? Use an executive, an engineer, a contractor, and a departed employee. | 2 = all four tested; 1 = two or three; 0 = admin only. |
| 9 | Does every retrieval surface apply the same filter? Chat, search, agents, summaries, and API routes all need the same rule. | 2 = all surfaces tested; 1 = chat only; 0 = one endpoint. |
| 10 | Is there an access-decision log? Each request should record user, document, allow or deny, and the policy version. | 2 = per-request log; 1 = aggregate logs; 0 = none. |

### 2. Freshness and deletion

| # | Question and plain answer | Score |
|---:|---|---|
| 11 | Is there a freshness target per source? Define p95 time from a source change to a queryable, correct answer. | 2 = p95 target and measurement; 1 = informal target; 0 = cron interval only. |
| 12 | Does the connector request deletions explicitly? Microsoft Graph uses the `deleted` facet or `@removed`; Google Drive needs `includeRemoved=true`. | 2 = deletion signals handled; 1 = some sources; 0 = additions only. |
| 13 | Are deleted documents removed from every query path? A tombstone only works if chat, search, agents, and summaries filter it. | 2 = all paths tested; 1 = main search only; 0 = no tombstone. |
| 14 | Is there a full reconciliation job for orphan documents? Incremental sync can miss changes when a token expires or a connector is down. | 2 = scheduled manifest compare; 1 = manual check; 0 = none. |
| 15 | Does deletion reach caches and derived summaries? Invalidate by document ID and version. A TTL by itself leaves the old answer available. | 2 = cache and summaries purged; 1 = index only; 0 = no invalidation. |
| 16 | Are backups, logs, and evaluation sets covered by retention policy? State where copies live and when they expire. | 2 = documented disposition; 1 = partial; 0 = out of scope. |
| 17 | Is restore tested? A restored document should return once, with current permissions, without a duplicate. | 2 = restore test passed; 1 = restore works, duplicate unclear; 0 = not tested. |
| 18 | Is there a deletion receipt per document? Record source event, connector acknowledgement, index tombstone, replica confirmation, cache purge, and backup disposition. | 2 = per-document receipt; 1 = aggregate report; 0 = none. |
| 19 | Are moves and permission changes treated as freshness events? Moving a document can change its ACL even when the text is unchanged. | 2 = move and ACL tests passed; 1 = one of them; 0 = content edits only. |
| 20 | Are deletion and revocation lags measured with canary documents? Use documents you control, with known answers and ACLs. | 2 = p95 canary measurement; 1 = occasional manual test; 0 = vendor claim only. |

### 3. Retrieval quality

| # | Question and plain answer | Score |
|---:|---|---|
| 21 | Is there a golden set of real questions with known answers? Use 50 to 100 questions from users, including questions with no answer in the corpus. | 2 = 50+ labeled questions; 1 = fewer than 50; 0 = none. |
| 22 | Does retrieval combine lexical and vector search? Hybrid search usually handles names, IDs, and exact phrases better than vectors alone. | 2 = hybrid evaluated; 1 = vector only with a reason; 0 = no evaluation. |
| 23 | Is chunking aligned to document structure? Headings, sections, and tables should guide the split. Fixed token windows cut answers in half. | 2 = structure-aware and tested; 1 = fixed size; 0 = unknown. |
| 24 | Are tables and figures handled? Tables need header-aware extraction; figures need captions or OCR when the answer lives there. | 2 = tables and figures tested; 1 = tables only; 0 = text only. |
| 25 | Is metadata used for filtering? Source, date, document type, owner, and ACL should narrow the candidate set before ranking. | 2 = filters tested; 1 = some metadata; 0 = semantic similarity only. |
| 26 | Are duplicate and near-duplicate documents handled? Two versions of a policy can produce two different answers. | 2 = canonical source and versioning; 1 = partial dedupe; 0 = no handling. |
| 27 | Is a reranker used and measured? A reranker can help, but it adds latency and cost. Measure recall and the final answer. | 2 = measured with and without; 1 = enabled, not measured; 0 = no reranker. |
| 28 | Are unanswerable questions tested? The system should abstain when the corpus does not contain the answer. | 2 = unanswerable set passed; 1 = some cases; 0 = answer-everything behavior. |
| 29 | Is retrieval latency measured at p95? Measure the full path: query rewrite, retrieval, rerank, and generation. | 2 = p95 by route; 1 = average only; 0 = no measurement. |
| 30 | Can a citation be traced to the exact passage? A document-level citation is not enough for a factual claim. | 2 = line-level trace; 1 = page or section; 0 = document only. |

### 4. Answer quality and abstention

| # | Question and plain answer | Score |
|---:|---|---|
| 31 | Does every answer cite a passage that supports the claim? The citation should contain the fact, not the document title alone. | 2 = every answer checked; 1 = spot checks; 0 = no citation rule. |
| 32 | Does the system refuse when the evidence is missing? Abstention is a feature; an invented answer is a defect. | 2 = measured abstention; 1 = prompt instruction only; 0 = no refusal path. |
| 33 | Is there a faithfulness gate? A threshold can block answers below a support score and route them to review. | 2 = gate with threshold; 1 = warning only; 0 = none. |
| 34 | Are answers scored against a rubric? Check correctness, completeness, citation support, permission, and tone. | 2 = rubric with samples; 1 = informal review; 0 = no rubric. |
| 35 | Is there a human review path for low-confidence answers? High-risk questions need an escalation route, not a silent guess. | 2 = defined queue and owner; 1 = ad hoc; 0 = none. |
| 36 | Does the model distinguish document authority? A signed policy and a draft note should not carry the same weight. | 2 = authority metadata used; 1 = source types labeled; 0 = all equal. |
| 37 | Are conflicting documents surfaced? Show the conflict, date, and owner instead of choosing one silently. | 2 = conflict handling tested; 1 = warning text; 0 = silent choice. |
| 38 | Is there a user feedback loop? Capture a reason with the thumbs-down, and route it into the evaluation set. | 2 = feedback triaged; 1 = collected, unused; 0 = none. |
| 39 | Are prompts versioned and regression-tested? A prompt change can alter citations and abstention. | 2 = versioned with tests; 1 = versioned only; 0 = edited in place. |
| 40 | Is prompt injection through retrieved content tested? A document can contain instructions; the system should treat them as data. | 2 = red-team test; 1 = planned; 0 = not considered. |

### 5. Operations, security, and cost

| # | Question and plain answer | Score |
|---:|---|---|
| 41 | Are failed syncs and orphan documents monitored? A dashboard should show lag, failures, and documents in the index that no longer exist in the source. | 2 = alerts and owner; 1 = dashboard only; 0 = none. |
| 42 | Are connector credentials scoped and rotated? Use least privilege and a named owner, not a shared admin account. | 2 = scoped and rotated; 1 = scoped, not rotated; 0 = shared admin. |
| 43 | Is there a cost model per verified answer? Include seats, ingestion, retrieval, generation, support, and implementation. | 2 = model with real volume; 1 = licence estimate only; 0 = no model. |
| 44 | Are usage budgets and overage alerts set? Set them per user or agent, with a cap and an owner. | 2 = budgets and alerts; 1 = alerts only; 0 = none. |
| 45 | Is data residency and retention configured? Know where the index, backups, and logs live. | 2 = documented and tested; 1 = documented; 0 = unknown. |
| 46 | Is there a disaster recovery plan for the index? State the source of truth, rebuild time, and recovery target. | 2 = tested rebuild; 1 = plan only; 0 = none. |
| 47 | Are model and API dependencies documented with fallbacks? Record provider, version, and what happens during an outage. | 2 = fallback tested; 1 = documented; 0 = single dependency, no plan. |
| 48 | Is there an observability trace per answer? Capture query, passages, model, latency, cost, and permission decision. | 2 = full trace; 1 = partial logs; 0 = none. |
| 49 | Has a security team reviewed connectors and retrieval? Include prompt injection, data exfiltration, and connector scopes. | 2 = review complete; 1 = planned; 0 = none. |
| 50 | Is there a named owner and on-call path? A pilot without an owner becomes an orphan after launch. | 2 = owner and escalation; 1 = owner only; 0 = no owner. |

### 6. Proof, evaluation, and exit

| # | Question and plain answer | Score |
|---:|---|---|
| 51 | Is there a baseline from before the pilot? Record answer quality, task time, cost, and error rate. | 2 = baseline measured; 1 = partial; 0 = no baseline. |
| 52 | Does each success metric name a business outcome? Use cycle time, resolution rate, audit findings, or rework. Model accuracy is a proxy. | 2 = outcome metric agreed; 1 = proxy metric; 0 = accuracy only. |
| 53 | Is there a holdout set that was not used for tuning? Without one, the evaluation measures memorization. | 2 = holdout set; 1 = small holdout; 0 = none. |
| 54 | Are evaluations reproducible? Fix the corpus, prompts, model versions, and scoring rubric. | 2 = reproducible run; 1 = partially documented; 0 = ad hoc. |
| 55 | Is there an evidence pack for an auditor? Include test results, access logs, deletion receipts, and known gaps. | 2 = pack assembled; 1 = pieces exist; 0 = none. |
| 56 | Is the vendor exit path documented? Ask for export format, index rebuild, deletion certificate, and termination help. | 2 = tested export; 1 = documented; 0 = none. |
| 57 | Is there a pilot-to-production decision gate? Name the criteria, the risk owner, and the date. | 2 = signed gate; 1 = informal; 0 = none. |
| 58 | Are references from similar deployments checked? Match size, regulatory context, and source systems. | 2 = two relevant references; 1 = one; 0 = logo list only. |
| 59 | Is the three-year total cost modeled? Include implementation, support, overage, and exit. | 2 = three-year model; 1 = year one; 0 = list price only. |
| 60 | Is there a plan to re-run this scorecard? Re-run quarterly and after a connector, model, or index change. | 2 = scheduled; 1 = planned; 0 = none. |

## Five answers stop the pilot

These five questions are gates. A zero on any of them fails the pilot even if
the other 55 answers score well.

1. Question 1: the query runs as a service account, not the user.
2. Question 2: document-level ACLs do not reach the query filter.
3. Question 12: the connector does not request deletions.
4. Question 31: answers do not cite a supporting passage.
5. Question 32: the system answers when the corpus has no evidence.

A revocation failure at question 5 belongs on the same list. The difference is
that a leak can be found after the pilot; a deletion or abstention failure can
be found by a user.

## Run it in 90 minutes

1. Pick a five-document corpus with known answers and ACLs.
2. Create four accounts: executive, engineer, contractor, departed employee.
3. Score questions 1 to 20 with the four personas.
4. Run questions 21 to 40 against 20 real questions, including five with no
   answer.
5. Check questions 41 to 60 against the vendor's runbook, contract, and one
   production trace.
6. Record the evidence next to each score, then compare with a second scorer.

The scorecard is deliberately short enough to run before a contract and long
enough to expose the gaps a demo hides.

## What the score cannot tell you

A high score does not prove adoption, content quality, or business value. It
proves the system passed a defined set of operational tests on the day you ran
them.

Three things sit outside the 120 points:

- whether employees trust the answers enough to use them;
- whether the corpus contains the knowledge the work needs;
- whether the business outcome improves after launch.

Use the [enterprise AI benefits](/insights/enterprise-ai-benefits) method to
connect the pilot to capacity or cycle time, and the [pricing
guide](/insights/enterprise-rag-pricing) to connect it to a three-year cost.

## Questions buyers ask

### What is a passing score?

90 or more, with no section below 12 out of 20 and no gate at 0. A total of 70
to 89 is a conditional pass: fix the weak section and re-run it. Below 70 is a
stop.

### How long does the scorecard take?

About 90 minutes for the first pass if the corpus and accounts are ready. The
evidence collection can take a day. That is still shorter than a pilot that
runs for three months and fails at procurement.

### Can we use it to compare vendors?

Yes, if every vendor gets the same corpus, the same four personas, and the same
20 questions. A vendor that scores itself is not a comparison.

### What if the vendor cannot answer a question?

Score it 0 and ask for the evidence in writing. A vendor that cannot explain
its permission or deletion model has not earned the pilot.

### Does a high score guarantee production success?

No. It removes a set of avoidable failures. Adoption, content coverage, and
business value still need their own measures.

### Who should own the score?

The risk owner for the use case, with the platform or AI lead running the
tests. If only the vendor owns the score, it is a sales document.

## Where to go next

- [The RAG permission test](/insights/rag-permission-test) explains the
  four-persona method behind questions 1 to 10.
- [RAG freshness and deletion](/insights/rag-freshness-deletion) explains the
  five copies and the deletion receipt behind questions 11 to 20.
- [Enterprise RAG solutions](/insights/enterprise-rag-solutions) covers the
  platform shortlist and the layer question.
- [The RAG Permission Test Kit](/resources/rag-permission-test-kit) gives you
  the runnable corpus and scoring sheet for the permission section.
- [Enterprise RAG pricing](/insights/enterprise-rag-pricing) covers the cost
  model behind questions 43 and 59.
- [Build vs buy enterprise RAG](/insights/build-vs-buy-rag) covers the ownership
  decision behind the pilot.

## The decision

Score the pilot before you sign. A total of 90 or more, no failed section, and
no gate at zero is a pilot you can take to production. A lower score is a list
of fixes, not a verdict on the vendor's demo.

If you want the scorecard run against your own deployment, the [AI Proof
Audit](/services/ai-proof-audit) is the two-week version. If you already know
the gaps and want the build, [Evidence-Gated RAG](/services/evidence-gated-rag)
ships the harness and the tests together.
