<template>
    <v-dialog :model-value="dialogValue" @update:model-value="updateValue" persistent max-width="500px" content-class="edit-goal-dialog">
        <v-card class="rounded-lg">
            <v-card-title>
                <span class="text-h5">Edit daily {{ $props._name.toLowerCase() }} goal</span>
                <v-spacer></v-spacer>
                <v-btn icon class="compact-action-button" @click="close">
                    <v-icon>mdi-close</v-icon>
                </v-btn>
            </v-card-title>
                
            <v-card-text>
                <v-alert
                    class="rounded-lg"
                    color="primary"
                    type="info"
                    border="start"
                >
                    This setting will only affect today's and upcoming days' goal. Past days' goals will not be affected.
                </v-alert>

                <label class="font-weight-bold">Goal quantity</label>
                <v-text-field
                    v-model="goalQuantity"
                    class="mb-1"
                    type="number"
                    hide-details
                    variant="filled"
                    density="compact"
                    rounded
                    placeholder="Goal quantity"
                    @update:model-value="quantityChanged"
                />
            </v-card-text>

            <v-card-actions>
                <v-spacer></v-spacer>

                <v-btn rounded @click="close" variant="text">Cancel</v-btn>
                <v-btn 
                    rounded 
                    variant="flat"
                    color="primary" 
                    @click="save"
                    :disabled="saving"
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
        props: {
            modelValue: Boolean,
            _id: Number,
            _name: String,
            _goalQuantity: Number,
            _achievedQuantity: Number,
        },
        emits: ['update:modelValue'],
        data: function() {
            return {
                saving: false,
                goalQuantity: this.$props._goalQuantity
            };
        },
        mounted: function() {
        },
        methods: {
            quantityChanged() {
                if (this.goalQuantity == '' || this.goalQuantity < 0) {
                    this.goalQuantity = 0;
                }
            },
            save() {
                this.saving = true;

                axios.post('/goal/update', {
                    goalId: this.$props._id,
                    newGoalQuantity: this.goalQuantity
                }).then(() => {
                    this.saving = false;
                    this.$emit('save');
                    this.close();
                });
            },
            close() {
                this.updateValue(false);
            }
        }
    }
</script>
