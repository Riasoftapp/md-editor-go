# MD Editor (`md-editor-go`)

[![Lisans: MIT](https://img.shields.io/badge/Lisans-MIT-yellow.svg)](LICENSE)
[![Go](https://img.shields.io/badge/Go-1.26+-00ADD8?logo=go&logoColor=white)](https://go.dev/)
[![Wails v3](https://img.shields.io/badge/Wails-v3-red)](https://wails.io/)

**Dil:** [English](README.md) | Türkçe

> **Kaynak ve Fork Bilgisi:**
> Orijinal olarak [ThinkerDan/browser-markdown-editor](https://github.com/ThinkerDan/browser-markdown-editor) projesinden esinlenilmiş ve fork edilmiş, daha önce [Riasoftapp/md-editor](https://github.com/Riasoftapp/md-editor) reposunda Tauri v2 + Rust ile masaüstüne taşınmıştır.
> Bu repo (`md-editor-go`), **Tauri/Rust ve Vite/npm derleme zincirleri olmadan**, **Go + Wails v3 + CodeMirror 6** ve saf HTML/CSS/JS (Import Map) ile sıfırdan yeniden yazılmış %100 çevrimdışı, taşınabilir (portable) masaüstü sürümdür.

---

## Temel Özellikler

- **Çoklu `.md` Sekme (Tab) + Tek Örnek (Single Instance):** Birden fazla `.md`/`.markdown`/`.txt` dosyasını sekme olarak açar. Uygulama zaten açıkken Windows Gezgini’nden başka bir `.md` dosyasına çift tıkladığınızda yeni pencere açmak yerine mevcut pencereyi öne getirip dosyayı yeni sekmede açar (zaten açıksa o sekmeye geçer).
- **Windows `.md` Dosya İlişkisi:** **Ayarlar → Windows .md Dosya İlişkisi** üzerinden tek tıkla yönetici yetkisi gerekmeden (`HKCU\Software\Classes`) `.md` ve `.markdown` dosyaları için varsayılan uygulama olarak kaydedilebilir veya kaldırılabilir.
- **Seçilebilir Başlangıç Modu (Viewer / Edit):** Varsayılan olarak **Viewer** (tam ekran okuma) modunda açılır; üst çubuktan veya `Ctrl+Shift+E` ile anında **Edit** (bölünmüş ekran) moduna geçilebilir. Tercih exe yanındaki portable `md-editor.ini` dosyasında saklanır.
- **Gerçek Kaydet (`Ctrl+S`) ve Farklı Kaydet (`Ctrl+Shift+S`):** Her sekme disk yolunu ve değişiklik durumunu (`•` / `*`) izler. Diskten açılan dosyada `Save` doğrudan mevcut dosyanın üzerine yazar; `Save As` yeni dosyaya kaydedip sekmeyi günceller. Kaydedilmemiş sekmelerde kapatma uyarısı verir.
- **Sekme Sağ Tık Menüsü:**
  - Dosya Adını Kopyala
  - Tam Yolu Kopyala
  - Klasör Yolunu Kopyala
  - Bulunduğu Klasörü Aç (`explorer.exe /select` ile dosya seçili olarak açar)
- **CodeMirror 6 Düzenleyici:** Markdown sözdizimi renklendirme, satır numaraları, aktif satır vurgusu, çoklu imleç, yerleşik Bul/Değiştir (`Ctrl+F`), otomatik eşleştirme, biçimlendirme araç çubuğu ve sekme bazlı geri al/yinele geçmişi.
- **%100 Çevrimdışı & Güvenli Önizleme:** `marked` (GFM), `DOMPurify` (XSS koruması) ve `lucide` SVG ikonları yerel olarak gömülüdür; internet bağlantısı gerekmez.
- **Not Yönetimi ve Dosya Araçları:** Katlanabilir kenar çubuğu, sabitleme, sıralama, `#tag` filtreleme, tüm sekmelerde arama, sürükle-bırak, klasör içe aktarma ve tüm notları `.zip` olarak dışa aktarma.
- **Açık / Koyu Tema:** Saf CSS3 değişkenleri ve yerel Windows sistem fontları (`Segoe UI`, `Cascadia Code` / `Consolas`).
- **Çoklu Dil Desteği:** İngilizce yerleşik + 6 harici `.lang` dosyası (`tr`, `de`, `es`, `fr`, `it`, `la`).

---

## Mimari (Sıfır Vite / Sıfır npm Build)

```text
md-editor-go/
├── main.go                    # Wails v3 uygulama, SingleInstance, FileDrop, //go:embed all:frontend
├── app_service.go             # Go arka uç servisi (dosya, diyalog, klasör, ZIP, INI, pano)
├── assoc_windows.go           # Windows HKCU .md ilişkisi ve Explorer /select
├── assoc_other.go             # Linux/macOS uyumluluk katmanı
├── build.ps1                  # Tek komut portable derleme (~2 sn, sadece Go)
├── clean-legacy-md-assoc.ps1  # Eski Tauri .md kayıt defteri kalıntılarını temizleme betiği
├── md-editor-*.lang           # Harici dil dosyaları (tr, de, es, fr, it, la)
├── tests/validate-lang.mjs    # Dil dosyası doğrulayıcı
└── frontend/
    ├── index.html             # Saf HTML + yerel <script type="importmap">
    ├── src/                   # Modüler Vanilla ES6+ JS ve saf CSS3 (bundler yok)
    ├── vendor/                # Yerel çevrimdışı ESM paketleri (CodeMirror 6, marked, DOMPurify, lucide, Wails)
    └── bindings/              # Otomatik üretilen Wails v3 JS bağlamaları
```

---

## Derleme ve Test

```powershell
# Portable bin\md-editor.exe derle (~11.7 MB) ve .lang dosyalarını yanına kopyala
powershell -ExecutionPolicy Bypass -File .\build.ps1

# Go birim testleri
go test -v ./...

# Dil dosyalarını doğrula
node .\tests\validate-lang.mjs
```

### Eski Tauri `.md` İlişkisini Temizleme Adımı
Sistemde daha önce eski Tauri `Markdown Editor` (`C:\myapps\md-editor\md-editor.exe`) çalıştırıldıysa, "Birlikte Aç" listesindeki çift kaydı temizlemek için bir kez çalıştırın *(yönetici yetkisi gerekmez)*:

```powershell
powershell -ExecutionPolicy Bypass -File .\clean-legacy-md-assoc.ps1
```

Ardından yeni `bin\md-editor.exe` içinde **Ayarlar → `Set as Default for .md`** butonuna tıklayın.

---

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

---

## Lisans

MIT Lisansı — ayrıntılar için [LICENSE](LICENSE). [ThinkerDan/browser-markdown-editor](https://github.com/ThinkerDan/browser-markdown-editor) tabanlıdır.
