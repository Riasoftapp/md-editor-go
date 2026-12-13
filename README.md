# md-editor-go — Portable Masaüstü Markdown Düzenleyici ve Görüntüleyici

**Go + Wails v3 + CodeMirror 6** ile geliştirilmiş, **Tauri/Rust ve Vite/npm derlemesi gerektirmeyen**, tamamen çevrimdışı (offline) çalışan, hafif ve taşınabilir Windows masaüstü Markdown uygulaması.

## Mimari (Sıfır Vite / Sıfır npm Build)

- `frontend/index.html` + `frontend/src/*.js` + `frontend/src/styles.css` — Saf HTML/CSS/JS ve yerleşik tarayıcı Import Map
- `frontend/vendor/` — Yerel çevrimdışı kütüphaneler (`CodeMirror 6`, `marked`, `DOMPurify`, `lucide`, `@wailsio/runtime`)
- `main.go` — `//go:embed all:frontend` ile doğrudan tek `.exe` içine gömer; derleme için yalnızca Go + Wails v3 yeterlidir.

## Temel Özellikler

- **Çoklu `.md` Sekme (Tab) + Tek Örnek (Single Instance):** Birden fazla `.md`/`.txt` dosyasını sekme olarak açar. Uygulama zaten açıkken Windows Gezgini’nden başka bir `.md` dosyasına çift tıkladığınızda yeni pencere açmak yerine mevcut pencerede yeni sekme olarak açar.
- **Sekme Sağ Tık Menüsü:** Dosya adını kopyala, tam yolu kopyala, klasör yolunu kopyala, bulunduğu klasörü Windows Gezgini’nde dosya seçili olarak aç.
- **Windows `.md` Dosya İlişkisi:** **Ayarlar → Windows .md Dosya İlişkisi** üzerinden tek tıkla yönetici yetkisi gerekmeden (`HKCU`) `.md` ve `.markdown` dosyaları için varsayılan uygulama olarak kaydedilebilir veya kaldırılabilir.
- **Seçilebilir Başlangıç Modu (Viewer / Edit):** Varsayılan olarak **Viewer** (tam ekran okuma) modunda açılır; üst çubuktan tek tıkla **Edit** (bölünmüş ekran) moduna geçilebilir. Tercih `md-editor.ini` dosyasında (exe yanında, portable) saklanır.
- **Gerçek Kaydet (`Ctrl+S`) ve Farklı Kaydet (`Ctrl+Shift+S`):** Diskten açılan dosyada `Save` doğrudan mevcut dosyanın üzerine yazar; `Save As` yeni bir dosyaya kaydeder. Kaydedilmemiş sekmelerde sarı nokta göstergesi ve kapatma uyarısı vardır.
- **CodeMirror 6 Düzenleyici:** Markdown sözdizimi renklendirme, satır numaraları, çoklu imleç, yerleşik Bul/Değiştir (`Ctrl+F`), otomatik eşleştirme ve sekme bazlı geri al/yinele geçmişi.
- **%100 Çevrimdışı & Güvenli:** `marked`, `DOMPurify` (XSS koruması) ve `lucide` ikonları yerel olarak gömülüdür; internet bağlantısı gerekmez.
- **Çoklu Dil Desteği:** İngilizce yerleşik + harici `.lang` dosyaları (`tr`, `de`, `es`, `fr`, `it`, `la`).

## Derleme ve Test

```powershell
# Portable bin\md-editor.exe derle
powershell -ExecutionPolicy Bypass -File .\build.ps1

# Go birim testleri
go test -v ./...

# Dil dosyalarını doğrula
node .\tests\validate-lang.mjs

# (İsteğe bağlı) Eski Tauri Markdown Editor .md kayıt defteri kalıntılarını temizle
powershell -ExecutionPolicy Bypass -File .\clean-legacy-md-assoc.ps1
```

## Eski Tauri `.md` İlişkisini Temizleme Adımı

Sistemde daha önce eski Tauri `Markdown Editor` (`C:\myapps\md-editor\md-editor.exe`) çalıştırıldıysa, Windows’un `md_auto_file` ve `MuiCache` kayıtları "Birlikte Aç" listesinde iki adet uygulama görünmesine yol açabilir. Bunu tek seferde temizlemek için:

1. `.\clean-legacy-md-assoc.ps1` betiğini çalıştırın *(yönetici yetkisi gerekmez)*.
2. Yeni `bin\md-editor.exe`’yi açıp **Ayarlar → `Set as Default for .md`** butonuna tıklayın.

## Kısayollar

| Kısayol | İşlem |
| :--- | :--- |
| `Ctrl+O` | Dosya Aç (çoklu seçim) |
| `Ctrl+S` | Kaydet (doğrudan üstüne yaz) |
| `Ctrl+Shift+S` | Farklı Kaydet (Save As) |
| `Ctrl+N` | Yeni Not Sekmesi |
| `Ctrl+W` | Aktif Sekmeyi Kapat |
| `Ctrl+F` | Bul / Değiştir |
| `Ctrl+B` / `Ctrl+I` | Kalın / İtalik |
| `Ctrl+Shift+E` | Viewer ↔ Edit Modu Geçişi |
