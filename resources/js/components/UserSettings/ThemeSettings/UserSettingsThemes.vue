<template>
    <div id="user-settings-themes">
        <user-settings-text-styling @update="updateTextStyling" />

        <!-- Color header -->
        <div class="subheader mt-4 d-flex">
            Colors
            <v-spacer />
            <div id="theme-selection">
                <v-select
                    v-model="selectedTheme"
                    rounded
                    density="compact"
                    variant="filled"
                    hide-details
                    width="140"
                    :items="themes"
                    item-title="name"
                    item-value="value"
                ></v-select>
            </div>
        </div>

        <!-- Color table -->
        <v-form v-model="isFormValid">
            <v-table class="rounded-lg no-hover border mt-2 theme-color-table" v-if="!loading">
                <thead>
                    <tr>
                        <th>Name</th>
                        <th>Color</th>
                        <th>Hex</th>
                        <th>Reset</th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-for="(color, index) in (selectedTheme == 'light' ? lightTheme : selectedTheme == 'eink' ? einkTheme : darkTheme)" :key="selectedTheme + color.name">
                        <td>
                            <!-- On phones a long key wraps between its camelCase parts, never inside one. -->
                            <template v-for="(part, partIndex) in nameParts(color.name)" :key="partIndex"><wbr v-if="partIndex > 0">{{ part }}</template>

                            <v-menu location="bottom" :offset="[0, -12]" v-if="colorInformations[color.name] !== undefined">
                                <template v-slot:activator="{ props }">
                                    <v-icon class="ml-1" v-bind="props">mdi-help-circle</v-icon>
                                </template>
                                <v-card variant="outlined" class="rounded-lg pa-4" width="320px">
                                    {{ colorInformations[color.name] }}
                                </v-card>
                            </v-menu>
                        </td>
                        <td>
                            <v-menu
                                v-model="color.opened"
                                width="290px"
                                location="bottom end"
                                :offset="[0, -10]"
                                :close-on-content-click="false"
                            >
                                <template v-slot:activator="{ props }">
                                    <v-card
                                        class="border mx-auto"
                                        variant="outlined"
                                        :style="{ backgroundColor: color.value }"
                                        width="48px"
                                        height="26px"
                                        v-bind="props"
                                        @click="color.opened = true;"
                                    ></v-card>
                                </template>

                                <v-color-picker
                                    mode="hex"
                                    hide-inputs
                                    :model-value="color.value"
                                    @update:model-value="pickerChanged(color, $event)"
                                />
                            </v-menu>
                        </td>
                        <td>
                            <v-text-field
                                class="my-2"
                                v-model="color.hex"
                                variant="filled"
                                rounded
                                density="compact"
                                hide-details="auto"
                                maxlength="7"
                                :rules="[rules.hex]"
                                @update:model-value="hexChanged(color)"
                            ></v-text-field>
                        </td>
                        <td>
                            <v-btn
                                icon
                                title="Restore default"
                                @click="resetColor(index)"
                            >
                                <v-icon>mdi-restore</v-icon>
                            </v-btn>
                        </td>
                    </tr>
                </tbody>
            </v-table>
        </v-form>

        <!-- Save result alerts -->
        <v-alert
            v-if="!saving && saveResult === 'error'"
            class="rounded-lg my-3"
            color="error"
            type="error"
            border="start"
        >
            An error has occurred while saving color theme settings.
        </v-alert>

        <!-- Save button -->
        <div class="d-flex w-full mt-4 mb-16">
            <v-spacer />
            <v-btn
                variant="flat"
                rounded
                color="primary"
                :loading="saving"
                :disabled="saving || !isFormValid"
                @click="save"
            >
                Save
            </v-btn>
        </div>
    </div>
</template>

<script>
import UserSettingsTextStyling from './UserSettingsTextStyling.vue';
    import defaultThemes from '../../../themes';
    import ThemeService from '../../../services/ThemeService';
    export default {
    components: { UserSettingsTextStyling },
        data: function() {
            return {
                isFormValid: false,
                loading: true,
                saving: false,
                saveResult: '',
                textStyling: null,
                savedColors: null,
                selectedTheme: ThemeService.getCurrentTheme() === 'auto' ? ThemeService.getAutoTheme() : ThemeService.getCurrentTheme() === 'dark' ? 'dark' : ThemeService.getCurrentTheme() === 'eink' ? 'eink' : 'light',
                themes: [
                    {
                        name: 'Light theme',
                        value: 'light'
                    },
                    {
                        name: 'Dark theme',
                        value: 'dark'
                    },
                    {
                        name: 'Eink theme',
                        value: 'eink'
                    }
                ],
                lightTheme: [],
                darkTheme: [],
                einkTheme: [],
                colorInformations: {
                    newWordBackground: 'Used as background for indicating or displaying a new word outside of the interactive text areas.',
                    highlightedWordBackground: 'Used as background for indicating or displaying a highlighted word outside of the interactive text areas.',
                    highlightedWordText: 'Used as text color for indicating or displaying a highlighted word outside of the interactive text areas.',
                },

                wordStyling: {
                    level1: {
                        borderWidth: 0,
                        borderRadius: 0,
                        borderType: 'solid',
                        borderTop: false,
                        borderBottom: false,
                        borderSides: false,
                    },
                    level2: {
                        borderWidth: 0,
                        borderRadius: 0,
                        borderType: 'solid',
                        borderTop: false,
                        borderBottom: false,
                        borderSides: false,
                    },
                    level3: {
                        borderWidth: 0,
                        borderRadius: 0,
                        borderType: 'solid',
                        borderTop: false,
                        borderBottom: false,
                        borderSides: false,
                    },
                    level4: {
                        borderWidth: 0,
                        borderRadius: 0,
                        borderType: 'solid',
                        borderTop: false,
                        borderBottom: false,
                        borderSides: false,
                    },
                    new: {
                        borderWidth: 0,
                        borderRadius: 0,
                        borderType: 'solid',
                        borderTop: false,
                        borderBottom: false,
                        borderSides: false,
                    }
                },

                rules: {
                    hex: value => {
                        if (value.length !== 7) {
                            return 'Invalid hex value.';
                        }

                        if(!value.match(/^#(?:[0-9a-fA-F]{3}){1,2}$/)) {
                            return 'Invalid value.';
                        }

                        return true;
                    }
                }
            }
        },
        props: {
            language: String
        },
        mounted() {
            axios.post('/settings/user/get', {settingNames: ['vuetifyThemes']}).then((response) => {
                let savedColors = response.data.vuetifyThemes
                let themeSettingNames = Object.keys(defaultThemes.light)

                this.savedColors = savedColors && typeof savedColors === 'object' ? JSON.parse(JSON.stringify(savedColors)) : null;
                this.loading = false;
                themeSettingNames.forEach((themeSettingName) => {
                    var colorName = themeSettingName;
                    
                    var lightColorValue, darkColorValue
                    if (!savedColors || !savedColors['light'] || savedColors['light'][themeSettingName] === undefined) {
                        lightColorValue = defaultThemes['light'][themeSettingName];
                    } else {
                        lightColorValue = savedColors['light'][themeSettingName];
                    }

                    if (!savedColors || !savedColors['dark'] || savedColors['dark'][themeSettingName] === undefined) {
                        darkColorValue = defaultThemes['dark'][themeSettingName];
                    } else {
                        darkColorValue = savedColors['dark'][themeSettingName];
                    }
                    

                    this.lightTheme.push({
                        'name': colorName,
                        'value': lightColorValue,
                        'opened': false,
                        'hex': lightColorValue,
                        'initial': lightColorValue,
                    });

                    this.darkTheme.push({
                        'name': colorName,
                        'value': darkColorValue,
                        'opened': false,
                        'hex': darkColorValue,
                        'initial': darkColorValue,
                    });

                    var einkColorValue = !savedColors || !savedColors['eink'] || savedColors['eink'][themeSettingName] === undefined ? defaultThemes['eink'][themeSettingName] : savedColors['eink'][themeSettingName];
                    this.einkTheme.push({
                        'name': colorName,
                        'value': einkColorValue,
                        'opened': false,
                        'hex': einkColorValue,
                        'initial': einkColorValue,
                    });
                });
            });
        },
        methods: {
            nameParts(name) {
                return name.split(/(?=[A-Z])/);
            },
            updateTextStyling(newTextStyling) {
                this.textStyling = newTextStyling
            },
            pickerChanged(color, hex) {
                color.value = hex;
                color.hex = hex;
            },
            hexChanged(color) {
                // Vuetify 3 validators are asynchronous, so the same rule that the
                // field uses is applied synchronously before the value is accepted.
                if (this.rules.hex(color.hex) !== true) {
                    return;
                }

                color.value = color.hex;
            },
            resetColor(index) {
                var name = this.selectedTheme === 'light' ? this.lightTheme[index].name : this.selectedTheme === 'eink' ? this.einkTheme[index].name : this.darkTheme[index].name;
                var defaultValue = defaultThemes[this.selectedTheme][name];

                if (this.selectedTheme == 'light') {
                    this.lightTheme[index].value = defaultValue;
                    this.lightTheme[index].hex = defaultValue;
                } else if (this.selectedTheme == 'eink') {
                    this.einkTheme[index].value = defaultValue;
                    this.einkTheme[index].hex = defaultValue;
                } else {
                    this.darkTheme[index].value = defaultValue;
                    this.darkTheme[index].hex = defaultValue;
                }
            },
            buildVuetifyThemes() {
                var rowsByTheme = { light: this.lightTheme, dark: this.darkTheme, eink: this.einkTheme };

                // Nothing stored yet: there are no user bytes to keep, so the full palette is written.
                if (this.savedColors === null) {
                    var full = { light: {}, dark: {}, eink: {} };
                    Object.keys(rowsByTheme).forEach((theme) => {
                        rowsByTheme[theme].forEach((row) => { full[theme][row.name] = row.value; });
                    });
                    return full;
                }

                // Start from the stored object (key order and unknown keys kept)
                // and write only the keys that were changed in this editor.
                var themes = JSON.parse(JSON.stringify(this.savedColors));
                Object.keys(rowsByTheme).forEach((theme) => {
                    rowsByTheme[theme].forEach((row) => {
                        if (row.value === row.initial) {
                            return;
                        }
                        if (!themes[theme] || typeof themes[theme] !== 'object') {
                            themes[theme] = {};
                        }
                        themes[theme][row.name] = row.value;
                    });
                });

                return themes;
            },
            save() {
                // The keyboard path refuses what the disabled Save button refuses.
                if (this.saving || !this.isFormValid) {
                    return;
                }

                this.saving = true;
                var colorSettings = {
                    vuetifyThemes: this.buildVuetifyThemes(),
                };

                // The text styling is only sent once it was read successfully,
                // so a failed or pending read can never overwrite the stored one.
                if (this.textStyling !== null) {
                    colorSettings.textStyling = this.textStyling;
                }

                axios.post('/settings/user/update', {settings: colorSettings}).then((response) => {
                    this.saveResult = '';
                    this.saving = false;

                    this.savedColors = JSON.parse(JSON.stringify(colorSettings.vuetifyThemes));
                    [this.lightTheme, this.darkTheme, this.einkTheme].forEach((rows) => {
                        rows.forEach((row) => { row.initial = row.value; });
                    });

                    this.$store.commit('shared/setVuetifyThemeSettings', colorSettings.vuetifyThemes)
                    if (colorSettings.textStyling !== undefined) {
                        this.$store.commit('shared/setTextStylingSettings', colorSettings.textStyling)
                    }
                    ThemeService.setVuetifyTheme(this.$vuetify, this.$store);
                }).catch((error) => {
                    this.saveResult = 'error';
                    this.saving = false;
                });

            }
        }
    }
</script>
