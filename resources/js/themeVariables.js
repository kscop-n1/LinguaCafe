// Vuetify 3 theme variables (--v-border-color, --v-hover-opacity, ...) for the
// application's themes. Vuetify's tonal / hover / focus / disabled states and
// its borders read these at runtime, so a theme object must always carry them.
// The values below are Vuetify's own defaults for its light and dark themes;
// the e-ink theme is a light theme and uses the light set.
// Single source of truth: resources/js/vuetify.js builds the initial themes from
// it and ThemeService.setThemeColors re-applies it when a theme's colours change.

const light = {
    'border-color': '#000000',
    'border-opacity': 0.12,
    'high-emphasis-opacity': 0.87,
    'medium-emphasis-opacity': 0.60,
    'disabled-opacity': 0.38,
    'idle-opacity': 0.04,
    'hover-opacity': 0.04,
    'focus-opacity': 0.12,
    'selected-opacity': 0.08,
    'activated-opacity': 0.12,
    'pressed-opacity': 0.12,
    'dragged-opacity': 0.08,
    'theme-kbd': '#EEEEEE',
    'theme-on-kbd': '#000000',
    'theme-code': '#F5F5F5',
    'theme-on-code': '#000000',
};

const dark = {
    'border-color': '#FFFFFF',
    'border-opacity': 0.12,
    'high-emphasis-opacity': 1,
    'medium-emphasis-opacity': 0.70,
    'disabled-opacity': 0.50,
    'idle-opacity': 0.10,
    'hover-opacity': 0.04,
    'focus-opacity': 0.12,
    'selected-opacity': 0.08,
    'activated-opacity': 0.12,
    'pressed-opacity': 0.16,
    'dragged-opacity': 0.08,
    'theme-kbd': '#424242',
    'theme-on-kbd': '#FFFFFF',
    'theme-code': '#343434',
    'theme-on-code': '#CCCCCC',
};

export const themeVariables = {
    light,
    dark,
    eink: light,
};

// returns a fresh copy, so callers can never mutate the shared defaults
export function getThemeVariables(themeName) {
    return { ...(themeVariables[themeName] || themeVariables.light) };
}

export default themeVariables;
