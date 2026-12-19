// @vitest-environment node
import { describe, expect, it } from 'vitest';
import * as sass from 'sass';
import path from 'node:path';

// The footer links on Home are touch targets; they must stay at least 24px tall (WCAG 2.2, 2.5.8).
describe('Home footer links', () => {
    const css = sass.compile(path.join(process.cwd(), 'resources/sass/Home/Home.scss')).css;

    function declarations(selector) {
        const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const blocks = [...css.matchAll(new RegExp(`(^|\\n)${escaped}\\s*\\{([^}]*)\\}`, 'g'))];

        return blocks.map((block) => block[2]).join('\n');
    }

    it('are inline-block boxes at least 24px tall, so no icon becomes a decorated flex item', () => {
        const rule = declarations('#about .footer-link-box a');

        expect(rule).toMatch(/display:\s*inline-block/);
        expect(rule).not.toMatch(/flex/);
        expect(Number(rule.match(/min-height:\s*(\d+)px/)?.[1])).toBeGreaterThanOrEqual(24);
        expect(Number(rule.match(/line-height:\s*(\d+)px/)?.[1])).toBeGreaterThanOrEqual(24);
    });
});
