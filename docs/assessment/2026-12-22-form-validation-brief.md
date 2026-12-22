# Form validation after the Vuetify 3 migration: brief

## Originating requirement

On 2026-12-22 the operator approved a separate UI lane for form validation (operator decision of 2026-12-22, approval form question 2). The lane follows up a deferred finding from the WS-3 import-wizard review of 2026-12-15. This is a paraphrase:

- Inventory every `validate`, `submit` and `open` call whose return type changed with the Vuetify major-version migration. Cover the whole repository, not only the seven known components.
- Fix the affected forms. Invalid data must not reach the server or cause any side effect, and valid submissions must keep working.
- Test the success path, the invalid path and the rejected or server-error path of each affected form on the real rendered component.
- Server-side authorization and validation, persisted data and password/account access behaviour stay unchanged.

Scope is limited to whether the code handles the new return types correctly, plus the validation UI those fixes need.

## Installed API facts (Vuetify 3.12.6, `node_modules/vuetify/lib/composables`)

| Call | Vuetify 2 | Installed Vuetify 3 |
|---|---|---|
| `VForm.validate()` | `boolean` | `Promise<{ valid: boolean, errors: { id, errorMessages }[] }>` (`form.js:26-47`) |
| `VInput/VTextField/VFileInput.validate()` | `boolean` | `Promise<string[]>`; an empty array means valid (`validation.js:139-159`) |
| `VForm` `v-model` | `boolean` | `boolean \| null`. It is `null` while any field is pristine and failed its silent mount validation, `true` only when every field is valid (`form.js:55-70`, `validation.js:64-72,97-101`) |
| `VForm.reset()/resetValidation()` | `void` | `void` (form level) |
| `VForm` `submit` event | native event | `SubmitEventPromise` (`form.d.ts:39`) |
| `VFileInput` internal `$refs.input` | the native input | not exposed. `forwardRefs` exposes the native input's members instead (`VFileInput.js:267,304`) |

Any `if (validate())` is now always true and any `if (!validate())` is always false. `isFormValid = validate()` stores a truthy Promise.

## Inventory (whole repository at c442bf0f)

Command: grep for `$refs…(validate|reset|resetValidation|submit|open|click)(`, `@submit`, `requestSubmit`, `window.open` and `.open(` across `resources/js`.

| # | Site | Call / consumer | Status |
|---|---|---|---|
| 1 | `resources/js/components/Library/EditBookDialog.vue:161` | `if (bookForm.validate())` (Enter) | **Defect.** Always saves |
| 2 | `…/EditBookDialog.vue:178` (from `:36` keyup, `:156` mount) | `isFormValid = bookForm.validate()` | **Defect.** Promise enables Save |
| 3 | `…/EditBookDialog.vue:181` | `if (!bookForm.validate())` in `save` | **Defect.** Never blocks |
| 4 | `…/EditBookDialog.vue:167` | `$refs.image.$refs.input.click()` ("Change image", opens the file picker) | **Defect.** TypeError, the picker never opens |
| 5 | `…/EditBookDialog.vue:202` | `axios.post().catch().then(response.status)` | **Defect on the error path.** After a rejection, `then` reads `undefined.status`, which raises an unhandled TypeError. A failed-path test would fail on it |
| 6 | `resources/js/components/Library/EditBookChapterDialog.vue:142` | `if (validate())` (Enter on dialog) | **Defect** |
| 7 | `…/EditBookChapterDialog.vue:148` | `if (!validate())` in `save` | **Defect** |
| 8 | `…/EditBookChapterDialog.vue:193,201` | `validate()` after load, result unused (shows errors) | OK |
| 9 | `resources/js/components/Vocabulary/VocabularyImportDialog.vue:176` | `if (!importFile.validate())` | **Defect** |
| 10 | `resources/js/components/UserSettings/ChangePasswordDialog.vue:123` | `if (!userForm.validate())` (button and Enter in both fields) | **Defect** |
| 11 | `…/ChangePasswordDialog.vue:15,46` | Both fields sit in a plain `<template>` wrapper. Vue 3 renders that wrapper as a native `<template>` element (Vue 2 rendered it as a fragment) | **Defect (validation UI).** The fields are inside a hidden element, the form model stays `null`, and Save is never enabled. Needs visual confirmation |
| 12 | `resources/js/components/UserSettings/ThemeSettings/UserSettingsThemes.vue:291` | `if (!$refs.colorHex[index].validate())` | **Defect.** Invalid hex is copied to the persisted `value`. The ref-array index is also not guaranteed to match the row in Vue 3 |
| 13 | `…/UserSettingsThemes.vue:85` | Hex field uses `hide-details`, so the error state shows as colour only | **Validation-UI gap.** Needed so users can see why Save is disabled |
| 14 | `resources/js/components/Admin/AdminEditFontTypeDialog.vue:207` (from `:40`, `:53`, `:202`, `:214`) | `isFormValid = fontForm.validate()` | **Defect.** Upload/Save enabled with an invalid name or file |
| 15 | `…/AdminEditFontTypeDialog.vue:231,262` | `uploadFont`/`updateFont` have no validity guard | **Defect** (they rely on the item 14 flag) |
| 16 | `resources/js/components/Admin/AdminEditUserDialog.vue:213` | `if (!userForm.validate())` (button and Enter on 4 fields). Also used by `Login/LoginForm.vue:6` for unauthenticated first-user creation | **Defect** |
| 17 | `resources/js/components/Login/LoginForm.vue:164` | `await validate()` then `.valid` | OK (reference pattern) |
| 18 | `resources/js/components/Library/Import/ImportSource/ImportWebsiteSource.vue:94` | `url.validate()`, result unused | OK |
| 19 | `Import/ImportLibraryOptions.vue`, `ImportOptions.vue`, `ImportEbookFileSource.vue`, `Admin/AdminApiSettings.vue` | form `v-model`; validity from synchronous rules (WS-3) | OK |
| 20 | `@submit`, `requestSubmit`, `window.open`, `.open(`, form `reset`/`resetValidation` | none in `resources/js` | none |

The 7 known components are confirmed and the search found no further affected component. Items 4, 5, 11 and 13 are additional defects inside those 7 components.

## Verified current behaviour (probe, unchanged head c442bf0f, 2026-12-22 ~19:31 UTC)

Real Vuetify 3.12.6 in jsdom, `v-dialog` stubbed as a div, `axios.post` mocked:

| Probe | Observed |
|---|---|
| EditBook: empty name, Enter / save | `isFormValid` is a `Promise`; `/books/create` posted (1 call) |
| EditBook: "Change image" | `$refs.image.$refs.input` is `undefined`, causing an unhandled TypeError at `EditBookDialog.vue:167` |
| EditChapter: empty name, Enter | `/chapters/create` posted |
| VocabularyImport: no file, import | `/vocabulary/import-from-csv` posted |
| ChangePassword: inputs | 2 password inputs, both descendants of a `TEMPLATE` element; invalid values posted `/users/update-password` |
| AdminEditUser: empty create, save | form model `null`; `/users/create` posted |
| Font edit, 1-character name | Save has no `disabled` attribute |
| Font upload, `bad.txt` | Upload enabled; `/fonts/upload` posted |
| Themes: hex `#12` in light theme | `value` became `#12`. After switching to dark the form model is `true`, and save posted `light.background = "#12"` |

Server-side checks (each stays unchanged): `CreateBookRequest`/`UpdateBookRequest` (`bookName` required, max 128), `CreateChapterRequest` (`chapterName` required, max 128), `ImportFromCsvRequest` (`importFile` required file, **no CSV check**), `UpdatePasswordRequest` (8–32, confirmed), `CreateUserRequest` (email, password confirmed), `UploadFontTypeRequest` (`fontFile` required file, **no extension check**), `UpdateFontTypeRequest`, `UpdateUserSettingsRequest` (`settings` array only, **hex not validated**). So for themes, font extension and CSV type, the client check is the only gate before persistence.

Baseline on the same head and environment (Node 24.14.1, `NODE_ENV=test`): `npx vitest run` passed 13 files and 136 tests. `check:legacy:hard`, `check:vuetify-props` and `check:css` exited 0. The stage's gate-slot wrapper failed to start (missing internal module), so these light checks ran directly with a `timeout`.

## Design

Options considered:

- **A. Await the native validator at every submit and keep each component's existing enablement mechanism.** This is the smallest diff and follows the `LoginForm` pattern. Recommended.
- B. Switch every form to `v-form v-model` and drop all explicit validation. This changes when errors appear in five forms and is unrelated churn.
- C. Apply the rules synchronously, as WS-3 did. This duplicates field rules per form. Use it only where no form-level call fits (themes rows).

### Shared submit guard

Use this guard in every affected submit handler:

```js
async save() {
    if (this.saving || <same extra conditions as the button's :disabled>) return;
    const { valid } = await this.$refs.<form>.validate();
    if (!valid || this.saving) return;   // re-check: a second Enter may have started a save while awaiting
    this.saving = true;
    ...
}
```

The keyboard paths (Enter) must refuse what the disabled button refuses (`saveResult === 'success'`, chapter `type !== 'text'`). No handler sends a request before `valid === true`.

### Per file

1. **EditBookDialog.vue**
   - Make `validateForm` async: `this.isFormValid = (await this.$refs.bookForm.validate()).valid`.
   - `enterPressed` calls `save()`; `save` uses the guard, with extra condition `saveResult === 'success'`.
   - `uploadImageButton` calls `this.$refs.image.$el.querySelector('input[type="file"]').click()`.
   - Reorder `axios.post(...).then(...).catch(...)` so a rejection sets `saveResult = 'error'` once without a TypeError.
2. **EditBookChapterDialog.vue**
   - `enterPressed` calls `save()`; `save` uses the guard, with extra conditions `saveResult === 'success' || type !== 'text'`.
   - The rule's `isFormValid` side effects stay; they already track the field correctly.
3. **VocabularyImportDialog.vue**
   - `if (this.loading) return; const errors = await this.$refs.importFile.validate(); if (errors.length || this.loading) return;`
   - `importFileValid` stays.
4. **ChangePasswordDialog.vue**
   - Remove the bare `<template>` wrapper lines 15 and 46. Field markup is unchanged.
   - `save` uses the guard, with extra condition `saveResult === 'success'`.
   - Request payload and endpoint are unchanged. No credential logging.
5. **UserSettingsThemes.vue**
   - `hexValueChanged(index)` reads the current row array, then `if (this.rules.hex(row.hex) !== true) return; row.value = row.hex;`. This is a synchronous rule and removes the `$refs.colorHex[index]` lookup.
   - Hex field `hide-details` becomes `hide-details="auto"` so the error text is visible.
   - `save` adds `if (this.saving || !this.isFormValid) return;`.
   - Persisted settings shape is unchanged.
6. **AdminEditFontTypeDialog.vue**
   - Make `validateForm` async and assign `.valid`.
   - `uploadFont`/`updateFont` use the guard. The upload keeps its `fontFile` null check.
7. **AdminEditUserDialog.vue**
   - `save` uses the guard. This covers both the admin edit/create flow and the first-user flow from `LoginForm`.

Callers and emitted events (`book-saved`, `chapter-saved`, `password-changed`, `user-saved`, `fonts-changed`, themes `/settings/user/update`) are unchanged. Parents to smoke-check are `Library.vue`, `Book.vue`, `BookChapters.vue`, `Vocabulary.vue`, `UserSettingsAccount.vue`, `UserSettingsLayout.vue`, `AdminFontTypeSettings.vue`, `AdminUserSettings` (user list) and `LoginForm.vue`.

## Tests

Add a new file, `tests/frontend/FormValidation.spec.js`. Use real Vuetify with `config.global.stubs = {}`, the `v-dialog` div stub and the app mixin from `ImportWizards.spec.js`, and set `globalThis.axios.post = vi.fn()`. Drive values through rendered inputs (`setValue`/`trigger`), not `vm` fields.

For each of the 7 forms, test all of these:

- **Invalid path.** Use the real button click and, where one exists, the Enter path. Assert `post` is not called, no event is emitted, the Save button's rendered `disabled` attribute is present, and the rule's message text is rendered.
  - EditBook: empty name and 129 characters.
  - Chapter: empty name.
  - CSV: no file, and a `.txt` file.
  - Password: 7 characters, and a mismatch.
  - User: 1-character name, bad email, short password.
  - Font: 1-character name, and a `bad.txt` upload.
  - Themes: `#12` and `#GGGGGG`. Assert the row `value` is unchanged. Then switch theme, save, and assert the payload holds the original value.
- **Valid path.** Assert exactly one `post` with the exact URL and payload keys, and the success state or event.
- **Rejected path.** `post` rejects with a 422 `{ errors }` (500 for book, chapter and CSV). Assert the error alert text, `saving` back to false, no success event and no unhandled error.
- **Double submit.** Two Enter presses before the promise resolves give one `post`.
- **EditBook "Change image".** The `click` on the rendered `input[type=file]` is spied once and no error is thrown.
- **ChangePassword.** No password input has a `template` ancestor, and the two rendered inputs are visible and editable.
- **Static guard.** Every `.validate(` on a `$refs` in `resources/js` is either preceded by `await`, or is the expected unused statement at `EditBookChapterDialog` ×2 and `ImportWebsiteSource` ×1. Assert the exact count of each kind. Reject the substrings `!this.$refs` + `.validate()` and `= this.$refs` + `.validate()`.

Mutation checks, in a scratch copy, each done separately (the suite must fail for each):

- remove each `await … .validate()` guard
- drop `.valid`
- restore the `<template>` wrapper
- restore `hide-details`
- drop the re-check after the await
- remove `:disabled` `!isFormValid` on each Save/Upload/Import button
- remove `:rules` on each validated field
- restore `$refs.input`

## Representative render set (stage evidence folder only)

The renders run against a deterministic fixture:

- one user (admin)
- one book with no cover and one chapter
- one non-default font
- one extra user
- default theme settings
- a small `.csv` and `bad.txt` file

None of these screens selects content randomly. Inspect the Docker images locally before starting them, and run on an isolated test database. Use the local Playwright Chromium.

States per form:

- **invalid**: the error text visible and the primary button disabled
- **valid**: filled with non-default values and the primary button enabled

Widths and themes:

- All 7 forms, both states, at 390, 580, 768, 1100 and 1440 in light, dark and e-ink.
- ChangePasswordDialog and UserSettingsThemes also at 485, 674, 934 and 1270, because their markup changes.
- ChangePasswordDialog before/after at 390 and 1440 in light. The baseline should show no fields.
- UserSettingsThemes: the error text under the hex cell must not be clipped by the table edge at 390.

Check each render for:

- text cut by scroll or dialog edges
- overlap
- WCAG AA contrast of the error text in every theme
- 44px targets unchanged
- a background that is inert behind the modal

## Required checks for the implementation

Use a scratch export with `NODE_ENV=test` and full dev dependencies. Compare against the baseline above.

- `npx vitest run`
- `npm run check:legacy:hard`
- `npm run check:migration` (includes the production build)
- `npm run check:css`
- `node scripts/check-dark-theme-contrast.js`
- PHPUnit per `CODEBASE_ENTRYPOINT.md` (no backend change is expected; record the result)
- `git diff --check`

No package or lock changes (the parse5 advisory belongs to its own investigation).

## Overlap and coordination

- UserSettingsThemes is shared with the theme lane. This lane changes only `hexValueChanged`, the hex field's `hide-details` and the `save` guard. Report this to the seat before merge.
- `@update:color` at `UserSettingsThemes.vue:73` is a Vuetify 2 event that `VColorPicker` 3 never emits, so the hex field does not follow the picker. That belongs to the theme lane; see Deferred.

## Deferred — not currently justified

- `UserSettingsThemes.vue:73` dead `@update:color` (picker-to-hex sync). This is an event contract, not validation, and belongs to the theme lane.
- `Admin/AdminEditDictionaryDialog.vue:44` has the same hidden `<template>` wrapper around the source-language controls. It has no validation call; report it as a separate defect.
- Server-side hardening for hex values in `UpdateUserSettingsRequest`, font extension in `UploadFontTypeRequest` and CSV type in `ImportFromCsvRequest`. The spec keeps server validation unchanged; propose this as its own task.
- `ChangePasswordDialog`/`AdminEditUserDialog` catch handlers read `error.response.data` without a guard for network errors (no response). This predates the migration and is outside the return-type scope.
- `v-html` rendering of server error strings in both password dialogs. Pre-existing; a security review item, not validation.
