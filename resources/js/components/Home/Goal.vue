<template>
    <v-card variant="outlined" class="goal d-flex flex-column rounded-lg mb-4">
        <v-card-title>
            {{ $props.name }}
            <v-spacer></v-spacer>
            
            <v-btn 
                v-if="$props.name !== 'Reviews'"
                icon 
                @click="edit"
            >
                <v-icon>mdi-pencil</v-icon>
            </v-btn>
            <v-btn v-else icon class="goal-title-placeholder" aria-hidden="true" tabindex="-1">
                <v-icon>mdi-pencil</v-icon>
            </v-btn>
        </v-card-title>
        <v-card-text class="goal-body d-flex flex-column align-center">
            <v-progress-circular
                :size="progressCircleSize"
                :width="progressCircleWidth"
                :model-value="percentage"
                :rotate="270"
                :color="color"
                class="mb-5"
            >{{ todaysAchievedQuantity }} / {{ goalQuantity }}</v-progress-circular>
            
            <div class="goal-description" v-if="name == 'Reading'">
                Read {{ goalQuantity }} words from any imported text.
            </div>

            <div class="goal-description" v-if="name == 'Reviews'">
                Review {{ goalQuantity }} flashcards which are due today. 
            </div>

            <div class="goal-description" v-if="name == 'New words'">
                Highlight and save {{ goalQuantity }} new words for review.
            </div>
        </v-card-text>
        <v-card-actions class="goal-actions">
            <v-spacer></v-spacer> 
            <v-btn variant="plain" to="/review/false/-1/-1" v-if="name == 'Reviews'">Start review</v-btn>
            <v-btn variant="plain" to="/books" v-if="name == 'Reading' || name == 'New words'">Library</v-btn>
        </v-card-actions>
    </v-card>
</template>

<script>
    export default {
        data: function() {
            return {
                progressCircleSize: window.innerWidth <= 545 ? 200 : 180,
                progressCircleWidth: window.innerWidth <= 545 ? 22 : 20,
                titles: {
                    'review': 'Review',
                    'read_words': 'Reading',
                    'learn_words': 'New words',
                }
            }
        },
        props: {
            id: Number,
            name: String,
            goalQuantity: Number,
            todaysAchievedQuantity: Number,
            color: String,
            percentage: Number
        },
        mounted() {
        },
        methods: {
            edit() {
                this.$emit('edit', {
                    id: this.$props.id,
                    name: this.$props.name,
                    goalQuantity: this.$props.goalQuantity,
                    achievedQuantity: this.$props.todaysAchievedQuantity
                });
            }
        }
    }
</script>
