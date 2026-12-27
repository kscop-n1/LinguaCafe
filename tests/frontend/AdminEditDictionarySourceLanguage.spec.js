import { flushPromises, mount, config } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';
import * as directives from 'vuetify/directives';
import { defineComponent, h } from 'vue';
import AdminEditDictionaryDialog from '../../resources/js/components/Admin/AdminEditDictionaryDialog.vue';

// The shared setup stubs layout primitives; this test needs the real v-select and v-card.
config.global.stubs = {};

globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
};

// jsdom has no visual viewport; the select's own menu reads it when it mounts.
globalThis.visualViewport = { width: 1024, height: 768, offsetLeft: 0, offsetTop: 0, addEventListener() {}, removeEventListener() {} };

const appMixin = {
    computed: { dialogValue() { return this.modelValue; } },
    methods: { updateValue(value) { this.$emit('update:modelValue', value); } },
};
const dialogStub = defineComponent({
    props: { modelValue: Boolean },
    render() { return h('div', { class: 'dialog-stub' }, this.$slots.default?.()); },
});

// Menus (help popups, colour picker) are not under test; keep only their activator.
const menuStub = defineComponent({
    render() { return h('span', this.$slots.activator?.({ props: {} })); },
});

let stored;
let post;
let saved;
let wrappers = [];

function mockAxios(postHandler) {
    const responses = {
        '/config/get/linguacafe.languages.supported_languages': ['German', 'French', 'Spanish'],
        '/config/get/linguacafe.languages.supported_target_languages': ['English'],
        '/config/get/linguacafe.languages.deepl_supported_target_languages': ['English'],
        '/config/get/linguacafe.languages.my_memory_supported_target_languages': { English: 'en' },
    };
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

async function open() {
    saved = vi.fn();
    const wrapper = mount(AdminEditDictionaryDialog, {
        attachTo: document.body,
        props: { modelValue: true, dictionaryId: 5, onDictionarySaved: saved },
        global: {
            plugins: [createVuetify({ components, directives })],
            mixins: [appMixin],
            stubs: { VDialog: dialogStub, VMenu: menuStub },
        },
    });
    wrappers.push(wrapper);
    await flushPromises();
    return wrapper;
}

const sourceSelect = (wrapper) => wrapper.findAllComponents(components.VSelect)[0];
const save = (wrapper) => wrapper.findAllComponents(components.VBtn).find((button) => button.text().includes('Save'));

afterEach(() => {
    wrappers.forEach((wrapper) => wrapper.unmount());
    wrappers = [];
    document.body.innerHTML = '';
    vi.useRealTimers();
});

describe('edit dictionary dialog: source language field', () => {
    stored = null;
    const baseDictionary = { id: 5, type: 'offline', name: 'Duden', database_table_name: 'dict_duden', source_language: 'german', target_language: 'english', color: '#112233', enabled: true };

    it('renders the label and a select bound to the dictionary language', async () => {
        stored = { ...baseDictionary };
        mockAxios(() => Promise.resolve({ status: 200, data: {} }));
        const wrapper = await open();

        const label = [...document.body.querySelectorAll('label')].find((element) => element.textContent.trim().startsWith('Source language'));
        expect(label).toBeDefined();
        const select = sourceSelect(wrapper);
        expect(select.exists()).toBe(true);
        // A native <template> element is display:none in browsers, so neither may sit inside one.
        expect(label.closest('template')).toBeNull();
        expect(select.element.closest('template')).toBeNull();
        expect(select.props('modelValue')).toBe('german');
        expect(select.props('items').map((item) => item.name)).toEqual(['german', 'french', 'spanish']);
        expect(select.props('disabled')).toBe(false);
        // the chosen language is visible in the closed select, with its flag
        expect(select.text()).toBe('german');
        expect(select.find('img').attributes('src')).toBe('/images/flags/german.png');
    });

    it('saves the changed language and shows it when the dialog is opened again', async () => {
        stored = { ...baseDictionary };
        mockAxios((url, data) => {
            stored = { ...data };
            return Promise.resolve({ status: 200, data: {} });
        });
        const wrapper = await open();

        sourceSelect(wrapper).vm.$emit('update:modelValue', 'french');
        await flushPromises();
        expect(sourceSelect(wrapper).props('modelValue')).toBe('french');

        await save(wrapper).trigger('click');
        await flushPromises();
        expect(post).toHaveBeenCalledTimes(1);
        expect(post.mock.calls[0][0]).toBe('/dictionaries/update');
        expect(post.mock.calls[0][1]).toMatchObject({ id: 5, source_language: 'french' });
        expect(saved).toHaveBeenCalledTimes(1);

        const reopened = await open();
        expect(sourceSelect(reopened).props('modelValue')).toBe('french');
    });

    it('keeps the chosen value and shows no success message when saving fails', async () => {
        stored = { ...baseDictionary };
        mockAxios(() => Promise.reject({ response: { status: 500, data: {} } }));
        const wrapper = await open();

        sourceSelect(wrapper).vm.$emit('update:modelValue', 'spanish');
        await flushPromises();
        await save(wrapper).trigger('click');
        await flushPromises();

        expect(saved).not.toHaveBeenCalled();
        expect(wrapper.text()).not.toContain('Dictionary saved successfully.');
        expect(sourceSelect(wrapper).props('modelValue')).toBe('spanish');
        expect(save(wrapper).attributes('disabled')).toBeUndefined();
    });

    it('is locked for the JMDict dictionary', async () => {
        stored = { ...baseDictionary, name: 'JMDict', source_language: 'japanese' };
        mockAxios(() => Promise.resolve({ status: 200, data: {} }));
        const wrapper = await open();

        expect(sourceSelect(wrapper).props('disabled')).toBe(true);
    });
});
