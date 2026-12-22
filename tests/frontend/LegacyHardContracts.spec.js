// @vitest-environment node
import { afterEach, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Independent examples from accepted audit MQ-16 / MQ-11, not the scanner's rule tables.
const forbidden = [
    ['stepper-items', '<v-stepper-items />'],
    ['stepper-content', '<v-stepper-content />'],
    ['stepper-step', '<v-stepper-step />'],
    ['Pascal stepper', '<VStepperStep />'],
    ['snackbar value', '<v-snackbar :value="visible" />'],
    ['snackbar v-bind', '<v-snackbar v-bind:value="visible" />'],
    ['alert left', '<v-alert border="left" />'],
    ['alert right', '<v-alert border="right" />'],
    ['alert bound left', `<v-alert :border="'left'" />`],
    ['alert bound right', `<v-alert :border="'right'" />`],
    ['slider tick labels', '<v-slider tick-labels="Small,Large" />'],
    ['slider bound tick labels', '<v-slider :tick-labels="labels" />'],
    ['icon small', '<v-icon small />'],
    ['icon large', '<v-icon large />'],
    ['button small', '<v-btn small />'],
    ['button text', '<v-btn text />'],
    ['button plain', '<v-btn plain />'],
    ['chip small', '<v-chip small />'],
    ['icon left', '<v-icon left />'],
    ['icon right', '<v-icon right />'],
    ['badge left', '<v-badge left />'],
    ['badge overlap', '<v-badge overlap />'],
    ['list shaped', '<v-list shaped />'],
    ['card outlined', '<v-card outlined />'],
    ['card bound outlined', '<v-card :outlined="true" />'],
    ['drawer app', '<v-navigation-drawer app />'],
    ['date picker scrollable', '<v-date-picker scrollable />'],
];
const temporaryDirectories = [];
afterEach(() => {
    for (const directory of temporaryDirectories.splice(0)) fs.rmSync(directory, { recursive: true, force: true });
});

function fixture(source, filename = 'Example.vue') {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'legacy-hard-'));
    temporaryDirectories.push(directory);
    fs.mkdirSync(path.join(directory, 'resources/js'), { recursive: true });
    fs.mkdirSync(path.join(directory, 'app'));
    fs.mkdirSync(path.join(directory, 'scripts'));
    // Exercise the real shell entrypoint in an isolated repository-shaped tree.
    for (const script of ['check-legacy-hard.sh', 'check-legacy-hard.js', 'check-vuetify-props.js']) {
        fs.copyFileSync(path.join('scripts', script), path.join(directory, 'scripts', script));
    }
    fs.symlinkSync(path.resolve('node_modules'), path.join(directory, 'node_modules'), 'dir');
    fs.mkdirSync(path.dirname(path.join(directory, 'resources/js', filename)), { recursive: true });
    fs.writeFileSync(path.join(directory, 'resources/js', filename), source);
    return directory;
}

function run(directory) {
    return spawnSync('sh', ['scripts/check-legacy-hard.sh'], { cwd: directory, encoding: 'utf8' });
}

describe('hard migration gate: original audit contracts', () => {
    it.each(forbidden)('rejects %s independently through the shell command', (_name, template) => {
        const result = run(fixture(`<template>\n${template}\n</template>`));
        expect(result.status, result.stdout + result.stderr).toBe(1);
        expect(result.stdout).toContain('resources/js/Example.vue:');
        expect(result.stdout).toContain('Hard legacy check failed');
    });

    it.each(['page', 'currentPage', 'practiceMode', 'bookId', 'chapterId'])(
        'rejects undefined-only optional route parameter %s', (parameter) => {
            const result = run(fixture(`if (this.$route.params.${parameter} !== undefined) selectTab();`, 'route.js'));
            expect(result.status, result.stdout + result.stderr).toBe(1);
            expect(result.stdout).toContain('Undefined-only optional route parameter check');
            expect(result.stdout).toContain('resources/js/route.js:1');
        },
    );

    it.each(['Library/Library.vue', 'Review/Review.vue'])(
        'revokes the audited optional-route exception after editing %s', (component) => {
            const filename = `components/${component}`;
            const source = fs.readFileSync(path.join('resources/js', filename), 'utf8');
            const directory = fixture(source, filename);
            const original = run(directory);
            expect(original.status, original.stdout + original.stderr).toBe(0);
            // A whole-file exception must never silently bless later edits.
            fs.appendFileSync(path.join(directory, 'resources/js', filename), '\n<!-- mutation -->\n');
            const mutated = run(directory);
            expect(mutated.status, mutated.stdout + mutated.stderr).toBe(1);
            expect(mutated.stdout).toContain('Undefined-only optional route parameter check');
            expect(mutated.stdout).toContain(`resources/js/${filename}:`);
        },
    );

    it('accepts the Vuetify 3 replacements together', () => {
        const result = run(fixture(`<template>
<v-stepper><v-stepper-header><v-stepper-item value="1" /></v-stepper-header>
<v-stepper-window><v-stepper-window-item value="1" /></v-stepper-window></v-stepper>
<v-snackbar v-model="visible" location="top right" />
<v-alert border="start" /><v-alert border="end" />
<v-slider :ticks="labels" show-ticks="always" />
<v-icon size="small" start /><v-icon size="large" end />
<v-btn size="small" variant="text" /><v-btn variant="plain" />
<v-chip size="small" /><v-badge location="top start" />
<v-list rounded="shaped" /><v-card variant="outlined" />
<v-navigation-drawer /><v-date-picker />
</template>`));
        expect(result.status, result.stdout + result.stderr).toBe(0);
        expect(result.stdout).toContain('Hard legacy check passed');
    });

    it('accepts falsy-aware route handling and unrelated undefined checks', () => {
        const result = run(fixture(`
if (this.$route.params.page) selectTab();
const tab = tabIndexes[this.$route.params.page] ?? 0;
if (this.modelValue !== undefined) update();
`, 'route.js'));
        expect(result.status, result.stdout + result.stderr).toBe(0);
    });
});
