//go:build !windows

package main

import (
	"errors"
	"os/exec"
	"path/filepath"
	"runtime"
)

func getFileAssociationStatusPlatform() (FileAssocStatus, error) {
	return FileAssocStatus{Supported: false, Registered: false}, nil
}

func registerFileAssociationPlatform() error {
	return errors.New("file association management is only supported on Windows")
}

func unregisterFileAssociationPlatform() error {
	return errors.New("file association management is only supported on Windows")
}

func openContainingFolderPlatform(filePath string) error {
	abs, err := filepath.Abs(filePath)
	if err != nil {
		abs = filePath
	}
	if runtime.GOOS == "darwin" {
		return exec.Command("open", "-R", abs).Start()
	}
	return exec.Command("xdg-open", filepath.Dir(abs)).Start()
}
