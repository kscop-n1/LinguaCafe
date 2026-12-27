// @vitest-environment node
import { describe, expect, it } from 'vitest';
import * as sass from 'sass';
import postcss from 'postcss';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// Vuetify 3 reads a scrolling <body> as a scroll parent of every menu and select. On a scrolled
// page it then clamps the menu to a box that moved up with the scroll, so the menu opens above
// the window. The <html> element has to own the page scroll instead; that also keeps Vuetify's
// dialog scroll lock (html.v-overlay-scroll-blocked) working. While that lock holds, the root keeps
// its scrollbar gutter (`overflow-y: scroll`): Vuetify pads only non-root elements for the missing
// scrollbar, so an `auto` root would shift the page sideways by the scrollbar width.
//
// jsdom ignores the `overflow` shorthand, so `body { overflow: auto }` would read as `visible`
// there and the guard would pass on the broken base. This reads the compiled stylesheet instead.
const appScss = path.join(process.cwd(), 'resources/sass/app.scss');
const source = fs.readFileSync(appScss, 'utf8');

const compile = (scss) => sass.compileString(scss, {
    url: pathToFileURL(appScss),
    loadPaths: [path.dirname(appScss)],
}).css;

// Vuetify's dialog scroll lock class
const BLOCKED = '.v-overlay-scroll-blocked';

// a selector whose last compound is exactly the element (class, attribute or pseudo suffixes count)
const targetOf = (selector) => {
    const last = selector.trim().split(/\s*[\s>+~]\s*/).pop();
    const match = last.match(/^(html|body|(?:div)?#app)(?:[.:[#].*)?$/);
    return match ? match[1].replace('div#app', '#app') : null;
};

// every declaration of vertical overflow on html, body or #app, in source order, media queries included
function verticalOverflow(css) {
    const found = [];
    postcss.parse(css).walkDecls(/^overflow(-y)?$/, (decl) => {
        const { important } = decl;
        const values = decl.value.replace(/\s*!important$/, '').trim().split(/\s+/);
        const y = decl.prop === 'overflow-y' ? values[0] : (values[1] ?? values[0]);
        decl.parent.selectors?.forEach((selector) => {
            const target = targetOf(selector);
            if (target) {
                const blocked = target === 'html' && selector.includes(BLOCKED);
                found.push({ target, selector: selector.trim(), y, prop: decl.prop, important, blocked });
            }
        });
    });
    return found;
}

// the problems the compiled stylesheet has with root-owned scrolling
function problems(css) {
    const found = verticalOverflow(css);
    const result = [];

    found
        .filter((rule) => rule.target !== 'html' && rule.y !== 'visible')
        .forEach((rule) => result.push(`${rule.selector} sets overflow-y: ${rule.y}`));

    const html = found.filter((rule) => rule.target === 'html' && !rule.blocked);
    const last = html[html.length - 1];
    if (!last || !['auto', 'scroll'].includes(last.y)) {
        result.push(`html does not end with a scrolling overflow-y (last: ${last ? last.y : 'none'})`);
    }

    // the locked root: html.v-overlay-scroll-blocked is more specific than html, so it wins unless
    // a plain html rule is !important
    const lockedRules = found.filter((rule) => rule.blocked);
    const locked = lockedRules[lockedRules.length - 1];
    if (!locked || locked.y !== 'scroll') {
        result.push(`html${BLOCKED} does not keep its scrollbar gutter (last: ${locked ? locked.y : 'none'})`);
    } else if (last && last.important) {
        result.push(`${last.selector} sets overflow-y: ${last.y} !important over html${BLOCKED}`);
    }

    return result;
}

describe('root-owned page scroll', () => {
    const css = compile(source);

    it('gives the scroll to html and keeps body and #app from scrolling', () => {
        expect(problems(css)).toEqual([]);
    });

    it('reads the shared visible block, the html scroller and the locked gutter after it', () => {
        const found = verticalOverflow(css);

        // the shared `html, body, div#app` block still sets visible on all three
        expect(found.filter((rule) => rule.y === 'visible').map((rule) => rule.target).sort())
            .toEqual(['#app', 'body', 'html']);
        expect(found.filter((rule) => rule.target === 'html').map((rule) => [rule.selector, rule.y])).toEqual([
            ['html', 'visible'],
            ['html', 'auto'],
            [`html${BLOCKED}`, 'scroll'],
        ]);
    });

    // each mutation of the source must trip the guard, alone
    const htmlRule = /\nhtml \{\n\s*overflow-y: auto;\n\}\n/;
    const lockedRule = /\nhtml\.v-overlay-scroll-blocked \{\n\s*overflow-y: scroll;\n\}\n/;
    const mutations = {
        'body scrolls again with the shorthand': (scss) => scss.replace(
            htmlRule,
            '\nhtml {\n    overflow-y: auto;\n}\n\nbody {\n    overflow: auto;\n}\n',
        ),
        'body scrolls again with the longhand': (scss) => `${scss}\nbody { overflow-y: auto; }\n`,
        'body scrolls inside a media query': (scss) => `${scss}\n@media (max-width: 959px) { body { overflow: auto; } }\n`,
        'body scrolls with a pseudo selector': (scss) => `${scss}\nbody:not(.x) { overflow: hidden auto; }\n`,
        '#app scrolls': (scss) => `${scss}\ndiv#app { overflow-y: auto; }\n`,
        'html loses its scroller': (scss) => scss.replace(htmlRule, '\n'),
        'html is hidden again inside a media query': (scss) => `${scss}\n@media (max-width: 959px) { html { overflow-y: hidden; } }\n`,
        'the locked root loses its gutter rule': (scss) => scss.replace(lockedRule, '\n'),
        'the locked root gutter becomes auto': (scss) => scss.replace(
            lockedRule,
            '\nhtml.v-overlay-scroll-blocked {\n    overflow-y: auto;\n}\n',
        ),
        'a later rule hides the locked root': (scss) => `${scss}\nhtml.v-overlay-scroll-blocked { overflow: hidden; }\n`,
        'a plain html scroller is forced over the lock': (scss) => `${scss}\nhtml { overflow-y: auto !important; }\n`,
    };

    Object.entries(mutations).forEach(([name, mutate]) => {
        it(`fails when ${name}`, () => {
            const mutated = mutate(source);

            expect(mutated).not.toBe(source);
            expect(problems(compile(mutated)).length).toBeGreaterThan(0);
        });
    });
});
