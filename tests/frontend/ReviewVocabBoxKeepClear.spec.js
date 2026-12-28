import { flushPromises, mount } from '@vue/test-utils';
import { createStore } from 'vuex';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';
import * as directives from 'vuetify/directives';
import fs from 'node:fs';
import path from 'node:path';
import TextBlockGroup from '@/components/Text/TextBlockGroup.vue';
import VocabularyBox from '@/components/Text/VocabularyBox.vue';
import TextReader from '@/components/TextReader/TextReader.vue';
import Review from '@/components/Review/Review.vue';
import vocabularyBox from '@/vuex/VocabularyBox';
import hoverVocabularyBox from '@/vuex/HoverVocabularyBox';

const passthrough = { template: '<div><slot /></div>' };
const vuetify = () => createVuetify({ components, directives });
const rect = (top, height, left = 0, width = 100) => ({ top, bottom: top + height, height, left, right: left + width, width });

const AREA_TOP = 100;
const INNER_HEIGHT = 667;
const MARGIN = 8;
const GAP = 25;
const KEEP_CLEAR = '#review-reveal-button, .v-bottom-navigation';

describe('floating vocabulary box that keeps clear of other elements', () => {
    let wrapper;
    let store;
    let area;
    let observers;
    let naturalHeight;
    let commits;

    beforeEach(() => {
        observers = [];
        naturalHeight = 459;
        vi.stubGlobal('axios', { get: vi.fn(() => Promise.resolve({ data: false })), post: vi.fn(() => Promise.resolve({ data: 'success' })) });
        vi.stubGlobal('innerHeight', INNER_HEIGHT);
        vi.stubGlobal('innerWidth', 1100);
        vi.stubGlobal('ResizeObserver', class {
            constructor(callback) { this.callback = callback; this.observed = []; this.disconnected = false; observers.push(this); }
            observe(element) { this.observed.push(element); }
            unobserve() {}
            disconnect() { this.disconnected = true; }
        });

        document.body.innerHTML = '<div class="vocab-box-area"></div>';
        area = document.querySelector('.vocab-box-area');
        Object.defineProperty(area, 'clientWidth', { value: 374, configurable: true });
        area.getBoundingClientRect = () => rect(AREA_TOP, 700, 8, 374);
        vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockImplementation(function () {
            return this.classList.contains('vocab-box-content') ? naturalHeight : 0;
        });

        store = createStore({ modules: { vocabularyBox, hoverVocabularyBox } });
        commits = vi.spyOn(store, 'commit');
    });

    afterEach(() => {
        wrapper?.unmount();
        document.body.innerHTML = '';
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    function addObstacle(selector, top, height = 40) {
        const element = document.createElement('div');
        if (selector.startsWith('#')) {
            element.id = selector.slice(1);
        } else {
            element.className = selector.slice(1);
        }
        element.getBoundingClientRect = () => rect(top, height);
        document.body.appendChild(element);
        return element;
    }

    function mountGroup(props = {}) {
        wrapper = mount(TextBlockGroup, {
            attachTo: area,
            props: {
                language: 'spanish',
                theme: 'light',
                fontSize: 16,
                vocabularyBottomSheet: false,
                vocabularySidebar: false,
                vocabBoxKeepClear: KEEP_CLEAR,
                _text: {
                    words: [{
                        word: 'lluvia', uniqueWordIndex: 0, sentence_index: 0, phrase_ids: [], phraseIndexes: [], subtitleIndex: -1, stage: 2,
                        spaceAfter: false, selected: false, hover: false,
                    }],
                    uniqueWords: [{ id: 1, word: 'lluvia', stage: 2, reading: '', base_word: '', lookup_count: 0 }],
                    phrases: [],
                },
                ...props,
            },
            global: {
                plugins: [vuetify(), store],
                stubs: {
                    'delete-phrase-dialog': passthrough,
                    'vocabulary-side-box': passthrough,
                    'vocabulary-search-box': { template: '<div />' },
                    'vocabulary-hover-box': passthrough,
                    'vocabulary-bottom-sheet': passthrough,
                    'v-bottom-sheet': passthrough,
                },
            },
        });
        return wrapper;
    }

    async function openBox({ wordTop = 280, wordHeight = 20 } = {}) {
        await flushPromises();
        document.querySelector('[wordindex="0"]').getBoundingClientRect = () => rect(wordTop, wordHeight, 150, 50);
        wrapper.vm.selection = [{ wordIndex: 0, word: 'lluvia', uniqueWordIndex: 0, spaceAfter: false }];
        store.commit('vocabularyBox/setActive', true);
        await flushPromises();
        wrapper.vm.updateVocabBoxPosition();
        await flushPromises();
    }

    const box = () => wrapper.find('#vocab-box');
    const px = (property) => parseFloat(box().element.style[property]);
    const content = () => wrapper.find('.vocab-box-content');

    it('keeps the position below the word and limits the height 8px above the obstacle', async () => {
        naturalHeight = 150;
        addObstacle('#review-reveal-button', 502);
        mountGroup();
        await openBox();

        // word bottom 300: top is 25px below it, in the area (area top 100)
        expect(px('top')).toBe(300 - AREA_TOP + GAP);
        expect(px('max-height')).toBe(502 - MARGIN - (300 + GAP));
        expect(wrapper.findComponent(VocabularyBox).props('maxHeight')).toBe(169);
    });

    it('caps a tall box below the word to the free band and scrolls its content', async () => {
        addObstacle('#review-reveal-button', 502);
        mountGroup();
        // word bottom 200: 269px below, 147px above
        await openBox({ wordTop: 180 });

        expect(px('top')).toBe(200 - AREA_TOP + GAP);
        expect(px('max-height')).toBe(502 - MARGIN - (200 + GAP));
        expect(content().classes()).toContain('vocab-box-content-scroll');
    });

    it('opens above the word when there is more room above and the box does not fit below', async () => {
        addObstacle('#review-reveal-button', 502);
        mountGroup();
        // word top 380, bottom 400: 69px below, 347px above
        await openBox({ wordTop: 380 });

        expect(px('max-height')).toBe(380 - GAP - MARGIN);
        // the bottom edge of the box is 25px above the word
        expect(AREA_TOP + px('top') + px('max-height')).toBe(380 - GAP);
        // and its top edge is 8px below the top of the screen
        expect(AREA_TOP + px('top')).toBe(MARGIN);
    });

    it('counts the border of the text area, so that the box ends 8px above the obstacle on screen', async () => {
        naturalHeight = 150;
        addObstacle('#review-reveal-button', 502);
        mountGroup();
        Object.defineProperty(area, 'clientTop', { value: 1, configurable: true });
        await openBox();

        // the box starts 1px lower than the position in the area, because of the border
        expect(AREA_TOP + 1 + px('top') + px('max-height')).toBe(502 - MARGIN);

        // and it opens above with its bottom 25px above the word
        await openBox({ wordTop: 380 });
        expect(AREA_TOP + 1 + px('top') + 150).toBe(380 - GAP);
    });

    it('opens above a short box right above the word', async () => {
        naturalHeight = 100;
        addObstacle('#review-reveal-button', 440);
        mountGroup();
        // word top 380, bottom 400: 7px below, 347px above, box is 100px high
        await openBox({ wordTop: 380 });

        expect(AREA_TOP + px('top') + 100).toBe(380 - GAP);
    });

    it('uses the visible bottom navigation as the limit, and ignores a hidden one', async () => {
        naturalHeight = 150;
        addObstacle('.v-bottom-navigation', 627);
        mountGroup();
        await openBox();
        expect(px('max-height')).toBe(627 - MARGIN - (300 + GAP));
        wrapper.unmount();

        document.body.innerHTML = '<div class="vocab-box-area"></div>';
        area = document.querySelector('.vocab-box-area');
        Object.defineProperty(area, 'clientWidth', { value: 374, configurable: true });
        area.getBoundingClientRect = () => rect(AREA_TOP, 700, 8, 374);
        store = createStore({ modules: { vocabularyBox, hoverVocabularyBox } });
        addObstacle('.v-bottom-navigation', 350, 0);
        mountGroup();
        await openBox();
        expect(px('max-height')).toBe(INNER_HEIGHT - MARGIN - (300 + GAP));
    });

    it('takes the nearest obstacle, and ignores an obstacle above the word', async () => {
        naturalHeight = 150;
        addObstacle('.v-bottom-navigation', 627);
        addObstacle('#review-reveal-button', 502);
        const above = addObstacle('#review-reveal-button', 100);
        above.id = 'review-reveal-button-above';
        mountGroup({ vocabBoxKeepClear: '#review-reveal-button, #review-reveal-button-above, .v-bottom-navigation' });
        await openBox();

        expect(px('max-height')).toBe(502 - MARGIN - (300 + GAP));
    });

    it('falls back to the height of the screen when nothing matches the selector', async () => {
        naturalHeight = 150;
        mountGroup();
        await openBox();

        expect(px('max-height')).toBe(INNER_HEIGHT - MARGIN - (300 + GAP));
    });

    it('places the box again when the results change its size, and stops when nothing changed', async () => {
        const reveal = addObstacle('#review-reveal-button', 502);
        naturalHeight = 150;
        mountGroup();
        await openBox();
        const observer = observers.find((candidate) => candidate.observed.length);
        expect(observer.observed[0].id).toBe('vocab-box');
        expect(px('max-height')).toBe(169);

        // the obstacle moves, and the box grows when the search results arrive
        reveal.getBoundingClientRect = () => rect(540, 40);
        naturalHeight = 200;
        observer.callback();
        await flushPromises();
        expect(px('max-height')).toBe(540 - MARGIN - (300 + GAP));

        // the same geometry commits neither a height nor a position
        const placements = () => commits.mock.calls.filter(([type]) => type === 'vocabularyBox/setPositionTop').length;
        const before = placements();
        observer.callback();
        await flushPromises();
        expect(placements()).toBe(before);
        expect(px('max-height')).toBe(207);
    });

    it('releases the limit and the observer when the box closes', async () => {
        addObstacle('#review-reveal-button', 502);
        mountGroup();
        await openBox();
        const observer = observers.find((candidate) => candidate.observed.length);
        expect(wrapper.vm.vocabBoxMaxHeight).not.toBeNull();

        store.commit('vocabularyBox/setActive', false);
        await flushPromises();

        expect(observer.disconnected).toBe(true);
        expect(wrapper.vm.vocabBoxMaxHeight).toBeNull();
        expect(box().exists()).toBe(false);
    });

    it('keeps the limit out of the shared store', async () => {
        naturalHeight = 150;
        addObstacle('#review-reveal-button', 502);
        mountGroup();
        await openBox();

        expect(wrapper.vm.vocabBoxMaxHeight).toBe(169);
        expect(JSON.stringify(store.state.vocabularyBox)).not.toContain('169');
        expect(Object.keys(store.state.vocabularyBox).filter((key) => /max/i.test(key))).toEqual([]);
        expect(commits.mock.calls.some(([type]) => /max/i.test(type))).toBe(false);
    });

    it('leaves a consumer that does not ask for it on the unchanged placement', async () => {
        addObstacle('#review-reveal-button', 320);
        mountGroup({ vocabBoxKeepClear: undefined });
        await flushPromises();
        expect(wrapper.vm.$props.vocabBoxKeepClear).toBe('');
        await openBox({ wordTop: 380 });

        expect(box().element.style.maxHeight).toBe('');
        expect(px('top')).toBe(400 - AREA_TOP + GAP);
        expect(content().classes()).not.toContain('vocab-box-content-scroll');
        expect(wrapper.findComponent(VocabularyBox).props('maxHeight')).toBeNull();
        expect(observers.some((observer) => observer.observed.length)).toBe(false);
    });
});

describe('VocabularyBox height limit', () => {
    let store;

    beforeEach(() => {
        vi.stubGlobal('axios', { get: vi.fn(() => Promise.resolve({ data: false })), post: vi.fn(() => Promise.resolve({ data: 'success' })) });
        store = createStore({ modules: { vocabularyBox } });
        store.commit('vocabularyBox/setActive', true);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    const mountBox = (props) => mount(VocabularyBox, {
        props: { language: 'spanish', ...props },
        global: { plugins: [vuetify(), store], stubs: { 'vocabulary-search-box': { template: '<div />' } } },
    });

    it('sets max-height and a scrolling content only with a limit', () => {
        const limited = mountBox({ maxHeight: 200 });
        expect(limited.find('#vocab-box').element.style.maxHeight).toBe('200px');
        expect(limited.find('.vocab-box-content').classes()).toContain('vocab-box-content-scroll');
        limited.unmount();

        const free = mountBox({ maxHeight: null });
        expect(free.find('#vocab-box').element.style.maxHeight).toBe('');
        expect(free.find('.vocab-box-content').classes()).not.toContain('vocab-box-content-scroll');
        free.unmount();
    });

    it('scrolls the content inside the box in the stylesheet', () => {
        const scss = fs.readFileSync(path.join(process.cwd(), 'resources/sass/Text/VocabularyBox.scss'), 'utf8');
        const start = scss.indexOf('.vocab-box-content-scroll {');
        expect(start).toBeGreaterThan(-1);
        const body = scss.slice(start, scss.indexOf('}', start));
        expect(body).toContain('overflow-y: auto');
        expect(body).toContain('min-height: 0');
    });
});

describe('keep clear consumers', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    const sentence = { id: 1, words: [], phrases: [], uniqueWords: [] };
    const review = { type: 'word', word: 'lluvia', base_word: '', reading: '', base_word_reading: '', translation: 'rain' };

    async function mountReview(stubs = { TextBlockGroup: true }) {
        vi.stubGlobal('axios', { post: vi.fn(() => new Promise(() => {})), get: vi.fn(() => new Promise(() => {})) });
        const wrapper = mount(Review, {
            global: {
                plugins: [vuetify()],
                mocks: { $route: { params: {} }, currentThemeColors: { success: '#4caf50', error: '#ff5252', foreground: '#ffffff' } },
                stubs: { ReviewSettings: true, ReviewHotkeyInformationDialog: true, ...stubs },
            },
        });
        const settings = { ...wrapper.vm.settings, reviewSentenceMode: 'interactive-text' };
        const setup = async (data) => {
            await wrapper.setData({ finishedReviews: 0, currentReviewIndex: 0, reviews: [review], exampleSentence: sentence, settings, ...data });
            await flushPromises();
        };
        return { wrapper, setup };
    }

    it('lets the review cards keep clear of their buttons and the bottom navigation', async () => {
        const { wrapper, setup } = await mountReview();
        const groupProps = () => wrapper.findAllComponents(TextBlockGroup).map((group) => group.props());

        await setup({ revealed: false });
        const front = groupProps();
        await setup({ revealed: false, reviews: [{ ...review, type: 'phrase', words: '["lluvia"]' }] });
        const phraseFront = groupProps();
        await setup({ revealed: true, reviews: [review] });
        const back = groupProps();

        for (const [state, groups] of Object.entries({ front, phraseFront })) {
            expect(groups, state).toHaveLength(1);
            expect(groups[0].vocabBoxKeepClear, state).toBe('#review-reveal-button, .v-bottom-navigation');
            expect(groups[0].reserveVocabBoxSpace, state).toBe(false);
        }
        expect(back).toHaveLength(1);
        expect(back[0].vocabBoxKeepClear).toBe('#review-correct-button, #review-wrong-button, .v-bottom-navigation');
        expect(back[0].reserveVocabBoxSpace).toBe(false);
        wrapper.unmount();
    });

    it('lets the reader reserve the room below its text and keep no element clear', async () => {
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
        expect(groups[0].props('vocabBoxKeepClear')).toBe('');
        expect(groups[0].props('reserveVocabBoxSpace')).toBe(true);
        wrapper.unmount();
    });

    describe('Escape and Enter', () => {
        let unselectAllWords;
        let wrapper;
        let setup;

        beforeEach(async () => {
            unselectAllWords = vi.fn();
            const stub = { props: ['vocabBoxKeepClear'], methods: { unselectAllWords }, template: '<div />' };
            ({ wrapper, setup } = await mountReview({ TextBlockGroup: stub }));
            window.addEventListener('keyup', wrapper.vm.hotkey);
        });

        afterEach(() => {
            window.removeEventListener('keyup', wrapper.vm.hotkey);
            wrapper.unmount();
        });

        const press = (which) => window.dispatchEvent(Object.assign(new Event('keyup'), { which }));

        it('closes the dictionary popup without revealing or answering the card', async () => {
            await setup({ revealed: false, finished: false });
            press(27);
            expect(unselectAllWords).toHaveBeenCalledTimes(1);
            expect(wrapper.vm.revealed).toBe(false);

            await setup({ revealed: true });
            press(27);
            expect(unselectAllWords).toHaveBeenCalledTimes(2);
            expect(wrapper.vm.revealed).toBe(true);
            expect(wrapper.vm.finishedReviews).toBe(0);
        });

        it('does nothing once the review is finished', async () => {
            await setup({ revealed: false, finished: true });
            press(27);
            expect(unselectAllWords).not.toHaveBeenCalled();
        });

        it('still reveals the card with Enter', async () => {
            await setup({ revealed: false, finished: false });
            press(13);
            await flushPromises();
            expect(wrapper.vm.revealed).toBe(true);
        });
    });
});
