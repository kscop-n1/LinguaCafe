<template>
    <v-dialog :model-value="dialogValue" @update:model-value="updateValue" scrollable persistent width="1000px" @keydown.enter.prevent="enterPressed">
        <v-card id="import-dialog" class="rounded-lg" :loading="importLoading">
            <!-- Card title -->
            <v-card-title>
                <v-icon class="mr-2">mdi-file-import</v-icon>Import content

                <v-spacer />
                <v-btn icon class="compact-action-button" @click="close">
                    <v-icon>mdi-close</v-icon>
                </v-btn>
            </v-card-title>
            
            <!-- Import form -->
            <v-card-text>
                <v-stepper id="import-stepper" v-model="stepperPage" elevation="0" class="pb-0" min-height="70vh">
                    <v-stepper-header>
                        <v-stepper-item
                            :value="1"
                            :complete="stepperPage > 1"
                            :color="stepperPage > 1 ? 'success' : 'primary'"
                            title="Type"
                            subtitle="Import type"
                        ></v-stepper-item>
                        <v-divider/>

                        <v-stepper-item
                            :value="2"
                            :complete="stepperPage > 2"
                            :color="stepperPage > 2 ? 'success' : 'primary'"
                            title="Source"
                            subtitle="Import source"
                        ></v-stepper-item>
                        <v-divider/>

                        <v-stepper-item
                            :value="3"
                            :complete="stepperPage > 3"
                            :color="stepperPage > 3 ? 'success' : 'primary'"
                            title="Book"
                            subtitle="Library location"
                        ></v-stepper-item>
                        <v-divider/>

                        <v-stepper-item
                            :value="4"
                            :complete="stepperPage > 4"
                            :color="stepperPage > 4 ? 'success' : 'primary'"
                            title="Method"
                            subtitle="Text processing method"
                        ></v-stepper-item>
                        <v-divider/>

                        <v-stepper-item
                            :value="5"
                            :complete="stepperPage > 4 && importResult === 'success'"
                            :color="stepperPage > 4 && importResult !== '' ? importResult : 'primary'"
                            title="Finish"
                            subtitle="Complete import"
                        ></v-stepper-item>
                    </v-stepper-header>

                    <!-- Stepper items -->
                    <v-stepper-window class="no-background">
                        <!-- Import type selection -->
                        <v-stepper-window-item :value="1">
                            <import-type-selection 
                                :language="$props.language"
                                @import-type-selected="selectImportType"
                            ></import-type-selection>
                        </v-stepper-window-item>

                        <!-- Import source selection -->
                        <v-stepper-window-item :class="{
                            'plain-text-source': importType == 'plain-text',
                            'youtube-subtitle-source': importType == 'youtube',
                            'jellyfin-subtitle-source': importType == 'jellyfin-subtitle'
                        }" :value="2">
                            <!-- Plain text -->
                            <import-plain-text-source
                                v-if="stepperPage == 2 && importType == 'plain-text'"
                                @text-selected="selectImportText" 
                            ></import-plain-text-source>

                            <!-- Text file -->
                            <import-text-file-source
                                v-if="stepperPage == 2 && importType == 'text-file'"
                                @text-selected="selectImportText" 
                            ></import-text-file-source>

                            <!-- Subtitle file -->
                            <import-subtitle-file-source
                                v-if="stepperPage == 2 && importType == 'subtitle-file'"
                                @subtitle-selected="selectImportSubtitle"
                            ></import-subtitle-file-source>

                            <!-- E-book -->
                            <import-ebook-file-source
                                v-if="stepperPage == 2 && importType == 'e-book'"
                                @file-selected="selectImportFile" 
                            ></import-ebook-file-source>

                            <!-- Youtube -->
                            <import-youtube-subtitle-source
                                v-if="stepperPage == 2 && importType == 'youtube'"
                                :language="$props.language"
                                @text-selected="selectImportText" 
                            ></import-youtube-subtitle-source>

                            <!-- Jellyfin subtitle -->
                            <import-jellyfin-subtitle-source
                                v-if="stepperPage == 2 && importType == 'jellyfin-subtitle'"
                                :language="$props.language"
                                @subtitle-selected="selectImportSubtitle" 
                            ></import-jellyfin-subtitle-source>

                            <!-- Website -->
                            <import-website-source
                                v-if="stepperPage == 2 && importType == 'website'"
                                :language="$props.language"
                                @text-selected="selectImportText"
                            ></import-website-source>
                        </v-stepper-window-item>

                        <!-- Library import settings -->
                        <v-stepper-window-item :value="3">
                            <import-library-options
                                v-if="stepperPage > 2"
                                @input-changed="libraryInputChanged"
                            ></import-library-options>
                        </v-stepper-window-item>

                        <!-- Library import settings -->
                        <v-stepper-window-item :value="4">
                            <import-options
                                v-if="stepperPage > 3"
                                :language="$props.language"
                                :type="importType"
                                @import-options-changed="importOptionsChanged"
                            ></import-options>
                        </v-stepper-window-item>
                        <v-stepper-window-item :value="5">
                            <!-- Importing info -->
                            <v-alert border="start" type="info" color="primary" v-if="importResult === ''">
                                Importing your selected text. Please be patient, it can take several minutes based on:
                                <ul>
                                    <li>How long is the text you are importing.</li>
                                    <li>How many new words it contains.</li>
                                    <li>How many phrases you have saved that have to be indexed in the text.</li>
                                    <li>How fast is your computer.</li>
                                </ul>
                            </v-alert>

                            <!-- Error message -->
                            <v-alert border="start" type="error" color="error" v-if="importResult === 'error'">
                                An error has occurred while importing your text.
                            </v-alert>

                            <!-- Success message -->
                            <v-alert border="start" type="success" color="success" v-if="importResult === 'success'">
                                Your book and chapters have been created successfully. The chapters will be processed in the background and become available for reading as soon as it's finished.
                            </v-alert>
                        </v-stepper-window-item>

                        
                    </v-stepper-window>
                </v-stepper>

            </v-card-text>

            <!-- Action buttons -->
            <v-card-actions>
                <v-spacer></v-spacer>
                <v-btn v-if="importResult === 'success'" rounded @click="close" variant="text">Close</v-btn>

                <v-btn rounded @click="close" v-if="stepperPage == 1" variant="text">Cancel</v-btn>

                <v-btn 
                    v-if="stepperPage > 1 && importResult !== 'success'"
                    rounded 
                    variant="text" 
                    :disabled="stepperPage == 5 && importResult === ''"
                    @click="stepBack"
                >Back</v-btn>

                <v-btn 
                    v-if="stepperPage < 4"
                    ref="continueButton"
                    rounded 
                    variant="flat"
                    color="primary" 
                    :disabled="
                        (stepperPage == 1) ||
                        (stepperPage == 2 && importType === 'e-book' && (!isImportSourceValid || importFile === null)) ||
                        (stepperPage == 2 && importType === 'plain-text' && (!isImportSourceValid || importText === '')) ||
                        (stepperPage == 2 && importType === 'text-file' && (!isImportSourceValid || importText === '')) ||
                        (stepperPage == 2 && importType === 'subtitle-file' && !isImportSourceValid) ||
                        (stepperPage == 2 && importType === 'youtube' && (!isImportSourceValid || importText === '')) ||
                        (stepperPage == 2 && importType === 'jellyfin-subtitle' && !isImportSourceValid) ||
                        (stepperPage == 2 && importType === 'website' && (!isImportSourceValid || importText === '')) ||
                        (stepperPage == 3 && !isLibraryValid)
                    "
                    @click="stepForward"
                >
                    Continue
                </v-btn>
                <v-btn 
                    v-if="stepperPage > 3 && importResult !== 'success'"
                    ref="importButton"
                    rounded 
                    variant="flat"
                    color="primary"
                    :loading="importLoading"
                    :disabled="stepperPage == 5 && importResult === '' || !isImportOptionsValid"
                    @click="finishImport"
                >
                    Import
                </v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>
</template>

<script>
import ImportTypeSelection from './ImportTypeSelection.vue';
import ImportPlainTextSource from './ImportSource/ImportPlainTextSource.vue';
import ImportTextFileSource from './ImportSource/ImportTextFileSource.vue';
import ImportSubtitleFileSource from './ImportSource/ImportSubtitleFileSource.vue';
import ImportEbookFileSource from './ImportSource/ImportEbookFileSource.vue';
import ImportYoutubeSubtitleSource from './ImportSource/ImportYoutubeSubtitleSource.vue';
import ImportJellyfinSubtitleSource from './ImportSource/ImportJellyfinSubtitleSource.vue';
import ImportWebsiteSource from './ImportSource/ImportWebsiteSource.vue';
import ImportLibraryOptions from './ImportLibraryOptions.vue';
import ImportOptions from './ImportOptions.vue';
    export default {
    components: { ImportTypeSelection, ImportPlainTextSource, ImportTextFileSource, ImportSubtitleFileSource, ImportEbookFileSource, ImportYoutubeSubtitleSource, ImportJellyfinSubtitleSource, ImportWebsiteSource, ImportLibraryOptions, ImportOptions },
        data: function() {
            return {
                importLoading: false,
                importResult: '',
                stepperPage: 1  ,
                isImportSourceValid: false,
                isImportOptionsValid: false,
                isLibraryValid: false,
                textProcessingMethod: 'detailed',
                eBookChapterSortMethod: 'default',
                maximumCharactersPerChapter: 200,
                importType: '',

                // these come from the source step item
                importFile: null,
                importText: '',
                importSubtitles: [],
                
                newOrExistingBook: '',
                bookId: -1,
                bookName: '',
                chapterName: '',
            }
        },
        props: {
            modelValue: Boolean,
            language: String,
        },
        emits: ['update:modelValue'],
        mounted() {
        },
        methods: {
            enterPressed() {
                if (this.$refs.continueButton !== undefined && !this.$refs.continueButton.disabled) {
                    this.stepForward();
                }

                if (this.$refs.importButton !== undefined && !this.$refs.importButton.disabled) {
                    this.finishImport();
                }
            },
            selectImportType(type) {
                this.stepperPage = 2;
                this.importType = type;
            },
            selectImportFile(data) {
                this.importFile = data.importFile;
                this.isImportSourceValid = data.isImportSourceValid;
            },
            selectImportText(data) {
                this.importText = data.text;
                this.isImportSourceValid = data.isImportSourceValid;
            },
            selectImportSubtitle(data) {
                this.importSubtitles = data.subtitles;
                this.isImportSourceValid = data.isImportSourceValid;
            },
            libraryInputChanged(data) {
                this.isLibraryValid = data.isFormValid;
                this.newOrExistingBook = data.newOrExistingBook;
                this.chapterName = data.chapterName;

                if(data.newOrExistingBook == 'new') {
                    this.bookId = -1;
                    this.bookName = data.bookName;
                } else {
                    this.bookId = data.bookId;
                    this.bookName = '';
                }
                
            },
            importOptionsChanged(newOptions) {
                this.textProcessingMethod = newOptions.textProcessingMethod;
                this.isImportOptionsValid = newOptions.isValid;
                this.maximumCharactersPerChapter = newOptions.maximumCharactersPerChapter;
                this.eBookChapterSortMethod = newOptions.eBookChapterSortMethod;
            },
            stepForward() {
                this.stepperPage++;
            },
            stepBack() {
                this.stepperPage--;

                if(this.stepperPage < 2) {
                    this.importType = '';
                }

                if(this.stepperPage < 3) {
                    this.importFile = null;
                    this.importSubtitles = null;
                    this.importText = '';
                    this.isImportSourceValid = false;
                }

                if(this.stepperPage < 3) {
                    this.bookId = -1;
                    this.bookName = '';
                    this.newOrExistingBook = '';
                    this.isLibraryValid = false;
                }

                if(this.stepperPage < 4) {
                    this.textProcessingMethod = 'detailed';
                }
            },
            finishImport() {
                var data = new FormData();
                data.set('importType', this.importType);
                
                if (this.importType === 'e-book') {
                    data.set('importFile', this.importFile);
                } else if (['youtube', 'plain-text', 'text-file', 'website'].includes(this.importType)) {
                    data.set('importText', this.importText);
                } if (['jellyfin-subtitle', 'subtitle-file'].includes(this.importType)) {
                    data.set('importSubtitles', JSON.stringify(this.importSubtitles));
                }

                data.set('textProcessingMethod', this.textProcessingMethod);
                data.set('eBookChapterSortMethod', this.eBookChapterSortMethod);
                data.set('bookId', this.bookId);
                data.set('bookName', this.bookName);
                data.set('chapterName', this.chapterName);
                data.set('maximumCharactersPerChapter', this.maximumCharactersPerChapter);

                this.importLoading = true;
                this.stepperPage = 5;
                this.importResult = '';

                axios.post('/import', data).catch(() => {
                    this.importResult = 'error';
                    this.importLoading = false;
                }).then((response) => {
                    if (response.status == 200) {
                        this.importResult = 'success';
                        this.importLoading = false;
                        this.$emit('import-finished', false);
                    }
                }).catch((error) => {
                    this.importResult = 'error';
                    this.importLoading = false;
                });
            },
            close() {
                this.updateValue(false);
            }
        }
    }
</script>
