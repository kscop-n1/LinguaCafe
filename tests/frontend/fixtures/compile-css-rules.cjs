// Compiles a sass entry file and prints every rule as JSON: its selectors and background declarations.
// Run by DarkOverlayBaseline.spec.js in a plain node process, because the jsdom test environment
// resolves the browser builds of sass and postcss.
const sass = require('sass');
const postcss = require('postcss');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const file = process.argv[2];
const css = sass.compileString(fs.readFileSync(file, 'utf8'), {
    url: pathToFileURL(file),
    loadPaths: [path.dirname(file)],
}).css;
const list = [];
postcss.parse(css).walkRules((rule) => list.push({
    selector: rule.selector,
    selectors: rule.selectors,
    background: rule.nodes
        .filter((node) => node.type === 'decl' && /^background(-color)?$/.test(node.prop))
        .map((node) => ({ prop: node.prop, value: node.value })),
}));
process.stdout.write(JSON.stringify(list));
