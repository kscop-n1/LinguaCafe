<template>
    <v-dialog content-class="language-selection-dialog" :model-value="dialogValue" @update:model-value="updateValue" scrollable persistent>
        <v-card class="rounded-lg" :loading="loading">
            <v-card-title>
                <span class="text-h5">Language</span>
                <v-spacer></v-spacer>
                <v-btn icon class="compact-action-button" @click="close">
                    <v-icon>mdi-close</v-icon>
                </v-btn>
            </v-card-title>
            <v-card-text>

                <v-alert
                    v-if="notInstalledLanguages"
                    density="compact"
                    class="rounded-lg mt-2"
                    color="primary"
                    border="start"
                >
                    <v-row align="center">
                        <v-col class="grow">
                            <template v-if="notInstalledLanguages === 1">
                                There is 1 additional language that can be installed.
                            </template>

                            <template v-else>
                                There are {{ notInstalledLanguages }} additional languages that can be installed.
                            </template>

                            <template v-if="!$store.getters['shared/userAdmin']">
                                Languages can only installed by admin users.
                            </template>
                        </v-col>
                        <v-col class="shrink" v-if="$store.getters['shared/userAdmin']">
                            <v-btn variant="flat" rounded color="foreground" @click="manageLanguages">
                                <v-icon class="mr-1">mdi-cog</v-icon>
                                Manage languages
                            </v-btn>
                        </v-col>
                    </v-row>
                </v-alert>

                <!-- List of supported and installed languages -->
                <div id="language-buttons" class="language-button-grid mt-3" v-if="!loading">
                    <v-btn
                        v-for="(language, index) in supportedLanguages"
                        rounded
                        variant="flat"
                        :key="index"
                        class="language-button"
                        @click="selectLanguage(language)"
                    >
                        <v-img
                            eager
                            class="border"
                            :src="'/images/flags/' + language.toLowerCase() + '.png'"
                            width="43"
                            max-width="43"
                            height="28"
                        ></v-img>
                        <span class="language-button-label">{{ language }}</span>
                    </v-btn>
                </div>
            </v-card-text>
            <v-card-actions>
                <v-spacer></v-spacer>
                <v-btn rounded @click="close" variant="text">Cancel</v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>
</template>

<script>
    export default {
        props: {
            modelValue: Boolean,
        },
        emits: ['update:modelValue'],
        data: function() {
            return {
                loading: false,
                supportedLanguages: [],
                notInstalledLanguages: 0,
            };
        },
        watch: {
            modelValue: function(newVal) {
                if (newVal) {
                    this.loadLanguages();
                }
            }
        },
        mounted: function() {
        },
        methods: {
            manageLanguages() {
                if (this.$route.path !== '/admin/languages') {
                    this.$router.push('/admin/languages');
                }

                this.close();
            },
            loadLanguages() {
                this.loading = true;
                this.notInstalledLanguages = 0;

                // get selected and supported languages
                axios.get('/languages/get-language-selection-dialog-data').then((response) => {
                    this.supportedLanguages = response.data.languages;
                    this.notInstalledLanguages = response.data.notInstalledLanguages;
                    this.loading = false;
                });
            },
            selectLanguage(newLanguage) {
                var language = newLanguage.toLowerCase();
                axios.get('/languages/select/' + language).then(function (response) {
                    document.location.href = '/';
                }.bind(this)).catch(function (error) {}).then(() => {
                });
            },
            close() {
                this.updateValue(false);
            }
        }
    }
</script>
