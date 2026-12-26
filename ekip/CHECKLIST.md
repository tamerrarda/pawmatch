# Duyuru Şartları Kontrol Listesi

Şartların tam metni `ekip/REQUIREMENTS.md`'de. Her madde için sırasıyla şunlar yazılı: SQL nesnesi · arayüz ekranı · sorumlu. Bitince `[x]` yap ve PR'da belirt.

## Açık işler (kişi bazında)
Başka birinin işini bekleyen veya ekipten birine iletilen notlar. Biten satırı sil. Ayrıntılar `ekip/API_CONTRACT.md`'de.

**Sıra:** Baran Arçeken `02_seed.sql`, `03_views_queries.sql` → tam test ve ekran görüntüleri.
- `01_schema.sql` ve `06_roles.sql` `main`'de. `06_roles.sql`, `03_views_queries.sql` gelene kadar `v_adoptable_animals` olmadığı için hata verir. Dosya tek işlem olarak çalıştığından o zamana kadar roller ve `pawmatch_app` kullanıcısı da oluşmaz.
- **Herkes:** `06_roles.sql` yüklendikten sonra kendi bilgisayarında `pawmatch_app` için parola belirleyip `.env`'e yazmalı (`README.md` → "Getting started").
- Yunus'un aşağıdaki işleri kimseyi beklemiyor. Ekran görüntüleri onlardan sonra alınmalı, yoksa tablolarda ham sütun adları görünür.
- `04_functions.sql` ve `05_triggers.sql` gerçek şemayla ve geçici bir seed/view ile test edildi; `sql/tests/` PostgreSQL 16 ve 18'de geçiyor.

### Tamer
- [ ] Seed ve view gelince: bütün `sql/` dosyalarını boş veritabanında birlikte çalıştır, uygulamayı gerçek veriyle baştan sona dene.
- [ ] Seed ve view gelince: madde 7 için `EXPLAIN ANALYZE` çıktısını al, 3NF kontrolünü yap.
- [ ] Kod bitince: `ekip/rapor/tamer.md` (ER, madde 2, 3, 7, 8, 13), ardından rapor PDF'i ve zip.

### Baran Arçeken
- [ ] `02_seed.sql`: `API_CONTRACT.md` → "Seed verisinden beklenenler" (en az 500 hayvan ve sonda `ANALYZE;`, bcrypt şifre, yüzde olarak doluluk, tutarlı sayaçlar).
- [ ] `03_views_queries.sql`: `v_adoptable_animals`, `API_CONTRACT.md` → "View sütunları" listesindeki adları döndürmeli. `SQL_REFERENCE.md`'deki örnek view'da barınak, şehir ve cinsiyet bu adlarla yok; o haliyle hayvan kartında görünmezler.
- [ ] Aşı takip ve istatistik sorgularının son hali `app/src/queries.js`'e girecek (`TODO(Baran Arçeken)` satırları).

### Yunus
- [ ] `app/src/pgErrors.js`: `23001` kodunu ekle. PostgreSQL 18, başvurusu olan hayvan silinince `23503` yerine `23001` veriyor; ekranda yalnızca "Veritabanı işlemi başarısız oldu" yazıyor. PostgreSQL 16'da mesaj doğru çıkıyor. Madde 3'ün mesajı buna bağlı.
- [ ] `app/src/pgErrors.js`: isteğe bağlı olarak `40P01` kodunu ekle. Aynı hayvanın iki başvurusu tam aynı anda onaylanırsa nadiren çıkar; veriler doğru kalır, tekrar denemek yeterli.
- [ ] `app/src/labels.js`: şu sütunlara Türkçe başlık ekle: `vaccine_count`, `reason`, `total_adoptions`, `adoptions_last_30_days`, `pending_applications`.
- [ ] `app/src/routes/admin.js`: başvuru kararında güncellenen satır sayısını kontrol et. Var olmayan bir başvuru numarası gönderilince ekran yine "Başvuru onaylandı" diyor.
- [ ] `app/src/queries.js` B bölümündeki yardımcı sorguları `API_CONTRACT.md`'ye ekle.

### Baran Aktan
- [ ] Seed ve view gelince: bütün `sql/` dosyalarını boş veritabanında çalıştır, `sql/tests/` testlerini geçir, 11 ve 12'yi işaretle.
- [ ] `ekip/rapor/baran-aktan.md`: ekran görüntülerini ekle (gerçek seed verisiyle).

## Veritabanı ve uygulama (1–13)
- [ ] 1. ≥4 tablo, her tabloda ≥10 kayıt · 9 tablo, `02_seed.sql` · — · Baran Arçeken
- [x] 2. PK ve FK kısıtları · `01_schema.sql` · — · Tamer
- [ ] 3. Silme kısıtı (RESTRICT/CASCADE) + sayı kısıtı (CHECK) · `01_schema.sql` · hayvan silme denemesinde hata mesajı · Tamer · *kısıtlar hazır, PostgreSQL 18 mesajı `pgErrors.js`'i bekliyor*
- [ ] 4. Arayüzden INSERT, UPDATE, DELETE · hayvan ekle / başvuru onayla / başvuru geri çek · Yunus
- [ ] 5. Arayüzden girilen değere göre listeleme · hayvan arama (tür, yaş aralığı) · Baran Arçeken + Yunus
- [ ] 6. Arayüzden çağrılan bir VIEW · `v_adoptable_animals` · aday ana sayfa · Baran Arçeken
- [ ] 7. INDEX + arama bu index'i kullanıyor (EXPLAIN ANALYZE kanıtı) · `idx_animal_species_age` · arama ekranı · Tamer · *index hazır, kanıt için seed bekliyor*
- [x] 8. SEQUENCE + arayüzden insert'te otomatik değer · `animal_id_seq` · hayvan ekle · Tamer
- [ ] 9. Arayüzden çağrılan sorguda UNION/INTERSECT/EXCEPT · aşısı eksik hayvanlar (EXCEPT) · aşı takip ekranı · Baran Arçeken
- [ ] 10. Aggregate + HAVING · tür bazında sahiplenme istatistiği · istatistik ekranı · Baran Arçeken
- [ ] 11. 3 parametreli SQL fonksiyonu, en az birinde RECORD + CURSOR · `fn_recommend_animals`, `fn_shelter_report`, `fn_user_application_history` · öneriler / barınak raporu / geçmişim · Baran Aktan · *kod hazır, gerçek view ve seed ile test bekliyor*
- [ ] 12. 2 trigger, arayüzden tetiklenir, arayüze bilgilendirme mesajı · `trg_application_approved`, `trg_animal_shelter_count`, ek kontrol `trg_application_animal_available` · başvuru onay / hayvan ekle-sil / başvuru yap · Baran Aktan + Yunus · *kod hazır, gerçek view ve seed ile test bekliyor*
- [ ] 13. ≥2 rol ve yetki · `admin_role`, `candidate_role` (`06_roles.sql`) + login ve `SET ROLE` · Tamer + Yunus · *kod hazır, gerçek view ve seed ile test bekliyor*

## PawMatch konu maddeleri
- [ ] Hayvanlar tür, yaş, aşı durumu ve sağlık bilgileriyle kaydedilir.
- [ ] Adaylar başvuru yapar; başvurular onaylanır veya reddedilir.
- [ ] Her sahiplenme sonrası doluluk oranı ve sahiplenme istatistikleri güncellenir.

## Rapor (PDF)
- [ ] ER diyagramı (ders notasyonu) · `ekip/rapor/er-diyagrami.drawio` ve `.png` · Tamer · *hazır, ekibin onayını bekliyor: herkes ilişki adlarına ve oklara baksın, itirazı varsa gruba yazsın*
- [ ] Her tablonun ekran görüntüsü
- [ ] Madde 1–13 için kod blokları (+ ilgili arayüz ekran görüntüsü)

## Teslim (3 Ocak 2027 21:00)
- [ ] Zip: proje kodları + `pawmatch_schema.sql` + `rapor.pdf`
- [ ] Zip içinde `slaytlar/`, `projekonusu/`, `ekip/` yok (zip açılıp kontrol edilir)
- [ ] `pawmatch_schema.sql` boş DB'de hatasız çalışıyor
- [ ] Forma yüklendi
- [ ] Sunum provası yapıldı; 4–5 Ocak randevusuna herkes katılıyor
