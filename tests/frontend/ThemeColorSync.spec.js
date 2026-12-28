import { config, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';
import * as directives from 'vuetify/directives';
import UserSettingsThemes from '../../resources/js/components/UserSettings/ThemeSettings/UserSettingsThemes.vue';
import defaultThemes from '../../resources/js/themes';
import defaultTextThemes from '../../resources/js/textThemes';
import ThemeService from '../../resources/js/services/ThemeService';

// The shared test setup replaces layout primitives with pass-through stubs.
// These tests render the real Vuetify table, picker, text field and card.
config.global.stubs = {};

globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
};
globalThis.visualViewport ??= { width: 1024, height: 768, addEventListener() {}, removeEventListener() {} };

// Mounting the real picker and both colour tables is slow on a cold start.
vi.setConfig({ testTimeout: 20000 });

const commit = vi.fn();
let post;
let wrappers = [];

// A shape that older versions of the editor stored: the first 18 keys of the palette.
const legacyKeys = Object.keys(defaultThemes.light).slice(0, 18);
const subset = (palette, keys) => Object.fromEntries(keys.map((key) => [key, palette[key]]));
const fullKeys = Object.keys(defaultThemes.light);

function customTheme(theme, overrides) {
    return { ...subset(defaultThemes[theme], fullKeys), ...overrides };
}

const fixtures = {
    full: JSON.stringify({
        light: customTheme('light', { primary: '#3f7a5c', error: '#12AbCd', text: '#111' + '111' }),
        dark: customTheme('dark', { primary: '#c5947d', foreground: '#2A2930' }),
        eink: customTheme('eink', { text: '#111111' }),
    }),
    legacy: JSON.stringify({
        light: { ...subset(defaultThemes.light, legacyKeys), primary: '#3f7a5c' },
        dark: { ...subset(defaultThemes.dark, legacyKeys), primary: '#c5947d' },
        eink: { ...subset(defaultThemes.eink, legacyKeys), text: '#111111' },
    }),
    // e-ink keeps keys the editor never lists, ahead of and after the listed ones
    einkExtras: JSON.stringify({
        light: customTheme('light', { primary: '#3f7a5c' }),
        dark: customTheme('dark', { primary: '#c5947d' }),
        eink: { name: 'eink', secondary: '#AaBbCc', ...customTheme('eink', { text: '#111111' }) },
    }),
    // a row stored before the e-ink theme existed has no eink object at all
    missingEink: JSON.stringify({
        light: customTheme('light', { primary: '#3f7a5c' }),
        dark: customTheme('dark', { primary: '#c5947d' }),
    }),
};

const customTextStyling = (() => {
    const styling = JSON.parse(JSON.stringify(defaultTextThemes));
    styling.light['level-1'] ??= undefined;
    const firstLevel = Object.keys(styling.light)[0];
    styling.light[firstLevel].backgroundColor = '#7a3e9d';
    return styling;
})();

// The number of following /settings/user/update posts that the server rejects.
let failingUpdates = 0;

function mockAxios({ themes = null, textStyling = customTextStyling, textStylingResponse = null } = {}) {
    failingUpdates = 0;
    post = vi.fn((url, data) => {
        if (url === '/settings/user/get' && data.settingNames[0] === 'vuetifyThemes') {
            return Promise.resolve({ status: 200, data: { vuetifyThemes: themes === null ? null : JSON.parse(themes) } });
        }
        if (url === '/settings/user/get' && data.settingNames[0] === 'textStyling') {
            return textStylingResponse ? textStylingResponse() : Promise.resolve({ status: 200, data: { textStyling } });
        }
        if (url === '/settings/user/update' && failingUpdates > 0) {
            failingUpdates -= 1;
            return Promise.reject({ response: { status: 500, data: {} } });
        }
        return Promise.resolve({ status: 200, data: {} });
    });
    globalThis.axios = { post, get: vi.fn(() => Promise.resolve({ data: {} })) };
}

async function open(options = {}) {
    mockAxios(options);
    vi.spyOn(ThemeService, 'setVuetifyTheme').mockImplementation(() => {});
    const wrapper = mount(UserSettingsThemes, {
        attachTo: document.body,
        props: { language: 'german' },
        global: {
            plugins: [createVuetify({ components, directives })],
            mocks: { $store: { commit } },
        },
    });
    wrappers.push(wrapper);
    await flushPromises();
    await flushPromises();
    return wrapper;
}

// Opens the theme select of the colour table and clicks the item, as a user does.
async function chooseThemeFromMenu(wrapper, theme) {
    const select = wrapper.findAllComponents({ name: 'VSelect' }).find((item) => item.element.closest('#theme-selection'));
    const title = select.props('items').find((item) => item.value === theme).name;
    await select.find('.v-field').trigger('mousedown');
    await flushPromises();
    const option = [...document.querySelectorAll('.v-overlay--active .v-list-item')].find((item) => item.textContent.trim() === title);
    expect(option, `menu item ${title}`).toBeDefined();
    option.click();
    await flushPromises();
    expect(select.props('modelValue')).toBe(theme);
    expect(wrapper.vm.selectedTheme).toBe(theme);
}

async function selectTheme(wrapper, theme) {
    wrapper.findAllComponents({ name: 'VSelect' }).find((select) => select.element.closest('#theme-selection')).vm.$emit('update:modelValue', theme);
    await flushPromises();
}

const colorTable = (wrapper) => wrapper.findAll('.theme-color-table').at(-1);
const rowNamed = (wrapper, name) => rows(wrapper).find((row) => row.find('td').text().trim() === name);
const rows = (wrapper) => colorTable(wrapper).findAll('tbody tr');
const hexInput = (row) => row.find('input[type="text"]');
const swatch = (row) => row.findAll('td')[1].find('.v-card');
const saveButton = (wrapper) => wrapper.findAll('button').find((button) => button.text().trim() === 'Save');
const posts = () => post.mock.calls.filter(([url]) => url === '/settings/user/update').map(([, body]) => body.settings);

// jsdom serialises the inline colour as rgb(); compare through the same parser.
const rgb = (hex) => {
    const probe = document.createElement('div');
    probe.style.backgroundColor = hex;
    return probe.style.backgroundColor;
};

async function openPicker(wrapper, row) {
    await swatch(row).trigger('click');
    await flushPromises();
    return wrapper.findComponent({ name: 'VColorPicker' });
}

async function save(wrapper) {
    post.mockClear();
    await saveButton(wrapper).trigger('click');
    await flushPromises();
}

beforeEach(() => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    commit.mockClear();
});

afterEach(() => {
    wrappers.forEach((wrapper) => wrapper.unmount());
    wrappers = [];
    document.body.innerHTML = '';
    vi.restoreAllMocks();
});

const themeNames = { light: 'lightTheme', dark: 'darkTheme', eink: 'einkTheme' };

describe('picker and Hex field stay in sync', () => {
    it.each(['light', 'dark', 'eink'])('shows a picked colour in Hex, swatch and picker in the %s theme', async (theme) => {
        const wrapper = await open({ themes: fixtures.full });
        await selectTheme(wrapper, theme);
        const before = Object.fromEntries(Object.keys(themeNames).map((key) => [key, wrapper.vm[themeNames[key]].map((row) => row.value)]));
        const row = rows(wrapper)[4];
        const picker = await openPicker(wrapper, row);

        expect(picker.exists()).toBe(true);
        expect(picker.props('mode')).toBe('hex');

        picker.vm.$emit('update:modelValue', '#C05D27');
        await flushPromises();

        expect(hexInput(row).element.value).toBe('#C05D27');
        expect(swatch(row).element.style.backgroundColor).toBe(rgb('#C05D27'));
        expect(wrapper.findComponent({ name: 'VColorPicker' }).props('modelValue')).toBe('#C05D27');

        // no other row, and no other theme, moved
        Object.keys(themeNames).forEach((key) => {
            wrapper.vm[themeNames[key]].forEach((item, index) => {
                const expected = key === theme && index === 4 ? '#C05D27' : before[key][index];
                expect(item.value).toBe(expected);
            });
        });
        rows(wrapper).forEach((other, index) => {
            if (index !== 4) {
                expect(hexInput(other).element.value).toBe(before[theme][index]);
            }
        });

        // Save posts the picked value under that theme only
        const name = wrapper.vm[themeNames[theme]][4].name;
        await save(wrapper);
        const saved = posts()[0].vuetifyThemes;
        expect(saved[theme][name]).toBe('#C05D27');
        Object.keys(themeNames).filter((key) => key !== theme).forEach((key) => {
            expect(JSON.stringify(saved[key])).toBe(JSON.stringify(JSON.parse(fixtures.full)[key]));
        });
    });

    it('moves picker and swatch when a valid Hex is typed, without a key release', async () => {
        const wrapper = await open({ themes: fixtures.full });
        const row = rows(wrapper)[0];
        const picker = await openPicker(wrapper, row);

        await hexInput(row).setValue('#123456');
        await flushPromises();

        expect(wrapper.findComponent({ name: 'VColorPicker' }).props('modelValue')).toBe('#123456');
        expect(swatch(row).element.style.backgroundColor).toBe(rgb('#123456'));
        expect(picker.exists()).toBe(true);
    });

    it('leaves picker, swatch and value alone for an invalid Hex and shows the message', async () => {
        const wrapper = await open({ themes: fixtures.full });
        const row = rows(wrapper)[0];
        const before = wrapper.vm.lightTheme[0].value;
        await openPicker(wrapper, row);

        await hexInput(row).setValue('#12');
        await flushPromises();

        expect(wrapper.findComponent({ name: 'VColorPicker' }).props('modelValue')).toBe(before);
        expect(swatch(row).element.style.backgroundColor).toBe(rgb(before));
        expect(wrapper.vm.lightTheme[0].value).toBe(before);
        expect(row.text()).toContain('Invalid hex value.');
        expect(saveButton(wrapper).attributes('disabled')).toBeDefined();
    });

    it.each(['light', 'dark', 'eink'])('paints every swatch with its row value in the %s theme', async (theme) => {
        const wrapper = await open({ themes: fixtures.full });
        await selectTheme(wrapper, theme);
        const items = wrapper.vm[themeNames[theme]];

        expect(rows(wrapper)).toHaveLength(fullKeys.length);
        rows(wrapper).forEach((row, index) => {
            expect(swatch(row).element.style.backgroundColor).toBe(rgb(items[index].value));
        });
    });
});

describe('text styling colours table', () => {
    it('paints its three swatches with the colours of the selected level', async () => {
        const wrapper = await open({ themes: fixtures.full });
        const table = wrapper.findAll('.theme-color-table')[0];
        const cards = table.findAll('tbody tr').slice(0, 3).map((row) => row.find('.v-card'));
        const vm = wrapper.findComponent({ name: 'UserSettingsTextStyling' }).vm;
        const current = vm.textStyling[vm.selectedTheme][vm.selectedLevel];

        expect(cards).toHaveLength(3);
        expect(cards[0].element.style.backgroundColor).toBe(rgb(current.borderColor));
        expect(cards[1].element.style.backgroundColor).toBe(rgb(current.textColor));
        expect(cards[2].element.style.backgroundColor).toBe(rgb(current.backgroundColor));
        expect(table.classes()).toContain('theme-color-table');
        expect(colorTable(wrapper).classes()).toContain('theme-color-table');
    });

    it('keeps room above the transparency slider for its always-on thumb label', async () => {
        const wrapper = await open({ themes: fixtures.full });
        const table = wrapper.findAll('.theme-color-table')[0];
        const slider = table.findComponent({ name: 'VSlider' });

        expect(slider.exists()).toBe(true);
        expect(slider.props('thumbLabel')).toBe('always');
        expect(slider.element.closest('td').getAttribute('colspan')).toBe('3');
        expect(slider.element.parentElement.classList.contains('pt-9')).toBe(true);
    });
});

describe('save keeps the stored bytes', () => {
    const edited = (stored, theme, key, value) => {
        const copy = JSON.parse(stored);
        copy[theme][key] = value;
        return JSON.stringify(copy);
    };

    it.each(Object.keys(fixtures))('posts the stored string unchanged for %s when nothing was edited', async (name) => {
        const wrapper = await open({ themes: fixtures[name] });
        await save(wrapper);

        expect(posts()).toHaveLength(1);
        expect(JSON.stringify(posts()[0].vuetifyThemes)).toBe(fixtures[name]);
    });

    it.each(Object.keys(fixtures))('changes only the edited key for %s, and a repeated save is identical', async (name) => {
        const wrapper = await open({ themes: fixtures[name] });
        const row = rows(wrapper)[0];
        const key = wrapper.vm.lightTheme[0].name;
        await hexInput(row).setValue('#0A0B0C');
        await flushPromises();

        await save(wrapper);
        const expected = edited(fixtures[name], 'light', key, '#0A0B0C');
        expect(JSON.stringify(posts()[0].vuetifyThemes)).toBe(expected);

        await save(wrapper);
        expect(JSON.stringify(posts()[0].vuetifyThemes)).toBe(expected);

        // reload with the posted payload: Hex shows the edited value
        wrappers.pop().unmount();
        const reloaded = await open({ themes: expected });
        expect(hexInput(rows(reloaded)[0]).element.value).toBe('#0A0B0C');
    });

    it('writes the full palette when nothing is stored yet', async () => {
        const wrapper = await open({ themes: null });
        await save(wrapper);

        const saved = posts()[0].vuetifyThemes;
        expect(Object.keys(saved)).toEqual(['light', 'dark', 'eink']);
        expect(Object.keys(saved.light)).toEqual(fullKeys);
        expect(saved.light.background).toBe(defaultThemes.light.background);
        expect(saved.dark.background).toBe(defaultThemes.dark.background);
        expect(Object.keys(saved.eink)).toEqual(fullKeys);
    });

    it.each(['light', 'dark', 'eink'])('resets only the clicked key to the %s default', async (theme) => {
        const wrapper = await open({ themes: fixtures.full });
        await chooseThemeFromMenu(wrapper, theme);
        const row = rowNamed(wrapper, 'primary');
        const otherValues = () => rows(wrapper).filter((other) => other.find('td').text().trim() !== 'primary').map((other) => hexInput(other).element.value);
        const others = otherValues();
        expect(others).toHaveLength(fullKeys.length - 1);

        await hexInput(row).setValue('#0A0B0C');
        await flushPromises();
        expect(swatch(row).element.style.backgroundColor).toBe(rgb('#0A0B0C'));

        await row.find('button[title="Restore default"]').trigger('click');
        await flushPromises();

        const resetRow = rowNamed(wrapper, 'primary');
        expect(hexInput(resetRow).element.value).toBe(defaultThemes[theme].primary);
        expect(swatch(resetRow).element.style.backgroundColor).toBe(rgb(defaultThemes[theme].primary));
        expect(otherValues()).toEqual(others);

        await save(wrapper);
        expect(JSON.stringify(posts()[0].vuetifyThemes)).toBe(edited(fixtures.full, theme, 'primary', defaultThemes[theme].primary));
    });

    it('keeps an edit that returns a key to its loaded value after an earlier save', async () => {
        const wrapper = await open({ themes: fixtures.full });
        const loaded = JSON.parse(fixtures.full).light.primary;

        await hexInput(rowNamed(wrapper, 'primary')).setValue('#224466');
        await flushPromises();
        await save(wrapper);
        expect(JSON.stringify(posts()[0].vuetifyThemes)).toBe(edited(fixtures.full, 'light', 'primary', '#224466'));

        await hexInput(rowNamed(wrapper, 'primary')).setValue(loaded);
        await flushPromises();
        await save(wrapper);
        expect(JSON.stringify(posts()[0].vuetifyThemes)).toBe(fixtures.full);
    });
});

describe('a failed save keeps the stored bytes and the edit', () => {
    const errorText = 'An error has occurred while saving color theme settings.';

    async function failedSave(wrapper) {
        failingUpdates = 1;
        await save(wrapper);
        expect(posts()).toHaveLength(1);
        expect(wrapper.text()).toContain(errorText);
        expect(wrapper.vm.saving).toBe(false);
        expect(saveButton(wrapper).attributes('disabled')).toBeUndefined();
    }

    it.each(['light', 'dark', 'eink'])('posts the edit again on a retry after the server rejected it in the %s theme', async (theme) => {
        const wrapper = await open({ themes: fixtures.full });
        await chooseThemeFromMenu(wrapper, theme);
        await hexInput(rowNamed(wrapper, 'primary')).setValue('#224466');
        await flushPromises();
        const expected = JSON.parse(fixtures.full);
        expected[theme].primary = '#224466';

        await failedSave(wrapper);
        expect(JSON.stringify(posts()[0].vuetifyThemes)).toBe(JSON.stringify(expected));
        expect(commit).not.toHaveBeenCalledWith('shared/setVuetifyThemeSettings', expect.anything());

        await save(wrapper);
        expect(posts()).toHaveLength(1);
        expect(JSON.stringify(posts()[0].vuetifyThemes)).toBe(JSON.stringify(expected));
        expect(wrapper.text()).not.toContain(errorText);
        expect(commit).toHaveBeenCalledWith('shared/setVuetifyThemeSettings', expected);
    });

    it('posts the stored string byte for byte when the edit is typed back after a failed save', async () => {
        const wrapper = await open({ themes: fixtures.full });
        const loaded = JSON.parse(fixtures.full).light.primary;
        await hexInput(rowNamed(wrapper, 'primary')).setValue('#224466');
        await flushPromises();

        await failedSave(wrapper);

        await hexInput(rowNamed(wrapper, 'primary')).setValue(loaded);
        await flushPromises();
        await save(wrapper);
        expect(JSON.stringify(posts()[0].vuetifyThemes)).toBe(fixtures.full);
    });
});

describe('a stored row without one theme object', () => {
    it('adds only the edited e-ink key and leaves the other themes as stored', async () => {
        const wrapper = await open({ themes: fixtures.missingEink });
        await chooseThemeFromMenu(wrapper, 'eink');
        const row = rowNamed(wrapper, 'primary');
        expect(hexInput(row).element.value).toBe(defaultThemes.eink.primary);

        await hexInput(row).setValue('#0A0B0C');
        await flushPromises();
        await save(wrapper);

        expect(posts()).toHaveLength(1);
        expect(wrapper.vm.saving).toBe(false);
        const expected = JSON.parse(fixtures.missingEink);
        expected.eink = { primary: '#0A0B0C' };
        expect(JSON.stringify(posts()[0].vuetifyThemes)).toBe(JSON.stringify(expected));
    });
});

describe('text styling is only posted after it was read', () => {
    it('omits it when the read fails', async () => {
        const wrapper = await open({
            themes: fixtures.full,
            textStylingResponse: () => Promise.reject({ response: { status: 500, data: {} } }),
        });
        await save(wrapper);

        expect(posts()).toHaveLength(1);
        expect('textStyling' in posts()[0]).toBe(false);
        expect(JSON.stringify(posts()[0].vuetifyThemes)).toBe(fixtures.full);
        expect(commit).not.toHaveBeenCalledWith('shared/setTextStylingSettings', expect.anything());
    });

    it('omits it when Save is pressed before the read resolves', async () => {
        let resolve;
        const wrapper = await open({
            themes: fixtures.full,
            textStylingResponse: () => new Promise((done) => { resolve = done; }),
        });
        await save(wrapper);
        expect('textStyling' in posts()[0]).toBe(false);

        resolve({ status: 200, data: { textStyling: customTextStyling } });
        await flushPromises();
        await save(wrapper);
        expect(JSON.stringify(posts()[0].textStyling)).toBe(JSON.stringify(customTextStyling));
    });

    it('posts the edited styling after a successful read and an edit', async () => {
        const wrapper = await open({ themes: fixtures.full });
        const vm = wrapper.findComponent({ name: 'UserSettingsTextStyling' }).vm;
        const level = vm.selectedLevel;
        const theme = vm.selectedTheme;
        vm.textStyling[theme][level].borderColor = '#0A0B0C';
        vm.updateSampleTextStyling();
        await flushPromises();
        await save(wrapper);

        const expected = JSON.parse(JSON.stringify(customTextStyling));
        expected[theme][level].borderColor = '#0A0B0C';
        expect(JSON.stringify(posts()[0].textStyling)).toBe(JSON.stringify(expected));
    });
});

// The text of a name cell split at its <wbr> elements; the help icon and its menu end it.
function nameSegments(cell) {
    const segments = [''];
    for (const node of cell.childNodes) {
        if (node.nodeType === Node.TEXT_NODE) {
            segments[segments.length - 1] += node.textContent;
        } else if (node.nodeName === 'WBR') {
            segments.push('');
        } else if (node.nodeType === Node.ELEMENT_NODE) {
            break;
        }
    }
    return segments.map((segment) => segment.trim());
}

describe('colour names on phones', () => {
    it.each(['light', 'dark', 'eink'])('offers a line break before each camelCase part and nowhere else in the %s theme', async (theme) => {
        const wrapper = await open({ themes: fixtures.full });
        await selectTheme(wrapper, theme);
        const names = wrapper.vm[themeNames[theme]].map((row) => row.name);
        expect(rows(wrapper).length).toBe(names.length);

        rows(wrapper).forEach((row, index) => {
            const cell = row.find('td').element;
            const segments = nameSegments(cell);
            // The stored key is shown unchanged.
            expect(cell.textContent.trim()).toBe(names[index]);
            expect(segments.join('')).toBe(names[index]);
            segments.forEach((segment, position) => {
                expect(segment.length, `${names[index]} part ${position}`).toBeGreaterThan(0);
                // A part has no capital after its first letter, so every camelCase boundary has a break.
                expect(/[A-Z]/.test(segment.slice(1)), `${names[index]} part ${segment}`).toBe(false);
                if (position > 0) {
                    expect(segment[0], `${names[index]} part ${segment}`).toMatch(/[A-Z]/);
                }
            });
        });

        const parts = (name) => nameSegments(rowNamed(wrapper, name).find('td').element);
        expect(parts('surfaceElevated')).toEqual(['surface', 'Elevated']);
        expect(parts('highlightedWordBackground')).toEqual(['highlighted', 'Word', 'Background']);
        expect(parts('readerWordSelection')).toEqual(['reader', 'Word', 'Selection']);
        expect(parts('on-error')).toEqual(['on-error']);
        expect(parts('primary')).toEqual(['primary']);
    });

    it('gives the text styling card 16px side padding below 600px and 32px from 600px', async () => {
        const wrapper = await open({ themes: fixtures.full });
        const container = wrapper.find('#text-user-settings .v-container');
        expect(container.exists()).toBe(true);
        const classes = [...container.element.classList];
        expect(classes).toEqual(expect.arrayContaining(['px-4', 'px-sm-8', 'py-8']));
        expect(classes.some((name) => /^(pa|px|ps|pe|pl|pr)-(\d|n)/.test(name) && !['px-4', 'px-sm-8'].includes(name))).toBe(false);
    });
});
