# Denkva

**Denkva**, tamamen cihaz içinde çalışan, sunucusuz ve kurulum gerektirmeyen modern bir **kişisel bütçe, nakit akışı ve varlık yönetimi** uygulamasıdır.

## Öne Çıkanlar

- **%100 Cihaz İçi Gizlilik:** Tüm gelir, gider, borç, kredi kartı, hedef ve dönem arşivleriniz yalnızca tarayıcınızın `localStorage` alanında saklanır. Hesap açma yok, sunucu yok, izleme yok.
- **Gerçek Hayat Finans Araçları:** Çoklu gelir ve nakit dip radarı, gerçek kredi kartı taksit motoru, kategori bazlı dijital zarf limitleri, zam dedektörü, 12 aylık yaşam zaman çizelgesi, tampon/hedef kavanozları (TL/USD/EUR/Gram Altın), 15 saniyelik dönem devir sihirbazı ve A4 PDF dönem karnesi.
- **Şifreli Yedek & Yerel Güvenlik:** Parola korumalı AES-256-GCM şifreli kasa yedeği (`.denkva`, eski `.maas` ve `.json` ile tam uyumlu), isteğe bağlı 4 haneli yerel PIN kilidi ve tek tıkla 👁️ Gizlilik (Göz) Modu.
- **Çevrimdışı PWA & 6 İmza Tema:** İnternet olmadan da açılır; canlı GPU dostu atmosfer motoruyla 6 koyu/açık tema ve Görünüm Stüdyosu sunar.

## Telefona Uygulama Olarak Kurma (PWA)

Denkva, GitHub Pages üzerinden doğrudan tarayıcıda çalışır ve tek dokunuşla ana ekrana kurulabilir:

- **Android (Chrome):**
  1. Denkva adresini Chrome ile açın.
  2. Sağ üst menüden (`⋮`) **"Uygulamayı yükle"** veya **"Ana ekrana ekle"** seçeneğine dokunun.
- **iPhone / iPad (Safari):**
  1. Denkva adresini Safari ile açın.
  2. Alt çubuktaki **Paylaş** (`↑`) simgesine dokunun.
  3. **"Ana Ekrana Ekle"** seçeneğini onaylayın.

## Yerel Çalıştırma

Derleme adımı yoktur. Depoyu indirip `index.html` dosyasını tarayıcıda doğrudan açabilir veya herhangi bir statik sunucu (örn. VS Code Live Server / GitHub Pages) üzerinden servis edebilirsiniz.
