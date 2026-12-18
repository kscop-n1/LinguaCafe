# Stack modernization, phase 2: Laravel 13, MySQL 8.4 LTS, Python 3.12, Node 24

## Originating requirement

On 2026-12-13 the operator of this fork asked whether the abandoned project should
move to another platform (for example Rust), and otherwise to check and improve the
existing migration. The same day the operator decided (form "plan after two audits",
Q1 and Q2): no Rust, upgrade in place; first PHP 8.4 + Laravel 12, then Laravel 13,
MySQL 8.4 and Python 3.12 with a pinned spaCy. Step 1 is merged (pull request 2,
merged 2026-12-14T10:00:24Z). This document plans step 2. Source: the task's pinned
specification and the platform-strategy report, section 6 (option A, in-place upgrade).

Scope: upgrade the existing Laravel/Vue 3 application in place on PHP 8.4. No rewrite,
no UI work, no deployment. Production database migration and image publication stay
with the release owner and are separate from this code lane.

Base revision for every observation below: `dce0343` (the pipeline branch head, equal to
`origin/main`). Observations were read 2026-12-15 between 15:00Z and 19:15Z. Raw probe
output is in the stage evidence folder (`architect/`).

## 1. Decisions at a glance

| Surface | Now | Target | Why |
| --- | --- | --- | --- |
| Laravel | `^12.0`, lock v12.77.0 | `^13.0` (resolves v13.47.0) | L12 security ends 2027-02-24; L13 security until 2028-03-17 |
| Tinker | `^2.10` | `^3.0` | Required by the L13 upgrade guide |
| PHPUnit | `^11.5` | `^12.5` (resolves 12.5.48) | Guide requires `^12.0`; PHPUnit 13 needs PHP ≥ 8.4.1, platform is pinned to 8.4.0 |
| Predis | `^3.0`, lock 3.8.0 | `^3.8.1` | Advisory PKSA-2579-w4mt-p2q2 (GHSA-wv76-v8xg-gx83) affects < 3.8.1 |
| Other Composer packages | unchanged ranges | unchanged ranges | Horizon 5.52, Reverb 1.15, Sanctum 4.5, UI 4.6, Breeze 2.4, Sail 1.72, Collision 8.9, Pint 1.32 already allow `illuminate/* ^13.0` |
| PHP platform | `^8.4`, `config.platform.php` 8.4.0 | unchanged | Operator decision keeps PHP 8.4 |
| MySQL | `mysql:8.0` (4 surfaces) | `mysql:8.4` | 8.0 community EOL 2026-04-30; 8.4 LTS |
| Python | `ubuntu:22.04` system Python 3.10, unpinned pip installs | `python:3.12-slim-trixie` + hashed lock `tools/requirements.txt` | 3.10 EOL 2026-10-01; reproducible builds |
| spaCy | unpinned (published image has 3.8.14) | `spacy==3.8.21`, `thinc==10.0.0`, `numpy==2.5.5`; every model pinned with a hash | Pinned-spaCy decision |
| Node (builder, dev image, CI) | 20 / 20 / 20.19 | 24 / 24 / 24 | Node 20 EOL 2026-04-30; 24 is supported until 2028-04-30, longer than 22 (2027-04-30) |

No database migration and no npm dependency change is planned.

## 2. Vendor facts (verified 2026-12-15)

| Fact | Source |
| --- | --- |
| Laravel 13 released 2026-03-17, PHP 8.3–8.6, bug fixes until Q3 2027, security fixes until 2028-03-17; Laravel 12 security fixes until 2027-02-24 | https://laravel.com/docs/13.x/releases |
| Full 12→13 item list (section 5 below) | https://laravel.com/docs/13.x/upgrade |
| `laravel/framework` latest v13.47.0 (2026-12-15), requires `php ^8.3`; conflicts `laravel/horizon <5.47.0` | Packagist metadata API, `repo.packagist.org/p2/laravel/framework.json` |
| First releases supporting `illuminate/* ^13.0`: Horizon 5.44.0, Reverb 1.7.1, Sanctum 4.3.1, Tinker 3.0.0, UI 4.6.3, Breeze 2.4.0, Sail 1.53.0; none abandoned on Packagist | Packagist metadata API per package |
| PHPUnit 12.5.48 requires PHP ≥ 8.3; PHPUnit 13.5.2 requires PHP ≥ 8.4.1 | Packagist metadata API |
| Laravel 13 CSRF middleware (`PreventRequestForgery`) accepts a request when `Sec-Fetch-Site` is `same-origin` **or** the token matches, so the origin check is additive | `laravel/framework` 13.x `src/Illuminate/Foundation/Http/Middleware/PreventRequestForgery.php`, `handle()` and `hasValidOrigin()` |
| Session serialization falls back to `php` when the application config has no `serialization` key; only the new skeleton sets `json` | `laravel/framework` 13.x `SessionManager.php` lines 204/221; `laravel/laravel` 13.x `config/session.php` line 231 |
| 8.0 → 8.4 LTS: in-place upgrade, logical dump/load and replication are supported; going through 8.3 is not required | https://dev.mysql.com/doc/refman/8.4/en/upgrade-paths.html |
| 8.4 → 8.0: only logical dump/load or replication, and only for rollback when no new functionality was used; no in-place downgrade | https://dev.mysql.com/doc/refman/8.4/en/downgrading.html |
| In-place upgrade: shut down with `innodb_fast_shutdown` 0 or 1 (not 2); 8.4 upgrades the data dictionary and system schemas automatically on first start; if this fails, the server reverts its changes | https://dev.mysql.com/doc/refman/8.4/en/upgrade-binary-package.html |
| Container upgrade: stop the old container, start the new image on the same persisted data directory, back up first | https://dev.mysql.com/doc/refman/8.4/en/docker-mysql-getting-started.html (section "Upgrading a MySQL Server Container") |
| 8.4 incompatibilities: `mysql_native_password` disabled by default (`--mysql-native-password=ON` re-enables it); `default_authentication_plugin` removed; `restrict_fk_on_non_standard_key=ON`; `mysqlpump` and `mysql_upgrade` removed; `SHOW MASTER STATUS` removed | https://dev.mysql.com/doc/refman/8.4/en/mysql-nutshell.html |
| 8.4 changed defaults (InnoDB, temptable); drop spatial indexes before upgrading to ≥ 8.4.4 | https://dev.mysql.com/doc/refman/8.4/en/upgrading-from-previous-series.html |
| MySQL 8.4: end of active support 2029-04-30, end of life 2032-04-30; 8.0: end of life 2026-04-30; latest 8.4.13 | endoflife.date API `products/mysql`; Docker Hub `library/mysql` tags (`8.4`, `8.4.13` updated 2026-12-15) |
| Python 3.10 end of life 2026-10-01; 3.12 security support until 2028-10 | https://devguide.python.org/versions/ |
| spaCy 3.8.21 (2026-12-09) supports Python ≥ 3.10, < 3.16 with cp312 wheels; spaCy 3.8 series models are 3.8.0 for all 25 spaCy models in use | PyPI JSON API; `explosion/spacy-models` `compatibility.json` |
| Turkish model wheel (Hugging Face `turkish-nlp-suite/tr_core_news_md`, revision `51bc54edc1a83aec3c3dd05218ac46541c44f42c`) declares `spacy>=3.8.0`; its filename says 1.0 but its metadata says 3.4.2 | Hugging Face API; wheel metadata observed in probe |
| Node 20 end 2026-04-30, 22 end 2027-04-30, 24 end 2028-04-30 | `nodejs/Release` `schedule.json` |
| Node engines in the lock: Vite 7.3.3 `^20.19 \|\| >=22.12`, Vitest 4.1.9 `^20 \|\| ^22 \|\| >=24`, jsdom 29.1.1 `... >=24`, Sass `>=20.19`, laravel-vite-plugin and plugin-vue `>=22.12` | `package-lock.json` |

## 3. Observations that shape the design

Probes ran in stage scratch, without touching the worktree.

1. **Composer resolves.** On a scratch copy of the lock, inside the existing local PHP 8.4.28
   dev image with Composer 2.11.3:
   `composer require laravel/framework:^13.0 laravel/tinker:^3.0 -W` followed by
   `composer require --dev phpunit/phpunit:^12.5 -W` resolved framework v13.47.0, tinker
   v3.2.0 and phpunit 12.5.48. Every other first-party package stayed at its locked
   version, and `composer validate --strict` passed. `composer audit --locked` reports only
   the Predis advisory, on both the base lock and the resolved lock.
2. **The published tokenizer image is not what the Dockerfile implies.** The local
   published image (latest tag, created 2026-07-02, amd64), run with `--network none`,
   contains Python 3.10.12, spaCy 3.8.14, thinc 8.3.13, numpy 2.2.6, bundled models 3.8.0
   and youtube-transcript-api 1.2.4. Rebuilding today would silently move every one of
   these versions.
3. **The YouTube subtitle route is already broken** in that image.
   `tools/tokenizer.py:520-541` calls `YouTubeTranscriptApi.list_transcripts(...)` and
   `line['text']`. youtube-transcript-api 1.x removed the static `list_transcripts`
   (only the instance method `.list` exists) and its snippets are objects, not dicts.
   Pinning the library without fixing this would ship a known-broken route.
   `app/Services/ImportService.php:129` calls this route.
4. **Runtime-installed language models live in the user's storage volume and will
   break the Python 3.12 service.** `tools/tokenizer.py:600-632` runs
   `pip install --target=/var/www/html/storage/app/model <wheel>` with dependencies.
   Pip's `--target` installs the whole dependency tree, including spaCy and numpy, built
   for the interpreter that ran it. For Turkish it also forces `numpy<2.0.0`. All three
   Compose files put that directory on `PYTHONPATH` (`docker-compose.yml:80`,
   `docker-compose-dev.yml:91`, `docker-compose-dev-macos.yml:91`), ahead of
   site-packages. After the upgrade, an existing install would load Python-3.10 builds of
   numpy and thinc on Python 3.12. That would stop `import spacy` at
   `tools/tokenizer.py:7` for every language, not just the optional ones. It would also
   override the pinned spaCy with whatever version pip happened to resolve. The model URLs
   at `tools/tokenizer.py:579-587` still point at 3.7.0 wheels, which require spaCy < 3.8,
   so they would add a second spaCy to that directory.
5. **The optional languages work on Python 3.12 with the pinned set.** In a Python 3.12.13
   scratch environment with spaCy 3.8.21, thinc 10.0.0 and numpy 2.5.5, these all loaded
   and tokenized a sentence: ja, ko, ru, uk and zh `_core_*_sm` 3.8.0, spacy_thai 0.7.8 and
   tr_core_news_md at the pinned revision (only warning W094). uv rejects the Turkish wheel
   because its filename and metadata versions differ; pip 25.3 installs it. The extra
   dependencies these languages need (SudachiPy and its dictionary, pymorphy3 and its
   ru/uk dictionaries, spacy-pkuseg, pythainlp, ufal.udpipe, deplacy) take about 328 MB of
   site-packages. The model wheels themselves are 14–169 MB each and are pure-Python
   (`py3-none-any`).
6. **The resolved Python 3.12 lock** for the base service (`tools/requirements.in` draft)
   is in the stage evidence folder as `architect/tokenizer-probe.in` and
   `architect/tokenizer-probe-resolution-py312.txt`.
7. **MySQL history.** The production Compose file used `mysql:5.7.22` until 2024-02-17
   (`git log -S"image: mysql" -- docker-compose.yml`). Installs that began on 5.7 can
   therefore still have accounts using `mysql_native_password`, which 8.4 disables by
   default. Without the conversion in section 7.4, those accounts, including the root
   account the healthcheck uses, cannot log in after the upgrade.
8. **The application schema is safe for 8.4.** Migrations declare no foreign keys and no
   spatial columns or indexes (grep over `database/migrations`). The application calls
   none of the removed statements; its raw SQL is `DELETE FROM dict_*` and one
   `selectRaw` (`app/Services/DictionaryImportService.php:743-905`,
   `app/Services/GoalService.php:178`). The binary-collated word columns use
   `utf8mb4_bin` (`database/migrations/2021_11_21_192040_modify_encountered_words_table.php:21`).
   `chapters.processed_text` is binary `gzcompress` data (`app/Models/Chapter.php:38-40`),
   so the dump/restore checks must cover binary content.
9. **The backup client is MariaDB's.** `default-mysql-client` in the Debian-based
   `php:8.4-apache` image is the MariaDB client. `app/Services/BackupService.php:148-161` and `:174`
   run `mysqldump --no-tablespaces --ssl=0` with `MYSQL_PWD`. After the upgrade, backups
   therefore depend on a MariaDB dump client talking to MySQL 8.4. Only a rehearsal can
   prove that works.
10. **Local images.** `mysql:8.0` is present locally (8.0.46, which includes mysqlsh
    8.0.46). `mysql:8.4`, `python:3.12-slim-trixie`, `node:24-alpine` and `php:8.4-apache`
    are not, so explicit builds or pulls must fetch them. The host has Node v24.14.1,
    Docker 29.8.2, Compose v5.5.1, uv 0.11.2, Python 3.12.13 and `NODE_ENV=production`.

## 4. Options and trade-offs

### 4.1 Optional-language models (observation 4)

| Option | Cost | Risk |
| --- | --- | --- |
| A. **Chosen.** Install the optional languages' compiled dependencies in the image from the hashed lock. At runtime, install only the pure-Python model wheel with `--no-deps`, a pinned URL and a `#sha256=` fragment, into a directory keyed by Python and spaCy series. Ignore the old directory. | Image grows by about 330 MB. About 40 lines change in `tools/tokenizer.py`; the PHP contract is unchanged. | Users reinstall previously installed optional languages once after the upgrade. Books, chapters and vocabulary are untouched, and already processed chapters keep reading because `processed_text` is stored in MySQL. |
| B. Keep runtime dependency installs, using per-language hashed requirement files and `--no-deps`. | No image growth, but 7 generated lock files and runtime compiled-wheel installs into the user volume. | ABI drift returns on the next Python upgrade. |
| C. Bake all optional models into the image and remove runtime installs. | About 700 MB more image, and the PHP install flow (KanjiVG download, the "installable languages" UI) changes. | Larger change to UI semantics; this is UI work the lane excludes. |

Option A is the simplest of the three that makes every installed model reproducible. It
also keeps compiled code out of the user volume.

### 4.2 Other routine choices

- **Python base image:** `python:3.12-slim-trixie`. The official image ships pip and
  tzdata, every locked package has a cp312 manylinux wheel or a pure-Python sdist, and no
  compiler is needed. The alternative, `ubuntu:24.04` with system Python 3.12, needs
  `--break-system-packages` (PEP 668) and has no advantage. The Python image remains
  amd64-only, as in all three build workflows.
- **Pip version:** pin pip in the lock to the newest version that installs the Turkish
  wheel (25.3 was verified). The runtime installer uses `sys.executable -m pip`.
- **MySQL tag:** `mysql:8.4`, following the existing major.minor convention. Patch updates
  stay within the LTS line.
- **Node tag:** `node:24-alpine`, NodeSource `setup_24.x`, and CI `node-version: '24'`. The
  npm lock is unchanged; `npm ci` on lockfile v3 works with npm 11.
- **Cache `serializable_classes`:** add `'serializable_classes' => false` to
  `config/cache.php`. The application caches no PHP objects: the code has no `Cache::` or
  `cache()` calls, and the framework stores scalars for rate limits, mutexes and restart
  signals. This adopts the guide's hardening at no user-visible cost.
- **Session serialization:** no change. The config has no key, so the framework keeps
  `php`, and existing sessions stay valid across the upgrade, as the guide recommends for a
  seamless upgrade. Moving to `json` would log everyone out (see section 12).
- **CSRF middleware name:** no change. `config/sanctum.php:81` references
  `ValidateCsrfToken`. Laravel 13 keeps it as an alias, and Sanctum 4.x's own published
  config still uses it (`laravel/sanctum` 4.x `config/sanctum.php:84`).
- **mysql_native_password:** do not re-enable it globally. Document a pre-upgrade check and
  conversion, and rehearse both (sections 7.4 and 8.4).

## 5. Laravel 12 → 13 upgrade guide, item by item

The builder copies this table into `docs/upgrades/laravel13-mysql84-python312.md` and
updates it with the final evidence. Searches cover `app bootstrap config routes database
tests resources/views`.

| Guide item (impact) | Repository evidence | Handling |
| --- | --- | --- |
| Updating dependencies (High) | `composer.json:9` framework `^12.0`; `composer.json:13` tinker `^2.10`; `composer.json:29` phpunit `^11.5`; Boost and Pest not installed | framework `^13.0`, tinker `^3.0`, phpunit `^12.5`; Boost and Pest not applicable |
| Laravel installer | Not part of the build | Not applicable |
| Request forgery protection (High) | No `VerifyCsrfToken`, `withoutMiddleware` or custom CSRF class; `config/sanctum.php:81` uses the `ValidateCsrfToken` alias; Blade forms use `@csrf`; the SPA sends `X-CSRF-TOKEN` from `resources/views/layouts/app.blade.php:18` | No code change. The origin check is additive (section 2). The runtime smoke covers token-only POSTs (curl, no `Sec-Fetch-Site`) and browser POSTs (`same-origin`). |
| Cache `serializable_classes` (Medium) | `config/cache.php` has no key; no `Cache::`/`cache()` calls in `app` or `routes` | Add `'serializable_classes' => false` and a feature test (section 7.1) |
| `upsert` with MySQL (Medium) | No `upsert(` calls | Not applicable |
| Cache prefixes and session cookie names (Low) | Explicit underscore forms: `config/cache.php:106`, `config/database.php:147`, `config/session.php:130-132`; Horizon prefix `config/horizon.php:57` | No change; names stay stable |
| `Store`/`Repository` `touch` (Very low) | No custom cache store | Not applicable |
| `Container::call` nullable defaults (Low) | Command and job `handle` signatures have no nullable class defaults (`app/Console/Commands/CreateBackup.php:27`, `app/Jobs/ProcessChapter.php:57`) | Not applicable |
| `Dispatcher`/`ResponseFactory`/`MustVerifyEmail`/`Queue` contract additions (Very low) | No custom implementations; `app/Http/Middleware/EnsureEmailIsVerified.php:6` only checks `instanceof` | Not applicable |
| MySQL `DELETE` with `JOIN`/`ORDER BY`/`LIMIT` (Low) | No joined deletes (`join(` has no hits) | Not applicable |
| Model booting and nested instantiation (Very low) | No model `boot*` methods | Not applicable |
| Polymorphic pivot table names (Low) | No `morphToMany`/`morphedByMany`/`->using(` | Not applicable |
| Collection serialization restores eager loads (Low) | `ProcessChapter` holds only scalar ids (`app/Jobs/ProcessChapter.php:32-41`) | Not applicable |
| HTTP client `throw`/`throwIf` signatures (Very low) | No custom response classes | Not applicable |
| Password reset subject, queued notifications (Very low) | No password-reset notification assertions or queued notifications | Not applicable |
| `JobAttempted`, `QueueBusy` (Low) | No listeners | Not applicable |
| Domain route precedence (Low) | No domain routes | Not applicable |
| Session `serialization` (Low) | No key in `config/session.php`, so the framework fallback is `php` | Keep `php`; sessions survive the upgrade (section 4.2) |
| `withScheduling` timing (Very low) | Uses `routes/console.php:6` `Schedule::command`, not `withScheduling` | Not applicable |
| Manager `extend` binding (Low) | No `->extend(` | Not applicable |
| `Str` factories reset between tests (Low) | No `Str::create*Using` in tests | Not applicable |
| `Js::from` unicode (Very low) | No `Js::from`/`@js` | Not applicable |
| Symfony PHP 8.5 polyfill `array_first`/`array_last` (Low) | No definitions or calls | Not applicable |
| Pagination Bootstrap view names (Low) | `app/Services/ChapterService.php:51` returns JSON; no pagination views | Not applicable |
| Global scope removal in nested `where` (Low) | No `withoutGlobalScope` | Not applicable |
| Skeleton diff (`laravel/laravel` 12.x...13.x) | Configs are application-owned | Review the compare view; adopt only `serializable_classes`; record other differences as not adopted |
| PHPUnit 12 (via dependency item) | No doc-comment metadata, `withConsecutive`, `addMethods` or `iniSet` in `tests` (grep had no hits); `phpunit.xml` uses the vendor schema | Run the full suite; treat any PHPUnit deprecation or warning as a defect |

## 6. MySQL 8.4 changes reviewed against this repository

| 8.4 change | Repository impact | Handling |
| --- | --- | --- |
| `mysql_native_password` disabled | Accounts created on 5.7 keep it (observation 7). Accounts created by the 8.0 image use `caching_sha2_password`. | Pre-upgrade check and conversion (7.4); rehearsed (8.4, step R3) |
| `restrict_fk_on_non_standard_key` | No foreign keys | Full PHPUnit runs every migration on a fresh 8.4 database |
| Spatial index advice | None | Not applicable |
| `mysqlpump`, `mysql_upgrade`, `SHOW MASTER STATUS`, `FLUSH HOSTS` removed | Not used; backups use `mysqldump` or `mariadb-dump` | Rehearse the application backup against 8.4 (R5) |
| Changed InnoDB and temptable defaults | No server tuning in Compose except the general log | Accept the defaults; the Compose `command` stays valid |
| Weak TLS ciphers rejected | The backup uses `--ssl=0`; the application uses the PDO defaults | Covered by the rehearsal backup and login |

## 7. Ordered implementation steps (builder)

Edit, stage and commit in the pipeline worktree only. Build, test and probe in scratch
exports (`git worktree add --detach "$TMPDIR/head" HEAD`). Commit in this order, keeping
one commit per step where practical.

### 7.1 Composer, Laravel 13 and the configuration item

1. `composer.json`: `laravel/framework` to `^13.0`, `laravel/tinker` to `^3.0`,
   `predis/predis` to `^3.8.1`, and `phpunit/phpunit` (require-dev) to `^12.5`. Keep
   `config.platform.php` at `8.4.0` and `php` at `^8.4`.
2. Update the lock in the dev image (PHP 8.4), limited to the named packages and their
   dependency trees:
   `composer update laravel/framework laravel/tinker phpunit/phpunit predis/predis --with-all-dependencies --no-interaction --no-scripts`
   Then run `composer validate --strict` and `composer audit --locked` (must report no
   advisories). Confirm that no locked package carries an `abandoned` flag:
   `php -r '$l=json_decode(file_get_contents("composer.lock"),true);foreach(array_merge($l["packages"],$l["packages-dev"]) as $p) if(!empty($p["abandoned"])) echo $p["name"],"\n";'`
   must print nothing.
3. `config/cache.php`: add `'serializable_classes' => false,`.
4. Add `tests/Feature/CacheSerializationTest.php`. Through `Cache::store('file')` (with a
   test-local directory), it asserts that an array round-trips unchanged and that a stored
   `stdClass` instance does **not** come back as a `stdClass` (Laravel 13 returns an
   incomplete class or null). Delete the config line in a scratch copy and confirm the
   object assertion fails, then restore it.
5. Leave `config/session.php`, `config/sanctum.php` and `bootstrap/app.php` unchanged.

### 7.2 Node 24

1. `docker/PhpDockerfile:1`: `FROM node:24-alpine AS node_build`.
2. `docker/PhpDockerfileDev:3`: `https://deb.nodesource.com/setup_24.x`.
3. `.github/workflows/ci.yml:66`: `node-version: '24'`.
4. `package.json` and `package-lock.json` stay unchanged. After `npm ci --include=dev` on
   Node 24, `git diff --exit-code package-lock.json` must pass.

### 7.3 Python 3.12 tokenizer

1. Add `tools/requirements.in`. Start from `architect/tokenizer-probe.in` in the stage
   evidence folder. It lists `spacy==3.8.21`, `bottle`, `lxml`, `lxml_html_clean`,
   `youtube-transcript-api`, `ebooklib`, `pykakasi`, `pinyin`, `pysub-parser`,
   `newspaper3k` and `setuptools`. It also lists the 20 bundled models as
   `name @ https://github.com/explosion/spacy-models/releases/download/<name>-3.8.0/<name>-3.8.0-py3-none-any.whl`
   for `de nb es nl fi fr it sv el ca hr da lt mk pl pt ro sl` (`*_core_news_sm`),
   `en_core_web_sm` and `xx_ent_wiki_sm`. Finally it lists the optional-language
   dependencies `sudachipy`, `sudachidict-core`, `pymorphy3`, `pymorphy3-dicts-ru`,
   `pymorphy3-dicts-uk`, `spacy-pkuseg`, `pythainlp`, `ufal.udpipe`, `deplacy` and
   `tzdata`, plus `pip==<verified>`.
2. Generate the lock:
   `uv pip compile tools/requirements.in --python-version 3.12 --python-platform x86_64-manylinux_2_28 --generate-hashes -o tools/requirements.txt`.
   If uv omits `pip` or a URL hash, add it by hand from PyPI or `sha256sum` and record that
   in the evidence. Expected pins include spacy 3.8.21, thinc 10.0.0, numpy 2.5.5 and
   youtube-transcript-api 1.2.6 (see the probe resolution).
3. `docker/PythonDockerfile` and `docker/PythonDockerfileDev` get identical install layers:
   - `FROM python:3.12-slim-trixie`
   - `ENV PIP_DISABLE_PIP_VERSION_CHECK=1 PYTHONDONTWRITEBYTECODE=1`
   - `WORKDIR /app`
   - `RUN groupadd --gid 1000 laravel && useradd --uid 1000 --gid laravel --create-home --shell /bin/sh laravel`
   - `COPY tools/requirements.txt /tmp/requirements.txt`
   - `RUN pip install --no-cache-dir --require-hashes -r /tmp/requirements.txt && rm /tmp/requirements.txt`
   - `USER laravel`
   - The production file additionally has `COPY ./tools /app`.
   - `CMD ["python3", "/app/tokenizer.py"]` replaces the current no-op `CMD`. Compose still
     sets `command`.

   Check that `.dockerignore` does not exclude `tools/requirements.txt`.
4. `tools/tokenizer.py`:
   - Before any third-party import, add a path guard. It removes every `sys.path` entry
     inside `/var/www/html/storage/app/model` and defines
     `MODEL_DIR = /var/www/html/storage/app/model/py<major>.<minor>-spacy<major>.<minor>`.
     The spaCy series comes from `importlib.metadata.version("spacy")`, read after the
     filtering. The guard **appends** `MODEL_DIR` to `sys.path`, so installed wheels can
     never shadow image packages. It then logs one line naming any optional languages
     found in the legacy directory (dist-info names), with the instruction to reinstall
     them.
   - Model table: language → (pinned URL, sha256). Japanese, Korean, Russian, Ukrainian
     and Chinese use the 3.8.0 wheels. Turkish uses
     `https://huggingface.co/turkish-nlp-suite/tr_core_news_md/resolve/51bc54edc1a83aec3c3dd05218ac46541c44f42c/tr_core_news_md-1.0-py3-none-any.whl`.
     Thai uses the PyPI wheel of `spacy-thai==0.7.8`.
   - `/models/install` runs
     `[sys.executable, "-m", "pip", "install", "--no-deps", "--no-cache-dir", "--upgrade", "--target", MODEL_DIR, f"{url}#sha256={sha}"]`
     with `PYTHONPATH` removed from the child environment. Drop the separate `tzdata` and
     `numpy<2.0.0` installs.
   - `/models/list` runs `[sys.executable, "-m", "pip", "list", "--path", MODEL_DIR, "--format=json"]`
     (an empty list when the directory is missing) and compares canonicalized names
     (lowercase, `_` → `-`) against the table.
   - `/models/remove` keeps deleting the whole `/var/www/html/storage/app/model` root,
     including the legacy contents.
   - YouTube route (`tools/tokenizer.py:520-541`): use
     `YouTubeTranscriptApi().list(videoId)` and `snippet.text`. Keep catching
     `TranscriptsDisabled`.
   - The PHP side (`app/Services/LanguageService.php`) and the HTTP contract stay
     unchanged.
5. Remove `PYTHONPATH` from the `python` service in `docker-compose.yml`,
   `docker-compose-dev.yml` and `docker-compose-dev-macos.yml`; the tokenizer now owns the
   path. Existing user Compose files that still set it are neutralized by the guard.

### 7.4 MySQL 8.4

1. `docker-compose.yml:36`, `docker-compose-dev.yml:41`, `docker-compose-dev-macos.yml:41`
   and `.github/workflows/ci.yml:20` change to `image: mysql:8.4`. The healthchecks and the
   `command` flags stay as they are.
2. Operator-facing upgrade steps go in the new upgrade document and in
   `DOCKER_UPDATE_CHECKLIST.md`:
   1. Create a backup: use the application's own backup (`php artisan app:create-backup`
      in the webserver container, output in `storage/backup`) **and** copy the stopped
      `./database` directory.
   2. On 8.0, run
      `SELECT user, host, plugin FROM mysql.user WHERE plugin = 'mysql_native_password';`
      and convert each listed account with
      `ALTER USER '<user>'@'<host>' IDENTIFIED WITH caching_sha2_password BY '<its current password>';`
      (application and root passwords come from the install's `.env`).
   3. Run `docker compose stop` (a normal fast shutdown is supported).
   4. Change the image to `mysql:8.4` (or pull the new Compose file) and run
      `docker compose up -d`.
   5. Check `docker compose logs mysql` for the upgrade completion line and the absence of
      `[ERROR]`, then run the existing checklist (login, books, vocabulary, reviews,
      backups).
   6. Reinstall the optional languages that were installed before, in the admin language
      settings.
   7. Rollback: 8.4 cannot be downgraded in place. Restore the pre-upgrade `./database`
      copy, or load the pre-upgrade dump into a fresh 8.0 data directory.
   8. Vendor recovery path, documented but not rehearsed: if an account was missed, start
      8.4 once with `--mysql-native-password=ON`, convert it, and restart without the flag.

### 7.5 Documentation

- New `docs/upgrades/laravel13-mysql84-python312.md`, in the style of
  `docs/upgrades/php84-laravel12.md`: version table, the section 5 table with final
  evidence, the MySQL procedure from 7.4, the optional-language note and the verification
  summary. All references are repository-relative; external evidence is called "the stage
  evidence folder".
- Factual line edits only: `docker/README.md:16,28,60` (Python base, MySQL 8.4),
  `CODEBASE_ENTRYPOINT.md:10` (Python 3.12), and `DOCKER_UPDATE_CHECKLIST.md` (MySQL step).

## 8. Verification plan (builder records every run)

Evidence lives in the stage evidence folder under `builder/`. For each run the ledger
records UTC start and end, revision, command, exit code, image IDs and digests, container,
volume and network IDs, and the cleanup result. Run heavy checks one at a time through the
stage's gate-slot wrapper. Generated database passwords stay in scratch and are redacted
from the evidence.

Run prefix: `RUN=lc-ebe1708e-$(date -u +%Y%m%dT%H%M%SZ)-$(openssl rand -hex 3)`. Name
every container, volume, network and image tag with `$RUN`. Before each `docker run`,
check `docker image inspect <image>`. Pull `mysql:8.4` explicitly
(`docker pull mysql:8.4`, record the digest and size). Python, Node and PHP base images
are fetched by the explicit builds. Containers get `--memory 1g` (MySQL) or `--memory 2g`
(PHP, Python). Clean up only the recorded IDs (`docker rm -f <id>`,
`docker volume rm <name>`, `docker network rm <id>`, `docker image rm <tag>`), then confirm
that `docker ps -a --filter name=$RUN` and `docker volume ls --filter name=$RUN` are empty.
Never use the shared Compose names or ports, existing `./database` or `./storage`
directories, or any existing volume.

### 8.1 Static and dependency checks (final head)

| Check | Command | Pass |
| --- | --- | --- |
| Composer | `composer validate --strict`; `composer audit --locked`; abandoned-flag script (7.1) | valid; no advisories; no abandoned packages |
| Platform | `composer check-platform-reqs` in the production image | all OK on PHP 8.4 |
| npm audits (triage only) | `npm audit --include=dev`, `npm audit --omit=dev` | Findings listed with an owner; no npm changes in this lane |
| Python lock | `pip install --require-hashes --dry-run -r tools/requirements.txt` in the built image; `uvx pip-audit -r tools/requirements.txt --require-hashes` | resolves; findings triaged |
| Whitespace | `git diff --check dce0343...HEAD` | clean |
| Migration audit | `npm run audit:migration:review` | same result as base, or new items explained |
| Stale surfaces | `git grep -nE "mysql:8\.0\|ubuntu:22\.04\|node:20\|setup_20\|node-version: '20" -- ':!docs/upgrades/php84-laravel12.md' ':!docs/assessment'` | no hits |

### 8.2 Images

1. `docker build -f docker/PhpDockerfile -t $RUN-web "$TMPDIR/head"`
2. `docker build -f docker/PhpDockerfileDev -t $RUN-web-dev "$TMPDIR/head"`
3. `docker build -f docker/PythonDockerfile -t $RUN-py "$TMPDIR/head"`
4. `docker build -f docker/PythonDockerfileDev -t $RUN-py-dev "$TMPDIR/head"`
5. `docker run --rm $RUN-py python -m pip check`; `python --version` must report 3.12.x;
   `pip list --format=json` must match `tools/requirements.txt` exactly.
6. Record image sizes next to the published images (1.24 GB Python, 742 MB web).
7. `docker run --rm --entrypoint node $RUN-web-dev --version` and the build-stage log
   must report v24.

### 8.3 Tokenization and model coverage (owner: builder)

Write `cov.py` (evidence only, not committed). It posts to `http://127.0.0.1:8678/tokenizer`
for every language `getTokenizerDoc` handles. That covers the 20 bundled models;
`welsh`, `czech` and `latin` through `xx_ent_wiki_sm`; and the 7 optional languages.
It uses fixed sentences that include accents, case pairs, CJK, Cyrillic, Thai and emoji,
and writes `{language: tokens}` JSON.

1. **Old against new, bundled languages:**
   `docker run -d --network none --name $RUN-pyold <published tokenizer image> python3 /app/tokenizer.py`
   and the same with `$RUN-py`. Run `docker exec -i <id> python3 - < cov.py` in both.
   Every language must return a non-empty list with word, lemma and POS fields. Diff the
   outputs; every difference must be listed and judged (identical model versions 3.8.0
   are expected to match).
2. **Optional languages:** start `$RUN-py` on a run network with egress and a scratch
   storage mount, then call `/models/install` for Japanese, Korean, Russian, Ukrainian,
   Chinese, Turkish and Thai. `/models/list` must return all 7. Restart the container with
   `--network none` on the same mount and run `cov.py` for the 7 optional languages. Each
   must tokenize with no network access, which proves nothing downloads at load time
   (spacy_thai/UDPipe, Sudachi). Then `/models/remove` must empty the directory and
   `/models/list` must return `[]`.
3. **Legacy volume:** create a legacy directory by running `/models/install` for Japanese
   and Turkish on the **old** published image, with a scratch mount at
   `storage/app/model`. Start `$RUN-py` on that mount with
   `PYTHONPATH=/var/www/html/storage/app/model`, as the old Compose files set it. The
   service must start, `cov.py` must pass for all bundled languages, `/models/list` must
   return `[]`, and the log must name Japanese and Turkish. Reinstalling both through
   `/models/install` must then make them tokenize. Repeat once with the guard removed in a
   scratch copy: the service must fail to start. This mutation run proves the guard is
   what makes the check pass.
4. **Other routes:** `/tokenizer/subtitle`, `/tokenizer/import-text`,
   `/tokenizer/import-book` (a small generated EPUB in scratch),
   `/tokenizer/get-subtitle-file-content` (a generated `.srt`) and
   `/tokenizer/get-website-text` against a `python -m http.server` fixture on the run
   network. Check the YouTube route offline: a scratch-only shim replaces
   `YouTubeTranscriptApi.list` with a stub returning objects that have `.language`,
   `.language_code` and `.fetch()` yielding objects with `.text`, and the route must return
   the expected JSON. Live YouTube is out of scope (network and terms dependent); record
   that as a note.

### 8.4 MySQL backup, restore and upgrade rehearsals (owner: builder)

All rehearsals use only new `$RUN` volumes and a `$RUN-net` network. Database name
`linguacafe`, with generated passwords. The MySQL command matches production Compose
(`mysqld --general-log=1 --general-log-file=/var/lib/mysql/general-log.log`).

- **R0, base image:** `git worktree add --detach "$TMPDIR/base" dce0343`, then
  `docker build -f docker/PhpDockerfile -t $RUN-web-base "$TMPDIR/base"`.
- **R1, base schema and fixtures on 8.0:** create volume `$RUN-inplace` and start
  `$RUN-my80` from `mysql:8.0`. Run `$RUN-web-base` once with
  `APP_KEY=<generated> DB_HOST=$RUN-my80 ...` and `true` as the command; its entrypoint
  runs `migrate --force` and `db:seed --force`. Load fixtures with
  `php artisan tinker --execute "$(cat fixtures.php)"` (scratch script, kept in the
  evidence). The fixtures include:
  - two users (admin and learner) with known bcrypt passwords and UUIDs;
  - three books in two languages;
  - four chapters with `raw_text` and `processed_text` set through
    `Chapter::setProcessedText`, using words with `Casa`/`casa`, `niño`, `東京`, Cyrillic
    and emoji;
  - `encountered_words` with case-distinct rows under `utf8mb4_bin`;
  - phrases;
  - settings, goals, goal achievements and daily achievements;
  - one Sanctum `personal_access_tokens` row;
  - one `queue_stats_chapter_processing` row, one `jobs` row and one `failed_jobs` row;
  - a `deepl_caches` row and a `media_player_caches` row;
  - an extra account `legacy_app` created `IDENTIFIED WITH mysql_native_password`.

  Then run `$RUN-web-base` once more, to prove that a boot does not change data.
- **Manifest (run identically for every comparison):** from a `mysql:8.4` client
  container, and for each table in `information_schema.tables` of `linguacafe`:
  - the row count;
  - `sha256` of `mysql --batch -N -e "SELECT * FROM \`t\`" | LC_ALL=C sort` (batch mode
    escapes binary bytes);
  - `sha256` of `SHOW CREATE TABLE` with `AUTO_INCREMENT=n` removed;
  - plus `SELECT COUNT(*), SUM(CRC32(processed_text)) FROM chapters`, the `migrations`
    table contents, and `SELECT user, host, plugin FROM mysql.user`.

  Save as `M0`.
- **R2, backups on 8.0:**
  - `B0`: the application backup, from `docker run ... $RUN-web-base php artisan app:create-backup`
    (file in scratch `storage/backup`).
  - `D0`: `docker exec $RUN-my80 mysqldump --single-transaction --routines --events --triggers --hex-blob --set-gtid-purged=OFF -uroot linguacafe`,
    with the password supplied through `MYSQL_PWD`.

  Record both sizes and `sha256` values.
- **R3, pre-upgrade check:** run
  `docker run --rm --network $RUN-net mysql:8.4 mysqlsh --uri root@$RUN-my80:3306 -- util check-for-server-upgrade --target-version=<8.4.x from the pulled image> --output-format=JSON`.
  Expect no errors; the warnings must include `legacy_app` using `mysql_native_password`.
  Apply the documented `ALTER USER` conversion (7.4, step 2) and rerun: that warning must
  be gone.
- **R4, in-place upgrade:** `docker stop -t 120 $RUN-my80` (default fast shutdown,
  matching what users do), then start `$RUN-my84` from `mysql:8.4` on `$RUN-inplace`.
  - Wait until healthy. The log must show the server upgrade from 8.0.46 to 8.4.x
    completing, with no `[ERROR]`.
  - `M1` must equal `M0` for counts and contents. List schema-hash differences and explain
    each one, or there must be none.
  - Every account's plugin must be `caching_sha2_password`, and `legacy_app`, root and the
    application user must all authenticate.
- **R5, application on the upgraded database:** run `$RUN-web` (Laravel 13) against
  `$RUN-my84`.
  - The entrypoint `migrate --force` must print "Nothing to migrate", and
    `php artisan migrate:status` must show every migration as Ran.
  - The manifest after boot must equal `M0`.
  - Fixture-user login smoke (8.5, S2) and reader smoke (S3, existing chapter).
  - `php artisan app:create-backup` must succeed against 8.4 (`B1`, produced by the image's
    MariaDB dump client).
- **R6, independent restore:**
  - Fresh volume `$RUN-restore84` on `mysql:8.4`: restore `B0` with
    `docker exec -i <id> mysql -uroot linguacafe < B0.sql`. The manifest must equal `M0`.
    Then `$RUN-web` must boot with "Nothing to migrate" and the fixture user must log in.
  - Repeat on another fresh 8.4 volume with `B1`. The manifest must equal `M0`.
- **R7, rollback:** fresh volume `$RUN-rollback80` on `mysql:8.0`: restore `B0`, and
  separately `B1`, into fresh databases. Both manifests must equal `M0`. This proves the
  documented rollback path, given that in-place downgrade is unsupported. `$RUN-web-base`
  must boot and log in against the `B0` restore.
- **Fresh install on 8.4:** this is covered by the full PHPUnit suite (8.6) and by the
  runtime smoke stack (8.5).

Rerun R1–R7 completely after any later change to `composer.lock`, configuration,
migrations, Dockerfiles, Compose files, `BackupService` or the MySQL tag. Record each rerun
with its revision.

### 8.5 Runtime smoke of the production and development stacks (owner: builder)

Use a scratch export of the final head with an override file `compose.rehearsal.yml` that:

- sets `container_name: !reset null` on every service;
- binds published ports to `127.0.0.1::<container port>` via `ports: !override` for the
  webserver (80, 6001), and sets `ports: !reset []` for redis;
- mounts only the scratch `./storage`, `./database` and `./cache`, with
  `volumes: !override` dropping the two `docker/supervisor-*.conf` mounts, which are absent
  from the repository;
- sets `DB_HOST=mysql`, `REDIS_HOST=redis`, `PYTHON_CONTAINER_NAME=python`,
  `QUEUE_CONNECTION=redis`, a generated `APP_KEY`, generated passwords, and the REVERB
  variables from `.env` keys.

Start it with `docker compose -p $RUN -f docker-compose.yml -f compose.rehearsal.yml up -d`,
using images `$RUN-web` and `$RUN-py`, and read the assigned ports back with
`docker compose port`.

- **S1, boot:** `curl -fsS http://127.0.0.1:<port>/up` returns 200; `php artisan horizon:status`
  reports running; the supervisord log shows Horizon, Reverb and Apache running.
- **S2, login and session integrity:** create a user with tinker. Do a token-path login
  with curl and cookie jar A (GET `/login`, POST `/login` with `_token`); then GET `/`
  returns 200 with the app shell. Log in again with jar B: B works and A is rejected
  (`logoutOtherDevices`). A wrong password is denied. A headless Chromium login (the local
  Playwright browser) checks the `Sec-Fetch-Site: same-origin` path, with a screenshot.
- **S3, import, queue, tokenizer and processed chapter:** POST `/import` with
  `importType=text`, a Spanish text, a book name and a chapter name. Within 120 s the chapter
  reaches status processed, polled through POST `/chapters` or SQL. Then POST
  `/chapters/get/reader` returns 200 with words containing the expected lemmas. As admin,
  install Ukrainian and Turkish through POST `/languages/install`, then import one text in
  each; both must process.
- **S4, Reverb:** a Node 24 script (global `WebSocket`) connects to
  `ws://127.0.0.1:<6001 port>/app/<REVERB_APP_KEY>?protocol=7&client=js&version=8.4.0` and
  must receive `pusher:connection_established`. POST `/broadcasting/auth` with the session
  cookie, the CSRF token, the `socket_id` and
  `private-chapter-status-update.<user uuid>`; the script then subscribes and must receive
  `pusher_internal:subscription_succeeded`. During a new S3 import it must receive the
  `ChapterStateUpdatedEvent` message.
- **S5, backup:** `php artisan app:create-backup` succeeds; the file is non-empty.
- **Development stack:** the same override pattern on `docker-compose-dev.yml` with
  `$RUN-web-dev` and `$RUN-py-dev`. Check boot, `/up`, the S2 login, and one S3 import. The
  development entrypoint runs `composer install` and `npm install` in the scratch export.

### 8.6 Full project checks on the final head

Run these in the scratch export. The order follows `.github/workflows/ci.yml`.

1. `docker run -d --name $RUN-mytest --network $RUN-net -e MYSQL_DATABASE=linguacafe_test ... mysql:8.4`
2. In `$RUN-web-dev` on `$RUN-net`, with the CI environment block (ci.yml:34-49,
   `DB_HOST=$RUN-mytest`): `composer install --no-interaction --prefer-dist`, then
   `./vendor/bin/phpunit`. Pass means 0 failures, 0 errors and no new warnings or
   deprecations against the base run. Expected test count: 97 methods on base, plus the new
   test.
3. On the host with Node 24: `npm ci --include=dev`, then
   `NODE_ENV=production npm run production`, then `test -s public/build/manifest.json`.
   The manifest must exist before PHPUnit, as in CI; build it first and mount it.
4. `NODE_ENV=test npm run test:frontend`
5. `npm run check:migration`, `npm run check:css`,
   `node scripts/check-dark-theme-contrast.js`, `npm run audit:migration:review`
6. `git diff --check dce0343...HEAD`
7. The section 8.1 Composer checks.

## 9. Acceptance criteria and owners

| Criterion | Evidence | Owner |
| --- | --- | --- |
| Laravel 13 with compatible, supported first-party/backend packages; consistent lock and platform; no advisories or abandoned packages | 7.1, 8.1 | Builder; checked by reviewer |
| Every applicable guide item documented with evidence and handled | Section 5 table in `docs/upgrades/laravel13-mysql84-python312.md` | Builder; checked by reviewer |
| Python 3.12 image with a reproducible, hashed spaCy and model lock; every installed model pinned (20 bundled, 7 optional) | 7.3, 8.2, 8.3 | Builder |
| Tokenization coverage: all languages, optional installs, legacy volume, other routes | 8.3 | Builder |
| MySQL 8.4 in production, development, macOS development and CI surfaces | 7.4, 8.1 stale-surface grep | Builder |
| Node 24 in builder, development image and CI | 7.2, 8.2 | Builder |
| Backup/restore and 8.0→8.4 upgrade rehearsals on disposable resources only, with counts and content preserved and the application migration behaviour verified | 8.4 R0–R7 | Builder; reruns after relevant changes |
| Production and development images built; boot, login/session, reader, tokenizer→queue/Horizon→processed chapter, Reverb handshake | 8.5 | Builder |
| Full project checks on the final head | 8.6 | Builder |
| Diff and integration review (3 rounds) | Review stages | Reviewer |
| Pull request publication | Controller | Controller |
| Production MySQL migration, image publication, deployment | Separate release step, not a prerequisite for this lane | Release owner |

No criterion needs operator input.

## 10. Risks and mitigations

| Risk | Mitigation |
| --- | --- |
| Stale model directory in user volumes breaks the tokenizer | Path guard and versioned directory (7.3); legacy-volume test and mutation run (8.3.3) |
| Accounts created on 5.7 cannot log in to 8.4 | Pre-upgrade check and conversion (7.4); R3 rehearsal; vendor recovery flag documented |
| MariaDB dump client against MySQL 8.4 | R5 creates `B1` on 8.4; R6/R7 restore it |
| Binary `processed_text` corrupted by dump/restore | Manifest hashes and `CRC32` over `processed_text` in R4–R7 |
| spaCy 3.8.21 / thinc 10 tokenization drift | Old-versus-new diff (8.3.1) |
| Turkish wheel metadata mismatch with future pip | pip pinned to a verified version; Turkish install in 8.3.2 and S3 |
| Image size growth (about 330 MB) | Accepted trade-off (4.1); measured in 8.2 |
| Users skip reinstalling optional languages | Startup log line and upgrade-document step; reading existing chapters is unaffected |

## 11. Notes (non-blocking, outside this lane)

- `docker-compose.yml:17-18` and `docker-compose-dev.yml:20-21` mount
  `docker/supervisor-horizon.conf` and `docker/supervisor-websockets.conf`, which do not
  exist in the repository. Supervisord uses `config/supervisord.conf`, so these are dead
  mounts. The smoke override drops them; fixing the files is not part of this lane.
- `docker-compose.yml:53` enables the MySQL general query log in production, which grows
  the data directory without limit. This is pre-existing and not changed here.
- The Laravel HTTP client's default 30-second timeout can cut off a large model install
  (`app/Services/LanguageService.php:72`). This is pre-existing; option A shortens installs
  to a model download only.
- The 8.4 manual's container-upgrade page now describes a newer LTS series. The operator
  chose 8.4, which is supported until 2032-04-30 (section 2).

## 12. Deferred — not currently justified

- Session serialization `json`: it would invalidate every active session; reconsider in a
  later security pass.
- Replacing `newspaper3k` (last release 2018) with `newspaper4k`: it works on Python 3.12
  in the resolved lock, and a replacement changes extraction behaviour.
- Removing the unused `laravel/breeze` development dependency: it supports Laravel 13 and
  is not abandoned.
- Renaming `ValidateCsrfToken` in `config/sanctum.php`: it is aligned with Sanctum
  upstream and remains supported as an alias.
- A committed MySQL rehearsal script or Python test suite: the rehearsal lives in the stage
  evidence folder; `CONTRIBUTING.md` sets no Python test tooling.
- Re-enabling `mysql_native_password` in Compose.
- Baking optional models into the image (option C).
- Multi-process tokenizer WSGI server, Horizon worker tuning and other performance items:
  these belong to the separate performance work.
- Python and MySQL arm64 images.
- Moving to the next MySQL LTS series.
- Automatic reinstall of legacy optional languages at startup.
