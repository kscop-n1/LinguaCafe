// @vitest-environment node
import { parse } from '@vue/compiler-sfc';
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();

// Vuetify 3 already scales an icon inside a small v-btn or v-chip, so size="small" on the icon scales it twice
// (measured: 12.9px, base 18px). Icons of the Chapters toggles and read chips keep an explicit 18px size.
function iconsInSmallControls(file) {
    const source = fs.readFileSync(path.join(root, file), 'utf8');
    const found = [];

    (function visit(node, inSmallControl) {
        if (node.type === 1 || node.type === 0) {
            const control = node.tag === 'v-btn' || node.tag === 'v-chip';
            const small = control && node.props.some((prop) => prop.name === 'size' && prop.value && prop.value.content === 'small');
            if (node.tag === 'v-icon' && inSmallControl) {
                const size = node.props.find((prop) => prop.name === 'size');
                found.push({ text: node.children.map((child) => child.content).join(''), size: size && size.value ? size.value.content : undefined });
            }
            (node.children || []).forEach((child) => visit(child, inSmallControl || small));
        }
        (node.branches || []).forEach((branch) => visit(branch, inSmallControl));
    })(parse(source, { filename: file }).descriptor.template.ast, false);

    return found;
}

describe('icons inside small buttons and chips', () => {
    for (const [file, count] of [
        ['resources/js/components/Library/Book.vue', 2],
        ['resources/js/components/Library/BookChapters.vue', 2],
    ]) {
        it(`${file} has ${count} such icons, each with an explicit size of at least 16px`, () => {
            const icons = iconsInSmallControls(file);

            expect(icons.map((icon) => icon.text)).toHaveLength(count);
            for (const icon of icons) {
                expect(Number(icon.size), `${icon.text} size ${icon.size}`).toBeGreaterThanOrEqual(16);
            }
        });
    }
});
