<template>
    <v-container v-if="$store.getters['shared/userAdmin']">
        <v-tabs v-model="tab" bg-color="foreground" class="admin-settings-tabs rounded-lg border overflow-hidden" @update:model-value="tabChanged">
            <v-tab :value="0">Dashboard</v-tab>
            <v-tab :value="1">Users</v-tab>
            <v-tab :value="2">Languages</v-tab>
            <v-tab :value="3">Dictionaries</v-tab>
            <v-tab :value="4">Fonts</v-tab>
            <v-tab :value="5">API</v-tab>
            <v-tab :value="6">Reviews</v-tab>
        </v-tabs>
        <v-window v-model="tab" id="admin-tab-items" elevation="0" class="no-background rounded-lg mt-4 pa-6">
            <v-window-item :value="0">
                <admin-dashboard></admin-dashboard>
            </v-window-item>
            <v-window-item :value="1">
                <admin-user-settings></admin-user-settings>
            </v-window-item>
            <v-window-item :value="2">
                <admin-language-settings></admin-language-settings>
            </v-window-item>
            <v-window-item :value="3">
                <admin-dictionary-settings :language="$props.language"></admin-dictionary-settings>
            </v-window-item>
            <v-window-item :value="4">
                <admin-font-type-settings></admin-font-type-settings>
            </v-window-item>
            <v-window-item :value="5">
                <admin-api-settings></admin-api-settings>
            </v-window-item>
            <v-window-item :value="6">
                <admin-review-settings></admin-review-settings>
            </v-window-item>
        </v-window>
    </v-container>
    <v-container v-else>
        You do not have permission to access this page.
    </v-container>
</template>

<script>
import AdminDashboard from './AdminDashboard.vue';
import AdminUserSettings from './AdminUserSettings.vue';
import AdminLanguageSettings from './AdminLanguageSettings.vue';
import AdminFontTypeSettings from './AdminFontTypeSettings.vue';
import AdminDictionarySettings from './AdminDictionarySettings.vue';
import AdminApiSettings from './AdminApiSettings.vue';
import AdminReviewSettings from './AdminReviewSettings.vue';
    export default {
    components: { AdminDashboard, AdminUserSettings, AdminLanguageSettings, AdminFontTypeSettings, AdminDictionarySettings, AdminApiSettings, AdminReviewSettings },
        data: function() {
            return {
                tab: 0,
                loading: true,
                tabIndexes: {
                    'dashboard': 0,
                    'users': 1,
                    'languages': 2,
                    'dictionaries': 3,
                    'font-types': 4,
                    'api': 5,
                    'reviews': 6,
                },
                tabUrls: [
                    'dashboard',
                    'users',
                    'languages',
                    'dictionaries',
                    'font-types',
                    'api',
                    'reviews',
                ]
            }
        },
        props: {
            language: String,
        },
        beforeMount() {
        },
        mounted() {
            // vue-router 4 reports a missing optional param as '', so /admin and
            // unknown pages fall back to the Dashboard tab.
            const page = this.$route.params.page;
            this.tab = Object.hasOwn(this.tabIndexes, page) ? this.tabIndexes[page] : 0;
        },
        methods: {
            tabChanged(event) {
                var page = this.tabUrls[event];

                if (this.$route.path !== '/admin/' + page) {
                    this.$router.push('/admin/' + page);
                }
            }
        }
    }
</script>
