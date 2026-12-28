<template>
    <div id="text-user-settings">
        <!-- Reset text styling dialog -->
        <reset-text-styling-dialog v-model="resetTextStylingDialog" @reset="resetDefaultTextStyling"/>

        <!-- Text header -->
        <div class="subheader mt-4 d-flex">
            Text
        </div>

        <!-- Text content -->
        <v-card variant="outlined" class="rounded-lg mt-2" :loading="loading">
            <!-- Phones get 16px side padding, so the colour table keeps whole Hex values and room around Reset. -->
            <v-container class="px-4 px-sm-8 py-8" v-if="textStyling">
                <!-- Switch buttons (small screen) -->
                <div id="option-select-inputs" class="w-100 d-flex justify-space-between flex-wrap mb-4">
                    <div class="text-option-input">
                        <label class="mb-0">
                            Word level
                        </label>
                        <v-select
                            v-model="selectedLevelModel"
                            label="Level"
                            rounded
                            density="compact"
                            variant="filled"
                            single-line
                            hide-details
                            :items="levels"
                        ></v-select>
                    </div>

                    <div class="text-option-input">
                        <label class="mb-0 mt-4">
                            Theme
                        </label>
                        <v-select
                            label="Theme"
                            v-model="selectedThemeModel"
                            rounded
                            density="compact"
                            variant="filled"
                            single-line
                            hide-details
                            :items="themes"
                        ></v-select>
                    </div>
                </div>

                <!-- Horizontal padding -->
                <div class="w-100">
                    <label class="mb-0 mt-4">
                        Horizontal padding
                    </label>
                    <v-slider
                        v-model="textStyling[selectedTheme][selectedLevel].paddingHorizontal"
                        max="16"
                        min="0"
                        hide-details
                        thumb-label="always"
                        :thumb-size="24"
                        @update:model-value="updateSampleTextStyling"
                    ></v-slider>
                </div>

                <!-- Top padding -->
                <div class="w-100">
                    <label class="mb-0 mt-4">
                        Top padding
                    </label>
                    <v-slider
                        v-model="textStyling[selectedTheme][selectedLevel].paddingTop"
                        max="8"
                        min="0"
                        hide-details
                        thumb-label="always"
                        :thumb-size="24"
                        @update:model-value="updateSampleTextStyling"
                    ></v-slider>
                </div>

                <!-- Bottom padding -->
                <div class="w-100">
                    <label class="mb-0 mt-4">
                        Bottom padding
                    </label>
                    <v-slider
                        v-model="textStyling[selectedTheme][selectedLevel].paddingBottom"
                        max="8"
                        min="0"
                        hide-details
                        thumb-label="always"
                        :thumb-size="24"
                        @update:model-value="updateSampleTextStyling"
                    ></v-slider>
                </div>

                <!-- Padding settings -->
                <div class="w-100 mb-0">
                    <label class="w-100 mb-0">
                        Horizontal padding
                        <v-menu location="bottom" :offset="[0, -12]">
                            <template v-slot:activator="{ props }">
                                <v-icon class="ml-1" v-bind="props">mdi-help-circle</v-icon>
                            </template>
                            <v-card variant="outlined" class="rounded-lg pa-4" width="320px">
                                Some languages like Chinese, Japanese and Thai do not have spaces between words. This option is for users who prefer having padding 
                                only for these languages to improve readability, while disabling padding for languages that do have spaces between words to avoid words
                                slightly moving on the screen when a word's level was changed.
                            </v-card>
                        </v-menu>
                    </label>
                    <v-checkbox
                        v-model="textStyling[selectedTheme][selectedLevel].horizontalPaddingSpacelessLanguagesOnly"
                        hide-details
                        density="compact"
                        class="d-inline-block mt-0"
                        label="For spaceless languages only"
                        @update:model-value="updateSampleTextStyling"
                    >
                    </v-checkbox>
                </div>
                
                <!-- Border width -->
                <div class="w-100">
                    <label class="mb-0 mt-4">
                        Border and wave width
                    </label>
                    <v-slider
                        v-model="textStyling[selectedTheme][selectedLevel].borderWidth"
                        max="8"
                        min="0"
                        hide-details
                        thumb-label="always"
                        :thumb-size="24"
                        @update:model-value="updateSampleTextStyling"
                    ></v-slider>
                </div>

                <!-- Border radius -->
                <div class="w-100">
                    <label class="mb-0 mt-4">
                        Border radius
                    </label>
                    <v-slider
                        v-model="textStyling[selectedTheme][selectedLevel].borderRadius"
                        max="32"
                        min="0"
                        hide-details
                        thumb-label="always"
                        :thumb-size="24"
                        @update:model-value="updateSampleTextStyling"
                    ></v-slider>
                </div>

                <!-- Border type -->
                <div class="w-100">
                    <label class="mb-0 mt-4">
                        Border type
                    </label>
                    <v-select
                        v-model="textStyling[selectedTheme][selectedLevel].borderStyle"
                        label="Border type"
                        rounded
                        density="compact"
                        variant="filled"
                        single-line
                        hide-details
                        :items="[
                            'solid',
                            'double',
                            'dotted',
                            'dashed',
                        ]"
                        @update:model-value="updateSampleTextStyling"
                    ></v-select>
                </div>

                <!-- Border positions -->
                <div class="w-100 mb-0">
                    <label class="w-100 mb-0 mt-4">
                        Border positions
                    </label>
                    <div id="border-positions" class="d-flex">
                        <v-checkbox
                            v-model="textStyling[selectedTheme][selectedLevel].borderTop"
                            hide-details
                            density="compact"
                            class="d-inline-block mt-0"
                            label="Top"
                            @update:model-value="updateSampleTextStyling"
                        >
                        </v-checkbox>
                        <v-checkbox
                            v-model="textStyling[selectedTheme][selectedLevel].borderBottom"
                            hide-details
                            density="compact"
                            class="d-inline-block mt-0 ml-2"
                            label="Bottom"
                            @update:model-value="updateSampleTextStyling"
                        >
                        </v-checkbox>
                        <v-checkbox
                            v-model="textStyling[selectedTheme][selectedLevel].borderSides"
                            hide-details
                            density="compact"
                            class="d-inline-block mt-0 ml-2"
                            label="Sides"
                            @update:model-value="updateSampleTextStyling"
                        >
                        </v-checkbox>
                    </div>
                </div>

                <!-- Font -->
                <div class="w-100 mb-0">
                    <label class="w-100 mb-0 mt-4">
                        Font
                    </label>
                    <div id="font-options" class="d-flex">
                        <v-checkbox
                            v-model="textStyling[selectedTheme][selectedLevel].bold"
                            hide-details
                            density="compact"
                            class="d-inline-block mt-0"
                            label="Bold"
                            @update:model-value="updateSampleTextStyling"
                        >
                        </v-checkbox>
                        <v-checkbox
                            v-model="textStyling[selectedTheme][selectedLevel].italic"
                            hide-details
                            density="compact"
                            class="d-inline-block mt-0 ml-2"
                            label="Italic"
                            @update:model-value="updateSampleTextStyling"
                        >
                        </v-checkbox>
                        <v-checkbox
                            v-model="textStyling[selectedTheme][selectedLevel].wavyUnderline"
                            hide-details
                            density="compact"
                            class="d-inline-block mt-0 ml-2"
                            label="Wavy underline (removes borders)"
                            @update:model-value="updateSampleTextStyling"
                        >
                        </v-checkbox>
                    </div>
                </div>

                <!-- Colors table -->
                <v-table class="rounded-lg no-hover border mt-4 theme-color-table" v-if="!loading">
                    <thead>
                        <tr>
                            <th>Name</th>
                            <th>Color</th>
                            <th>Hex</th>
                            <th>Reset</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr>
                            <td>Border color</td>
                            <td>
                                <v-menu location="bottom" :offset="8" :close-on-content-click="false">
                                    <template v-slot:activator="{ props }">
                                        <v-card
                                            class="border mx-auto"
                                            variant="outlined"
                                            width="48px"
                                            height="26px"
                                            :style="{ backgroundColor: textStyling[selectedTheme][selectedLevel].borderColor }"
                                            v-bind="props"
                                        >
                                        
                                        </v-card>
                                    </template>
                                    <v-color-picker
                                        :model-value="textStyling[selectedTheme][selectedLevel].borderColor"
                                        @update:model-value="colorChanged($event, 'borderColor')"
                                    />
                                </v-menu>
                            </td>
                            <td>
                                <v-text-field
                                    class="my-2"
                                    v-model="textStyling[selectedTheme][selectedLevel].borderColor"
                                    ref="colorHex"
                                    variant="filled"
                                    rounded
                                    density="compact"
                                    hide-details
                                    maxlength="7"
                                    @update:model-value="updateSampleTextStyling"
                                ></v-text-field>
                            </td>
                            <td>
                                <v-btn
                                    icon
                                    title="Restore default"
                                    @click="resetColor('borderColor')"
                                >
                                    <v-icon>mdi-restore</v-icon>
                                </v-btn>
                            </td>
                        </tr>
                        <tr>
                            <td>Text color</td>
                            <td>
                                <v-menu location="bottom" :offset="8" :close-on-content-click="false">
                                    <template v-slot:activator="{ props }">
                                        <v-card
                                            class="border mx-auto"
                                            variant="outlined"
                                            width="48px"
                                            height="26px"
                                            :style="{ backgroundColor: textStyling[selectedTheme][selectedLevel].textColor }"
                                            v-bind="props"
                                        >
                                        
                                        </v-card>
                                    </template>
                                    <v-color-picker
                                        :model-value="textStyling[selectedTheme][selectedLevel].textColor"
                                        @update:model-value="colorChanged($event, 'textColor')"
                                    />
                                </v-menu>
                            </td>
                            <td>
                                <v-text-field
                                    class="my-2"
                                    v-model="textStyling[selectedTheme][selectedLevel].textColor"
                                    ref="colorHex"
                                    variant="filled"
                                    rounded
                                    density="compact"
                                    hide-details
                                    maxlength="7"
                                    @update:model-value="updateSampleTextStyling"
                                ></v-text-field>
                            </td>
                            <td>
                                <v-btn
                                    icon
                                    title="Restore default"
                                    @click="resetColor('textColor')"
                                >
                                    <v-icon>mdi-restore</v-icon>
                                </v-btn>
                            </td>
                        </tr>
                        <tr>
                            <td>Background color</td>
                            <td>
                                <v-menu location="bottom" :offset="8" :close-on-content-click="false">
                                    <template v-slot:activator="{ props }">
                                        <v-card
                                            class="border mx-auto"
                                            variant="outlined"
                                            width="48px"
                                            height="26px"
                                            :style="{ backgroundColor: textStyling[selectedTheme][selectedLevel].backgroundColor }"
                                            v-bind="props"
                                        >
                                        
                                        </v-card>
                                    </template>
                                    <v-color-picker
                                        :model-value="textStyling[selectedTheme][selectedLevel].backgroundColor"
                                        @update:model-value="colorChanged($event, 'backgroundColor')"
                                    />
                                </v-menu>
                            </td>
                            <td>
                                <v-text-field
                                    class="my-2"
                                    v-model="textStyling[selectedTheme][selectedLevel].backgroundColor"
                                    ref="colorHex"
                                    variant="filled"
                                    rounded
                                    density="compact"
                                    hide-details
                                    maxlength="7"
                                    @update:model-value="updateSampleTextStyling"
                                ></v-text-field>
                            </td>
                            <td>
                                <v-btn
                                    icon
                                    title="Restore default"
                                    @click="resetColor('backgroundColor')"
                                >
                                    <v-icon>mdi-restore</v-icon>
                                </v-btn>
                            </td>
                        </tr>
                        <tr>
                            <td>Background transparency</td>
                            <td colspan="3">
                                <!-- Room above the slider for its always-on thumb label, so it stays inside this row and off the Reset above. -->
                                <div class="px-2 pt-9">
                                    <v-slider
                                        v-model="textStyling[selectedTheme][selectedLevel].backgroundTransparency"
                                        max="100"
                                        min="0"
                                        step="1"
                                        hide-details
                                        thumb-label="always"
                                        :thumb-size="24"
                                        @update:model-value="updateSampleTextStyling"
                                    ></v-slider>
                                </div>
                            </td>
                        </tr>
                    </tbody>
                </v-table>
            
                <!-- Sample text -->
                 <div :style="highlightedStyling">
                    <user-settings-text-styling-sample />
                </div>

                <div class="d-flex justify-end mt-2">
                    <v-btn rounded variant="flat" color="primary" @click="showResetTextStylingDialog">Reset</v-btn>
                    <!-- <v-btn rounded variant="flat" color="primary" @click="logTextStylingSettingsObject">Console log settings</v-btn> -->
                </div>
            </v-container>
        </v-card>
    </div>
</template>

<style scoped lang="scss">
#text-user-settings {
    .v-container > .w-100 {
        display: grid;
        grid-template-columns: minmax(190px, 240px) minmax(0, 1fr);
        column-gap: 24px;
        align-items: center;
        margin-top: 14px;
        margin-bottom: 18px;
    }

    .v-container > .w-100 > label {
        margin-top: 0px !important;
        min-height: 32px;
        display: flex;
        align-items: center;
        gap: 4px;
        line-height: 1.3;
    }

    .v-container > .w-100 > .v-slider {
        min-width: 0;
        padding-top: 22px;
    }

    .v-container > .w-100.mb-0 {
        align-items: flex-start;
    }

    .v-container > .w-100.mb-0 .v-checkbox {
        margin-top: 0px !important;
    }

    #border-positions,
    #font-options {
        flex-wrap: wrap;
        gap: 0px 12px;
    }

    #option-select-inputs {
        gap: 16px;
    }

    .text-option-input {
        flex: 1 1 220px;
        min-width: 220px;
    }
}

@media (max-width: 700px) {
    #text-user-settings .v-container > .w-100 {
        display: block;
        margin-bottom: 24px;
    }

    #text-user-settings .v-container > .w-100 > .v-slider {
        padding-top: 24px;
    }

    #text-user-settings #border-positions,
    #text-user-settings #font-options {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: 4px;
    }

    #text-user-settings .v-table {
        display: block;
        overflow-x: auto;
        max-width: 100%;
    }
}
</style>


<!-- 
    This is a separate setting from the theme colors, because I can only store colors in vuetify, 
    however there are other settings here like borders and paddings.
-->
<script>
import UserSettingsTextStylingSample from './UserSettingsTextStylingSample.vue';
import ResetTextStylingDialog from './ResetTextStylingDialog.vue';
    import defaultTextThemes from '../../../textThemes';
    import TextStylingService from '../../../services/TextStylingService';
    export default {
    components: { UserSettingsTextStylingSample, ResetTextStylingDialog },
        data: function() {
            return {
                loading: false,
                stylingLoaded: false,
                resetTextStylingDialog: false,
                selectedLevelIndex: 0,
                selectedThemeIndex: 0,
                textStyling: null,
                themes: ['light', 'dark', 'eink'],
                levels: [
                    'Ignored word',
                    'New word',
                    'Known word',
                    'Level 1 word',
                    'Level 2 word',
                    'Level 3 word',
                    'Level 4 word',
                    'Level 5 word',
                    'Level 6 word',
                    'Level 7 word',
                    'Known phrase',
                    'Level 1 phrase',
                    'Level 2 phrase',
                    'Level 3 phrase',
                    'Level 4 phrase',
                    'Level 5 phrase',
                    'Level 6 phrase',
                    'Level 7 phrase',
                ],
                /*
                    On this page I used displayed level names. This object maps displayed level names to names that are used in css.
                */
                levelMapping: {
                    'Level 1 word': 'wordLevel-1',
                    'Level 2 word': 'wordLevel-2',
                    'Level 3 word': 'wordLevel-3',
                    'Level 4 word': 'wordLevel-4',
                    'Level 5 word': 'wordLevel-5',
                    'Level 6 word': 'wordLevel-6',
                    'Level 7 word': 'wordLevel-7',
                    'Known word': 'wordLevel0',
                    'Ignored word': 'wordLevel1',
                    'New word': 'wordLevel2',
                    'Selected word': 'wordLevelSelected',
                    'Known phrase': 'phraseLevel0',
                    'Level 1 phrase': 'phraseLevel-1',
                    'Level 2 phrase': 'phraseLevel-2',
                    'Level 3 phrase': 'phraseLevel-3',
                    'Level 4 phrase': 'phraseLevel-4',
                    'Level 5 phrase': 'phraseLevel-5',
                    'Level 6 phrase': 'phraseLevel-6',
                    'Level 7 phrase': 'phraseLevel-7',
                    'Selected pharse': 'phraseLevelSelected',
                },
                highlightedStyling: {},
            }
        },
        computed: {
            selectedTheme: function(){
                return this.themes[this.selectedThemeIndex]
            },
            selectedThemeModel: {
                get: function() {
                    return this.selectedTheme;
                },
                set: function(value) {
                    this.selectedThemeInputChanged(value);
                }
            },
            selectedLevel: function(){
                return this.levels[this.selectedLevelIndex]
            },
            selectedLevelModel: {
                get: function() {
                    return this.selectedLevel;
                },
                set: function(value) {
                    this.selectedLevelInputChanged(value);
                }
            }
        },
        watch: {
            selectedThemeIndex: {
                handler: function() {
                    this.updateSampleTextStyling()
                },
            },
            selectedLevelIndex: {
                handler: function() {
                    this.updateSampleTextStyling()
                },
            },
        },
        mounted() {
            this.loadInitialtextStylingSettingsData()
            this.updateSampleTextStyling()
        },
        methods: {
            showResetTextStylingDialog() {
                this.resetTextStylingDialog = true;
            },
            resetDefaultTextStyling(resetType) {
                // reset only selected word/phrase level
                if (resetType === 'level') {
                    this.textStyling[this.selectedTheme][this.selectedLevel] = JSON.parse(JSON.stringify(defaultTextThemes[this.selectedTheme][this.selectedLevel]))
                    this.updateSampleTextStyling()
                    return
                }

                // reset whole theme
                this.levels.forEach((level) => {
                    this.textStyling[this.selectedTheme][level] = JSON.parse(JSON.stringify(defaultTextThemes[this.selectedTheme][level]))
                })

                this.updateSampleTextStyling()
            },
            selectedLevelInputChanged(value) {
                this.selectedLevelIndex = this.levels.indexOf(value);
            },
            selectedThemeInputChanged(value) {
                this.selectedThemeIndex = this.themes.indexOf(value);
            },
            resetColor(colorName) {
                this.textStyling[this.selectedTheme][this.selectedLevel][colorName] = JSON.parse(JSON.stringify(defaultTextThemes[this.selectedTheme][this.selectedLevel][colorName]));
                this.updateSampleTextColors()
            },
            colorChanged(color, colorName) {
                this.textStyling[this.selectedTheme][this.selectedLevel][colorName] = color
                this.updateSampleTextColors()
            },
            // updates the currently selected theme/word level settings
            updateSampleTextStyling() {
                this.highlightedStyling = {}
                
                this.levels.forEach((level) => {
                    Object.assign(this.highlightedStyling, TextStylingService.getCssSettingObject(this.textStyling, this.selectedTheme, level))
                })
            

                
                this.textStyling = JSON.parse(JSON.stringify(this.textStyling))

                // Nothing is reported to the parent until the stored styling was read,
                // so default values can never replace the user's own.
                if (this.stylingLoaded) {
                    this.$emit('update', this.textStyling)
                }
            },
            logTextStylingSettingsObject() {
            },
            updateSampleTextColors() {
                this.highlightedStyling[`--interactive-text-${this.levelMapping[this.selectedLevel]}-border-color`] = this.textStyling[this.selectedTheme][this.selectedLevel].borderColor;
                this.highlightedStyling[`--interactive-text-${this.levelMapping[this.selectedLevel]}-background-color`] = this.textStyling[this.selectedTheme][this.selectedLevel].backgroundColor;
                this.highlightedStyling[`--interactive-text-${this.levelMapping[this.selectedLevel]}-color`] = this.textStyling[this.selectedTheme][this.selectedLevel].textColor;
            },
            loadInitialtextStylingSettingsData() {
                this.textStyling = JSON.parse(JSON.stringify(defaultTextThemes))
                this.loading = true

                axios.post('/settings/user/get', {settingNames: ['textStyling']}).then((response) => {
                    if (response.data.textStyling) {
                        this.textStyling = TextStylingService.normalizeSavedTextStyling(response.data.textStyling)
                    }
                    
                    this.stylingLoaded = true
                    this.updateSampleTextStyling()
                    this.loading = false
                }).catch(() => {
                    // The parent keeps no text styling, so Save leaves the stored one alone.
                })
            }
        }
    }
</script>
