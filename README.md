# Mini Productivity — Pomodoro + Görev Listesi

Küçük, üzerinde çalışabileceğiniz bir HTML/CSS/JS projesi. Amaç: Pomodoro zamanlayıcı ile görev listesi içeren interaktif bir uygulama.

Özellikler
- Pomodoro Zamanlayıcı (Çalışma / Kısa mola / Uzun mola)
- Başlat / Duraklat / Sıfırla
- Çalışma döngüsü sayacı (her çalışma bitince artar)
- Görev listesi: ekle, tamamlandı olarak işaretle, sil
- Veriler localStorage ile korunur (tarayıcıya kaydedilir)

Klavye kısayolları
- Space: zamanlayıcıyı başlat/duraklat
- R: zamanlayıcıyı sıfırla
- N: yeni görev girdisine odaklan

Seslendirme / geri bildirim
- Başlat butonuna basıldığında iki tonlu kısa bir chime çalar.
- Duraklat tıklanınca kısa bir klik sesi olur; tekrar devam ettirildiğinde bir ton çalar.
- Sıfırla düğmesinde alçak, kısa bir “thud” sesi çalar.
Bu sesler WebAudio ile oluşturulur; ayarlarını `app.js` içindeki playSound / playTone fonksiyonlarından düzenleyebilirsin.

Diğer küçük geliştirmeler
- Uygulama örnek görevlerle başlar (yeni başlayanlar için kolay erişim)
- Zamanlayıcı tamamlandığında kısa bir beep sesi ve (tarayıcı izin verirse) masaüstü bildirimi gösterir

Dosya yapısı
- `index.html` — Uygulama HTML
- `styles.css` — Temel stil (sadece koyu tema)
- `app.js` — Zamanlayıcı, görevler ve localStorage mantığı

Nasıl çalıştırılır
1. Bu klasörü aç ve `index.html` dosyasını herhangi bir tarayıcıda aç (çift tık veya “Open with Live Server”).
2. Tarayıcıda pomodoro ayarlarını değiştir, Başlat düğmesine bas ve görev ekle.

Notlar ve geliştirme fikirleri
- Görevleri düzenleme (edit) özelliği ekle.
- Daha küçük bileşenlere ayırıp testler ekle.

Keyifli çalışmalar! Üzerinde dilediğin şekilde değişiklik yap; istersen yeni özellikleri birlikte ekleyebiliriz.