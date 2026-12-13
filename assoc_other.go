//go:build !windows

package main

import "errors"

func getFileAssociationStatusPlatform() (FileAssocStatus, error) {
	return FileAssocStatus{Supported: false, Registered: false}, nil
}

func registerFileAssociationPlatform() error {
	return errors.New("file association management is only supported on Windows")
}

func unregisterFileAssociationPlatform() error {
	return errors.New("file association management is only supported on Windows")
}
