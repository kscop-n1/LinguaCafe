import { config, flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';
import * as directives from 'vuetify/directives';
import fs from 'node:fs';
import path from 'node:path';
import ImportSubtitleFileSource from '../../resources/js/components/Library/Import/ImportSource/ImportSubtitleFileSource.vue';
import ImportTextFileSource from '../../resources/js/components/Library/Import/ImportSource/ImportTextFileSource.vue';
import ImportEbookFileSource from '../../resources/js/components/Library/Import/ImportSource/ImportEbookFileSource.vue';
import ImportYoutubeSubtitleSource from '../../resources/js/components/Library/Import/ImportSource/ImportYoutubeSubtitleSource.vue';
import ImportPlainTextSource from '../../resources/js/components/Library/Import/ImportSource/ImportPlainTextSource.vue';
import ImportWebsiteSource from '../../resources/js/components/Library/Import/ImportSource/ImportWebsiteSource.vue';
import VocabularyImportDialog from '../../resources/js/components/Vocabulary/VocabularyImportDialog.vue';
import AdminExternalDictionaryImport from '../../resources/js/components/Admin/AdminExternalDictionaryImport.vue';
import AdminEditFontTypeDialog from '../../resources/js/components/Admin/AdminEditFontTypeDialog.vue';
import UserSettingsThemes from '../../resources/js/components/UserSettings/ThemeSettings/UserSettingsThemes.vue';
import ThemeService from '../../resources/js/services/ThemeService';
import themes from '../../resources/js/themes';

// The shared test setup replaces layout primitives with pass-through stubs.
// These tests need the real Vuetify inputs, so the stubs are removed.
config.global.stubs = {};

globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
};

// resources/js/app.js adds these members to every component.
const appMixin = {
    computed: {
        dialogValue() {
            return this.modelValue;
        },
    },
    methods: {
        updateValue(value) {
            this.$emit('update:modelValue', value);
        },
    },
};

const root = process.cwd();
const read = (relative) => fs.readFileSync(path.join(root, relative), 'utf8');

let wrappers = [];
function mountInput(component, props = {}, stubs = {}) {
    const wrapper = mount(component, {
        attachTo: document.body,
        props,
        global: {
            plugins: [createVuetify({ components, directives })],
            mixins: [appMixin],
            stubs: { 'v-dialog': { template: '<div><slot /></div>' }, ...stubs },
        },
    });
    wrappers.push(wrapper);
    return wrapper;
}

afterEach(() => {
    wrappers.forEach((wrapper) => wrapper.unmount());
    wrappers = [];
    document.body.innerHTML = '';
});

async function chooseFile(wrapper, name) {
    const input = wrapper.find('input[type="file"]');
    Object.defineProperty(input.element, 'files', { value: [new File(['a'], name)], configurable: true });
    await input.trigger('change');
    await flushPromises();
}

async function type(input, value) {
    await input.setValue(value);
    await input.trigger('keyup');
    await flushPromises();
}

// The `.v-input` that renders the given persistent hint text.
function inputWithHint(wrapper, hint) {
    const matches = wrapper.findAll('.v-input').filter((input) => input.find('.v-messages__message').exists()
        && input.find('.v-messages__message').text() === hint);
    expect(matches).toHaveLength(1);
    return matches[0];
}
const messageTexts = (input) => input.findAll('.v-messages__message').map((message) => message.text());

const longDictionaryStubs = {
    axios: () => ({
        all: vi.fn(() => Promise.resolve([{ data: ['Spanish', 'English'] }, { data: ['English'] }, { data: { spanish: 'es', english: 'en' } }])),
        get: vi.fn(),
        post: vi.fn(),
        spread: vi.fn((callback) => (responses) => callback(...responses)),
    }),
};

// One entry per persistent-hint consumer. `invalid` is null where the component has no rule for the field.
const consumers = [
    {
        id: 'C1 subtitle file',
        mount: () => mountInput(ImportSubtitleFileSource, { language: 'spanish' }),
        hint: 'Accepted formats: .srt .ass',
        invalid: async (wrapper) => chooseFile(wrapper, 'book.pdf'),
        error: 'The selected file must be a .srt or .ass file.',
    },
    {
        id: 'C2 text file',
        mount: () => mountInput(ImportTextFileSource, { language: 'spanish' }),
        hint: 'Accepted format: .txt',
        invalid: async (wrapper) => chooseFile(wrapper, 'book.pdf'),
        error: 'The selected file must be a .txt file.',
    },
    {
        id: 'C3 ebook file',
        mount: () => mountInput(ImportEbookFileSource, { language: 'spanish' }),
        hint: 'Accepted format: .epub',
        invalid: async (wrapper) => chooseFile(wrapper, 'book.pdf'),
        error: 'The selected file must be a .epub file.',
    },
    {
        id: 'C4 youtube url',
        mount: () => mountInput(ImportYoutubeSubtitleSource, { language: 'spanish' }),
        hint: 'Example: https://www.youtube.com/watch?v=aaaAaa1_A1A',
        invalid: null,
    },
    {
        id: 'C5 plain text',
        mount: () => mountInput(ImportPlainTextSource, { language: 'spanish' }),
        hint: 'You can copy or type in any text here',
        invalid: null,
    },
    {
        id: 'C7 vocabulary csv',
        mount: () => mountInput(VocabularyImportDialog, { modelValue: true }),
        hint: 'Accepted format: .csv',
        invalid: async (wrapper) => chooseFile(wrapper, 'words.txt'),
        error: 'The selected file must be a .csv file.',
        disabled: async (wrapper) => {
            await wrapper.setData({ loading: true });
            await flushPromises();
        },
    },
    {
        id: 'C8 external dictionary database name',
        mount: async () => {
            vi.stubGlobal('axios', longDictionaryStubs.axios());
            const wrapper = mountInput(AdminExternalDictionaryImport, { language: 'spanish' }, { 'v-select': true, 'v-file-input': true });
            await flushPromises();
            return wrapper;
        },
        hint: 'Can only contain lowercase letters, number and underscore.',
        invalid: async (wrapper) => type(wrapper.find('input[placeholder="database_name"]'), 'Bad Name!'),
        error: 'Can only contain lowercase letters, numbers and underscore!',
    },
];

describe('persistent-hint consumers render a neutral hint, an error and the distinct wording', () => {
    for (const consumer of consumers) {
        it(`${consumer.id}: neutral hint is rendered without an error state`, async () => {
            const wrapper = await consumer.mount();
            const input = inputWithHint(wrapper, consumer.hint);

            expect(input.classes()).not.toContain('v-input--error');
            expect(input.classes()).not.toContain('v-input--disabled');
            expect(messageTexts(input)).toEqual([consumer.hint]);
        });

        if (consumer.invalid) {
            it(`${consumer.id}: invalid value shows the error wording instead of the hint`, async () => {
                const wrapper = await consumer.mount();
                await consumer.invalid(wrapper);
                const errors = wrapper.findAll('.v-input--error');

                expect(errors).toHaveLength(1);
                // A hint that is leaving keeps its node in jsdom, so the current message is the last one.
                expect(messageTexts(errors[0]).at(-1)).toBe(consumer.error);
            });
        }
    }

    it('C7 vocabulary csv: the disabled state is rendered while loading', async () => {
        const consumer = consumers.find((item) => item.id === 'C7 vocabulary csv');
        const wrapper = await consumer.mount();
        await consumer.disabled(wrapper);
        const input = inputWithHint(wrapper, consumer.hint);

        expect(input.classes()).toContain('v-input--disabled');
        expect(input.classes()).not.toContain('v-input--error');
    });

    it('C7 vocabulary csv: the field is labelled as a CSV file', async () => {
        const wrapper = mountInput(VocabularyImportDialog, { modelValue: true });
        const labels = wrapper.findAll('label.font-weight-bold').map((label) => label.text());

        expect(labels).toContain('CSV file');
        expect(labels).not.toContain('Subtitle file');
    });

    it('C6 website: the url field reports an invalid url and the text area renders its counter', async () => {
        const wrapper = mountInput(ImportWebsiteSource, { language: 'spanish' });
        await type(wrapper.find('input[placeholder="Website url"]'), 'not a url');
        const errors = wrapper.findAll('.v-input--error');

        expect(errors).toHaveLength(1);
        expect(messageTexts(errors[0])).toEqual(['Invalid url.']);

        await wrapper.setData({ websiteRequestStatus: 'success', text: 'Some text' });
        await flushPromises();
        const counter = wrapper.find('#website-import-input').element.closest('.v-input').querySelector('.v-counter');

        expect(counter.textContent.trim()).toBe('9 / 250000');
    });

    it('C5 plain text: the counter is rendered inside the input details', async () => {
        const wrapper = mountInput(ImportPlainTextSource, { language: 'spanish' });
        const counters = wrapper.findAll('.v-input__details .v-counter');

        expect(counters).toHaveLength(1);
        expect(counters[0].text()).toContain('/ 250000');
    });

    it('font dialog: an invalid font file shows the corrected wording', async () => {
        vi.stubGlobal('axios', { post: vi.fn(), get: vi.fn(() => Promise.resolve({ data: {} })) });
        const wrapper = mountInput(AdminEditFontTypeDialog, { modelValue: true, id: -1, supportedLanguages: ['german'], default: false, _name: '', _languages: [] });
        await flushPromises();
        await chooseFile(wrapper, 'font.pdf');
        const errors = wrapper.findAll('.v-input--error');

        expect(errors.length).toBeGreaterThan(0);
        expect(errors.flatMap(messageTexts)).toContain('The selected file must be a font file (.otf, .ttf, .woff, .woff2).');
    });
});

// ---------------------------------------------------------------------------
// Style contract. The colours cannot be rendered in jsdom, so these guards read
// the stylesheet text. Each assertion is a plain substring or a counted match.
// ---------------------------------------------------------------------------
const appCss = read('resources/sass/app.scss');
const darkCss = read('resources/sass/DarkMode.scss');
const themeClasses = ['light', 'dark', 'eink'];

// The text of one top-level rule of `css` that starts with `selectorStart`.
function ruleBody(css, selectorStart) {
    const start = css.indexOf(selectorStart);
    expect(start, `missing rule ${selectorStart}`).toBeGreaterThanOrEqual(0);
    const open = css.indexOf('{', start);
    const close = css.indexOf('}', open);
    return css.slice(open + 1, close);
}

function tokenValue(themeClass, token) {
    const body = ruleBody(appCss, `.v-theme--${themeClass} {\n    --lc-validation-error:`);
    const match = body.match(new RegExp(`--lc-validation-${token}:\\s*(\\d+),\\s*(\\d+),\\s*(\\d+);`));
    expect(match, `${themeClass} ${token}`).not.toBeNull();
    return match.slice(1).map(Number);
}

const toLinear = (channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
};
const luminance = ([r, g, b]) => 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
const hex = (value) => [1, 3, 5].map((index) => parseInt(value.slice(index, index + 2), 16));
function contrast(a, b) {
    const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (high + 0.05) / (low + 0.05);
}

describe('validation message colour tokens', () => {
    it('every theme class defines both tokens exactly once', () => {
        for (const themeClass of themeClasses) {
            expect(appCss.split(`.v-theme--${themeClass} {\n    --lc-validation-error:`)).toHaveLength(2);
            expect(tokenValue(themeClass, 'error')).toHaveLength(3);
            expect(tokenValue(themeClass, 'hint')).toHaveLength(3);
        }
        expect(appCss.split('--lc-validation-error:')).toHaveLength(4);
        expect(appCss.split('--lc-validation-hint:')).toHaveLength(4);
    });

    it('both tokens reach 4.5:1 on every surface a message can sit on', () => {
        const surfaces = {
            light: ['background', 'foreground', 'inputSurface', 'hoverSurface', 'surfaceElevated'],
            dark: ['background', 'foreground', 'surface', 'surfaceElevated', 'inputSurface', 'hoverSurface'],
            eink: ['background', 'foreground', 'inputSurface', 'hoverSurface', 'surfaceElevated'],
        };
        for (const themeClass of themeClasses) {
            for (const surface of surfaces[themeClass]) {
                for (const token of ['error', 'hint']) {
                    const ratio = contrast(tokenValue(themeClass, token), hex(themes[themeClass][surface]));
                    expect(ratio, `${themeClass} ${token} on ${surface}`).toBeGreaterThanOrEqual(4.5);
                }
            }
        }
    });

    it('hints and counters use the hint token at full opacity', () => {
        const body = ruleBody(appCss, '.v-input:not(.v-input--disabled) .v-input__details .v-messages,\n.v-input:not(.v-input--disabled) .v-input__details .v-counter {');
        expect(body).toContain('color: rgb(var(--lc-validation-hint));');
        expect(body).toContain('opacity: 1;');
    });

    it('error messages use the error token and never on a disabled input', () => {
        const selector = '.v-input--error:not(.v-input--disabled) .v-input__details .v-messages,\n'
            + '.v-input--error:not(.v-input--disabled) .v-input__details .v-messages .v-messages__message {';
        expect(ruleBody(appCss, selector)).toContain('color: rgb(var(--lc-validation-error));');
    });

    it('no rule colours the message element outside an error state', () => {
        // `.v-messages__message` may only appear in the error rule above.
        expect(appCss.split('.v-messages__message')).toHaveLength(2);
        expect(darkCss).not.toContain('.v-messages__message');
    });

    it('the dark muted-text !important list no longer includes messages or counters', () => {
        const body = ruleBody(darkCss, '.text-caption,\n    .text-medium-emphasis,');
        expect(body).toContain('color: rgb(var(--v-theme-textMuted)) !important;');
        // Only the disabled input keeps its old muted colour; no other selector names them.
        expect(darkCss.split('.v-messages')).toHaveLength(2);
        expect(darkCss.split('.v-counter')).toHaveLength(2);
        expect(darkCss).toContain('.v-input--disabled .v-messages,\n    .v-input--disabled .v-counter,');
    });

    it('the dark error-field rule colours the field, label and value with the error token', () => {
        const selector = '.v-field--error,\n    .v-field--error .v-label,\n    .v-field--error .v-field__input {';
        expect(ruleBody(darkCss, selector)).toContain('color: rgb(var(--lc-validation-error));');
    });

    it('does not add keys to the editable theme palette', () => {
        for (const themeClass of themeClasses) {
            expect(Object.keys(themes[themeClass]).filter((key) => /validation|message/i.test(key))).toEqual([]);
        }
        expect(Object.keys(themes.light)).toEqual(Object.keys(themes.dark));
    });
});

describe('custom theme colours are not touched by the message tokens', () => {
    it('saves a user\'s custom colours of all three themes byte for byte, including a custom error colour', async () => {
        // The editor lists the keys of the light theme, so the stored fixture has exactly those keys.
        const stored = {};
        for (const name of ['light', 'dark', 'eink']) {
            stored[name] = {};
            for (const key of Object.keys(themes.light)) {
                stored[name][key] = themes[name][key] ?? '#0A0B0C';
            }
        }
        stored.light.error = '#123456';
        stored.dark.error = '#ABCDEF';
        stored.eink.textMuted = '#010203';

        const post = vi.fn((url) => Promise.resolve({ status: 200, data: url === '/settings/user/get' ? { vuetifyThemes: stored } : {} }));
        vi.stubGlobal('axios', { post, get: vi.fn(() => Promise.resolve({ data: {} })) });
        vi.spyOn(ThemeService, 'setVuetifyTheme').mockImplementation(() => {});
        const wrapper = mountInput(UserSettingsThemes, { language: 'german' }, { UserSettingsTextStyling: true });
        wrapper.vm.$store = { commit: vi.fn() };
        await flushPromises();
        await flushPromises();
        post.mockClear();

        // The theme editor lists exactly the palette keys; no message token row exists.
        wrapper.vm.selectedTheme = 'light';
        await flushPromises();
        expect(wrapper.findAll('tbody tr')).toHaveLength(Object.keys(themes.light).length);

        wrapper.vm.save();
        await flushPromises();
        const saved = post.mock.calls.find((call) => call[0] === '/settings/user/update')[1].settings.vuetifyThemes;

        expect(saved).toEqual(stored);
        expect(JSON.stringify(saved)).toBe(JSON.stringify(stored));
    });
});
