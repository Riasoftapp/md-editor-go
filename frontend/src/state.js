const LS_KEY = 'md_viewer_go_session_v1';

let idCounter = 1;
function nextId() {
  return `tab_${Date.now()}_${idCounter++}`;
}

export function basename(filePath) {
  if (!filePath) return 'Untitled.md';
  const parts = filePath.split(/[\\/]/);
  return parts[parts.length - 1] || filePath;
}

export function normalizePathKey(filePath) {
  if (!filePath) return '';
  return filePath.replace(/\//g, '\\').toLowerCase();
}

export function extractTags(text) {
  const tags = new Set();
  if (!text) return tags;
  const regex = /(?:^|\s)#([a-zA-Z0-9_\u00C0-\u024F\u011E\u011F\u0130\u0131\u015E\u015F-]+)/g;
  let match;
  while ((match = regex.exec(text)) !== null) {
    tags.add(match[1].toLowerCase());
  }
  return tags;
}

export class AppState {
  constructor() {
    this.tabs = [];
    this.activeTabId = null;
    this.mode = 'viewer'; // 'viewer' | 'edit' (overridden from INI on startup)
    this.theme = 'light';
    this.sidebarOpen = false;
    this.sortBy = 'modified'; // 'modified' | 'name' | 'created'
    this.activeTag = null;
    this.splitPercent = 50;
  }

  createTab({ title, filePath = '', content = '', savedContent = null, pinned = false } = {}) {
    const now = Date.now();
    const effectiveTitle = title || (filePath ? basename(filePath) : this.nextUntitledName());
    const effectiveSaved = savedContent !== null ? savedContent : content;
    const tab = {
      id: nextId(),
      title: effectiveTitle,
      filePath,
      content,
      savedContent: effectiveSaved,
      isDirty: content !== effectiveSaved,
      pinned,
      createdAt: now,
      updatedAt: now,
      editorState: null,
    };
    this.tabs.push(tab);
    return tab;
  }

  nextUntitledName() {
    const existing = new Set(this.tabs.map((t) => t.title.toLowerCase()));
    if (!existing.has('untitled.md')) return 'Untitled.md';
    let n = 2;
    while (existing.has(`untitled-${n}.md`)) n++;
    return `Untitled-${n}.md`;
  }

  getActiveTab() {
    return this.tabs.find((t) => t.id === this.activeTabId) || null;
  }

  findTabByPath(filePath) {
    const key = normalizePathKey(filePath);
    if (!key) return null;
    return this.tabs.find((t) => normalizePathKey(t.filePath) === key) || null;
  }

  openOrFocusFile(filePath, content) {
    const existing = this.findTabByPath(filePath);
    if (existing) {
      if (!existing.isDirty && existing.content !== content) {
        existing.content = content;
        existing.savedContent = content;
        existing.editorState = null;
        existing.updatedAt = Date.now();
      }
      this.activeTabId = existing.id;
      return { tab: existing, created: false };
    }

    // If there is only a single clean empty Untitled tab, replace it
    if (
      this.tabs.length === 1 &&
      !this.tabs[0].filePath &&
      !this.tabs[0].isDirty &&
      this.tabs[0].content.trim() === ''
    ) {
      const first = this.tabs[0];
      first.filePath = filePath;
      first.title = basename(filePath);
      first.content = content;
      first.savedContent = content;
      first.isDirty = false;
      first.editorState = null;
      first.updatedAt = Date.now();
      this.activeTabId = first.id;
      return { tab: first, created: false };
    }

    const tab = this.createTab({
      title: basename(filePath),
      filePath,
      content,
      savedContent: content,
    });
    this.activeTabId = tab.id;
    return { tab, created: true };
  }

  updateTabContent(tabId, newContent) {
    const tab = this.tabs.find((t) => t.id === tabId);
    if (!tab) return;
    tab.content = newContent;
    tab.isDirty = tab.content !== tab.savedContent;
    tab.updatedAt = Date.now();
  }

  markTabSaved(tabId, filePath) {
    const tab = this.tabs.find((t) => t.id === tabId);
    if (!tab) return;
    if (filePath) {
      tab.filePath = filePath;
      tab.title = basename(filePath);
    }
    tab.savedContent = tab.content;
    tab.isDirty = false;
    tab.updatedAt = Date.now();
  }

  removeTab(tabId) {
    const idx = this.tabs.findIndex((t) => t.id === tabId);
    if (idx === -1) return;
    this.tabs.splice(idx, 1);
    if (this.activeTabId === tabId) {
      if (this.tabs.length === 0) {
        const fresh = this.createTab({ content: '' });
        this.activeTabId = fresh.id;
      } else {
        const nextIdx = Math.min(idx, this.tabs.length - 1);
        this.activeTabId = this.tabs[nextIdx].id;
      }
    }
  }

  getAllTags() {
    const set = new Set();
    for (const tab of this.tabs) {
      for (const tag of extractTags(tab.content)) {
        set.add(tag);
      }
    }
    return [...set].sort();
  }

  getFilteredSortedTabs() {
    let list = [...this.tabs];
    if (this.activeTag) {
      list = list.filter((tab) => extractTags(tab.content).has(this.activeTag));
    }
    list.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      if (this.sortBy === 'name') return a.title.localeCompare(b.title);
      if (this.sortBy === 'created') return b.createdAt - a.createdAt;
      return b.updatedAt - a.updatedAt;
    });
    return list;
  }

  searchAllTabs(query) {
    const q = (query || '').trim().toLowerCase();
    if (!q) return [];
    const results = [];
    for (const tab of this.tabs) {
      const idx = tab.content.toLowerCase().indexOf(q);
      const titleMatch = tab.title.toLowerCase().includes(q);
      if (idx !== -1 || titleMatch) {
        let snippet = '';
        if (idx !== -1) {
          const start = Math.max(0, idx - 45);
          const end = Math.min(tab.content.length, idx + q.length + 75);
          snippet = (start > 0 ? '...' : '') + tab.content.slice(start, end).replace(/\s+/g, ' ') + (end < tab.content.length ? '...' : '');
        } else {
          snippet = tab.content.slice(0, 100).replace(/\s+/g, ' ');
        }
        results.push({ tab, snippet });
      }
    }
    return results;
  }

  saveSession() {
    try {
      const payload = {
        theme: this.theme,
        sidebarOpen: this.sidebarOpen,
        sortBy: this.sortBy,
        splitPercent: this.splitPercent,
        activeTabId: this.activeTabId,
        tabs: this.tabs.map((t) => ({
          id: t.id,
          title: t.title,
          filePath: t.filePath,
          content: t.content,
          savedContent: t.savedContent,
          pinned: t.pinned,
          createdAt: t.createdAt,
          updatedAt: t.updatedAt,
        })),
      };
      localStorage.setItem(LS_KEY, JSON.stringify(payload));
    } catch (err) {
      console.warn('Could not persist session:', err);
    }
  }

  loadSession() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (data.theme === 'dark' || data.theme === 'light') this.theme = data.theme;
      if (typeof data.sidebarOpen === 'boolean') this.sidebarOpen = data.sidebarOpen;
      if (data.sortBy) this.sortBy = data.sortBy;
      if (typeof data.splitPercent === 'number') {
        this.splitPercent = Math.min(80, Math.max(20, data.splitPercent));
      }
      if (Array.isArray(data.tabs) && data.tabs.length > 0) {
        this.tabs = data.tabs.map((t) => ({
          id: t.id || nextId(),
          title: t.title || basename(t.filePath),
          filePath: t.filePath || '',
          content: typeof t.content === 'string' ? t.content : '',
          savedContent: typeof t.savedContent === 'string' ? t.savedContent : (t.content || ''),
          isDirty: (t.content || '') !== (typeof t.savedContent === 'string' ? t.savedContent : (t.content || '')),
          pinned: Boolean(t.pinned),
          createdAt: t.createdAt || Date.now(),
          updatedAt: t.updatedAt || Date.now(),
          editorState: null,
        }));
        const found = this.tabs.find((t) => t.id === data.activeTabId);
        this.activeTabId = found ? found.id : this.tabs[0].id;
        return true;
      }
    } catch (err) {
      console.warn('Could not load session:', err);
    }
    return false;
  }
}
