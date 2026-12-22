# LinguaCafe codebase entrypoint

LinguaCafe is a self-hosted language learning application. The active stack is
PHP 8.4+, Laravel 13, MySQL 8.4, Vue 3.5, Vuetify 3, Vuex 4, vue-router 4 and
Vite 7. The separate Python 3.12 tokenizer uses spaCy. Dependency requirements
and exact versions live in `composer.json` / `composer.lock` and
`package.json` / `package-lock.json`.

## Application entrypoints

- `public/index.php` and `bootstrap/app.php` boot Laravel. `routes/web.php`
  defines page and application endpoints; `routes/channels.php` defines broadcast
  authorization. `app/Http/Controllers/` validates requests and calls services.
- `resources/views/layouts/user.blade.php` loads the Vite entry
  `resources/js/app.js` and supplies the root template. `app.js` creates Vue,
  registers the shell, defines lazy page routes and installs Vuex and Vuetify.
- `resources/js/components/` contains pages, dialogs and their child components.
  The router lives in `app.js`; there is no separate active `router.ts`.
- `resources/js/vuex/` contains the active stores: `Shared.js`,
  `InteractiveText.js`, `HoverVocabularyBox.js` and `VocabularyBox.js`.
- `resources/js/vuetify.js`, `resources/js/themes.js` and
  `resources/js/services/ThemeService.js` configure light, dark and e-ink themes.
  `resources/sass/app.scss` loads application styles and feature partials.
- `vite.config.mjs` is the active build configuration. `vite.config.ts` remains
  in the repository, but Vite discovers the `.mjs` config first. Frontend builds
  write `public/build/manifest.json` and split route assets under `public/build/`.
  There is no active Laravel Mix or experimental `resources/vue3/` tree.
- `manual/` contains Markdown served by `HomeController` and rendered by
  `resources/js/components/UserManual/UserManual.vue` using its local escaped
  Markdown renderer.

## Backend workflows

- `app/Models/` contains Eloquent models; `database/` contains migrations,
  factories and seeders. `config/linguacafe.php` defines language settings;
  tokenizer services read `PYTHON_CONTAINER_NAME` for the Python endpoint.
- Book/text import starts in `app/Services/ImportService.php`. Chapter jobs in
  `app/Jobs/` use `ChapterService.php` and `TextBlockService.php` to tokenize,
  index and prepare reader data. Reader access checks chapter ownership and
  language. `tools/` contains the Python tokenizer and its Django service.
- `EncounteredWord` and `Phrase` store vocabulary/SRS state: 2 is new, 0 known,
  1 ignored and negative stages are review stages. `ReviewService.php` selects
  review records; `VocabularyService.php` handles vocabulary queries.
- `DictionaryService.php`, `AnkiApiService.php` and `JellyfinService.php`
  implement dictionaries, translations, AnkiConnect and subtitle integration.
  Horizon manages queues; Reverb supplies broadcast transport.
- `app/Console/Commands/CleanupNonWordVocabulary.php` reports cleanup candidates.
  Its default is a dry-run. `excluded_from_review` counts saved SRS words hidden
  by the SQL vocabulary filter, within user/language scope, before any action;
  it ignores candidate selectors and due dates. Review this report before using
  either explicit apply mode. It does not change review eligibility.

## Build and verification

Use Node 24 (the current CI version); include development dependencies when
`NODE_ENV=production`. Use an isolated testing database, never production.
Project instructions are in `CONTRIBUTING.md`, `tests/README.md`,
`.github/workflows/ci.yml` and the upgrade notes under `docs/upgrades/`.

```sh
composer install --no-interaction --prefer-dist --no-progress
npm ci --include=dev
npm run check:legacy:hard
npm run check:migration
npm run check:css
node scripts/check-dark-theme-contrast.js
NODE_ENV=development npm run test:frontend
./vendor/bin/phpunit
git diff --check
```

`check:migration` runs dependency, hard legacy and Vuetify prop guards followed
by a production build. PHPUnit needs built Vite assets and MySQL (the SQL token
filter uses MySQL regular expressions). Set `APP_ENV=testing`, the testing
application key and test database connection as in CI; prepare the runtime
storage/cache directories listed there. `phpunit.xml` configures array cache,
sessions and mail with synchronous queues. `tests/Feature/` covers backend and
static migration contracts; `tests/frontend/` contains Vitest mounted and guard
tests configured in `vitest.config.mjs`.

Docker runtime/build definitions live in `docker/` and the root compose files.
Upgrade procedures and release limits are documented in `docs/upgrades/` and
`DOCKER_UPDATE_CHECKLIST.md`. Deployment is a separate authorized operation.
