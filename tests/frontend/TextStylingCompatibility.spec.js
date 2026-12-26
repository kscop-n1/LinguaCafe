import { flushPromises, mount } from '@vue/test-utils';
import { createStore } from 'vuex';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';
import appVuetify from '@/vuetify';
import * as directives from 'vuetify/directives';
import fs from 'node:fs';
import path from 'node:path';
import defaultTextThemes from '@/textThemes';
import defaultThemes from '@/themes';
import TextStylingService from '@/services/TextStylingService';
import UserSettingsTextStyling from '@/components/UserSettings/ThemeSettings/UserSettingsTextStyling.vue';
import UserSettingsThemes from '@/components/UserSettings/ThemeSettings/UserSettingsThemes.vue';
import Layout from '@/components/Layout.vue';
import shared from '@/vuex/Shared';

// verbatim export of resources/js/textThemes.js as it shipped in blob 43763ab9 (releases 0.5 up to c27263a1)
const obsolete = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'tests/frontend/fixtures/textThemes-43763ab9.json'), 'utf8'));

const OBSOLETE_LEVELS = {
    dark: [1, 2, 3, 4, 5, 6, 7].flatMap((level) => [`Level ${level} word`, `Level ${level} phrase`]),
    eink: ['Level 5 word'],
};
const clone = (value) => JSON.parse(JSON.stringify(value));
const bytes = (value) => JSON.stringify(value);

const channels = (hex) => [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16));

function contrast(foreground, background) {
    const luminance = (rgb) => {
        const [r, g, b] = rgb.map((value) => value / 255)
            .map((channel) => (channel <= 0.03928 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4)));
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const [lighter, darker] = [luminance(channels(foreground)), luminance(background)].sort((a, b) => b - a);
    return (lighter + 0.05) / (darker + 0.05);
}

// what the page paints for a level: its background color, transparent for backgroundTransparency percent, over the surface
function renderedBackground(style, surface) {
    const alpha = (100 - style.backgroundTransparency) / 100;
    return channels(style.backgroundColor).map((value, index) => value * alpha + channels(surface)[index] * (1 - alpha));
}

// stored values a user changed on purpose: they must stay exactly as they are
function customFixture() {
    const custom = clone(obsolete);
    custom.dark['Level 1 word'].borderColor = '#ff00ff'; // obsolete text color, but another border
    custom.dark['Level 2 word'].backgroundColor = '#49a74f'; // obsolete level with a lower case hex
    custom.dark['Level 3 word'].textColor = '#3333AA'; // other color
    custom.dark['Level 4 word'].extraKey = true; // extra key
    delete custom.dark['Level 5 word'].italic; // missing key
    custom.dark['Level 6 word'].paddingTop = '2'; // same value, other type
    custom.dark['Level 7 word'].textColor = '#333333 '; // not an exact string
    custom.eink['Level 5 word'].backgroundTransparency = 40; // non obsolete e-ink Level 5
    for (let level = 1; level <= 7; level++) {
        custom.dark[`Level ${level} phrase`].borderRadius = 20 + level; // an own border radius on every phrase level
    }
    return custom;
}

describe('obsolete shipped text styling defaults', () => {
    it('lists every difference between the shipped fixture and the current defaults', () => {
        const differences = [];
        for (const theme of Object.keys(obsolete)) {
            for (const level of Object.keys(obsolete[theme])) {
                if (bytes(obsolete[theme][level]) !== bytes(defaultTextThemes[theme][level])) {
                    differences.push(`${theme}/${level}`);
                }
            }
        }

        expect(differences.sort()).toEqual(
            Object.entries(OBSOLETE_LEVELS).flatMap(([theme, levels]) => levels.map((level) => `${theme}/${level}`)).sort()
        );
        expect(Object.keys(obsolete)).toEqual(Object.keys(defaultTextThemes));
    });

    it('has the inaccessible colors that the brief records', () => {
        // the reason for the upgrade: e-ink Level 5 was white on white, dark Level 1 text was dark on a dark green
        expect(obsolete.eink['Level 5 word'].backgroundTransparency).toBe(100);
        expect(obsolete.dark['Level 1 word'].textColor).toBe('#333333');
        const darkSurface = defaultThemes.dark.foreground;
        expect(contrast(obsolete.dark['Level 1 word'].textColor, renderedBackground(obsolete.dark['Level 1 word'], darkSurface))).toBeLessThan(4.5);
        expect(contrast(obsolete.eink['Level 5 word'].textColor, renderedBackground(obsolete.eink['Level 5 word'], defaultThemes.eink.foreground))).toBeLessThan(1.1);
    });

    it('upgrades the obsolete fixture to the current defaults', () => {
        const normalized = TextStylingService.normalizeSavedTextStyling(obsolete);

        expect(normalized).toEqual(defaultTextThemes);
        expect(bytes(normalized)).toBe(bytes(defaultTextThemes));
    });

    it('is idempotent and keeps current defaults as they are', () => {
        const once = TextStylingService.normalizeSavedTextStyling(obsolete);
        const twice = TextStylingService.normalizeSavedTextStyling(once);

        expect(bytes(twice)).toBe(bytes(once));
        expect(twice).toBe(once);

        const current = clone(defaultTextThemes);
        const result = TextStylingService.normalizeSavedTextStyling(current);
        expect(result).toBe(current);
        expect(bytes(result)).toBe(bytes(defaultTextThemes));
    });

    it('does not mutate the saved object and returns a separate copy of the defaults', () => {
        const saved = clone(obsolete);
        const before = bytes(saved);
        const normalized = TextStylingService.normalizeSavedTextStyling(saved);

        expect(bytes(saved)).toBe(before);
        expect(normalized.dark['Level 1 word']).not.toBe(defaultTextThemes.dark['Level 1 word']);
        normalized.dark['Level 1 word'].textColor = '#123456';
        expect(defaultTextThemes.dark['Level 1 word'].textColor).toBe('#FFFFFF');
    });

    it('keeps the exact bytes of custom values, by reference', () => {
        const custom = customFixture();
        const before = bytes(custom);
        const normalized = TextStylingService.normalizeSavedTextStyling(custom);

        expect(bytes(normalized)).toBe(before);
        for (const theme of Object.keys(custom)) {
            for (const level of Object.keys(custom[theme])) {
                if (!OBSOLETE_LEVELS[theme]?.includes(level) || bytes(custom[theme][level]) !== bytes(obsolete[theme][level])) {
                    expect(normalized[theme][level], `${theme}/${level}`).toBe(custom[theme][level]);
                }
            }
        }
        expect(bytes(custom)).toBe(before);
    });

    it('treats every changed field of an obsolete level as a custom choice', () => {
        for (const [theme, levels] of Object.entries(OBSOLETE_LEVELS)) {
            for (const level of levels) {
                for (const field of Object.keys(obsolete[theme][level])) {
                    const mutated = clone(obsolete);
                    const value = mutated[theme][level][field];
                    mutated[theme][level][field] = typeof value === 'boolean' ? !value : typeof value === 'number' ? value + 1 : value + 'x';

                    const normalized = TextStylingService.normalizeSavedTextStyling(mutated);
                    expect(normalized[theme][level], `${theme}/${level}/${field}`).toBe(mutated[theme][level]);
                }
            }
        }
    });

    it('does not fold the case of a color, and does not accept a missing level', () => {
        const lowerCaseColor = clone(obsolete);
        lowerCaseColor.dark['Level 1 word'].backgroundColor = '#49a74f';
        expect(TextStylingService.normalizeSavedTextStyling(lowerCaseColor).dark['Level 1 word']).toBe(lowerCaseColor.dark['Level 1 word']);

        const lowerHexDefault = clone(defaultTextThemes);
        lowerHexDefault.dark['Level 1 word'].textColor = '#ffffff';
        expect(TextStylingService.normalizeSavedTextStyling(lowerHexDefault).dark['Level 1 word'].textColor).toBe('#ffffff');

        // an upgraded level takes the current key order of the defaults
        const reordered = clone(obsolete);
        reordered.eink['Level 5 word'] = Object.fromEntries(Object.entries(reordered.eink['Level 5 word']).reverse());
        expect(bytes(TextStylingService.normalizeSavedTextStyling(reordered).eink['Level 5 word'])).toBe(bytes(defaultTextThemes.eink['Level 5 word']));

        const withoutDark = { light: clone(obsolete.light), eink: clone(obsolete.eink) };
        const normalized = TextStylingService.normalizeSavedTextStyling(withoutDark);
        expect(normalized.dark).toBeUndefined();
        expect(normalized.eink['Level 5 word']).toEqual(defaultTextThemes.eink['Level 5 word']);
    });

    it('upgrades only the exact obsolete levels of a mixed object', () => {
        const mixed = clone(obsolete);
        mixed.dark['Level 2 word'].borderColor = '#abcdef';
        mixed.eink['Level 5 word'].textColor = '#222222';
        const mixedBytes = clone(mixed);

        const normalized = TextStylingService.normalizeSavedTextStyling(mixed);

        for (const level of OBSOLETE_LEVELS.dark) {
            if (level === 'Level 2 word') {
                expect(normalized.dark[level]).toBe(mixed.dark[level]);
            } else {
                expect(normalized.dark[level], level).toEqual(defaultTextThemes.dark[level]);
            }
        }
        expect(normalized.eink['Level 5 word']).toEqual(mixedBytes.eink['Level 5 word']);
        expect(normalized.light).toBe(mixed.light);
    });

    it('returns an input that is not a styling object as it is', () => {
        const partial = { dark: { 'Level 1 word': { textColor: '#333333' } } };
        const partialBytes = bytes(partial);

        expect(TextStylingService.normalizeSavedTextStyling(null)).toBeNull();
        expect(TextStylingService.normalizeSavedTextStyling(undefined)).toBeUndefined();
        expect(TextStylingService.normalizeSavedTextStyling('text')).toBe('text');
        expect(TextStylingService.normalizeSavedTextStyling([])).toEqual([]);
        expect(TextStylingService.normalizeSavedTextStyling({})).toEqual({});
        expect(TextStylingService.normalizeSavedTextStyling({ dark: null, eink: 'x' })).toEqual({ dark: null, eink: 'x' });
        expect(TextStylingService.normalizeSavedTextStyling(partial)).toBe(partial);
        expect(bytes(partial)).toBe(partialBytes);
    });

    it('gives the upgraded levels the accessible contrast the brief requires', () => {
        const normalized = TextStylingService.normalizeSavedTextStyling(obsolete);
        for (const [theme, levels] of Object.entries(OBSOLETE_LEVELS)) {
            for (const level of levels) {
                const style = normalized[theme][level];
                const background = renderedBackground(style, defaultThemes[theme].foreground);
                expect(contrast(style.textColor, background), `${theme}/${level}`).toBeGreaterThanOrEqual(4.5);
            }
        }
    });
});

describe('where saved text styling is read', () => {
    beforeEach(() => {
        vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    function stubAxios(saved) {
        const post = vi.fn((url, body) => {
            if (url === '/settings/user/get') {
                return Promise.resolve({ data: body.settingNames.includes('textStyling') ? { textStyling: clone(saved) } : {} });
            }

            return Promise.resolve({ status: 200, data: 'success' });
        });
        vi.stubGlobal('axios', { post, get: vi.fn(() => Promise.resolve({ data: {} })) });

        return post;
    }

    const vuetify = () => createVuetify({ components, directives });
    const passthrough = { template: '<div><slot /></div>' };
    // Vuetify inputs are not under test; the styling objects are read and posted by the components themselves
    const childStubs = {
        'user-settings-text-styling-sample': { template: '<div />' },
        'reset-text-styling-dialog': { template: '<div />' },
        'v-select': passthrough,
        'v-slider': passthrough,
        // a valid form, whichever way the component reads it: through validate() or through v-model,
        // which the real v-form updates with its validity after mounting
        'v-form': {
            template: '<form><slot /></form>',
            emits: ['update:modelValue'],
            mounted() { this.$emit('update:modelValue', true); },
            methods: { validate: () => Promise.resolve({ valid: true, errors: [] }), reset() {}, resetValidation() {} },
        },
    };

    function lastUpdate(wrapper) {
        const updates = wrapper.emitted('update');
        return updates[updates.length - 1][0];
    }

    it('shows current defaults to a user who holds the obsolete defaults', async () => {
        stubAxios(obsolete);
        const wrapper = mount(UserSettingsTextStyling, { global: { plugins: [vuetify()], stubs: childStubs } });
        await flushPromises();

        expect(bytes(wrapper.vm.textStyling)).toBe(bytes(defaultTextThemes));
        expect(bytes(lastUpdate(wrapper))).toBe(bytes(defaultTextThemes));
        wrapper.unmount();
    });

    it('keeps custom values in the editor and in the emitted payload', async () => {
        const custom = customFixture();
        stubAxios(custom);
        const wrapper = mount(UserSettingsTextStyling, { global: { plugins: [vuetify()], stubs: childStubs } });
        await flushPromises();

        expect(bytes(wrapper.vm.textStyling)).toBe(bytes(custom));
        expect(bytes(lastUpdate(wrapper))).toBe(bytes(custom));
        wrapper.unmount();
    });

    it('keeps the defaults when the user has no saved styling', async () => {
        stubAxios(null);
        const wrapper = mount(UserSettingsTextStyling, { global: { plugins: [vuetify()], stubs: childStubs } });
        await flushPromises();

        expect(bytes(lastUpdate(wrapper))).toBe(bytes(defaultTextThemes));
        wrapper.unmount();
    });

    async function saveThemes(saved) {
        const post = stubAxios(saved);
        const store = createStore({ modules: { shared } });
        const wrapper = mount(UserSettingsThemes, {
            global: {
                plugins: [appVuetify, store],
                stubs: {
                    ...childStubs,
                    'user-settings-text-styling': UserSettingsTextStyling,
                },
            },
        });
        await flushPromises();

        const saveButton = wrapper.findAll('div, button').filter((element) => element.text() === 'Save').at(-1);
        await saveButton.trigger('click');
        await flushPromises();

        const call = post.mock.calls.find(([url]) => url === '/settings/user/update');
        wrapper.unmount();

        return { call, store };
    }

    it('posts the upgraded defaults of an obsolete user on save', async () => {
        const { call, store } = await saveThemes(obsolete);

        expect(call).toBeDefined();
        expect(bytes(call[1].settings.textStyling)).toBe(bytes(defaultTextThemes));
        expect(bytes(store.state.shared.textStylingSettings)).toBe(bytes(defaultTextThemes));
    });

    it('posts the exact custom bytes on save', async () => {
        const custom = customFixture();
        const { call, store } = await saveThemes(custom);

        expect(call).toBeDefined();
        expect(bytes(call[1].settings.textStyling)).toBe(bytes(custom));
        expect(bytes(store.state.shared.textStylingSettings)).toBe(bytes(custom));
    });

    function mountLayout(textStyling, theme) {
        localStorage.setItem('theme', JSON.stringify(theme));
        vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
        vi.stubGlobal('axios', { get: vi.fn(() => Promise.resolve({ data: [] })), post: vi.fn(() => Promise.resolve({ data: [] })) });
        const store = createStore({ modules: { shared } });

        const wrapper = mount(Layout, {
            props: {
                _selectedLanguage: 'spanish',
                themeSettings: { vuetifyThemes: { light: {}, dark: {} }, textStyling },
            },
            global: {
                plugins: [appVuetify, store],
                stubs: {
                    'router-view': true,
                    'v-app': passthrough,
                    'v-main': { template: '<main><slot /></main>' },
                    'v-navigation-drawer': passthrough,
                    'v-app-bar': passthrough,
                    'v-bottom-navigation': passthrough,
                    'v-dialog': passthrough,
                    'v-select': passthrough,
                },
                mocks: { $route: { fullPath: '/' } },
            },
        });

        return { wrapper, store };
    }

    it('applies the current defaults of an obsolete user to the page', async () => {
        const { wrapper, store } = mountLayout(clone(obsolete), 'eink');
        await flushPromises();

        expect(bytes(store.state.shared.textStylingSettings)).toBe(bytes(defaultTextThemes));
        const main = wrapper.find('main');
        expect(main.element.style.getPropertyValue('--interactive-text-wordLevel-5-background-transparency')).toBe('0%');
        wrapper.unmount();
        localStorage.clear();
    });

    it('applies the current dark text colors of an obsolete user and keeps custom ones', async () => {
        const obsoleteLayout = mountLayout(clone(obsolete), 'dark');
        await flushPromises();
        expect(obsoleteLayout.wrapper.find('main').element.style.getPropertyValue('--interactive-text-wordLevel-1-color')).toBe('#FFFFFF');
        obsoleteLayout.wrapper.unmount();

        const custom = customFixture();
        const customLayout = mountLayout(clone(custom), 'dark');
        await flushPromises();
        const main = customLayout.wrapper.find('main');
        expect(main.element.style.getPropertyValue('--interactive-text-wordLevel-1-color')).toBe('#333333');
        expect(main.element.style.getPropertyValue('--interactive-text-wordLevel-1-border-color')).toBe('#ff00ff');
        expect(main.element.style.getPropertyValue('--interactive-text-wordLevel-3-color')).toBe('#3333AA');
        expect(bytes(customLayout.store.state.shared.textStylingSettings)).toBe(bytes(custom));
        customLayout.wrapper.unmount();
        localStorage.clear();
    });
});
