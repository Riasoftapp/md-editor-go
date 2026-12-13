import { Events } from '@wailsio/runtime';
import * as AppService from '../bindings/md-editor-go/appservice.js';

function isWailsRuntime() {
  return typeof window !== 'undefined' && typeof window.wails !== 'undefined' || (typeof window !== 'undefined' && Boolean(window._wails?.Call));
}

async function safeCall(fn, fallback) {
  try {
    return await fn();
  } catch (err) {
    if (!isWailsRuntime()) {
      return typeof fallback === 'function' ? fallback() : fallback;
    }
    throw err;
  }
}

export const platform = {
  async getStartupFiles() {
    const res = await safeCall(() => AppService.GetStartupFiles(), []);
    return Array.isArray(res) ? res : [];
  },

  async readFile(path) {
    return AppService.ReadFile(path);
  },

  async writeFile(path, content) {
    return safeCall(() => AppService.WriteFile(path, content), undefined);
  },

  async openFilesDialog() {
    const res = await safeCall(() => AppService.OpenFilesDialog(), []);
    return Array.isArray(res) ? res : [];
  },

  async saveFileDialog(defaultFilename, defaultDir = '') {
    return safeCall(() => AppService.SaveFileDialog(defaultFilename, defaultDir), '');
  },

  async importFolderDialog() {
    const res = await safeCall(() => AppService.ImportFolderDialog(), []);
    return Array.isArray(res) ? res : [];
  },

  async exportZipDialog(notes) {
    return safeCall(() => AppService.ExportZipDialog(notes), '');
  },

  async readConfig() {
    return safeCall(() => AppService.ReadConfig(), {
      startupType: 'viewer',
      language: 'english',
    });
  },

  async writeConfig(cfg) {
    return safeCall(() => AppService.WriteConfig(cfg), undefined);
  },

  async browseLangFile() {
    return safeCall(() => AppService.BrowseLangFile(), '');
  },

  async loadLangFile(langName) {
    return safeCall(() => AppService.LoadLangFile(langName), '');
  },

  async openURL(url) {
    return safeCall(
      () => AppService.OpenURL(url),
      () => window.open(url, '_blank', 'noopener,noreferrer')
    );
  },

  async setWindowTitle(title) {
    return safeCall(() => AppService.SetWindowTitle(title), undefined);
  },

  async getFileAssociationStatus() {
    return safeCall(() => AppService.GetFileAssociationStatus(), {
      supported: false,
      registered: false,
      exePath: '',
    });
  },

  async registerFileAssociation() {
    return safeCall(() => AppService.RegisterFileAssociation(), undefined);
  },

  async unregisterFileAssociation() {
    return safeCall(() => AppService.UnregisterFileAssociation(), undefined);
  },

  async copyText(text) {
    try {
      if (isWailsRuntime()) {
        await AppService.CopyText(text);
        return;
      }
    } catch {
      // fall through to browser clipboard
    }
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
  },

  async openContainingFolder(filePath) {
    return safeCall(() => AppService.OpenContainingFolder(filePath), undefined);
  },

  onFilesOpen(callback) {
    return Events.On('files:open', (event) => {
      let data = event?.data;
      if (Array.isArray(data) && data.length === 1 && Array.isArray(data[0])) {
        data = data[0];
      }
      if (Array.isArray(data) && data.length > 0) {
        callback(data);
      }
    });
  },
};
