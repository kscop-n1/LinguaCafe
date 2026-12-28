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
});

