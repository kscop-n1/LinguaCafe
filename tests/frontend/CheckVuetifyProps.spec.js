// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { IGNORED_PROPS, scanSource, scanDirectory } = require('../../scripts/check-vuetify-props.js');

const scan = (template) => scanSource(`<template>\n${template}\n</template>`, 'Example.vue');
const messages = (template) => scan(template).map((finding) => finding.message);

describe('check-vuetify-props', () => {
    it('reports every Vuetify 2 only prop in its table, one finding per element', () => {
        let checked = 0;

        for (const [tag, props] of Object.entries(IGNORED_PROPS)) {
            for (const prop of props) {
                // static form and bound form
                expect(messages(`<${tag} ${prop}></${tag}>`), `${tag} ${prop}`).toEqual([`<${tag} ${prop}>`]);
                expect(messages(`<${tag} :${prop}="value"></${tag}>`), `${tag} :${prop}`).toEqual([`<${tag} ${prop}>`]);
                checked += 2;
            }
        }

        expect(checked).toBeGreaterThan(300);
    });

    it('reports the camelCase and PascalCase spellings', () => {
        expect(messages('<VBtn small></VBtn>')).toEqual(['<v-btn small>']);
        expect(messages('<v-treeview :showCurrent="false"></v-treeview>')).toEqual([]);
        expect(messages('<v-date-picker :showCurrent="false"></v-date-picker>')).toEqual(['<v-date-picker show-current>']);
    });

    it('reports the line of the attribute, not of the element', () => {
        const findings = scanSource('<template>\n<v-btn\n  class="a"\n  small\n></v-btn>\n</template>', 'Example.vue');

        expect(findings).toEqual([{ file: 'Example.vue', line: 4, message: '<v-btn small>' }]);
    });

    it('accepts the Vuetify 3 forms of the props that changed', () => {
        expect(scan('<v-icon size="small">mdi-plus</v-icon>')).toEqual([]);
        expect(scan('<v-icon size="36" start>mdi-plus</v-icon>')).toEqual([]);
        expect(scan('<v-btn size="small" variant="text" tile>x</v-btn>')).toEqual([]);
        expect(scan('<v-chip size="small">x</v-chip>')).toEqual([]);
        expect(scan('<v-list rounded="shaped"></v-list>')).toEqual([]);
        expect(scan('<v-badge location="top start"></v-badge>')).toEqual([]);
        expect(scan('<v-card variant="outlined"></v-card>')).toEqual([]);
        expect(scan('<v-textarea rows="4"></v-textarea>')).toEqual([]);
        expect(scan('<v-file-input label="Choose"></v-file-input>')).toEqual([]);
        expect(scan('<v-progress-linear bg-opacity="1"></v-progress-linear>')).toEqual([]);
        expect(scan('<v-slider :ticks="{ 0: \'A\', 5: \'B\' }" show-ticks="always" :tick-size="0"></v-slider>')).toEqual([]);
    });

    it('checks the v-alert border value, not the prop name', () => {
        for (const value of ['start', 'end', 'top', 'bottom']) {
            expect(scan(`<v-alert border="${value}"></v-alert>`), value).toEqual([]);
        }

        expect(scan('<v-alert border></v-alert>')).toEqual([]);
        expect(scan('<v-alert :border="position"></v-alert>')).toEqual([]);
        expect(messages('<v-alert border="left"></v-alert>')).toEqual(['<v-alert border="left">']);
        expect(messages('<v-alert border="right"></v-alert>')).toEqual(['<v-alert border="right">']);
        expect(messages('<v-alert :border="\'left\'"></v-alert>')).toEqual(['<v-alert border="left">']);
    });

    it('reports the bare boolean text prop but accepts text as content', () => {
        for (const tag of ['v-btn', 'v-alert', 'v-snackbar']) {
            expect(messages(`<${tag} text></${tag}>`), tag).toEqual([`<${tag} text>`]);
            expect(messages(`<${tag} :text="true"></${tag}>`), tag).toEqual([`<${tag} text>`]);
            expect(scan(`<${tag} text="Saved"></${tag}>`), tag).toEqual([]);
            expect(scan(`<${tag} :text="message"></${tag}>`), tag).toEqual([]);
        }

        expect(scan('<v-btn variant="text"></v-btn>')).toEqual([]);
    });

    it('reports removed tags and Vuetify 2 activator slots', () => {
        expect(messages('<v-list-item-content></v-list-item-content>')).toEqual(['removed tag <v-list-item-content>']);
        expect(messages('<v-menu><template v-slot:activator="{ on, attrs }"><v-btn v-on="on" v-bind="attrs"></v-btn></template></v-menu>')).toHaveLength(2);
        expect(scan('<v-menu><template v-slot:activator="{ props }"><v-btn v-bind="props"></v-btn></template></v-menu>')).toEqual([]);
    });

    it('finds nothing in the application templates', () => {
        expect(scanDirectory(path.join(process.cwd(), 'resources/js'))).toEqual([]);
    });

    describe('command line', () => {
        const run = (directory) => spawnSync(process.execPath, ['scripts/check-vuetify-props.js', directory], { encoding: 'utf8' });
        const withFile = (content, callback) => {
            const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'vuetify-props-'));
            try {
                fs.writeFileSync(path.join(directory, 'Example.vue'), content);
                callback(directory);
            } finally {
                fs.rmSync(directory, { recursive: true, force: true });
            }
        };

        it('exits 1 and names file and line when a Vuetify 2 prop is left', () => {
            withFile('<template>\n  <v-alert border="left">x</v-alert>\n</template>\n', (directory) => {
                const result = run(directory);

                expect(result.status).toBe(1);
                expect(result.stderr).toContain('Example.vue:2  <v-alert border="left">');
                expect(fs.readdirSync(directory)).toEqual(['Example.vue']);
            });
        });

        it('exits 0 for a clean template', () => {
            withFile('<template>\n  <v-alert border="start">x</v-alert>\n</template>\n', (directory) => {
                expect(run(directory).status).toBe(0);
            });
        });
    });
});
