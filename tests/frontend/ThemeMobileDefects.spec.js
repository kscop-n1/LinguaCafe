import { flushPromises, mount } from '@vue/test-utils';
import { createStore } from 'vuex';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';
import * as directives from 'vuetify/directives';
import fs from 'node:fs';
import path from 'node:path';
import TextBlockGroup from '@/components/Text/TextBlockGroup.vue';
import VocabularySearchBox from '@/components/Text/VocabularySearchBox.vue';
import ReviewSettings from '@/components/Review/ReviewSettings.vue';
import BookListTable from '@/components/Library/BookListLayout/BookListTable.vue';
import TextReader from '@/components/TextReader/TextReader.vue';
import Review from '@/components/Review/Review.vue';
import vocabularyBox from '@/vuex/VocabularyBox';
import hoverVocabularyBox from '@/vuex/HoverVocabularyBox';

const read = (file) => fs.readFileSync(path.join(process.cwd(), file), 'utf8');
const passthrough = { template: '<div><slot /></div>' };
const vuetify = () => createVuetify({ components, directives });

// the body of a scss rule, found by its exact selector text
function ruleBody(scss, selector) {
    const start = scss.indexOf(`${selector} {`);
    expect(start, `rule ${selector}`).toBeGreaterThan(-1);
    return scss.slice(start + selector.length + 2, scss.indexOf('}', start));
}

describe('e-ink dictionary chips', () => {
    beforeEach(() => {
        vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
    });

    function mountSearchBox() {
        vi.stubGlobal('axios', { post: vi.fn(() => Promise.resolve({ data: [] })) });
        return mount(VocabularySearchBox, {
            props: { language: 'spanish', anyApiDictionaryEnabled: false, searchTerm: '' },
            global: { plugins: [vuetify()] },
        });
    }

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    // a chip is filled with the theme primary color when it has no dictionary color of its own
    const chips = (wrapper) => wrapper.findAll('.dictionary-title-icon').map((chip) => ({
        themeFilled: (chip.attributes('style') || '').includes('--v-theme-primary'),
        marked: chip.classes().includes('dictionary-title-icon--theme'),
    }));

    it('marks the primary colored chips of the loading states', async () => {
        const wrapper = mountSearchBox();

        await wrapper.setData({ dictionaryApiSearchLoading: true, dictionarySearchLoading: true });
        expect(chips(wrapper)).toEqual([
            { themeFilled: true, marked: true },
            { themeFilled: true, marked: true },
        ]);

        wrapper.unmount();
    });

    it('marks each primary colored chip when it is shown alone', async () => {
        const wrapper = mountSearchBox();

        for (const state of [
            { dictionaryApiSearchLoading: true, dictionarySearchLoading: false, dictionarySearchResultsFound: true },
            { dictionaryApiSearchLoading: false, dictionarySearchLoading: true, dictionarySearchResultsFound: true },
            { dictionaryApiSearchLoading: false, dictionarySearchLoading: false, dictionarySearchResultsFound: false },
        ]) {
            await wrapper.setData(state);
            expect(chips(wrapper), JSON.stringify(state)).toEqual([{ themeFilled: true, marked: true }]);
        }

        wrapper.unmount();
    });

    it('leaves dictionary colored chips unmarked', async () => {
        const wrapper = mountSearchBox();

        await wrapper.setData({
            apiSearchResults: [{ dictionary: 'DeepL', dictionaryColor: '#123456', definitions: ['rain'] }],
            searchResults: [
                { dictionary: 'Spanish', color: '#abcdef', records: [{ word: 'lluvia', definitions: ['rain'] }] },
                { dictionary: 'JMDict', color: '#654321', records: [{ word: '雨', definitions: ['rain'], otherForms: [] }] },
            ],
        });

        expect(chips(wrapper)).toEqual([
            { themeFilled: false, marked: false },
            { themeFilled: false, marked: false },
            { themeFilled: false, marked: false },
        ]);
        expect(wrapper.findAll('.dictionary-title-icon')).toHaveLength(3);

        wrapper.unmount();
    });

    it('colors the icon of a marked chip with the on-primary color in e-ink, after the dark theme rule', () => {
        const scss = read('resources/sass/Text/VocabularySearchBox.scss');
        const body = ruleBody(scss, '.v-theme--eink .dictionary-title-icon--theme .v-icon');
        expect(body).toContain('color: rgb(var(--v-theme-on-primary)) !important;');

        // the dark mode rule that colors every search result title icon is an !important one
        const darkMode = read('resources/sass/DarkMode.scss');
        expect(darkMode).toContain('color: rgb(var(--v-theme-textDark)) !important;');
    });
});

describe('e-ink review badges', () => {
    it('lets the badge icon inherit the on-success and on-error color in e-ink only', () => {
        const scss = read('resources/sass/Review/Review.scss');
        const eink = scss.slice(scss.indexOf('#app main.eink #review-box {'));
        expect(ruleBody(eink, '#review-progress-line .v-badge i')).toContain('color: inherit !important;');

        // light and dark keep the dark text color
        const light = scss.slice(0, scss.indexOf('#app main.eink #review-box {'));
        expect(light).toContain('color: rgb(var(--v-theme-textDark)) !important;');
        expect(light).not.toContain('color: inherit');
    });
});

describe('Review settings sliders', () => {
    beforeEach(() => {
        vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
        vi.stubGlobal('axios', { get: vi.fn(() => Promise.resolve({ data: [] })), post: vi.fn(() => Promise.resolve({ data: [] })) });
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('reserves the space of the thumb label above each of the three stacked sliders', async () => {
        const wrapper = mount(ReviewSettings, {
            props: { modelValue: true, language: 'spanish' },
            global: { plugins: [vuetify()], stubs: { 'v-dialog': passthrough, 'v-select': passthrough } },
        });
        await wrapper.setData({ textToSpeechVoices: [{ name: 'Voice', lang: 'es' }], settingsLoaded: true });
        await flushPromises();

        const sliders = wrapper.findAll('.v-slider');
        expect(sliders).toHaveLength(3);

        const columns = sliders.map((slider) => slider.element.parentElement);
        expect(columns.every(Boolean)).toBe(true);
        expect(new Set(columns).size).toBe(3);

        // font size and hover vocabulary delay stack below sm, the text to speech speed below md
        const expected = [['pt-8', 'pt-sm-3'], ['pt-8', 'pt-sm-3'], ['pt-8', 'pt-md-3']];
        columns.forEach((column, index) => {
            expected[index].forEach((className) => expect(column.classList.contains(className), `slider ${index} ${className}`).toBe(true));
            // Vuetify 3 has no pt-xs-*; those classes only looked like a breakpoint reset
            expect(column.className).not.toMatch(/pt-xs/);
        });

        wrapper.unmount();
    });
});

describe('Library book list table', () => {
    it('does not let the margin of the table push it out of the card', () => {
        const source = read('resources/js/components/Library/BookListLayout/BookListTable.vue');
        const scss = read('resources/sass/Library/Books.scss');
        const layout = scss.slice(scss.indexOf('#books #book-list.table-layout {'));

        // the table keeps its 16px spacing and is sized by the card instead of 100% of the card
        expect(source).toContain('class="ma-4 mb-0 no-hover"');
        expect(ruleBody(layout, '.v-table')).toContain('width: auto;');
    });

    it('narrows the cell padding on a phone, so that the actions column is not cut off', () => {
        const scss = read('resources/sass/Library/Books.scss');
        const layout = scss.slice(scss.indexOf('#books #book-list.table-layout {'));
        const media = layout.slice(layout.indexOf('@media (max-width: 480px) {'));

        expect(layout).toContain('@media (max-width: 480px) {');
        const body = ruleBody(media, '.v-table th,\n        .v-table td');
        expect(body).toContain('padding-left: 8px;');
        expect(body).toContain('padding-right: 8px;');
    });

    it('renders the data table in the card', () => {
        vi.stubGlobal('axios', { get: vi.fn(() => Promise.resolve({ data: [] })), post: vi.fn(() => Promise.resolve({ data: [] })) });
        const wrapper = mount(BookListTable, {
            props: { books: [], language: 'spanish' },
            global: { plugins: [vuetify()], stubs: { 'v-card': passthrough, 'v-card-title': passthrough } },
        });

        const table = wrapper.find('.v-data-table');
        expect(table.exists()).toBe(true);
        expect(table.classes()).toContain('ma-4');
        expect(wrapper.find('#book-list').classes()).toContain('table-layout');
        wrapper.unmount();
        vi.unstubAllGlobals();
    });
});

describe('floating vocabulary box', () => {
    const AREA_WIDTH = 374;
    const BOX_HEIGHT = 400;

    let wrapper;
    let store;
    let area;
    let observers;
    let boxHeight;

    beforeEach(() => {
        observers = [];
        boxHeight = BOX_HEIGHT;
        vi.stubGlobal('axios', { get: vi.fn(() => Promise.resolve({ data: false })), post: vi.fn(() => Promise.resolve({ data: 'success' })) });
        vi.stubGlobal('ResizeObserver', class {
            constructor(callback) { this.callback = callback; this.observed = []; this.disconnected = false; observers.push(this); }
            observe(element) { this.observed.push(element); }
            unobserve() {}
            disconnect() { this.disconnected = true; }
        });

        document.body.innerHTML = '<div class="vocab-box-area"></div>';
        area = document.querySelector('.vocab-box-area');
        Object.defineProperty(area, 'clientWidth', { value: AREA_WIDTH, configurable: true });
        area.getBoundingClientRect = () => ({ left: 8, right: 8 + AREA_WIDTH, top: 100, bottom: 800, width: AREA_WIDTH, height: 700 });
        vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function () {
            return this.id === 'vocab-box' ? boxHeight : 0;
        });

        store = createStore({ modules: { vocabularyBox, hoverVocabularyBox } });
    });

    // The component's own delayed scroll (450 ms) must not outlive the test: on a slow run it
    // fired after the DOM was cleared or the environment torn down. Fake timers hold it back.
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    });

    afterEach(() => {
        wrapper?.unmount();
        vi.clearAllTimers();
        vi.useRealTimers();
        document.body.innerHTML = '';
        vi.unstubAllGlobals();
    });

    function mountGroup(props = {}) {
        wrapper = mount(TextBlockGroup, {
            attachTo: area,
            props: {
                language: 'spanish',
                theme: 'light',
                fontSize: 16,
                vocabularyBottomSheet: false,
                vocabularySidebar: false,
                reserveVocabBoxSpace: true,
                _text: {
                    words: [{
                        word: 'naranjas', uniqueWordIndex: 0, sentence_index: 0, phrase_ids: [], phraseIndexes: [], subtitleIndex: -1, stage: 2,
                        spaceAfter: false, selected: false, hover: false,
                    }],
                    uniqueWords: [{ id: 1, word: 'naranjas', stage: 2, reading: '', base_word: 'naranja', lookup_count: 0 }],
                    phrases: [],
                },
                ...props,
            },
            global: {
                plugins: [vuetify(), store],
                stubs: {
                    'delete-phrase-dialog': passthrough,
                    'vocabulary-side-box': passthrough,
                    'vocabulary-box': { template: '<div id="vocab-box" />' },
                    'vocabulary-hover-box': passthrough,
                    'vocabulary-bottom-sheet': passthrough,
                    'v-bottom-sheet': passthrough,
                },
            },
        });

        return wrapper;
    }

    // geometry: the selected word is at the end of the text, the spacer sits right below it
    function placeElements({ wordRight = 200, wordBottom = 300, spacerTop = 330 } = {}) {
        const word = document.querySelector('[wordindex="0"]');
        word.getBoundingClientRect = () => ({ left: wordRight - 50, right: wordRight, top: wordBottom - 20, bottom: wordBottom, width: 50, height: 20 });
        const spacer = wrapper.find('.vocab-box-spacer').element;
        spacer.getBoundingClientRect = () => ({ left: 8, right: 382, top: spacerTop, bottom: spacerTop, width: AREA_WIDTH, height: 0 });
    }

    async function openBox(geometry) {
        await flushPromises();
        placeElements(geometry);
        wrapper.vm.selection = [{ wordIndex: 0, word: 'naranjas', uniqueWordIndex: 0, spaceAfter: false }];
        store.commit('vocabularyBox/setActive', true);
        await flushPromises();
        wrapper.vm.updateVocabBoxPosition();
        await flushPromises();
    }

    const spacerHeight = () => wrapper.find('.vocab-box-spacer').element.style.height;

    it('fits the box inside a 390px screen area, with a margin on both sides', async () => {
        vi.stubGlobal('innerWidth', 390);
        mountGroup();
        await openBox({ wordRight: 40 });

        const { width, positionLeft } = store.state.vocabularyBox;
        expect(width).toBeLessThanOrEqual(AREA_WIDTH - 16);
        expect(positionLeft).toBeGreaterThanOrEqual(8);
        expect(positionLeft + width).toBeLessThanOrEqual(AREA_WIDTH - 8);

        // the box is moved by the same margins when the word is at the right edge
        await openBox({ wordRight: 380 });
        expect(store.state.vocabularyBox.positionLeft + store.state.vocabularyBox.width).toBeLessThanOrEqual(AREA_WIDTH - 8);
        expect(store.state.vocabularyBox.positionLeft).toBeGreaterThanOrEqual(8);
    });

    it('keeps the 400px width where the area is wide enough', async () => {
        Object.defineProperty(area, 'clientWidth', { value: 1000, configurable: true });
        mountGroup();
        await openBox();

        expect(store.state.vocabularyBox.width).toBe(400);
    });

    it('reserves the room below the text for the box, so that the next content stays below it', async () => {
        mountGroup();
        await flushPromises();
        expect(spacerHeight()).toBe('0px');

        await openBox();

        // top of the box is 25px below the word: 300 - 100 + 25 = 225 in the area, the spacer starts at 330 - 100 = 230
        const { positionTop } = store.state.vocabularyBox;
        expect(positionTop).toBe(225);
        expect(spacerHeight()).toBe(`${positionTop + BOX_HEIGHT + 8 - 230}px`);
    });

    it('keeps the spacer at zero while the box does not reach the end of the text', async () => {
        mountGroup();
        await openBox({ wordBottom: 100, spacerTop: 1000 });

        expect(spacerHeight()).toBe('0px');
    });

    it('follows the height of the box when search results are loaded', async () => {
        mountGroup();
        await openBox();
        const before = parseInt(spacerHeight(), 10);

        const observer = observers.find((candidate) => candidate.observed.length);
        expect(observer.observed[0].id).toBe('vocab-box');

        boxHeight = BOX_HEIGHT + 120;
        observer.callback();
        await flushPromises();

        expect(parseInt(spacerHeight(), 10)).toBe(before + 120);
    });

    it('releases the space and the observer when the box closes', async () => {
        mountGroup();
        await openBox();
        expect(parseInt(spacerHeight(), 10)).toBeGreaterThan(0);
        const observer = observers.find((candidate) => candidate.observed.length);

        store.commit('vocabularyBox/setActive', false);
        await flushPromises();

        expect(spacerHeight()).toBe('0px');
        expect(observer.disconnected).toBe(true);
        expect(wrapper.find('#vocab-box').exists()).toBe(false);
    });

    it('reserves nothing while the box is not floating', async () => {
        // the bottom sheet is used up to 768px
        vi.stubGlobal('innerWidth', 390);
        mountGroup({ vocabularyBottomSheet: true });
        await openBox();
        expect(store.state.vocabularyBox.vocabularyBottomSheetVisible).toBe(true);

        expect(spacerHeight()).toBe('0px');
        expect(wrapper.find('#vocab-box').exists()).toBe(false);
    });

    it('reserves no room and observes nothing for a consumer that does not ask for it', async () => {
        // the review card does not pass reserveVocabBoxSpace, so its layout keeps the base geometry
        vi.stubGlobal('innerWidth', 390);
        mountGroup({ reserveVocabBoxSpace: undefined });
        await flushPromises();
        expect(wrapper.vm.$props.reserveVocabBoxSpace).toBe(false);

        const word = document.querySelector('[wordindex="0"]');
        word.getBoundingClientRect = () => ({ left: 150, right: 200, top: 280, bottom: 300, width: 50, height: 20 });
        wrapper.vm.selection = [{ wordIndex: 0, word: 'naranjas', uniqueWordIndex: 0, spaceAfter: false }];
        store.commit('vocabularyBox/setActive', true);
        await flushPromises();
        wrapper.vm.updateVocabBoxPosition();
        await flushPromises();

        // the box is still shown and still fits the narrow area
        expect(wrapper.find('#vocab-box').exists()).toBe(true);
        expect(store.state.vocabularyBox.width).toBeLessThanOrEqual(AREA_WIDTH - 16);
        expect(wrapper.find('.vocab-box-spacer').exists()).toBe(false);
        expect(wrapper.vm.vocabBoxSpacerHeight).toBe(0);
        expect(observers.some((observer) => observer.observed.length)).toBe(false);
    });

    it('disconnects the observer when the text is removed', async () => {
        mountGroup();
        await openBox();
        const observer = observers.find((candidate) => candidate.observed.length);

        wrapper.unmount();
        wrapper = null;

        expect(observer.disconnected).toBe(true);
    });
});

describe('floating vocabulary box consumers', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('lets the reader reserve the room below its text, above the finish reading button', async () => {
        vi.stubGlobal('axios', { post: vi.fn(() => new Promise(() => {})) });
        const wrapper = mount(TextReader, {
            global: {
                mocks: { $route: { params: { chapterId: 1 } }, currentThemeColors: { background: '#ffffff' }, $vuetify: { display: { mdAndUp: true, smAndDown: false, xs: false } } },
                components: { 'v-card': passthrough, 'v-card-text': passthrough, 'v-card-title': passthrough },
                stubs: { TextBlockGroup: true, TextReaderSettings: true, TextReaderGlossary: true, TextReaderChapterList: true, TextReaderHotkeyInformationDialog: true },
            },
        });

        await wrapper.setData({ chapterId: 1, theme: 'light', finished: false, saving: false, text: { words: [], uniqueWords: [], phrases: [] } });
        await flushPromises();

        const groups = wrapper.findAllComponents(TextBlockGroup);
        expect(groups).toHaveLength(1);
        expect(groups[0].props('reserveVocabBoxSpace')).toBe(true);
        wrapper.unmount();
    });

    it('keeps the review card example sentences without the reserved room', async () => {
        vi.stubGlobal('axios', { post: vi.fn(() => new Promise(() => {})), get: vi.fn(() => new Promise(() => {})) });
        const wrapper = mount(Review, {
            global: {
                plugins: [vuetify()],
                mocks: { $route: { params: {} }, currentThemeColors: { success: '#4caf50', error: '#ff5252', foreground: '#ffffff' } },
                stubs: { TextBlockGroup: true, ReviewSettings: true, ReviewHotkeyInformationDialog: true },
            },
        });

        const sentence = { id: 1, words: [], phrases: [], uniqueWords: [] };
        const review = { type: 'word', word: 'naranjas', base_word: '', reading: '', base_word_reading: '', translation: 'oranges' };
        const groupProps = async (data) => {
            await wrapper.setData({ finishedReviews: 0, currentReviewIndex: 0, reviews: [review], exampleSentence: sentence, ...data });
            await flushPromises();
            return wrapper.findAllComponents(TextBlockGroup).map((group) => group.props('reserveVocabBoxSpace'));
        };

        const settings = { ...wrapper.vm.settings, reviewSentenceMode: 'interactive-text' };
        // front of a word card, front of a phrase card, back of a card
        const front = await groupProps({ settings, revealed: false });
        const phraseFront = await groupProps({ settings, revealed: false, reviews: [{ ...review, type: 'phrase', words: '["naranjas"]' }] });
        const back = await groupProps({ settings, revealed: true });

        for (const [state, reserved] of Object.entries({ front, phraseFront, back })) {
            expect(reserved, state).toEqual([false]);
        }
        wrapper.unmount();
    });
});
