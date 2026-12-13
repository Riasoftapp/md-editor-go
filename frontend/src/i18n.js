export const DEFAULT_STRINGS = {
  'app.title': 'MD Viewer',
  'menu.btn': 'Menu',
  'menu.new_note': 'New Note (Ctrl+N)',
  'menu.rename': 'Rename Note',
  'menu.save': 'Save (Ctrl+S)',
  'menu.save_as': 'Save As... (Ctrl+Shift+S)',
  'menu.export_zip': 'Export All Notes (.zip)',
  'menu.import_files': 'Import Files (.md)...',
  'menu.import_folder': 'Import Folder...',
  'menu.find_replace': 'Find / Replace (Ctrl+F)',
  'menu.theme': 'Toggle Theme',
  'menu.settings': 'Settings',
  'menu.help': 'Help',
  'menu.about': 'About',
  'controls.open': 'Open File...',
  'controls.save': 'Save',
  'controls.save_as': 'Save As',
  'controls.close': 'Close Tab',
  'controls.switch': 'Switch:',
  'controls.search': 'Search:',
  'controls.go': 'Go',
  'sidebar.title': 'Notes',
  'sidebar.sort': 'Sort...',
  'sidebar.tags': 'Tags',
  'sidebar.clear': 'Clear',
  'settings.title': 'Settings',
  'settings.startup_mode': 'Startup Mode',
  'settings.startup_viewer': 'Viewer Mode',
  'settings.startup_edit': 'Edit Mode',
  'settings.language': 'Language',
  'settings.browse': 'Browse...',
  'settings.file_assoc': 'Windows .md File Association',
  'settings.assoc_register': 'Set as Default for .md',
  'settings.assoc_unregister': 'Remove Association',
  'settings.assoc_registered': 'Registered (.md files open in this app)',
  'settings.assoc_not_registered': 'Not registered',
  'settings.cancel': 'Cancel',
  'settings.apply': 'Apply',
  'viewer.badge': 'Viewer Mode',
  'viewer.btn': 'Viewer',
  'editor.btn': 'Edit',
  'search.title': 'Search Results',
  'search.placeholder': 'Search content...',
  'search.no_term': 'Please enter a search term.',
  'status.words': 'Words',
  'status.chars': 'Chars',
  'tab.copy_name': 'Copy File Name',
  'tab.copy_path': 'Copy Full Path',
  'tab.copy_dir': 'Copy Folder Path',
  'tab.open_dir': 'Open Containing Folder',
};

let currentStrings = { ...DEFAULT_STRINGS };

export function resetToEnglish() {
  currentStrings = { ...DEFAULT_STRINGS };
}

export function loadLangContent(raw) {
  const parsed = { ...DEFAULT_STRINGS };
  if (raw) {
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const idx = trimmed.indexOf('=');
      if (idx <= 0) continue;
      const key = trimmed.slice(0, idx).trim();
      const value = trimmed.slice(idx + 1).trim();
      if (key in parsed) {
        parsed[key] = value;
      }
    }
  }
  currentStrings = parsed;
}

export function t(key) {
  return currentStrings[key] ?? DEFAULT_STRINGS[key] ?? key;
}

export function applyTranslations(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(key);
  });
  root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    const key = el.getAttribute('data-i18n-placeholder');
    if (key) el.setAttribute('placeholder', t(key));
  });
}
