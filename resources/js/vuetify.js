import 'vuetify/styles';
import '@mdi/font/css/materialdesignicons.css';
import { createVuetify } from 'vuetify';
import { aliases, mdi } from 'vuetify/iconsets/mdi';
import * as components from 'vuetify/components';
import * as directives from 'vuetify/directives';
import defaultThemes from './themes';
import { getThemeVariables } from './themeVariables';

export default createVuetify({
    components,
    directives,
    icons: {
        defaultSet: 'mdi',
        aliases,
        sets: { mdi },
    },
    theme: {
        defaultTheme: 'light',
        themes: {
            light: { dark: false, colors: defaultThemes.light, variables: getThemeVariables('light') },
            dark: { dark: true, colors: defaultThemes.dark, variables: getThemeVariables('dark') },
            eink: { dark: false, colors: defaultThemes.eink, variables: getThemeVariables('eink') },
        },
    },
});
