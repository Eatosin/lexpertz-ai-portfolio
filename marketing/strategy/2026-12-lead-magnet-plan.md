# Lead magnet plan, December 2026

How the free RAG Permission Test Kit turns a technical reader into an audit
conversation, what is already live, and the next four tasks in priority order.

Status: `running`. Owners: founder. Baseline: not yet instrumented beyond
`resource_request` and `resource_download` events.

## What exists

The kit is a runnable test, not a PDF of advice: five documents, four persona
accounts, twelve permission probes, one revocation, and a scoring sheet. The
article publishes the method; the kit saves the reader the setup work.

It is now reachable from five places:

| Surface | Placement | Why there |
|---|---|---|
| `/resources/rag-permission-test-kit` | The email gate and download | The one page with the full offer |
| RAG insight posts | `InlineCapture` after the article | The reader has just seen the failure mode |
| `/insights` index | Card after the post list | The reader has finished browsing and wants a next step |
| Closing CTA on home, about, services | Text link under the two buttons | Catches visitors who are interested but not ready for a call |
| Footer | Work column | Sitewide access without a popup |

## The psychology, and where it can go wrong

- **Reciprocity.** A test the reader can run today is a real gift. A generic
  "guide to RAG" is not. Keep the kit specific enough to produce a result.
- **Commitment and consistency.** Running the test is a small commitment. The
  audit becomes the consistent next step, not a new ask.
- **Loss aversion.** A permission leak is an incident with a cost. The test
  makes that cost concrete without inventing a breach story.
- **Authority through proof.** The method is public in the article, and the
  kit is the same method with the setup removed. Do not add claims the article
  cannot support.
- **Friction.** One work email, no sequence unless the reader asks. The page
  says so, and the form should keep that promise.
- **Contrast.** Free test, paid audit. The kit should make the audit feel like
  the obvious next step, not a bait switch.

Where these go wrong: fake scarcity, a countdown, a "limited audit slots" line
with no real limit, or a drip sequence the page promised not to send. All four
trade a short-term lift for the proof-first position.

## The ladder

1. Read the permission test article or a related RAG post.
2. Get the kit with a work email.
3. Run the four-persona test on a five-document corpus.
4. Score the leaks. One unexpected answer fails the pilot.
5. Book the audit if the gap list needs an owner.

## Next tasks, in priority order

### P1. Show one page of the kit on the kit page

Add a single preview image or excerpt: the scoring sheet header and one scored
row. The reader can see the artefact before giving an email. This is the
highest-leverage change because the page currently describes the kit but never
shows it. Use the existing thumbnail system for the image, and keep the preview
truthful: no mocked-up results the kit cannot produce.

### P1. Add a five-question proof-gap check for non-RAG visitors

The kit only fits teams with a retrieval system. A short self-assessment
("Can you show which document supported the last answer?", "Does a departed
employee's session still retrieve their old team's files?") widens the top of
the funnel and routes RAG teams to the kit and everyone else to the audit. No
email until the result, so the first ask stays small. This is a new page, so it
needs a route, content, and the same humanizer pass as any other page.

### P2. Send one useful email, not a sequence

Deliver the PDF and one worked example: a contractor asks a question, the
system answers from a memo they cannot open, and the fix is a query-time
identity check. One email, no drip, with the audit link at the bottom. If the
reader asks for more, that is a separate opt-in.

### P3. Test the CTA, not the color

Run two CTA labels on the kit page and the closing CTA: "Get the kit" versus
"Run the test". The second names the action and the outcome. Judge on
`resource_request` to `resource_download` to booked-call rate over four weeks,
not on clicks alone. Stop the test if the download rate falls even when clicks
rise.

## Guardrails

- Every new page, email, and caption gets the `/humanizer` pass and
  `npm run check:humanize:site` before it ships.
- Claims match `.agents/product-marketing.md`. No invented customer logos,
  audit counts, or "trusted by" lines.
- The email promise on the page is the email promise in the inbox: no sequence
  unless the reader asks.
- Track the whole ladder: kit page view, form start, `resource_request`,
  `resource_download`, audit call. A magnet with no measured next step is a
  writing exercise.

## Measurement

Current events: `resource_request` (success and failure) and
`resource_download`. Add form-start if the drop-off between page view and submit
turns out to be the constraint. Review monthly against the audit pipeline, not
against raw downloads.
