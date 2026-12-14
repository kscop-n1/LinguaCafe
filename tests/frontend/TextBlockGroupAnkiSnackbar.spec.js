import { flushPromises, mount } from '@vue/test-utils';
import { createStore } from 'vuex';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';
import TextBlockGroup from '../../resources/js/components/Text/TextBlockGroup.vue';

const passthrough = { template: '<div><slot /></div>' };

function text() {
    return {
        words: [{
            word: 'naranjas', uniqueWordIndex: 0, sentence_index: 0, phrase_ids: [], phraseIndexes: [], subtitleIndex: -1, stage: 2,
            spaceAfter: false, selected: false, hover: false,
        }],
        uniqueWords: [{ id: 1, word: 'naranjas', stage: 2, reading: '', base_word: 'naranja', lookup_count: 0 }],
        phrases: [],
    };
}

function mountGroup(ankiSettings, theme = 'light') {
    vi.stubGlobal('axios', {
        get: vi.fn((url) => Promise.resolve({
            data: url === '/settings/get-anki-settings' ? ankiSettings : false,
        })),
        post: vi.fn(() => Promise.resolve({ status: 200, data: 'success' })),
    });

    const store = createStore({
        state: () => ({
            hoverVocabularyBox: { active: false, disabledWhileSelecting: false, key: 0, lastHoveredWordIndex: -1, hoveredWords: [] },
            vocabularyBox: { active: false, vocabularyBottomSheetVisible: false, reading: '', translationText: '', type: 'word', word: '', phrase: [] },
        }),
    });
    // The reader positions its vocabulary box through many store mutations that are out of scope here.
    store.commit = vi.fn();

    return mount(TextBlockGroup, {
        attachTo: document.body,
        props: { language: 'spanish', theme, _text: text(), fontSize: 16 },
        global: {
            plugins: [createVuetify({ components }), store],
            stubs: {
                // Use the real Vuetify button: the close control must work as a button.
                'v-btn': components.VBtn,
                'delete-phrase-dialog': passthrough,
                'vocabulary-side-box': passthrough,
                'vocabulary-box': passthrough,
                'vocabulary-hover-box': passthrough,
                'vocabulary-bottom-sheet': passthrough,
            },
        },
    });
}

describe('TextBlockGroup Anki snackbar', () => {
    beforeEach(() => {
        document.body.innerHTML = '<div class="vocab-box-area"></div>';
        globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
        globalThis.visualViewport = globalThis.visualViewport || { width: 1024, height: 768, addEventListener() {}, removeEventListener() {} };
    });

    afterEach(() => {
        document.body.innerHTML = '';
        vi.unstubAllGlobals();
    });

    it('renders a visible Vuetify 3 snackbar after a card is added to Anki', async () => {
        const wrapper = mountGroup({ ankiAutoAddCards: false, ankiShowNotifications: true });
        await flushPromises();

        expect(document.querySelector('.anki-snackbar')).toBeNull();

        wrapper.vm.selection = [{ word: 'naranjas', uniqueWordIndex: 0, spaceAfter: false }];
        wrapper.vm.addSelectedWordToAnki();
        await flushPromises();

        const snackbar = document.querySelector('.anki-snackbar');
        expect(snackbar).not.toBeNull();
        expect(snackbar.classList.contains('v-snackbar--active')).toBe(true);
        expect(snackbar.classList.contains('v-snackbar--top')).toBe(true);
        expect(snackbar.classList.contains('v-snackbar--right')).toBe(true);
        expect(snackbar.textContent).toContain('Added to anki');
        expect(snackbar.textContent).toContain('naranjas');
        wrapper.unmount();
    });

    it('uses the Vuetify 3 location prop and no Vuetify 2 position props', async () => {
        const wrapper = mountGroup({ ankiAutoAddCards: false, ankiShowNotifications: true });
        wrapper.vm.snackBars.push({ id: 1, content: 'word', type: 'success' });
        await flushPromises();

        const props = wrapper.findComponent({ name: 'VSnackbar' }).props();
        expect(props.location).toBe('top right');
        expect(props.modelValue).toBe(true);
        expect(props.timeout).toBe(-1);
        wrapper.unmount();
    });

    it('shows the error variant and removes a snackbar when it is closed', async () => {
        const wrapper = mountGroup({ ankiAutoAddCards: false, ankiShowNotifications: true });
        await flushPromises();
        wrapper.vm.snackBars.push({ id: 7, content: 'word: failed', type: 'error' });
        await flushPromises();

        expect(document.querySelector('.anki-snackbar').textContent).toContain('Anki error');

        const closeButton = document.querySelector('.anki-snackbar .v-btn');
        expect(closeButton.getAttribute('aria-label')).toBe('Close');
        closeButton.click();
        await flushPromises();

        expect(wrapper.vm.snackBars).toHaveLength(0);
        expect(document.querySelector('.anki-snackbar')).toBeNull();
        wrapper.unmount();
    });

    it('renders the snackbar in the dark theme', async () => {
        const wrapper = mountGroup({ ankiAutoAddCards: false, ankiShowNotifications: true }, 'dark');
        wrapper.vm.snackBars.push({ id: 3, content: 'word', type: 'success' });
        await flushPromises();

        const snackbar = document.querySelector('.anki-snackbar');
        expect(snackbar.classList.contains('v-theme--dark')).toBe(true);
        expect(snackbar.textContent).toContain('Added to anki');
        wrapper.unmount();
    });
});
