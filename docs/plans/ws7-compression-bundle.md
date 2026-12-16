# WS-7 — Compress reader JSON responses and split the initial JS bundle (design brief)

## 0. Originating requirement

- **Requirement (paraphrased, 2026-12-13):** the operator asked for a check of how well the current application was migrated, and for fixes to selected UI and performance defects. The same day they approved running workstreams WS-2…WS-9 in the recommended order, at most three lanes at a time.
- **Source:** migration-quality audit `docs/assessment/2026-12-13-migration-quality-audit.md` at commit `d730001`, findings **MQ-08** (no `Content-Encoding` on `/chapters/get/reader`) and **MQ-09** (one 1.65 MB JS chunk, with the size warning silenced). This lane covers workstream WS-7 only.
- **Outcome:** reader JSON is gzip-negotiated, and the initial JS payload shrinks through real code splitting. Behaviour and rendering stay unchanged. Nothing else is in scope.

Base for this design: `main` at `dce0343` (re-checked 2026-12-15; `origin/main` has the same head). The WS-2…WS-6 pull requests (#4–#8) are still open, and their lanes own them. This lane does not merge, cherry-pick or repair them (see §11).

---

## 1. Fresh baseline (observations on `dce0343`, 2026-12-15)

All raw outputs are in the stage evidence folder `architect/` (`measurements.md`, `size-report-*.json`, `min-report-*.json`, prototype diffs, probe files).

### 1.1 MQ-09 reproduced

Build conditions: `git archive dce0343` into stage scratch. Image `node:20.19-bookworm` (local, id `sha256:05c9ebf0f68f…`): Node v20.19.6, `NODE_ENV` unset, `npm ci --include=dev`, `npm run production`, Vite 7.3.3.

```
public/build/assets/app-BIaj5HB_.css   1,033.50 kB │ gzip: 139.21 kB
public/build/assets/app-BkPKWnIx.js    1,649.54 kB │ gzip: 457.85 kB
✓ 749 modules transformed.
```

- There is exactly one JS chunk. `vite.config.mjs:25` sets `chunkSizeWarningLimit: 3000`, which hides the warning.
- `resources/js/app.js` eagerly imports every page and about 100 feature components, and registers them globally with `app.component(...)`. As a result, every route downloads Admin, Library, Reader, Review, Manual and so on.
- `resources/js/router.ts` repeats the same routes with lazy imports, but nothing imports it. The route table in `app.js` is the live one; the earlier comparison reported `ROUTES-IDENTICAL`.
- `resources/views/layouts/user.blade.php` loads three classic scripts in `<head>` on every page:

  | Script | Raw size | gzip -6 |
  |---|---|---|
  | `raphael.js` | 310,634 B | 67,926 B |
  | `dmak.js` | 9,653 B | 3,103 B |
  | `dmakLoader.js` | 2,942 B | 1,283 B |

  They are outside Vite, WS-7 leaves them unchanged, and they are reported separately.

### 1.2 MQ-08 reproduced (configuration level)

The release webserver is `php:8.4-apache`, either from `docker/PhpDockerfile` (copies `docker/vhost.conf` to `/etc/apache2/sites-available/000-default.conf`) or from `docker-compose-dev.yml` (bind-mounts the same file to the same path). No reverse proxy is defined in `docker-compose.yml`; the webserver publishes its port directly. In the local release-image build (Apache 2.4.71 / PHP 8.4.28; exact tag in `measurements.md`):

- `mods-enabled` contains `deflate` and `filter`.
- `deflate.conf` compresses `text/html text/plain text/xml text/css text/javascript application/javascript …` but not `application/json`.
- PHP `zlib.output_compression` is `Off`.
- `public/.htaccess` and `docker/vhost.conf` contain no deflate directives.

So built JS and CSS already go out gzip-compressed. JSON from Laravel goes out uncompressed.

The probe used two disposable containers from that image (`apache2-foreground`), with the current and the proposed vhost each mounted read-only, and `probe.php` emitting a 9,201-byte JSON body:

| vhost | request | status | wire bytes | Content-Encoding | Vary |
|---|---|---|---|---|---|
| current | `/probe.php`, `Accept-Encoding: gzip` | 200 | 9,201 | – | – |
| current | `/build/manifest.json`, gzip | 200 | 1,508 | – | – |
| proposed | `/probe.php`, gzip | 200 | 111 | gzip | Accept-Encoding |
| proposed | `/build/manifest.json`, gzip | 200 | 342 | gzip | Accept-Encoding |
| proposed | `/build/manifest.json`, no AE | 200 | 1,508 | – | Accept-Encoding |
| proposed | `/probe.php?code=404`, gzip | 404 | 9,201 | – | – |
| proposed | `/probe.php?code=500`, gzip | 500 | 9,201 | – | – |

- **Observation:** in this Apache build, `AddOutputFilterByType DEFLATE` compressed only the 2xx responses. Error JSON keeps its current identity encoding, so it does not regress.
- **Earlier numbers:** the audit measured the real reader endpoint at 250,803 B raw against 10,210 B gzip (chapter with 608 tokens, about 400 B per token). §7 specifies how to re-measure this on the full stack.

### 1.3 What the reader endpoint is

- **Route:** `POST /chapters/get/reader` (`routes/web.php:180`) → `ChapterController::getChapterForReader` → `response()->json($chapter, 200)`. This is a plain buffered JSON response, not streamed.
- **Read-only:** `ChapterService::getChapterForReader` writes nothing. Repeated requests return byte-identical bodies (§7 verifies this by sha256).
- **Client:** axios. Nothing in `resources/js` reads `Content-Length` or uses `onDownloadProgress`, so chunked transfer after compression is invisible to it.

---

## 2. Surfaces inspected

| Surface | Finding | Consequence |
|---|---|---|
| `docker/PhpDockerfile`, `docker/PhpDockerfileDev`, `docker-compose*.yml` | Prod copies `docker/vhost.conf`; dev bind-mounts the same file; no proxy | One file covers release and dev |
| `public/.htaccess` | Rewrite only; `AllowOverride all` | Not needed for compression |
| Streaming and download paths | `response()->file` for images, fonts and manual `.md`; `exportToCsv` writes CSV via `$csv->output` (`text/csv`); backup is created through a JSON-returning route; no `StreamedResponse` or SSE | No path emits `application/json` as a stream or download, so none changes |
| Module graph | One entry, `resources/js/app.js`, loaded via `@vite` in `layouts/user.blade.php` and `layouts/app.blade.php` | All routes share that entry |
| Router consumers | Only `app.js` builds the router; `router.ts` is dead; `tests/frontend/Vocabulary.spec.js` mocks `$router` | Make routes lazy in `app.js`; leave `router.ts` alone (§13) |
| Global component tags | 5 globals used by `Layout.vue` and the Blade root (`layout`, `logout-dialog`, `start-review-dialog`, `language-selection-dialog`, `theme-selection-dialog`); all others are used inside a single feature | The others can move to feature-local `components:` |
| Root template | `template: rootElement.innerHTML` → needs the runtime compiler (`vue.esm-bundler.js` alias) | Compiler (about 76 kB minified) stays in the entry |
| Vuetify | `resources/js/vuetify.js` registers all components (`import * as components`) | About 616 kB of the remaining entry (§4.2) |
| `window._ = lodash` (`resources/js/bootstrap.js`) | No reader anywhere (§4.2 step 3) | Removing it is safe |
| Supported clients | Evergreen browsers. Vite 7's default `build.target` (`baseline-widely-available`) already applies; WS-7 does not change it. Native ESM dynamic `import()` is the same mechanism the entry already uses (`type="module"`) | No new client requirement |

---

## 3. Options considered

Every frontend variant below was built in stage scratch from `dce0343` with the default warning limit; analyzer reports are in the evidence folder.

| Variant | Entry JS min | Entry gzip | Largest-chunk warning | Verdict |
|---|---|---|---|---|
| Base | 1,649.54 kB | 457.85 kB | hidden by `3000` | – |
| V1: lazy routes only | 1,510.55 kB | 426.56 kB | warns | Too little: global registration keeps feature code eager |
| V5: lazy routes + feature-local registration | 1,001.22 kB | 321.64 kB | warns | Core of the design |
| **V7 = V5 + drop the unused `window._` lodash global** | **925.24 kB** | **293.67 kB** | warns at 500 → justified limit 950 (§4.2) | **Recommended** |
| V6 = V5 + hand-kept Vuetify component list | 846.84 kB | 275.44 kB | warns | Deferred: silently breaks every new `v-*` tag; drops VLayout CSS (§13) |
| V4 = lazy + `vite-plugin-vuetify` autoImport | 677.65 kB | 223.49 kB | warns | Deferred: new dependency and lock change, which belong to another task; still above 500 kB |
| `manualChunks` vendor split | – | – | – | Rejected: arbitrary chunking just moves bytes into other eagerly loaded files, with no gain in initial payload |

For the server side, the options were the vhost (chosen), `public/.htaccess` (equivalent, but parsed per request), or PHP `zlib.output_compression` / Laravel middleware (rejected: it compresses in PHP and risks double compression).

---

## 4. Design

### 4.1 Server: gzip negotiation for JSON (MQ-08)

`docker/vhost.conf`: add inside the existing `<VirtualHost *:80>`:

```apache
    <IfModule mod_filter.c>
        <IfModule mod_deflate.c>
            FilterDeclare JSONGZIP
            FilterProvider JSONGZIP DEFLATE "%{CONTENT_TYPE} =~ m#^application/json(;|$)#"
            FilterChain JSONGZIP
        </IfModule>
    </IfModule>
```

**Correction after the build stage measured it.** The first design used a single `AddOutputFilterByType DEFLATE application/json` line. On the real Apache stack that line, placed in the virtual host, *replaces* the type list set in `mods-enabled/deflate.conf`: JSON was compressed, but HTML, JavaScript and manual files stopped being compressed (entry JS went from 456,503 B to 925,692 B on the wire). The probe in §1.2 only looked at JSON and static files that were not in the stock list, so it missed this. A named filter provider adds JSON without touching the stock list; the same measurement then showed HTML, JS and manual files unchanged. The static guard rejects any virtual-host-level `AddOutputFilterByType`.

The behaviour below was observed on the stack and is re-proved in §7:

- **Negotiation:**
  - With `Accept-Encoding: gzip`: `Content-Encoding: gzip` and `Vary: Accept-Encoding`.
  - With no `Accept-Encoding`, `identity`, `br` only, or `gzip;q=0`: identity body, with `Vary: Accept-Encoding` still set, so caches stay correct.
- **No double compression:** mod_deflate skips responses that already carry `Content-Encoding`; PHP output compression is off. Decoding the gzip response once gives JSON; a second decode fails.
- **Scope:** only `application/json`. CSV, images, fonts, manual files and backups keep their current types and encodings. JS, CSS, HTML and manual files stay compressed by `deflate.conf` exactly as before.
- **Static JSON:** `/manifest.json` and `/build/manifest.json` now also compress (expected).
- **Error JSON:** non-2xx JSON stays identity, as before (Apache's filter behaviour).

### 4.2 Frontend: meaningful split of the initial bundle (MQ-09)

Change set (prototype: `prototype-split.diff` plus `prototype-drop-lodash-global.diff` in the evidence folder; the builder re-applies on the worktree, not from the diff blindly):

1. **Lazy route components in `resources/js/app.js`.** Each of the 14 route components becomes `const X = () => import('./components/…/X.vue')`: DevelopmentTools, Home, UserSettingsLayout, AdminSettingsLayout, UserManual, PatchNotes, Attributions, LoginForm, Library, TextReader, Review, Vocabulary, KanjiList, KanjiDetails. The route table and paths stay byte-identical. Delete the now-unused `app.component('attributions', …)` global; no template uses an `<attributions>` tag.
2. **Feature-local registration.** Remove every `app.component(...)` except the 5 shell globals (`layout`, `logout-dialog`, `start-review-dialog`, `language-selection-dialog`, `theme-selection-dialog`). Each removed component is imported and listed under `components: { … }` in exactly the parents that use its tag:
   - Library: `Library.vue`, `Book.vue`, `BookChapters.vue`, `BookListTable.vue`, `BookListDetailed.vue`, `EditBookDialog.vue`.
   - Import: `ImportDialog.vue`, `ImportJellyfinSubtitleSource.vue`.
   - Home: `Home.vue`, `Goals.vue`.
   - Text and reader: `TextBlockGroup.vue`, `VocabularyBox.vue`, `VocabularySideBox.vue`, `VocabularyBottomSheet.vue`, `TextReader.vue`.
   - Review: `Review.vue`.
   - Vocabulary: `Vocabulary.vue`.
   - Settings: `UserSettingsLayout.vue`, `UserSettingsThemes.vue`, `UserSettingsTextStyling.vue`, `UserSettingsAccount.vue`.
   - Admin: `AdminSettingsLayout.vue`, `AdminDictionarySettings.vue`, `AdminDictionaryImportDialog.vue`, `AdminFontTypeSettings.vue`, `AdminLanguageSettings.vue`, `AdminUserSettings.vue`.
   - Login: `LoginForm.vue`.

   Tag names keep resolving because Vue matches the kebab-case tag to the PascalCase local key. Shared children (`ErrorDialog`, `TextBlockGroup`, `NoBookCoverIcon`, `VocabularySearchBox`, `ChangePasswordDialog`, `AdminEditUserDialog`) are imported by each consumer; Rollup places them in shared chunks. Templates and styles stay untouched.
3. **Drop the unused lodash global.** Delete `import lodash from 'lodash'` and `window._ = lodash` from `resources/js/bootstrap.js`. Do not change `package.json` or the lock file.

   Evidence that nothing reads `_`: a grep of `resources/js` (all `.vue/.js/.ts`), `resources/views` and the `public/js` classic scripts finds no `_.x(` / `window._` use. Vue templates cannot reach `window` globals anyway. This saves 75,977 B minified / about 28 kB gzip on every page.

   Review it as its own commit so it can be dropped without affecting the rest.
4. **Chunk-load recovery for open tabs across upgrades** (new failure mode introduced by lazy routes). Today a tab never fetches more JS after its first load. After this change, a tab left open across an image upgrade asks for route chunks whose hashes no longer exist and gets a blank view.

   Add `resources/js/chunkLoadRecovery.js` (about 20 lines) exporting `installChunkLoadRecovery(router, win = window)`. Call it once in `app.js` after `createRouter`. It uses only Vite's documented `vite:preloadError` event and vue-router hooks; it does no error-message matching.
   - `router.beforeEach(to => { pending = to.fullPath })`.
   - On `vite:preloadError`:
     - Target = pending path, or else the current location.
     - If the sessionStorage key `linguacafe:chunk-reload:<target>` is absent: set it, call `event.preventDefault()` and `win.location.assign(target)`.
     - If the key is already set: do nothing, so the error surfaces as today and there is no reload loop.
   - `router.afterEach((to, _from, failure) => { if (!failure) removeItem(key(to.fullPath)) })` allows a later recovery.
5. **`vite.config.mjs`:** change `chunkSizeWarningLimit` from `3000` to `950`, with a comment that cites this justification:
   - **Measured composition of the recommended entry** (esbuild-minified per module, `min-report-proto-split-nolodash.json`):

     | Part | Size |
     |---|---|
     | Vuetify components (global registration) | 466,963 B |
     | Vuetify core | 149,381 B |
     | `@vue/runtime-core` | 82,606 B |
     | `@vue/compiler-core` + `compiler-dom` (required by the `#app.innerHTML` root template) | 76,458 B |
     | `pusher-js` | 61,724 B |
     | `axios` | 48,823 B |
     | `vue-router` | 30,771 B |
     | `runtime-dom` | 28,927 B |
     | `reactivity` | 23,114 B |
     | `textThemes.js` | 17,939 B |
     | `laravel-echo` | 17,354 B |
     | `vuex` | 13,972 B |
     | App shell (Layout, dialogs, services) | about 40 kB |

   - **Why 500 kB is out of reach in WS-7:** Vuetify's global registration alone (about 616 kB) exceeds the default 500 kB. The two ways to remove it are both out of scope: a new dependency with a lock change (V4, still 677.65 kB), or a hand-kept list that is fragile against the five open PRs adding `v-*` tags (V6, still 846.84 kB). Vendor chunking would not shrink what an entry route downloads. So no behaviour-preserving WS-7 change reaches 500 kB.
   - **Why 950:** it is the smallest 50 kB step above the measured 925.24 kB (the final build is 925.69 kB, 293.86 kB gzip). Growth of about 25 kB (about 2.7 %) warns, where today's `3000` would hide 3× growth. It also stays stable against the open PRs: Vuetify tags they add are already registered, and their feature code lands in route chunks.
   - **If the final build exceeds 950 kB:** stop and report. Do not raise the limit again.

`resources/js/vuetify.js`, `resources/js/router.ts`, Blade layouts, SCSS, templates, `package.json` and `package-lock.json` stay unchanged.

### 4.3 Expected result (prototype, gzip -6 of every JS file a route needs)

| Route (entry + route chunk + static-import closure) | Base | V7 | Change |
|---|---|---|---|
| Home `/` | 456,042 B (1 file) | 320,187 B (5 files) | −29.8 % |
| Library `/books` | 456,042 | 313,718 (4) | −31.2 % |
| Reader `/chapters/read/:id` | 456,042 | 320,816 (4) | −29.7 % |
| Review `/review` | 456,042 | 337,227 (5) | −26.1 % |
| Vocabulary `/vocabulary/search` | 456,042 | 301,564 (2) | −33.9 % |
| Login `/login` | 456,042 | 296,608 (3) | −35.0 % |

- **CSS:** `app-*.css` goes from 1,033.50 to 1,031.48 kB (gzip 139.21 to 138.78 kB). One lazy CSS file appears, `UserSettingsLayout-*.css` (1.38 kB, scoped selectors only), and it loads with its route through Vite's preload.
- **Checks on the prototype:**
  - `npx vitest run` passes (`tests/frontend/Vocabulary.spec.js`, 2 of 2).
  - `resolve-guard.py`: no project tag is left unresolved.
- **Excluded from these numbers:** the dmak classic scripts (+72,312 B gzip -6, unchanged, reported separately).
- **Source of the numbers:** these are file gzips from scratch builds. The acceptance numbers come from §7's wire measurement.

---

## 5. Implementation sequence for the builder

Work in the assigned worktree on the pipeline branch; build, probe and render only in scratch exports.

1. **`docker/vhost.conf` directive (§4.1).** Commit: "Gzip JSON responses in the Apache vhost".
2. **Lazy routes and feature-local registration (§4.2 steps 1–2).** Do the following before committing:
   - Run `resolve-guard.py` (evidence folder) against a scratch export; it must report `unresolved: none`.
   - Grep every `.vue` for each removed global tag and confirm each consumer lists it.
   - Commit: "Load routes lazily and register feature components locally".
3. **Drop the lodash global (§4.2 step 3).** Separate commit.
4. **`chunkLoadRecovery.js`, its wiring and its unit test (§4.2 step 4, §6).**
5. **`chunkSizeWarningLimit: 950` with the justification comment (§4.2 step 5).**
6. **Focused static guards (§6).**
7. **Final checks (§10), measurements (§7), render matrix (§8), smoke (§9).** Write a short evidence summary at `docs/assessment/` only if the project's earlier lanes did so; otherwise the PR body holds the tables.

---

## 6. Focused tests (only real regression paths)

- **`tests/frontend/chunkLoadRecovery.spec.js` (Vitest).** Use a fake router that collects the hooks, and a fake `win` (an `EventTarget` plus a Map-backed `sessionStorage` and a `location.assign` spy). Cases:
  1. After `beforeEach('/books')`, a cancelable `vite:preloadError` causes exactly one `assign('/books')`, and `defaultPrevented` is true.
  2. A second failure for the same target causes no `assign` (no loop).
  3. After a successful `afterEach('/books')`, a new failure recovers again.
  4. With no pending navigation, the target is the current location.
- **`tests/Feature/VueMigrationStaticTest.php`, two new methods:**
  - the active (non-comment) lines of `docker/vhost.conf` contain the `FilterDeclare`/`FilterProvider`/`FilterChain` block exactly once inside the `mod_filter` and `mod_deflate` guards, and no line starts with `AddOutputFilterByType` (it would replace the stock type list).
  - Every `component:` in the route table of `resources/js/app.js` names a `const` bound to `() => import(` (count route entries; each identifier must match), and `app.js` has no `app.component(` calls other than the 5 shell globals (exact list equality).
- **Mutation proof.** In a scratch copy, confirm that each new test fails in each of these cases:
  - deleting or commenting out a line of the vhost filter block, adding a vhost-level `AddOutputFilterByType`, or declaring the provider twice;
  - making one route eager (e.g. `import Review from …`);
  - re-adding one global `app.component('book', …)`;
  - removing the sessionStorage guard;
  - removing the `afterEach` cleanup.

  Record the failing output in the evidence folder.
- **Not added:** PHPUnit cannot exercise Apache, so the HTTP behaviour is proved by §7's probe on the real server, not by unit tests.

---

## 7. Measurement protocol (identical data, configuration and client; repeated)

### 7.1 Stack (disposable; started and stopped by recorded id only)

- **Exports:** `git archive` of the base revision (`dce0343`, or the PR base if `main` moved; record the hash) and of the head commit, into scratch directories `base/` and `head/`.
  - `vendor/`: `composer install --no-interaction --prefer-dist` once, in the local dev image (lock unchanged), then hardlinked into both exports.
  - `node_modules/`: `npm ci --include=dev` once, `NODE_ENV` unset (this machine sets `NODE_ENV=production`), then hardlinked into both exports.
  - Build each export with `npm run production` in `node:20.19-bookworm` (the CI version). Record the full Vite output, warning count and `public/build/manifest.json`.
- **Compose project** (unique name, e.g. `lcws7<random>`; template: `compose-ws2-reference.yml` in the evidence folder):
  - **`db`:** `mysql:8.0` with tmpfs, one database shared by both servers so the data is identical.
  - **`base` and `head`:**
    - Image: the local release-image build (inspect it first with `docker image inspect`; never pull). Entrypoint `apache2-foreground`; supervisord is not used, so no Horizon or websockets.
    - Mounts: the export at `/var/www/html`, and that export's own `docker/vhost.conf` read-only at `/etc/apache2/sites-available/000-default.conf`, the path the Dockerfile uses.
    - Ports: `127.0.0.1::80`; read the ports back with `docker port`.
    - Environment: `APP_ENV=production`, `APP_DEBUG=false`, a fixed throwaway test key (as in the reference compose), file session and cache, `QUEUE_CONNECTION=sync`, `BROADCAST_DRIVER=null`, Pulse and Telescope off.
  - Storage directories must be writable by uid 1000 (the image's Apache run user).
- **Data:** run `php artisan migrate --force` once, then `seed-ws2.php`, then `seed-ws7-extra.php` (both in the evidence folder). This gives:
  - one user (address and password are in the seed);
  - Spanish chapters 1–10 with 4 paragraphs each;
  - chapter 11 (×4 paragraph blocks) and chapter 12 (×28 blocks, about 4,000 tokens);
  - words in every stage;
  - exactly one due review item (the seed pins Review, which is otherwise random on both server and client).

  Record the seed output and a `mysqldump --skip-dump-date | sha256sum` fingerprint.

### 7.2 Reader endpoint wire bytes (MQ-08 acceptance)

The client is `curl` (record its version) with `--http1.1` and no `--compressed`, so `%{size_download}` is the wire body size. For each server, log in once:

1. `GET /login` into a cookie jar and read `meta[name=csrf-token]`.
2. `POST /login` as JSON.

Then, for each server in {base, head}, each chapter in {1, 12}, and each `Accept-Encoding` in {`gzip`, `identity`, none (`-H 'Accept-Encoding:'`), `br`, `gzip;q=0`}, run 5 interleaved repeats (base, head, base, head, …) of:

```
curl -sS --http1.1 -o <run>.body -D <run>.hdr -w '%{http_code} %{size_download} %{size_header}\n' \
  -b <jar> -H 'X-CSRF-TOKEN: <token>' -H 'X-Requested-With: XMLHttpRequest' \
  -H 'Content-Type: application/json' -H 'Accept: application/json' -H 'Accept-Encoding: <value>' \
  --data '{"chapterId":<id>}' http://127.0.0.1:<port>/chapters/get/reader
```

Acceptance:

- Head with `gzip`: status 200; exactly one `Content-Encoding: gzip`; `Vary` contains `Accept-Encoding`; `Content-Type: application/json`.
- Decoding once (`gzip -dc`) gives exactly the head identity body (equal sha256), the result is valid JSON, and a second decode fails (proves no double compression).
- Head identity body sha256 equals the base identity body sha256 (payload unchanged).
- Every other `Accept-Encoding` value gives no `Content-Encoding`, and the body equals the identity body byte for byte.
- Base with `gzip` gives no `Content-Encoding` (reproduces MQ-08).
- Wire bytes are identical across the 5 repeats. Report min, median and max anyway, and the base/head ratio.
- `chapterId` 999999 (error path): record status and encoding for base and head; expected identity on both.

### 7.3 Paths that must not change (base vs head, `Accept-Encoding: gzip`, 3 repeats)

Requests:

- `POST /vocabulary/export-to-csv` (CSV download)
- `GET /images/book_images/default.jpg`
- `GET /manual/get-manual-file/Home`
- one `GET /build/assets/app-*.js`

Each must have identical status, `Content-Type` and `Content-Encoding`, and an identical decoded-body sha256 between base and head; the JS asset differs in content by design, so compare only its headers. `/manifest.json` and `/build/manifest.json` are the expected change: compressed on head.

`/backups/create` is skipped because it writes a backup (side effect). Reason: it returns JSON from a non-streamed route that §4.1 already covers.

### 7.4 Initial JS transfer per entry route (MQ-09 acceptance)

- **Client:**
  - playwright-core 1.62.1 with its Chromium 151.0.7922.34 (local install; record the path in the evidence, not in public text).
  - One authenticated `storageState` per server, created outside the measured contexts.
  - Every measured run uses a new browser context: empty HTTP cache, cold, no service worker (the app has none).
  - Viewport 1440×900, `deviceScaleFactor` 1.
- **Routes:**

  | Route | Session | Wait selector |
  |---|---|---|
  | `/` | logged in | `.v-main` |
  | `/books` | logged in | `.v-main` and the first book card |
  | `/chapters/read/1` | logged in | `.word` |
  | `/review` | logged in | `#review-box` |
  | `/vocabulary/search` | logged in | `#search-result-info` |
  | `/login` | logged out | the password input |

  After the selector, wait for `networkidle`.
- **Repeats:** 5 per route and server, interleaved (base, head, base, head, …).
- **Capture through a CDP session (`Network.enable`):** for each request, record:
  - URL path;
  - resource type and initiator (parser, `modulepreload` link, script `import()` / Vite preload);
  - status;
  - `content-encoding`, `cache-control`, `etag`, `last-modified`;
  - wire bytes (`Network.loadingFinished.encodedDataLength`) and decoded bytes (sum of `dataReceived.dataLength`).
- **Report per route:**
  - the full request graph: HTML, then the `@vite` tags, then the dynamic route chunk and its `__vite__mapDeps` preloads;
  - totals for module JS (wire and decoded), classic dmak scripts (separate line), CSS and fonts (listed, not in the JS total);
  - base versus head and the percentage change.

  Bytes should not vary across repeats; any variance is reported, not averaged away.
- **Environment record:** Node, npm, Vite and Rollup versions; the build command; `NODE_ENV` value; image ids; the Apache `deflate.conf` used (default level 6).
- **Caching note to report:** Apache serves `/build/assets/*` with ETag and Last-Modified and no `Cache-Control`. That is unchanged, and long-lived immutable caching is deferred (§13).
- **Release build note:** the release Dockerfile builds on `node:20-alpine`, which is not available locally, so it is not reproduced. CI uses Node 20.19, which matches.

---

## 8. Render matrix (pinned; before vs head, same stack, same data, same browser)

Harness: adapt `matrix-ws2-reference.mjs` from the evidence folder.

- **Setup:**
  - Login: `storageState`.
  - Theme: cookie `theme=<light|dark|eink>` plus `localStorage.theme` (JSON string), set by an init script exactly as WS-2 did.
  - Page: `page.emulateMedia({ reducedMotion: 'reduce' })`.
  - Settle: `waitForLoadState('networkidle')` plus 600 ms.
  - Screenshots: `animations: 'disabled'`, pointer parked at (2, 2).
- **Widths × heights:** 390×844, 860×900 and 1440×900 (named), plus 625×900 and 1150×900 between the named pairs.
- **Themes:**
  - light and dark: every state at all five widths;
  - e-ink: Reader (vocabulary box open) and Review at 390 and 1440.

| State | Route and steps | Defining element (must be visible text on the first screen) |
|---|---|---|
| Library | `/books`, default layout | first book title "El jardín de las naranjas" |
| Reader with vocabulary box open | localStorage `vocabulary-sidebar:false`, `vocabulary-bottom-sheet:false`, `vocabulary-hover-box:false`; `/chapters/read/1`; click the first `.word[stage="2"]`; wait for `#vocab-box` | box word and "translation of …" text |
| Vocabulary page 1 | `/vocabulary/search`; wait for `#search-result-info`; scroll `.v-pagination` fully into view | result count chip and pagination with "2" |
| Vocabulary page 2 | from page 1, click pagination item "2"; wait for the URL to end in `/2` and the rows to change | first row word of page 2 and active page "2" |
| Review | `/review` (one pinned due item); wait for `#review-box` | the pinned word |
| Import step 1 | `/books`; at ≥ the large-screen breakpoint click `.library-large-screen` "Import"; otherwise click `.library-small-screen` "Library", then the `.v-list-item` "Import" | "Import content" and the "Plain text" tile |
| Import step 2 | click `.import-type-button` "Plain text"; type "María camina por el jardín." with `pressSequentially`, because Continue enables only on `keyup` (MQ-14) | the typed text in the textarea |
| Import step 3 | click "Continue" | library-options fields (book and chapter name) |

Per build, that is 8 states × 2 themes × 5 widths plus 2 × 2 e-ink, so 84 captures. Each capture records:

- the screenshot;
- `document.body.innerText`;
- horizontal overflow (`scrollWidth − innerWidth`);
- console and page errors;
- the count of unresolved project component tags: elements whose tag name is the kebab-case name of any `resources/js/components/**/*.vue`, excluding `PrimeVueAura`. Head must be 0 and must not exceed base.

Comparison:

- **Pixels:** exact-RGB pixel diff for each base/head pair (PIL is available), giving a changed-pixel count and bounding box.
  - Expected: 0 everywhere.
  - Any non-zero pair gets side-by-side crops of the bounding box and a written explanation. A real visual difference is a defect to fix, not to accept.
- **Text and errors:** `innerText` must be equal, and head must have no new console errors.
- **Visual review:** a person-readable visual review of at least one capture per state and theme. Before any capture is judged, confirm the defining element is present in it, so that a blank or errored screen cannot pass as "identical".

---

## 9. Actual app smoke (head build on the Apache stack)

- **Navigation:** open each of these paths (every route pattern in `app.js`) cold, then navigate between them in-app:
  - `/`, `/books`, `/books/1`, `/chapters/read/1`, `/review`, `/vocabulary/search`;
  - a full `/vocabulary/search/...` path with page 2;
  - `/kanji/search`, `/kanji/あ`, `/user-settings`, `/admin/dashboard`, `/user-manual`, `/patch-notes`, `/attributions`, `/dev`, `/login` (logged out).

  For each, record the chunk requests, the absence of 4xx/5xx assets and of page errors, and visible content.
- **Import flow end to end:** run the plain-text import (steps 1–4) and confirm that `BookChapters` opens on the new book, which uses Echo through the Library chunk. Broadcasting is disabled in the stack, so record only that the page renders without page errors.
- **Stale-tab recovery:**
  1. Load `/books`.
  2. Rename the head build's `Review-*.js` in the served export.
  3. Click Review.
  4. Expect exactly one full navigation to `/review`, then an unchanged error state; check that there is no reload loop by counting document requests over 10 s.
  5. Restore the file.

---

## 10. Required final checks (project and CI)

The CI workflow `.github/workflows/ci.yml` requires each of the following; run them in scratch exports, one heavy check at a time through the gate wrapper:

1. `npm ci --include=dev` (with `NODE_ENV` cleared), then `npm run production`; `test -s public/build/manifest.json`; zero Vite warnings at `chunkSizeWarningLimit: 950`.
2. Full `./vendor/bin/phpunit` against a disposable MySQL 8.0 (`linguacafe_test`). Never run `npm run test:php`: it uses the operator's `docker-compose-dev.yml` project.
3. `npm run test:frontend`: all specs, including the new one.
4. `npm run check:migration`.
5. `npm run check:css`.
6. `node scripts/check-dark-theme-contrast.js`.
7. `git diff --check`.
8. `npm run audit:migration:review` (project migration review script). Also run `npm audit --include=dev` and `npm audit --omit=dev` and report them only: WS-7 changes no dependency.

Renew §7–§9 evidence after any later code change.

---

## 11. Integration with open PRs (owned by other lanes)

- **Overlaps:**
  - PR #4 edits `AdminSettingsLayout.vue`, `TextBlockGroup.vue` and `Vocabulary.vue`.
  - PR #5 edits `ImportDialog.vue` and the import sources, and moves to the Vuetify 3 stepper.
  - PR #6 edits `Home.vue`, `Calendar.vue`, `Library.vue`, `Review.vue`, `TextReader.vue`, `Vocabulary.vue` and `vuetify.js`.
- **Expected conflicts:** WS-7 adds import lines and one `components:` entry to the `<script>` of the files it shares with #4 and #6, and with #5 in `ImportDialog.vue`. Conflicts are therefore small script-block conflicts, and whichever lane merges second resolves them.
- **New global registrations:** any component that a later PR registers globally in `app.js` must become feature-local; the new static guard enforces this.
- **Vuetify:** WS-7 does not touch `vuetify.js`. New `v-*` tags from those PRs keep working because Vuetify stays globally registered.

## 12. Inherited defects: visible and explicitly deferred

These must look the same in base and head, and the evidence names them; WS-7 does not fix them:

- The import wizard still uses the Vuetify 2 tags `v-stepper-step`, `v-stepper-items` and `v-stepper-content` (owned by PR #5).
- Continue enables only on `keyup` (MQ-14).
- Theme contrast and variable regressions (PR #6).
- Blank admin page and mobile vocabulary pagination (PR #4).
- Any other base-only finding the matrix surfaces is recorded and deferred, not repaired.

## 13. Deferred: not currently justified

- **`vite-plugin-vuetify` autoImport (V4):** a new dependency and lock change, which is a dependency migration. It would bring the entry to about 600 kB once lodash is dropped. Belongs to a separate task.
- **Hand-kept explicit Vuetify component list (V6):** fragile against every new `v-*` tag. Dropping `VLayout` removes the `.v-layout` CSS that `VApp` emits.
- **Lazy Echo/Pusher import:** 79 kB minified would leave the entry. It needs an async `shared/echo` getter, which changes the API for `BookChapters` and `AdminSupportedDictionaryImport`.
- **Precompiling the root template** to drop the runtime compiler (about 76 kB): changes how Blade mounts the app.
- **Brotli, and `Cache-Control: immutable` for `/build/assets`:** beyond MQ-08 and MQ-09.
- **Deleting the dead `resources/js/router.ts`, and removing `lodash` from `package.json`:** the second is a lock change.
- **Moving the dmak/raphael classic scripts** (72 kB gzip, on every page) behind the Kanji route.
- **`manualChunks` vendor splitting:** rejected; it brings no initial-payload gain.

## 14. Risks

| Risk | Mitigation |
|---|---|
| A tag silently unresolved after de-globalising (production Vue does not warn) | `resolve-guard.py`, the runtime unresolved-tag count in §8, the route smoke in §9, and the static guard |
| CSS order change for lazily loaded scoped styles | Only `UserSettingsLayout` gains a lazy CSS file, with scoped selectors; covered by the `/user-settings` smoke |
| Stale tabs after an upgrade | §4.2 step 4 with a loop guard and its unit test |
| Measurements polluted by shared state | Disposable compose, one DB, interleaved repeats, read-only endpoint, sha256 identity checks |

No ADR is needed: every change is a small reversible edit.

## 15. Evidence index (stage evidence folder, `architect/`)

| File | What it holds |
|---|---|
| `measurements.md` | Baseline and variant numbers, probe conditions, image tags |
| `size-report-base.json`, `size-report-proto-split.json`, `size-report-proto-split-nolodash.json`, `size-report-proto-split-vuetify-list.json`, `size-report-proto-vite-plugin-vuetify.json` | Rollup per-chunk module groups (pre-minification) |
| `min-report-proto-split-nolodash.json` | Minified per-module composition of the recommended entry |
| `prototype-split.diff`, `prototype-drop-lodash-global.diff`, `prototype-vuetify-list.diff` | Prototype changes |
| `vite.analyze.mjs`, `vite.min.mjs`, `build.sh`, `resolve-guard.py` | Analyzer, build and guard scripts |
| `vhost.proposed.conf`, `probe.php` | Server probe inputs |
| `seed-ws2.php`, `seed-ws7-extra.php`, `compose-ws2-reference.yml`, `matrix-ws2-reference.mjs` | Fixtures and harness templates |
