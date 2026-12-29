// @vitest-environment node
import { describe, expect, it } from 'vitest';
import path from 'node:path';
import postcss from 'postcss';
import * as sass from 'sass';

const PREFIX = '.book-chapters .book-chapters-table.v-table > .v-table__wrapper > table';
const LIGHT_PREFIX = '.book-chapters .book-chapters-table.v-theme--light.v-table > .v-table__wrapper > table';
const normalize = (selector) => selector.replace(/\s+/g, ' ').trim();

describe('chapter table actions column rules', () => {
    const css = sass.compile(path.join(process.cwd(), 'resources/sass/Library/BookChapters.scss')).css;
    const root = postcss.parse(css);
    const blocks = [];
    root.walkAtRules('media', (atRule) => {
        if (atRule.params.includes('1099.98px')) {
            blocks.push(atRule);
        }
    });
    const rules = [];
    blocks.forEach((block) => block.walkRules((rule) => rules.push(rule)));
    const decl = (rule, prop) => {
        let value;
        rule.walkDecls(prop, (d) => { value = d.value; });
        return value;
    };
    const decls = (rule) => {
        const list = [];
        rule.walkDecls((d) => list.push([d.prop, d.value]));
        return list;
    };
    const selectors = (rule) => rule.selectors.map(normalize);
    const light = rules.filter((rule) => rule.selector.includes('.v-theme--light'));
    const wrap = rules.filter((rule) => decl(rule, 'overflow-wrap') !== undefined);
    const base = rules.filter((rule) => !rule.selector.includes('.v-theme--light') && decl(rule, 'position') === 'sticky');

    it('has exactly one max-width 1099.98px block and scopes every selector to the chapter table', () => {
        expect(blocks.length).toBe(1);
        expect(blocks[0].params).toBe('(max-width: 1099.98px)');
        expect(rules.length).toBe(3);
        rules.forEach((rule) => rule.selectors.forEach((selector) => {
            expect(selector).toContain('.book-chapters-table');
            expect(selector).not.toContain(':last-child');
        }));
    });

    it('R1 pins the Actions header cell and every Actions row cell', () => {
        expect(base.length).toBe(1);
        expect(selectors(base[0])).toEqual([
            `${PREFIX} > thead > tr > th.chapter-actions-column`,
            `${PREFIX} > tbody > tr > td.chapter-actions-column`,
        ]);
    });

    it('R1 is sticky at the right edge, above the scrolled cells, opaque and with a left border', () => {
        expect(decls(base[0])).toEqual([
            ['position', 'sticky'],
            ['right', '0'],
            ['z-index', '1'],
            ['background-color', 'rgb(var(--v-theme-surface))'],
            ['border-left', 'thin solid rgba(var(--v-border-color), var(--v-border-opacity))'],
        ]);
    });

    it('R2 paints the light theme Actions header and row cells in the foreground colour', () => {
        expect(light.length).toBe(1);
        expect(selectors(light[0])).toEqual([
            `${LIGHT_PREFIX} > thead > tr > th.chapter-actions-column`,
            `${LIGHT_PREFIX} > tbody > tr > td.chapter-actions-column`,
        ]);
        expect(decls(light[0])).toEqual([
            ['background-color', 'rgb(var(--v-theme-foreground))'],
        ]);
    });

    it('R3 lets the first header cell and the first row cell wrap anywhere', () => {
        expect(wrap.length).toBe(1);
        expect(selectors(wrap[0])).toEqual([
            `${PREFIX} > thead > tr > th:first-child`,
            `${PREFIX} > tbody > tr > td:first-child`,
        ]);
        expect(decls(wrap[0])).toEqual([
            ['overflow-wrap', 'anywhere'],
        ]);
    });

    it('adds no sticky or overflow-wrap rule outside the media block', () => {
        let outside = 0;
        root.walkDecls((d) => {
            if ((d.prop === 'position' && d.value === 'sticky') || d.prop === 'overflow-wrap') {
                let parent = d.parent;
                let inside = false;
                while (parent) {
                    if (parent.type === 'atrule' && parent.name === 'media' && parent.params.includes('1099.98px')) inside = true;
                    parent = parent.parent;
                }
                if (!inside) outside += 1;
            }
        });
        expect(outside).toBe(0);
    });
});
