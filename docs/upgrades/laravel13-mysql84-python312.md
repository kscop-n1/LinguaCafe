# Laravel 13, MySQL 8.4 and Python 3.12 upgrade

This is an in-place upgrade retaining PHP 8.4 and Vue 3. Deployment and production
database migration belong to the release owner. Do not start the new MySQL image
against an installation until the backup and account checks below are complete.

| Surface | Version contract |
| --- | --- |
| PHP | 8.4; Composer resolves against 8.4.0 |
| Laravel / Tinker / PHPUnit | 13 / 3 / 12.5, exact versions in `composer.lock` |
| Predis | At least 3.8.1, fixing the advisory affecting 3.8.0 |
| MySQL | 8.4 LTS in all Compose variants and CI |
| Node | 24 in production builder, development image and CI |
| Python / spaCy | 3.12 / 3.8.21; transitive dependencies and bundled models hashed in `tools/requirements.txt` |

## Upstream review

Rechecked on 2026-12-16 against the official [Laravel upgrade guide](https://laravel.com/php/docs/13.x/upgrade),
[release policy](https://laravel.com/php/docs/13.x/releases),
[MySQL upgrade paths](https://dev.mysql.com/doc/refman/8.4/en/upgrade-paths.html),
[downgrade restrictions](https://dev.mysql.com/doc/refman/8.4/en/downgrading.html),
[Python support table](https://devguide.python.org/versions/),
[spaCy metadata](https://pypi.org/pypi/spacy/3.8.21/json),
[model compatibility](https://github.com/explosion/spacy-models/blob/master/compatibility.json)
and [Node release schedule](https://github.com/nodejs/Release/blob/main/schedule.json).
Laravel 13 supports PHP 8.4. Node 24 is supported through April 2028 and Python
3.12 through October 2028. MySQL supports upgrading 8.0 directly to 8.4; an
in-place downgrade is unsupported. The official [Oracle lifetime support table](https://www.oracle.com/assets/lsp-tech-chart-069290.pdf) lists MySQL 8.4 Premier Support through April 2029 and Extended Support through April 2032.

### Laravel 12 to 13 guide inventory

The following searches were repeated over application, configuration, routes,
migrations, tests and Blade views. No database migration is added.

| Guide item (impact) | Evidence from the pre-upgrade baseline | Handling |
| --- | --- | --- |
| Updating dependencies (High) | `composer.json:9` framework `^12.0`; `composer.json:13` tinker `^2.10`; `composer.json:29` phpunit `^11.5`; Boost and Pest not installed | framework `^13.0`, tinker `^3.0`, phpunit `^12.5`; Boost and Pest not applicable |
| Laravel installer | Not part of the build | Not applicable |
| Request forgery protection (High) | No `VerifyCsrfToken`, `withoutMiddleware` or custom CSRF class; `config/sanctum.php:81` uses the `ValidateCsrfToken` alias; Blade forms use `@csrf`; the SPA sends `X-CSRF-TOKEN` from `resources/views/layouts/app.blade.php:18` | No code change. The origin check is additive (official middleware source). The runtime smoke covers token-only POSTs (curl, no `Sec-Fetch-Site`) and browser POSTs (`same-origin`). |
| Cache `serializable_classes` (Medium) | `config/cache.php` has no key; no `Cache::`/`cache()` calls in `app` or `routes` | `config/cache.php` sets `serializable_classes` to false; `tests/Feature/CacheSerializationTest.php` verifies the real file store |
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
| Session `serialization` (Low) | No key in `config/session.php`, so the framework fallback is `php` | Keep `php`; sessions survive the upgrade (framework default) |
| `withScheduling` timing (Very low) | Uses `routes/console.php:6` `Schedule::command`, not `withScheduling` | Not applicable |
| Manager `extend` binding (Low) | No `->extend(` | Not applicable |
| `Str` factories reset between tests (Low) | No `Str::create*Using` in tests | Not applicable |
| `Js::from` unicode (Very low) | No `Js::from`/`@js` | Not applicable |
| Symfony PHP 8.5 polyfill `array_first`/`array_last` (Low) | No definitions or calls | Not applicable |
| Pagination Bootstrap view names (Low) | `app/Services/ChapterService.php:51` returns JSON; no pagination views | Not applicable |
| Global scope removal in nested `where` (Low) | No `withoutGlobalScope` | Not applicable |
| Skeleton diff (`laravel/laravel` 12.x...13.x) | Configs are application-owned | Adopt only `serializable_classes`; retain existing app bootstrap, session serialization, provider wiring and paths instead of replacing the skeleton |
| PHPUnit 12 (via dependency item) | No doc-comment metadata, `withConsecutive`, `addMethods` or `iniSet` in `tests` (grep had no hits); `phpunit.xml` uses the vendor schema | Run the full suite; treat any PHPUnit deprecation or warning as a defect |


The resolved lock also moves Guzzle/PSR-7/Promises to 8/3/3, Brick Math to 1,
while retaining the Symfony components on 7.4 LTS. Their installed upgrade
notes and all application consumers were reviewed. HTTP calls go through
Laravel's client (`app/Services/ImportService.php`, `TextBlockService.php`,
`LanguageService.php`, `DictionaryService.php`, `JellyfinService.php`); headers
are strings, methods use standard client helpers, and the application defines
no custom clients, handlers, promises or streams. The dictionary pool uses
Laravel's `Pool` contract. Logger handlers use the retained Monolog 3 API.
Composer platform checks, the full PHPUnit suite and actual tokenizer HTTP
traffic cover the installed dependency set. Live external translation and
media services are not contacted by these isolated checks.

Execution also found that some inherited and newly resolved Symfony components
were on [8.0, unsupported since July 2026](https://symfony.com/releases/8.0).
Compatibility and a clean advisory audit alone do not establish vendor support.
The root Composer conflicts exclude that unsupported minor for each affected
component; the lock selects [7.4 LTS, maintained through November 2029](https://symfony.com/releases/7.4).
Laravel 13 accepts that line. A renewed audit on December 16 found newly
published advisories affecting six locked Symfony components. The lock was
renewed to the patched 7.4.27 releases, and all dependent checks were rerun.
These constraints prevent a future dependency
update from silently selecting 8.0 again without adding unused direct dependencies.


## Python models and existing storage

All third-party dependencies are installed in the image from a hashed lock.
Regenerate it with:

```sh
uv pip compile tools/requirements.in --python-version 3.12 --python-platform x86_64-manylinux_2_28 --generate-hashes -o tools/requirements.txt
```

The two Python Dockerfiles use the same install layer. The 20 bundled spaCy
models are pinned at 3.8.0. Seven optional languages retain the existing admin
install flow. Their immutable wheel URLs and SHA-256 digests are in
`tools/tokenizer.py`; installation uses the running interpreter, `--no-deps`
and a target named `py3.12-spacy3.8` below `storage/app/model`. The subprocess
environment excludes `PYTHONPATH`, and image packages precede optional models.

On upgrade, reinstall previously installed Japanese, Korean, Russian, Ukrainian,
Chinese, Turkish and Thai from the admin language settings. The tokenizer ignores
old dependencies and logs the legacy languages it finds. Do not copy compiled
packages into the new directory. Existing books, vocabulary and processed chapters
remain readable. Removing optional languages retains the existing behaviour of
removing the whole model root, including old packages.

The planned pip 25.3 pin had published advisories at execution. A disposable
probe confirmed that pip 26.3.1 installs the same hash-pinned Turkish wheel,
including its inconsistent filename/metadata version, so the lock uses 26.3.1.
The runtime model tests and Python audit are repeated on that pin. The audit
cannot look up the 20 GitHub-hosted spaCy models on PyPI; those are covered by
immutable release URLs, wheel hashes and the offline load/tokenization checks.

The YouTube subtitle integration now calls the library's instance `list` method
and reads snippet `text` attributes. Offline stubs cover this API contract;
live YouTube access is not a release prerequisite.

## MySQL release-owner procedure

These are release instructions, not actions performed against an installation by
this code lane. Rehearse on an independent copy first and keep passwords out of
shell history and logs.

1. While running 8.0, create an application backup with `php artisan app:create-backup`
   in the web container. Copy the resulting `storage/backup` dump off the installation.
   Verify a restore into a separate empty database. Also stop the stack cleanly and
   copy its entire database directory; retain that pre-upgrade copy unchanged.
2. Before the final shutdown, on 8.0 inspect accounts:

   ```sql
   SELECT user, host, plugin FROM mysql.user WHERE plugin = 'mysql_native_password';
   ```

   Convert every listed account, including application and root accounts, to
   `caching_sha2_password` with `ALTER USER`, preserving each account's current
   password through a secure interactive SQL session. Recheck authentication.
   Old installations may still have accounts created when Compose used MySQL 5.7.
3. Run MySQL Shell's `util check-for-server-upgrade` against 8.0, specifying the
   exact target 8.4 patch version. Resolve errors and review warnings. The application
   has no spatial indexes or nonstandard foreign keys, but independently inspect
   any schema extensions. MySQL requires removing spatial indexes before upgrades
   to 8.4.4 or later. Ensure `innodb_fast_shutdown` is 0 or 1, not 2.
4. Stop the stack normally. Change the image to `mysql:8.4`, pull it and start the
   stack. Read database logs for completed dictionary/server upgrades and errors.
   Never run 8.0 against the upgraded directory.
5. Check migration status, login/session, books, chapter reader, vocabulary,
   review, queue processing, websocket events and a new application backup.
   Independently restore that backup before discarding the old copy.
6. Reinstall optional languages as described above.
7. Rollback uses the untouched pre-upgrade directory copy, or dump/load into a
   fresh 8.0 directory. A post-upgrade dump can be used for rollback only while
   no 8.4-only functionality has been used; test it first. Never downgrade in place.

If an account was missed, the documented vendor recovery option is to enable
`--mysql-native-password=ON` temporarily on 8.4, convert the account and restart
without the flag. This is not enabled in Compose.

## Execution evidence

The stage evidence folder contains the builder's commands, UTC bounds, image and
resource IDs, fixtures, manifests, logs and cleanup receipts. The verification
procedure is `docs/plans/stack-modernization-phase2.md#8-verification-plan-builder-records-every-run`.

Execution corrected historical fixture assumptions: the migration
`database/migrations/2024_05_29_004911_delete_media_player_caches_table.php` removed
`media_player_caches`, so it cannot have a fixture; the real text import type is
`plain-text`, not `text` (`app/Http/Controllers/ImportController.php`). The existing
schema spells the daily-achievement table `daily_achivements`.

The upgrade checker reports zero errors after account conversion. Its remaining
20 warnings describe upstream default changes (InnoDB, redo capacity and unused
group replication settings); this application sets none of those variables.
Two notices remove the obsolete `SET_USER_ID` privilege from synthetic root
accounts. Root, application and converted legacy-account authentication are
checked after the upgrade. No deprecated authentication plugin is enabled.

Application dumps restore with explicit column `CHARACTER SET utf8mb4`
declarations added by the MariaDB dump client. The rehearsal retains the raw
schemas and hashes, and also compares schemas after removing only these redundant
declarations and auto-increment counters. Counts, sorted row hashes, migration
rows and compressed chapter CRCs must match exactly; semantic schema differences
are not ignored.

The runtime smoke uses generated credentials, loopback ports allocated by Docker,
new volumes, unique project names and scratch storage only. Its override removes
the pre-existing mounts of absent supervisor files. Development follows the
runtime-directory permission setup in `CONTRIBUTING.md`; it does not change
permissions in an installation. No existing database or storage volume is used.

Existing npm advisories remain assigned to the frontend dependency owner; this
lane does not change `package.json` or `package-lock.json`. Both development and
runtime dependency audits are retained separately in the stage evidence folder.
The pre-existing migration review candidates remain assigned to the frontend
migration owner. Production database migration, image publication and deployment
remain separate release-owner work.
