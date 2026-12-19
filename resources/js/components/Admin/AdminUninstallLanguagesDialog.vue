    <template>
    <v-dialog :model-value="dialogValue" @update:model-value="updateValue" persistent max-width="500px" height="300px">
        <v-card class="rounded-lg" :loading="uninstalling">
            <v-card-title>
                <v-icon class="mr-2" color="error">mdi-delete</v-icon>
                <span class="text-h5">Uninstall languages</span>
                
                <v-spacer></v-spacer>
                <v-btn icon class="compact-action-button" @click="close" :disabled="uninstalling">
                    <v-icon>mdi-close</v-icon>
                </v-btn>
            </v-card-title>
            
            <v-card-text class="pt-4 pb-6">
                <!-- Install confirmation message -->
                <template v-if="!uninstalling && uninstallResult !== 'success'">
                    Do you want to uninstall every installable language?
                </template>

                <!-- Success message -->
                <v-alert
                    v-if="!uninstalling && uninstallResult === 'success'"
                    density="compact"
                    class="rounded-lg"
                    color="success"
                    type="success"
                    border="start"
                >
                    Languages has been successfully uninstalled.
                </v-alert>

                <!-- Error message -->
                <v-alert
                    v-if="!uninstalling && uninstallResult === 'error'"
                    density="compact"
                    class="rounded-lg mt-4"
                    color="error"
                    type="error"
                    border="start"
                >
                    An error has occurred while uninstalling the languages. Please wait a few seconds, and try again.
                </v-alert>

                <!-- Installation in progress message -->
                <template v-if="uninstalling">
                    Languages are being uninstalled, it can take several minutes...
                </template>
            </v-card-text>

            <v-card-actions>
                <v-spacer></v-spacer>
                
                <!-- Cancel button -->
                <v-btn rounded @click="close" :disabled="uninstalling" v-if="uninstallResult !== 'success'" variant="text">
                    Cancel
                </v-btn>
                
                <!-- Close button -->
                <v-btn rounded @click="close" :disabled="uninstalling" v-if="uninstallResult === 'success'" variant="text">
                    Close
                </v-btn>
                
                <!-- Install button -->
                <v-btn rounded variant="flat" color="error" @click="uninstall" :disabled="uninstalling" v-if="uninstallResult !== 'success'">
                    <v-icon class="mr-1">mdi-delete</v-icon>
                    Uninstall
                </v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>
</template>

<script>
    export default {
        props: {
            modelValue: Boolean
        },
        emits: ['update:modelValue'],
        data: function() {
            return {
                uninstallResult: '',
                uninstalling: false,
            };
        },
        watch: {
            modelValue: function() {
                this.uninstallResult = '';
                this.uninstalling = false;
            }
        },
        mounted: function() {
        },
        methods: {
            uninstall() {
                this.uninstalling = true;
                axios.delete('/languages/installed/delete').then((response) => {
                    this.uninstalling = false;
                    if (response.status === 200 || response.status === 202) {
                        this.uninstallResult = 'success';
                        window.location.href = "/admin/languages";
                    } else {
                        this.uninstallResult = 'error';
                    }
                }).catch((error) => {
                    this.uninstalling = false;
                    this.uninstallResult = 'error';
                });
            },
            close() {
                this.updateValue(false);
            }
        }
    }
</script>
