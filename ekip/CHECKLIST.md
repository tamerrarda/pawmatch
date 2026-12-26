# Duyuru Şartları Kontrol Listesi

Şartların tam metni `ekip/REQUIREMENTS.md`'de. Her madde için sırasıyla şunlar yazılı: SQL nesnesi · arayüz ekranı · sorumlu. Bitince `[x]` yap ve PR'da belirt.

## Açık işler (kişi bazında)
Başka birinin işini bekleyen veya ekipten birine iletilen notlar. Biten satırı sil. Ayrıntılar `ekip/API_CONTRACT.md`'de.

**Sıra:** Tamer entegrasyon testini tamamladı. Sırada Yunus'un düzeltmeleri, madde sorumlularının teyidi ve ekran görüntüleri var.
- **Herkes:** `06_roles.sql` yüklendikten sonra kendi bilgisayarında `pawmatch_app` için parola belirleyip `.env`'e yazmalı (`README.md` → "Getting started").
- Yunus'un aşağıdaki işleri kimseyi beklemiyor. Ekran görüntüleri onlardan sonra alınmalı, yoksa tablolarda ham sütun adları görünür.
- Tam test yapıldı (Tamer, gerçek seed ve view ile, PostgreSQL 16 ve 18): bütün `sql/` dosyaları boş veritabanına yükleniyor, `sql/tests/` geçiyor, arayüz baştan sona çalışıyor. Tek hata PostgreSQL 18'deki `23001` mesajı (Yunus'un ilk işi).

### Tamer
- [ ] Kod bitince: `ekip/rapor/tamer.md` (ER, madde 2, 3, 7, 8, 13; madde 7 kanıtı ve 3NF kontrolü `ekip/rapor/tamer-notlar.md`'de), ardından rapor PDF'i ve zip.
- [ ] 9 tablonun pgAdmin ekran görüntüleri (rapor için, kodu beklemez).
- [ ] Kod bitince: `pawmatch_schema.sql` (`sql/0*.sql` dosyaları sırayla tek dosyada), boş veritabanında dene.

### Baran Arçeken
- [ ] `ekip/rapor/baran-arceken.md`: ekran görüntülerini ekle (Yunus'un `labels.js` işinden sonra).

### Yunus
- [ ] `app/src/pgErrors.js`: `23001` kodunu ekle. PostgreSQL 18, başvurusu olan hayvan silinince `23503` yerine `23001` veriyor; ekranda yalnızca "Veritabanı işlemi başarısız oldu" yazıyor. PostgreSQL 16'da mesaj doğru çıkıyor. Madde 3'ün mesajı buna bağlı.
- [ ] `app/src/pgErrors.js`: isteğe bağlı olarak `40P01` kodunu ekle. Aynı hayvanın iki başvurusu tam aynı anda onaylanırsa nadiren çıkar; veriler doğru kalır, tekrar denemek yeterli.
- [ ] `app/src/labels.js`: şu sütunlara Türkçe başlık ekle: `vaccine_count`, `reason`, `total_adoptions`, `adoptions_last_30_days`, `pending_applications`.
- [ ] `app/src/routes/admin.js`: başvuru kararında güncellenen satır sayısını kontrol et. Var olmayan bir başvuru numarası gönderilince ekran yine "Başvuru onaylandı" diyor.
- [ ] `app/src/queries.js` B bölümündeki yardımcı sorguları `API_CONTRACT.md`'ye ekle.
- [ ] `/animals`: seed ile ana sayfa 495 hayvan kartını tek seferde basıyor (yaklaşık 550 KB). Öneri: admin listesindeki gibi sayfalama.
  - Yalnızca ana sayfa sorgusunu (`ADOPTABLE_ANIMALS`) sayfalamak yeterli: `ORDER BY animal_id LIMIT ... OFFSET ...`. `API_CONTRACT.md`'deki ana sayfa sorgusunu da güncelle.
  - Arama sorgusuna (`SEARCH_ANIMALS`) dokunma. Sayfalamak gerekirse `ORDER BY age, animal_id` kullan ve Baran Arçeken'e haber ver (`03_views_queries.sql`, `API_CONTRACT.md` ve raporu aynı sorguyu içeriyor). `ORDER BY animal_id` ile bazı aramalarda `idx_animal_species_age` kullanılmıyor (PostgreSQL 16 ve 18'de ölçüldü), madde 7 bozulur.
  - `candidate/animals.ejs` toplamı `animals.length` ile yazıyor; sayfalamadan sonra toplam ayrı bir `COUNT(*)` ile gelmeli.
- [ ] Madde 12'yi arayüzde deneyip onayla (3, 4 ve 12'yi işaretle), ER diyagramına bak (`ekip/rapor/er-diyagrami.png`).
- [ ] `ekip/rapor/yunus.md`: madde 4 ve 13 (uygulama tarafı) ile genel arayüz ekran görüntüleri.

### Baran Aktan
- [ ] `ekip/rapor/baran-aktan.md`: ekran görüntülerini ekle (Yunus'un `labels.js` işinden sonra).

## Veritabanı ve uygulama (1–13)
- [x] 1. ≥4 tablo, her tabloda ≥10 kayıt · 9 tablo, `02_seed.sql` · — · Baran Arçeken
- [x] 2. PK ve FK kısıtları · `01_schema.sql` · — · Tamer
- [ ] 3. Silme kısıtı (RESTRICT/CASCADE) + sayı kısıtı (CHECK) · `01_schema.sql` · hayvan silme denemesinde hata mesajı · Tamer · *kısıtlar hazır, PostgreSQL 18 mesajı `pgErrors.js`'i bekliyor*
- [ ] 4. Arayüzden INSERT, UPDATE, DELETE · hayvan ekle / başvuru onayla / başvuru geri çek · Yunus
- [x] 5. Arayüzden girilen değere göre listeleme · hayvan arama (tür, yaş aralığı) · Baran Arçeken + Yunus
- [x] 6. Arayüzden çağrılan bir VIEW · `v_adoptable_animals` · aday ana sayfa · Baran Arçeken
- [x] 7. INDEX + arama bu index'i kullanıyor (EXPLAIN ANALYZE kanıtı) · `idx_animal_species_age` · arama ekranı · Tamer · *kanıt: `ekip/rapor/tamer-notlar.md`*
- [x] 8. SEQUENCE + arayüzden insert'te otomatik değer · `animal_id_seq` · hayvan ekle · Tamer
- [x] 9. Arayüzden çağrılan sorguda UNION/INTERSECT/EXCEPT · aşısı eksik hayvanlar (EXCEPT) · aşı takip ekranı · Baran Arçeken
- [x] 10. Aggregate + HAVING · tür bazında sahiplenme istatistiği · istatistik ekranı · Baran Arçeken
- [x] 11. 3 parametreli SQL fonksiyonu, en az birinde RECORD + CURSOR · `fn_recommend_animals`, `fn_shelter_report`, `fn_user_application_history` · öneriler / barınak raporu / geçmişim · Baran Aktan
- [ ] 12. 2 trigger, arayüzden tetiklenir, arayüze bilgilendirme mesajı · `trg_application_approved`, `trg_animal_shelter_count`, ek kontrol `trg_application_animal_available` · başvuru onay / hayvan ekle-sil / başvuru yap · Baran Aktan + Yunus · *Tamer ve Baran Aktan doğruladı. Yunus'un teyidi bekleniyor.*
- [x] 13. ≥2 rol ve yetki · `admin_role`, `candidate_role` (`06_roles.sql`) + login ve `SET ROLE` · Tamer + Yunus

## PawMatch konu maddeleri
- [ ] Hayvanlar tür, yaş, aşı durumu ve sağlık bilgileriyle kaydedilir.
- [ ] Adaylar başvuru yapar; başvurular onaylanır veya reddedilir.
- [ ] Her sahiplenme sonrası doluluk oranı ve sahiplenme istatistikleri güncellenir.

## Rapor (PDF)
- [ ] ER diyagramı (ders notasyonu) · `ekip/rapor/er-diyagrami.drawio` ve `.png` · Tamer · *hazır; Baran Aktan ve Baran Arçeken onayladı, Yunus'un onayı bekleniyor*
- [ ] Her tablonun ekran görüntüsü
- [ ] Madde 1–13 için kod blokları (+ ilgili arayüz ekran görüntüsü)

## Teslim (3 Ocak 2027 21:00)
- [ ] Zip: proje kodları + `pawmatch_schema.sql` + `rapor.pdf`
- [ ] Zip içinde `slaytlar/`, `projekonusu/`, `ekip/` yok (zip açılıp kontrol edilir)
- [ ] `pawmatch_schema.sql` boş DB'de hatasız çalışıyor
- [ ] Forma yüklendi
- [ ] Sunum provası yapıldı; 4–5 Ocak randevusuna herkes katılıyor
