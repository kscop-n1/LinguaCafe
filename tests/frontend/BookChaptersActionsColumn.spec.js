import { flushPromises, mount, config } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';
import * as directives from 'vuetify/directives';
import BookChapters from '../../resources/js/components/Library/BookChapters.vue';

// The shared setup stubs layout primitives; this test needs the real table.
config.global.stubs = {};

globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
};
globalThis.visualViewport = { width: 1024, height: 768, offsetLeft: 0, offsetTop: 0, addEventListener() {}, removeEventListener() {} };

const wordCount = { total: 10, unique: 5, known: 1, highlighted: 2, new: 3 };
const chapters = [
    { id: 1, name: 'Uno', read_count: 2, processing_status: 'processed', wordCount },
    { id: 2, name: 'Capítulo_sin_espacios_extremadamente_largo_para_comprobar_el_ajuste_de_texto', read_count: 0, processing_status: 'processed', wordCount },
    { id: 3, name: 'Importando', read_count: 0, processing_status: 'unprocessed' },
    { id: 4, name: 'Fallido', read_count: 0, processing_status: 'failed' },
];

let wrappers = [];

function mountTable(pending = false) {
    const response = Promise.resolve({ data: { book: { id: 7, name: 'Libro' }, chapters: chapters.map((c) => ({ ...c })), total: chapters.length } });
    globalThis.axios = {
        post: vi.fn(() => (pending ? new Promise(() => {}) : response)),
        get: vi.fn(() => Promise.resolve({ data: [] })),
    };
    const wrapper = mount(BookChapters, {
        attachTo: document.body,
        props: { bookId: 7, wordCountDisplayType: 0 },
        global: {
            plugins: [createVuetify({ components, directives })],
            mocks: {
                $store: { getters: { 'shared/echo': { private: () => ({ listen: () => {}, stopListening: () => {} }) }, 'shared/userUuid': 'u' } },
            },
        },
    });
    wrappers.push(wrapper);
    return wrapper;
}

afterEach(() => {
    wrappers.forEach((wrapper) => wrapper.unmount());
    wrappers = [];
});

describe('chapter table actions column class', () => {
    it('passes the class to the header and keeps the 96px width', async () => {
        const wrapper = mountTable();
        await flushPromises();
        const headers = wrapper.findComponent(components.VDataTableServer).props('headers');
        const actions = headers[headers.length - 1];
        expect(actions.title).toBe('Actions');
        expect(actions.width).toBe('96px');
        expect(actions.sortable).toBe(false);
        expect(actions.headerProps).toEqual({ class: 'chapter-actions-column' });
        expect(actions.cellProps).toEqual({ class: 'chapter-actions-column' });
    });

    it('renders the class on the Actions header and on every row cell, and nowhere else', async () => {
        const wrapper = mountTable();
        await flushPromises();
        const marked = wrapper.findAll('.chapter-actions-column');
        const ths = wrapper.findAll('thead th.chapter-actions-column');
        expect(ths.length).toBe(1);
        expect(ths[0].text()).toBe('Actions');
        const tds = wrapper.findAll('tbody td.chapter-actions-column');
        expect(tds.length).toBe(chapters.length);
        tds.forEach((td) => expect(td.find('.chapter-actions').exists()).toBe(true));
        expect(marked.length).toBe(1 + chapters.length);
        expect(wrapper.findAll('tbody td').length).toBe(chapters.length * 8);
        expect(wrapper.findAll('tbody td:not(.chapter-actions-column) .chapter-actions').length).toBe(0);
    });

    it('does not mark the loading row', async () => {
        const wrapper = mountTable(true);
        await flushPromises();
        const progress = wrapper.findAll('thead tr.v-data-table-progress th');
        expect(progress.length).toBe(1);
        expect(progress[0].classes()).not.toContain('chapter-actions-column');
        expect(wrapper.findAll('thead th.chapter-actions-column').length).toBe(1);
    });
});
