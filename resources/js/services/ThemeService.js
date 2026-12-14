import { DefaultLocalStorageManager } from './LocalStorageManagerService'
import defaultThemes from './../themes';
import { getThemeVariables } from './../themeVariables';

const localStorageManager = DefaultLocalStorageManager

class ThemeService {
    constructor() {
        
    }

    getCookie(name) {
        const prefix = `${name}=`;
        const cookies = document.cookie ? document.cookie.split('; ') : [];
        const cookie = cookies.find((entry) => entry.indexOf(prefix) === 0);
        return cookie ? decodeURIComponent(cookie.slice(prefix.length)) : null;
    }

    setCookie(name, value, days = 365) {
        const expires = new Date(Date.now() + days * 864e5).toUTCString();
        document.cookie = name + '=' + encodeURIComponent(value) + '; expires=' + expires + '; path=/';
    }

    getStoredTheme() {
        const storedTheme = localStorageManager.loadSetting('theme');
        const cookieTheme = this.getCookie('theme');

        if (storedTheme) {
            if (cookieTheme !== storedTheme) {
                this.setCookie('theme', storedTheme);
            }

            return storedTheme;
        }

        return cookieTheme;
    }

    getResolvedTheme() {
        if (localStorageManager.loadSetting('theme-auto')) {
            return this.getAutoTheme();
        }

        return this.getStoredTheme() || 'light';
    }

    setDefaultVuetifyTheme(vuetifyHandler) {
        const themeName = this.getResolvedTheme();
        const lightTheme = themeName === 'eink' ? defaultThemes.eink : defaultThemes.light;

        this.setThemeColors(vuetifyHandler, 'light', lightTheme);
        this.setThemeColors(vuetifyHandler, 'dark', defaultThemes.dark);
        this.setThemeColors(vuetifyHandler, 'eink', defaultThemes.eink);
        this.setActiveTheme(vuetifyHandler, themeName === 'dark' ? 'dark' : themeName === 'eink' ? 'eink' : 'light');
    }

    // Replaces the colours of a Vuetify theme. The theme's Vuetify variables
    // (--v-hover-opacity, --v-border-opacity, ...) are kept or restored, never
    // emptied: an empty object leaves every var(--v-*-opacity) invalid.
    buildTheme(existingTheme, themeName, colors) {
        return {
            ...(existingTheme || {}),
            dark: themeName === 'dark',
            colors: JSON.parse(JSON.stringify(colors)),
            variables: {
                ...getThemeVariables(themeName),
                ...(existingTheme?.variables || {}),
            },
        };
    }

    setThemeColors(vuetifyHandler, themeName, colors) {
        if (vuetifyHandler?.theme?.themes?.value) {
            vuetifyHandler.theme.themes.value[themeName] = this.buildTheme(vuetifyHandler.theme.themes.value[themeName], themeName, colors);
            return;
        }

        if (vuetifyHandler?.theme?.themes) {
            vuetifyHandler.theme.themes[themeName] = this.buildTheme(vuetifyHandler.theme.themes[themeName], themeName, colors);
        }
    }

    setActiveTheme(vuetifyHandler, themeName) {
        if (vuetifyHandler?.theme?.global?.name?.value !== undefined) {
            vuetifyHandler.theme.global.name.value = themeName;
            return;
        }

        if (vuetifyHandler?.theme?.global?.name !== undefined) {
            vuetifyHandler.theme.global.name = themeName;
            return;
        }

        if (vuetifyHandler?.theme) {
            vuetifyHandler.theme.dark = themeName === 'dark';
        }
    }


    // applies the vuetify theme stored in the vuex store
    setVuetifyTheme(vuetifyHandler, storeHandler) {
        const vuetifyThemeSettings = storeHandler.state.shared.vuetifyThemeSettings

        if (vuetifyThemeSettings === null) {
            return
        }

        let lightTheme = {}
        let darkTheme = {}
        const currentTheme = this.getResolvedTheme();
        let themeSettingNames = Object.keys(defaultThemes.light)
        themeSettingNames.forEach((name) => {
            if (currentTheme === 'eink') {
                lightTheme[name] = JSON.parse(JSON.stringify(defaultThemes['eink'][name]));
            } else {
                lightTheme[name] = vuetifyThemeSettings['light'][name] ?? JSON.parse(JSON.stringify(defaultThemes['light'][name]));
            }

            darkTheme[name] = vuetifyThemeSettings['dark'][name] ?? JSON.parse(JSON.stringify(defaultThemes['dark'][name]));
        });

        this.setThemeColors(vuetifyHandler, 'light', lightTheme);
        this.setThemeColors(vuetifyHandler, 'dark', darkTheme);
        this.setThemeColors(vuetifyHandler, 'eink', currentTheme === 'eink' ? lightTheme : defaultThemes.eink);
        this.setActiveTheme(vuetifyHandler, currentTheme === 'dark' ? 'dark' : currentTheme === 'eink' ? 'eink' : 'light');
    }

    getCurrentTheme() {
        if (localStorageManager.loadSetting('theme-auto')) {
            return 'auto'
        } else {
            return this.getStoredTheme() || 'light';
        };
    }

    getAutoTheme() {
        let autoTheme;
        if (window.matchMedia("(prefers-color-scheme: dark)").matches) {
            autoTheme = 'dark';
        } else {
            autoTheme = 'light';
        }

        return autoTheme;
    }

    isAuto() {
        return localStorageManager.loadSetting('theme-auto') === true;
    }
}

export default new ThemeService();
