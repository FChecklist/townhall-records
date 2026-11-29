# Rule-pack registry (TR-4)

**These packs are research, not legal advice.** They were compiled from public sources by research agents and have not been checked by a lawyer. Every entry must be confirmed with a local lawyer and by the Organizer before an event relies on it. A pack tells the Organizer what the research found; it never decides for them.

## What it is

One registry of JSON packs in `packs/`, one engine for ten countries (US, Canada, Australia, United Kingdom, India, New Zealand, Ireland, South Africa, Singapore, Malaysia) plus the other countries line A already researched. No law number or threshold is written in code: it is all data in the packs.

- `packs/<country>/<id>.v<version>.json` : one pack per country + state + kind of body.
- `packs/manifest.json` and `packs/SHA256SUMS` : the SHA-256 of every pack file and of the schema. Other repositories vendor a pack **by this hash** and must refuse a file whose hash differs.
- `packs/pack.schema.json` : the JSON Schema (generated from the same constants as the validator in `packages/engine/src/registry.ts`).
- `packs/COVERAGE.md` and `packs/coverage.json` : counts by confidence, by origin and by country.
- `packs/lawyer-review.csv` : the generated lawyer-review list (see below).

Where it comes from:

| Source | Becomes | Count |
|---|---|---|
| `MASTER-countries.csv` (nine countries, one row per country + state + body type) | one pack per row | 122 |
| `MASTER-us-states.csv` (50 states + DC, 13 fields each) | one pack per state | 51 |
| line A research (`docs/research/rule-packs.json` and `docs/research/extra/*.json`) | one pack per research pack | 165 (7 + 158) |

The raw research folder (`lawdata/`) is not committed. The build reads it from a path you give.

## The rules every entry follows

1. **Every value carries source URL(s), confidence and `verify_with_local_lawyer`.**
2. **No source URL, no value.** An entry with no valid http(s) URL is written as `status: "ask_organizer"` with no text and no typed value. The same for cells the research marked "not found", cells that are empty, and cells the research marked `draft_unverified` (model knowledge that was never read). The reason is in `reason`.
3. **Nothing is invented, summarised or guessed, and a typed reading never drops a condition.** `text` is the research text as found, and the leaf `note` is kept beside it. The rule that removes the whole class of fault is strict and simple:
   - **`typed` is filled only for a CSV cell that is exactly "Yes" or "No"** (on a yes/no field), **and** the entry has high confidence and no gap word ("not found", "unclear"...). Nothing else is ever typed: no notice days, no numbers, no min/max.
   - **No line A value has a typed reading at all.** Qualifiers can sit in sibling fields that are not migrated (for example `calledBy` and `noticeContent` in the line A meeting types: "14 clear days notice", "window not re-read in the statute"). Sibling fields such as `calledBy` and `noticeContent` are **not migrated**, so a pack reader cannot see them; a number from a line A leaf may therefore be incomplete.
   - When `typed` is null the text and note are all there is. Hours are never turned into days, and a plain number is never read as "no upper limit".
   - **The resolver returns `confirm` for every answered value** that has `typed == null`, or a note, or confidence other than high, or `verify_with_local_lawyer` true, and for any value of a pack that has a pack-level note. The `confirm` text is plain words (field name, text, confidence, note, pack note; JSON is rewritten as "min 10, max 50"). A consumer must show it and must not use a number from the pack alone. `confirm` is null only for a typed Yes/No at high confidence with no lawyer flag, no note and no pack note.
   - Final count in this build: **0 typed readings** (4137 entries; the 21 line A readings left after round 1 are now text only). The 5 CSV "Yes" cells (Haryana, Rajasthan, 3 Singapore rows) are low or medium confidence, so they are text too. The typing code stays for CSV cells that are "Yes"/"No" at high confidence.
4. **Confidence is the research's own grade.** A mixed grade takes the lower one (`low-medium` is `low`, `medium-high` is `medium`); a missing or "not verified" grade is `unverified`. The original word is kept in `confidence_original`.
5. **`verify_with_local_lawyer` is true unless** the confidence is high **and** the research says the statute text itself was read **and** the text has no gap marker ("not found", "unclear", "not verified"...). Line A leaves also keep their own `needsLawyer`.
6. **Source scope.** In the countries file the source URL belongs to the research row, not to each cell (`source_scope: "row"`). In the US file each cell has its own (`"cell"`). Line A leaves have their own (`"leaf"`). A reader should not assume a row URL proves each sentence in the row.
7. **Dates.** `effective_from` / `effective_to` are `null` because the research files give the year a source was read, not the date a rule came into force. Nothing is guessed; the resolver says so when a pack has no start date. When a dated version exists, add it as a new `pack_version` with its dates.

## Resolver

`resolvePack(registry, { country, state, bodyType, date })` and `resolveValue(registry, query, field, meetingType?)` in `packages/engine/src/registry.ts`.

- Country and state (code or name) pick the place. A pack that lists the state beats a national pack; another state's pack is never used. **A country that has state-level packs (US, Canada, Australia...) queried without a state returns a question, "Which state or province is the society in?", never a generic pack.**
- Body type (a slug, or `any` when the research did not split by body) narrows it.
- Date: must be a real calendar date (`2026-13-45` and `2026-02-30` are refused with a question). Only a pack version in force on that date; the newest start date wins; a dated pack beats an undated one.
- **It never guesses between equally good packs.** If more than one fits (for example a CSV pack and a line A pack for the same state), it returns `ambiguous` with the candidates and a question for the Organizer.
- **A missing value is a question.** `resolveValue` returns `{ status: "ask_organizer", question, reason }` when the field has no sourced value, no pack fits, or the choice is ambiguous.

## Rebuilding

```
bun run build:packs                       # reads lawdata/, writes packs/
bun scripts/build-packs-from-csv.ts --lawdata <folder> --out <repo root>
bun run check:packs                       # writes nothing; fails if packs/ differs from a fresh build
```

The build is deterministic: same input, same bytes (LF endings, fixed key order, sorted packs, no clock, no absolute paths). The test suite proves it on a small fixture (`packages/engine/test/fixtures/lawdata-mini`) and, when `lawdata/` is present, that the committed `packs/` equals a fresh build.

## Lawyer-review list

`packs/lawyer-review.csv` is generated at every build. It lists every entry that is low or unverified confidence, has no value (`not_found`, with its reason), or has a gap marker in its text. This is the list to hand a local lawyer.

## Known limits

- **Line A packs and CSV packs overlap and are not reconciled.** The same state or country can have a line A pack and a CSV pack with different wording or values. The resolver does not choose between them: it returns `ambiguous` and the Organizer picks. Nobody has compared their values.
- **Only some line A fields are migrated:** instruments, notice per meeting type, quorum, adjourned quorum, proxy, electronic voting, minutes deadline, record retention, member inspection and requisition. Majorities, calledBy, noticeContent, per-type quorum, term years, election roles and the rest stay in line A only.

## What is not in the registry

- Line A's engine parameters (`params`, `options`, `notice` of the 158 extra packs) stay in the engine and keep working as before. They carry no per-value source URL, so they are not copied into the registry; the registry carries the research leaves (with their sources) instead.
- Line A leaves whose shape is not the standard `{value, source, confidence}` leaf (a few packs write some fields as plain objects) are not migrated.
- The per-country CSVs and the READMEs in the research folder are not read: the MASTER files are the merged form.
- `body_type` is the research row's own label as a slug; there is no controlled list of body types yet.
