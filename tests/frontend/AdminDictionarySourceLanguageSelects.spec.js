import { flushPromises, mount, config } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';
import * as directives from 'vuetify/directives';
import AdminExternalDictionaryImport from '../../resources/js/components/Admin/AdminExternalDictionaryImport.vue';
import AdminMyMemoryDictionaryCreation from '../../resources/js/components/Admin/AdminMyMemoryDictionaryCreation.vue';
import AdminDeeplDictionaryCreation from '../../resources/js/components/Admin/AdminDeeplDictionaryCreation.vue';
import AdminCustomApiDictionaryCreation from '../../resources/js/components/Admin/AdminCustomApiDictionaryCreation.vue';
import AdminLibreTranslateDictionaryCreation from '../../resources/js/components/Admin/AdminLibreTranslateDictionaryCreation.vue';

// The shared setup stubs layout primitives; these tests need the real v-select and v-card.
config.global.stubs = {};

globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
};
globalThis.visualViewport = { width: 1024, height: 768, offsetLeft: 0, offsetTop: 0, addEventListener() {}, removeEventListener() {} };

const sourceNames = ['german', 'spanish', 'french'];
const targetNames = ['english', 'french', 'dutch', 'german'];
const responses = {
    '/config/get/linguacafe.languages.supported_languages': ['German', 'Spanish', 'French'],
    '/config/get/linguacafe.languages.supported_target_languages': ['English', 'French', 'Dutch', 'German'],
    '/config/get/linguacafe.languages.deepl_supported_target_languages': ['English', 'French', 'Dutch', 'German'],
    '/config/get/linguacafe.languages.my_memory_supported_target_languages': { German: 'de', Spanish: 'es', French: 'fr', English: 'en', Dutch: 'nl' },
    '/config/get/linguacafe.languages.libre_translate_language_codes': { German: 'de', Spanish: 'es', French: 'fr', English: 'en', Dutch: 'nl' },
    '/config/get/linguacafe.languages.database_name_language_codes': { german: 'de', spanish: 'es', french: 'fr', english: 'en', dutch: 'nl' },
};

let post;
let wrappers = [];

function mockAxios() {
    post = vi.fn(() => Promise.resolve({ status: 200, data: { status: 'success' } }));
    globalThis.axios = {
        all: (promises) => Promise.all(promises),
        spread: (callback) => (values) => callback(...values),
        post,
        get: vi.fn((url) => Promise.resolve({ data: responses[url] })),
    };
}

async function mountComponent(component, props) {
    mockAxios();
    const wrapper = mount(component, {
        attachTo: document.body,
        props,
        global: { plugins: [createVuetify({ components, directives })] },
    });
    wrappers.push(wrapper);
    await flushPromises();
    return wrapper;
}

const optionText = (option) => option.textContent.replace(/\s+/g, ' ').trim();
const button = (wrapper, label) => wrapper.findAllComponents(components.VBtn).find((candidate) => candidate.text().trim() === label);

async function openMenu(select) {
    await select.find('.v-field').trigger('mousedown');
    await flushPromises();
    return [...document.body.querySelectorAll('.v-overlay-container .v-list-item')];
}

afterEach(() => {
    wrappers.forEach((wrapper) => wrapper.unmount());
    wrappers = [];
    document.body.innerHTML = '';
});

// Asserts the closed select and the real open menu show each language once, with its flag and capitalised name.
async function expectSelect(select, selected, expectedNames) {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(select.find('.v-select__selection').text()).toBe(selected);
    expect(select.findAll('img')).toHaveLength(1);
    expect(select.find('img').attributes('src')).toBe('/images/flags/' + selected + '.png');
    expect(select.find('input').element.value).toBe(selected);

    const options = await openMenu(select);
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

describe('dictionary import wizard: language selects', () => {
    async function importWizard() {
        const wrapper = await mountComponent(AdminExternalDictionaryImport, { language: 'german' });
        return { wrapper, selects: wrapper.findAllComponents(components.VSelect) };
    }

    it('has exactly the source and target selects', async () => {
        const { selects } = await importWizard();
        expect(selects).toHaveLength(2);
    });

    it('source select shows its options and clicking one changes the model and the posted sourceLanguage', async () => {
        const { wrapper, selects } = await importWizard();
        const options = await expectSelect(selects[0], 'german', sourceNames);
        options[1].click();
        await flushPromises();
        expect(selects[0].props('modelValue')).toBe('spanish');
        expect(selects[0].find('.v-select__selection').text()).toBe('spanish');

        wrapper.vm.dictionary.file = new File(['a|b'], 'd.csv');
        wrapper.vm.importDictionary();
        const body = post.mock.calls[0][1];
        expect(post.mock.calls[0][0]).toBe('/dictionaries/import-csv-file');
        expect(body.get('sourceLanguage')).toBe('spanish');
        expect(body.get('targetLanguage')).toBe('english');
    });

    it('target select shows its options and clicking one changes the model and the posted targetLanguage', async () => {
        const { wrapper, selects } = await importWizard();
        const options = await expectSelect(selects[1], 'english', targetNames);
        options[2].click();
        await flushPromises();
        expect(selects[1].props('modelValue')).toBe('dutch');
        expect(selects[1].find('.v-select__selection').text()).toBe('dutch');

        wrapper.vm.dictionary.file = new File(['a|b'], 'd.csv');
        wrapper.vm.importDictionary();
        const body = post.mock.calls[0][1];
        expect(body.get('targetLanguage')).toBe('dutch');
        expect(body.get('sourceLanguage')).toBe('german');
    });
});

describe('create dictionary dialogs: source language select', () => {
    const creations = [
        { name: 'MyMemory', component: AdminMyMemoryDictionaryCreation, props: { language: 'german' }, url: '/dictionaries/create-my-memory', names: ['german', 'spanish', 'french', 'english', 'dutch'] },
        { name: 'DeepL', component: AdminDeeplDictionaryCreation, props: { language: 'german' }, url: '/dictionaries/create-deepl', names: sourceNames },
        { name: 'custom API', component: AdminCustomApiDictionaryCreation, props: { language: 'german' }, url: '/dictionaries/create-custom-api', names: targetNames },
        { name: 'LibreTranslate', component: AdminLibreTranslateDictionaryCreation, props: { language: 'german' }, url: '/dictionaries/create-libre-translate', names: ['german', 'spanish', 'french', 'english', 'dutch'] },
    ];

    for (const { name, component, props, url, names } of creations) {
        it(`${name}: open menu shows each source language once, and clicking one changes the posted source`, async () => {
            const wrapper = await mountComponent(component, props);
            const source = wrapper.findAllComponents(components.VSelect)[0];
            const initial = source.props('modelValue');
            const options = await expectSelect(source, initial, names);

            const pick = names.findIndex((candidate) => candidate !== initial && candidate !== 'english');
            options[pick].click();
            await flushPromises();
            expect(source.props('modelValue')).toBe(names[pick]);
            expect(source.find('.v-select__selection').text()).toBe(names[pick]);

            // a different source than target keeps the form valid
            await button(wrapper, 'Create').trigger('click');
            await flushPromises();
            expect(post.mock.calls[0][0]).toBe(url);
            expect(post.mock.calls[0][1]).toMatchObject({ sourceLanguage: names[pick] });
        });
    }
});

describe('create dictionary dialogs: flag images while the language list loads', () => {
    const dialogs = [
        { name: 'MyMemory', component: AdminMyMemoryDictionaryCreation },
        { name: 'DeepL', component: AdminDeeplDictionaryCreation },
        { name: 'custom API', component: AdminCustomApiDictionaryCreation },
        { name: 'LibreTranslate', component: AdminLibreTranslateDictionaryCreation },
    ];

    for (const { name, component } of dialogs) {
        it(`${name}: no flag image or undefined.png src exists until the languages have loaded`, async () => {
            mockAxios();
            let release;
            const gate = new Promise((resolve) => { release = resolve; });
            globalThis.axios.get = vi.fn((url) => gate.then(() => ({ data: responses[url] })));
            const wrapper = mount(component, {
                attachTo: document.body,
                props: { language: 'german' },
                global: { plugins: [createVuetify({ components, directives })] },
            });
            wrappers.push(wrapper);
            await flushPromises();

            expect(document.body.innerHTML).not.toContain('undefined.png');
            expect(wrapper.findAll('img[src*="/images/flags/"]')).toHaveLength(0);

            release();
            await flushPromises();
            expect(document.body.innerHTML).not.toContain('undefined.png');
            expect(wrapper.findAll('img[src*="/images/flags/"]').length).toBeGreaterThan(0);
        });
    }
});
