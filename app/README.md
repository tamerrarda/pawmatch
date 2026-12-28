# PawMatch arayüzü (`app/`)

Node.js + Express + EJS. Veritabanına `pg` (node-postgres) ile parametreli ham SQL gönderir; ORM yoktur.

## Kurulum
1. Node.js 20+ ve PostgreSQL 16+ kurulu olmalı.
2. Veritabanını kökteki README'ye göre kurun (`sql/0*.sql`).
3. Kökte `.env.example`'ı `.env` olarak kopyalayın, bilgileri doldurun ve şunları ekleyin:
   ```
   SESSION_SECRET=<uzun rastgele bir metin>
   PORT=3000
   ```
4. Çalıştırın:
   ```sh
   cd app
   npm install
   npm start        # ya da geliştirirken: npm run dev
   ```
5. Tarayıcıda `http://localhost:3000` adresini açın.
6. Yerel kurulumda [örnek verideki parolaları](../sql/02_seed.sql#L7-L10) kullanın.

## Deneme hesapları

| Rol | E-posta |
|---|---|
| Barınak personeli | `admin@pawmatch.test` |
| Sahiplenme adayı | `aday@pawmatch.test` |

[Canlı uygulama](https://pawmatch-k2vk.onrender.com/login) için güncel parolaları proje ekibinden alın. Yerel kurulum ve canlı uygulama farklı parolalar kullanır.

## Nasıl çalışır
- **Roller (madde 13):** Uygulama `pawmatch_app` ile bağlanır. Girişten sonra her istek havuzdan kendi bağlantısını alır, `SET ROLE admin_role` ya da `SET ROLE candidate_role` çalıştırır ve iş bitince `RESET ROLE` yapar (`src/db.js`). Yetki farkını PostgreSQL uygular.
- **Trigger mesajları (madde 12):** `RAISE NOTICE` mesajları yakalanır ve sayfada "Sistem bildirimi" olarak gösterilir. `RAISE EXCEPTION` ve kısıt ihlalleri Türkçe hata mesajına çevrilir (`src/pgErrors.js`).
- **Sorgular:** Uygulamanın çalıştırdığı bütün SQL `src/queries.js` içinde durur. A bölümünde proje maddelerini karşılayan sorgular, B bölümünde ekranların yardımcı sorguları vardır.

## Ekranlar
| Rol | Ekran | Adres | Madde |
|---|---|---|---|
| Herkes | Giriş; aday kaydı (ilk personel hesapları veritabanından eklenir) | `/login`, `/register` | 4, 13 |
| Admin | Panel (barınak doluluğu) | `/admin` | – |
| Admin | Hayvan listesi, ekleme, silme | `/admin/animals`, `/admin/animals/new` | 3, 4, 8, 12 |
| Admin | Sağlık kaydı ekleme ve güncelleme, aşı kaydetme | `/admin/animals/:id/health` | 4 |
| Admin | Başvuru onay ve red | `/admin/applications` | 4, 12 |
| Admin | Aşı takibi (EXCEPT) | `/admin/vaccines` | 9 |
| Admin | İstatistik (HAVING) | `/admin/stats` | 10 |
| Admin | Barınak raporu | `/admin/shelter-report` | 11 |
| Admin | Kullanıcılar, adaya admin yetkisi verme | `/admin/users` | 4, 13 |
| Aday | Sahiplenilebilir hayvanlar ve arama | `/animals` | 5, 6, 7 |
| Aday | Öneriler | `/recommendations` | 11 |
| Aday | Başvuru yapma, geri çekme, duruma göre geçmiş | `/applications` | 4, 11 |
