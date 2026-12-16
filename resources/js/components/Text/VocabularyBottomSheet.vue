<template>
    <v-card id="vocab-bottom-sheet" color="foreground" @mouseup.stop=";">
        <!-- Content -->
        <div class="px-3">
            <v-window v-model="tab">
                <!-- Word info page -->
                <v-window-item :value="0">
                    <!-- Word text fields -->
                    <div class="d-flex" v-if="type == 'word'">
                        <v-text-field 
                            :class="{'default-font': true, 'mt-2': true, 'mb-2': ($props.language !== 'japanese' && $props.language !== 'chinese')}"
                            hide-details
                            placeholder="Lemma"
                            variant="filled"
                            density="compact"
                            rounded
                            v-model="baseWord"
                            @keyup="inputChanged"
                            @keydown.stop=";"
                        ></v-text-field>
                        <v-icon class="mt-1 mx-1">mdi-arrow-right</v-icon>
                        <v-text-field 
                            :class="{'default-font': true, 'mt-2': true, 'mb-2': ($props.language !== 'japanese' && $props.language !== 'chinese')}"
                            hide-details
                            placeholder="Word"
                            disabled
                            variant="filled"
                            density="compact"
                            rounded
                            :model-value="word"
                            @keyup="inputChanged"
                            @keydown.stop=";"
                        ></v-text-field>
                    </div>

                    <!-- Reading fields -->
                    <div class="d-flex" v-if="type == 'word' && ($props.language == 'japanese' || $props.language == 'chinese')">
                        <v-text-field 
                            class="my-2 default-font"
                            hide-details
                            placeholder="Lemma reading"
                            variant="filled"
                            density="compact"
                            rounded
                            v-model="baseWordReading"
                            @keyup="inputChanged"
                            @keydown.stop=";"
                        ></v-text-field>
                        <v-icon class="mt-1 mx-1">mdi-arrow-right</v-icon>
                        <v-text-field 
                            class="my-2 default-font"
                            hide-details
                            placeholder="Reading"
                            variant="filled"
                            density="compact"
                            rounded
                            v-model="reading"
                            @keyup="inputChanged"
                            @keydown.stop=";"
                        ></v-text-field>
                    </div>

                    <!-- Phrase text -->
                    <v-textarea
                        v-if="type !== 'word'"
                        class="my-2 default-font"
                        label="Phrase"
                        variant="filled"
                        density="compact"
                        no-resize
                        rounded
                        hide-details
                        height="80"
                        disabled
                        :model-value="phraseText"
                        @keydown.stop=";"
                    ></v-textarea>

                    <!-- Phrase reading -->
                    <v-textarea
                        v-if="type !== 'word' && ($props.language == 'japanese' || $props.language == 'chinese')"
                        class="my-2 default-font"
                        label="Reading"
                        variant="filled"
                        density="compact"
                        no-resize
                        rounded
                        hide-details
                        height="100"
                        v-model="reading"
                        @keyup="inputChanged"
                        @keydown.stop=";"
                    ></v-textarea>

                    <!-- Translation -->
                    <v-textarea
                        :class="{'mt-2': $props.language !== 'japanese' && $props.language !== 'chinese'}"
                        placeholder="Translation"
                        variant="filled"
                        density="compact"
                        no-resize
                        rounded
                        hide-details
                        height="100"
                        v-model="translationText"
                        @keyup="inputChanged('translation')"
                        @keydown.stop=";"
                    ></v-textarea>

                    <!-- Search field -->
                    <v-text-field 
                        placeholder="Dictionary search"
                        class="dictionary-search-field mt-2 mb-3 default-font"
                        width="100%"
                        prepend-inner-icon="mdi-magnify"
                        variant="filled"
                        density="compact"
                        rounded
                        hide-details
                        :model-value="searchField"
                        @update:model-value="searchFieldChanged"
                        @keydown.stop=";"
                    ></v-text-field>
                </v-window-item>

                <v-window-item :value="1"></v-window-item>
            </v-window>
        </div>

        <v-card-text class="searchBoxBorder mx-auto pa-3 rounded-lg border">
            <v-window v-model="tab">
                <!-- Main tab -->
                <v-window-item :value="0">
                    <!-- Edit fields -->
                    <v-card-text id="vocab-box-edit-page" class="pa-0">
                        <!-- Search box -->
                        <vocabulary-search-box
                            v-if="type !== 'empty'"
                            :any-api-dictionary-enabled="$props.anyApiDictionaryEnabled"
                            :language="$props.language"
                            :searchTerm="searchField"
                            @addDefinitionToInput="addDefinitionToInput"
                        ></vocabulary-search-box>
                    </v-card-text>
                </v-window-item>

                <!-- Inflections tab -->
                <v-window-item :value="1">
                    <v-table
                        v-if="inflections.length"
                        class="border rounded-lg no-hover mx-auto default-font" 
                    >
                        <thead>
                            <tr>
                                <th class="text-center">Form</th>
                                <th class="text-center">Affirmative</th>
                                <th class="text-center">Negative</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr v-for="(inflection, index) in inflections" :key="index">
                                <td class="px-2">{{ inflection.name }}</td>
                                <td class="px-1 text-center">{{ inflection.affPlain }}</td>
                                <td class="px-1 text-center">{{ inflection.negPlain }}</td>
                            </tr>
                        </tbody>
                    </v-table>
                </v-window-item>

            </v-window>
        </v-card-text>
        
        <!-- Action buttons -->
        <v-card-actions class="d-flex flex-column">
            <!-- Stage buttons-->
            <template v-if="type !== 'new-phrase'">
                <div id="vocabulary-bottom-sheet-stage-buttons" class="mb-1">
                    <v-btn :class="{'v-btn--active': stage == -7}" @click="setStage(-7)">7</v-btn>
                    <v-btn :class="{'v-btn--active': stage == -6}" @click="setStage(-6)">6</v-btn>
                    <v-btn :class="{'v-btn--active': stage == -5}" @click="setStage(-5)">5</v-btn>
                    <v-btn :class="{'v-btn--active': stage == -4}" @click="setStage(-4)">4</v-btn>
                    <v-btn :class="{'v-btn--active': stage == -3}" @click="setStage(-3)">3</v-btn>
                    <v-btn :class="{'v-btn--active': stage == -2}" @click="setStage(-2)">2</v-btn>
                    <v-btn :class="{'v-btn--active': stage == -1}" @click="setStage(-1)">1</v-btn>
                    <v-btn 
                        :class="{'v-btn--active': stage == 0}"
                        @click="setStage(0)" 
                    >
                        <v-icon>mdi-check</v-icon>
                    </v-btn>
                    <v-btn 
                        :class="{'v-btn--active': stage == 1}" 
                        @click="setStage(1)" 
                        v-if="type == 'word'"
                    >
                        <v-icon>mdi-close</v-icon>
                    </v-btn>
                </div>
            </template>
            
            <div class="w-100 d-flex justify-space-around mb-2">
                <!-- Main tab -->
                <template v-if="tab === 0">
                    <v-btn icon class="compact-action-button" @click="addSelectedWordToAnki"><v-icon>mdi-cards</v-icon></v-btn>
                    <v-btn icon class="compact-action-button" :disabled="!$props.textToSpeechAvailable" @click="textToSpeech"><v-icon>mdi-bullhorn</v-icon></v-btn>
                    <v-btn icon class="compact-action-button" :disabled="!inflections.length" @click="tab = 1;"><v-icon>mdi-list-box</v-icon></v-btn>
                </template>

                <!-- Back arrow on other tabs -->
                <template v-else>
                    <v-btn disabled icon class="compact-action-button"><v-icon>mdi-cards</v-icon></v-btn>
                    <v-btn disabled icon class="compact-action-button"><v-icon>mdi-bullhorn</v-icon></v-btn>
                    <v-btn icon class="compact-action-button" @click="tab = 0;" title="Back"><v-icon>mdi-arrow-left</v-icon></v-btn>
                </template>
            </div>

            <!-- Save phrase button -->
            <v-btn 
                class="w-100 mx-0"
                height="42px"
                small
                rounded
                variant="flat"
                color="success"
                @click="addNewPhrase"
                v-if="type == 'new-phrase'"
            >Save phrase</v-btn>

            <!-- Save phrase button -->
            <v-btn 
                class="w-100 mx-0"
                height="42px"
                rounded
                variant="flat"
                color="error"
                @click="deletePhrase"
                v-if="type == 'phrase'"
            >Delete phrase</v-btn>
            
            <!-- Close button -->
            <v-btn 
                class="w-100 mx-0 mt-2"
                height="42px"
                color="primary" 
                rounded 
                variant="flat" 
                @click="unselectAllWords()"
            >Close</v-btn>
        </v-card-actions>
    </v-card>
</template>


<script>
import VocabularySearchBox from './VocabularySearchBox.vue';
import { mapState } from 'vuex';

export default {
    components: { VocabularySearchBox },
    data: function() {
        return {
            // data for word
            reading: '',
            baseWord: '',
            baseWordReading: '',
            phraseReading: '',
            phraseText: '',

            // data for both
            translationText: '',
            translationList: '',

            // ui data
            tab: 0,
            searchField: '',
            searchResults: [],
        }
    },
    props: {
        autoHighlightWords: Boolean,
        language: String,
        anyApiDictionaryEnabled: Boolean,
        textToSpeechAvailable: Boolean,
    },
    computed: mapState({
            active: state => state.vocabularyBox.active,
            type: state => state.vocabularyBox.type,
            word: state => state.vocabularyBox.word,
            phrase: state => state.vocabularyBox.phrase,
            stage: state => state.vocabularyBox.stage,
            inflections: state => state.vocabularyBox.inflections,
            _reading: state => state.vocabularyBox.reading,
            _baseWord: state => state.vocabularyBox.baseWord,
            _baseWordReading: state => state.vocabularyBox.baseWordReading,
            _phraseReading: state => state.vocabularyBox.phraseReading,
            _translationText: state => state.vocabularyBox.translationText,
            _searchField: state => state.vocabularyBox.searchField,
            positionLeft: state => state.vocabularyBox.positionLeft,
            positionTop: state => state.vocabularyBox.positionTop,
            width: state => state.vocabularyBox.width,
            height: state => state.vocabularyBox.height,
        }),
    mounted() {
        this.updateDataFromStore();

        // generate phrase text
        for (let wordIndex = 0; wordIndex < this.phrase.length; wordIndex++) {
            if (this.phrase.word === 'NEWLINE') {
                continue;
            }
            
            this.phraseText += this.phrase[wordIndex].word;

            if (this.phrase[wordIndex].spaceAfter) {
                this.phraseText += ' ';
            }
        }
    },
    methods: {
            updateDataFromStore() {
                this.translationText = this._translationText;
                this.reading = this._reading;
                this.baseWord = this._baseWord;
                this.baseWordReading = this._baseWordReading;
                this.phraseReading = this._phraseReading;
                this.searchField = this._searchField;
            },
            textToSpeech() {
                this.$emit('textToSpeech');
            },
            searchFieldChanged(event) {
                if (event === '') {
                    return;
                }
                
                this.searchField = event;
            },
            setStage(stage) {
                this.$emit('setStage', stage);
            },
            openKanji(kanji) {
                window.location.href = '/kanji/' + kanji;
            },
            addNewPhrase() {
                this.$emit('addNewPhrase');
            },
            deletePhrase() {
                this.$emit('showDeletePhraseDialog');
            },
            updateVocabBoxTranslationList() {
                this.translationList = this._translationText.split(';');
            },
            addDefinitionToInput(definition) {
                if (this.translationText.length && this.translationText[this.translationText.length - 1] !== ';') {
                    this.translationText += ';';
                }

                this.translationText += definition;
                this.inputChanged('translation');
            },
            inputChanged(inputName = '') {
                this.updateVocabBoxTranslationList();

                this.$emit('updateVocabBoxData', {
                    reading: this.reading,
                    baseWord: this.baseWord,
                    baseWordReading: this.baseWordReading,
                    phraseReading: this.phraseReading,
                    translationText: this.translationText
                });

                if (inputName == 'translation' && this.stage >= 0 && this.$props.autoHighlightWords && this.translationText !== '') {
                    this.setStage(-7);
                }
            },
            unselectAllWords() {
                this.$emit('unselectAllWords');
            },
            addSelectedWordToAnki() {
                this.$emit('addSelectedWordToAnki');
            },
            close() {
                this.$emit('unselectAllWords');
            }
    }
}
</script>
