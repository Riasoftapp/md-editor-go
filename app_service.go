package main

import (
	"archive/zip"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
	"sync"

	"github.com/wailsapp/wails/v3/pkg/application"
)

type FileEntry struct {
	Path    string `json:"path"`
	Name    string `json:"name"`
	Content string `json:"content"`
}

type ExportNote struct {
	Name    string `json:"name"`
	Content string `json:"content"`
}

type AppConfig struct {
	StartupType string `json:"startupType"` // "viewer" | "edit"
	Language    string `json:"language"`    // "english" | "md-viewer-tr.lang"
}

type FileAssocStatus struct {
	Supported  bool   `json:"supported"`
	Registered bool   `json:"registered"`
	ExePath    string `json:"exePath"`
}

type AppService struct {
	app          *application.App
	window       *application.WebviewWindow
	mu           sync.Mutex
	startupFiles []FileEntry
}

func NewAppService(startupArgs []string) *AppService {
	svc := &AppService{}
	svc.startupFiles = loadPathsAsEntries(startupArgs, "")
	return svc
}

func (s *AppService) attach(app *application.App, window *application.WebviewWindow) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.app = app
	s.window = window
}

func isSupportedTextExt(path string) bool {
	ext := strings.ToLower(filepath.Ext(path))
	return ext == ".md" || ext == ".markdown" || ext == ".mdown" || ext == ".mkd" || ext == ".txt"
}

func loadPathsAsEntries(args []string, workingDir string) []FileEntry {
	var entries []FileEntry
	seen := make(map[string]bool)

	addFile := func(p string) {
		abs, err := filepath.Abs(p)
		if err != nil {
			abs = p
		}
		key := strings.ToLower(abs)
		if seen[key] {
			return
		}
		data, err := os.ReadFile(abs)
		if err != nil {
			return
		}
		seen[key] = true
		entries = append(entries, FileEntry{
			Path:    abs,
			Name:    filepath.Base(abs),
			Content: string(data),
		})
	}

	for _, raw := range args {
		trimmed := strings.TrimSpace(raw)
		if trimmed == "" || strings.HasPrefix(trimmed, "-") {
			continue
		}
		candidate := trimmed
		if !filepath.IsAbs(candidate) && workingDir != "" {
			candidate = filepath.Join(workingDir, candidate)
		}
		info, err := os.Stat(candidate)
		if err != nil {
			continue
		}
		if info.IsDir() {
			_ = filepath.WalkDir(candidate, func(p string, d fs.DirEntry, err error) error {
				if err != nil || d.IsDir() {
					return nil
				}
				if isSupportedTextExt(p) {
					addFile(p)
				}
				return nil
			})
		} else {
			addFile(candidate)
		}
	}

	return entries
}

func (s *AppService) GetStartupFiles() []FileEntry {
	s.mu.Lock()
	defer s.mu.Unlock()
	out := make([]FileEntry, len(s.startupFiles))
	copy(out, s.startupFiles)
	return out
}

func (s *AppService) ReadFile(path string) (FileEntry, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return FileEntry{}, err
	}
	abs, err := filepath.Abs(path)
	if err != nil {
		abs = path
	}
	return FileEntry{
		Path:    abs,
		Name:    filepath.Base(abs),
		Content: string(data),
	}, nil
}

func (s *AppService) WriteFile(path string, content string) error {
	if strings.TrimSpace(path) == "" {
		return errors.New("file path is empty")
	}
	return os.WriteFile(path, []byte(content), 0644)
}

func (s *AppService) OpenFilesDialog() ([]FileEntry, error) {
	dialog := s.app.Dialog.OpenFile().
		SetTitle("Open Markdown Files").
		AddFilter("Markdown & Text (*.md, *.markdown, *.txt)", "*.md;*.markdown;*.mdown;*.txt").
		AddFilter("All Files (*.*)", "*.*").
		CanChooseFiles(true)

	if s.window != nil {
		dialog.AttachToWindow(s.window)
	}

	paths, err := dialog.PromptForMultipleSelection()
	if err != nil {
		return nil, err
	}
	if len(paths) == 0 {
		return []FileEntry{}, nil
	}

	var entries []FileEntry
	for _, p := range paths {
		entry, err := s.ReadFile(p)
		if err != nil {
			return nil, fmt.Errorf("failed reading %s: %w", p, err)
		}
		entries = append(entries, entry)
	}
	return entries, nil
}

func (s *AppService) SaveFileDialog(defaultFilename string, defaultDir string) (string, error) {
	if strings.TrimSpace(defaultFilename) == "" {
		defaultFilename = "Untitled.md"
	}
	if filepath.Ext(defaultFilename) == "" {
		defaultFilename += ".md"
	}

	dialog := s.app.Dialog.SaveFile().
		SetMessage("Save Markdown File").
		SetFilename(defaultFilename).
		AddFilter("Markdown (*.md)", "*.md").
		AddFilter("Text (*.txt)", "*.txt").
		AddFilter("All Files (*.*)", "*.*")

	if strings.TrimSpace(defaultDir) != "" {
		if info, err := os.Stat(defaultDir); err == nil && info.IsDir() {
			dialog.SetDirectory(defaultDir)
		}
	}
	if s.window != nil {
		dialog.AttachToWindow(s.window)
	}

	return dialog.PromptForSingleSelection()
}

func (s *AppService) ImportFolderDialog() ([]FileEntry, error) {
	dialog := s.app.Dialog.OpenFile().
		SetTitle("Select Folder to Import").
		CanChooseDirectories(true).
		CanChooseFiles(false)

	if s.window != nil {
		dialog.AttachToWindow(s.window)
	}

	folderPath, err := dialog.PromptForSingleSelection()
	if err != nil || folderPath == "" {
		return []FileEntry{}, err
	}

	return loadPathsAsEntries([]string{folderPath}, ""), nil
}

func (s *AppService) ExportZipDialog(notes []ExportNote) (string, error) {
	if len(notes) == 0 {
		return "", errors.New("no notes to export")
	}

	dialog := s.app.Dialog.SaveFile().
		SetMessage("Export All Notes as ZIP").
		SetFilename("markdown-notes.zip").
		AddFilter("ZIP Archive (*.zip)", "*.zip")

	if s.window != nil {
		dialog.AttachToWindow(s.window)
	}

	savePath, err := dialog.PromptForSingleSelection()
	if err != nil || savePath == "" {
		return "", err
	}
	if !strings.HasSuffix(strings.ToLower(savePath), ".zip") {
		savePath += ".zip"
	}

	f, err := os.Create(savePath)
	if err != nil {
		return "", err
	}
	defer f.Close()

	zw := zip.NewWriter(f)
	usedNames := make(map[string]int)

	for _, note := range notes {
		name := strings.TrimSpace(note.Name)
		if name == "" {
			name = "Untitled.md"
		}
		if !isSupportedTextExt(name) {
			name += ".md"
		}
		// Ensure unique names inside ZIP
		lower := strings.ToLower(name)
		if count, exists := usedNames[lower]; exists {
			usedNames[lower] = count + 1
			ext := filepath.Ext(name)
			base := strings.TrimSuffix(name, ext)
			name = fmt.Sprintf("%s-%d%s", base, count+1, ext)
		} else {
			usedNames[lower] = 1
		}

		w, err := zw.Create(name)
		if err != nil {
			_ = zw.Close()
			return "", err
		}
		if _, err := w.Write([]byte(note.Content)); err != nil {
			_ = zw.Close()
			return "", err
		}
	}

	if err := zw.Close(); err != nil {
		return "", err
	}
	return savePath, nil
}

func getExeDir() (string, error) {
	exe, err := os.Executable()
	if err != nil {
		return "", err
	}
	return filepath.Dir(exe), nil
}

func (s *AppService) GetConfigDir() (string, error) {
	return getExeDir()
}

func (s *AppService) ReadConfig() (AppConfig, error) {
	cfg := AppConfig{
		StartupType: "viewer",
		Language:    "english",
	}

	exeDir, err := getExeDir()
	if err != nil {
		return cfg, err
	}

	// Prefer md-viewer.ini, fall back to legacy md-editor.ini if present
	candidates := []string{
		filepath.Join(exeDir, "md-viewer.ini"),
		filepath.Join(exeDir, "md-editor.ini"),
	}

	var raw []byte
	for _, p := range candidates {
		if data, err := os.ReadFile(p); err == nil {
			raw = data
			break
		}
	}
	if len(raw) == 0 {
		return cfg, nil
	}

	for _, line := range strings.Split(string(raw), "\n") {
		trimmed := strings.TrimSpace(line)
		if trimmed == "" || strings.HasPrefix(trimmed, "[") || strings.HasPrefix(trimmed, ";") || strings.HasPrefix(trimmed, "#") {
			continue
		}
		parts := strings.SplitN(trimmed, "=", 2)
		if len(parts) != 2 {
			continue
		}
		key := strings.TrimSpace(parts[0])
		val := strings.TrimSpace(parts[1])
		switch strings.ToLower(key) {
		case "startuptype":
			lower := strings.ToLower(val)
			if lower == "viewer" || lower == "edit" {
				cfg.StartupType = lower
			}
		case "language":
			if val != "" {
				cfg.Language = val
			}
		}
	}

	return cfg, nil
}

func (s *AppService) WriteConfig(cfg AppConfig) error {
	exeDir, err := getExeDir()
	if err != nil {
		return err
	}

	startup := strings.ToLower(strings.TrimSpace(cfg.StartupType))
	if startup != "viewer" && startup != "edit" {
		startup = "viewer"
	}
	lang := strings.TrimSpace(cfg.Language)
	if lang == "" {
		lang = "english"
	}

	content := fmt.Sprintf("[General]\r\nStartupType=%s\r\nLanguage=%s\r\n", startup, lang)
	return os.WriteFile(filepath.Join(exeDir, "md-viewer.ini"), []byte(content), 0644)
}

func (s *AppService) BrowseLangFile() (string, error) {
	dialog := s.app.Dialog.OpenFile().
		SetTitle("Select Language File (.lang)").
		AddFilter("Language Files (*.lang)", "*.lang").
		CanChooseFiles(true)

	if s.window != nil {
		dialog.AttachToWindow(s.window)
	}

	selected, err := dialog.PromptForSingleSelection()
	if err != nil || selected == "" {
		return "", err
	}

	exeDir, err := getExeDir()
	if err != nil {
		return "", err
	}

	fileName := filepath.Base(selected)
	destPath := filepath.Join(exeDir, fileName)

	absSel, _ := filepath.Abs(selected)
	absDest, _ := filepath.Abs(destPath)
	if !strings.EqualFold(absSel, absDest) {
		data, err := os.ReadFile(selected)
		if err != nil {
			return "", err
		}
		if err := os.WriteFile(destPath, data, 0644); err != nil {
			return "", err
		}
	}

	return fileName, nil
}

func (s *AppService) LoadLangFile(langName string) (string, error) {
	trimmed := strings.TrimSpace(langName)
	if trimmed == "" || strings.EqualFold(trimmed, "english") {
		return "", nil
	}

	exeDir, err := getExeDir()
	if err == nil {
		p := filepath.Join(exeDir, trimmed)
		if data, err := os.ReadFile(p); err == nil {
			return string(data), nil
		}
	}

	// Fallback to working directory (helpful during dev)
	if data, err := os.ReadFile(trimmed); err == nil {
		return string(data), nil
	}

	return "", fmt.Errorf("language file not found: %s", trimmed)
}

func (s *AppService) OpenURL(url string) error {
	if s.app == nil {
		return errors.New("app not initialized")
	}
	return s.app.Browser.OpenURL(url)
}

func (s *AppService) SetWindowTitle(title string) {
	if s.window != nil {
		s.window.SetTitle(title)
	}
}

func (s *AppService) GetFileAssociationStatus() (FileAssocStatus, error) {
	return getFileAssociationStatusPlatform()
}

func (s *AppService) RegisterFileAssociation() error {
	return registerFileAssociationPlatform()
}

func (s *AppService) UnregisterFileAssociation() error {
	return unregisterFileAssociationPlatform()
}

func (s *AppService) CopyText(text string) error {
	if s.app == nil {
		return errors.New("app not initialized")
	}
	if !s.app.Clipboard.SetText(text) {
		return errors.New("failed to set clipboard text")
	}
	return nil
}

func (s *AppService) OpenContainingFolder(filePath string) error {
	if strings.TrimSpace(filePath) == "" {
		return errors.New("file has no path on disk")
	}
	return openContainingFolderPlatform(filePath)
}
