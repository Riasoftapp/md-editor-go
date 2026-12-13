import {
  Archive,
  Bold,
  CheckSquare,
  Code,
  Edit3,
  Eye,
  FileCode,
  FileDown,
  FileInput,
  FilePlus,
  FileText,
  FolderInput,
  FolderOpen,
  HelpCircle,
  Info,
  Italic,
  Link,
  List,
  ListOrdered,
  Menu,
  Minus,
  Moon,
  PanelLeft,
  Pencil,
  Plus,
  Quote,
  Save,
  Search,
  Settings,
  Strikethrough,
  Sun,
  SunMoon,
  Table,
  X,
  createIcons,
} from 'vendor/libs';

const appIcons = {
  Archive,
  Bold,
  CheckSquare,
  Code,
  Edit3,
  Eye,
  FileCode,
  FileDown,
  FileInput,
  FilePlus,
  FileText,
  FolderInput,
  FolderOpen,
  HelpCircle,
  Info,
  Italic,
  Link,
  List,
  ListOrdered,
  Menu,
  Minus,
  Moon,
  PanelLeft,
  Pencil,
  Plus,
  Quote,
  Save,
  Search,
  Settings,
  Strikethrough,
  Sun,
  SunMoon,
  Table,
  X,
};
import { platform } from './platform.js';
import { AppState, basename } from './state.js';
import { MarkdownCodeEditor } from './editor.js';
import { bindPreviewLinks, renderMarkdown } from './preview.js';
import { applyTranslations, loadLangContent, resetToEnglish, t } from './i18n.js';

const state = new AppState();
let editor = null;
let editorHydrated = false;
let currentConfig = { startupType: 'viewer', language: 'english' };
let pendingLanguage = 'english';
let saveSessionTimer = null;
let toastTimer = null;
let contextMenuTabId = null;

// DOM references
const el = {
  appShell: document.getElementById('app'),
  tabsList: document.getElementById('tabs-list'),
  btnNewTab: document.getElementById('btn-new-tab'),
  btnSidebarToggle: document.getElementById('btn-sidebar-toggle'),
  sidebar: document.getElementById('sidebar'),
  sidebarSort: document.getElementById('sidebar-sort'),
  sidebarNoteList: document.getElementById('sidebar-note-list'),
  tagList: document.getElementById('tag-list'),
  btnClearTag: document.getElementById('btn-clear-tag'),
  btnMenu: document.getElementById('btn-menu'),
  menuDropdown: document.getElementById('menu-dropdown'),
  btnOpen: document.getElementById('btn-open'),
  btnSave: document.getElementById('btn-save'),
  btnSaveAs: document.getElementById('btn-save-as'),
  btnModeViewer: document.getElementById('btn-mode-viewer'),
  btnModeEditor: document.getElementById('btn-mode-editor'),
  viewerBadge: document.getElementById('viewer-badge'),
  btnTheme: document.getElementById('btn-theme'),
  btnSettings: document.getElementById('btn-settings'),
  globalSearchInput: document.getElementById('global-search-input'),
  btnGlobalSearch: document.getElementById('btn-global-search'),
  formatBar: document.getElementById('formatting-toolbar'),
  splitContainer: document.getElementById('split-container'),
  editorPane: document.getElementById('editor-pane'),
  resizer: document.getElementById('resizer'),
  cmHost: document.getElementById('cm-host'),
  previewContent: document.getElementById('preview-content'),
  statusFilepath: document.getElementById('status-filepath'),
  statusWords: document.getElementById('status-words'),
  statusChars: document.getElementById('status-chars'),
  toast: document.getElementById('toast'),
  tabContextMenu: document.getElementById('tab-context-menu'),
  // Settings modal
  modalSettings: document.getElementById('modal-settings'),
  settingsLangInput: document.getElementById('settings-lang-input'),
  btnLangBrowse: document.getElementById('btn-lang-browse'),
  btnLangEn: document.getElementById('btn-lang-en'),
  btnSettingsApply: document.getElementById('btn-settings-apply'),
  assocStatus: document.getElementById('assoc-status'),
  btnAssocRegister: document.getElementById('btn-assoc-register'),
  btnAssocUnregister: document.getElementById('btn-assoc-unregister'),
  // Search modal
  modalSearch: document.getElementById('modal-search'),
  searchResultsBody: document.getElementById('search-results-body'),
  // About modal
  modalAbout: document.getElementById('modal-about'),
  aboutLink: document.getElementById('about-link'),
  // Unsaved modal
  modalUnsaved: document.getElementById('modal-unsaved'),
  unsavedMessage: document.getElementById('unsaved-message'),
  btnUnsavedCancel: document.getElementById('btn-unsaved-cancel'),
  btnUnsavedDiscard: document.getElementById('btn-unsaved-discard'),
  btnUnsavedSave: document.getElementById('btn-unsaved-save'),
};

function refreshIcons() {
  createIcons({ icons: appIcons });
}

function showToast(msg, duration = 2200) {
  el.toast.textContent = msg;
  el.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.toast.classList.add('hidden');
  }, duration);
}

function scheduleSessionSave() {
  clearTimeout(saveSessionTimer);
  saveSessionTimer = setTimeout(() => state.saveSession(), 400);
}

function getDirOf(filePath) {
  if (!filePath) return '';
  const idx = Math.max(filePath.lastIndexOf('\\'), filePath.lastIndexOf('/'));
  return idx > 0 ? filePath.slice(0, idx) : '';
}

function updateThemeUI() {
  const isDark = state.theme === 'dark';
  document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
  el.btnTheme.innerHTML = `<i data-lucide="${isDark ? 'sun' : 'moon'}"></i>`;
  refreshIcons();
  if (editor) editor.setTheme(isDark);
}

function updateModeUI() {
  const isViewer = state.mode === 'viewer';
  el.appShell.classList.toggle('viewer-mode', isViewer);
  el.btnModeViewer.classList.toggle('active', isViewer);
  el.btnModeEditor.classList.toggle('active', !isViewer);
  el.viewerBadge.classList.toggle('hidden', !isViewer);
  if (!isViewer && editor) {
    const tab = state.getActiveTab();
    if (tab) {
      if (
        !tab.editorState ||
        tab.editorState.doc.toString() !== tab.content ||
        editor.getValue() !== tab.content
      ) {
        tab.editorState = editor.createState(tab.content);
        editor.setState(tab.editorState);
        editorHydrated = true;
      }
      renderMarkdown(el.previewContent, tab.content);
    }
    requestAnimationFrame(() => {
      editor.refresh();
      editor.focus();
    });
  }
}

function updateSidebarUI() {
  el.sidebar.classList.toggle('collapsed', !state.sidebarOpen);
  el.sidebarSort.value = state.sortBy;
  renderTags();
  renderSidebarNotes();
}

function updateStatusBar() {
  const tab = state.getActiveTab();
  if (!tab) {
    el.statusFilepath.textContent = '';
    el.statusWords.textContent = '0';
    el.statusChars.textContent = '0';
    return;
  }
  const dirtyPrefix = tab.isDirty ? '* ' : '';
  el.statusFilepath.textContent = dirtyPrefix + (tab.filePath || tab.title);
  el.statusFilepath.title = tab.filePath || tab.title;

  const trimmed = tab.content.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  el.statusWords.textContent = String(words);
  el.statusChars.textContent = String(tab.content.length);

  const winTitle = `${tab.isDirty ? '• ' : ''}${tab.title} — ${t('app.title')}`;
  document.title = winTitle;
  platform.setWindowTitle(winTitle).catch(() => {});
}

function renderTabs() {
  el.tabsList.innerHTML = '';
  for (const tab of state.tabs) {
    const item = document.createElement('div');
    item.className = 'tab-item' + (tab.id === state.activeTabId ? ' active' : '');
    item.setAttribute('role', 'tab');
    item.title = tab.filePath || tab.title;

    if (tab.pinned) {
      const pin = document.createElement('span');
      pin.className = 'tab-pin';
      pin.textContent = '★';
      item.appendChild(pin);
    }

    if (tab.isDirty) {
      const dot = document.createElement('span');
      dot.className = 'tab-dirty';
      dot.title = 'Unsaved changes';
      item.appendChild(dot);
    }

    const titleSpan = document.createElement('span');
    titleSpan.className = 'tab-title';
    titleSpan.textContent = tab.title;
    item.appendChild(titleSpan);

    const closeBtn = document.createElement('button');
    closeBtn.className = 'tab-close';
    closeBtn.textContent = '×';
    closeBtn.title = t('controls.close');
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeTabWithConfirm(tab.id);
    });
    item.appendChild(closeBtn);

    item.addEventListener('click', () => switchToTab(tab.id));
    item.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openTabContextMenu(tab, e.clientX, e.clientY);
    });
    item.addEventListener('auxclick', (e) => {
      if (e.button === 1) {
        e.preventDefault();
        closeTabWithConfirm(tab.id);
      }
    });

    el.tabsList.appendChild(item);
  }
}

function renderTags() {
  const tags = state.getAllTags();
  el.tagList.innerHTML = '';
  el.btnClearTag.classList.toggle('hidden', !state.activeTag);

  if (tags.length === 0) {
    const empty = document.createElement('span');
    empty.style.fontSize = '11px';
    empty.style.color = 'var(--text-muted)';
    empty.textContent = '—';
    el.tagList.appendChild(empty);
    return;
  }

  for (const tag of tags) {
    const chip = document.createElement('button');
    chip.className = 'tag-chip' + (state.activeTag === tag ? ' active' : '');
    chip.textContent = `#${tag}`;
    chip.addEventListener('click', () => {
      state.activeTag = state.activeTag === tag ? null : tag;
      renderTags();
      renderSidebarNotes();
    });
    el.tagList.appendChild(chip);
  }
}

function renderSidebarNotes() {
  const list = state.getFilteredSortedTabs();
  el.sidebarNoteList.innerHTML = '';

  for (const tab of list) {
    const li = document.createElement('li');
    li.className = 'sidebar-note-item' + (tab.id === state.activeTabId ? ' active' : '');
    li.title = tab.filePath || tab.title;

    const name = document.createElement('span');
    name.className = 'sidebar-note-name';
    name.textContent = (tab.isDirty ? '* ' : '') + tab.title;
    li.appendChild(name);

    const pinBtn = document.createElement('button');
    pinBtn.className = 'sidebar-pin-btn' + (tab.pinned ? ' pinned' : '');
    pinBtn.textContent = tab.pinned ? '★' : '☆';
    pinBtn.title = 'Pin';
    pinBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      tab.pinned = !tab.pinned;
      renderTabs();
      renderSidebarNotes();
      scheduleSessionSave();
    });
    li.appendChild(pinBtn);

    li.addEventListener('click', () => switchToTab(tab.id));
    el.sidebarNoteList.appendChild(li);
  }
}

function syncEditorAndPreviewToActiveTab() {
  const tab = state.getActiveTab();
  if (!tab) return;

  if (!tab.editorState || tab.editorState.doc.toString() !== tab.content) {
    tab.editorState = editor.createState(tab.content);
  }
  editor.setState(tab.editorState);
  editorHydrated = true;
  renderMarkdown(el.previewContent, tab.content);
  updateStatusBar();
  renderTabs();
  renderTags();
  renderSidebarNotes();
}

function persistActiveEditorState() {
  if (!editorHydrated || !editor) return;
  const current = state.getActiveTab();
  if (current) {
    current.editorState = editor.getState();
  }
}

function switchToTab(tabId) {
  if (state.activeTabId === tabId) return;
  persistActiveEditorState();
  state.activeTabId = tabId;
  syncEditorAndPreviewToActiveTab();
  scheduleSessionSave();
}

function openFileEntries(entries) {
  if (!Array.isArray(entries) || entries.length === 0) return;
  persistActiveEditorState();
  let lastTab = null;
  for (const entry of entries) {
    if (!entry || !entry.path) continue;
    const { tab } = state.openOrFocusFile(entry.path, entry.content ?? '');
    lastTab = tab;
  }
  if (lastTab) {
    state.activeTabId = lastTab.id;
    syncEditorAndPreviewToActiveTab();
    scheduleSessionSave();
  }
}

// Save (overwrites existing filePath directly; falls back to Save As if untitled)
async function saveTab(tabId = state.activeTabId) {
  const tab = state.tabs.find((x) => x.id === tabId);
  if (!tab) return false;

  if (!tab.filePath) {
    return saveTabAs(tabId);
  }

  try {
    await platform.writeFile(tab.filePath, tab.content);
    state.markTabSaved(tab.id, tab.filePath);
    renderTabs();
    renderSidebarNotes();
    updateStatusBar();
    scheduleSessionSave();
    showToast(`Saved: ${tab.title}`);
    return true;
  } catch (err) {
    console.error('Save error:', err);
    showToast(`Save failed: ${err}`);
    return false;
  }
}

// Save As (always opens native Save dialog and rebinds tab to new path)
async function saveTabAs(tabId = state.activeTabId) {
  const tab = state.tabs.find((x) => x.id === tabId);
  if (!tab) return false;

  try {
    const defaultName = tab.filePath ? basename(tab.filePath) : tab.title;
    const defaultDir = getDirOf(tab.filePath);
    const chosenPath = await platform.saveFileDialog(defaultName, defaultDir);
    if (!chosenPath) return false;

    await platform.writeFile(chosenPath, tab.content);
    state.markTabSaved(tab.id, chosenPath);
    renderTabs();
    renderSidebarNotes();
    updateStatusBar();
    scheduleSessionSave();
    showToast(`Saved as: ${tab.title}`);
    return true;
  } catch (err) {
    console.error('Save As error:', err);
    showToast(`Save As failed: ${err}`);
    return false;
  }
}

function askUnsavedConfirm(tabTitle) {
  return new Promise((resolve) => {
    el.unsavedMessage.textContent = `"${tabTitle}" has unsaved changes. Do you want to save before closing?`;
    el.modalUnsaved.classList.remove('hidden');

    const cleanup = (result) => {
      el.modalUnsaved.classList.add('hidden');
      el.btnUnsavedCancel.onclick = null;
      el.btnUnsavedDiscard.onclick = null;
      el.btnUnsavedSave.onclick = null;
      resolve(result);
    };

    el.btnUnsavedCancel.onclick = () => cleanup('cancel');
    el.btnUnsavedDiscard.onclick = () => cleanup('discard');
    el.btnUnsavedSave.onclick = () => cleanup('save');
  });
}

async function closeTabWithConfirm(tabId) {
  const tab = state.tabs.find((x) => x.id === tabId);
  if (!tab) return;

  if (tab.isDirty) {
    const choice = await askUnsavedConfirm(tab.title);
    if (choice === 'cancel') return;
    if (choice === 'save') {
      const ok = await saveTab(tab.id);
      if (!ok) return;
    }
  }

  state.removeTab(tab.id);
  syncEditorAndPreviewToActiveTab();
  scheduleSessionSave();
}

function createNewNote() {
  persistActiveEditorState();
  const tab = state.createTab({ content: '' });
  state.activeTabId = tab.id;
  syncEditorAndPreviewToActiveTab();
  if (state.mode === 'viewer') {
    state.mode = 'edit';
    updateModeUI();
  }
  editor.focus();
  scheduleSessionSave();
}

function renameActiveNote() {
  const tab = state.getActiveTab();
  if (!tab) return;
  const next = window.prompt(t('menu.rename'), tab.title);
  if (next && next.trim()) {
    tab.title = next.trim();
    renderTabs();
    renderSidebarNotes();
    updateStatusBar();
    scheduleSessionSave();
  }
}

async function handleOpenFiles() {
  try {
    const entries = await platform.openFilesDialog();
    if (entries.length > 0) {
      openFileEntries(entries);
    }
  } catch (err) {
    console.error('Open files error:', err);
    showToast(`Open failed: ${err}`);
  }
}

async function handleImportFolder() {
  try {
    const entries = await platform.importFolderDialog();
    if (entries.length > 0) {
      openFileEntries(entries);
      showToast(`Imported ${entries.length} file(s)`);
    }
  } catch (err) {
    console.error('Import folder error:', err);
    showToast(`Import folder failed: ${err}`);
  }
}

async function handleExportZip() {
  try {
    const notes = state.tabs.map((tab) => ({
      name: tab.title,
      content: tab.content,
    }));
    const savedPath = await platform.exportZipDialog(notes);
    if (savedPath) {
      showToast(`Exported ZIP: ${basename(savedPath)}`);
    }
  } catch (err) {
    console.error('Export ZIP error:', err);
    showToast(`Export failed: ${err}`);
  }
}

function runGlobalSearch() {
  const query = el.globalSearchInput.value.trim();
  el.searchResultsBody.innerHTML = '';

  if (!query) {
    const p = document.createElement('p');
    p.textContent = t('search.no_term');
    el.searchResultsBody.appendChild(p);
    el.modalSearch.classList.remove('hidden');
    return;
  }

  const hits = state.searchAllTabs(query);
  if (hits.length === 0) {
    const p = document.createElement('p');
    p.textContent = 'No matches found.';
    el.searchResultsBody.appendChild(p);
  } else {
    for (const { tab, snippet } of hits) {
      const card = document.createElement('div');
      card.className = 'search-hit';

      const title = document.createElement('div');
      title.className = 'search-hit-title';
      title.textContent = tab.title;

      const text = document.createElement('div');
      text.className = 'search-hit-snippet';
      text.textContent = snippet;

      card.appendChild(title);
      card.appendChild(text);
      card.addEventListener('click', () => {
        switchToTab(tab.id);
        el.modalSearch.classList.add('hidden');
      });
      el.searchResultsBody.appendChild(card);
    }
  }

  el.modalSearch.classList.remove('hidden');
}

async function refreshAssocUI() {
  try {
    const st = await platform.getFileAssociationStatus();
    if (!st.supported) {
      el.assocStatus.textContent = 'Only available on Windows';
      el.assocStatus.classList.remove('registered');
      el.btnAssocRegister.disabled = true;
      el.btnAssocUnregister.disabled = true;
      return;
    }
    el.btnAssocRegister.disabled = false;
    el.btnAssocUnregister.disabled = false;
    if (st.registered) {
      el.assocStatus.textContent = t('settings.assoc_registered');
      el.assocStatus.classList.add('registered');
    } else {
      el.assocStatus.textContent = t('settings.assoc_not_registered');
      el.assocStatus.classList.remove('registered');
    }
  } catch (err) {
    el.assocStatus.textContent = String(err);
  }
}

async function openSettingsModal() {
  try {
    currentConfig = await platform.readConfig();
  } catch {
    // keep currentConfig
  }
  const radio = document.querySelector(
    `input[name="startup-mode"][value="${currentConfig.startupType || 'viewer'}"]`
  );
  if (radio) radio.checked = true;

  pendingLanguage = currentConfig.language || 'english';
  el.settingsLangInput.value = pendingLanguage;
  await refreshAssocUI();
  el.modalSettings.classList.remove('hidden');
}

async function applyLanguage(langName) {
  if (!langName || langName.toLowerCase() === 'english') {
    resetToEnglish();
  } else {
    try {
      const raw = await platform.loadLangFile(langName);
      loadLangContent(raw);
    } catch (err) {
      console.warn('Could not load language file:', err);
      resetToEnglish();
    }
  }
  applyTranslations();
  updateStatusBar();
  renderTabs();
}

function initResizer() {
  let dragging = false;

  el.editorPane.style.flexBasis = `${state.splitPercent}%`;

  el.resizer.addEventListener('mousedown', (e) => {
    e.preventDefault();
    dragging = true;
    el.resizer.classList.add('dragging');
  });

  window.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    const rect = el.splitContainer.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = ((e.clientX - rect.left) / rect.width) * 100;
    const clamped = Math.min(80, Math.max(20, pct));
    state.splitPercent = clamped;
    el.editorPane.style.flexBasis = `${clamped}%`;
  });

  window.addEventListener('mouseup', () => {
    if (!dragging) return;
    dragging = false;
    el.resizer.classList.remove('dragging');
    scheduleSessionSave();
  });
}

function hideTabContextMenu() {
  contextMenuTabId = null;
  el.tabContextMenu.classList.add('hidden');
}

function openTabContextMenu(tab, clientX, clientY) {
  contextMenuTabId = tab.id;
  const hasDiskPath = Boolean(tab.filePath);

  el.tabContextMenu.querySelectorAll('[data-tab-action]').forEach((btn) => {
    const act = btn.getAttribute('data-tab-action');
    btn.disabled = act !== 'copy-name' && !hasDiskPath;
  });

  el.menuDropdown.classList.add('hidden');
  el.tabContextMenu.classList.remove('hidden');

  const menuRect = el.tabContextMenu.getBoundingClientRect();
  const maxX = Math.max(8, window.innerWidth - menuRect.width - 8);
  const maxY = Math.max(8, window.innerHeight - menuRect.height - 8);
  el.tabContextMenu.style.left = `${Math.min(clientX, maxX)}px`;
  el.tabContextMenu.style.top = `${Math.min(clientY, maxY)}px`;
}

function bindEvents() {
  // Dropdown toggle
  el.btnMenu.addEventListener('click', (e) => {
    e.stopPropagation();
    hideTabContextMenu();
    el.menuDropdown.classList.toggle('hidden');
  });
  document.addEventListener('click', () => {
    el.menuDropdown.classList.add('hidden');
    hideTabContextMenu();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      el.menuDropdown.classList.add('hidden');
      hideTabContextMenu();
    }
  });
  el.tabsList.addEventListener('scroll', hideTabContextMenu);

  // Tab right-click context menu actions
  el.tabContextMenu.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-tab-action]');
    if (!btn || btn.disabled) return;
    const action = btn.getAttribute('data-tab-action');
    const tab = state.tabs.find((x) => x.id === contextMenuTabId);
    hideTabContextMenu();
    if (!tab) return;

    try {
      if (action === 'copy-name') {
        const name = tab.filePath ? basename(tab.filePath) : tab.title;
        await platform.copyText(name);
        showToast(`Copied: ${name}`);
      } else if (action === 'copy-path' && tab.filePath) {
        await platform.copyText(tab.filePath);
        showToast(`Copied: ${tab.filePath}`);
      } else if (action === 'copy-dir' && tab.filePath) {
        const dir = getDirOf(tab.filePath);
        await platform.copyText(dir);
        showToast(`Copied: ${dir}`);
      } else if (action === 'open-dir' && tab.filePath) {
        await platform.openContainingFolder(tab.filePath);
      }
    } catch (err) {
      console.error('Tab context action failed:', err);
      showToast(`Action failed: ${err}`);
    }
  });

  // Menu actions
  el.menuDropdown.addEventListener('click', (e) => {
    const item = e.target.closest('[data-action]');
    if (!item) return;
    el.menuDropdown.classList.add('hidden');
    const action = item.getAttribute('data-action');
    switch (action) {
      case 'new-note':
        createNewNote();
        break;
      case 'open-files':
      case 'import-files':
        handleOpenFiles();
        break;
      case 'save':
        saveTab();
        break;
      case 'save-as':
        saveTabAs();
        break;
      case 'rename':
        renameActiveNote();
        break;
      case 'import-folder':
        handleImportFolder();
        break;
      case 'export-zip':
        handleExportZip();
        break;
      case 'find-replace':
        if (state.mode === 'viewer') {
          state.mode = 'edit';
          updateModeUI();
        }
        editor.openSearch();
        break;
      case 'toggle-theme':
        state.theme = state.theme === 'dark' ? 'light' : 'dark';
        updateThemeUI();
        scheduleSessionSave();
        break;
      case 'open-settings':
        openSettingsModal();
        break;
      case 'open-help':
        platform.openURL('https://riasoft.net/help/md-editor');
        break;
      case 'open-about':
        el.modalAbout.classList.remove('hidden');
        break;
    }
  });

  // Topbar controls
  el.btnSidebarToggle.addEventListener('click', () => {
    state.sidebarOpen = !state.sidebarOpen;
    updateSidebarUI();
    scheduleSessionSave();
  });

  el.btnOpen.addEventListener('click', handleOpenFiles);
  el.btnSave.addEventListener('click', () => saveTab());
  el.btnSaveAs.addEventListener('click', () => saveTabAs());
  el.btnNewTab.addEventListener('click', createNewNote);

  el.btnModeViewer.addEventListener('click', () => {
    state.mode = 'viewer';
    updateModeUI();
  });
  el.btnModeEditor.addEventListener('click', () => {
    state.mode = 'edit';
    updateModeUI();
  });

  el.btnTheme.addEventListener('click', () => {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    updateThemeUI();
    scheduleSessionSave();
  });

  el.btnSettings.addEventListener('click', openSettingsModal);

  // Sidebar sort & tags
  el.sidebarSort.addEventListener('change', () => {
    state.sortBy = el.sidebarSort.value;
    renderSidebarNotes();
    scheduleSessionSave();
  });

  el.btnClearTag.addEventListener('click', () => {
    state.activeTag = null;
    renderTags();
    renderSidebarNotes();
  });

  // Global search
  el.btnGlobalSearch.addEventListener('click', runGlobalSearch);
  el.globalSearchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') runGlobalSearch();
  });

  // Formatting toolbar
  el.formatBar.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-fmt]');
    if (!btn) return;
    editor.applyFormat(btn.getAttribute('data-fmt'));
  });

  // Settings modal actions
  el.btnLangBrowse.addEventListener('click', async () => {
    try {
      const langFile = await platform.browseLangFile();
      if (langFile) {
        pendingLanguage = langFile;
        el.settingsLangInput.value = langFile;
      }
    } catch (err) {
      showToast(`Language browse failed: ${err}`);
    }
  });

  el.btnLangEn.addEventListener('click', () => {
    pendingLanguage = 'english';
    el.settingsLangInput.value = 'english';
  });

  el.btnAssocRegister.addEventListener('click', async () => {
    try {
      await platform.registerFileAssociation();
      await refreshAssocUI();
      showToast(t('settings.assoc_registered'));
    } catch (err) {
      showToast(`Association failed: ${err}`);
    }
  });

  el.btnAssocUnregister.addEventListener('click', async () => {
    try {
      await platform.unregisterFileAssociation();
      await refreshAssocUI();
      showToast(t('settings.assoc_not_registered'));
    } catch (err) {
      showToast(`Unregister failed: ${err}`);
    }
  });

  el.btnSettingsApply.addEventListener('click', async () => {
    const checked = document.querySelector('input[name="startup-mode"]:checked');
    const startupType = checked ? checked.value : 'viewer';
    currentConfig = {
      startupType,
      language: pendingLanguage || 'english',
    };
    try {
      await platform.writeConfig(currentConfig);
      await applyLanguage(currentConfig.language);
      state.mode = startupType;
      updateModeUI();
      el.modalSettings.classList.add('hidden');
      showToast('Settings saved');
    } catch (err) {
      showToast(`Could not save settings: ${err}`);
    }
  });

  // About external link
  el.aboutLink.addEventListener('click', (e) => {
    e.preventDefault();
    platform.openURL('http://www.riasoft.net');
  });

  // Close modals
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-close-modal');
      document.getElementById(id)?.classList.add('hidden');
    });
  });

  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop && backdrop.id !== 'modal-unsaved') {
        backdrop.classList.add('hidden');
      }
    });
  });

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    const ctrl = e.ctrlKey || e.metaKey;
    if (!ctrl) return;
    const key = e.key.toLowerCase();

    if (key === 's' && e.shiftKey) {
      e.preventDefault();
      saveTabAs();
    } else if (key === 's') {
      e.preventDefault();
      saveTab();
    } else if (key === 'o') {
      e.preventDefault();
      handleOpenFiles();
    } else if (key === 'n') {
      e.preventDefault();
      createNewNote();
    } else if (key === 'w') {
      e.preventDefault();
      if (state.activeTabId) closeTabWithConfirm(state.activeTabId);
    } else if (key === 'b' && state.mode === 'edit') {
      e.preventDefault();
      editor.applyFormat('bold');
    } else if (key === 'i' && state.mode === 'edit') {
      e.preventDefault();
      editor.applyFormat('italic');
    } else if (key === 'e' && e.shiftKey) {
      e.preventDefault();
      state.mode = state.mode === 'viewer' ? 'edit' : 'viewer';
      updateModeUI();
    }
  });

  // Warn before window close if dirty
  window.addEventListener('beforeunload', (e) => {
    state.saveSession();
    if (state.tabs.some((tab) => tab.isDirty)) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  // Listen for files opened via second instance (Windows Explorer double-click) or Drag & Drop
  platform.onFilesOpen((entries) => {
    openFileEntries(entries);
  });
}

async function bootstrap() {
  refreshIcons();

  // 1. Load previous UI preferences & session
  const restored = state.loadSession();

  // 2. Load portable md-viewer.ini config (StartupType defaults to "viewer")
  try {
    currentConfig = await platform.readConfig();
  } catch (err) {
    console.warn('Using default config:', err);
  }
  state.mode = currentConfig.startupType === 'edit' ? 'edit' : 'viewer';
  await applyLanguage(currentConfig.language || 'english');

  // 3. Init CodeMirror 6 editor
  editor = new MarkdownCodeEditor(el.cmHost, {
    isDark: state.theme === 'dark',
    onChange: (newText) => {
      const tab = state.getActiveTab();
      if (!tab) return;
      const wasDirty = tab.isDirty;
      state.updateTabContent(tab.id, newText);
      renderMarkdown(el.previewContent, newText);
      updateStatusBar();
      if (wasDirty !== tab.isDirty) {
        renderTabs();
        renderSidebarNotes();
      }
      scheduleSessionSave();
    },
  });

  bindPreviewLinks(el.previewContent, (url) => {
    platform.openURL(url).catch(() => {});
  });

  initResizer();
  bindEvents();

  // 4. Refresh any disk-backed restored tabs that are not dirty
  for (const tab of state.tabs) {
    if (tab.filePath && !tab.isDirty) {
      try {
        const fresh = await platform.readFile(tab.filePath);
        tab.content = fresh.content;
        tab.savedContent = fresh.content;
        tab.isDirty = false;
      } catch {
        // Keep cached copy if file moved
      }
    }
  }

  // 5. Open CLI startup files (e.g. double-clicking a .md file in Windows)
  const startupFiles = await platform.getStartupFiles();
  if (startupFiles.length > 0) {
    openFileEntries(startupFiles);
  } else if (!restored || state.tabs.length === 0) {
    const welcome = state.createTab({
      title: 'Welcome.md',
      content: `# MD Editor\n\n- **Open multiple \`.md\` files** as tabs (or drag & drop them onto this window).\n- **Viewer / Edit** mode switch in the top bar (startup mode is stored in \`md-editor.ini\`).\n- **Save (\`Ctrl+S\`)** overwrites the opened file directly; **Save As (\`Ctrl+Shift+S\`)** saves to a new file.\n- **Right-click any tab** to copy file name, full path, folder path, or open the containing folder.\n- Enable **Windows \`.md\` file association** from **Settings** (no admin rights required).\n`,
    });
    state.activeTabId = welcome.id;
  }

  updateThemeUI();
  updateModeUI();
  updateSidebarUI();
  syncEditorAndPreviewToActiveTab();
}

bootstrap();
