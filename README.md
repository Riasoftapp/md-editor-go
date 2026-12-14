# MD Editor (`md-editor-go`)

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Go](https://img.shields.io/badge/Go-1.26+-00ADD8?logo=go&logoColor=white)](https://go.dev/)
[![Wails v3](https://img.shields.io/badge/Wails-v3-red)](https://wails.io/)

**Language:** English | [Türkçe](README.tr.md)

> **Origin & Fork Attribution:**
> Originally inspired by and forked from [ThinkerDan/browser-markdown-editor](https://github.com/ThinkerDan/browser-markdown-editor), then previously ported to Tauri v2 + Rust in [Riasoftapp/md-editor](https://github.com/Riasoftapp/md-editor).
> This repository (`md-editor-go`) is a clean ground-up rewrite in **Go + Wails v3 + CodeMirror 6**, removing both **Rust/Tauri** and **Vite/npm** build chains for a fast, zero-bundler, 100% offline portable desktop app.

---

## Features

- **Multi-Tab `.md` Management + Single Instance:** Open multiple `.md` / `.markdown` / `.txt` files as tabs. When already running, double-clicking another `.md` file in Windows Explorer brings the existing window to the foreground and opens the file in a new tab (or focuses it if already open).
- **Native Windows `.md` File Association:** One-click **Set as Default for .md / Remove Association** inside Settings using `HKCU\Software\Classes` (no administrator rights required, works with portable `.exe`).
- **Configurable Startup Mode (Viewer / Edit):** Opens in **Viewer** (distraction-free full-screen preview) or **Edit** (split-pane CodeMirror 6 + live preview) mode based on portable `md-editor.ini` stored next to the `.exe`. Instant toggle via top bar or `Ctrl+Shift+E`.
- **Direct Save (`Ctrl+S`) & Save As (`Ctrl+Shift+S`):** Tracks each tab's file path and dirty state (`•` / `*`). `Save` overwrites disk-backed files directly without extra dialogs; `Save As` saves to a new file and rebinds the tab. Unsaved changes prompt before closing.
- **Tab Right-Click Context Menu:**
  - Copy File Name
  - Copy Full Path
  - Copy Folder Path
  - Open Containing Folder (opens Windows Explorer with the file highlighted via `explorer.exe /select`)
- **CodeMirror 6 Editor:** Markdown syntax highlighting, line numbers, active line highlight, multiple cursors, per-tab undo/redo history, built-in Find & Replace (`Ctrl+F`), bracket auto-closing, and formatting toolbar.
- **100% Offline & Secure Preview:** Powered by locally bundled `marked` (GFM), `DOMPurify` (XSS sanitization), and `lucide` SVG icons — zero CDN requests.
- **Note Organization & File Tools:** Collapsible sidebar, pinning, sorting, `#tag` filtering, global search across open tabs, drag & drop files/folders, recursive folder import, and Export All Notes as `.zip`.
- **Light & Dark Theme:** Clean Slate light/dark palettes using native system fonts (`Segoe UI`, `Cascadia Code` / `Consolas`).
- **Multi-Language Support:** Built-in English plus 6 external `.lang` files (`tr`, `de`, `es`, `fr`, `it`, `la`).

---

## Architecture (Zero Vite / Zero npm Build)

```text
md-editor-go/
├── main.go                    # Wails v3 app, SingleInstance, FileDrop, //go:embed all:frontend
├── app_service.go             # Go backend service (files, dialogs, folder walk, ZIP, INI, clipboard)
├── assoc_windows.go           # Windows HKCU .md association & Explorer /select
├── assoc_other.go             # Linux/macOS platform hooks
├── build.ps1                  # One-command portable Windows build (~2s, Go only)
├── clean-legacy-md-assoc.ps1  # Optional cleanup for legacy Tauri .md registry entries
├── md-editor-*.lang           # External language packs (tr, de, es, fr, it, la)
├── tests/validate-lang.mjs    # Language file key validator
└── frontend/
    ├── index.html             # Pure HTML + native <script type="importmap">
    ├── src/                   # Modular Vanilla ES6+ JS & CSS3 (no framework, no bundler)
    ├── vendor/                # Offline local ESM bundles (CodeMirror 6, marked, DOMPurify, lucide, Wails runtime)
    └── bindings/              # Auto-generated Wails v3 JS bindings
```

---

## Build & Run

### Prerequisites (Windows)
- [Go 1.26+](https://go.dev/)
- [Wails v3 CLI](https://wails.io/): `go install github.com/wailsapp/wails/v3/cmd/wails3@latest`
- Windows 10/11 (WebView2 Runtime)

### Commands

```powershell
# Build portable bin\md-editor.exe (~11.7 MB) + copy .lang files
powershell -ExecutionPolicy Bypass -File .\build.ps1

# Run Go unit tests
go test -v ./...

# Validate all .lang files (requires Node.js only for the test script)
node .\tests\validate-lang.mjs
```

### Linux Build
The same Go + frontend codebase builds on Linux (using WebKitGTK):

```bash
sudo apt install libgtk-3-dev libwebkit2gtk-4.1-dev gcc pkg-config
go build -tags production -o bin/md-editor .
```

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Ctrl+O` | Open Files (multi-select) |
| `Ctrl+S` | Save (overwrite directly) |
| `Ctrl+Shift+S` | Save As |
| `Ctrl+N` | New Note Tab |
| `Ctrl+W` | Close Active Tab |
| `Ctrl+F` | Find / Replace |
| `Ctrl+B` / `Ctrl+I` | Bold / Italic |
| `Ctrl+Shift+E` | Toggle Viewer / Edit Mode |

---

## Migrating from Legacy Tauri `Markdown Editor`

If you previously associated `.md` files with the older Tauri `Markdown Editor` (`C:\myapps\md-editor\md-editor.exe`), run the cleanup script once (no admin required):

```powershell
powershell -ExecutionPolicy Bypass -File .\clean-legacy-md-assoc.ps1
```

Then open `bin\md-editor.exe` → **Settings** → **Set as Default for .md**.

---

## License

MIT License — see [LICENSE](LICENSE). Based on [ThinkerDan/browser-markdown-editor](https://github.com/ThinkerDan/browser-markdown-editor).
