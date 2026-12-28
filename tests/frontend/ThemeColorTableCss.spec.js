// @vitest-environment node
import { describe, expect, it } from 'vitest';
import path from 'node:path';
import postcss from 'postcss';
import * as sass from 'sass';

describe('narrow colour table rules', () => {
    const css = sass.compile(path.join(process.cwd(), 'resources/sass/UserSettings/UserSettings.scss')).css;
    const root = postcss.parse(css);
    const narrow = [];
    root.walkAtRules('media', (atRule) => {
        if (/max-width:\s*640px/.test(atRule.params)) {
            narrow.push(atRule);
        }
    });
    const declarations = {};
    narrow.forEach((atRule) => atRule.walkRules((rule) => {
        rule.walkDecls((decl) => {
            declarations[`${rule.selector} | ${decl.prop}`] = decl.value;
        });
    }));
    const widthOf = (n) => {
        const found = Object.entries(declarations).find(([key]) => key.includes(`td:nth-child(${n})`) && key.endsWith('| width'));
        return found ? parseFloat(found[1]) : NaN;
    };
    // Declarations of the rules that only reach the text styling table.
    const textStyling = (cell, prop) => {
        const found = Object.entries(declarations).filter(([key]) => key.includes('#text-user-settings .theme-color-table') && key.includes(cell) && key.endsWith(`| ${prop}`));
        return found.length === 1 ? found[0][1] : undefined;
    };
    const px = (value) => (value === undefined ? NaN : parseFloat(value));
    const sidePadding = (value) => {
        const parts = String(value).trim().split(/\s+/).map(parseFloat);
        return { left: parts[parts.length === 4 ? 3 : 1] ?? parts[0], right: parts[1] ?? parts[0] };
    };

    it('exists at 640px and every selector is scoped to the colour table class', () => {
        expect(narrow.length).toBe(1);
        const selectors = [];
        narrow[0].walkRules((rule) => rule.selectors.forEach((selector) => selectors.push(selector)));
        expect(selectors.length).toBeGreaterThan(0);
        selectors.forEach((selector) => expect(selector).toContain('.theme-color-table'));
    });

    it('keeps the four columns inside 300px with narrow cell padding', () => {
        const total = widthOf(2) + widthOf(3) + widthOf(4);
        expect(total).toBeLessThanOrEqual(300);
        expect(widthOf(3)).toBeLessThan(180);
        expect(Object.entries(declarations).some(([key, value]) => key.includes('th') && key.endsWith('| padding') && value === '0 4px')).toBe(true);
    });

    // At 390px the text styling wrapper is 290px wide. In the fallback font the
    // longest word, "transparency", needs a 93px Name column, and the widest
    // valid Hex, "#DDDDDD", needs 95px of Hex column with this field padding.
    it('keeps whole words in the text styling Name column and room for a whole Hex', () => {
        expect(textStyling('td:nth-child(1)', 'overflow-wrap')).toBe('normal');
        expect(px(textStyling('td:nth-child(3)', 'min-width'))).toBe(0);
        const fixed = px(textStyling('td:nth-child(2)', 'min-width')) + px(textStyling('td:nth-child(4)', 'min-width'));
        expect(fixed).toBeLessThanOrEqual(290 - 93 - 95);
        const field = sidePadding(textStyling('.v-field__input', 'padding-inline').replace(/^(\S+)$/, '0 $1'));
        const hexCell = sidePadding(textStyling('td:nth-child(3)', 'padding'));
        expect(78.3 + field.left + field.right + hexCell.left + hexCell.right).toBeLessThanOrEqual(95);
    });

    it('leaves the Reset button its full 48px and the slider ripple room in the text styling table', () => {
        expect(px(textStyling('td:nth-child(4)', 'min-width'))).toBeGreaterThanOrEqual(48);
        const reset = sidePadding(textStyling('td:nth-child(4)', 'padding'));
        expect(px(textStyling('td:nth-child(4)', 'width')) - reset.left - reset.right).toBeGreaterThanOrEqual(48);
        const slider = sidePadding(textStyling('td[colspan]', 'padding'));
        expect(slider.left).toBeGreaterThanOrEqual(8);
        expect(slider.right).toBeGreaterThanOrEqual(8);
    });
});
