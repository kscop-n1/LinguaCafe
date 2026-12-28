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

    // Declarations of the rules both tables share (no #text-user-settings in the selector).
    const shared = (cell, prop) => {
        const found = Object.entries(declarations).filter(([key]) => !key.includes('#text-user-settings') && key.includes(cell) && key.endsWith(`| ${prop}`));
        return found.length === 1 ? found[0][1] : undefined;
    };
    const cellPadding = () => sidePadding(Object.entries(declarations).find(([key]) => !key.includes('#text-user-settings') && !key.includes('nth-child') && key.includes(' td') && key.endsWith('| padding'))[1]);

    // At 390px the page container (16px), the text card's phone padding (px-4,
    // 16px) and three 1px borders leave the text styling table 322px. In the
    // fallback font the longest Name word, "transparency", is 81px and the widest
    // valid Hex, "#DDDDDD", is 78.3px.
    it('keeps whole words in the text styling Name column and room for a whole Hex', () => {
        expect(textStyling('td:nth-child(1)', 'overflow-wrap')).toBe('normal');
        expect(px(textStyling('td:nth-child(3)', 'min-width'))).toBe(0);
        const cell = cellPadding();
        const name = px(shared('td:nth-child(1)', 'padding-left')) + 81 + cell.right;
        const color = Math.max(widthOf(2), 48 + cell.left + cell.right);
        const reset = Math.max(widthOf(4), 48 + cell.left + cell.right);
        const field = 322 - name - color - reset - cell.left - cell.right;
        const inset = sidePadding(textStyling('.v-field__input', 'padding-inline').replace(/^(\S+)$/, '0 $1'));
        expect(field - inset.left - inset.right).toBeGreaterThanOrEqual(78.3);
    });

    // The text styling table keeps the main table's phone insets: Reset 4px from
    // the table edge and 8px from the Hex field, the swatch 8px from the Hex field.
    it('gives the text styling table the same Color and Reset cells as the main table', () => {
        ['td:nth-child(2)', 'td:nth-child(4)'].forEach((cell) => {
            ['padding', 'padding-left', 'padding-right', 'width', 'min-width'].forEach((prop) => {
                expect(textStyling(cell, prop), `${cell} ${prop}`).toBeUndefined();
            });
        });
        expect(textStyling('td:nth-child(3)', 'padding')).toBeUndefined();
        expect(textStyling('td:nth-child(1)', 'padding-left')).toBeUndefined();
        const cell = cellPadding();
        expect(cell.right).toBeGreaterThanOrEqual(4);
        expect(cell.left + cell.right).toBeGreaterThanOrEqual(8);
        expect(Math.max(widthOf(4), 48 + cell.left + cell.right) - cell.left - cell.right).toBeGreaterThanOrEqual(48);
    });

    it('leaves the slider ripple room in the text styling table', () => {
        const slider = sidePadding(textStyling('td[colspan]', 'padding'));
        expect(slider.left).toBeGreaterThanOrEqual(8);
        expect(slider.right).toBeGreaterThanOrEqual(8);
    });

    it('keeps overflow-wrap anywhere on the main table names only as the fallback for the <wbr> breaks', () => {
        expect(shared('td:nth-child(1)', 'overflow-wrap')).toBe('anywhere');
    });
});
