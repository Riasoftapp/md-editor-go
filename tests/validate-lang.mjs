import { readFileSync, readdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');

const EXPECTED_KEYS = [
  'app.title',
  'menu.btn',
  'menu.new_note',
  'menu.rename',
  'menu.save',
  'menu.save_as',
  'menu.export_zip',
  'menu.import_files',
  'menu.import_folder',
  'menu.find_replace',
  'menu.theme',
  'menu.settings',
  'menu.help',
  'menu.about',
  'controls.open',
  'controls.save',
  'controls.save_as',
  'controls.close',
  'controls.switch',
  'controls.search',
  'controls.go',
  'sidebar.title',
  'sidebar.sort',
  'sidebar.tags',
  'sidebar.clear',
  'settings.title',
  'settings.startup_mode',
  'settings.startup_viewer',
  'settings.startup_edit',
  'settings.language',
  'settings.browse',
  'settings.file_assoc',
  'settings.assoc_register',
  'settings.assoc_unregister',
  'settings.assoc_registered',
  'settings.assoc_not_registered',
  'settings.cancel',
  'settings.apply',
  'viewer.badge',
  'viewer.btn',
  'editor.btn',
  'search.title',
  'search.placeholder',
  'search.no_term',
  'status.words',
  'status.chars',
  'tab.copy_name',
  'tab.copy_path',
  'tab.copy_dir',
  'tab.open_dir',
];

const files = readdirSync(root).filter(f => f.endsWith('.lang'));

let exitCode = 0;

for (const file of files) {
  const content = readFileSync(join(root, file), 'utf-8');
  const keys = new Set();
  const errors = [];

  content.split('\n').forEach((line, i) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    const idx = trimmed.indexOf('=');
    if (idx === -1) {
      errors.push(`  Line ${i + 1}: no '=' found`);
      return;
    }
    keys.add(trimmed.slice(0, idx).trim());
  });

  const missing = EXPECTED_KEYS.filter(k => !keys.has(k));
  const extra = [...keys].filter(k => !EXPECTED_KEYS.includes(k));

  if (errors.length) {
    console.log(`\n[FAIL] ${file}: parse errors`);
    errors.forEach(e => console.log(e));
    exitCode = 1;
  }
  if (missing.length) {
    console.log(`\n[FAIL] ${file}: missing keys`);
    missing.forEach(k => console.log(`  - ${k}`));
    exitCode = 1;
  }
  if (extra.length) {
    console.log(`\n[FAIL] ${file}: unexpected keys`);
    extra.forEach(k => console.log(`  + ${k}`));
    exitCode = 1;
  }
  if (!errors.length && !missing.length && !extra.length) {
    console.log(`[PASS] ${file}: ${keys.size}/${EXPECTED_KEYS.length} keys OK`);
  }
}

process.exit(exitCode);
