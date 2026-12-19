<template>
    <div>
        <v-card variant="outlined" class="book opened detailed rounded-lg mx-auto my-6">
            <!-- Edit book chapter dialog for adding new chapter -->
            <edit-book-chapter-dialog
                v-if="editBookChapterDialog.active"
                v-model="editBookChapterDialog.active"
                :book-id="editBookChapterDialog.bookId"
                :chapter-id="editBookChapterDialog.chapterId"
                @chapter-saved="wordCountChanged"
            ></edit-book-chapter-dialog>

            <div class="book-box">
                <!-- Cover image -->
                <div class="cover-image-box">
                    <img
                        v-if="book.cover_image"
                        class="cover-image"
                        :src="'/images/book_images/' + book.cover_image"
                    ></img>
                    <div v-else class="d-flex flex-column h-100 justify-center align-center">
                        <NoBookCoverIcon/>
                    </div>
                </div>

                <!-- Title bar -->
                <v-card-text class="book-information pa-0 pl-3">
                    <v-card-title class="book-title pa-3">
                        <div class="book-title-text default-font">{{ book.name }}</div>
                        <v-spacer></v-spacer>
                        <v-menu content-class="book-menu" location="bottom end" :offset="[0, -5]">
                            <template v-slot:activator="{ props }">
                                <v-btn icon class="compact-action-button" v-bind="props"><v-icon>mdi-dots-horizontal</v-icon></v-btn>
                            </template>
                            <v-list class="pa-0" density="compact">
                                <v-list-item @click="loadBookWordCounts()"><v-list-item-title>Load word counts</v-list-item-title></v-list-item>
                                <v-list-item @click="retryFailedImports()"><v-list-item-title>Retry failed imports</v-list-item-title></v-list-item>
                                <v-list-item @click="showEditBookDialog()"><v-list-item-title>Edit</v-list-item-title></v-list-item>
                                <v-list-item @click="showStartReviewDialog()"><v-list-item-title>Review</v-list-item-title></v-list-item>
                                <v-list-item @click="showDeleteBookDialog()"><v-list-item-title>Delete</v-list-item-title></v-list-item>
                            </v-list>
                        </v-menu>
                        <v-btn icon class="compact-action-button" @click.stop="closeBook"><v-icon>mdi-close</v-icon></v-btn>
                    </v-card-title>

                    <!-- Word counts loading animation -->
                    <div class="book-info-not-loaded-box mb-1" v-if="book.wordCount === null">
                        <template v-if="book.wordCountLoading">
                            <v-progress-circular indeterminate color="primary" />
                        </template>
                    </div>

                    <!-- Word counts -->
                    <v-table density="compact" class="book-info-table no-hover pb-4 mx-auto" v-if="book.wordCount !== null">
                        <tbody>
                            <tr>
                                <td width="200px">Total words</td>
                                <td class="text-center"><div class="info-table-value">{{ formatNumber(book.wordCount.total) }}</div></td>
                            </tr>
                            <tr>
                                <td width="200px">Unique words</td>
                                <td class="text-center"><div class="info-table-value">{{ formatNumber(book.wordCount.unique) }}</div></td>
                            </tr>
                            <tr>
                                <td width="200px">Known words</td>
                                <td class="text-center">
                                    <div class="info-table-value">
                                        <template v-if="wordCountDisplayType == 0">
                                            {{ formatNumber(book.wordCount.known) }}
                                        </template>
                                        <template v-else-if="book.wordCount.unique">
                                            {{ (book.wordCount.known / book.wordCount.unique * 100).toFixed(1) }}%
                                        </template>
                                        <template v-else>
                                            0%
                                        </template>
                                    </div>
                                </td>
                            </tr>
                            <tr>
                                <td width="200px">Highlighted words</td>
                                <td class="text-center">
                                    <div class="info-table-value highlighted-words px-2 rounded-xl">
                                        <template v-if="wordCountDisplayType < 2">
                                            {{ formatNumber(book.wordCount.highlighted) }}
                                        </template>
                                        <template v-else-if="book.wordCount.unique">
                                            {{ (book.wordCount.highlighted / book.wordCount.unique * 100).toFixed(1) }}%
                                        </template>
                                        <template v-else>
                                            0%
                                        </template>
                                    </div>
                                </td>
                            </tr>
                            <tr>
                                <td width="200px">New words</td>
                                <td class="text-center">
                                    <div class="info-table-value new-words px-2 rounded-xl">
                                        <template v-if="wordCountDisplayType < 2">
                                            {{ formatNumber(book.wordCount.new) }}
                                        </template>
                                        <template v-else-if="book.wordCount.unique">
                                            {{ (book.wordCount.new / book.wordCount.unique * 100).toFixed(1) }}%
                                        </template>
                                        <template v-else>
                                            0%
                                        </template>
                                    </div>
                                </td>
                            </tr>
                        </tbody>
                    </v-table>
                    <v-card-actions>
                        <v-spacer />
                        <v-btn rounded class="mx-0" color="primary" @click="addChapter"><v-icon> mdi-plus</v-icon>Add chapter</v-btn>
                    </v-card-actions>
                </v-card-text>
            </div>
        </v-card>

        <!-- Chapters -->
        <v-card variant="outlined" class="book opened detailed chapters-card rounded-lg mx-auto my-6">
            <v-card-title class="book-title pa-3">
                Chapters
                <v-spacer />
                <v-btn-toggle
                    v-model="wordCountDisplayType"
                    mandatory
                    rounded
                    density="compact"
                    @update:model-value="saveWordCountDisplayType"
                    title="Word count display type"
                >
                    <v-btn size="small" class="px-1" min-width="40px">
                        <v-icon size="small">mdi-numeric</v-icon>
                    </v-btn>
                    <v-btn size="small" class="px-1" min-width="40px">
                        Mixed
                    </v-btn>
                    <v-btn size="small" class="px-1" min-width="40px">
                        <v-icon size="small">mdi-percent</v-icon>
                    </v-btn>
                </v-btn-toggle>
            </v-card-title>
            <v-card-text>
                <book-chapters
                    ref="bookChapters"
                    :book-id="book.id"
                    :word-count-display-type="wordCountDisplayType"
                    @word-count-changed="wordCountChanged"
                ></book-chapters>
            </v-card-text>
        </v-card>
    </div>
</template>

<script>
import NoBookCoverIcon from '../Icons/NoBookCoverIcon.vue';
import BookChapters from './BookChapters.vue';
import EditBookChapterDialog from './EditBookChapterDialog.vue';
    import {formatNumber} from './../../helper.js';
    import { DefaultLocalStorageManager } from './../../services/LocalStorageManagerService';

    export default {
    components: { NoBookCoverIcon, BookChapters, EditBookChapterDialog },
        data: function() {
            return {
                wordCountDisplayType: DefaultLocalStorageManager.loadSetting('word-count-display-type') || 0,
                editBookChapterDialog: {
                    active: false,
                    bookId: -1,
                    chapterId: -1,
                },
            }
        },
        props: {
            book: Object
        },
        mounted() {
            this.loadBookWordCounts();
        },
        methods: {
            retryFailedImports() {
                let isAnyChapterFailed = false;
                this.$refs.bookChapters.chapters.forEach((chapter) => {
                    if (chapter.processing_status === 'failed') {
                        isAnyChapterFailed = true;

                        chapter.processing_status = 'unprocessed';
                        chapter.wordCountsLoaded = false;
                    }
                });

                if (isAnyChapterFailed) {
                    axios.get(`/chapters/retry-failed-chapters/${this.$props.book.id}`);
                }
            },
            saveWordCountDisplayType() {
                DefaultLocalStorageManager.saveSetting('word-count-display-type', this.wordCountDisplayType);
            },
            addChapter() {
                this.editBookChapterDialog.active = true;
                this.editBookChapterDialog.bookId = this.book.id;
                this.editBookChapterDialog.chapterId = -1;
            },
            wordCountChanged() {
                this.loadBookWordCounts();
                this.$refs.bookChapters.loadChapters();
            },
            loadBookWordCounts() {
                this.book.wordCountLoading = true;
                this.book.wordCount = null;

                axios.get('/books/get-word-counts/' + this.book.id).then((response) => {
                    if (response.data !== 'error') {
                        this.book.wordCountLoading = false;
                        this.book.wordCount = response.data;
                    }
                });
            },
            showEditBookDialog() {
                this.$emit('show-edit-book-dialog', this.book);
            },
            showDeleteBookDialog() {
                this.$emit('show-delete-book-dialog', this.book);
            },
            showStartReviewDialog() {
                this.$emit('show-start-review-dialog', this.book.id, this.book.name);
            },
            closeBook() {
                this.$emit('close-book');
            },
            formatNumber: formatNumber
        }
    }
</script>
