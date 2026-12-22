const fs = require('fs');
const { createHash } = require('crypto');
const path = require('path');
const { scanDirectory } = require('./check-vuetify-props');

const ROOT_DIR = path.join(__dirname, '..');
const SCAN_DIRS = ['resources', 'app'];
const EXCLUDE_DIRS = ['node_modules', 'vendor', 'storage', 'public/build', '.git'];
const EXCLUDE_FILES = ['PatchNotes.vue'];
const FILE_EXTENSIONS = ['.vue', '.js', '.ts', '.blade.php'];

// The original audit MQ-03 explicitly verified these two consumers tolerate ''.
// Keep their exact audited contents; any edit revokes the exception. Never exempt
// a directory or the optional-parameter pattern in other files.
const AUDITED_OPTIONAL_ROUTE_FILES = {
  'resources/js/components/Library/Library.vue': '4ed85096e711b92949c6742be96bf4b8ea3ae1566397492e7f35225daead6d19',
  'resources/js/components/Review/Review.vue': 'e6c0c3de5117d4fe177b55b9b85501b058702a1a2ef4a866758d9c87b4f24f98',
};

const PATTERNS = [
  // vue-router 4 uses '' for absent optional route parameters (MQ-03).
  { optionalRoute: true, regex: /\bparams\s*\.\s*\w+\s*!==\s*undefined\b/g, desc: 'Undefined-only optional route parameter check (MQ-03)' },
  { regex: /new\s+Vue\s*\(/g, desc: 'Vue 2 app initialization (new Vue)' },
  { regex: /Vue\.use\s*\(/g, desc: 'Vue 2 plugin installation (Vue.use)' },
  { regex: /Vue\.extend\s*\(/g, desc: 'Vue.extend API' },
  { regex: /Vue\.component\s*\(/g, desc: 'Global Vue.component usage' },
  { regex: /Vue\.directive\s*\(/g, desc: 'Global Vue.directive usage' },
  { regex: /Vue\.filter\s*\(/g, desc: 'Vue filters (Vue.filter)' },
  { regex: /Vue\.set\s*\(/g, desc: 'Vue.set' },
  { regex: /Vue\.delete\s*\(/g, desc: 'Vue.delete' },
  { regex: /this\.\$set\s*\(/g, desc: 'this.$set' },
  { regex: /this\.\$delete\s*\(/g, desc: 'this.$delete' },
  { regex: /this\.\$listeners\b/g, desc: 'this.$listeners' },
  { regex: /this\.\$children\b/g, desc: 'this.$children' },
  { regex: /this\.\$scopedSlots\b/g, desc: 'this.$scopedSlots' },
  { regex: /this\.\$(on|off|once)\b/g, desc: 'Vue 2 event emitter API (this.$on/$off/$once)' },
  { regex: /\$destroy\s*\(/g, desc: 'Vue 2 $destroy' },
  { regex: /\bbeforeDestroy\b/g, desc: 'beforeDestroy lifecycle hook' },
  { regex: /\bdestroyed\b/g, desc: 'destroyed lifecycle hook' },
  { regex: /\.native\b/g, desc: 'v-on.native modifier' },
  { regex: /\.sync\b/g, desc: '.sync modifier' },
  { regex: /slot-scope=/g, desc: 'Old slot-scope syntax' },
  { regex: /\s+slot=["']/g, desc: 'Old named slot syntax (slot="...")' },
  { regex: /<template\s+functional/g, desc: 'Vue 2 functional SFC' },
  { regex: /\bfunctional\s*:\s*true\b/g, desc: 'Vue 2 functional component option' },
  { regex: /^\s{2,8}filters\s*:/g, desc: 'Vue 2 filters option' },
  { regex: /\{\{[^}]*\|[^}]*\}\}/g, desc: 'Vue 2 template filter pipe ({{ val | filter }})' },
  { regex: /\/deep\//g, desc: 'Old deep selector (/deep/)' },
  { regex: />>>/g, desc: 'Old deep selector (>>>)' },
  { regex: /::v-deep\b/g, desc: 'Deprecated ::v-deep selector (use :deep() instead)' },
  { regex: /vuetify\/lib/g, desc: 'Vuetify 2 import path (vuetify/lib)' },
  { regex: /vuetify\/es5/g, desc: 'Vuetify 2 import path (vuetify/es5)' },
  { regex: /<v-list-item-content\b/g, desc: 'Vuetify 2 component <v-list-item-content>' },
  { regex: /<v-list-item-icon\b/g, desc: 'Vuetify 2 component <v-list-item-icon>' },
  { regex: /<v-list-item-avatar\b/g, desc: 'Vuetify 2 component <v-list-item-avatar>' },
  { regex: /<v-list-item-group\b/g, desc: 'Vuetify 2 component <v-list-item-group>' },
  { regex: /<v-content\b/g, desc: 'Deprecated Vuetify 2 <v-content> (use <v-main>)' },
  { regex: /<v-simple-table\b/g, desc: 'Deprecated Vuetify 2 <v-simple-table> (use <v-table>)' },
  { regex: /\b:?item-text\s*=/g, desc: 'Vuetify 2 item-text prop (use item-title)' },
  { regex: /\$emit\s*\(\s*["']input["']/g, desc: "Vue 2 custom v-model event ($emit('input'))" },
  { regex: /new\s+VueRouter\b/g, desc: 'Vue Router v3 instantiation (new VueRouter)' },
  { regex: /new\s+Vuex\.Store\b/g, desc: 'Vuex v3 instantiation (new Vuex.Store)' },
  { regex: /Vue\.config\.(keyCodes|productionTip)\b/g, desc: 'Removed Vue 2 config property' },
];

let matchCount = 0;

function reportLegacyPattern(desc, relPath, lineNumber, line) {
  console.log(`Found hard legacy pattern: ${desc}`);
  console.log(`  File: ${relPath}:${lineNumber}`);
  console.log(`  Line: ${line.trim()}`);
  console.log('');
  matchCount++;
}

function getLineNumber(content, index) {
  return content.slice(0, index).split('\n').length;
}

function walkDir(dir, callback) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const fullPath = path.join(dir, file);
    const relPath = path.relative(ROOT_DIR, fullPath).replace(/\\/g, '/');

    if (EXCLUDE_DIRS.some(ex => relPath === ex || relPath.startsWith(`${ex}/`))) {
      continue;
    }

    if (EXCLUDE_FILES.includes(path.basename(fullPath))) {
      continue;
    }

    const stat = fs.statSync(fullPath);
    if (stat.isDirectory()) {
      walkDir(fullPath, callback);
      continue;
    }

    if (FILE_EXTENSIONS.includes(path.extname(fullPath).toLowerCase())) {
      callback(fullPath, relPath);
    }
  }
}

console.log('Checking hard Vue 2 / Vuetify 2 migration blockers...');

for (const scanDir of SCAN_DIRS) {
  const fullScanPath = path.join(ROOT_DIR, scanDir);
  if (!fs.existsSync(fullScanPath)) {
    continue;
  }

  walkDir(fullScanPath, (filePath, relPath) => {
    const content = fs.readFileSync(filePath, 'utf8');

    for (const pattern of PATTERNS) {
      if (pattern.optionalRoute && AUDITED_OPTIONAL_ROUTE_FILES[relPath] ===
          createHash('sha256').update(content).digest('hex')) {
        continue;
      }
      pattern.regex.lastIndex = 0;
      let match;
      while ((match = pattern.regex.exec(content)) !== null) {
        const lineNumber = getLineNumber(content, match.index);
        const line = content.split('\n')[lineNumber - 1] || '';
        reportLegacyPattern(pattern.desc, relPath, lineNumber, line);
      }
    }
  });
}

// Include the template contract scan in the standalone hard gate as well as
// check:migration (MQ-01, MQ-05 and MQ-11).
for (const finding of scanDirectory(path.join(ROOT_DIR, 'resources', 'js'))) {
  reportLegacyPattern(finding.message, finding.file, finding.line, finding.message);
}

if (matchCount > 0) {
  console.log(`Hard legacy check failed. Found ${matchCount} matches.`);
  process.exit(1);
}

console.log('Hard legacy check passed.');
