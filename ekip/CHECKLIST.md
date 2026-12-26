# Duyuru Şartları Kontrol Listesi

Şartların tam metni `ekip/REQUIREMENTS.md`'de. Her madde için sırasıyla şunlar yazılı: SQL nesnesi · arayüz ekranı · sorumlu. Bitince `[x]` yap ve PR'da belirt.

## Açık işler (kişi bazında)
Başka birinin işini bekleyen veya ekipten birine iletilen notlar. Biten satırı sil. Ayrıntılar `ekip/API_CONTRACT.md`'de.

**Sıra:** Tamer `01_schema.sql` → Baran Arçeken `02_seed.sql`, `03_views_queries.sql` → Tamer `06_roles.sql` → tam test ve ekran görüntüleri.
- Baran Arçeken şemayı beklemeden `PLAN.md`'deki tablolara göre yazmaya başlayabilir.
- Yunus'un aşağıdaki işleri kimseyi beklemiyor. Ekran görüntüleri onlardan sonra alınmalı, yoksa tablolarda ham sütun adları görünür.
- `04_functions.sql` ve `05_triggers.sql` hazır, ama yalnızca `PLAN.md`'ye göre yazılmış geçici bir şemayla test edildi. `01_schema.sql` gelene kadar `05_triggers.sql` boş veritabanında hata verir.

### Tamer
- [ ] `01_schema.sql`: herkesin önünü açan ilk iş. Sütun uzunlukları, varsayılan değerler ve `gender` değerleri için `API_CONTRACT.md` → "Şemadan beklenenler".
- [ ] `01_schema.sql`: aynı adayın aynı hayvana iki kez başvurmasını şu an hiçbir kural engellemiyor. Öneri: `CREATE UNIQUE INDEX ... ON application (user_id, animal_id) WHERE status = 'pending';`. Testler bu kuralla da geçiyor.
- [ ] `06_roles.sql`: `API_CONTRACT.md` → "Veritabanı yetkileri" listesi. Bütün ekranlar bu yetkilerle denendi.

### Baran Arçeken
- [ ] `02_seed.sql`: `API_CONTRACT.md` → "Seed verisinden beklenenler" (bcrypt şifre, yüzde olarak doluluk, tutarlı sayaçlar).
- [ ] `03_views_queries.sql`: `v_adoptable_animals`, `API_CONTRACT.md` → "View sütunları" listesindeki adları döndürmeli. `SQL_REFERENCE.md`'deki örnek view'da barınak, şehir ve cinsiyet bu adlarla yok; o haliyle hayvan kartında görünmezler.
- [ ] Aşı takip ve istatistik sorgularının son hali `app/src/queries.js`'e girecek (`TODO(Baran Arçeken)` satırları).

### Yunus
- [ ] `app/src/pgErrors.js`: `23001` kodunu ekle. PostgreSQL 18, başvurusu olan hayvan silinince `23503` yerine `23001` veriyor; ekranda yalnızca "Veritabanı işlemi başarısız oldu" yazıyor. Madde 3'ün mesajı buna bağlı.
- [ ] `app/src/pgErrors.js`: isteğe bağlı olarak `40P01` kodunu ekle. Aynı hayvanın iki başvurusu tam aynı anda onaylanırsa nadiren çıkar; veriler doğru kalır, tekrar denemek yeterli.
- [ ] `app/src/labels.js`: şu sütunlara Türkçe başlık ekle: `vaccine_count`, `reason`, `total_adoptions`, `adoptions_last_30_days`, `pending_applications`.
- [ ] `app/src/queries.js` B bölümündeki yardımcı sorguları `API_CONTRACT.md`'ye ekle.

### Baran Aktan
- [ ] Şema ve seed gelince: bütün `sql/` dosyalarını boş veritabanında çalıştır, `sql/tests/` testlerini geçir, 11 ve 12'yi işaretle.
- [ ] `ekip/rapor/baran-aktan.md`: ekran görüntülerini ekle (gerçek seed verisiyle).

## Veritabanı ve uygulama (1–13)
- [ ] 1. ≥4 tablo, her tabloda ≥10 kayıt · 9 tablo, `02_seed.sql` · — · Baran Arçeken
- [ ] 2. PK ve FK kısıtları · `01_schema.sql` · — · Tamer
- [ ] 3. Silme kısıtı (RESTRICT/CASCADE) + sayı kısıtı (CHECK) · `01_schema.sql` · hayvan silme denemesinde hata mesajı · Tamer
- [ ] 4. Arayüzden INSERT, UPDATE, DELETE · hayvan ekle / başvuru onayla / başvuru geri çek · Yunus
- [ ] 5. Arayüzden girilen değere göre listeleme · hayvan arama (tür, yaş aralığı) · Baran Arçeken + Yunus
- [ ] 6. Arayüzden çağrılan bir VIEW · `v_adoptable_animals` · aday ana sayfa · Baran Arçeken
- [ ] 7. INDEX + arama bu index'i kullanıyor (EXPLAIN ANALYZE kanıtı) · `idx_animal_species_age` · arama ekranı · Tamer
- [ ] 8. SEQUENCE + arayüzden insert'te otomatik değer · `animal_id_seq` · hayvan ekle · Tamer
- [ ] 9. Arayüzden çağrılan sorguda UNION/INTERSECT/EXCEPT · aşısı eksik hayvanlar (EXCEPT) · aşı takip ekranı · Baran Arçeken
- [ ] 10. Aggregate + HAVING · tür bazında sahiplenme istatistiği · istatistik ekranı · Baran Arçeken
- [ ] 11. 3 parametreli SQL fonksiyonu, en az birinde RECORD + CURSOR · `fn_recommend_animals`, `fn_shelter_report`, `fn_user_application_history` · öneriler / barınak raporu / geçmişim · Baran Aktan · *kod hazır, gerçek şemayla test bekliyor*
- [ ] 12. 2 trigger, arayüzden tetiklenir, arayüze bilgilendirme mesajı · `trg_application_approved`, `trg_animal_shelter_count` · başvuru onay / hayvan ekle-sil · Baran Aktan + Yunus · *kod hazır, gerçek şemayla test bekliyor*
- [ ] 13. ≥2 rol ve yetki · `admin_role`, `candidate_role` (`06_roles.sql`) + login ve `SET ROLE` · Tamer + Yunus

## PawMatch konu maddeleri
- [ ] Hayvanlar tür, yaş, aşı durumu ve sağlık bilgileriyle kaydedilir.
- [ ] Adaylar başvuru yapar; başvurular onaylanır veya reddedilir.
- [ ] Her sahiplenme sonrası doluluk oranı ve sahiplenme istatistikleri güncellenir.

## Rapor (PDF)
- [ ] ER diyagramı (ders notasyonu)
- [ ] Her tablonun ekran görüntüsü
- [ ] Madde 1–13 için kod blokları (+ ilgili arayüz ekran görüntüsü)

## Teslim (3 Ocak 2027 21:00)
- [ ] Zip: proje kodları + `pawmatch_schema.sql` + `rapor.pdf`
- [ ] Zip içinde `slaytlar/`, `projekonusu/`, `ekip/` yok (zip açılıp kontrol edilir)
- [ ] `pawmatch_schema.sql` boş DB'de hatasız çalışıyor
- [ ] Forma yüklendi
- [ ] Sunum provası yapıldı; 4–5 Ocak randevusuna herkes katılıyor
