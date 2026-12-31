import { config, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';
import * as directives from 'vuetify/directives';
import { defineComponent, h } from 'vue';
import fs from 'node:fs';
import path from 'node:path';
import EditBookDialog from '../../resources/js/components/Library/EditBookDialog.vue';
import EditBookChapterDialog from '../../resources/js/components/Library/EditBookChapterDialog.vue';
import VocabularyImportDialog from '../../resources/js/components/Vocabulary/VocabularyImportDialog.vue';
import ChangePasswordDialog from '../../resources/js/components/UserSettings/ChangePasswordDialog.vue';
import UserSettingsThemes from '../../resources/js/components/UserSettings/ThemeSettings/UserSettingsThemes.vue';
import AdminEditFontTypeDialog from '../../resources/js/components/Admin/AdminEditFontTypeDialog.vue';
import AdminEditUserDialog from '../../resources/js/components/Admin/AdminEditUserDialog.vue';
import ThemeService from '../../resources/js/services/ThemeService';

// Validation needs distinct rows and themes, not the entire colour catalogue. Mounting
// every production row (including its menus) dominated the 5 s test budget under load.
// Keep multiple keys, including a help-menu key, to exercise row and theme isolation.
vi.mock('../../resources/js/themes', () => ({
    default: {
        light: { background: '#F2F3F5', primary: '#AB8875', newWordBackground: '#FFFFFF' },
        dark: { background: '#171717', primary: '#D1A58D', newWordBackground: '#252525' },
        eink: { background: '#FFFFFF', primary: '#000000', newWordBackground: '#EEEEEE' },
    },
}));

// The shared test setup replaces layout primitives with pass-through stubs.
// These tests need the real Vuetify form, inputs and buttons.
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

// The real dialog teleports to an overlay container; the form inside is rendered unchanged.
// Attributes (such as the Enter key listener) fall through to the root element.
const dialogStub = defineComponent({
    props: { modelValue: Boolean },
    render() {
        return h('div', { class: 'dialog-stub' }, this.$slots.default?.());
    },
});

let post;
let wrappers = [];

function mountForm(component, props = {}, extraStubs = {}, mocks = {}) {
    const wrapper = mount(component, {
        attachTo: document.body,
        props,
        global: {
            plugins: [createVuetify({ components, directives })],
            mixins: [appMixin],
            mocks,
            stubs: { 'v-dialog': dialogStub, ...extraStubs },
        },
    });
    wrappers.push(wrapper);
    return wrapper;
}

// Every test starts with a fresh axios double. `handler` decides each response.
function mockAxios(handler = () => Promise.resolve({ status: 200, data: {} })) {
    post = vi.fn((url, data) => handler(url, data));
    globalThis.axios = { post, get: vi.fn(() => Promise.resolve({ data: {} })) };
}

const failure = (status, data = {}) => Promise.reject({ response: { status, data } });

beforeEach(() => {
    mockAxios();
});

afterEach(async () => {
    // Let pending validation settle before unmounting, so a late callback never finds a torn-down form.
    await flushPromises();
    wrappers.forEach((wrapper) => wrapper.unmount());
    wrappers = [];
    document.body.innerHTML = '';
    vi.useRealTimers();
});

const buttonByText = (wrapper, text) => wrapper.findAll('button').find((button) => button.text().trim() === text);
const isDisabled = (button) => button.attributes('disabled') !== undefined;
const messages = (wrapper) => wrapper.findAll('.v-messages__message').map((message) => message.text());

// Type into the rendered input the way a person does: input event, then key release.
async function type(input, value) {
    await input.setValue(value);
    await input.trigger('keyup');
    await flushPromises();
}

// Choose a file through the rendered native input; Vuetify reads `input.files` on change.
async function chooseFile(input, file) {
    Object.defineProperty(input.element, 'files', { value: file === null ? [] : [file], configurable: true });
    await input.trigger('change');
    await flushPromises();
}

async function pressEnter(target, event = 'keydown') {
    await target.trigger(`${event}.enter`);
    await flushPromises();
}

const file = (name) => new File(['a,b'], name);
const postsTo = (url) => post.mock.calls.filter((call) => call[0] === url);

describe('EditBookDialog', () => {
    const open = () => mountForm(EditBookDialog, { modelValue: true, bookId: -1, bookName: '', bookCover: '' });

    it('refuses an empty name and a name over 128 characters without a request', async () => {
        const wrapper = open();
        await flushPromises();
        const input = wrapper.find('input[placeholder="Name"]');
        const save = buttonByText(wrapper, 'Save');

        expect(isDisabled(save)).toBe(true);
        await pressEnter(wrapper.find('.dialog-stub'));
        expect(post).not.toHaveBeenCalled();
        expect(messages(wrapper)).toContain('You must type in a name.');

        await type(input, 'a'.repeat(129));
        expect(isDisabled(buttonByText(wrapper, 'Save'))).toBe(true);
        expect(messages(wrapper)).toContain('Book name must be below 128 characters..');
        await pressEnter(wrapper.find('.dialog-stub'));
        await wrapper.vm.save();
        expect(post).not.toHaveBeenCalled();
        expect(wrapper.emitted()).not.toHaveProperty('book-saved');
    });

    it('blocks a click on a Save button that is still enabled from an earlier valid name', async () => {
        const wrapper = open();
        await flushPromises();
        const input = wrapper.find('input[placeholder="Name"]');
        await type(input, 'Valid name');
        expect(isDisabled(buttonByText(wrapper, 'Save'))).toBe(false);

        // The name is emptied without a key release (for example by cut or autofill),
        // so the enabled flag is stale when Save is clicked.
        await input.setValue('');
        expect(isDisabled(buttonByText(wrapper, 'Save'))).toBe(false);
        await buttonByText(wrapper, 'Save').trigger('click');
        await flushPromises();

        expect(post).not.toHaveBeenCalled();
        expect(isDisabled(buttonByText(wrapper, 'Save'))).toBe(true);
    });

    it('saves a valid name once with the exact payload', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout'] });
        const wrapper = open();
        await flushPromises();
        await type(wrapper.find('input[placeholder="Name"]'), 'My book');
        await buttonByText(wrapper, 'Save').trigger('click');
        await flushPromises();

        expect(post).toHaveBeenCalledTimes(1);
        const [url, form] = post.mock.calls[0];
        expect(url).toBe('/books/create');
        expect([...form.keys()]).toEqual(['bookName']);
        expect(form.get('bookName')).toBe('My book');
        expect(wrapper.text()).toContain('saved successfully');

        vi.advanceTimersByTime(750);
        expect(wrapper.emitted()).toHaveProperty('book-saved');
    });

    it('updates an existing book with its id', async () => {
        const wrapper = mountForm(EditBookDialog, { modelValue: true, bookId: 7, bookName: 'Old', bookCover: '' });
        await flushPromises();
        expect(isDisabled(buttonByText(wrapper, 'Save'))).toBe(false);
        await type(wrapper.find('input[placeholder="Name"]'), 'New');
        await buttonByText(wrapper, 'Save').trigger('click');
        await flushPromises();

        expect(post).toHaveBeenCalledTimes(1);
        expect(post.mock.calls[0][0]).toBe('/books/update');
        expect(post.mock.calls[0][1].get('bookId')).toBe('7');
        expect(post.mock.calls[0][1].get('bookName')).toBe('New');
    });

    it('shows the error and recovers when the server rejects the save', async () => {
        mockAxios(() => failure(500));
        const wrapper = open();
        await flushPromises();
        await type(wrapper.find('input[placeholder="Name"]'), 'My book');
        await buttonByText(wrapper, 'Save').trigger('click');
        await flushPromises();

        expect(post).toHaveBeenCalledTimes(1);
        expect(wrapper.text()).toContain('An error has occurred while saving.');
        expect(wrapper.text()).not.toContain('saved successfully');
        expect(wrapper.vm.saving).toBe(false);
        expect(isDisabled(buttonByText(wrapper, 'Save'))).toBe(false);
        expect(wrapper.emitted()).not.toHaveProperty('book-saved');
    });

    it('sends one request when Enter is pressed twice while the save is pending', async () => {
        let resolveSave;
        mockAxios(() => new Promise((resolve) => { resolveSave = resolve; }));
        const wrapper = open();
        await flushPromises();
        await type(wrapper.find('input[placeholder="Name"]'), 'My book');

        const dialog = wrapper.find('.dialog-stub');
        dialog.trigger('keydown.enter');
        dialog.trigger('keydown.enter');
        await flushPromises();
        expect(post).toHaveBeenCalledTimes(1);

        resolveSave({ status: 200, data: {} });
        await flushPromises();
        // The success state also refuses Enter, like the disabled button.
        vi.useFakeTimers({ toFake: ['setTimeout'] });
        await pressEnter(dialog);
        expect(post).toHaveBeenCalledTimes(1);
    });

    it('opens the file picker of the rendered file input from "Change image"', async () => {
        const wrapper = open();
        await flushPromises();
        const fileInput = wrapper.find('input[type="file"]');
        const click = vi.spyOn(fileInput.element, 'click').mockImplementation(() => {});

        await wrapper.find('#edit-book-upload-image-button').trigger('click');
        await flushPromises();

        expect(click).toHaveBeenCalledTimes(1);
    });
});

describe('EditBookChapterDialog', () => {
    const open = (props = {}) => mountForm(EditBookChapterDialog, { modelValue: true, bookId: 4, chapterId: -1, ...props });
    const nameInput = (wrapper) => wrapper.find('input[type="text"]');

    it('refuses an empty name and a name over 128 characters without a request', async () => {
        const wrapper = open();
        await flushPromises();

        expect(isDisabled(buttonByText(wrapper, 'Save'))).toBe(true);
        await pressEnter(wrapper.find('.dialog-stub'));
        expect(post).not.toHaveBeenCalled();
        expect(messages(wrapper)).toContain('You must type in a name for the chapter.');

        await type(nameInput(wrapper), 'c'.repeat(129));
        expect(messages(wrapper)).toContain('The chapter name must be below 128 characters.');
        await pressEnter(wrapper.find('.dialog-stub'));
        await wrapper.vm.save();
        expect(post).not.toHaveBeenCalled();
        expect(wrapper.emitted()).not.toHaveProperty('chapter-saved');
    });

    it('saves a valid chapter once with the exact payload', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout'] });
        const wrapper = open();
        await flushPromises();
        await type(nameInput(wrapper), 'Chapter 1');
        await wrapper.find('textarea').setValue('Some text.');
        await buttonByText(wrapper, 'Save').trigger('click');
        await flushPromises();

        expect(post).toHaveBeenCalledTimes(1);
        expect(post).toHaveBeenCalledWith('/chapters/create', {
            chapterName: 'Chapter 1',
            chapterText: 'Some text.',
            bookId: 4,
        });
        expect(wrapper.text()).toContain('Chapter has been saved successfully.');
        expect(wrapper.emitted()['chapter-saved']).toHaveLength(1);
    });

    it('refuses Enter after the chapter was saved, like the disabled Save button', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout'] });
        const wrapper = open();
        await flushPromises();
        await type(nameInput(wrapper), 'Chapter 1');
        await buttonByText(wrapper, 'Save').trigger('click');
        await flushPromises();
        expect(post).toHaveBeenCalledTimes(1);

        await pressEnter(wrapper.find('.dialog-stub'));
        await wrapper.vm.save();
        expect(post).toHaveBeenCalledTimes(1);
        expect(wrapper.text()).toContain('Chapter has been saved successfully.');
        expect(wrapper.emitted()['chapter-saved']).toHaveLength(1);
    });

    it('shows the error and recovers when the server rejects the save', async () => {
        mockAxios(() => failure(500));
        const wrapper = open();
        await flushPromises();
        await type(nameInput(wrapper), 'Chapter 1');
        await buttonByText(wrapper, 'Save').trigger('click');
        await flushPromises();

        expect(post).toHaveBeenCalledTimes(1);
        expect(wrapper.text()).toContain('An error has occurred while saving.');
        expect(wrapper.vm.saving).toBe(false);
        expect(isDisabled(buttonByText(wrapper, 'Save'))).toBe(false);
        expect(wrapper.emitted()).not.toHaveProperty('chapter-saved');
    });

    it('sends one request when Enter is pressed twice while the save is pending', async () => {
        mockAxios(() => new Promise(() => {}));
        const wrapper = open();
        await flushPromises();
        await type(nameInput(wrapper), 'Chapter 1');

        const dialog = wrapper.find('.dialog-stub');
        dialog.trigger('keydown.enter');
        dialog.trigger('keydown.enter');
        await flushPromises();

        expect(post).toHaveBeenCalledTimes(1);
    });

    it('refuses Enter for a subtitle chapter and while the chapter is still loading', async () => {
        let resolveLoad;
        mockAxios(() => new Promise((resolve) => { resolveLoad = resolve; }));
        const wrapper = open({ chapterId: 9 });
        await flushPromises();

        // Still loading: the form does not exist yet.
        await pressEnter(wrapper.find('.dialog-stub'));
        expect(postsTo('/chapters/update')).toHaveLength(0);

        resolveLoad({ status: 200, data: { name: 'Subtitles', raw_text: 'x', type: 'subtitle' } });
        await flushPromises();
        expect(isDisabled(buttonByText(wrapper, 'Save'))).toBe(true);
        await pressEnter(wrapper.find('.dialog-stub'));
        await wrapper.vm.save();
        expect(postsTo('/chapters/update')).toHaveLength(0);
    });
});

describe('VocabularyImportDialog', () => {
    const open = () => mountForm(VocabularyImportDialog, { modelValue: true });
    const fileInput = (wrapper) => wrapper.find('input[type="file"]');

    it('refuses a missing file and a non-csv file without a request', async () => {
        const wrapper = open();
        await flushPromises();

        expect(isDisabled(buttonByText(wrapper, 'Import'))).toBe(true);
        await wrapper.vm.importFromCsv();
        await flushPromises();
        expect(post).not.toHaveBeenCalled();
        expect(messages(wrapper)).toContain('You must select a file.');

        await chooseFile(fileInput(wrapper), file('words.txt'));
        expect(messages(wrapper)).toContain('The selected file must be a .csv file.');
        expect(isDisabled(buttonByText(wrapper, 'Import'))).toBe(true);
        await wrapper.vm.importFromCsv();
        await flushPromises();
        expect(post).not.toHaveBeenCalled();
        expect(wrapper.vm.loading).toBe(false);
    });

    it('imports a valid csv file once with the exact form fields', async () => {
        mockAxios(() => Promise.resolve({ status: 200, data: { createdWords: 3, updatedWords: 2, rejectedWords: 1 } }));
        const wrapper = open();
        await flushPromises();
        await chooseFile(fileInput(wrapper), file('words.csv'));
        expect(isDisabled(buttonByText(wrapper, 'Import'))).toBe(false);
        await buttonByText(wrapper, 'Import').trigger('click');
        await flushPromises();

        expect(post).toHaveBeenCalledTimes(1);
        const [url, form] = post.mock.calls[0];
        expect(url).toBe('/vocabulary/import-from-csv');
        expect([...form.keys()].sort()).toEqual(['delimiter', 'importFile', 'onlyUpdate', 'skipHeader']);
        expect(form.get('importFile').name).toBe('words.csv');
        expect(form.get('delimiter')).toBe('|');
        expect(wrapper.text()).toContain('Created words:');
        expect(wrapper.text()).toContain('Import results');
    });

    it('shows the import error and lets the person retry when the server rejects', async () => {
        mockAxios(() => failure(500));
        const wrapper = open();
        await flushPromises();
        await chooseFile(fileInput(wrapper), file('words.csv'));
        await buttonByText(wrapper, 'Import').trigger('click');
        await flushPromises();

        expect(post).toHaveBeenCalledTimes(1);
        expect(wrapper.text()).toContain('An error has occured while importing.');
        expect(wrapper.vm.loading).toBe(false);
        expect(wrapper.emitted()).not.toHaveProperty('update:modelValue');
    });

    it('sends one request when the import is started twice before the first answer', async () => {
        mockAxios(() => new Promise(() => {}));
        const wrapper = open();
        await flushPromises();
        await chooseFile(fileInput(wrapper), file('words.csv'));

        wrapper.vm.importFromCsv();
        wrapper.vm.importFromCsv();
        await flushPromises();

        expect(post).toHaveBeenCalledTimes(1);
    });
});

describe('ChangePasswordDialog', () => {
    const open = () => mountForm(ChangePasswordDialog, { modelValue: true });
    const fields = (wrapper) => wrapper.findAll('input[type="password"]');
    const saveButton = (wrapper) => buttonByText(wrapper, 'Change password');

    it('renders both password inputs outside any template element', async () => {
        const wrapper = open();
        await flushPromises();

        expect(fields(wrapper)).toHaveLength(2);
        fields(wrapper).forEach((input) => {
            expect(input.element.closest('template')).toBeNull();
            expect(input.element.closest('form')).not.toBeNull();
        });
        await fields(wrapper)[0].setValue('abcdefgh');
        expect(fields(wrapper)[0].element.value).toBe('abcdefgh');
    });

    it('lets the dialog grow with its error messages instead of fixing its height', async () => {
        const wrapper = open();
        await flushPromises();
        await type(fields(wrapper)[0], 'short');
        await type(fields(wrapper)[1], 'different-one');

        // A fixed height clips the action row once two messages wrap on a narrow screen.
        const dialog = wrapper.find('.dialog-stub');
        expect(dialog.attributes('height')).toBeUndefined();
        expect(dialog.attributes('max-width')).toBe('600px');
        expect(messages(wrapper)).toHaveLength(2);
        expect(buttonByText(wrapper, 'Change password')).toBeDefined();
    });

    it('refuses a short password and a mismatched confirmation without a request', async () => {
        const wrapper = open();
        await flushPromises();

        await type(fields(wrapper)[0], 'short');
        await type(fields(wrapper)[1], 'short');
        expect(messages(wrapper)).toContain('Password must be between 8 and 32 characters.');
        expect(isDisabled(saveButton(wrapper))).toBe(true);
        await pressEnter(fields(wrapper)[0], 'keyup');
        await pressEnter(fields(wrapper)[1], 'keyup');
        await wrapper.vm.save();

        await type(fields(wrapper)[0], 'longenough1');
        await type(fields(wrapper)[1], 'different-one');
        expect(messages(wrapper)).toContain('Password confirmation does not match the password.');
        expect(isDisabled(saveButton(wrapper))).toBe(true);
        await pressEnter(fields(wrapper)[1], 'keyup');
        await wrapper.vm.save();

        expect(post).not.toHaveBeenCalled();
        expect(wrapper.emitted()).not.toHaveProperty('password-changed');
    });

    it('blocks a click when the password changed after the confirmation was accepted', async () => {
        const wrapper = open();
        await flushPromises();
        await type(fields(wrapper)[0], 'longenough1');
        await type(fields(wrapper)[1], 'longenough1');
        expect(isDisabled(saveButton(wrapper))).toBe(false);

        // The confirmation field is not revalidated when only the password changes.
        await type(fields(wrapper)[0], 'longenough2');
        expect(isDisabled(saveButton(wrapper))).toBe(false);
        await saveButton(wrapper).trigger('click');
        await flushPromises();

        expect(post).not.toHaveBeenCalled();
        expect(isDisabled(saveButton(wrapper))).toBe(true);
        expect(messages(wrapper)).toContain('Password confirmation does not match the password.');
    });

    it('changes a valid password once with the exact payload', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout'] });
        const wrapper = open();
        await flushPromises();
        await type(fields(wrapper)[0], 'longenough1');
        await type(fields(wrapper)[1], 'longenough1');
        await saveButton(wrapper).trigger('click');
        await flushPromises();

        expect(post).toHaveBeenCalledTimes(1);
        expect(post).toHaveBeenCalledWith('/users/update-password', {
            password: 'longenough1',
            password_confirmation: 'longenough1',
        });
        expect(wrapper.text()).toContain('Password changed successfully!');
        vi.advanceTimersByTime(1000);
        expect(wrapper.emitted()['password-changed']).toHaveLength(1);
    });

    it('shows the server errors and recovers when the server rejects the change', async () => {
        mockAxios(() => failure(422, { errors: { password: ['The password is too weak.'] } }));
        const wrapper = open();
        await flushPromises();
        await type(fields(wrapper)[0], 'longenough1');
        await type(fields(wrapper)[1], 'longenough1');
        await saveButton(wrapper).trigger('click');
        await flushPromises();

        expect(post).toHaveBeenCalledTimes(1);
        expect(wrapper.text()).toContain('The password is too weak.');
        expect(wrapper.text()).not.toContain('Password changed successfully!');
        expect(wrapper.vm.saving).toBe(false);
        expect(isDisabled(saveButton(wrapper))).toBe(false);
        expect(wrapper.emitted()).not.toHaveProperty('password-changed');
    });

    it('refuses Enter after a successful change like the disabled button does', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout'] });
        const wrapper = open();
        await flushPromises();
        await type(fields(wrapper)[0], 'longenough1');
        await type(fields(wrapper)[1], 'longenough1');
        await saveButton(wrapper).trigger('click');
        await flushPromises();

        expect(wrapper.text()).toContain('Password changed successfully!');
        expect(isDisabled(saveButton(wrapper))).toBe(true);
        // The fields stay enabled after success, so Enter still reaches save().
        expect(fields(wrapper)[1].attributes('disabled')).toBeUndefined();

        await pressEnter(fields(wrapper)[1], 'keyup');
        vi.advanceTimersByTime(2000);
        await flushPromises();

        expect(postsTo('/users/update-password')).toHaveLength(1);
        expect(wrapper.emitted()['password-changed']).toHaveLength(1);
    });

    it('sends one request when Enter is pressed twice while the change is pending', async () => {
        mockAxios(() => new Promise(() => {}));
        const wrapper = open();
        await flushPromises();
        await type(fields(wrapper)[0], 'longenough1');
        await type(fields(wrapper)[1], 'longenough1');

        fields(wrapper)[1].trigger('keyup.enter');
        fields(wrapper)[1].trigger('keyup.enter');
        await flushPromises();

        expect(post).toHaveBeenCalledTimes(1);
    });
});

describe('UserSettingsThemes', () => {
    let setVuetifyTheme;
    const commit = vi.fn();

    async function open() {
        mockAxios((url) => Promise.resolve({ status: 200, data: url === '/settings/user/get' ? { vuetifyThemes: null } : {} }));
        setVuetifyTheme = vi.spyOn(ThemeService, 'setVuetifyTheme').mockImplementation(() => {});
        const wrapper = mountForm(
            UserSettingsThemes,
            { language: 'german' },
            { UserSettingsTextStyling: true },
            { $store: { commit } },
        );
        await flushPromises();
        await flushPromises();
        wrapper.vm.selectedTheme = 'light';
        await flushPromises();
        post.mockClear();
        return wrapper;
    }

    const hexInputs = (wrapper) => wrapper.findAll('tbody tr').map((row) => row.find('input[type="text"]'));
    const saveButton = (wrapper) => buttonByText(wrapper, 'Save');
    const savedColors = () => postsTo('/settings/user/update')[0][1].settings.vuetifyThemes;

    it('keeps the stored color and shows the error text for an invalid hex value', async () => {
        const wrapper = await open();
        const before = wrapper.vm.lightTheme[0].value;
        const name = wrapper.vm.lightTheme[0].name;

        await type(hexInputs(wrapper)[0], '#12');
        expect(wrapper.vm.lightTheme[0].value).toBe(before);
        expect(messages(wrapper)).toContain('Invalid hex value.');
        expect(isDisabled(saveButton(wrapper))).toBe(true);

        await type(hexInputs(wrapper)[0], '#GGGGGG');
        expect(wrapper.vm.lightTheme[0].value).toBe(before);
        expect(messages(wrapper)).toContain('Invalid value.');

        // Switching to another theme hides the invalid row and enables Save again;
        // the stored color of the invalid row must still be the old valid one.
        wrapper.vm.selectedTheme = 'dark';
        await flushPromises();
        expect(isDisabled(saveButton(wrapper))).toBe(false);
        await saveButton(wrapper).trigger('click');
        await flushPromises();

        expect(postsTo('/settings/user/update')).toHaveLength(1);
        expect(savedColors().light[name]).toBe(before);
        expect(Object.values(savedColors().light)).not.toContain('#12');
        expect(Object.values(savedColors().light)).not.toContain('#GGGGGG');
    });

    it('stores a valid hex value and saves it once with the exact payload', async () => {
        const wrapper = await open();
        const name = wrapper.vm.lightTheme[0].name;

        await type(hexInputs(wrapper)[0], '#123456');
        expect(wrapper.vm.lightTheme[0].value).toBe('#123456');
        expect(isDisabled(saveButton(wrapper))).toBe(false);
        await saveButton(wrapper).trigger('click');
        await flushPromises();

        expect(postsTo('/settings/user/update')).toEqual([[
            '/settings/user/update',
            { settings: { vuetifyThemes: {
                light: { background: '#123456', primary: '#AB8875', newWordBackground: '#FFFFFF' },
                dark: { background: '#171717', primary: '#D1A58D', newWordBackground: '#252525' },
                eink: { background: '#FFFFFF', primary: '#000000', newWordBackground: '#EEEEEE' },
            } } },
        ]]);
        expect(savedColors().light[name]).toBe('#123456');
        expect(Object.keys(savedColors())).toEqual(['light', 'dark', 'eink']);
        expect(commit).toHaveBeenCalledWith('shared/setVuetifyThemeSettings', savedColors());
        expect(setVuetifyTheme).toHaveBeenCalledTimes(1);
    });

    it('maps each row to its own color even when a later row is edited', async () => {
        const wrapper = await open();
        const last = wrapper.vm.lightTheme.length - 1;
        const before = wrapper.vm.lightTheme[0].value;

        await type(hexInputs(wrapper)[last], '#abcdef');
        expect(wrapper.vm.lightTheme[last].value).toBe('#abcdef');
        expect(wrapper.vm.lightTheme[0].value).toBe(before);
    });

    // Each theme keeps its own rows; an edit in one theme must reach only that theme.
    const themeArrays = { light: 'lightTheme', dark: 'darkTheme', eink: 'einkTheme' };
    const storedValues = (wrapper, theme) => wrapper.vm[themeArrays[theme]].map((color) => color.value);

    it.each([
        ['dark', '#13579b'],
        ['eink', '#2468ac'],
    ])('stores and saves a hex value edited in the %s theme only under that theme', async (theme, hex) => {
        const wrapper = await open();
        const others = Object.keys(themeArrays).filter((key) => key !== theme);
        const name = wrapper.vm[themeArrays[theme]][0].name;
        const before = Object.fromEntries(Object.keys(themeArrays).map((key) => [key, storedValues(wrapper, key)]));
        expect(before[theme][0]).not.toBe(hex);

        // Switch through the rendered theme selector's model binding.
        wrapper.findComponent({ name: 'VSelect' }).vm.$emit('update:modelValue', theme);
        await flushPromises();
        expect(wrapper.vm.selectedTheme).toBe(theme);
        expect(wrapper.find('tbody tr').text()).toContain(name);

        await type(hexInputs(wrapper)[0], '#12');
        expect(storedValues(wrapper, theme)).toEqual(before[theme]);
        expect(messages(wrapper)).toContain('Invalid hex value.');
        expect(isDisabled(saveButton(wrapper))).toBe(true);

        await type(hexInputs(wrapper)[0], hex);
        expect(wrapper.vm[themeArrays[theme]][0].value).toBe(hex);
        expect(storedValues(wrapper, theme).slice(1)).toEqual(before[theme].slice(1));
        others.forEach((other) => expect(storedValues(wrapper, other)).toEqual(before[other]));

        expect(isDisabled(saveButton(wrapper))).toBe(false);
        await saveButton(wrapper).trigger('click');
        await flushPromises();

        expect(postsTo('/settings/user/update')).toHaveLength(1);
        expect(savedColors()[theme][name]).toBe(hex);
        others.forEach((other) => {
            const otherRows = wrapper.vm[themeArrays[other]];
            otherRows.forEach((color, index) => expect(savedColors()[other][color.name]).toBe(before[other][index]));
            expect(Object.values(savedColors()[other])).not.toContain(hex);
        });
    });

    it('shows the error and recovers when the server rejects the save', async () => {
        const wrapper = await open();
        mockAxios(() => failure(500));
        await saveButton(wrapper).trigger('click');
        await flushPromises();

        expect(post).toHaveBeenCalledTimes(1);
        expect(wrapper.text()).toContain('An error has occurred while saving color theme settings.');
        expect(wrapper.vm.saving).toBe(false);
        expect(setVuetifyTheme).not.toHaveBeenCalled();
    });

    it('refuses to save while the form is invalid or a save is pending', async () => {
        const wrapper = await open();
        await type(hexInputs(wrapper)[0], '#12');
        wrapper.vm.save();
        await flushPromises();
        expect(post).not.toHaveBeenCalled();

        await type(hexInputs(wrapper)[0], '#123456');
        mockAxios(() => new Promise(() => {}));
        wrapper.vm.save();
        wrapper.vm.save();
        await flushPromises();
        expect(post).toHaveBeenCalledTimes(1);
    });
});

describe('AdminEditFontTypeDialog', () => {
    const edit = (props = {}) => mountForm(AdminEditFontTypeDialog, {
        modelValue: true,
        id: 3,
        supportedLanguages: ['german', 'french'],
        default: false,
        _name: 'Old font',
        _languages: ['german'],
        ...props,
    });
    const upload = (props = {}) => edit({ id: -1, _name: '', _languages: [], ...props });
    const nameInput = (wrapper) => wrapper.find('input[placeholder="Font name"]');

    it('refuses a one character name when editing', async () => {
        const wrapper = edit();
        await flushPromises();
        expect(isDisabled(buttonByText(wrapper, 'Save'))).toBe(false);

        await type(nameInput(wrapper), 'x');
        expect(messages(wrapper)).toContain('Font name must be between 2 and 128 characters.');
        expect(isDisabled(buttonByText(wrapper, 'Save'))).toBe(true);
        await wrapper.vm.updateFont();

        expect(post).not.toHaveBeenCalled();
        expect(wrapper.emitted()).not.toHaveProperty('fonts-changed');
    });

    it('refuses a non-font file and a missing file when uploading', async () => {
        const wrapper = upload();
        await flushPromises();
        await type(nameInput(wrapper), 'New font');
        expect(isDisabled(buttonByText(wrapper, 'Upload'))).toBe(true);
        await wrapper.vm.uploadFont();

        await chooseFile(wrapper.find('input[type="file"]'), file('bad.txt'));
        expect(messages(wrapper)).toContain('The selected file must be a font file (.otf, .ttf, .woff, .woff2).');
        expect(isDisabled(buttonByText(wrapper, 'Upload'))).toBe(true);
        await wrapper.vm.uploadFont();

        expect(post).not.toHaveBeenCalled();
        expect(wrapper.emitted()).not.toHaveProperty('fonts-changed');
    });

    it('blocks a click on an Upload button that is still enabled after the name was emptied', async () => {
        const wrapper = upload();
        await flushPromises();
        await type(nameInput(wrapper), 'New font');
        await chooseFile(wrapper.find('input[type="file"]'), file('font.ttf'));
        expect(isDisabled(buttonByText(wrapper, 'Upload'))).toBe(false);

        await nameInput(wrapper).setValue('');
        expect(isDisabled(buttonByText(wrapper, 'Upload'))).toBe(false);
        await buttonByText(wrapper, 'Upload').trigger('click');
        await flushPromises();

        expect(post).not.toHaveBeenCalled();
        expect(isDisabled(buttonByText(wrapper, 'Upload'))).toBe(true);
    });

    it('uploads a valid font once with the exact form fields', async () => {
        const wrapper = upload();
        await flushPromises();
        await type(nameInput(wrapper), 'New font');
        await chooseFile(wrapper.find('input[type="file"]'), file('font.ttf'));
        await buttonByText(wrapper, 'Upload').trigger('click');
        await flushPromises();

        expect(post).toHaveBeenCalledTimes(1);
        const [url, form] = post.mock.calls[0];
        expect(url).toBe('/fonts/upload');
        expect([...form.keys()].sort()).toEqual(['fontFile', 'languages', 'name']);
        expect(form.get('name')).toBe('New font');
        expect(form.get('fontFile').name).toBe('font.ttf');
        expect(wrapper.text()).toContain('Font type has been uploaded successfully.');
        expect(wrapper.emitted()['fonts-changed']).toHaveLength(1);
    });

    it('saves a valid edit once with the exact form fields', async () => {
        const wrapper = edit();
        await flushPromises();
        await type(nameInput(wrapper), 'Renamed');
        await buttonByText(wrapper, 'Save').trigger('click');
        await flushPromises();

        expect(post).toHaveBeenCalledTimes(1);
        const [url, form] = post.mock.calls[0];
        expect(url).toBe('/fonts/update');
        expect([...form.keys()].sort()).toEqual(['id', 'languages', 'name']);
        expect(form.get('id')).toBe('3');
        expect(form.get('name')).toBe('Renamed');
        expect(JSON.parse(form.get('languages'))).toEqual(['german']);
        expect(wrapper.emitted()['fonts-changed']).toHaveLength(1);
    });

    it('shows the error and recovers when the server rejects the save or the upload', async () => {
        mockAxios(() => failure(422, { errors: {} }));
        const wrapper = edit();
        await flushPromises();
        await buttonByText(wrapper, 'Save').trigger('click');
        await flushPromises();

        expect(post).toHaveBeenCalledTimes(1);
        expect(wrapper.text()).toContain('An error has occured while saving the font type.');
        expect(wrapper.vm.saving).toBe(false);
        expect(isDisabled(buttonByText(wrapper, 'Save'))).toBe(false);
        expect(wrapper.emitted()).not.toHaveProperty('fonts-changed');

        mockAxios(() => failure(500));
        const uploadWrapper = upload();
        await flushPromises();
        await type(nameInput(uploadWrapper), 'New font');
        await chooseFile(uploadWrapper.find('input[type="file"]'), file('font.woff2'));
        await buttonByText(uploadWrapper, 'Upload').trigger('click');
        await flushPromises();
        expect(post).toHaveBeenCalledTimes(1);
        expect(uploadWrapper.text()).toContain('An error has occured while uploading the font type.');
    });

    it('sends one request when the upload is started twice before the first answer', async () => {
        mockAxios(() => new Promise(() => {}));
        const wrapper = upload();
        await flushPromises();
        await type(nameInput(wrapper), 'New font');
        await chooseFile(wrapper.find('input[type="file"]'), file('font.ttf'));

        wrapper.vm.uploadFont();
        wrapper.vm.uploadFont();
        await flushPromises();

        expect(post).toHaveBeenCalledTimes(1);
    });

    it('refuses an upload for a default font even with a valid name and file', async () => {
        const wrapper = upload({ default: true, _name: 'Default font' });
        await flushPromises();
        await chooseFile(wrapper.find('input[type="file"]'), file('font.ttf'));
        expect(isDisabled(buttonByText(wrapper, 'Upload'))).toBe(true);

        await wrapper.vm.uploadFont();

        expect(post).not.toHaveBeenCalled();
    });

    it('sends one request when the save is started twice, and none for a default font', async () => {
        mockAxios(() => new Promise(() => {}));
        const wrapper = edit();
        await flushPromises();
        wrapper.vm.updateFont();
        wrapper.vm.updateFont();
        await flushPromises();
        expect(post).toHaveBeenCalledTimes(1);

        mockAxios();
        const defaultFont = edit({ default: true });
        await flushPromises();
        await defaultFont.vm.updateFont();
        expect(post).not.toHaveBeenCalled();
    });
});

describe('AdminEditUserDialog', () => {
    const create = (props = {}) => mountForm(AdminEditUserDialog, { modelValue: true, ...props });
    const field = (wrapper, placeholder) => wrapper.find(`input[placeholder="${placeholder}"]`);
    const addButton = (wrapper) => buttonByText(wrapper, 'Add user');

    async function fillValid(wrapper) {
        await type(field(wrapper, 'Name'), 'New User');
        await type(field(wrapper, 'E-mail address'), 'new.user@example.com');
        await type(field(wrapper, 'Password'), 'longenough1');
        await type(field(wrapper, 'Confirm password'), 'longenough1');
    }

    it('refuses an empty user, a short name, a bad e-mail and a short password without a request', async () => {
        const wrapper = create();
        await flushPromises();

        expect(isDisabled(addButton(wrapper))).toBe(true);
        await wrapper.vm.save();
        await pressEnter(field(wrapper, 'Name'), 'keyup');
        expect(post).not.toHaveBeenCalled();
        expect(messages(wrapper)).toEqual(expect.arrayContaining([
            'Name must be between 2 and 64 characters.',
            'Invalid e-mail.',
            'Password must be between 8 and 32 characters.',
        ]));

        await type(field(wrapper, 'Name'), 'x');
        await type(field(wrapper, 'E-mail address'), 'not-an-email');
        await type(field(wrapper, 'Password'), 'short');
        await type(field(wrapper, 'Confirm password'), 'short');
        expect(isDisabled(addButton(wrapper))).toBe(true);
        for (const placeholder of ['Name', 'E-mail address', 'Password', 'Confirm password']) {
            await pressEnter(field(wrapper, placeholder), 'keyup');
        }
        await wrapper.vm.save();

        expect(post).not.toHaveBeenCalled();
        expect(wrapper.emitted()).not.toHaveProperty('user-saved');
    });

    it('blocks a click when the password changed after the confirmation was accepted', async () => {
        const wrapper = create();
        await flushPromises();
        await fillValid(wrapper);
        expect(isDisabled(addButton(wrapper))).toBe(false);

        await type(field(wrapper, 'Password'), 'longenough2');
        expect(isDisabled(addButton(wrapper))).toBe(false);
        await addButton(wrapper).trigger('click');
        await flushPromises();

        expect(post).not.toHaveBeenCalled();
        expect(isDisabled(addButton(wrapper))).toBe(true);
    });

    it('creates a valid user once with the exact payload', async () => {
        const wrapper = create();
        await flushPromises();
        await fillValid(wrapper);
        await addButton(wrapper).trigger('click');
        await flushPromises();

        expect(post).toHaveBeenCalledTimes(1);
        expect(post).toHaveBeenCalledWith('/users/create', {
            userId: -1,
            name: 'New User',
            email: 'new.user@example.com',
            isAdmin: false,
            password: 'longenough1',
            password_confirmation: 'longenough1',
        });
        expect(wrapper.emitted()['user-saved']).toHaveLength(1);
    });

    it('updates a valid existing user without password fields', async () => {
        const wrapper = create({ _userId: 5, _name: 'Old Name', _email: 'old@example.com', _isAdmin: 1 });
        await flushPromises();
        expect(wrapper.findAll('input[type="password"]')).toHaveLength(0);
        expect(isDisabled(buttonByText(wrapper, 'Save'))).toBe(false);

        await type(field(wrapper, 'Name'), 'Other Name');
        await buttonByText(wrapper, 'Save').trigger('click');
        await flushPromises();

        expect(post).toHaveBeenCalledTimes(1);
        expect(post).toHaveBeenCalledWith('/users/update', {
            userId: 5,
            name: 'Other Name',
            email: 'old@example.com',
            isAdmin: true,
        });
    });

    it('shows the server errors and recovers when the server rejects the save', async () => {
        mockAxios(() => failure(422, { errors: { email: ['The email has already been taken.'] } }));
        const wrapper = create();
        await flushPromises();
        await fillValid(wrapper);
        await addButton(wrapper).trigger('click');
        await flushPromises();

        expect(post).toHaveBeenCalledTimes(1);
        expect(wrapper.text()).toContain('The email has already been taken.');
        expect(wrapper.vm.saving).toBe(false);
        expect(isDisabled(addButton(wrapper))).toBe(false);
        expect(wrapper.emitted()).not.toHaveProperty('user-saved');
    });

    it('sends one request when Enter is pressed twice while the save is pending', async () => {
        mockAxios(() => new Promise(() => {}));
        const wrapper = create();
        await flushPromises();
        await fillValid(wrapper);

        field(wrapper, 'Confirm password').trigger('keyup.enter');
        field(wrapper, 'Confirm password').trigger('keyup.enter');
        await flushPromises();

        expect(post).toHaveBeenCalledTimes(1);
    });
});

// Vuetify 3 validators return Promises. A call whose result is read as a boolean is always
// truthy, so every `validate()` on a ref must be awaited, except the three calls that only
// show the error messages and ignore the result.
describe('validate() call sites', () => {
    const root = path.resolve(process.cwd(), 'resources/js');

    function sources(directory) {
        return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
            const entryPath = path.join(directory, entry.name);
            if (entry.isDirectory()) return sources(entryPath);
            return /\.(vue|js)$/.test(entry.name) ? [entryPath] : [];
        });
    }

    const calls = sources(root).flatMap((source) => {
        const lines = fs.readFileSync(source, 'utf8').split('\n');
        return lines.flatMap((line, index) => (
            line.includes('.validate(') && !line.trim().startsWith('//')
                ? [{ file: path.relative(root, source), text: line.trim() }]
                : []
        ));
    });

    it('awaits every result that is read and keeps exactly the known unused calls', () => {
        const awaited = calls.filter((call) => /await\b[^;]*\.validate\(/.test(call.text));
        const unused = calls.filter((call) => /^this\.\$refs\.[\w.]+\.validate\(\);$/.test(call.text));

        expect(calls).toHaveLength(awaited.length + unused.length);
        expect(awaited.map((call) => call.file).sort()).toEqual([
            'components/Admin/AdminEditFontTypeDialog.vue',
            'components/Admin/AdminEditUserDialog.vue',
            'components/Library/EditBookChapterDialog.vue',
            'components/Library/EditBookDialog.vue',
            'components/Login/LoginForm.vue',
            'components/UserSettings/ChangePasswordDialog.vue',
            'components/Vocabulary/VocabularyImportDialog.vue',
        ]);
        expect(unused.map((call) => call.file).sort()).toEqual([
            'components/Library/EditBookChapterDialog.vue',
            'components/Library/EditBookChapterDialog.vue',
            'components/Library/Import/ImportSource/ImportWebsiteSource.vue',
        ]);
    });

    it('contains no validate result read as a boolean', () => {
        calls.forEach((call) => {
            expect(call.text).not.toMatch(/!\s*this\.\$refs\.[\w.\[\]]+\.validate\(/);
            expect(call.text).not.toMatch(/if\s*\(\s*this\.\$refs\.[\w.\[\]]+\.validate\(/);
            expect(call.text).not.toMatch(/=\s*this\.\$refs\.[\w.\[\]]+\.validate\(/);
        });
    });

    it('no longer reads the file input through the Vuetify 2 $refs.input member', () => {
        const source = fs.readFileSync(path.join(root, 'components/Library/EditBookDialog.vue'), 'utf8');
        expect(source).not.toMatch(/\$refs\.image\.\$refs\.input/);
        expect(source).not.toMatch(/\$refs\.[\w.]+\.\$refs\.input/);
    });

    it('leaves no bare template wrapper in the password dialog', () => {
        const source = fs.readFileSync(path.join(root, 'components/UserSettings/ChangePasswordDialog.vue'), 'utf8');
        const form = source.match(/<v-form[\s\S]*<\/v-form>/)[0];
        expect(form).toContain('type="password"');
        expect(form).not.toMatch(/<template\b/);
    });
});
