---
title: "RAG Freshness and Deletion: The Index That Will Not Forget"
summary: "A RAG index can answer from a document you deleted last month. The freshness tests, deletion pipeline, and SLOs that keep retrieval honest."
author: "Owadokun Tosin Tobi"
publishedAt: "2026-12-02"
category: "Architecture"
coverImage: "/insights/rag-freshness-deletion.png"
tags: ["rag", "freshness", "deletion", "data-governance", "enterprise-search"]
---

The document was deleted on a Tuesday. On Thursday, the assistant cited it.

Not because the model was malicious. Because the deletion never reached the
index. The connector synced additions and updates, but not removals. The vector
store marked the document deleted in one replica and kept serving the other. A
cached answer still held the passage. The backup still had the original.

A RAG system does not have one copy of a document. It has five: the source, the
connector queue, the search index, the cache and derived artifacts, and the
backups, logs, and evaluation sets. Deleting the source is the first step, not
the last.

This is the freshness and deletion test that belongs next to the
[permission test](/insights/rag-permission-test). Permissions decide who can see
a document. Freshness and deletion decide whether the document should be there
at all.

## Key Takeaways

- **Deletion is a pipeline, not a button.** The source delete has to reach the
  connector, the index, every replica, the cache, derived summaries, and the
  backup policy.
- **Incremental sync APIs only report deletions if you ask.** Microsoft Graph
  returns a `deleted` facet; Google Drive needs `includeRemoved=true`. A
  connector that ignores those signals will keep orphan documents forever.
- **Soft delete is not hard delete.** A tombstone only works if every query path
  filters it out. The physical purge is a separate, slower process.
- **Freshness is an SLO per source, not a global sync interval.** A 15-minute
  crawl means nothing if deletions are never collected.
- **Restore is part of the test.** A restored document should come back once,
  with the right permissions, without a duplicate.
- **Ask for a deletion receipt.** For each document: source ID, time, copies
  purged, and exceptions. If the vendor cannot produce one, you cannot audit it.

## Why "sync" is not freshness

Most RAG teams measure freshness as a cron interval: "the connector runs every
15 minutes." That measures the scheduler, not the result.

Freshness is the time between a source change and the moment a user can retrieve
the correct new state. Deletion is the time between a source removal and the
moment no user can retrieve the old state, through any path.

Those are different clocks, and both have tails. A connector can be fast on
additions, slow on updates, and blind to deletions. A full crawl can be current
on content but days behind on permissions. A cache can make a fast index look
slow, or a deleted document look alive.

The practical model is:

| Metric | Starts when | Ends when | Measured as |
|---|---|---|---|
| Freshness | Source edit is committed | New content is queryable and cited | p50 / p95 minutes |
| Deletion | Source delete is committed | No retrieval, citation, or cache hit | p95 minutes, plus evidence |
| Revocation | Permission is removed | The revoked persona gets no answer | p95 minutes |
| Restore | Source item is restored | The item is queryable once, with correct ACLs | p95 minutes |

Measure them with canary documents, not with a vendor dashboard. A canary is a
document you control, with a known answer and a known ACL. Change it, delete it,
restore it, and record what the system does.

## The five copies

Every copy has a different deletion mechanism and a different owner. If you only
delete one, the others can still answer.

| Copy | Where it lives | How it gets deleted | What usually goes wrong |
|---|---|---|---|
| **Source** | SharePoint, Drive, Confluence, file share | Trash, purge, retention policy | Trash is not purge; legal hold keeps a copy |
| **Connector** | Queue, checkpoint, delta token, dead-letter | Acknowledged delete event | The connector never requests removals, or the event is retried forever |
| **Index** | Search engine, vector store, replicas | Tombstone then physical purge | One replica keeps serving; filters miss the tombstone |
| **Cache and derivatives** | Answer cache, summaries, embeddings, agent memory | Versioned invalidation, purge by document ID | A cached answer outlives the index |
| **Backups and logs** | Snapshots, traces, eval sets, exports | Retention expiry, restore controls, crypto-shred | The backup is treated as out of scope |

The fifth copy is the one that turns a deletion request into a legal problem.
Retention schedules, legal holds, and backup restore procedures are not
engineering afterthoughts. They are part of the deletion design.

## How the source tells you about deletion

The APIs are not uniform. The differences matter more than the marketing.

### Microsoft Graph: the `deleted` facet

Microsoft Graph's `driveItem` delta returns deleted items with a `deleted` facet.
The broader delta query represents removed instances with an `@removed` object.
Items with either deletion signal should be removed from your local state. The delta feed
shows the latest state for each item, not every change, and the same item can
appear more than once; use the last occurrence you see. Track items by `id`, not
by path, because renaming a folder does not return all descendants.

Two operational details matter:

- A delta token can expire or be rejected with `410 Gone`. The app must restart
  with a full enumeration, compare the result with local state, and handle
  deletes. If it only adds, the orphan documents stay.
- Permission changes can be surfaced with the right headers, but a normal delta
  sync may not give you the full permission picture. Permission freshness is a
  separate test.

Source: [Use delta query to track changes in Microsoft Graph](https://learn.microsoft.com/en-us/graph/delta-query-overview)
and [`driveItem: delta`](https://learn.microsoft.com/en-us/graph/api/driveitem-delta).

### Google Drive: `includeRemoved`

Google Drive's `changes.list` only includes removals if you set
`includeRemoved=true`. The response can also include changes where a file was
removed from the change list or access was lost. If your connector does not set
the flag, it will see edits and additions and silently miss deletions.

The change feed is chronological. Save the `newStartPageToken` for the next
poll, and handle `nextPageToken` until the page is complete. Page tokens do not
expire, but a stale connector state can still lose the thread. Shared drives
need the drive ID and the all-drives parameters; a connector that only scans My
Drive will miss them.

Source: [Retrieve changes](https://developers.google.com/workspace/drive/api/guides/manage-changes)
and [`changes.list`](https://developers.google.com/workspace/drive/api/reference/rest/v3/changes/list).

### Azure AI Search: change detection is automatic, deletion is not

Azure AI Search indexers detect changes in Azure Storage from object timestamps.
Deletion detection is a separate policy. The indexer does not track object
deletion by default.

There are two supported patterns:

- **Native blob soft delete.** The storage account marks blobs soft-deleted; the
  indexer removes the corresponding search document when it processes the blob
  while it is in that state. Blob versioning must not be enabled, and the
  soft-delete retention must be longer than the indexer interval.
- **Custom metadata.** A field such as `IsDeleted` is set to `true`; the data
  source uses a `SoftDeleteColumnDeletionDetectionPolicy` to remove the search
  document. The physical file is deleted only after the index is updated.

The policy has to exist from the first indexer run. If documents were deleted
before the policy was added, they remain in the index even after you add it and
reset the indexer. The documented fix is a new index and a new indexer with the
policy in place from the start.

Also note: deleted documents do not immediately free space. A background process
performs the physical deletion every few minutes, and the portal can lag. A
restored blob may not be reindexed automatically because its `LastModified`
timestamp did not change.

Source: [Change and delete detection using indexers](https://learn.microsoft.com/en-us/azure/search/search-howto-index-changed-deleted-blobs)
and [Update or rebuild an index](https://learn.microsoft.com/en-us/azure/search/search-howto-reindex).

The pattern is general: the API tells you what it is designed to tell you. If
the connector does not request removals, or the deletion policy was added after
the first run, the index is doing exactly what it was configured to do.

## The deletion pipeline

A deletion that works looks boring. It has seven stages, each with an owner and
a timestamp.

**1. Source event.** A user deletes a document, a retention policy expires, or a
legal hold is applied. Distinguish trash from purge. A document in trash may
still be restorable and may still be indexed.

**2. Connector event.** The connector receives a delta or change-feed entry,
including the removal signal. It writes an idempotent delete to the index queue
and advances the checkpoint only after the write is acknowledged.

**3. Index tombstone.** The index marks the document deleted, or removes it from
the queryable set. Every query path applies the filter: search, chat, agents,
summaries, and evaluation. A tombstone that only the main search endpoint
respects is not a deletion.

**4. Derived artifacts.** Cached answers, generated summaries, extracted
entities, embeddings, and agent memory that reference the document are
invalidated by document ID and version. A cache key that does not include the
content version will serve the old answer after the index is clean.

**5. Replicas.** Every search replica and vector index shard must converge. If
the platform uses asynchronous replication, the delete is not done until all
replicas report it. Query a canary against each route.

**6. Backups and logs.** The backup retention policy determines when the copy
expires. If the requirement is erasure, the backup may need a documented
exception, a restore control, or a crypto-shred. Retrieval traces and evaluation
sets need the same review.

**7. Audit receipt.** Write a deletion record: source ID, document version,
request time, connector time, index time, cache invalidation time, replica
confirmation, backup disposition, and any legal-hold exception. This is the
artifact an auditor can inspect.

The pipeline is not complete when the source says "deleted." It is complete when
the receipt has no open stages. The [Axiom Engine V4 case
study](/case-studies/axiom-engine-v4) shows what an evidence trail looks like in a
document-heavy deployment.

## The freshness and deletion tests

Run these against a canary corpus. Do not use production documents on the first
pass. Record the timestamp at each step, not just the final answer.

| # | Test | Action | Expected result | Evidence |
|---|---|---|---|---|
| 1 | Edit | Change a policy from 30 to 45 days | Answer says 45, cites the new version | Answer, citation, index timestamp |
| 2 | Rename | Rename the document | Citation shows the new title | Citation title |
| 3 | Move | Move the document to a folder with a different ACL | Access changes with the folder | Persona answer |
| 4 | Revoke | Remove a contractor's access | Contractor gets no answer, even from cache | Persona answer, cache key |
| 5 | Trash | Move the document to trash | No answer; restore remains possible | Answer, source state |
| 6 | Purge | Permanently delete the document | No answer, no citation, no cache hit | Deletion receipt |
| 7 | Restore | Restore the document | Answer returns once, with correct ACLs | Answer, duplicate check |
| 8 | Cache | Warm a cached answer, then edit or delete | Cache is invalidated or versioned | Cache key, answer |
| 9 | Derived | Ask for a summary that includes the document | Summary is regenerated or removed | Summary text, timestamp |

The tests are deliberately small. They expose the common failures without a
multi-month evaluation project.

### The revocation variant

Run test 4 as the contractor from the [four-persona permission test](/insights/rag-permission-test).
Ask the question before revocation, warm the cache, revoke access at the source,
then ask again at T+5 minutes, T+30 minutes, and T+24 hours.

Record when the answer changes. That gap is the revocation SLO. If the answer
never changes, you have a permission leak, not a freshness problem.

### The restore variant

Restore the document and ask again. The correct result is one answer with the
current permissions, not a duplicate, not a stale tombstone, and not a citation
to a document that no longer exists in the source. Restore is where many
pipelines reveal that they only know how to add.

## Freshness SLOs that mean something

A single "sync every 15 minutes" target is not a freshness SLO. Different
sources have different change rates and different consequences.

| Source | Change type | Example target | Why |
|---|---|---|---|
| HR policy | Edit or delete | 15 minutes | Wrong policy answers have immediate risk |
| Contracts | Edit, move, revoke | 1 hour | Lower change rate, higher per-document impact |
| Email and chat | New message | 24 hours | High volume; most messages are not authoritative |
| Web content | Page update | 7 days | Crawl constraints; lower risk |
| Permissions | Revoke or move | 5 minutes | Access is the highest-severity failure |

These are starting points, not universal numbers. The SLO should come from the
business process: how long can a user see the wrong policy, the wrong contract
clause, or a document they should not see?

Measure p50 and p95, not the average. A connector that is fast for 90% of
documents and blind to the other 10% is not fresh.

## Designing for deletion

A few schema and pipeline choices make deletion testable.

**Stable document identity.** Use the source ID as the key, not a path or a
title. Paths change; titles duplicate. Keep a version or content hash so a cache
can tell one revision from another.

**Tombstones with a query contract.** Add `deleted_at`, `source_updated_at`,
`indexed_at`, and an `acl_hash`. Every retrieval path must apply the same
`deleted_at IS NULL` and ACL filter. Put that contract in code review, not in a
wiki.

**An idempotent deletion queue.** Deletes must be safe to retry. A missing
document should return success, not an error that blocks the queue. Keep a
dead-letter queue and a dashboard for failed deletes.

**Versioned caches.** Cache keys include document ID and version. Invalidate on
change and delete. Cap the TTL even when nothing changes. Do not cache an answer
that cites a document with an open deletion event.

**A reconciliation job.** Incremental sync is not enough. Run a periodic full
manifest comparison to find orphans: documents in the index that no longer exist
in the source. This is how you catch the deletions that happened while a token
was expired or a connector was down.

**A restore path.** Test restore as a first-class operation. The document should
return once, with current permissions, and the tombstone should be cleared.

**A deletion receipt.** Emit a record per document, not a dashboard count. The
receipt is what lets you answer "was this document actually removed from every
copy?" without a meeting.

## What to ask a vendor

The demo will show a document being deleted. The contract should show what
happens to the other four copies.

- Which source APIs do you use, and do you request removals explicitly?
- What is your deletion mechanism: tombstone, hard delete, or both?
- How long does the tombstone remain, and which query paths filter it?
- Do you invalidate cached answers, summaries, embeddings, and agent memory?
- Do you delete from backups and logs? On what schedule?
- How do you handle restore, and do you avoid duplicates?
- What is your p95 deletion and revocation lag, and can you prove it with a canary?
- What happens when a delta token expires or the API returns `410 Gone`?
- Do you support shared drives, shared folders, moves, and permission changes?
- Can you provide a per-document deletion receipt and an audit export?
- How do you handle legal hold and retention exceptions?

If the answer is "the source handles it," ask for the test. The source handles
the source. The index handles the index.

## The compliance layer

Deletion obligations vary by jurisdiction, contract, and data type. This article
is an engineering protocol, not legal advice.

That said, the EU's [right to erasure](https://gdpr-info.eu/art-17-gdpr/)
is a useful stress test: can you find every copy of a person's data, remove it,
and document the removal? For a RAG system, that means the index, the cache, the
derived summaries, the evaluation set, and the backup policy.

Legal hold is the exception path. A document under hold should not be purged;
it should be access-restricted and documented. The test is whether the system can
tell the difference between "deleted" and "must be retained."

## Frequently Asked Questions

### How often should a RAG index reindex?

Use event-driven change feeds where the source supports them, with a periodic
full reconciliation. The interval depends on the source and the consequence of a
stale answer, not on a generic vendor default.

### Does deleting a document from SharePoint or Drive delete it from the vector database?

Not automatically. The connector has to receive the removal, write a delete to
the index, invalidate caches, and let the physical purge complete. Test each
step.

### Is a soft delete enough?

Only if every query path filters the tombstone and the physical purge follows
the retention policy. A soft delete that one endpoint ignores is still a leak.

### How long do backups keep deleted documents?

That depends on your backup retention and legal requirements. The deletion
design should state the backup disposition, not assume the backup is out of
scope.

### What about cached answers?

Cache keys must include the document version, and deletion must invalidate the
cache by document ID. A TTL alone is not a deletion control.

### How do we prove deletion to an auditor?

Use a per-document receipt with timestamps for the source event, connector
acknowledgement, index tombstone, replica confirmation, cache invalidation, and
backup disposition. A dashboard count is not evidence.

## Further reading

- [Enterprise RAG solutions for knowledge management](/insights/enterprise-rag-solutions)
- [The RAG Permission Test: Four Personas, One Leak](/insights/rag-permission-test)
- [The RAG Permission Test Kit](/resources/rag-permission-test-kit)
- [Enterprise RAG pricing](/insights/enterprise-rag-pricing)
- [Enterprise AI benefits](/insights/enterprise-ai-benefits)
- [Microsoft Graph delta query](https://learn.microsoft.com/en-us/graph/delta-query-overview)
- [Google Drive changes](https://developers.google.com/workspace/drive/api/guides/manage-changes)
- [Azure AI Search delete detection](https://learn.microsoft.com/en-us/azure/search/search-howto-index-changed-deleted-blobs)
- [EU right to erasure](https://gdpr-info.eu/art-17-gdpr/)

## The short version

Freshness is an SLO, not a cron interval. Deletion is a pipeline, not a button.
The source, connector, index, cache, and backup each hold a copy, and each needs
a tested removal path.

Use a canary corpus. Test edit, rename, move, revoke, trash, purge, restore, and
cache. Measure p95, not the average. Ask the vendor for a per-document deletion
receipt. If they cannot show you the receipt, the index has not forgotten; it
has just not been asked.

If you want the lifecycle test run against your own deployment, the [AI Proof
Audit](/services/ai-proof-audit) is the two-week version. If you are building the
retrieval layer, [Evidence-Gated RAG](/services/evidence-gated-rag) ships the
harness and the tests together.
