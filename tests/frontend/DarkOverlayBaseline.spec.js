import { config, flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';
import * as directives from 'vuetify/directives';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import AdminEditFontTypeDialog from '../../resources/js/components/Admin/AdminEditFontTypeDialog.vue';

// In dark, `.v-overlay-container .v-theme--dark` is the prefix of the shared nested rules and also
// matches every themed element inside an overlay (icons, inputs, buttons, list rows and the
// full-screen overlay root). A background declared on that selector painted all of them. The
// background belongs to the app root only.
config.global.stubs = {};
globalThis.visualViewport ??= { width: 1024, height: 768, offsetLeft: 0, offsetTop: 0, scale: 1, addEventListener() {}, removeEventListener() {} };
globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
};

// the stylesheet exactly as the build compiles it, as rules with their selectors and any background
const appScss = path.join(process.cwd(), 'resources/sass/app.scss');
const rules = JSON.parse(execFileSync(
    process.execPath,
    [path.join(process.cwd(), 'tests/frontend/fixtures/compile-css-rules.cjs'), appScss],
    { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 },
));

const OVERLAY = '.v-overlay-container .v-theme--dark';
const APP_ROOT = '#app .v-application.dark';
const paintsBackground = (rule) => rule.background.length > 0;
const normalise = (selector) => selector.replace(/\s+/g, ' ').trim();

// base count of compiled selectors that sit below the shared prefix
const NESTED_UNDER_PREFIX = 58;

describe('dark overlay baseline, compiled CSS', () => {
    it('declares no background on the overlay theme selector or on a bare overlay root', () => {
        const painting = rules
            .filter(paintsBackground)
            .filter((rule) => rule.selectors.some((selector) => {
                const s = normalise(selector);
                return s === OVERLAY || s === '.v-overlay-container .v-theme--dark.v-overlay' || s === '.v-overlay-container .v-overlay.v-theme--dark';
            }));
        expect(painting.map((rule) => rule.selector)).toEqual([]);
    });

    it('paints the page background on the app root only', () => {
        const rootRules = rules.filter((rule) => rule.selectors.map(normalise).includes(APP_ROOT) && rule.selectors.length === 1);
        expect(rootRules).toHaveLength(1);
        expect(rootRules[0].background.find((decl) => decl.prop === 'background').value).toBe('rgb(var(--v-theme-background))');
    });

    it('keeps the shared prefix selector text and its nested rules', () => {
        const source = fs.readFileSync(path.join(process.cwd(), 'resources/sass/DarkMode.scss'), 'utf8');
        expect(source).toContain('#app .v-application.dark,\n.v-overlay-container .v-theme--dark {\n    color: rgb(var(--v-theme-text));');
        const nested = rules.filter((rule) => rule.selectors.some((selector) => normalise(selector).startsWith(`${OVERLAY} `)));
        expect(nested.length).toBe(NESTED_UNDER_PREFIX);
    });
});

describe('dark overlay baseline, rendered controls', () => {
    let wrapper;
    afterEach(() => {
        wrapper?.unmount();
        document.body.innerHTML = '';
    });

    const appMixin = {
        computed: { dialogValue() { return this.modelValue; } },
        methods: { updateValue(value) { this.$emit('update:modelValue', value); } },
    };

    async function open(props) {
        wrapper = mount(AdminEditFontTypeDialog, {
            attachTo: document.body,
            props: { modelValue: true, supportedLanguages: ['german', 'french'], default: false, _name: '', _languages: [], ...props },
            global: {
                mixins: [appMixin],
                plugins: [createVuetify({ components, directives, theme: { defaultTheme: 'dark', themes: { dark: { dark: true } } } })],
            },
        });
        await flushPromises();
        await flushPromises();
        return document.querySelector('.v-overlay-container');
    }

    // rules (outside card surfaces) that match the element and set a background
    const backgroundRulesFor = (element) => rules.filter(paintsBackground).filter((rule) => rule.selectors.some((selector) => {
        try {
            return element.matches(selector);
        } catch {
            return false;
        }
    })).map((rule) => rule.selector);

    const checkboxes = (container) => [...container.querySelectorAll('.v-checkbox')];

    it('reaches the rule through themed icons, inputs, buttons and the overlay root, and none of them gets a background', async () => {
        const container = await open({ id: -1 });
        const overlay = container.querySelector('.v-overlay');
        const upload = [...container.querySelectorAll('.v-btn')].find((button) => button.textContent.includes('Upload'));
        const cancel = [...container.querySelectorAll('.v-btn')].find((button) => button.textContent.includes('Cancel'));
        const checkbox = checkboxes(container)[0];
        const targets = {
            overlay,
            uploadIcon: upload.querySelector('.v-icon'),
            cancel,
            input: checkbox,
            glyph: checkbox.querySelector('.v-selection-control__input .v-icon'),
        };

        for (const [name, element] of Object.entries(targets)) {
            expect(element, name).toBeTruthy();
            expect(element.classList.contains('v-theme--dark'), `${name} is themed`).toBe(true);
            expect(element.matches(OVERLAY), `${name} reaches the overlay rule`).toBe(true);
            expect(backgroundRulesFor(element), name).toEqual([]);
        }
    });

    it('keeps meaning and state of the upload dialog controls', async () => {
        const container = await open({ id: -1 });
        const upload = [...container.querySelectorAll('.v-btn')].find((button) => button.textContent.includes('Upload'));
        expect(upload.disabled || upload.classList.contains('v-btn--disabled')).toBe(true);
        const box = checkboxes(container)[0];
        expect(box.querySelector('input').checked).toBe(false);
        expect(box.querySelector('.v-selection-control__input .v-icon').classList.contains('mdi-checkbox-blank-outline')).toBe(true);
        box.querySelector('input').click();
        await flushPromises();
        expect(box.querySelector('input').checked).toBe(true);
        expect(box.querySelector('.v-selection-control__input .v-icon').classList.contains('mdi-checkbox-marked')).toBe(true);
    });

    it('keeps the disabled state of a default font checkbox', async () => {
        const container = await open({ id: 3, default: true, _name: 'Seeded', _languages: ['german'] });
        const box = checkboxes(container)[0];
        expect(box.querySelector('input').disabled).toBe(true);
        expect(box.querySelector('.v-selection-control--disabled')).toBeTruthy();
        expect(backgroundRulesFor(box.querySelector('.v-selection-control__input .v-icon'))).toEqual([]);
    });
});
