package main

import (
	"embed"
	"io/fs"
	"log"
	"os"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

//go:embed all:frontend
var rawAssets embed.FS

func main() {
	frontendFS, err := fs.Sub(rawAssets, "frontend")
	if err != nil {
		log.Fatal(err)
	}

	appService := NewAppService(os.Args[1:])

	var app *application.App
	var mainWindow *application.WebviewWindow

	app = application.New(application.Options{
		Name:        "MD Editor",
		Description: "Portable multi-tab Markdown Editor and Viewer",
		Services: []application.Service{
			application.NewService(appService),
		},
		Assets: application.AssetOptions{
			Handler: application.AssetFileServerFS(frontendFS),
		},
		SingleInstance: &application.SingleInstanceOptions{
			UniqueID: "net.riasoft.md-editor-go",
			OnSecondInstanceLaunch: func(data application.SecondInstanceData) {
				if mainWindow != nil {
					mainWindow.Restore()
					mainWindow.Show()
					mainWindow.Focus()
				}
				entries := loadPathsAsEntries(data.Args, data.WorkingDir)
				if len(entries) > 0 && app != nil {
					app.Event.Emit("files:open", entries)
				}
			},
		},
	})

	mainWindow = app.Window.NewWithOptions(application.WebviewWindowOptions{
		Title:          "MD Editor",
		Width:          1280,
		Height:         820,
		MinWidth:       720,
		MinHeight:      480,
		EnableFileDrop: true,
		URL:            "/",
	})

	appService.attach(app, mainWindow)

	mainWindow.OnWindowEvent(events.Common.WindowFilesDropped, func(event *application.WindowEvent) {
		dropped := event.Context().DroppedFiles()
		if len(dropped) == 0 {
			return
		}
		entries := loadPathsAsEntries(dropped, "")
		if len(entries) > 0 {
			app.Event.Emit("files:open", entries)
		}
	})

	if err := app.Run(); err != nil {
		log.Fatal(err)
	}
}
