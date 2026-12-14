import { describe, expect, it, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createVuetify } from 'vuetify';
import vuetify from '@/vuetify';
import defaultThemes from '@/themes';
import defaultTextThemes from '@/textThemes';
import { getThemeVariables, themeVariables } from '@/themeVariables';
import ThemeService from '@/services/ThemeService';
import { DefaultLocalStorageManager, defaultSettings } from '@/services/LocalStorageManagerService';

const root = process.cwd();
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

const THEMES = ['light', 'dark', 'eink'];
const REQUIRED_VARIABLES = [
    'border-color', 'border-opacity', 'high-emphasis-opacity', 'medium-emphasis-opacity', 'disabled-opacity',
    'idle-opacity', 'hover-opacity', 'focus-opacity', 'selected-opacity', 'activated-opacity', 'pressed-opacity', 'dragged-opacity',
];

const isFilled = (value) => value !== undefined && value !== null && value !== '';

function expectAllVariablesFilled(themeObject) {
    for (const name of REQUIRED_VARIABLES) {
        expect(isFilled(themeObject.variables?.[name]), `${name} is empty`).toBe(true);
    }
}

// the CSS Vuetify writes into the page for one theme class
function themeCss(instance, themeName) {
    const css = instance.theme.styles.value;
    const start = css.indexOf(`.v-theme--${themeName} {`);
    expect(start, `no CSS for theme ${themeName}`).toBeGreaterThan(-1);
    return css.slice(start, css.indexOf('}', start));
}

function hexToRgb(hex) {
    return [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16));
}

function luminance(rgb) {
    const [r, g, b] = rgb.map((value) => {
        const channel = value / 255;
        return channel <= 0.03928 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4);
    });

    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
    const x = luminance(a);
    const y = luminance(b);

    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

// the colour Vuetify picks for text on a colour (black or white, whichever contrasts more)
function onColor(rgb) {
    return contrast([255, 255, 255], rgb) >= contrast([0, 0, 0], rgb) ? [255, 255, 255] : [0, 0, 0];
}

function blend(foreground, background, foregroundAlpha) {
    return foreground.map((value, index) => value * foregroundAlpha + background[index] * (1 - foregroundAlpha));
}

describe('Vuetify theme variables (MQ-02)', () => {
    it('are non-empty for the light, dark and eink themes the app is created with', () => {
        for (const name of THEMES) {
            expectAllVariablesFilled(vuetify.theme.themes.value[name]);
        }
    });

    it('are written into the generated CSS of every theme', () => {
        for (const name of THEMES) {
            const css = themeCss(vuetify, name);
            for (const variable of REQUIRED_VARIABLES) {
                expect(css, `--v-${variable} missing in ${name}`).toMatch(new RegExp(`--v-${variable}: \\S`));
            }
        }

        expect(themeCss(vuetify, 'light')).toContain('--v-hover-opacity: 0.04');
        expect(themeCss(vuetify, 'dark')).toContain('--v-activated-opacity: 0.12');
        expect(themeCss(vuetify, 'eink')).toContain('--v-border-opacity: 0.12');
    });

    it('equal the defaults Vuetify ships, so a Vuetify upgrade that changes them is noticed', () => {
        const plain = createVuetify();

        expect(themeVariables.light).toEqual(plain.theme.themes.value.light.variables);
        expect(themeVariables.dark).toEqual(plain.theme.themes.value.dark.variables);
        expect(themeVariables.eink).toEqual(plain.theme.themes.value.light.variables);
    });

    it('are returned as copies, so callers cannot change the shared defaults', () => {
        const copy = getThemeVariables('dark');
        copy['hover-opacity'] = 1;

        expect(getThemeVariables('dark')['hover-opacity']).toBe(0.04);
        expect(getThemeVariables('unknown-theme')).toEqual(themeVariables.light);
    });

    describe('after ThemeService changes the colours', () => {
        let handler;

        beforeEach(() => {
            handler = createVuetify({
                theme: {
                    defaultTheme: 'light',
                    themes: {
                        light: { dark: false, colors: defaultThemes.light },
                        dark: { dark: true, colors: defaultThemes.dark },
                        eink: { dark: false, colors: defaultThemes.eink },
                    },
                },
            });
            localStorage.clear();
            document.cookie = 'theme=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
        });

        it('setThemeColors keeps the variables and applies the new colours', () => {
            for (const name of THEMES) {
                ThemeService.setThemeColors(handler, name, { ...defaultThemes[name], primary: '#123456' });
                const theme = handler.theme.themes.value[name];

                expectAllVariablesFilled(theme);
                expect(theme.colors.primary).toBe('#123456');
                expect(theme.dark).toBe(name === 'dark');
                expect(themeCss(handler, name)).toContain('--v-hover-opacity');
            }
        });

        it('setThemeColors restores the variables of a theme that lost them', () => {
            handler.theme.themes.value.dark = { dark: true, colors: defaultThemes.dark, variables: {} };

            ThemeService.setThemeColors(handler, 'dark', defaultThemes.dark);

            expect(handler.theme.themes.value.dark.variables).toEqual(themeVariables.dark);
        });

        it('setThemeColors keeps a variable that was customised', () => {
            handler.theme.themes.value.light.variables['hover-opacity'] = 0.2;

            ThemeService.setThemeColors(handler, 'light', defaultThemes.light);

            expect(handler.theme.themes.value.light.variables['hover-opacity']).toBe(0.2);
            expectAllVariablesFilled(handler.theme.themes.value.light);
        });

        it('setDefaultVuetifyTheme and setVuetifyTheme leave every theme with its variables', () => {
            for (const name of THEMES) {
                localStorage.setItem('theme', JSON.stringify(name));
                const store = { state: { shared: { vuetifyThemeSettings: { light: { primary: '#222222' }, dark: { primary: '#eeeeee' } } } } };

                ThemeService.setDefaultVuetifyTheme(handler);
                for (const themeName of THEMES) {
                    expectAllVariablesFilled(handler.theme.themes.value[themeName]);
                }

                ThemeService.setVuetifyTheme(handler, store);
                for (const themeName of THEMES) {
                    expectAllVariablesFilled(handler.theme.themes.value[themeName]);
                }

                expect(handler.theme.global.name.value).toBe(name);
                expect(themeCss(handler, name)).toContain('--v-border-opacity: 0.12');
            }
        });
    });
});

describe('single source of truth for the theme (MQ-13)', () => {
    beforeEach(() => {
        localStorage.clear();
        document.cookie = 'theme=dark; path=/';
    });

    it('resolves the cookie theme when localStorage has none', () => {
        expect(ThemeService.getResolvedTheme()).toBe('dark');
    });

    it('does not let a settings object overwrite the theme', () => {
        expect(Object.keys(defaultSettings)).not.toContain('theme');

        DefaultLocalStorageManager.saveSettings({ ...defaultSettings, theme: 'light', fontSize: 22 });

        expect(localStorage.getItem('theme')).toBeNull();
        expect(DefaultLocalStorageManager.loadSetting('fontSize')).toBe(22);
        expect(ThemeService.getResolvedTheme()).toBe('dark');
    });

    it('still saves the theme when it is chosen explicitly', () => {
        DefaultLocalStorageManager.saveSetting('theme', 'eink');

        expect(ThemeService.getResolvedTheme()).toBe('eink');
    });

    it('is read through ThemeService only, never straight from localStorage', () => {
        const componentsDir = path.join(root, 'resources/js/components');
        const offenders = [];
        const walk = (dir) => {
            for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
                const full = path.join(dir, entry.name);
                if (entry.isDirectory()) {
                    walk(full);
                } else if (/\.(vue|js)$/.test(entry.name) && /loadSetting\(\s*['"]theme['"]\s*\)/.test(fs.readFileSync(full, 'utf8'))) {
                    offenders.push(path.relative(root, full));
                }
            }
        };
        walk(componentsDir);

        expect(offenders).toEqual([]);

        for (const file of ['TextReader/TextReader', 'Review/Review', 'Home/Home', 'Library/Library', 'Home/Calendar', 'Layout']) {
            expect(read(`resources/js/components/${file}.vue`), file).toContain('ThemeService.getResolvedTheme()');
        }
    });
});

describe('text colours that must stay readable (MQ-06 and RC2 contrast issues)', () => {
    const wordLevels = ['Level 1', 'Level 2', 'Level 3', 'Level 4', 'Level 5', 'Level 6', 'Level 7'];

    function textContrast(themeName, styleName) {
        const style = defaultTextThemes[themeName][styleName];
        const page = hexToRgb(defaultThemes[themeName].foreground);
        // backgroundTransparency is the percentage of the background colour that is see-through
        const background = blend(hexToRgb(style.backgroundColor), page, 1 - style.backgroundTransparency / 100);

        return contrast(hexToRgb(style.textColor), background);
    }

    for (const themeName of THEMES) {
        it(`every word and phrase level has text contrast >= 4.5:1 in ${themeName}`, () => {
            const styleNames = [
                'New word',
                ...wordLevels.map((level) => `${level} word`),
                ...wordLevels.map((level) => `${level} phrase`),
            ];

            for (const styleName of styleNames) {
                expect(textContrast(themeName, styleName), `${themeName} / ${styleName}`).toBeGreaterThanOrEqual(4.5);
            }
        });
    }

    for (const themeName of THEMES) {
        it(`a selected or hovered reader word has text contrast >= 4.5:1 in ${themeName}`, () => {
            const colors = defaultThemes[themeName];

            expect(contrast(hexToRgb(colors.highlightedWordText), hexToRgb(colors.readerWordSelection))).toBeGreaterThanOrEqual(4.5);
        });
    }

    it('e-ink Level 5 word is drawn like the other levels, not as white on white', () => {
        const level5 = defaultTextThemes.eink['Level 5 word'];

        expect(level5.backgroundTransparency).toBe(defaultTextThemes.eink['Level 4 word'].backgroundTransparency);
        expect(level5.backgroundTransparency).toBe(0);
    });

    for (const themeName of THEMES) {
        it(`Vocabulary box toolbar icons keep >= 3:1 against their button in ${themeName}`, () => {
            const scss = read('resources/sass/Text/VocabularyBox.scss');
            const toolbar = scss.slice(scss.indexOf('.vocab-box-toolbar {'));
            const iconRule = toolbar.slice(toolbar.indexOf('i.v-icon {'), toolbar.indexOf('}', toolbar.indexOf('i.v-icon {')));
            const colors = defaultThemes[themeName];
            const used = iconRule.match(/--v-theme-([\w-]+)/)[1];

            // the buttons are filled with the surface colour; the icons use its on-colour, which
            // Vuetify derives (black or white) when the theme does not define one
            expect(used).toBe('on-surface');
            expect(colors['on-surface']).toBeUndefined();
            const button = hexToRgb(colors.surface);
            expect(contrast(onColor(button), button)).toBeGreaterThanOrEqual(3);
        });
    }

    for (const themeName of THEMES) {
        it(`the Vocabulary result chip text is Vuetify's on-colour of its flat background in ${themeName}`, () => {
            const source = read('resources/js/components/Vocabulary/Vocabulary.vue');
            const chip = source.match(/<v-chip id="search-result-info"[^>]*>/)[0];
            const background = hexToRgb(defaultThemes[themeName].foreground);

            expect(chip).toContain('variant="flat"');
            expect(chip).toContain('color="foreground"');
            expect(contrast(onColor(background), background)).toBeGreaterThanOrEqual(4.5);
        });
    }
});
