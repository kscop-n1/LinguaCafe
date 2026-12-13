<template>
    <v-dialog :model-value="dialogValue" @update:model-value="updateValue" persistent max-width="500px" height="300px" :loading="loading">
        <v-card class="rounded-lg">
            <v-card-title>
                <v-icon class="mr-2">mdi-logout</v-icon>
                <span class="text-h5">Logout</span>
                <v-spacer></v-spacer>
                <v-btn icon class="compact-action-button" @click="close">
                    <v-icon>mdi-close</v-icon>
                </v-btn>
            </v-card-title>
            <v-card-text class="pt-4 pb-6">
                Do you want to logout?
            </v-card-text>
            <v-card-actions>
                <v-spacer></v-spacer>
                <v-btn rounded @click="close" variant="text">Cancel</v-btn>
                <v-btn rounded @click="logout" variant="text"><v-icon class="mr-1">mdi-logout</v-icon>Logout</v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>
</template>

<script>
    export default {
        props: {
            modelValue: Boolean,
        },
        emits: ['update:modelValue'],
        data: function() {
            return {
                loading: false,
            };
        },
        mounted: function() {
        },
        methods: {
            logout() {
                this.loading = true;
                axios.post('/logout').then((response) => {
                    window.location.href = "/";
                })
            },
            close() {
                this.updateValue(false);
            }
        }
    }
</script>
