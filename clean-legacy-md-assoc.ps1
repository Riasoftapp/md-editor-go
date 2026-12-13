# Eski Tauri Markdown Editor (.md) Windows Dosya Iliskisi Temizleme Betigi
# Yönetici yetkisi gerekmez (yalnızca HKCU kayıtlarını temizler).

Write-Host "[1/4] Eski md_auto_file kaydı temizleniyor..." -ForegroundColor Cyan
reg delete "HKCU\Software\Classes\md_auto_file" /f 2>$null | Out-Null

Write-Host "[2/4] .md OpenWithProgids içindeki md_auto_file kaldırılıyor..." -ForegroundColor Cyan
reg delete "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\FileExts\.md\OpenWithProgids" /v "md_auto_file" /f 2>$null | Out-Null

Write-Host "[3/4] Eski MuiCache isim önbelleği temizleniyor..." -ForegroundColor Cyan
reg delete "HKCU\Software\Classes\Local Settings\Software\Microsoft\Windows\Shell\MuiCache" /v "C:\myapps\md-editor\md-editor.exe.FriendlyAppName" /f 2>$null | Out-Null
reg delete "HKCU\Software\Classes\Local Settings\Software\Microsoft\Windows\Shell\MuiCache" /v "C:\myapps\md-editor\md-editor.exe.ApplicationCompany" /f 2>$null | Out-Null

Write-Host "[4/4] Eski Applications\md-editor.exe kaydı temizleniyor..." -ForegroundColor Cyan
reg delete "HKCU\Software\Classes\Applications\md-editor.exe" /f 2>$null | Out-Null

Write-Host "`nTamamlandı! Şimdi yeni bin\md-editor.exe içinde Ayarlar -> 'Set as Default for .md' tıklayabilirsiniz." -ForegroundColor Green
