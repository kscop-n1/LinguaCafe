<template>
    <v-dialog :model-value="dialogValue" @update:model-value="updateValue" persistent max-width="800px">
        <v-card class="rounded-lg app-dialog-card" :loading="saving">
            <!-- Card title -->
            <v-card-title>
                <!-- Upload font title -->
                <template v-if="$props.id === -1">
                    <v-icon class="mr-2">mdi-upload</v-icon>Upload font
                </template>

                <!-- Edit font title -->
                <template v-else>
                    <v-icon class="mr-2">mdi-pencil</v-icon>Edit font
                </template>

                <!-- Close button -->
                <v-spacer />
                    <v-btn icon class="compact-action-button" @click="close">
                        <v-icon>mdi-close</v-icon>
                </v-btn>
            </v-card-title>

            <!-- Card content-->
            <v-card-text>
                <v-form ref="fontForm" v-if="saveResult !== 'success'">
                    <!-- Font file -->
                    <label class="font-weight-bold" v-if="$props.id === -1">Font file</label><br>
                    <v-file-input
                        v-if="$props.id === -1"
                        v-model="fontFile"
                        variant="filled"
                        density="compact"
                        rounded
                        clearable
                        accept=".otf,.ttf,.woff,.woff2"
                        label="Font file"
                        prepend-icon="mdi-file"
                        :disabled="saving"
                        :rules="[rules.fontFileRule]"
                        @update:model-value="validateForm"
                    ></v-file-input>

                    <!-- Font name -->
                    <label class="font-weight-bold">Name</label>
                    <v-text-field 
                        v-model="name"
                        variant="filled"
                        density="compact"
                        rounded
                        placeholder="Font name"
                        :disabled="$props.default || saving"
                        :rules="[rules.fontName]"
                        @keyup="validateForm"
                    ></v-text-field>

                    <!-- Font languages -->
                    <label class="font-weight-bold d-flex">Languages</label>
                    <div class="d-flex flex-wrap">
                        <v-checkbox 
                            v-for="(language, index) in languages"
                            v-model="languages[index].enabled"
                            :key="index"
                            style="width: 50%;"
                            hide-details
                            density="compact"
                            :label="language.name"
                            :disabled="$props.default || saving"
                        ></v-checkbox>
                    </div>
                </v-form>

                <!-- Success message -->
                <v-alert
                    v-if="!saving && saveResult == 'success'"
                    class="rounded-lg mb-2 w-100"
                    color="success"
                    type="success"
                    border="start"
                >
                    Font type has been {{ $props.id === -1 ? 'uploaded' : 'saved'  }} successfully.
                </v-alert>
            </v-card-text>

            <!-- Card actions -->
            <v-card-actions class="flex-wrap">
                <!-- Error message -->
                <v-alert
                    v-if="!saving && saveResult == 'error'"
                    class="rounded-lg mb-2 w-100"
                    color="error"
                    type="error"
                    border="start"
                >
                    An error has occured while {{ $props.id === -1 ? 'uploading' : 'saving'  }} the font type.
                </v-alert>

                <!-- Select all checkbox -->
                <v-checkbox 
                    v-if="saveResult !== 'success'"
                    class="font-weight-normal"
                    :label="$vuetify.display.smAndUp ? 'Select all' : 'All'"
                    hide-details
                    density="compact"
                    @update:model-value="selectAllChanged"
                    :disabled="$props.default || saving"
                ></v-checkbox>

                <v-spacer></v-spacer>

                <!-- Cancel button -->
                <v-btn v-if="saveResult !== 'success'" rounded :disabled="saving" @click="close" variant="text">
                    Cancel
                </v-btn>
                
                <!-- Close button -->
                <v-btn rounded @click="close" v-if="saveResult === 'success'" variant="text">Close</v-btn>

                <!-- Upload button -->
                <v-btn 
                    v-if="$props.id === -1 && saveResult !== 'success'"
                    rounded 
                    variant="flat"
                    color="primary" 
                    :loading="saving"
                    :disabled="$props.default || !isFormValid || saving"
                    @click="uploadFont"
                >
                    <v-icon class="mr-1">mdi-upload</v-icon>
                    Upload
                </v-btn>

                <!-- Save button -->
                <v-btn 
                    v-if="$props.id !== -1 && saveResult !== 'success'"
                    rounded 
                    variant="flat"
                    color="primary" 
                    :loading="saving"
                    :disabled="$props.default || !isFormValid || saving"
                    @click="updateFont"
                >
                    Save
                </v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>
</template>

<script>
    export default {
        props: {
            modelValue: Boolean,
            id: Number,
            supportedLanguages: Array,
            default: Boolean,
            _name: String,
            _languages: Array,
        },
        emits: ['update:modelValue'],
        data: function() {
            return {
                saving: false,
                saveResult: '',
                isFormValid: false,
                name: this.$props._name,
                selectAll: true,
                languages: [],
                fontFile: null,
                rules: {
                    fontFileRule: (value) => {
                        if (value === null || value === undefined) {
                            return 'You must select a file.';
                        }

                        if (value.name.length > 128) {
                            return 'File name must be below 128 characters.';
                        }
                        
                        let extension = value.name.split('.');
                        extension = extension[extension.length - 1];
                        if (!["otf", "ttf", "woff", "woff2"].includes(extension)) {
                            return 'The selected file must be a font file (.otf, .ttf, .woff, .woff2).';
                        }

                        return true;
                    },
                    fontName: value => {
                        if (value.length < 2 || value.length > 128) {
                            return 'Font name must be between 2 and 128 characters.';
                        }
                        
                        return true;
                    },
                }
            };
        },
        mounted: function() {
            this.initLanguages();

            // validate form on open if it's an edit dialog and not upload
            if (this.$props.id !== -1) {
                this.validateForm();
            }
        },
        methods: {
            async validateForm() {
                // The file input emits update:model-value before the parent model changes;
                // validate after the render so the rules see the new value.
                await this.$nextTick();

                // VForm.validate() resolves to { valid, errors } in Vuetify 3.
                const form = this.$refs.fontForm;
                if (!form) {
                    return false;
                }

                const { valid } = await form.validate();
                this.isFormValid = valid;
                return valid;
            },
            selectAllChanged(value) {
                this.languages.forEach((language) => {
                    language.enabled = value;
                });

                this.validateForm();
            },
            initLanguages() {
                this.$props.supportedLanguages.forEach((value, index) => {
                    var enabled = this.$props._languages.includes(value);
                    this.languages.push({
                        name: value,
                        enabled: enabled,
                    });

                    if (!enabled) {
                        this.selectAll = false;
                    }
                });

                this.$forceUpdate();
            },
            async uploadFont() {
                // The keyboard path refuses what the disabled Upload button refuses.
                if (this.$props.default || this.fontFile === null || this.fontFile === undefined) {
                    return;
                }

                if (!await this.validateForm()) {
                    return;
                }

                // Another submit may have started while the validation was pending.
                if (this.saving) {
                    return;
                }

                // collect selected languages
                let formDataLanguages = [];
                this.languages.forEach((value) => {
                    if (value.enabled) {
                        formDataLanguages.push(value.name);
                    }
                });

                // create form data object
                let formData = new FormData();
                formData.append("name", this.name);
                formData.append("languages", JSON.stringify(formDataLanguages));
                formData.append("fontFile", this.fontFile);

                this.saving = true;
                axios.post('/fonts/upload', formData).then((response) => {
                    this.saving = false;
                    if (response.status === 200) {
                        this.saveResult = 'success';
                        this.$emit('fonts-changed');
                    }
                }).catch((error) => {
                    this.saving = false;
                    this.saveResult = 'error';
                });
            },
            async updateFont() {
                if (this.$props.default) {
                    return;
                }

                if (!await this.validateForm()) {
                    return;
                }

                // Another submit may have started while the validation was pending.
                if (this.saving) {
                    return;
                }

                // collect selected languages
                let formDataLanguages = [];
                this.languages.forEach((value) => {
                    if (value.enabled) {
                        formDataLanguages.push(value.name);
                    }
                });

                // create form data object
                let formData = new FormData();
                formData.append("id", this.$props.id);
                formData.append("name", this.name);
                formData.append("languages", JSON.stringify(formDataLanguages));

                this.saving = true;
                axios.post('/fonts/update', formData).then((response) => {
                    this.saving = false;
                    if (response.status === 200) {
                        this.saveResult = 'success';
                        this.$emit('fonts-changed');
                    }
                }).catch((error) => {
                    this.saving = false;
                    this.saveResult = 'error';
                });
            },
            close() {
                this.updateValue(false);
            }
        }
    }
</script>
