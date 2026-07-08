# Lücev — Davet ve Katılım (LCV) Sistemi

Etkinlik daveti gönderme, katılım onayı (LCV) takibi ve QR kodlu giriş biletleme sistemi.

## Akış

1. Yönetim panelinde etkinlik oluşturulur, davetliler eklenir (tek tek veya toplu).
2. Davetlilere toplantı adı, tarih/saat ve yer bilgisini içeren davet maili gönderilir.
3. Davetli maildeki linkten **Katılacağım / Katılamayacağım** seçer.
4. Katılım onayı verene **QR kodlu giriş bileti** ikinci bir mail ile otomatik gönderilir.
5. Panelden gönderilen mailler, onaylar ve redler izlenir; gerekirse mailler tekrar gönderilir.
6. Kapıda QR kod `POST /api/checkin` ile doğrulanır (iOS uygulaması bu API'yi kullanacak).

## Kurulum

```bash
cd lucev
npm install
cp .env.local.example .env.local   # değerleri düzenleyin
npm run dev                         # http://localhost:3000
```

`.env.local` içinde:

- `ADMIN_PASSWORD` — panel şifresi
- `CHECKIN_API_KEY` — iOS check-in uygulamasının API anahtarı
- `SMTP_*` ve `MAIL_FROM` — kendi mail sunucunuzun bilgileri
- `BASE_URL` — sitenin dışarıdan erişilen adresi (mail linklerinde kullanılır)
- `MAIL_DRY_RUN=1` — test modunda mail gerçekten gönderilmez, sadece loglanır. Canlıya geçerken `0` yapın.

## Sayfalar

- `/admin` — yönetim paneli (şifreli)
- `/rsvp/[token]` — davetlinin onay/red sayfası (maildeki link)

## Check-in API (iOS uygulaması için)

İstekler `x-api-key: <CHECKIN_API_KEY>` başlığı ister.

```
GET  /api/checkin?code=LCV-XXXX     bileti sorgular (check-in yapmaz)
POST /api/checkin {"code":"LCV-XXXX"}   check-in yapar
```

Cevaplar:

- `200 {"result":"ok", "name":..., "event":...}` — giriş onaylandı
- `409 {"result":"already_checked_in", "checked_in_at":...}` — daha önce girmiş
- `404 {"result":"invalid"}` — geçersiz kod
- `401 {"result":"unauthorized"}` — API anahtarı hatalı

## Teknik

- Next.js 15 (App Router, server actions), JavaScript
- SQLite (Node yerleşik `node:sqlite` modülü, Node 22.5+ gerekir) — veriler `data/lucev.db` dosyasında, ek paket/derleme gerekmez
- Nodemailer (SMTP) + `qrcode` (bilet QR'ı mail içine gömülü PNG olarak gider)

## Railway'e Deploy

1. Projeyi GitHub'a push edin.
2. Railway'de **New Project → Deploy from GitHub repo** ile repo'yu seçin.
3. Servise **Volume** ekleyin, mount path: `/app/data` (SQLite verisi kalıcı olsun diye — yoksa her deploy'da veriler silinir).
4. **Variables** bölümüne şunları girin:

   | Değişken | Değer |
   |---|---|
   | `BASE_URL` | Railway'in verdiği domain, örn. `https://lucev-production.up.railway.app` |
   | `ADMIN_PASSWORD` | panel şifreniz |
   | `CHECKIN_API_KEY` | iOS uygulaması için anahtar |
   | `SMTP_HOST` | `smtp.gmail.com` |
   | `SMTP_PORT` | `587` |
   | `SMTP_SECURE` | `false` |
   | `SMTP_USER` | Gmail adresiniz |
   | `SMTP_PASS` | Google **uygulama şifresi** (normal şifre değil) |
   | `MAIL_FROM` | `"Lücev <gmailadresiniz@gmail.com>"` |
   | `MAIL_DRY_RUN` | `0` |

5. Settings → Networking → **Generate Domain** ile adres alın; `BASE_URL`'i bu adresle güncelleyin.

Gmail uygulama şifresi: Google hesabında 2 Adımlı Doğrulama açık olmalı, sonra https://myaccount.google.com/apppasswords adresinden oluşturulur. Gmail günde ~500 mail limiti vardır; canlıda kendi SMTP sunucunuza geçmeniz önerilir.

## Notlar

- Davetli linkleri tahmin edilemez token'lıdır; bilet kodları `LCV-` önekli rastgele kodlardır.
- "Davet maili gönder" yalnızca daha önce mail almamışlara gönderir; "Yanıt vermeyenlere tekrar gönder" hatırlatma içindir.
- Aynı etkinliğe aynı e-posta ikinci kez eklenmez.
