# Arayüz ↔ Veritabanı Sözleşmesi

Arayüz (Yunus) yalnızca burada listelenen nesneleri ve sorguları çağırır. Bu bir taslak: ilk toplantıda ER ile birlikte kilitlenir. Sonrasında bir imza değişecekse imzanın sahibi ve Yunus birlikte karar verir. Tablo tanımları için `ekip/PLAN.md`'deki "Tablolar" bölümüne bakın.

## Bağlantı ve roller (Req 13)
- Uygulama `pawmatch_app` kullanıcısıyla bağlanır (`.env`).
- Giriş: `SELECT user_id, role, password_hash FROM app_user WHERE email = $1;` ve ardından şifre kontrolü uygulamada yapılır.
- Kayıt (Req 4, 13), `SET ROLE`'den önce: `INSERT INTO app_user (full_name, email, password_hash) VALUES ($1, $2, $3) RETURNING user_id, full_name, role;`. Yalnızca adaylar kayıt olur: `role` varsayılan `'candidate'` değerini alır, `pawmatch_app` bu sütuna yazamaz. İlk personel hesaplarını veritabanı sahibi ekler.
- Her istekte rol yeniden okunur: `SELECT role FROM app_user WHERE user_id = $1;`
- Girişten sonra oturum rolüne geçilir: `SET ROLE admin_role;` ya da `SET ROLE candidate_role;`. Çıkışta `RESET ROLE;`.
- Bağlantı havuzu kullanılıyorsa `SET ROLE` her istekte, o isteğin bağlantısında yapılır.

## Mesaj yakalama (Req 12)
- Trigger'lar `RAISE NOTICE` ile bilgi, `RAISE EXCEPTION` ile hata döndürür. Arayüz sürücüsü notice'leri dinlemeli (ör. node-postgres `client.on('notice')`, psycopg `conn.add_notice_handler`, JDBC `getWarnings()`) ve kullanıcıya göstermeli.
- Kısıt ihlalleri (FK RESTRICT, CHECK) yakalanıp anlaşılır Türkçe mesajla gösterilir.
- Tüm sorgular parametrelidir (`$1, $2 …`); kullanıcı girdisi SQL metnine eklenmez.

## Admin (barınak personeli)
- Hayvan ekle (Req 4, 8, 12-T2): `INSERT INTO animal (name, species_id, shelter_id, age, gender, intake_date) VALUES ($1, $2, $3, $4, $5, $6) RETURNING animal_id;`. `animal_id` sequence'ten gelir; barınak doluysa T2 hata verir.
- Hayvan sil (Req 4, 3, 12-T2): `DELETE FROM animal WHERE animal_id = $1;`. Başvurusu varsa RESTRICT hatası verir; silinirse T2 sayacı düşürür.
- Adayı admin yap (Req 4, 13): `UPDATE app_user SET role = 'admin' WHERE user_id = $1 AND role = 'candidate' AND NOT EXISTS (SELECT 1 FROM application WHERE user_id = $1 AND status = 'pending') RETURNING full_name;`. Bekleyen başvurusu olan aday için satır dönmez. Yetki uygulamadan geri alınmaz.
- Başvuru onayla/reddet (Req 4, 12-T1): `UPDATE application SET status = $2, decided_at = now() WHERE application_id = $1;`
- Sağlık kaydı ekle/düzenle (Req 4): `INSERT INTO health_record (animal_id, record_no, record_date, description, vet_name) VALUES ($1, (SELECT COALESCE(MAX(record_no), 0) + 1 FROM health_record WHERE animal_id = $1), $2, $3, $4);` / `UPDATE health_record SET description = $3 WHERE animal_id = $1 AND record_no = $2;`
- Aşı kaydet (Req 4): `INSERT INTO animal_vaccine (animal_id, vaccine_id, applied_date) VALUES ($1, $2, $3);`. Sağlık ekranından çağrılır, tarih gelecekte olamaz. Her aşı hayvan başına bir kez kaydedilir; ikincisi `23505` hatası verir (`animal_vaccine_pkey`).
- Aşı takip (Req 9): `$1 = vaccine_id` → o aşıyı olmamış sahiplenilebilir hayvanlar (EXCEPT).
- İstatistik (Req 10): `$1 = min_adoptions` → tür bazında sahiplenme sayısı ve ortalama bekleme günü (GROUP BY + HAVING).
- Barınak raporu (Req 11b): `SELECT * FROM fn_shelter_report($1);`

## Aday (candidate)
- Ana sayfa (Req 6): `SELECT * FROM v_adoptable_animals ORDER BY animal_id LIMIT $1 OFFSET $2;` (sayfa başına 24 hayvan). Toplam sayı için: `SELECT COUNT(*)::int AS total FROM v_adoptable_animals;`. Arama sorgusu sayfalanmaz.
- Arama (Req 5, 7): `SELECT * FROM v_adoptable_animals WHERE species_id = $1 AND age BETWEEN $2 AND $3;`. Arama `idx_animal_species_age` index'ini kullanır; bunun için view `species_id` ve `age` sütunlarını döndürmeli.
- Öneriler (Req 11a): `SELECT * FROM fn_recommend_animals($1, $2, $3);` (user_id, species_id, max_age).
- Başvuru yap (Req 4, 12-T3): `INSERT INTO application (user_id, animal_id, note) VALUES ($1, $2, $3) RETURNING application_id;`. Hayvan sahiplendirilmişse T3 hata verir.
- Başvuru geri çek (Req 4): `DELETE FROM application WHERE application_id = $1 AND user_id = $2 AND status = 'pending';`
- Geçmişim (Req 11c): `SELECT * FROM fn_user_application_history($1, $2);` (user_id, status). `user_id` oturumdan, `status` ekrandaki filtreden gelir: `'pending'`, `'approved'`, `'rejected'` ya da hepsi için `NULL`.

## Arayüzün yardımcı sorguları
Kaynak: `app/src/queries.js` B bölümü. Sorumlu: Yunus. Ekranlardaki seçim kutularını, listeleri ve sayaçları doldurur; duyuru maddesi karşılamaz.
- Giriş sorgusu üst çubuktaki ad için `full_name` sütununu da okur: `SELECT user_id, full_name, role, password_hash FROM app_user WHERE email = $1;`
- Kullanıcı listesi (kullanıcılar ekranı, ad veya e-posta araması): `LIST_USERS`, `app/src/queries.js` içinde.
- Tür listesi (formlar): `SELECT species_id, name FROM species ORDER BY name;`
- Barınak listesi (panel, hayvan ekle, barınak raporu): `SELECT shelter_id, name, city, capacity, current_count, ROUND(100.0 * current_count / capacity, 1) AS occupancy_pct FROM shelter ORDER BY name;`
- Aşı listesi (aşı takip): `SELECT vaccine_id, name, is_mandatory FROM vaccine ORDER BY name;`
- Hayvan sayısı (admin listesi): `SELECT COUNT(*)::int AS total FROM animal;`
- Hayvan listesi (admin, sayfalı; `$1` = sayfa boyu, `$2` = başlangıç):
  ```sql
  SELECT a.animal_id, a.name, s.name AS species, sh.name AS shelter,
         a.age, a.gender, a.status, a.intake_date
  FROM animal a
  JOIN species s ON s.species_id = a.species_id
  JOIN shelter sh ON sh.shelter_id = a.shelter_id
  ORDER BY a.animal_id DESC
  LIMIT $1 OFFSET $2;
  ```
- Tek hayvan (sağlık ekranı başlığı): `SELECT a.animal_id, a.name, s.name AS species, a.age, a.status FROM animal a JOIN species s ON s.species_id = a.species_id WHERE a.animal_id = $1;`
- Sağlık kayıtları: `SELECT record_no, record_date, description, vet_name FROM health_record WHERE animal_id = $1 ORDER BY record_no DESC;`
- Bir hayvanın aşıları (sağlık ekranı; `applied_date` boşsa aşı eksik):
  ```sql
  SELECT v.vaccine_id, v.name, v.is_mandatory, av.applied_date
  FROM vaccine v
  LEFT JOIN animal_vaccine av ON av.vaccine_id = v.vaccine_id AND av.animal_id = $1
  ORDER BY v.is_mandatory DESC, v.name;
  ```
- Başvuru listesi (admin; `$1` = durum ya da NULL, bekleyenler üstte):
  ```sql
  SELECT ap.application_id, ap.status, ap.applied_at, ap.decided_at, ap.note,
         u.full_name AS applicant, a.animal_id, a.name AS animal
  FROM application ap
  JOIN app_user u ON u.user_id = ap.user_id
  JOIN animal a ON a.animal_id = ap.animal_id
  WHERE ($1::text IS NULL OR ap.status = $1)
  ORDER BY (ap.status = 'pending') DESC, ap.applied_at DESC;
  ```
- Bekleyen başvuru sayısı (panel): `SELECT COUNT(*)::int AS total FROM application WHERE status = 'pending';`

## Fonksiyonların döndürdüğü sütunlar (Req 11)
Kaynak: `sql/04_functions.sql`. Sorumlu: Baran Aktan.
- `fn_recommend_animals`: `animal_id, animal_name, age, shelter_name, city, vaccine_count, score, reason`. En fazla 10 satır, puana göre sıralı. `score` 0-100 arası, `reason` hazır Türkçe metin. Adayın daha önce başvurduğu hayvanlar gelmez.
- `fn_shelter_report`: `shelter_name, city, capacity, current_count, occupancy_pct, total_adoptions, adoptions_last_30_days, pending_applications`. Tek satır. Barınak yoksa hata verir.
- `fn_user_application_history`: `application_id, animal_name, species_name, shelter_name, status, applied_at, decided_at, note`. En yeni başvuru üstte.

## Trigger davranışı ve mesajları (Req 12)
Kaynak: `sql/05_triggers.sql`. Sorumlu: Baran Aktan. `<...>` yerine gerçek değer gelir.
- T1 `trg_application_approved`, bilgi:
  - `<hayvan> sahiplendirildi. <barınak> doluluğu: <mevcut>/<kapasite> (%<oran>).`
  - `Aynı hayvan için bekleyen <n> başvuru otomatik reddedildi.` (yalnızca n > 0 ise)
- T1, hata:
  - `<no> numaralı başvuru daha önce karara bağlanmış, değiştirilemez.` Onay ve red kararları kesindir; yalnızca `pending` başvurular değiştirilebilir.
  - `Bu hayvan zaten sahiplendirilmiş, başvuru onaylanamaz.`
- T2 `trg_animal_shelter_count`, bilgi:
  - `<hayvan> barınağa eklendi. <barınak> doluluğu: <mevcut>/<kapasite> (%<oran>).`
  - `<hayvan> kaydı silindi. <barınak> doluluğu: <mevcut>/<kapasite> (%<oran>).`
- T2, hata: `<barınak> dolu (<mevcut>/<kapasite>), yeni hayvan eklenemez.`
- T3 `trg_application_animal_available` (ek kontrol), hata: `Bu hayvan sahiplendirilmiş, yeni başvuru yapılamaz.` Bilgi mesajı vermez.
- T4 `trg_check_applicant` (ek kontrol), hata: `Yalnızca adaylar başvuru yapabilir.`
- T5 `trg_check_promotion` (ek kontrol), hata: `Bekleyen başvurusu olan aday admin yapılamaz.`
- T4 ve T5 birlikte bir adminin bekleyen başvurusu olmamasını sağlar. T4 kullanıcı satırını `FOR SHARE` ile kilitler; başvuru ve yetki verme aynı anda gelirse biri diğerini bekler ve ikincisi reddedilir.
- `adoption.occupancy_rate_after` yüzde olarak saklanır (ör. `64.7`), 0-1 arası oran olarak değil.

## Veritabanı yetkileri (Req 13)
`sql/06_roles.sql` için. Yalnızca `trgf_check_applicant` kullanıcı satırını kilitlemek için fonksiyon sahibinin yetkisiyle çalışır. Diğer fonksiyonlar ve trigger'lar çağıranın yetkisiyle çalışır, bu yüzden okudukları ve yazdıkları tablolar da listede. Arayüzün bütün ekranları bu yetkilerle denendi.
- `pawmatch_app`: iki role de üye; giriş sorgusu için `app_user` üzerinde SELECT, aday kaydı için yalnızca `INSERT (full_name, email, password_hash)`.
- `admin_role`:
  - `animal`: SELECT, INSERT, UPDATE, DELETE; `animal_id_seq`: USAGE
  - `shelter`, `application`: SELECT, UPDATE
  - `adoption`: SELECT, INSERT
  - `health_record`: SELECT, INSERT, UPDATE
  - `species`, `vaccine`: SELECT
  - `animal_vaccine`: SELECT, INSERT (kayıt değiştirilemez ve silinemez)
  - `app_user`: yalnızca `SELECT (user_id, full_name, email, role)` ve `UPDATE (role)`; şifre sütununu görmesi gerekmez.
- `candidate_role`:
  - `v_adoptable_animals`, `animal`, `species`, `shelter`, `vaccine`, `animal_vaccine`: SELECT
  - `application`: SELECT, DELETE ve yalnızca `INSERT (user_id, animal_id, note)`; `status` ve `decided_at` varsayılan değerini alır, aday onaylı başvuru ekleyemez.

## Şemadan beklenenler
`sql/01_schema.sql` için. Arayüzün formları, fonksiyonlar, trigger'lar ve testler bunlara dayanıyor.
- Varsayılan değerler: `animal.status` = `'in_shelter'`, `application.status` = `'pending'`, `application.applied_at` = `now()`, `shelter.current_count` = `0`, `app_user.role` = `'candidate'`.
- `animal.gender` değerleri: `'male'`, `'female'`.
- Formların izin verdiği en uzun metinler: `animal.name` 60, `application.note` 500, `health_record.description` 500, `health_record.vet_name` 80. Sütunlar daha kısa olmamalı.
- `application.note` ve `application.decided_at` boş olabilmeli.
- Bir aday aynı hayvan için en fazla bir `pending` başvuru yapabilir (`idx_application_one_pending`); ikincisi `23505` hatası verir. Seed de buna uymalı.
- `adoption.occupancy_rate_after` yüzde tutar ve 100'ü alabilmeli (ör. `NUMERIC(5,2)`).

## View sütunları (Req 6)
`v_adoptable_animals`: `animal_id, name, species_id, species_name, age, gender, shelter_name, city`. Hayvan kartı bu adları okur; `species_id` ve `age` arama için gerekli.

## Aşı takip ve istatistik sütunları (Req 9, 10)
Kaynak: `sql/03_views_queries.sql`; aynı sorgular `app/src/queries.js` içinde. Sorumlu: Baran Arçeken.
- Aşı takip: `animal_id, name, species_name, age, shelter_name, city, intake_date`. En uzun süredir bekleyen üstte.
- İstatistik: `species_name, adoptions, avg_wait_days`. En çok sahiplenilen tür üstte.

## Deneme hesapları
`sql/02_seed.sql` içinde. Yalnızca yerel deneme ve sunum için.
- Admin: `admin@pawmatch.test` / `admin123`
- Admin: `tamerarda@gmail.com` / `Baran16Arceken`
- Aday: `aday@pawmatch.test` / `aday123` (onaylanmış, reddedilmiş ve bekleyen başvuruları var)
- `Karadeniz Pati Barınağı` bilerek tam dolu: oraya hayvan eklemek T2'nin "dolu" hatasını gösterir.

## Seed verisinden beklenenler
`sql/02_seed.sql` için. Seed yüklenirken trigger'lar henüz yoktur, bu değerleri seed'in kendisi doğru yazmalı.
- `animal`: en az 500 kayıt; dosyanın sonunda `ANALYZE;` olsun. Daha az kayıtta PostgreSQL aramada `idx_animal_species_age` yerine tabloyu baştan sona okuyabilir (200 kayıtla öyle oldu), madde 7'nin kanıtı çıkmaz.
- `app_user.password_hash`: bcrypt özeti olmalı, düz metin şifreyle giriş yapılamaz. Üretmek için `app/` içinde `npm install` sonrası: `node -e "import('bcryptjs').then(b => console.log(b.default.hashSync('SIFRE', 10)))"`
- `app_user.email`: küçük harf; giriş ve kayıt ekranları yazılanı küçük harfe çevirir.
- `shelter.current_count`: o barınaktaki `status = 'in_shelter'` hayvan sayısı.
- Her `approved` başvuru için: hayvan `'adopted'`, bir `adoption` satırı var, aynı hayvanın başka `pending` veya `approved` başvurusu yok, `decided_at` dolu.
- `adoption.occupancy_rate_after`: yüzde (ör. `64.7`), `0.647` değil.
