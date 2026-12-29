// @vitest-environment node
import { describe, expect, it } from 'vitest';
import path from 'node:path';
import postcss from 'postcss';
import * as sass from 'sass';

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

    it('R1 pins the actions cells with an opaque background and a left border', () => {
        expect(base.length).toBe(1);
        const rule = base[0];
        expect(rule.selectors.length).toBe(2);
        rule.selectors.forEach((selector) => expect(selector).toContain('.chapter-actions-column'));
        expect(decl(rule, 'right')).toBe('0');
        expect(decl(rule, 'background-color')).toBe('rgb(var(--v-theme-surface))');
        expect(decl(rule, 'border-left')).toContain('thin solid');
       
    });

    it('R2 paints the light theme in the foreground colour', () => {
        expect(light.length).toBe(1);
        light[0].selectors.forEach((selector) => expect(selector).toContain('.chapter-actions-column'));
        expect(decl(light[0], 'background-color')).toBe('rgb(var(--v-theme-foreground))');
    });

    it('R3 lets the first column wrap anywhere', () => {
        expect(wrap.length).toBe(1);
        expect(decl(wrap[0], 'overflow-wrap')).toBe('anywhere');
        expect(wrap[0].selectors.length).toBe(2);
        wrap[0].selectors.forEach((selector) => expect(selector).toContain(':first-child'));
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
