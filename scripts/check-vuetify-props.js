#!/usr/bin/env node
// Fails when a Vue template still uses a Vuetify 2 prop, tag or slot syntax that Vuetify 3 ignores.
//
// Every rule below was checked against node_modules/vuetify/dist/json/attributes.json (Vuetify 3.12).
// A prop that Vuetify 3 also defines (v-slider ticks, v-btn tile, ...) is not listed in IGNORED_PROPS;
// props whose meaning changed (v-alert border, text) are checked by value in VALUE_RULES.
const fs = require('fs');
const path = require('path');
const { parse } = require('@vue/compiler-sfc');

const ROOT_DIR = path.join(__dirname, '..');
const SCAN_DIR = path.join(ROOT_DIR, 'resources', 'js');

const SIZE = ['x-small', 'small', 'large', 'x-large'];

// Props that exist in Vuetify 2 only. Vuetify 3 passes them on as unknown attributes and they do nothing.
const IGNORED_PROPS = {
    'v-btn': ['outlined', 'depressed', 'fab', 'plain', 'dark', 'light', 'absolute', 'fixed', 'top', 'bottom', 'left', 'right', 'input-value', 'retain-focus-on-click', ...SIZE],
    'v-icon': ['left', 'right', 'dense', 'dark', 'light', ...SIZE],
    'v-chip': ['outlined', 'close', 'input-value', 'dark', 'light', 'text-color', ...SIZE],
    'v-card': ['outlined', 'shaped', 'raised', 'dark', 'light'],
    'v-text-field': ['outlined', 'filled', 'solo', 'solo-inverted', 'dense', 'background-color', 'append-outer-icon', 'dark', 'light', 'value', 'full-width'],
    'v-textarea': ['outlined', 'filled', 'solo', 'dense', 'background-color', 'value', 'dark', 'light', 'height'],
    'v-select': ['outlined', 'filled', 'solo', 'dense', 'item-text', 'background-color', 'value', 'dark', 'light', 'small-chips', 'deletable-chips'],
    'v-autocomplete': ['outlined', 'filled', 'solo', 'dense', 'item-text', 'background-color', 'value', 'small-chips', 'deletable-chips', 'cache-items', 'dark', 'light'],
    'v-combobox': ['outlined', 'filled', 'solo', 'dense', 'item-text', 'background-color', 'value', 'small-chips', 'deletable-chips', 'dark', 'light'],
    'v-file-input': ['outlined', 'filled', 'solo', 'dense', 'background-color', 'dark', 'light', 'placeholder'],
    'v-menu': ['offset-y', 'offset-x', 'left', 'right', 'top', 'bottom', 'nudge-top', 'nudge-bottom', 'nudge-left', 'nudge-right', 'nudge-width', 'auto', 'absolute', 'dark', 'light', 'value', 'allow-overflow', 'rounded', 'close-on-click'],
    'v-tooltip': ['left', 'right', 'top', 'bottom', 'nudge-top', 'nudge-bottom', 'nudge-left', 'nudge-right', 'value', 'dark', 'light'],
    'v-dialog': ['hide-overlay', 'value', 'dark', 'light', 'overlay-color', 'overlay-opacity'],
    'v-navigation-drawer': ['app', 'clipped', 'mini-variant', 'mini-variant-width', 'fixed', 'right', 'stateless', 'value', 'dark', 'light', 'hide-overlay'],
    'v-app-bar': ['app', 'dense', 'clipped-left', 'clipped-right', 'fixed', 'dark', 'light'],
    'v-bottom-navigation': ['app', 'fixed', 'value', 'background-color', 'input-value', 'dark', 'light', 'horizontal', 'shift'],
    'v-list': ['dense', 'dark', 'light', 'two-line', 'three-line', 'subheader', 'expand', 'flat', 'shaped'],
    'v-list-item': ['dense', 'two-line', 'three-line', 'input-value', 'dark', 'light', 'selectable', 'inactive'],
    'v-alert': ['dense', 'outlined', 'colored-border', 'dark', 'light'],
    'v-progress-linear': ['value', 'dark', 'light', 'background-color', 'background-opacity'],
    'v-progress-circular': ['value'],
    'v-slider': ['tick-labels', 'dark', 'light', 'dense', 'value', 'background-color'],
    'v-switch': ['input-value', 'dense', 'dark', 'light'],
    'v-checkbox': ['input-value', 'dense', 'dark', 'light'],
    'v-radio-group': ['row', 'dense', 'column'],
    'v-snackbar': ['top', 'bottom', 'left', 'right', 'centered', 'value', 'outlined', 'dark', 'light'],
    'v-img': ['contain'],
    'v-avatar': ['left', 'right'],
    'v-badge': ['overlap', 'bottom', 'left', 'dark', 'light', 'value'],
    'v-tabs': ['centered', 'right', 'background-color', 'dark', 'light', 'icons-and-text', 'value'],
    'v-data-table': ['footer-props', 'disable-pagination', 'item-key', 'single-select', 'sort-desc', 'calculate-widths', 'item-class', 'dense', 'dark', 'light', 'server-items-length'],
    'v-data-table-server': ['footer-props', 'disable-pagination', 'item-key', 'single-select', 'sort-desc', 'calculate-widths', 'item-class', 'dense', 'server-items-length'],
    'v-pagination': ['value', 'circle', 'dark', 'light'],
    'v-expansion-panels': ['accordion', 'value'],
    'v-toolbar': ['dense', 'dark', 'light'],
    'v-sheet': ['outlined', 'shaped', 'dark', 'light'],
    'v-btn-toggle': ['dense', 'dark', 'light', 'value', 'background-color'],
    'v-date-picker': ['no-title', 'scrollable', 'value', 'dark', 'light', 'full-width', 'type', 'show-current'],
    'v-overlay': ['value', 'color', 'dark', 'light'],
    'v-rating': ['dense', 'small', 'large', 'x-small', 'x-large', 'background-color', 'value'],
    'v-treeview': ['shaped', 'hoverable'],
};

const ALERT_BORDER_VALUES = ['start', 'end', 'top', 'bottom'];

// Props that Vuetify 3 still has, but where the Vuetify 2 value or form does something else.
// `prop` is the attribute AST node; `literal` is its static value, or null when it is bound to an expression.
const VALUE_RULES = {
    // Vuetify 3 accepts true, start, end, top and bottom. Any other value, such as "left", is a class nothing styles.
    'v-alert': {
        border: (literal) => literal !== null && literal !== '' && !ALERT_BORDER_VALUES.includes(literal),
        // The bare form `text` was "tinted background" in Vuetify 2. In Vuetify 3 it is the content string.
        text: (literal, prop) => isBooleanForm(prop),
    },
    'v-btn': { text: (literal, prop) => isBooleanForm(prop) },
    'v-snackbar': { text: (literal, prop) => isBooleanForm(prop) },
};

const REMOVED_TAGS = [
    'v-list-item-content', 'v-list-item-group', 'v-list-item-icon', 'v-list-item-avatar', 'v-subheader',
    'v-tabs-items', 'v-tab-item', 'v-expansion-panel-header', 'v-expansion-panel-content', 'v-simple-table',
    'v-content', 'v-overflow-btn', 'v-tabs-slider', 'v-stepper-step', 'v-stepper-items', 'v-stepper-content', 'v-sparkline',
    'v-calendar', 'v-time-picker',
];

function toKebab(name) {
    return name.replace(/([A-Z])/g, (match) => '-' + match.toLowerCase()).replace(/^-/, '');
}

// Returns the literal value of a prop: the attribute text, a quoted string in a binding, or null for any other expression.
function literalValue(prop) {
    if (prop.type === 6) {
        return prop.value ? prop.value.content : '';
    }

    const expression = prop.exp ? prop.exp.content.trim() : '';
    const quoted = expression.match(/^(['"`])(.*)\1$/);

    return quoted ? quoted[2] : null;
}

// True for `text` or `:text="true"` / `:text="false"`; these are Vuetify 2 booleans, not Vuetify 3 content strings.
function isBooleanForm(prop) {
    if (prop.type === 6) {
        return !prop.value || prop.value.content === '';
    }

    return prop.exp ? ['true', 'false'].includes(prop.exp.content.trim()) : true;
}

function propName(prop) {
    if (prop.type === 6) {
        return prop.name;
    }

    if (prop.type === 7 && prop.name === 'bind' && prop.arg && prop.arg.content) {
        return prop.arg.content;
    }

    return null;
}

function scanSource(source, filename) {
    const findings = [];
    const { descriptor } = parse(source, { filename });

    if (!descriptor.template) {
        return findings;
    }

    const add = (node, message) => findings.push({ file: filename, line: node.loc.start.line, message });

    (function visit(node) {
        if (node.type === 1) {
            const tag = toKebab(node.tag);

            if (REMOVED_TAGS.includes(tag)) {
                add(node, `removed tag <${tag}>`);
            }

            const ignored = IGNORED_PROPS[tag] || [];
            const valueRules = VALUE_RULES[tag] || {};

            for (const prop of node.props) {
                const name = propName(prop);

                if (name) {
                    const kebab = toKebab(name);

                    if (ignored.includes(kebab)) {
                        add(prop, `<${tag} ${kebab}>`);
                    } else if (valueRules[kebab] && valueRules[kebab](literalValue(prop), prop)) {
                        add(prop, `<${tag} ${kebab}${literalValue(prop) ? '="' + literalValue(prop) + '"' : ''}>`);
                    }
                }

                if (prop.type === 7 && prop.name === 'slot' && prop.exp && /\bon\b|attrs/.test(prop.exp.content)) {
                    add(prop, `Vuetify 2 activator slot <${tag} #${prop.arg ? prop.arg.content : 'default'}="${prop.exp.content}">`);
                }

                if (prop.type === 7 && prop.name === 'on' && !prop.arg && prop.exp && prop.exp.content.trim() === 'on') {
                    add(prop, `Vuetify 2 <${tag} v-on="on">`);
                }
            }
        }

        (node.children || []).forEach(visit);
        (node.branches || []).forEach(visit);
    })(descriptor.template.ast);

    return findings;
}

function vueFiles(directory) {
    return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
        const entryPath = path.join(directory, entry.name);

        if (entry.isDirectory()) {
            return vueFiles(entryPath);
        }

        return entryPath.endsWith('.vue') ? [entryPath] : [];
    });
}

function scanDirectory(directory) {
    return vueFiles(directory)
        .sort()
        .flatMap((file) => scanSource(fs.readFileSync(file, 'utf8'), path.relative(ROOT_DIR, file)));
}

function main() {
    const findings = scanDirectory(process.argv[2] ? path.resolve(process.argv[2]) : SCAN_DIR);

    if (findings.length === 0) {
        console.log('Vuetify 2 props check passed: no ignored Vuetify 2 props found.');
        return 0;
    }

    console.error(`Vuetify 2 props check failed: ${findings.length} finding(s).`);

    for (const finding of findings) {
        console.error(`${finding.file}:${finding.line}  ${finding.message}`);
    }

    return 1;
}

if (require.main === module) {
    process.exitCode = main();
}

module.exports = { IGNORED_PROPS, scanSource, scanDirectory };
