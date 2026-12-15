import { config, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';
import * as directives from 'vuetify/directives';
import { defineComponent, h } from 'vue';
import fs from 'node:fs';
import path from 'node:path';
import ImportDialog from '../../resources/js/components/Library/Import/ImportDialog.vue';
import ImportPlainTextSource from '../../resources/js/components/Library/Import/ImportSource/ImportPlainTextSource.vue';
import ImportWebsiteSource from '../../resources/js/components/Library/Import/ImportSource/ImportWebsiteSource.vue';
import ImportTextFileSource from '../../resources/js/components/Library/Import/ImportSource/ImportTextFileSource.vue';
import ImportSubtitleFileSource from '../../resources/js/components/Library/Import/ImportSource/ImportSubtitleFileSource.vue';
import ImportEbookFileSource from '../../resources/js/components/Library/Import/ImportSource/ImportEbookFileSource.vue';
import ImportLibraryOptions from '../../resources/js/components/Library/Import/ImportLibraryOptions.vue';
import ImportOptions from '../../resources/js/components/Library/Import/ImportOptions.vue';
import AdminExternalDictionaryImport from '../../resources/js/components/Admin/AdminExternalDictionaryImport.vue';
import AdminSupportedDictionaryImport from '../../resources/js/components/Admin/AdminSupportedDictionaryImport.vue';

// The shared test setup replaces layout primitives with pass-through stubs.
// These tests need the real Vuetify stepper, buttons and cards.
config.global.stubs = {};

// jsdom has no ResizeObserver; Vuetify progress and window components use it.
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

// The dialog teleports to an overlay container and needs ResizeObserver;
// the stepper under test is rendered inside it unchanged.
const dialogStub = defineComponent({
    props: { modelValue: Boolean },
    render() {
        return h('div', { class: 'dialog-stub' }, this.$slots.default?.());
    },
});

// Child steps emit the same events as the real components so that the
// wizard can be driven from the first step to the last one.
function emitterStub(name, eventName, payload) {
    return defineComponent({
        name,
        emits: [eventName],
        mounted() {
            this.$emit(eventName, typeof payload === 'function' ? payload() : payload);
        },
        render() {
            return h('div', { class: name });
        },
    });
}

// Step 1 of the library wizard waits for a click, like the real type buttons.
function importTypeButtonStub() {
    return defineComponent({
        name: 'step-1-type-body',
        emits: ['import-type-selected'],
        render() {
            return h('button', {
                class: 'step-1-type-body',
                onClick: () => this.$emit('import-type-selected', 'plain-text'),
            }, 'step-1-type-body');
        },
    });
}

function mountWithVuetify(component, options = {}) {
    return mount(component, {
        attachTo: document.body,
        ...options,
        global: {
            plugins: [createVuetify({ components, directives })],
            mixins: [appMixin],
            ...options.global,
        },
    });
}

function visibleWindowItems(wrapper) {
    return wrapper
        .findAll('.v-stepper-window-item')
        .filter((item) => item.element.style.display !== 'none');
}

// A window item that is not active (or not yet rendered) must not be on screen.
async function expectOneVisibleStep(wrapper, expectedText) {
    await vi.waitFor(() => {
        const visible = visibleWindowItems(wrapper);
        expect(visible).toHaveLength(1);
        expect(visible[0].text() + visible[0].html()).toContain(expectedText);
    });
}

function selectedHeaderTitle(wrapper) {
    return wrapper.find('.v-stepper-item--selected .v-stepper-item__title').text();
}

// The global window-item fill (app.scss) would paint each step body with the
// card surface while the dark overlay baseline paints themed inputs with the
// page background, which reads as stripes; every wizard opts out of the fill.
function expectPlainStepperWindow(wrapper) {
    const windows = wrapper.findAll('.v-stepper-window');
    expect(windows).toHaveLength(1);
    expect(windows[0].classes()).toContain('no-background');
}

describe('Library import wizard', () => {
    let wrapper;

    function mountImportDialog() {
        vi.stubGlobal('axios', { post: vi.fn(() => new Promise(() => {})) });

        return mountWithVuetify(ImportDialog, {
            props: { modelValue: true, language: 'spanish' },
            global: {
                stubs: { 'v-dialog': dialogStub },
                components: {
                    'import-type-selection': importTypeButtonStub(),
                    'import-plain-text-source': emitterStub('step-2-source-body', 'text-selected', () => ({
                        text: 'Hola mundo',
                        isImportSourceValid: true,
                    })),
                    'import-library-options': emitterStub('step-3-book-body', 'input-changed', () => ({
                        isFormValid: true,
                        newOrExistingBook: 'new',
                        bookName: 'Book',
                        chapterName: 'Chapter',
                    })),
                    'import-options': emitterStub('step-4-method-body', 'import-options-changed', () => ({
                        textProcessingMethod: 'detailed',
                        isValid: true,
                        maximumCharactersPerChapter: 200,
                        eBookChapterSortMethod: 'default',
                    })),
                },
            },
        });
    }

    function buttonByText(text) {
        return wrapper.findAll('button').find((button) => button.text() === text);
    }

    beforeEach(() => {
        document.body.innerHTML = '<div id="app"></div>';
        wrapper = mountImportDialog();
    });

    afterEach(() => {
        wrapper.unmount();
        vi.unstubAllGlobals();
        document.body.innerHTML = '';
    });

    it('renders only Vuetify 3 stepper elements', () => {
        const html = wrapper.html();

        expect(html).not.toContain('<v-stepper');
        expect(wrapper.findAll('.v-stepper-item')).toHaveLength(5);
        expect(wrapper.findAll('.v-stepper-window-item').length).toBeGreaterThan(0);
        expectPlainStepperWindow(wrapper);
        expect(wrapper.find('v-stepper-step').exists()).toBe(false);
        expect(wrapper.find('v-stepper-content').exists()).toBe(false);
        expect(wrapper.find('v-stepper-items').exists()).toBe(false);

        // Steps 2 to 5 are upcoming on step 1: they carry none of the state
        // classes that the neutral marker rule in app.scss excludes.
        const upcoming = wrapper.findAll('.v-stepper-item').slice(1);
        expect(upcoming).toHaveLength(4);
        for (const item of upcoming) {
            for (const state of ['v-stepper-item--selected', 'v-stepper-item--complete', 'v-stepper-item--error']) {
                expect(item.classes()).not.toContain(state);
            }
            expect(item.find('.v-stepper-item__avatar').exists()).toBe(true);
        }
    });

    it('shows exactly one step body on every step going forward and back', async () => {
        await expectOneVisibleStep(wrapper, 'step-1-type-body');
        expect(selectedHeaderTitle(wrapper)).toBe('Type');
        expect(buttonByText('Continue').attributes('disabled')).toBeDefined();

        // Choosing an import type moves to the source step.
        await wrapper.find('.step-1-type-body').trigger('click');
        await expectOneVisibleStep(wrapper, 'step-2-source-body');
        expect(selectedHeaderTitle(wrapper)).toBe('Source');

        await buttonByText('Continue').trigger('click');
        await expectOneVisibleStep(wrapper, 'step-3-book-body');
        expect(selectedHeaderTitle(wrapper)).toBe('Book');

        await buttonByText('Continue').trigger('click');
        await expectOneVisibleStep(wrapper, 'step-4-method-body');
        expect(selectedHeaderTitle(wrapper)).toBe('Method');

        await buttonByText('Import').trigger('click');
        await expectOneVisibleStep(wrapper, 'Importing your selected text');
        expect(selectedHeaderTitle(wrapper)).toBe('Finish');
        expect(wrapper.text()).not.toContain('Your book and chapters have been created');

        // Back from method returns to the book step with one body again.
        wrapper.vm.stepperPage = 4;
        await expectOneVisibleStep(wrapper, 'step-4-method-body');
        await buttonByText('Back').trigger('click');
        await expectOneVisibleStep(wrapper, 'step-3-book-body');
        await buttonByText('Back').trigger('click');
        await expectOneVisibleStep(wrapper, 'step-2-source-body');
    });

    it('shows the success message alone on the finish step', async () => {
        wrapper.vm.stepperPage = 5;
        wrapper.vm.importResult = 'success';

        await expectOneVisibleStep(wrapper, 'Your book and chapters have been created');
        expect(visibleWindowItems(wrapper)[0].text()).not.toContain('Importing your selected text');
    });
});

describe('Import text sources', () => {
    afterEach(() => {
        document.body.innerHTML = '';
    });

    // A mouse paste or a context menu insert fires input but never keyup.
    async function pasteWithoutKeyup(wrapper, text) {
        const textarea = wrapper.find('textarea');
        textarea.element.value = text;
        await textarea.trigger('input');
    }

    it('plain text source reports the pasted text without any key event', async () => {
        const wrapper = mountWithVuetify(ImportPlainTextSource, { props: { language: 'spanish' } });

        await pasteWithoutKeyup(wrapper, 'Texto pegado con el raton');

        expect(wrapper.emitted('text-selected').at(-1)).toEqual([
            { text: 'Texto pegado con el raton', isImportSourceValid: true },
        ]);

        await pasteWithoutKeyup(wrapper, '');
        expect(wrapper.emitted('text-selected').at(-1)).toEqual([
            { text: '', isImportSourceValid: false },
        ]);

        wrapper.unmount();
    });

    it('enables Continue in the dialog after a mouse paste into the plain text source', async () => {
        vi.stubGlobal('axios', { post: vi.fn() });
        const wrapper = mountWithVuetify(ImportDialog, {
            props: { modelValue: true, language: 'spanish' },
            global: {
                stubs: { 'v-dialog': dialogStub },
                components: {
                    'import-type-selection': importTypeButtonStub(),
                    'import-plain-text-source': ImportPlainTextSource,
                },
            },
        });
        await wrapper.find('.step-1-type-body').trigger('click');
        await flushPromises();

        const continueButton = () => wrapper.findAll('button').find((button) => button.text() === 'Continue');
        expect(continueButton().attributes('disabled')).toBeDefined();

        await pasteWithoutKeyup(wrapper, 'Texto pegado con el raton');
        await flushPromises();

        expect(continueButton().attributes('disabled')).toBeUndefined();

        wrapper.unmount();
        vi.unstubAllGlobals();
    });

    it('website text source reports edited text without any key event', async () => {
        const wrapper = mountWithVuetify(ImportWebsiteSource, { props: { language: 'spanish' } });
        wrapper.vm.url = 'https://example.com/article';
        wrapper.vm.websiteRequestStatus = 'success';
        await flushPromises();

        await pasteWithoutKeyup(wrapper, 'Texto de la web');

        expect(wrapper.emitted('text-selected').at(-1)).toEqual([
            { text: 'Texto de la web', isImportSourceValid: true },
        ]);

        wrapper.unmount();
    });
});

describe('Import sources reject invalid input', () => {
    afterEach(() => {
        document.body.innerHTML = '';
    });

    it('website source is not valid for an invalid url even when text is present', async () => {
        const wrapper = mountWithVuetify(ImportWebsiteSource, { props: { language: 'spanish' } });
        wrapper.vm.url = 'not a url';
        wrapper.vm.websiteRequestStatus = 'success';
        await flushPromises();

        const textarea = wrapper.find('textarea');
        textarea.element.value = 'Texto de la web';
        await textarea.trigger('input');

        expect(wrapper.emitted('text-selected').at(-1)).toEqual([
            { text: '', isImportSourceValid: false },
        ]);

        wrapper.unmount();
    });

    it('website retrieval does not request an invalid url', async () => {
        const post = vi.fn(() => Promise.resolve({ data: 'text' }));
        vi.stubGlobal('axios', { post });
        const wrapper = mountWithVuetify(ImportWebsiteSource, { props: { language: 'spanish' } });
        wrapper.vm.url = 'not a url';
        await flushPromises();

        await wrapper.find('#retrieve-website-button').trigger('click');
        await flushPromises();

        expect(post).not.toHaveBeenCalled();

        wrapper.unmount();
        vi.unstubAllGlobals();
    });

    it('text file source rejects a file that is not .txt', async () => {
        const wrapper = mountWithVuetify(ImportTextFileSource, { props: { language: 'spanish' } });
        wrapper.vm.textFile = new File(['x'], 'notes.pdf');

        wrapper.vm.textFileSelected();

        expect(wrapper.emitted('text-selected').at(-1)).toEqual([
            { text: '', isImportSourceValid: false },
        ]);

        wrapper.unmount();
    });

    it('subtitle file source rejects a file that is not .srt or .ass', async () => {
        vi.stubGlobal('axios', { post: vi.fn() });
        const wrapper = mountWithVuetify(ImportSubtitleFileSource, { props: { language: 'spanish' } });
        wrapper.vm.subtitleFile = new File(['x'], 'movie.mkv');

        wrapper.vm.subtitleFileSelected();

        expect(wrapper.emitted('subtitle-selected').at(-1)).toEqual([
            { subtitles: null, isImportSourceValid: false },
        ]);

        wrapper.unmount();
        vi.unstubAllGlobals();
    });

    it('e-book source is valid only for an .epub file', async () => {
        const wrapper = mountWithVuetify(ImportEbookFileSource);

        wrapper.vm.ebookFile = null;
        wrapper.vm.selectImportFile();
        expect(wrapper.emitted('file-selected').at(-1)[0].isImportSourceValid).toBe(false);

        wrapper.vm.ebookFile = new File(['x'], 'book.pdf');
        wrapper.vm.selectImportFile();
        expect(wrapper.emitted('file-selected').at(-1)[0].isImportSourceValid).toBe(false);

        wrapper.vm.ebookFile = new File(['x'], 'book.epub');
        wrapper.vm.selectImportFile();
        expect(wrapper.emitted('file-selected').at(-1)[0].isImportSourceValid).toBe(true);

        wrapper.unmount();
    });
});

describe('Import step forms accept mouse-pasted values', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        document.body.innerHTML = '';
    });

    async function paste(input, value) {
        input.element.value = value;
        await input.trigger('input');
        await flushPromises();
    }

    it('library step reports a pasted book name and chapter name', async () => {
        vi.stubGlobal('axios', { post: vi.fn(() => Promise.resolve({ data: [] })) });
        const wrapper = mountWithVuetify(ImportLibraryOptions);
        await flushPromises();

        wrapper.vm.newOrExistingBook = 'new';
        await flushPromises();

        await paste(wrapper.find('input[placeholder="Book name"]'), 'Pasted book');
        await paste(wrapper.find('input[placeholder="Chapter name"]'), 'Pasted chapter');

        expect(wrapper.emitted('input-changed').at(-1)[0]).toMatchObject({
            isFormValid: true,
            newOrExistingBook: 'new',
            bookName: 'Pasted book',
            chapterName: 'Pasted chapter',
        });

        wrapper.unmount();
    });

    it('library step is not valid for an empty chapter name or an empty book name', async () => {
        vi.stubGlobal('axios', { post: vi.fn(() => Promise.resolve({ data: [] })) });
        const wrapper = mountWithVuetify(ImportLibraryOptions);
        await flushPromises();

        wrapper.vm.newOrExistingBook = 'new';
        await flushPromises();

        await paste(wrapper.find('input[placeholder="Book name"]'), 'Pasted book');
        expect(wrapper.emitted('input-changed').at(-1)[0].isFormValid).toBe(false);

        await paste(wrapper.find('input[placeholder="Chapter name"]'), 'Pasted chapter');
        expect(wrapper.emitted('input-changed').at(-1)[0].isFormValid).toBe(true);

        await paste(wrapper.find('input[placeholder="Chapter name"]'), '');
        expect(wrapper.emitted('input-changed').at(-1)[0].isFormValid).toBe(false);

        await paste(wrapper.find('input[placeholder="Chapter name"]'), 'Pasted chapter');
        await paste(wrapper.find('input[placeholder="Book name"]'), '');
        expect(wrapper.emitted('input-changed').at(-1)[0].isFormValid).toBe(false);

        wrapper.unmount();
    });

    it('method step is not valid for too few or too many characters per chapter', async () => {
        const wrapper = mountWithVuetify(ImportOptions, {
            props: { language: 'spanish', type: 'plain-text' },
        });
        await flushPromises();
        expect(wrapper.emitted('import-options-changed').at(-1)[0].isValid).toBe(true);

        await paste(wrapper.find('input[type="number"]'), '50');
        expect(wrapper.emitted('import-options-changed').at(-1)[0].isValid).toBe(false);

        await paste(wrapper.find('input[type="number"]'), '20000');
        expect(wrapper.emitted('import-options-changed').at(-1)[0].isValid).toBe(false);

        await paste(wrapper.find('input[type="number"]'), '4500');
        expect(wrapper.emitted('import-options-changed').at(-1)[0].isValid).toBe(true);

        wrapper.unmount();
    });

    it('method step reports a pasted maximum characters value', async () => {
        const wrapper = mountWithVuetify(ImportOptions, {
            props: { language: 'spanish', type: 'plain-text' },
        });
        await flushPromises();

        await paste(wrapper.find('input[type="number"]'), '4500');

        expect(String(wrapper.emitted('import-options-changed').at(-1)[0].maximumCharactersPerChapter)).toBe('4500');

        wrapper.unmount();
    });
});

describe('Vuetify 2 stepper leftovers', () => {
    const root = path.resolve(__dirname, '../../resources');
    const skipped = ['PrimeVueAura'];
    const forbidden = [
        'v-stepper-step',
        'v-stepper-items',
        'v-stepper-content',
        'v-stepper__content',
        'v-stepper__wrapper',
        'v-stepper__step',
    ];

    function sourceFiles(dir) {
        return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                return skipped.includes(entry.name) ? [] : sourceFiles(full);
            }
            return /\.(vue|js|ts|scss|css)$/.test(entry.name) ? [full] : [];
        });
    }

    it('no component or stylesheet uses a Vuetify 2 stepper tag or class', () => {
        const files = sourceFiles(root);
        expect(files.length).toBeGreaterThan(50);

        const hits = files.flatMap((file) => {
            const content = fs.readFileSync(file, 'utf8');
            return forbidden.filter((token) => content.includes(token)).map((token) => `${path.relative(root, file)}: ${token}`);
        });

        expect(hits.filter((hit) => !hit.startsWith('js/components/Home/PatchNotes.vue'))).toEqual([]);
    });
});

describe('Stepper step icons in the dark theme', () => {
    it('keeps the overlay background off the step icon inside the coloured avatar', () => {
        const scss = fs.readFileSync(path.resolve(__dirname, '../../resources/sass/DarkMode.scss'), 'utf8');

        expect(scss).toMatch(
            /\.v-overlay-container \.v-stepper-item__avatar \.v-icon\s*\{\s*background:\s*transparent;/,
        );
    });
});

describe('Stepper markers for upcoming steps', () => {
    it('gives an upcoming step marker a neutral theme circle that outranks the overlay baseline', () => {
        const scss = fs.readFileSync(path.resolve(__dirname, '../../resources/sass/app.scss'), 'utf8');
        const rule = scss.match(
            /#import-stepper \.v-stepper-item:not\(\.v-stepper-item--selected\):not\(\.v-stepper-item--complete\):not\(\.v-stepper-item--error\) \.v-stepper-item__avatar\s*\{([^}]*)\}/,
        );

        expect(rule).not.toBeNull();
        expect(rule[1]).toContain('background: rgb(var(--v-theme-gray2));');
        expect(rule[1]).toContain('color: rgb(var(--v-theme-text));');
    });
});

describe('Dictionary import wizards', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        document.body.innerHTML = '';
    });

    it('custom dictionary wizard shows exactly one step body on every step', async () => {
        vi.stubGlobal('axios', {
            all: vi.fn(() => Promise.resolve([
                { data: ['Spanish', 'English'] },
                { data: ['English'] },
                { data: { spanish: 'es', english: 'en' } },
            ])),
            get: vi.fn(),
            post: vi.fn(),
            spread: vi.fn((callback) => (responses) => callback(...responses)),
        });
        const wrapper = mountWithVuetify(AdminExternalDictionaryImport, {
            props: { language: 'spanish' },
            global: { stubs: { 'v-select': true, 'v-file-input': true } },
        });
        await flushPromises();

        expect(wrapper.findAll('.v-stepper-item')).toHaveLength(4);
        expect(wrapper.find('v-stepper-step').exists()).toBe(false);
        expectPlainStepperWindow(wrapper);
        expect(wrapper.find('v-stepper-content').exists()).toBe(false);

        const steps = [
            [1, 'Dictionary information', 'Source language'],
            [2, 'Dictionary file', 'You can import a custom dictionary'],
            [3, 'Overview', 'Sample'],
            [4, 'Finish', 'An error has occurred while importing the dictionary'],
        ];

        for (const [page, title, bodyText] of steps) {
            wrapper.vm.stepperPage = page;
            await vi.waitFor(() => {
                expect(visibleWindowItems(wrapper)).toHaveLength(1);
                expect(visibleWindowItems(wrapper)[0].text()).toContain(bodyText);
            });
            expect(selectedHeaderTitle(wrapper)).toBe(title);
        }

        wrapper.vm.importResult = 'success';
        await vi.waitFor(() => {
            expect(visibleWindowItems(wrapper)[0].text()).toContain('Dictionary has been successfully imported');
        });
        expect(visibleWindowItems(wrapper)).toHaveLength(1);

        wrapper.unmount();
    });

    it('supported dictionary wizard shows exactly one step body on every step', async () => {
        vi.stubGlobal('axios', { get: vi.fn(), post: vi.fn() });
        const wrapper = mountWithVuetify(AdminSupportedDictionaryImport, {
            props: { language: 'spanish' },
            global: {
                stubs: { 'v-file-input': true },
                mocks: {
                    $store: {
                        getters: {
                            'shared/echo': { private: () => ({ listen() {}, stopListening() {} }) },
                            'shared/userUuid': 'user',
                        },
                    },
                },
            },
        });

        expect(wrapper.findAll('.v-stepper-item')).toHaveLength(3);
        expect(wrapper.find('v-stepper-step').exists()).toBe(false);
        expectPlainStepperWindow(wrapper);

        for (const [page, title] of [[1, 'Upload dictionary file'], [2, 'Overview'], [3, 'Importing']]) {
            wrapper.vm.stepperPage = page;
            await vi.waitFor(() => expect(visibleWindowItems(wrapper)).toHaveLength(1));
            expect(selectedHeaderTitle(wrapper)).toBe(title);
        }

        wrapper.unmount();
    });
});
