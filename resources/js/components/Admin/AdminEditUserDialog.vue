<template>
    <v-dialog :model-value="dialogValue" @update:model-value="updateValue" persistent max-width="600px">
        <v-card class="rounded-lg app-dialog-card">
            <v-card-title>
                <!-- Add user title-->
                <template v-if="userId == -1">
                    <v-icon class="mr-2" >mdi-account-plus</v-icon>
                    <span class="text-h5">Add user</span>
                </template>

                <!-- Edit user title-->
                <template v-if="userId !== -1">
                    <v-icon class="mr-2" >mdi-account-edit</v-icon>
                    <span class="text-h5">Edit user</span>
                </template>

                <!-- Close button -->
                <v-spacer />
                <v-btn icon class="compact-action-button" @click="close">
                    <v-icon>mdi-close</v-icon>
                </v-btn>
            </v-card-title>
            
            <!-- User form -->
            <v-card-text class="pt-4 pb-6">
                <v-form v-model="isFormValid" ref="userForm">
                    <!-- Name -->
                    <label class="font-weight-bold">Name</label>
                    <v-text-field 
                        v-model="name"
                        variant="filled"
                        density="compact"
                        rounded
                        placeholder="Name"
                        maxlength="64"
                        :rules="[rules.nameLength]"
                        :disabled="saving"
                        @keyup.enter="save"
                    ></v-text-field>
                    
                    <!-- E-mail -->
                    <label class="font-weight-bold">E-mail address</label>
                    <v-text-field
                        v-model="email"
                        variant="filled"
                        density="compact"
                        rounded
                        placeholder="E-mail address"
                        maxlength="64"
                        :rules="[rules.email]"
                        :disabled="saving"
                        @keyup.enter="save"
                    ></v-text-field>

                    <template v-if="userId == -1">
                        <!-- Password -->
                        <label class="font-weight-bold">Password</label>
                        <v-text-field
                            v-model="password"
                            type="password"
                            variant="filled"
                            density="compact"
                            rounded
                            placeholder="Password"
                            maxlength="32"
                            style="overflow: hidden;"
                            :rules="[rules.password]"
                            :disabled="saving"
                            @keyup.enter="save"
                        ></v-text-field>

                        <!-- Password confirmation -->
                        <label class="font-weight-bold">Confirm password</label>
                        <v-text-field
                            v-model="passwordConfirmation"
                            type="password"
                            variant="filled"
                            density="compact"
                            rounded
                            placeholder="Confirm password"
                            maxlength="32"
                            :rules="[rules.passwordMatch]"
                            :disabled="saving"
                            @keyup.enter="save"
                        ></v-text-field>
                    </template>

                    <!-- Admin -->
                    <label class="font-weight-bold">Admin</label>
                    <v-switch
                        v-model="isAdmin"
                        hide-details
                        class="mt-0"
                        color="primary"
                        label="Admin"
                        :disabled="saving || $props.adminLock"
                    ></v-switch>

                    <v-alert
                        v-if="$props._isCurrentUser && !isAdmin"
                        class="rounded-lg mt-4 mb-0"
                        color="error"
                        type="error"
                        border="start"
                    >
                        This is your current user, and this action will remove your own admin rights.
                    </v-alert>

                    <v-alert
                        v-if="errorMessage !== '' && errorMessage !== 'success'"
                        class="rounded-lg mt-4 mb-0"
                        color="error"
                        type="error"
                        border="start"
                    >
                        <div v-html="errorMessage"></div>
                    </v-alert>
                </v-form>
            </v-card-text>
            
            <v-card-actions>
                <v-spacer></v-spacer>
                <v-btn rounded @click="close" variant="text">Cancel</v-btn>

                <!-- Save button -->
                <v-btn 
                    rounded 
                    variant="flat"
                    color="primary" 
                    @click="save"
                    :disabled="!isFormValid || saving"
                    :loading="saving"
                >
                    <template v-if="userId == -1">Add user</template>
                    <template v-if="userId !== -1">Save</template>
                </v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>
</template>

<script>
    export default {
        props: {
            modelValue: Boolean,
            _userId: {
                type: Number,
                default: -1
            },
            _isCurrentUser: {
                type: Boolean,
                default: false
            },
            _name: {
                type: String,
                default: ''
            },
            _email: {
                type: String,
                default: ''
            },
            _isAdmin: {
                type: Number,
                default: false
            },
            adminLock: {
                type: Boolean,
                default: false
            },
        },
        emits: ['update:modelValue'],
        data: function() {
            return {
                isFormValid: false,
                errorMessage: '',
                saving: false,
                userId: this.$props._userId,
                name: this.$props._name,
                email: this.$props._email,
                password: '',
                passwordConfirmation: '',
                isAdmin: Boolean(this.$props._isAdmin),

                rules: {
                    nameLength: value => {
                        if (value.length < 2 || value.length > 64) {
                            return 'Name must be between 2 and 64 characters.';
                        }

                        return true;
                    },
                    password: value => {
                        if (value.length < 8 || value.length > 32) {
                            return 'Password must be between 8 and 32 characters.';
                        }
                        
                        return true;
                    },
                    passwordMatch: value => {
                        return value == this.password || 'Password confirmation does not match the password.';
                    },
                    email: value => {
                        const pattern = /^(([^<>()[\]\\.,;:\s@"]+(\.[^<>()[\]\\.,;:\s@"]+)*)|(".+"))@((\[[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}])|(([a-zA-Z\-0-9]+\.)+[a-zA-Z]{2,}))$/;
                        return pattern.test(value) || 'Invalid e-mail.';
                    },
                },
            };
        },
        mounted: function() {
        },
        methods: {
            async save() {
                // The keyboard path refuses what the disabled Save button refuses.
                const form = this.$refs.userForm;
                if (!form || this.saving) {
                    return;
                }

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

                let data = {
                    userId: this.userId,
                    name: this.name,
                    email: this.email,
                    isAdmin: this.isAdmin
                };

                var url = '/users/update';
                if (this.userId === -1) {
                    data.password = this.password;
                    data.password_confirmation = this.passwordConfirmation;
                    url = '/users/create';
                }

                axios.post(url, data).then((response) => {
                    if (response.status !== 200) {
                        return;
                    }

                    this.saving = false;
                    this.errorMessage = 'success';
                    this.$emit('user-saved');
                }).catch((error) => {
                    this.saving = false;
                    this.errorMessage = '';

                    // add all error messages to the save result
                    if (error.response.data.errors === undefined) {
                        this.errorMessage = error.response.data.message;
                    } else {
                        var index = 0;
                        for (const [key, value] of Object.entries(error.response.data.errors)) {
                            if (index) {
                                this.errorMessage += '<br>';
                            }

                            this.errorMessage += value.join('<br>');

                            index ++;
                        }
                    }
                });
            },
            close() {
                this.updateValue(false);
            }
        }
    }
</script>
