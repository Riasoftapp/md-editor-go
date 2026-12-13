//go:build windows

package main

import (
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"

	"golang.org/x/sys/windows/registry"
)

const (
	progID          = "RiaSoft.MDEditor.Markdown"
	progDescription = "Markdown Document (MD Editor)"
)

var (
	shell32            = syscall.NewLazyDLL("shell32.dll")
	procSHChangeNotify = shell32.NewProc("SHChangeNotify")
)

func notifyShellAssocChanged() {
	const (
		shcneAssocChanged = 0x08000000
		shcnfIdList       = 0x0000
	)
	procSHChangeNotify.Call(shcneAssocChanged, shcnfIdList, 0, 0)
}

func getFileAssociationStatusPlatform() (FileAssocStatus, error) {
	exePath, err := os.Executable()
	if err != nil {
		return FileAssocStatus{}, err
	}

	status := FileAssocStatus{
		Supported: true,
		ExePath:   exePath,
	}

	k, err := registry.OpenKey(registry.CURRENT_USER, `Software\Classes\`+progID+`\shell\open\command`, registry.QUERY_VALUE)
	if err != nil {
		return status, nil
	}
	defer k.Close()

	cmd, _, err := k.GetStringValue("")
	if err != nil {
		return status, nil
	}

	expected := fmt.Sprintf(`"%s" "%%1"`, exePath)
	if strings.EqualFold(strings.TrimSpace(cmd), strings.TrimSpace(expected)) {
		extKey, err := registry.OpenKey(registry.CURRENT_USER, `Software\Classes\.md`, registry.QUERY_VALUE)
		if err == nil {
			defer extKey.Close()
			val, _, err := extKey.GetStringValue("")
			if err == nil && val == progID {
				status.Registered = true
			}
		}
	}

	return status, nil
}

func registerFileAssociationPlatform() error {
	exePath, err := os.Executable()
	if err != nil {
		return fmt.Errorf("cannot determine executable path: %w", err)
	}

	// 1. Register ProgID under HKCU\Software\Classes (no admin rights required)
	progKey, _, err := registry.CreateKey(registry.CURRENT_USER, `Software\Classes\`+progID, registry.SET_VALUE)
	if err != nil {
		return fmt.Errorf("failed to create ProgID key: %w", err)
	}
	_ = progKey.SetStringValue("", progDescription)
	progKey.Close()

	iconKey, _, err := registry.CreateKey(registry.CURRENT_USER, `Software\Classes\`+progID+`\DefaultIcon`, registry.SET_VALUE)
	if err != nil {
		return fmt.Errorf("failed to create DefaultIcon key: %w", err)
	}
	_ = iconKey.SetStringValue("", fmt.Sprintf(`"%s",0`, exePath))
	iconKey.Close()

	cmdKey, _, err := registry.CreateKey(registry.CURRENT_USER, `Software\Classes\`+progID+`\shell\open\command`, registry.SET_VALUE)
	if err != nil {
		return fmt.Errorf("failed to create open command key: %w", err)
	}
	_ = cmdKey.SetStringValue("", fmt.Sprintf(`"%s" "%%1"`, exePath))
	cmdKey.Close()

	// 2. Associate .md and .markdown extensions with ProgID
	for _, ext := range []string{".md", ".markdown"} {
		extKey, _, err := registry.CreateKey(registry.CURRENT_USER, `Software\Classes\`+ext, registry.SET_VALUE)
		if err != nil {
			return fmt.Errorf("failed to create %s key: %w", ext, err)
		}
		_ = extKey.SetStringValue("", progID)
		_ = extKey.SetStringValue("PerceivedType", "text")
		_ = extKey.SetStringValue("Content Type", "text/markdown")
		extKey.Close()

		owpKey, _, err := registry.CreateKey(registry.CURRENT_USER, `Software\Classes\`+ext+`\OpenWithProgids`, registry.SET_VALUE)
		if err == nil {
			_ = owpKey.SetStringValue(progID, "")
			owpKey.Close()
		}
	}

	// 3. Register under Applications for "Open with" menu visibility
	appCmdKey, _, err := registry.CreateKey(registry.CURRENT_USER, `Software\Classes\Applications\md-editor.exe\shell\open\command`, registry.SET_VALUE)
	if err == nil {
		_ = appCmdKey.SetStringValue("", fmt.Sprintf(`"%s" "%%1"`, exePath))
		appCmdKey.Close()
	}

	notifyShellAssocChanged()
	return nil
}

func unregisterFileAssociationPlatform() error {
	for _, ext := range []string{".md", ".markdown"} {
		if k, err := registry.OpenKey(registry.CURRENT_USER, `Software\Classes\`+ext, registry.QUERY_VALUE|registry.SET_VALUE); err == nil {
			val, _, err := k.GetStringValue("")
			if err == nil && val == progID {
				_ = k.DeleteValue("")
			}
			k.Close()
		}
		if owp, err := registry.OpenKey(registry.CURRENT_USER, `Software\Classes\`+ext+`\OpenWithProgids`, registry.SET_VALUE); err == nil {
			_ = owp.DeleteValue(progID)
			owp.Close()
		}
	}

	// Clean ProgID subkeys deepest-first
	for _, sub := range []string{
		`Software\Classes\` + progID + `\shell\open\command`,
		`Software\Classes\` + progID + `\shell\open`,
		`Software\Classes\` + progID + `\shell`,
		`Software\Classes\` + progID + `\DefaultIcon`,
		`Software\Classes\` + progID,
	} {
		_ = registry.DeleteKey(registry.CURRENT_USER, sub)
	}

	notifyShellAssocChanged()
	return nil
}

func openContainingFolderPlatform(filePath string) error {
	abs, err := filepath.Abs(filePath)
	if err != nil {
		abs = filePath
	}
	if _, err := os.Stat(abs); err == nil {
		// Opens Explorer and highlights the file directly
		return exec.Command("explorer.exe", "/select,"+abs).Start()
	}
	dir := filepath.Dir(abs)
	if info, err := os.Stat(dir); err == nil && info.IsDir() {
		return exec.Command("explorer.exe", dir).Start()
	}
	return fmt.Errorf("folder not found: %s", dir)
}
