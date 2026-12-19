import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import Goal from '../../resources/js/components/Home/Goal.vue';

// Vuetify 3 renders variant="plain" at opacity .62, which drops the label below 4.5:1 on the card.
function goalButtons(name) {
    const stubs = {};
    ['v-card', 'v-card-text', 'v-card-actions', 'v-card-title', 'v-spacer', 'v-progress-circular', 'v-icon', 'v-btn']
        .forEach((tag) => { stubs[tag] = { inheritAttrs: false, template: `<div class="${tag}" v-bind="$attrs"><slot /></div>` }; });

    const wrapper = mount(Goal, {
        props: { id: 1, name, goalQuantity: 10, todaysAchievedQuantity: 3, color: 'primary', percentage: 30 },
        global: { stubs },
    });

    return wrapper.findAll('.v-btn[to]').map((button) => ({ text: button.text(), variant: button.attributes('variant') }));
}

describe('Home goal buttons', () => {
    it.each([['Reviews', 'Start review'], ['Reading', 'Library'], ['New words', 'Library']])(
        '%s goal renders its "%s" button with the full-opacity text variant',
        (name, label) => {
            expect(goalButtons(name)).toEqual([{ text: label, variant: 'text' }]);
        },
    );
});
