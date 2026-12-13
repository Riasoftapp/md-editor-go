package main

import (
	"os"
	"path/filepath"
	"testing"
)

func TestLoadPathsAsEntries(t *testing.T) {
	tmp := t.TempDir()

	fileA := filepath.Join(tmp, "note1.md")
	fileB := filepath.Join(tmp, "sub", "note2.txt")
	ignored := filepath.Join(tmp, "sub", "ignore.bin")

	if err := os.MkdirAll(filepath.Dir(fileB), 0755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(fileA, []byte("# Hello"), 0644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(fileB, []byte("plain text"), 0644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(ignored, []byte{0, 1, 2}, 0644); err != nil {
		t.Fatal(err)
	}

	// Load single file + duplicate + folder
	entries := loadPathsAsEntries([]string{fileA, fileA, filepath.Join(tmp, "sub")}, "")
	if len(entries) != 2 {
		t.Fatalf("expected 2 entries, got %d", len(entries))
	}
	if entries[0].Name != "note1.md" || entries[0].Content != "# Hello" {
		t.Fatalf("unexpected first entry: %+v", entries[0])
	}
	if entries[1].Name != "note2.txt" || entries[1].Content != "plain text" {
		t.Fatalf("unexpected second entry: %+v", entries[1])
	}
}

func TestReadWriteFile(t *testing.T) {
	tmp := t.TempDir()
	target := filepath.Join(tmp, "doc.md")

	svc := NewAppService(nil)
	if err := svc.WriteFile(target, "# Version 1"); err != nil {
		t.Fatalf("WriteFile v1 failed: %v", err)
	}

	got, err := svc.ReadFile(target)
	if err != nil {
		t.Fatalf("ReadFile v1 failed: %v", err)
	}
	if got.Content != "# Version 1" || got.Name != "doc.md" {
		t.Fatalf("unexpected ReadFile v1: %+v", got)
	}

	// Overwrite (Save)
	if err := svc.WriteFile(target, "# Version 2 (Updated)"); err != nil {
		t.Fatalf("WriteFile v2 failed: %v", err)
	}
	got2, err := svc.ReadFile(target)
	if err != nil {
		t.Fatalf("ReadFile v2 failed: %v", err)
	}
	if got2.Content != "# Version 2 (Updated)" {
		t.Fatalf("overwrite did not persist: %q", got2.Content)
	}
}

func TestIsSupportedTextExt(t *testing.T) {
	cases := map[string]bool{
		"a.md":       true,
		"b.MD":       true,
		"c.markdown": true,
		"d.txt":      true,
		"e.png":      false,
		"f.exe":      false,
	}
	for name, want := range cases {
		if got := isSupportedTextExt(name); got != want {
			t.Errorf("isSupportedTextExt(%q) = %v, want %v", name, got, want)
		}
	}
}
