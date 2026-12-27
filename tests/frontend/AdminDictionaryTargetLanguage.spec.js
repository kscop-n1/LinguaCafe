import { flushPromises, mount, config } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';
import * as directives from 'vuetify/directives';
import { defineComponent, h } from 'vue';
import AdminEditDictionaryDialog from '../../resources/js/components/Admin/AdminEditDictionaryDialog.vue';
import AdminMyMemoryDictionaryCreation from '../../resources/js/components/Admin/AdminMyMemoryDictionaryCreation.vue';
import AdminDeeplDictionaryCreation from '../../resources/js/components/Admin/AdminDeeplDictionaryCreation.vue';
import AdminCustomApiDictionaryCreation from '../../resources/js/components/Admin/AdminCustomApiDictionaryCreation.vue';
import AdminLibreTranslateDictionaryCreation from '../../resources/js/components/Admin/AdminLibreTranslateDictionaryCreation.vue';

// The shared setup stubs layout primitives; these tests need the real v-select, v-card and v-alert.
config.global.stubs = {};

globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
};
globalThis.visualViewport = { width: 1024, height: 768, offsetLeft: 0, offsetTop: 0, addEventListener() {}, removeEventListener() {} };

const appMixin = {
    computed: { dialogValue() { return this.modelValue; } },
    methods: { updateValue(value) { this.$emit('update:modelValue', value); } },
};
const dialogStub = defineComponent({
    props: { modelValue: Boolean },
    render() { return h('div', { class: 'dialog-stub' }, this.$slots.default?.()); },
});

const languages = ['English', 'French', 'Dutch'];
const responses = {
    '/config/get/linguacafe.languages.supported_languages': ['German', 'Spanish'],
    '/config/get/linguacafe.languages.supported_target_languages': languages,
    '/config/get/linguacafe.languages.deepl_supported_target_languages': languages,
    '/config/get/linguacafe.languages.my_memory_supported_target_languages': { English: 'en', French: 'fr', Dutch: 'nl' },
    '/config/get/linguacafe.languages.libre_translate_language_codes': { English: 'en', French: 'fr', Dutch: 'nl' },
};
const expectedNames = ['english', 'french', 'dutch'];

let stored;
let post;
let wrappers = [];

function mockAxios(postHandler) {
    post = vi.fn((url, data) => postHandler(url, data));
    globalThis.axios = {
        all: (promises) => Promise.all(promises),
        spread: (callback) => (values) => callback(...values),
        post,
        get: vi.fn((url) => Promise.resolve({
            data: url.startsWith('/dictionaries/get/') ? { ...stored } : responses[url],
        })),
    };
}

function mountComponent(component, props, extra = {}) {
    const wrapper = mount(component, {
        attachTo: document.body,
        props,
        global: {
            plugins: [createVuetify({ components, directives })],
            mixins: [appMixin],
            stubs: { VDialog: dialogStub },
        },
        ...extra,
    });
    wrappers.push(wrapper);
    return wrapper;
}

// The target language select is the last select in every dialog.
const targetSelect = (wrapper) => wrapper.findAllComponents(components.VSelect).at(-1);

async function openMenu(wrapper) {
    await targetSelect(wrapper).find('.v-field').trigger('mousedown');
    await flushPromises();
    return [...document.body.querySelectorAll('.v-overlay-container .v-list-item')];
}
const optionText = (option) => option.textContent.replace(/\s+/g, ' ').trim();
const button = (wrapper, label) => wrapper.findAllComponents(components.VBtn).find((candidate) => candidate.text().trim() === label);

afterEach(() => {
    wrappers.forEach((wrapper) => wrapper.unmount());
    wrappers = [];
    document.body.innerHTML = '';
});

// Asserts the closed select and the real open menu show each language once, with its flag.
async function expectMenu(wrapper, selected) {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const select = targetSelect(wrapper);
    expect(select.find('.v-select__selection').text()).toBe(selected);
    expect(select.find('img').attributes('src')).toBe('/images/flags/' + selected + '.png');
    expect(select.find('input').element.value).toBe(selected);

    const options = await openMenu(wrapper);
    expect(options.map(optionText)).toEqual(expectedNames);
    options.forEach((option, index) => {
        expect(option.querySelectorAll('img')).toHaveLength(1);
        expect(option.querySelector('img').getAttribute('src')).toBe('/images/flags/' + expectedNames[index] + '.png');
        expect(option.querySelectorAll('.text-capitalize')).toHaveLength(1);
        expect(option.querySelector('.text-capitalize').textContent.trim()).toBe(expectedNames[index]);
    });
    expect(warn.mock.calls.filter((call) => String(call[0]).includes('Invalid prop'))).toEqual([]);
    warn.mockRestore();
    return options;
}

describe('edit dictionary dialog: target language field', () => {
    const base = { id: 5, name: 'Duden', source_language: 'german', target_language: 'english', color: '#112233', enabled: true };
    const variants = {
        offline: { type: 'offline', database_table_name: 'dict_duden' },
        my_memory: { type: 'my_memory', database_table_name: 'API', name: 'MyMemory' },
        deepl: { type: 'deepl', database_table_name: 'API', name: 'DeepL DE - EN' },
    };

    for (const [variant, fields] of Object.entries(variants)) {
        it(`shows and selects languages in the open ${variant} menu and posts the chosen one`, async () => {
            stored = { ...base, ...fields };
            mockAxios(() => Promise.resolve({ status: 200, data: {} }));
            const wrapper = mountComponent(AdminEditDictionaryDialog, { modelValue: true, dictionaryId: 5 });
            await flushPromises();

            const options = await expectMenu(wrapper, 'english');
            options[2].click();
            await flushPromises();
            expect(targetSelect(wrapper).props('modelValue')).toBe('dutch');
            expect(targetSelect(wrapper).find('.v-select__selection').text()).toBe('dutch');

            await button(wrapper, 'Save').trigger('click');
            await flushPromises();
            expect(post.mock.calls[0][0]).toBe('/dictionaries/update');
            expect(post.mock.calls[0][1]).toMatchObject({ id: 5, target_language: 'dutch' });
        });
    }

    it('shows an error alert when saving fails and Save works again', async () => {
        stored = { ...base, ...variants.offline };
        mockAxios(() => Promise.reject({ response: { status: 500, data: {} } }));
        const wrapper = mountComponent(AdminEditDictionaryDialog, { modelValue: true, dictionaryId: 5 });
        await flushPromises();
        expect(wrapper.findComponent(components.VAlert).exists()).toBe(false);

        await button(wrapper, 'Save').trigger('click');
        await flushPromises();

        const alert = wrapper.findComponent(components.VAlert);
        expect(alert.exists()).toBe(true);
        expect(alert.props('type')).toBe('error');
        expect(alert.text()).toBe('An error has occurred while saving the dictionary.');
        expect(document.body.textContent).toContain('Edit dictionary');
        expect(document.body.textContent).not.toContain('Dictionary saved successfully.');
        expect(button(wrapper, 'Save').attributes('disabled')).toBeUndefined();

        // a second attempt can succeed, and then only the success message remains
        post.mockImplementation(() => Promise.resolve({ status: 200, data: {} }));
        await button(wrapper, 'Save').trigger('click');
        await flushPromises();
        expect(post).toHaveBeenCalledTimes(2);
        expect(document.body.textContent).toContain('Dictionary saved successfully.');
        expect(document.body.textContent).not.toContain('An error has occurred');
    });
});

describe('create dictionary dialogs: target language field', () => {
    const creations = [
        { name: 'MyMemory', component: AdminMyMemoryDictionaryCreation, props: {}, url: '/dictionaries/create-my-memory' },
        { name: 'DeepL', component: AdminDeeplDictionaryCreation, props: { language: 'german' }, url: '/dictionaries/create-deepl' },
        { name: 'custom API', component: AdminCustomApiDictionaryCreation, props: { language: 'german' }, url: '/dictionaries/create-custom-api' },
        { name: 'LibreTranslate', component: AdminLibreTranslateDictionaryCreation, props: {}, url: '/dictionaries/create-libre-translate' },
    ];

    for (const { name, component, props, url } of creations) {
        it(`${name}: open menu shows each language once, and clicking one changes the posted target`, async () => {
            mockAxios(() => Promise.resolve({ status: 200, data: {} }));
            const wrapper = mountComponent(component, props);
            await flushPromises();

            const options = await expectMenu(wrapper, 'english');
            options[1].click();
            await flushPromises();
            expect(targetSelect(wrapper).props('modelValue')).toBe('french');
            expect(targetSelect(wrapper).find('.v-select__selection').text()).toBe('french');

            await button(wrapper, 'Create').trigger('click');
            await flushPromises();
            expect(post.mock.calls[0][0]).toBe(url);
            expect(post.mock.calls[0][1]).toMatchObject({ targetLanguage: 'french' });
        });
    }
});
