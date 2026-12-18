import { createApp } from 'vue';
import { createRouter, createWebHistory } from 'vue-router';
import { createStore } from 'vuex';
import vuetify from './vuetify';
import { installChunkLoadRecovery } from './chunkLoadRecovery';

import './bootstrap';
import '../sass/app.scss';

window.__LINGUACAFE_BOOTSTRAP_STARTED = true;
const rootElement = document.querySelector('#app');
const app = createApp({
    template: rootElement ? rootElement.innerHTML : '',
});

app.mixin({
    computed: {
        currentThemeColors() {
            return this.$vuetify?.theme?.current?.value?.colors || this.$vuetify?.theme?.global?.current?.value?.colors || {};
        },
        dialogValue() {
            if (this.modelValue !== undefined) {
                return this.modelValue;
            }

            return this.$attrs?.modelValue !== undefined ? this.$attrs.modelValue : this.value;
        },
    },
    methods: {
        updateValue(value) {
            this.$emit('update:modelValue', value);
        },
    },
});


app.config.globalProperties.$cookie = {
    get(name) {
        const cookies = document.cookie ? document.cookie.split('; ') : [];
        const prefix = name + '=';
        const cookie = cookies.find((entry) => entry.indexOf(prefix) === 0);
        return cookie ? decodeURIComponent(cookie.slice(prefix.length)) : null;
    },
    set(name, value, days = 365) {
        const expires = new Date(Date.now() + days * 864e5).toUTCString();
        document.cookie = name + '=' + encodeURIComponent(value) + '; expires=' + expires + '; path=/';
    },
    delete(name) {
        document.cookie = name + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
    },
};


// layout
import Layout from './components/Layout.vue';
app.component('layout', Layout);

// shell dialogs used by the layout (the only globally registered components)
import LogoutDialog from './components/Dialogs/LogoutDialog.vue';
import StartReviewDialog from './components/Dialogs/StartReviewDialog.vue';
import ThemeSelectionDialog from './components/Dialogs/ThemeSelectionDialog.vue';
import LanguageSelectionDialog from './components/Dialogs/LanguageSelectionDialog.vue';
app.component('logout-dialog', LogoutDialog);
app.component('start-review-dialog', StartReviewDialog);
app.component('theme-selection-dialog', ThemeSelectionDialog);
app.component('language-selection-dialog', LanguageSelectionDialog);

// Route components load on demand; every other component is registered
// locally by the feature that uses it.
const UserManual = () => import('./components/UserManual/UserManual.vue');
const DevelopmentTools = () => import('./components/DevelopmentTools.vue');
const LoginForm = () => import('./components/Login/LoginForm.vue');
const UserSettingsLayout = () => import('./components/UserSettings/UserSettingsLayout.vue');
const AdminSettingsLayout = () => import('./components/Admin/AdminSettingsLayout.vue');
const Home = () => import('./components/Home/Home.vue');
const PatchNotes = () => import('./components/Home/PatchNotes.vue');
const Attributions = () => import('./components/Home/Attributions.vue');
const Library = () => import('./components/Library/Library.vue');
const TextReader = () => import('./components/TextReader/TextReader.vue');
const Review = () => import('./components/Review/Review.vue');
const Vocabulary = () => import('./components/Vocabulary/Vocabulary.vue');
const KanjiList = () => import('./components/Kanji/KanjiList.vue');
const KanjiDetails = () => import('./components/Kanji/KanjiDetails.vue');

const router = createRouter({
    history: createWebHistory(),
    routes: [
        { path: '/dev', component: DevelopmentTools },
        { path: '/', component: Home },
        { path: '/user-settings', component: UserSettingsLayout },
        { path: '/admin/:page?', component: AdminSettingsLayout },
        { path: '/user-manual/:currentPage?', component: UserManual },
        { path: '/patch-notes', component: PatchNotes },
        { path: '/attributions', component: Attributions },
        { path: '/login', component: LoginForm },
        { path: '/books/:bookId?', component: Library },
        { path: '/chapters/read/:chapterId', component: TextReader },
        { path: '/review/:practiceMode?/:bookId?/:chapterId?', component: Review },
        { path: '/vocabulary/search', component: Vocabulary },
        { path: '/vocabulary/search/:text/:stage/:book/:chapter/:translation/:phrases/:orderBy/:page', component: Vocabulary },
        { path: '/kanji/search', component: KanjiList },
        { path: '/kanji/:character', component: KanjiDetails },
    ]
})

installChunkLoadRecovery(router);

// vuex
import SharedStore from './vuex/Shared.js';
import InteractiveTextStore from './vuex/InteractiveText.js';
import HoverVocabularyBoxStore from './vuex/HoverVocabularyBox.js';
import VocabularyBoxStore from './vuex/VocabularyBox.js';

const store = createStore({
    modules: {
        shared: SharedStore,
        interactiveText: InteractiveTextStore,
        hoverVocabularyBox: HoverVocabularyBoxStore,
        vocabularyBox: VocabularyBoxStore,
    }
});

try {
    app.use(store);
    app.use(router);
    app.use(vuetify);
    app.config.globalProperties.$vuetify = app.config.globalProperties.$vuetify || vuetify;
    app.mount('#app');
    window.__LINGUACAFE_BOOTSTRAP_MOUNTED = true;
} catch (error) {
    window.__LINGUACAFE_BOOTSTRAP_ERROR = error && (error.stack || error.message || String(error));
    throw error;
}


