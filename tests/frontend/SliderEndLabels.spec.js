// @vitest-environment node
import { parse } from '@vue/compiler-sfc';
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();

// every <v-slider> of a settings dialog, with its static or bound props by kebab-case name
function sliders(file) {
    const source = fs.readFileSync(path.join(root, file), 'utf8');
    const found = [];

    (function visit(node) {
        if (node.type === 1 && node.tag === 'v-slider') {
            const props = {};
            for (const prop of node.props) {
                const name = prop.type === 6 ? prop.name : prop.arg && prop.arg.content;
                props[name] = prop.type === 6 ? (prop.value ? prop.value.content : '') : prop.exp.content;
            }
            found.push(props);
        }
        (node.children || []).forEach(visit);
        (node.branches || []).forEach(visit);
    })(parse(source, { filename: file }).descriptor.template.ast);

    return found;
}

describe('slider end labels', () => {
    for (const [file, count] of [
        ['resources/js/components/TextReader/TextReaderSettings.vue', 6],
        ['resources/js/components/Review/ReviewSettings.vue', 3],
    ]) {
        it(`${file} labels the minimum and the maximum of each of its ${count} sliders`, () => {
            const found = sliders(file);
            expect(found).toHaveLength(count);

            for (const slider of found) {
                const ticks = new Function(`return (${slider.ticks})`)();
                const min = Number(slider.min ?? 0);
                const max = Number(slider.max);

                // Vuetify 3 draws a label only for a value in :ticks and only with show-ticks="always"
                expect(Object.keys(ticks).map(Number).sort((a, b) => a - b), slider.ticks).toEqual([min, max]);
                expect(Object.values(ticks).every((label) => String(label).length > 0), slider.ticks).toBe(true);
                expect(slider['show-ticks']).toBe('always');
                expect(slider['tick-labels']).toBeUndefined();

                // A thumb taller than 20px reaches over the end labels when the value sits at an end (measured with 38px: the
                // thumb covered '200ms' at 390-768px), so every settings slider keeps the 20px thumb the reader settings use.
                expect(Number(slider['thumb-size']), `${slider.ticks} thumb-size`).toBeLessThanOrEqual(20);
            }
        });
    }
});
