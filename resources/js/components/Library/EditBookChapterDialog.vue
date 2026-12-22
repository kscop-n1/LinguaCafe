<template>
    <v-dialog :model-value="dialogValue" @update:model-value="updateValue" persistent width="800px" @keydown.enter.prevent="enterPressed">
        <v-card class="rounded-lg">
            <!-- Card title -->
            <v-card-title>
                <!-- Edit chapter title -->
                <template v-if="$props.chapterId !== -1">
                    <v-icon class="mr-2">mdi-text-box-edit</v-icon>Edit chapter
                </template>

                <!-- New chapter title -->
                <template v-if="$props.chapterId == -1">
                    <v-icon class="mr-2">mdi-text-box-plus</v-icon>Add chapter
                </template>

                <v-spacer />
                <v-btn icon class="compact-action-button" @click="close">
                    <v-icon>mdi-close</v-icon>
                </v-btn>
            </v-card-title>

            <!-- Form -->
            <v-card-text>
                <v-form ref="editChapterForm" v-if="!loading">
                    <label class="font-weight-bold mt-2">Name</label>
                    <v-text-field 
                        ref="chapterName"
                        class="default-font"
                        variant="filled"
                        density="compact"
                        rounded
                        v-model="name"
                        :rules="[rules.chapterName]"
                        :disabled="type !== 'text' || loading"
                    ></v-text-field>
                    
                    <label class="font-weight-bold mt-2">Text</label>
                    <v-textarea
                        class="default-font"
                        v-model="text"
                        variant="filled"
                        density="compact"
                        rounded
                        no-resize
                        rows="12"
                        maxlength="15000"
                        counter="15000"
                        :disabled="type !== 'text' || loading"
                    ></v-textarea>
                    
                    <!-- Save result alerts -->
                    <v-alert
                        class="my-3" 
                        border="start"
                        type="error"
                        v-if="saveResult == 'error'"
                    >
                        An error has occurred while saving.
                    </v-alert>

                    <v-alert
                        class="my-3" 
                        border="start"
                        type="success"
                        v-if="saveResult == 'success'"
                    >
                        Chapter has been saved successfully.
                    </v-alert>

                    <!-- Subtitle editing is not enabled alert -->
                    <v-alert
                        v-if="type !== 'text'"
                        class="my-3" 
                        border="start"
                        type="error"
                    >
                        You cannot edit subtitles yet, it will be implemented in a future update.
                    </v-alert>
                </v-form>
            </v-card-text>

            <!-- Action buttons -->
            <v-card-actions>
                <v-spacer></v-spacer>
                <v-btn rounded @click="close" variant="text">Cancel</v-btn>

                <v-btn 
                    rounded 
                    variant="flat"
                    color="primary" 
                    @click="save"
                    :disabled="!isFormValid || saving || saveResult == 'success' || type !== 'text'"
                    :loading="saving"
                >
                    Save
                </v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>
</template>

<script>
    export default {
        data: function() {
            return {
                isFormValid: false,
                loading: true,
                saving: false,
                saveResult: '',
                rules: {
                    chapterName: (value) => {
                        if (!value.length) {
                            this.isFormValid = false;
                            return 'You must type in a name for the chapter.';
                        }

                        if (value.length > 128) {
                            this.isFormValid = false;
                            return 'The chapter name must be below 128 characters.';
                        }

                        this.isFormValid = true;
                        return true;
                    }
                },
                name: '',
                text: '',
                type: 'text',
            }
        },
        props: {
            modelValue: Boolean,
            bookId: Number,
            chapterId: Number
        },
        emits: ['update:modelValue'],
        mounted() {
            this.loadChapter();
        },
        methods: {
            enterPressed() {
                this.save();
            },
            async save() {
                // The keyboard path refuses what the disabled Save button refuses.
                const form = this.$refs.editChapterForm;
                if (!form || this.loading || this.saving || this.saveResult === 'success' || this.type !== 'text') {
                    return;
                }

                this.saveResult = '';

                // VForm.validate() resolves to { valid, errors } in Vuetify 3.
                const { valid } = await form.validate();
                if (!valid) {
                    return;
                }

                // Another submit may have started while the validation was pending.
                if (this.saving) {
                    return;
                }

                this.saving = true;
                var url = '/chapters/update';
                var data = {
                    'chapterName': this.name,
                    'chapterText': this.text,
                };

                if (this.$props.chapterId !== -1) {
                    data.chapterId = this.$props.chapterId;
                } else {
                    data.bookId = this.$props.bookId;
                    url = '/chapters/create';
                }
                
                axios.post(url, data).then((response) => {
                    this.saving = false;
                    if (response.status === 200) {
                        this.saveResult = 'success';
                        this.$emit('chapter-saved');

                        setTimeout(() => {
                            this.close();
                        }, 750);
                    } else {
                        this.saveResult = 'error';
                    }
                }).catch((error) => {
                    this.saving = false;
                    this.saveResult = 'error';
                });
            },
            loadChapter() {
                if (this.$props.chapterId !== -1) {
                    axios.post('/chapters/get/editor', {
                        chapterId: this.$props.chapterId,
                    }).then((response) => {
                        this.name = response.data.name;
                        this.text = response.data.raw_text;
                        this.type = response.data.type;
                        this.loading = false;
                        this.$nextTick(() => {
                            this.$refs.editChapterForm.validate();

                            this.$refs.chapterName.focus();
                        });
                    });
                } else {
                    this.loading = false;
                    this.$nextTick(() => {
                        this.$refs.editChapterForm.validate();
                        this.$refs.chapterName.focus();
                    });
                }
            },
            close() {
                this.updateValue(false);
            }
        }
    }
</script>
