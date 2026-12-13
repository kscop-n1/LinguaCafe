<template>
    <v-dialog :model-value="dialogValue" @update:model-value="updateValue" persistent width="400px" height="500px">
        <v-card class="rounded-lg">
            <!-- Title -->
            <v-card-title>
                <v-icon class="mr-1">mdi-keyboard-outline</v-icon>Review hotkeys
                <v-spacer></v-spacer>
                <v-btn icon class="compact-action-button" @click="close">
                    <v-icon>mdi-close</v-icon>
                </v-btn>
            </v-card-title>
            
            <!-- hotkey info -->
            <v-card-text class="px-8">
                <div class="d-flex">
                    <span class="primary--text mr-6" style="width: 80px;">Enter</span><span>Reveal button</span>
                </div>
                
                <div class="d-flex">
                    <span class="primary--text mr-6" style="width: 80px;">.</span><span>I was correct button</span>
                </div>

                <div class="d-flex">
                    <span class="primary--text mr-6" style="width: 80px;">x</span><span>Again button</span>
                </div>

            </v-card-text>
            
            <!-- Close button -->
            <v-card-actions>
                <v-spacer></v-spacer>
                <v-btn rounded @click="close" variant="text">Close</v-btn>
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
            };
        },
        mounted: function() {
        },
        methods: {
            close() {
                this.updateValue(false);
            }
        }
    }
</script>
