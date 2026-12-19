import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import TextReader from '../../resources/js/components/TextReader/TextReader.vue';

// registered, so the template resolves the card and its attributes fall through onto a <div> that the test can read
const cardStub = { template: '<div><slot /></div>' };

describe('reader text card', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    async function cardAttributes(theme) {
        vi.stubGlobal('axios', { post: vi.fn(() => new Promise(() => {})) });
        const wrapper = mount(TextReader, {
            global: {
                mocks: { $route: { params: { chapterId: 1 } }, currentThemeColors: { background: '#ffffff' }, $vuetify: { display: { mdAndUp: true, smAndDown: false, xs: false } } },
                components: { 'v-card': cardStub, 'v-card-text': cardStub, 'v-card-title': cardStub },
                stubs: { TextBlockGroup: true, TextReaderSettings: true, TextReaderGlossary: true, TextReaderChapterList: true, TextReaderHotkeyInformationDialog: true },
            },
        });

        await wrapper.setData({ chapterId: 1, theme, finished: false, saving: false });
        await flushPromises();
        const attributes = { ...wrapper.find('#reader').attributes() };
        wrapper.unmount();

        return attributes;
    }

    it('is outlined in the light and dark themes', async () => {
        for (const theme of ['light', 'dark']) {
            const attributes = await cardAttributes(theme);
            expect(attributes.variant, theme).toBe('outlined');
            expect(attributes.outlined, theme).toBeUndefined();
        }
    });

    it('is flat in the e-ink theme', async () => {
        const attributes = await cardAttributes('eink');
        expect(attributes.variant).toBe('flat');
        expect(attributes.flat).toBeUndefined();
    });
});
