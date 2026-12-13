import { Events } from '@wailsio/runtime';
import * as AppService from '../bindings/md-viewer-go/appservice.js';

export const platform = {
  async getStartupFiles() {
    const res = await AppService.GetStartupFiles();
    return Array.isArray(res) ? res : [];
  },

  async readFile(path) {
    return AppService.ReadFile(path);
  },

  async writeFile(path, content) {
    return AppService.WriteFile(path, content);
  },

  async openFilesDialog() {
    const res = await AppService.OpenFilesDialog();
    return Array.isArray(res) ? res : [];
  },

  async saveFileDialog(defaultFilename, defaultDir = '') {
    return AppService.SaveFileDialog(defaultFilename, defaultDir);
  },

  async importFolderDialog() {
    const res = await AppService.ImportFolderDialog();
    return Array.isArray(res) ? res : [];
  },

  async exportZipDialog(notes) {
    return AppService.ExportZipDialog(notes);
  },

  async readConfig() {
    return AppService.ReadConfig();
  },

  async writeConfig(cfg) {
    return AppService.WriteConfig(cfg);
  },

  async browseLangFile() {
    return AppService.BrowseLangFile();
  },

  async loadLangFile(langName) {
    return AppService.LoadLangFile(langName);
  },

  async openURL(url) {
    return AppService.OpenURL(url);
  },

  async setWindowTitle(title) {
    return AppService.SetWindowTitle(title);
  },

  async getFileAssociationStatus() {
    return AppService.GetFileAssociationStatus();
  },

  async registerFileAssociation() {
    return AppService.RegisterFileAssociation();
  },

  async unregisterFileAssociation() {
    return AppService.UnregisterFileAssociation();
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
