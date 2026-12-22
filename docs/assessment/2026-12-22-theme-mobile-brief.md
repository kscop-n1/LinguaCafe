# Inherited theme and narrow-screen defects: implementation brief

## Originating requirement

On 2026-12-22 the operator approved fixing the recorded inherited defects in a
separate lane (operator approval form, question 3). The approval covers only the
recorded theme and narrow-screen correctness defects. It must preserve user
custom styles, and it excludes design changes. The pinned acceptance asks for:

- visible icons and indicators with adequate contrast in light, dark and e-ink;
- no clipped or hidden needed controls at 390, 580, 768 and desktop widths;
- overlays kept inside their area, and every required action hit-testable;
- readable Review settings labels at the minimum, default and maximum values;
- custom theme values unchanged byte for byte;
- obsolete shipped defaults upgraded safely and idempotently, with no schema
  change, blanket overwrite or destructive migration.

Sources: WS-2 reviewer notes (2026-12-14/15), WS-2 independent visual pass, the
WS-8 final visual review (2026-12-22), and the WS-2 critic signal that
duplicates the e-ink chip finding.

## Baseline reproduction (this stage)

- Revision: `c442bf0f` (main).
- Environment: scratch export with a production Vite build, MySQL 8.4, the
  Python tokenizer container, PHP `artisan serve`, and headless Chromium.
- Probe time: 2026-12-22, about 19:35–20:15 UTC.
- Users: one seeded user per theme with two books and one due review item (one
  eligible item, so random review selection cannot change frames).
- One extra user stores the textStyling that shipped before `c27263a1`.

Probe scripts, JSON measurements and key frames are kept in the stage evidence
folder (`brief-baseline/`). Each row below is confirmed on the current head.

| # | Defect | Measured on `c442bf0f` |
|---|---|---|
| D1 | E-ink dictionary chip icon is invisible | Sidebar chip at 1440 e-ink is a black pill with no icon. The "no results", "loading" and API-loading chips use `primary` (#000) as background and inherit `text` (#000) as icon colour. Frame: `eink-critic-eink-reader-vocabbox-1440.png` |
| D2 | E-ink Review correct and remaining badges show black on black | At all 5 widths both badges measure background `rgb(0,0,0)` and icon `rgb(0,0,0)`. Cause: `resources/sass/Review/Review.scss:82-85` forces `textDark` (#000 in e-ink). Light and dark measure #333 and #141110 on green/red, both visible |
| D3 | Floating Vocabulary box overflows and covers "Finish reading" | With the reader option "Vocabulary bottom sheet on small screens" off: at 390 the box spans x 7–407 in a 390 viewport, so the close/edit/Anki toolbar column is cut off. At 390, 580 and 768 the box's lower part covers "Finish reading" when the selected word is in the last lines (frames `light-critic-bs0-reader-vocabbox-{390,580,768}.png`). Cause: `TextBlockGroup.vue:1923-1965` fixes width at 400, sets left 0 below 440, and the absolute box never reserves flow space |
| D4 | Library Actions column clipped | Book list table spans x 33–389 inside a card clipped at 16–374 (`overflow:hidden`), at every width (580: 33–579 vs 16–564). At 390 the "Actions" header ends at the card edge and the last-page pagination button is cut off. Cause: `BookListTable.vue:19` puts `ma-4` on a full-width `v-data-table`. The chapter table scrolls inside its own wrapper and is not affected |
| D5 | Review settings value bubble overlaps row labels below the breakpoint | Light, dark and e-ink at 390 and 580: Font size at min overlaps "Font size:" by 26×13 px. Hover delay at default (300) and min overlaps its label by 35×13 and 26×13 px. Clear at 768 and above. WS-8 also measured TTS speed at min overlapping its label by 1 px at 390, 580 and 768 (stacked below 960). That row renders only when speech voices exist, so stub voices are needed |
| D6 | Saved textStyling keeps obsolete shipped colours | A user holding the pre-`c27263a1` defaults measures e-ink Level 5 at **1.00:1** (white on white). Dark Levels 1–5 measure **2.45–3.11:1** (#333 on green). The same pages with current defaults measure at least 4.60:1 (frames `words-critic-old-{eink,dark}.png`, `words-critic-eink.png`) |

The WS-2 notes say the mixed hard-coded black versus 12% borders in light are
not part of this lane; see Deferred.

## Producers, consumers and defaults (D6)

- **Default source:** `resources/js/textThemes.js`.
- **Only shipped obsolete version:** blob `43763ab9`, shipped in every release
  tag from `0.5` until `c27263a1` (2026-12-19). Migration
  `2025_03_19_201150_fix_user_theme_settings_table.php` deleted all
  `textStyling` and `vuetifyThemes` rows. Every stored row was therefore written
  after that date, from the `43763ab9` defaults or from user edits. Earlier
  development versions need no recognition.
- **What `c27263a1` changed:** for dark, 14 level objects (`Level 1-4
  word/phrase`: `textColor` #333333→#FFFFFF; `Level 5-7 word/phrase`:
  #333333→#121212). For e-ink, `Level 5 word` `backgroundTransparency` 100→0.
  Nothing else differs.
- **Persistence:** `settings` row (`user_id`, `name='textStyling'`, JSON text),
  written only by `SettingsService::updateUserSettings` through
  `POST /settings/user/update`. The only caller is
  `UserSettingsThemes.vue` `save()`. It always posts the full `textStyling`
  emitted by the child `UserSettingsTextStyling.vue`, including untouched
  defaults. A stored value equal to a shipped default is therefore not evidence
  of a user choice.
- **Readers:**
  1. `HomeController::index`, then Blade prop `themeSettings`, then
     `Layout.vue` `initializeThemes()`, which commits
     `shared/setTextStylingSettings` only when `vuetifyThemes` is present. Then
     the `Layout.vue` `textStyling` computed calls
     `TextStylingService.getTextStylingSettingsObject`, producing the CSS
     variables on `v-main` for the reader, review and glossary styles.
  2. `UserController::showLoginForm`: global (`user_id -1`) rows. None
     exist after the 2025 migration, and `updateGlobalSettings` only updates
     existing rows.
  3. `UserSettingsTextStyling.vue` `loadInitialtextStylingSettingsData()`
     (`POST /settings/user/get`) feeds the editor and the emitted Save payload.
  4. `resetDefaultTextStyling` and `resetColor` read current defaults directly.
     They are correct already.
- **vuetifyThemes:** not in scope. e-ink `readerWordSelection` changed
  #888888→#666666 in `c27263a1`, but `ThemeService.setVuetifyTheme` always uses
  the built-in `defaultThemes.eink` for the active e-ink theme and ignores
  saved e-ink colours. Saved light and dark keys merge per key over defaults.
  No stored vuetifyThemes value reaches a recorded defect.
- **Custom precedence today:** a saved level object fully replaces the
  default. The rule below keeps that precedence for every object that is not
  an exact obsolete default.

## Minimal implementation

### D6: compatibility normalization on read (no PHP, schema or data migration)

1. Add `normalizeSavedTextStyling(saved)` to
   `resources/js/services/TextStylingService.js`.
   - Hold a constant listing only the 15 obsolete level objects from
     `43763ab9`: dark `Level 1-7 word` and `Level 1-7 phrase`, and e-ink
     `Level 5 word`. Use full objects, or patches applied to a frozen copy of
     the current object; keep it explicit and commented with the source
     revision.
   - For each `theme`/`level`, replace the saved object with a deep copy of
     `defaultTextThemes[theme][level]` only when the saved object has exactly
     the same key set and strictly equal (`===`) values as the obsolete
     object.
   - Compare strings case-sensitively. Mixed-case values such as `#ffD08B`
     must not be folded.
   - Return every other level object, and every non-object input (`null`,
     `undefined`, partial objects), unchanged by reference and by key order.
   - Never mutate the input.
   - Leave any themes or levels not in the constant untouched.
2. Call it at the two read points that turn stored data into live or
   to-be-saved state:
   - `resources/js/components/Layout.vue` `initializeThemes()`: wrap the value
     passed to `shared/setTextStylingSettings`.
   - `resources/js/components/UserSettings/ThemeSettings/UserSettingsTextStyling.vue`
     load: `this.textStyling = TextStylingService.normalizeSavedTextStyling(response.data.textStyling)`.
3. Persistence follows from the user's next Save, which now posts the
   normalized object. A second read is a no-op, so the change is idempotent.
   - Rows are never rewritten in the background.
   - Rollback: reverting the commit restores old rendering. Stored rows that
     were already re-saved keep current defaults, which is the intended state.
4. Do not touch `UserSettingsThemes.vue`. Its `save()` already posts the
   emitted object, and the parallel form-validation lane owns `hexValueChanged`,
   the hex field `hide-details` and the `save` guard in that file. The theme
   lane is still the owner named for the dead `@update:color` picker sync
   (deferred below). No overlap: report this to the seat before merge.

### D1: e-ink chip icon

In `resources/js/components/Text/VocabularySearchBox.vue`, add a marker class
(for example `dictionary-title-icon--theme`) to the three chips whose inline
background is `rgb(var(--v-theme-primary))` (lines 6, 45 and 59). Add one rule
in `resources/sass/Text/VocabularySearchBox.scss`:
`.v-theme--eink .dictionary-title-icon--theme .v-icon { color: rgb(var(--v-theme-on-primary)); }`.

- Use the `.v-theme--eink` theme class, not `main.eink`: the bottom sheet is a
  teleported overlay outside `main`.
- Dictionary-coloured chips and the light and dark themes stay unchanged.

### D2: e-ink Review badges

In `resources/sass/Review/Review.scss`, inside the existing e-ink block
(`#app main.eink #review-box`), let the badge icon inherit Vuetify's
`on-success` and `on-error` colours, which Vuetify generates as white for #000:
`#review-progress-line .v-badge i { color: inherit !important; }`.

- Its specificity beats line 82; the builder confirms the computed colour.
- Light and dark keep `textDark`. Icon size (15px) stays unchanged.

### D3: floating Vocabulary box width and containment

All changes go in `resources/js/components/Text/TextBlockGroup.vue`
`updateVocabBoxPosition()` and its template.

1. **Width.** Set it to
   `Math.min(400, vocabBoxAreaElement.clientWidth - 2 * margin)` instead of the
   fixed 400. Replace the `innerWidth < 440 → left 0` branch with the existing
   margin clamp, so the box fits inside the area at 390.
2. **Containment.**
   - Add an empty spacer element after the text inside the component root.
   - While the floating box is shown (not in sidebar or bottom-sheet mode), set
     the spacer's height to `max(0, boxTop + boxHeight + margin − spacerTop)`,
     measured relative to `vocab-box-area`.
   - Keep the spacer height current with a `ResizeObserver` on the box element:
     results loading changes the box height.
   - Reset the spacer to 0 and disconnect the observer when the box closes or
     the mode changes.
   - Following content (the Reader's "Finish reading" row) then sits below the
     box and stays hit-testable. Review uses the same component and only gains
     scroll room.
   - Keep placement below the word, the box visuals and stage-button design
     unchanged. At 390 the nine stage buttons narrow from about 36 to about
     31 px wide, which stays above the 24 px floor.

### D4: Library book-list table

In `resources/js/components/Library/BookListLayout/BookListTable.vue`, make
the table fit inside the card. Either give `#book-list.table-layout .v-table` a
width of `auto`, or move the 16 px spacing from the table's `ma-4` onto a
padding wrapper.

- Acceptance: the table's right edge stays at or inside the card's inner right
  edge at every width.
- `AdminFontTypeSettings.vue:36` and `AdminDictionarySettings.vue:57` use the
  same `ma-4` pattern. They are not recorded defects; see Deferred.

### D5: Review settings sliders

In `resources/js/components/Review/ReviewSettings.vue`, reserve the thumb-label
height above stacked sliders the way WS-8 did for the Reader settings (control
`padding-top: 24px`):

- Font size and Hover delay slider columns: `pt-8 pt-sm-3` instead of
  `pt-xs-0 pt-sm-0 pt-md-3`. `pt-xs-*` does not exist in Vuetify 3.
- TTS speed slider column: `pt-8 pt-md-3` instead of `pt-3`, because its label
  stacks below 960.

Do not change ticks or end labels; `SliderEndLabels.spec.js` must stay green.

## Tests (Vitest, `NODE_ENV=test`, explicit file paths)

1. **`tests/frontend/TextStylingCompatibility.spec.js` (new).** Add a fixture
   `tests/frontend/fixtures/textThemes-43763ab9.json`, a verbatim JSON export of
   the shipped `43763ab9` file. Cases:
   - The obsolete fixture normalizes deep-equal to the current
     `defaultTextThemes`.
   - Normalizing twice gives the same result as normalizing once, and current
     defaults come back unchanged with the same `JSON.stringify` output.
   - A custom fixture keeps its exact `JSON.stringify` bytes, by reference.
     Example: dark `Level 1 word` with `textColor` #333333 but `borderColor`
     changed, a lowercase-hex variant of an obsolete colour, an extra key, a missing key, and
     a non-obsolete e-ink Level 5.
   - Mixed fixture: only the exact obsolete levels change, and every other
     level keeps its bytes.
   - `null`, `undefined` and partial input are returned unchanged.
   - The input object is not mutated.
2. **Read-path wiring (mounted).**
   - Mount `UserSettingsTextStyling.vue` with axios mocked to return the
     obsolete fixture. Assert the emitted `update` payload equals current
     defaults for the 15 levels.
   - Mount `UserSettingsThemes.vue` (child real), click Save, and assert the
     axios POST body to `/settings/user/update` carries the normalized
     `textStyling`. For a custom fixture, the body's `textStyling` bytes equal
     the input.
   - Mount `Layout.vue` with `themeSettings` holding the obsolete fixture, and
     assert the store's `textStylingSettings` and the `v-main` style variables
     (for example `--interactive-text-wordLevel-5-background-transparency` in
     e-ink) carry the current values.
3. **Rendered-attribute guards** (inspect rendered classes and props, not
   recomputed expressions):
   - The three primary chips carry the marker class, and dictionary-coloured
     chips do not.
   - The `ReviewSettings` slider columns carry `pt-8` with the breakpoint
     reset, counting all 3 sliders.
   - `BookListTable` renders no full-width table with outer margin.
   - SCSS guard for the D1 and D2 e-ink rules, matched as plain substrings.
4. **D3 unit.**
   - Mount `TextBlockGroup` with a stubbed area `clientWidth` of 374 and
     floating mode, and assert the committed width is at most 358.
   - Assert the spacer height grows when the stubbed box bottom passes the
     spacer, and returns to 0 on close.
5. **Mutation checks** (scratch copy). Revert each binding or selector
   separately and confirm the matching test fails:
   - each of the two normalize call sites;
   - the equality rule;
   - the D1 marker class;
   - the D2 rule;
   - the D3 width clamp;
   - the D3 spacer;
   - the D4 change;
   - each D5 column.
6. **Existing suites stay green:** `ThemeConfig.spec.js`,
   `SliderEndLabels.spec.js`, `ReaderTextCard.spec.js`,
   `TextBlockGroupAnkiSnackbar.spec.js`, plus the full `npm run test:frontend`.

## Project checks (run through the stage gate wrapper)

Run each of these, compared against a baseline on the same environment at
`c442bf0f`:

- `npm ci --include=dev`
- `npm run check:legacy:hard`
- `npm run check:migration` (includes the production build)
- `npm run check:css`
- `node scripts/check-dark-theme-contrast.js`
- `NODE_ENV=test npm run test:frontend`
- `./vendor/bin/phpunit` (MySQL test DB; no PHP change expected)
- `git diff --check`

The machine sets `NODE_ENV=production`.

## Pinned representative render set (2 visual rounds)

Use a deterministic seed with one due review item per user and stub speech
voices so the TTS row renders. Users:

- light, dark and e-ink users with current defaults;
- an obsolete-defaults user (the `43763ab9` textStyling plus a vuetifyThemes
  row);
- a custom user: dark Level 1 word `textColor` #333333 with a changed border,
  and e-ink Level 5 at a non-default value.

Themes: light, dark and e-ink. Widths: 390, 580, 768, 1100 and 1440, plus
between-widths 480 and 1000.

| Surface and state | Must show |
|---|---|
| Reader, bottom-sheet setting off, last-paragraph word selected | Box inside viewport and area (left ≥ 0, right ≤ area right); close, edit and Anki buttons and all stage buttons hit-testable; "Finish reading" centre hit-testable with the box open |
| Reader, defaults (bottom sheet ≤768, sidebar or floating above) | No regression; e-ink chip icon visible (sidebar, bottom sheet, floating box) |
| Review, card front and revealed | E-ink badges: icon colour differs from badge background, contrast at least 3:1; light and dark unchanged |
| Review settings dialog: Font size, Hover delay and TTS speed at min, default and max | Zero text-range overlap between each thumb label and any foreign text (WS-8 `bubble2` probe) |
| Library book list (table layout), first row, Actions menu open, pagination | Table right edge ≤ card inner edge; "Actions" header text whole; last-page button whole and hit-testable |
| Reader words for obsolete and custom users | Obsolete user: Level 1–7 word and phrase at least 4.5:1 (e-ink Level 5 not 1:1). Custom user: computed colours equal the stored custom values before and after Save and reload |
| User settings → Themes, obsolete user | Editor shows current defaults for the 15 levels; Save then reload shows the same; second reload has no change |

## Deferred — not currently justified

- **Other tables with the same `ma-4` overflow:** the admin font-type and
  dictionary tables. Not recorded and not reproduced as a user-facing defect.
- **Dictionary chips with a user-chosen dark colour:** the icon may lack
  contrast in any theme. This is user data, not a theme default.
- **Saved vuetifyThemes values:** e-ink saved colours are ignored at runtime.
  Interim light and dark palettes saved during 2026-05-24..06-01 are not
  recorded.
- **Dead `@update:color` on the theme colour picker**
  (`UserSettingsThemes.vue:73`): an event contract, not a recorded defect. The
  validation lane points it at the theme lane; it needs an operator task.
- **E-ink emphasis and border redesign, mixed hard-coded black versus 12%
  borders, and broader `!important` cleanup:** these are separate operator
  design choices.
- **Reader side vocabulary icons (15 px) and reader settings help icons:**
  nonblocking per the requirement.
- **Server-side or batch data migration of stored rows:** not needed. Read-time
  normalization meets acceptance without destructive writes.

## Notes for later stages

- **Gate wrapper:** both the standalone and the bundled `gate-slot.sh` fail in
  this stage environment. The stage's `LLV_GATE_BUN` admission shim rewrites
  `cpu-admission.ts` to the standalone copy, which lacks the `cpuPriority`
  module.
  - Do not bypass the shim or run heavy checks directly. Use the bundled
    wrapper if your environment's shim works; otherwise report the exact
    blocked check to the seat.
  - In this stage the baseline install and production build ran directly, in
    scratch, before that instruction arrived. The baseline Vitest run is
    blocked and was not run.
- **Parallel lanes:** the form-validation lane shares the source base and
  `UserSettingsThemes.vue`. This design does not edit that file.
