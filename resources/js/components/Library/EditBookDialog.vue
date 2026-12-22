<template>
    <v-dialog :model-value="dialogValue" @update:model-value="updateValue" persistent width="800px" @keydown.enter.prevent="enterPressed">
        <v-card id="edit-book-dialog" class="rounded-lg">
            <!-- Card title -->
            <v-card-title>
                <!-- Edit book title -->
                <template v-if="$props.bookId !== -1">
                    <v-icon class="mr-2">mdi-folder-edit</v-icon>Edit book
                </template>

                <!-- New book title -->
                <template v-if="$props.bookId == -1">
                    <v-icon class="mr-2">mdi-folder-plus</v-icon>Add book
                </template>

                <v-spacer />
                <v-btn icon class="compact-action-button" @click="close">
                    <v-icon>mdi-close</v-icon>
                </v-btn>
            </v-card-title>
            
            <!-- Form -->
            <v-card-text>
                <v-form ref="bookForm">
                    <label class="font-weight-bold">Book name</label>
                    <v-text-field 
                        v-model="name"
                        class="default-font"
                        ref="bookName"
                        variant="filled"
                        density="compact"
                        rounded
                        placeholder="Name"
                        :rules="[rules.name]"
                        maxlength="128"
                        @keyup="validateForm"
                    ></v-text-field>
                    
                    
                    <label class="font-weight-bold mt-2" v-show="editImage">Book cover image</label><br>
                    <v-file-input
                        v-show="editImage"
                        v-model="image"
                        variant="filled"
                        density="compact"
                        rounded
                        clearable
                        ref="image"
                        accept=".jpg,.jpeg,.png,.webp"
                        label="Cover image"
                        prepend-icon="mdi-image"
                        @update:model-value="imageChanged"
                    ></v-file-input>
                    
                    <template v-if="!editImage">
                        <div id="image-upload-box" class="d-flex">
                            <div id="image-box" class="d-flex align-center">
                                <img v-if="$props.bookCover"
                                    class="cover-image rounded-xl"
                                    :src="'/images/book_images/' + $props.bookCover"
                                    width="100px"
                                    :alt="$props.bookName + 'cover'"
                                ></img>
                                <NoBookCoverIcon v-else />
                            </div>
                            <div
                                id="edit-book-upload-image-button" 
                                class="rounded-xl bg-foreground-base"
                                @click="uploadImageButton"
                            >
                                
                                <h4><v-icon size="36">mdi-file-upload</v-icon> Change image</h4>
                            </div>
                        </div>
                    </template>
                    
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
                    :disabled="!isFormValid || saving || saveResult == 'success'"
                    :loading="saving"
                >
                    Save
                </v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>
</template>

<script>
import NoBookCoverIcon from '../Icons/NoBookCoverIcon.vue';
    export default {
    components: { NoBookCoverIcon },
        data: function() {
            return {
                isFormValid: false,
                saving: false,
                saveResult: '',
                name: this.$props.bookName,
                image: null,
                editImage: false,

                rules: {
                    name: (value) => {
                        if (value === null || !value.length) {
                            return 'You must type in a name.'
                        }

                        if (value.length > 128) {
                            return 'Book name must be below 128 characters..'
                        }

                        return true;
                    }
                },
            }
        },
        props: {
            modelValue: Boolean,
            bookId: Number,
            bookName: String,
            bookCover: String
        },
        emits: ['update:modelValue'],
        mounted() {
            this.$refs.bookName.focus();

            if (this.$props.bookName.length) {
                this.validateForm();
            }
        },
        methods: {
            enterPressed() {
                this.save();
            },
            uploadImageButton() {
                // Vuetify 3 does not expose the native input as $refs.input.
                this.$refs.image.$el.querySelector('input[type="file"]').click();
            },
            imageChanged(event) {
                this.editImage = true;
                if (this.image === null || this.image === undefined) {
                    this.image = null;
                    this.editImage = false;
                }
            },
            async validateForm() {
                // VForm.validate() resolves to { valid, errors } in Vuetify 3.
                const { valid } = await this.$refs.bookForm.validate();
                this.isFormValid = valid;
                return valid;
            },
            async save() {
                // The keyboard path refuses what the disabled Save button refuses.
                if (this.saving || this.saveResult === 'success') {
                    return;
                }

                if (!await this.validateForm()) {
                    return;
                }

                // Another submit may have started while the validation was pending.
                if (this.saving || this.saveResult === 'success') {
                    return;
                }

                this.saving = true;
                
                var url = '/books/update';
                var form = new FormData();
                form.set('bookName',this.name);
                
                if (this.$props.bookId === -1) {
                    url = '/books/create';
                } else {
                    form.set('bookId', this.$props.bookId);
                }
                
                if (this.editImage) {
                    form.set('bookCover', this.image);
                }

                axios.post(url, form).then((response) => {
                    this.saving = false;
                    if (response.status === 200) {
                        this.saveResult = 'success';

                        setTimeout(() => {
                            this.$emit('book-saved');
                            this.close();
                        }, 750);
                    } else {
                        this.saveResult = 'error';
                    }
                }).catch((e) => {
                    this.saveResult = 'error';
                    this.saving = false;
                });
            },
            close() {
                this.updateValue(false);
            }
        }
    }
</script>
