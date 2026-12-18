# WS-6: indexed reader preparation

The reader now indexes the encountered-word query result once and lowercases each
token once. It retains query order, first-match behavior, index zero, missing-word
defaults and in-place object enrichment. The index is local to one call and holds
at most one entry per returned row. No dependencies, SQL, writes or response fields
change. MQ-18 payload reduction is deferred because moving UI fields to the client
would violate this task's byte-identical response requirement.

## Revisions and procedure

Primary requirement source: migration audit at
`d730001:docs/assessment/2026-12-13-migration-quality-audit.md`, WS-6 / MQ-07 / MQ-18.
Current baseline: `dce0343081ff917970d8e41c1cb2c796fa6f98c7`.
Measurements and checks ran on 2026-12-15 UTC. The stage evidence folder contains
`provenance.json`, recording the final committed revision, source/lock/fixture
hashes and observation time. It also retains the base source, final source and
patch. The final receipt is external to avoid embedding a commit's own hash.

All installs, checks and probes used one disposable Git archive under the stage's
scratch directory, isolated from the assigned worktree's ignored files and from
any installation. Docker images were inspected locally before running. Heavy
commands ran serially through the assigned gate-slot wrapper and its recorded
check waiter. `commands.md` in the stage evidence folder records the exact command
arguments; scripts and raw output are retained there too. Normal repository hooks
are used for the delivery commit. The controller owns publication and hosted CI;
this stage does not push, merge or deploy.

## Producer and consumer trace

- `app/Services/TextBlockService.php`: tokenizer output enters through
  `tokenizeRawText` / `tokenizeRawSubtitles`, then `processTokenizedWords` produces
  word objects. `setProcessedWords` also accepts persisted JSON-decoded objects and
  decodes string `phrase_ids`. `collectUniqueWords` lowercases and filters lexical
  vocabulary; `createNewEncounteredWords` performs import writes separately.
  `prepareTextForReader` queries by user, language and supplied words, enriches the
  existing objects, assigns the unmodified query collection to `uniqueWords`, then
  adds `definitions_checked`. `indexPhrases` runs afterward. `getReaderData` returns
  the three existing arrays/collections without another lookup.
- `app/Services/ChapterService.php`: `processChapter` runs token processing and
  encounter creation, saves `unique_words` / IDs and compressed processed tokens
  through `app/Models/Chapter.php`. `getChapterForReader` decompresses tokens,
  collects unique words, prepares and indexes phrases, then copies words, unique
  words and phrases into the chapter response. `app/Http/Controllers/ChapterController.php`
  serializes it for `/chapters/get/reader` in `routes/web.php`.
- `app/Services/VocabularyService.php`: `createOrUpdateExampleSentence` accepts
  token copies from the client, updates phrase IDs and persists words and unique
  words. `getExampleSentence` restores those fields, prepares and indexes phrases,
  then calls `getReaderData`. `app/Http/Controllers/VocabularyController.php`
  serializes it for `/vocabulary/example-sentence/{targetType}/{targetId}`.
  Phrase create/update/delete paths also rewrite chapter and example-sentence
  phrase metadata; they do not add a separate reader-preparation caller.
- `app/Console/Commands/BackfillVocabularyMetadata.php`,
  `app/Console/Commands/CleanupNonWordVocabulary.php` and
  `app/Console/Commands/RepairWrongOwnerPhraseMetadata.php` maintain persisted
  metadata/token copies. Review and vocabulary filtering read those copies; they
  do not invoke the changed lookup. `app/Services/UserService.php` deletes example
  sentences during language-data removal. All remain unchanged.
- `resources/js/components/TextReader/TextReader.vue` consumes the chapter response,
  sets subtitle indexes and deep-copies the three fields into interactive text.
  `resources/js/components/Review/Review.vue` consumes example sentences.
  `resources/js/components/Text/TextBlockGroup.vue` clones interactive text, builds
  its own unique-word map, reads stage/lookup/reading/phrase/UI fields, and produces
  saved example-sentence token copies and chapter-finish word updates. Defaults
  remain `stage=1`, `lookup_count=0`, `furigana=''` on a miss; all UI defaults and
  spacing/Thai sentence-boundary rules remain server-provided.

Repository-wide searches found only the two production callers above, the class
usage example, and tests. The reader preparation itself performs no database
writes. Both actual service response paths were checked against unchanged
encountered-word snapshots.

## Equality and deterministic tests

`tests/Feature/ReaderPreparationTest.php` compares Laravel JSON response bytes
against immutable base captures in `tests/Fixtures/reader/responses.json`, using
explicit ordered query rows from `tests/Fixtures/reader/input.json`. The query mock
also requires the existing user/language/word filters and permits only the
existing read. Cases cover English, Spanish, Japanese, Thai and Korean; repeated
and mixed-case tokens; duplicate rows with different states/readings; index zero;
missing tokens; punctuation; phrases; empty tokens/rows; Thai boundaries; and
reusing the service after a changed query result. Object identity is checked to
preserve observable in-place mutation.

Numeric strings need special handling: PHP's original loose comparison can match
`01` with `1`, while two distinct overflowing integer strings can remain unequal.
Finite numeric strings share a float-key candidate bucket and are checked with the
original equality operator in query order. Nonfinite numeric strings retain exact
string keys. The fixture includes zero, signed zero, whitespace, exponent forms,
integers beyond float precision and integer overflow. Lexical words have direct
string buckets, so reader work scales with tokens plus returned rows. Legacy
numeric float collisions can require additional candidate comparisons; this
compatibility path is not a new normalization policy or a universal constant-time
claim for arbitrary numeric data.

The final fixture tests pass on both base and final implementations: 17 tests,
298 assertions together with `TextBlockServiceTest`. Four separate scratch
mutations were rejected: last duplicate wins, index zero treated as missing,
case-sensitive lookup, and exact-only numeric keys. No timing assertion was added
to the unit suite.

The integration probe additionally captures full chapter and example-sentence
JSON through the real services and database for all five languages, including
phrase indexing, and checks for database writes. Base/final artifacts compare
byte-for-byte. An initial comparison crossed different database states around the
large benchmark and differed in `uniqueWords` query order. Those observations and
the initial script are retained. The accepted comparison seeds identical committed
rows and refreshes table statistics before each case; it does not impose a new
ordering on the product query.

## Controlled 20,000-token benchmark

Data: 10,000 distinct deterministic alphabetic English words, each used twice;
fixed IDs, stages, lookup counts and timestamps. The exact 20,000 processed tokens,
unique words, 10,000 database rows and complete JSON are retained as artifacts.
Both runs read the same row snapshot before timing, warming the database cache.
The measured interval includes `prepareTextForReader` and its one SQL query;
input generation, decoding, fixture insertion and JSON serialization are outside
that interval. Each run uses fresh token objects and the same input/row hashes.

Conditions: AMD Ryzen 7 8845HS, x86-64, 8 cores / 16 threads; shared host, no load
generator or concurrent stage check. PHP 8.4.28 CLI, CLI OPcache off, JIT disabled;
Laravel 12.77.0 and unchanged Composer lock. MySQL 8.0.46 with disposable tmpfs data,
128 MiB InnoDB buffer pool, `utf8mb4_unicode_ci`, `REPEATABLE-READ`; application cache
and session use array stores, queue is sync, no external cache. No CPU pinning or
frequency control. Host 1/5/15-minute loads before the final pairs were
2.15/2.29/2.33 and 2.36/2.35/2.35. Exact image digests and machine/database details
are retained in the stage evidence folder. These are local observations, not a
production latency guarantee.

Initial base observations before editing, 10:52:09–10:52:53 UTC:
9183.761437, 8847.765678, 8466.648133, 8924.807821, 8403.886446 ms.
Final repeated campaign, identical driver/data/dependencies/configuration:

| Run | Base ms | Indexed ms |
| --- | ---: | ---: |
| 1 | 9372.408753 | 62.562906 |
| 2 | 8589.287981 | 51.103456 |
| 3 | 8721.564035 | 50.828957 |
| 4 | 8500.497803 | 56.845754 |
| 5 | 8741.680564 | 49.416617 |

Final base interval: 10:57:00–10:57:44 UTC; final indexed interval:
10:58:00–10:58:00 UTC. All five final preparations are below 300 ms.
Every measured response is 9,096,151 bytes with SHA-256
`f2c97d09d8e81d9ed1bce568fee14476ad13971bea3eafe6157e0242600a2f08`.
`cmp` also passed for the complete base/final response files. Input SHA-256:
`eff3460831ccdfc292fb4882e9672b9d611a6ef9768ff0d5f8f96a39aae17584`;
row-snapshot SHA-256:
`d01bf5e93bd40d6156ede169dffcd887e1d4dc8f73fef0b4e879037f6897c5be`.

## Required checks and evidence

- PHP 8.4 / MySQL 8 full PHPUnit: 106 tests, 1236 assertions, passed.
- CI Node 20.19.6, `NODE_ENV=test`, `npm ci --include=dev`: frontend suite passed
  (2 tests); `npm run check:migration` passed, including production build.
- `npm run audit:migration:review`: 163 existing candidates. No frontend file or
  template contract is touched, so no new high-risk candidate needs classification;
  existing classification in `MIGRATION_AUDIT.md` remains applicable.
- `npm run check:css`: zero errors, 393 existing warnings; dark contrast passed.
  `npm run check:dark-theme` also passed separately.
- PHP syntax and `git diff --check` passed. No project publication/privacy command
  exists; the added public text, fixtures and commit message were reviewed for
  private paths, identities, credentials and operator quotations.

The stage evidence folder retains `benchmark-{base,head}.json`, the initial base
measurements, exact benchmark input and response files, integration response
captures, scripts, load/database/image/hardware records, `commands.md`,
`provenance.json`, mutation outputs and all gate logs under `checks/`.
