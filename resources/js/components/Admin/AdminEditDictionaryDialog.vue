<template>
    <v-dialog :model-value="dialogValue" @update:model-value="updateValue" persistent max-width="700px" height="400px">
        <v-card class="rounded-lg" :loading="loading || saveResult === 'saving'">
            <!-- Title -->
            <v-card-title>
                <v-icon class="mr-2">mdi-file-edit</v-icon>
                <span class="text-h5">Edit dictionary</span>
                <v-spacer></v-spacer>
                <v-btn icon class="compact-action-button" @click="close">
                    <v-icon>mdi-close</v-icon>
                </v-btn>
            </v-card-title>

            <!-- Content -->
            <v-card-text class="pt-4 pb-6" v-if="dictionary">

                <!-- Forms -->
                <template v-if="saveResult !== 'success'">
                    <!-- Host -->
                    <template v-if="dictionary.type === 'custom_api'">
                        <label class="font-weight-bold">API host</label>
                        <v-text-field 
                            v-model="dictionary.api_host"
                            variant="filled"
                            density="compact"
                            rounded
                            placeholder="API host"
                        ></v-text-field>
                    </template>
                    
                    <!-- Name -->
                    <label class="font-weight-bold">Dictionary name</label>
                    <v-text-field 
                        v-model="dictionary.name"
                        variant="filled"
                        density="compact"
                        rounded
                        :disabled="(dictionary.type === 'custom_api' && dictionary.database_table_name === 'API') || dictionary.name === 'JMDict'"
                        placeholder="Dictionary name"
                        maxlength="16"
                    ></v-text-field>

                    <!-- Source language -->
                    <div>
                        <label class="font-weight-bold">
                            Source language
                            
                            <!-- Source language info box -->
                            <v-menu location="bottom" :offset="[0, -12]">
                                <template v-slot:activator="{ props }">
                                    <v-icon class="ml-1" v-bind="props">mdi-help-circle-outline</v-icon>
                                </template>
                                <v-card variant="outlined" class="rounded-lg pa-4" width="320px">
                                    The language that you are learning.
                                </v-card>
                            </v-menu>
                        </label>

                        <!-- My memory source language -->
                        <v-select
                            v-if="dictionary.type === 'my_memory'"
                            v-model="dictionary.source_language"
                            :items="supportedMyMemoryLanguages"
                            item-value="name"
                            item-title="name"
                            placeholder="Language"
                            density="compact"
                            variant="filled"
                            rounded
                        >
                            <template v-slot:selection="{ item }">
                                <img class="mr-2 border" :src="'/images/flags/' + item.raw.name + '.png'" width="40" height="26">
                                <span class="text-capitalize">{{ item.raw.name }}</span>
                            </template>
                            <template v-slot:item="{ item, props }">
                                <v-list-item v-bind="props">
                                    <template v-slot:prepend>
                                        <img class="mr-2 border" :src="'/images/flags/' + item.raw.name + '.png'" width="40" height="26">
                                    </template>
                                    <template v-slot:title>
                                        <span class="text-capitalize">{{ item.raw.name }}</span>
                                    </template>
                                </v-list-item>
                            </template>
                        </v-select>

                        <!-- Other  source language -->
                        <v-select
                            v-else
                            v-model="dictionary.source_language"
                            :items="supportedSourceLanguages"
                            item-value="name"
                            item-title="name"
                            placeholder="Language"
                            density="compact"
                            variant="filled"
                            rounded
                            :disabled="dictionary.database_table_name === 'API' || dictionary.name === 'JMDict'"
                        >
                            <template v-slot:selection="{ item }">
                                <img class="mr-2 border" :src="'/images/flags/' + item.raw.name + '.png'" width="40" height="26">
                                <span class="text-capitalize">{{ item.raw.name }}</span>
                            </template>
                            <template v-slot:item="{ item, props }">
                                <v-list-item v-bind="props">
                                    <template v-slot:prepend>
                                        <img class="mr-2 border" :src="'/images/flags/' + item.raw.name + '.png'" width="40" height="26">
                                    </template>
                                    <template v-slot:title>
                                        <span class="text-capitalize">{{ item.raw.name }}</span>
                                    </template>
                                </v-list-item>
                            </template>
                        </v-select>
                    </div>

                    <!-- Target DeepL language -->
                    <template v-if="dictionary.database_table_name === 'API' && dictionary.name.includes('DeepL')">
                        <label class="font-weight-bold">
                            Target language

                            <!-- Target language info box -->
                            <v-menu location="bottom" :offset="[0, -12]">
                                <template v-slot:activator="{ props }">
                                    <v-icon class="ml-1" v-bind="props">mdi-help-circle-outline</v-icon>
                                </template>
                                <v-card variant="outlined" class="rounded-lg pa-4" width="320px">
                                    The language that the dictionary translates to. For example if it's a German -> English 
                                    dictionary, you should select English as the target language. Target language has no function, 
                                    it's just a visual help to arrange your dictionaries.
                                </v-card>
                            </v-menu>
                        </label>
                        
                        <v-select
                            v-model="dictionary.target_language"
                            :items="supportedDeeplTargetLanguages"
                            item-value="name"
                            item-title="name"
                            placeholder="Language"
                            density="compact"
                            variant="filled"
                            rounded
                        >
                            <template v-slot:selection="{ item }">
                                <img class="mr-2 border" :src="'/images/flags/' + item.raw.name + '.png'" width="40" height="26">
                                <span class="text-capitalize">{{ item.raw.name }}</span>
                            </template>
                            <template v-slot:item="{ item, props }">
                                <v-list-item v-bind="props">
                                    <template v-slot:prepend>
                                        <img class="mr-2 border" :src="'/images/flags/' + item.raw.name + '.png'" width="40" height="26">
                                    </template>
                                    <template v-slot:title>
                                        <span class="text-capitalize">{{ item.raw.name }}</span>
                                    </template>
                                </v-list-item>
                            </template>
                        </v-select>
                    </template>

                    <!-- Target language -->
                    <template v-else-if="dictionary.type === 'my_memory'">
                        <label class="font-weight-bold">
                            Target language
                        </label>

                        <v-select
                            v-model="dictionary.target_language"
                            :items="supportedMyMemoryLanguages"
                            item-value="name"
                            item-title="name"
                            placeholder="Language"
                            density="compact"
                            variant="filled"
                            rounded
                        >
                            <template v-slot:selection="{ item }">
                                <img class="mr-2 border" :src="'/images/flags/' + item.raw.name + '.png'" width="40" height="26">
                                <span class="text-capitalize">{{ item.raw.name }}</span>
                            </template>
                            <template v-slot:item="{ item, props }">
                                <v-list-item v-bind="props">
                                    <template v-slot:prepend>
                                        <img class="mr-2 border" :src="'/images/flags/' + item.raw.name + '.png'" width="40" height="26">
                                    </template>
                                    <template v-slot:title>
                                        <span class="text-capitalize">{{ item.raw.name }}</span>
                                    </template>
                                </v-list-item>
                            </template>
                        </v-select>
                    </template>

                    <!-- Target language -->
                    <template v-else>
                        <label class="font-weight-bold">
                            Target language

                            <!-- Target language info box -->
                            <v-menu location="bottom" :offset="[0, -12]">
                                <template v-slot:activator="{ props }">
                                    <v-icon class="ml-1" v-bind="props">mdi-help-circle-outline</v-icon>
                                </template>
                                <v-card variant="outlined" class="rounded-lg pa-4" width="320px">
                                    The language that the dictionary translates to. For example if it's a German -> English 
                                    dictionary, you should select English as the target language. Target language has no function, 
                                    it's just a visual help to arrange your dictionaries.
                                </v-card>
                            </v-menu>
                        </label>

                        <v-select
                            v-model="dictionary.target_language"
                            :items="supportedTargetLanguages"
                            item-value="name"
                            item-title="name"
                            placeholder="Language"
                            density="compact"
                            variant="filled"
                            rounded
                        >
                            <template v-slot:selection="{ item }">
                                <img class="mr-2 border" :src="'/images/flags/' + item.raw.name + '.png'" width="40" height="26">
                                <span class="text-capitalize">{{ item.raw.name }}</span>
                            </template>
                            <template v-slot:item="{ item, props }">
                                <v-list-item v-bind="props">
                                    <template v-slot:prepend>
                                        <img class="mr-2 border" :src="'/images/flags/' + item.raw.name + '.png'" width="40" height="26">
                                    </template>
                                    <template v-slot:title>
                                        <span class="text-capitalize">{{ item.raw.name }}</span>
                                    </template>
                                </v-list-item>
                            </template>
                        </v-select>
                    </template>

                    <!-- Display color -->
                    <label class="font-weight-bold">Display color</label>
                    <v-menu
                        v-model="colorPicker"
                        width="290px"
                        location="bottom end"
                        :offset="[0, -10]"
                        :close-on-content-click="false"
                    >
                        <template v-slot:activator="{ props }">
                            <v-card
                                class="border"
                                variant="outlined"
                                :color="dictionary.color"
                                width="64px"
                            height="32px"
                            v-bind="props"
                            @click="colorPicker = !colorPicker;"
                            ></v-card>
                        </template>
                        <v-color-picker hide-inputs v-model="dictionary.color" />
                    </v-menu>
                    
                    <!-- Enabled -->
                    <label class="font-weight-bold mt-6">Enabled</label>
                    <v-switch
                        color="primary"
                        class="mt-0"
                        v-model="dictionary.enabled" 
                    ></v-switch>
                </template>

                <!-- Error message -->
                <v-alert
                    v-if="saveResult === 'error'"
                    class="rounded-lg mt-2"
                    color="error"
                    type="error"
                    border="start"
                >
                    An error has occurred while saving the dictionary.
                </v-alert>

                <!-- Success message -->
                <v-alert
                    v-if="saveResult === 'success'"
                    class="rounded-lg"
                    color="success"
                    type="success"
                    border="start"
                >
                    Dictionary saved successfully.
                </v-alert>

            </v-card-text>

            <!-- Action buttons -->
            <v-card-actions>
                <v-spacer></v-spacer>

                <!-- Buttons before successfull save -->
                <template v-if="saveResult !== 'success'">
                    <v-btn rounded @click="close" variant="text">Cancel</v-btn>
                    <v-btn 
                        rounded
                        variant="flat" 
                        color="primary" 
                        :loading="saveResult === 'saving'" 
                        :disabled="saveResult === 'saving'" 
                        @click="save"
                    >Save</v-btn>
                </template>

                <!-- Buttons after successfull save -->
                <template v-if="saveResult === 'success'">
                    <v-btn rounded @click="close" variant="text">Close</v-btn>
                </template>
            </v-card-actions>
        </v-card>
    </v-dialog>
</template>

<script>
    export default {
        props: {
            modelValue: Boolean,
            dictionaryId: Number
        },
        emits: ['update:modelValue'],
        data: function() {
            return {
                loading: true,
                saveResult: '',
                colorPicker: false,
                supportedSourceLanguages: [],
                supportedTargetLanguages: [],
                supportedDeeplTargetLanguages: [],
                supportedMyMemoryLanguages: [],
                dictionary: null,
            };
        },
        mounted: function() {
            axios.all([
                axios.get('/config/get/linguacafe.languages.supported_languages'),
                axios.get('/config/get/linguacafe.languages.supported_target_languages'),
                axios.get('/config/get/linguacafe.languages.deepl_supported_target_languages'),
                axios.get('/dictionaries/get/' + this.$props.dictionaryId),
                axios.get('/config/get/linguacafe.languages.my_memory_supported_target_languages'),
            ]).then(axios.spread((response1, response2, response3, response4, response5) => {
                this.loading = false;
                this.dictionary = response4.data;

                // add supported source languages
                for (let languageIndex = 0; languageIndex < response1.data.length; languageIndex++) {
                    this.supportedSourceLanguages.push({
                        name: response1.data[languageIndex].toLowerCase(),
                        selected: false
                    });
                }

                // add supported target languages
                for (let languageIndex = 0; languageIndex < response2.data.length; languageIndex++) {
                    this.supportedTargetLanguages.push({
                        name: response2.data[languageIndex].toLowerCase(),
                        selected: false
                    });
                }

                // add supported deepl target languages
                for (let languageIndex = 0; languageIndex < response3.data.length; languageIndex++) {
                    this.supportedDeeplTargetLanguages.push({
                        name: response3.data[languageIndex].toLowerCase(),
                        selected: false
                    });
                }

                // add supported mymemory languages
                Object.keys(response5.data).forEach((languageName) => {
                    this.supportedMyMemoryLanguages.push({
                        name: languageName.toLowerCase(),
                        selected: false
                    });
                });
            }));
        },
        methods: {
            save() {
                this.saveResult = 'saving';
                axios.post('/dictionaries/update', this.dictionary).then((response) => {
                    if (response.status === 200) {
                        this.saveResult = 'success';
                        this.$emit('dictionary-saved');
                        setTimeout(this.close, 1000);
                    } else {
                        this.saveResult = 'error';
                    }
                }).catch((error) => {
                    this.saveResult = 'error';
                });
            },
            close() {
                this.updateValue(false);
            }
        }
    }
</script>
