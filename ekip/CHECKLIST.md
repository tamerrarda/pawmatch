# Duyuru Şartları Kontrol Listesi

Şartların tam metni `ekip/REQUIREMENTS.md`'de. Her madde için sırasıyla şunlar yazılı: SQL nesnesi · arayüz ekranı · sorumlu. Bitince `[x]` yap ve PR'da belirt.

## Açık işler
Kod, rapor görüntüleri ve rapor metni tamam. Arayüzün görünümü artık değiştirilmemeli, yoksa görüntüler eskir.
- [ ] Form linki ilan edilince zip'i yükle (3 Ocak 2027 21:00).
- [ ] Randevu saatini öğren, prova yap, 4–5 Ocak sunumuna herkes katılsın.
- [ ] PR'ları şu sırayla birleştir: #23 → #22 → #25. #22'deki rapor metni #23'ün eklediği hesabı, #25'teki kontrol listesi de ikisini anlatıyor. #24 bağımsız, her an birleştirilebilir.
- `sql/`, `app/`, `README.md` veya `ekip/rapor/` değişirse `pawmatch_schema.sql`, `rapor.pdf` ve zip yeniden üretilmeli.
- Mevcut veritabanı olanlar: `README.md` → "Updating an existing database". `tamerarda@gmail.com` hesabı da oradaki tek komutla eklenir, veriler silinmez. `02_seed.sql`'in tamamı bütün verileri siler; çalıştırılacaksa önce uygulama kapatılmalı.
- Son test (28 Aralık 2026, PostgreSQL 18): `pawmatch_schema.sql` boş veritabanına hatasız yükleniyor, `sql/tests/` geçiyor, arayüz baştan sona denendi, PostgreSQL yeniden başlatılınca uygulama çalışmaya devam ediyor (bağlantı boştayken ve istek sürerken ayrı ayrı denendi).

## Veritabanı ve uygulama (1–13)
- [x] 1. ≥4 tablo, her tabloda ≥10 kayıt · 9 tablo, `02_seed.sql` · — · Baran Arçeken
- [x] 2. PK ve FK kısıtları · `01_schema.sql` · — · Tamer
- [x] 3. Silme kısıtı (RESTRICT/CASCADE) + sayı kısıtı (CHECK) · `01_schema.sql` · hayvan silme denemesinde hata mesajı · Tamer · *PostgreSQL 18'in `23001` kodu da `pgErrors.js`'te karşılanıyor*
- [x] 4. Arayüzden INSERT, UPDATE, DELETE · hayvan ekle / başvuru onayla / başvuru geri çek · Yunus
- [x] 5. Arayüzden girilen değere göre listeleme · hayvan arama (tür, yaş aralığı) · Baran Arçeken + Yunus
- [x] 6. Arayüzden çağrılan bir VIEW · `v_adoptable_animals` · aday ana sayfa · Baran Arçeken
- [x] 7. INDEX + arama bu index'i kullanıyor (EXPLAIN ANALYZE kanıtı) · `idx_animal_species_age` · arama ekranı · Tamer · *kanıt: `ekip/rapor/tamer-notlar.md`*
- [x] 8. SEQUENCE + arayüzden insert'te otomatik değer · `animal_id_seq` · hayvan ekle · Tamer
- [x] 9. Arayüzden çağrılan sorguda UNION/INTERSECT/EXCEPT · aşısı eksik hayvanlar (EXCEPT) · aşı takip ekranı · Baran Arçeken
- [x] 10. Aggregate + HAVING · tür bazında sahiplenme istatistiği · istatistik ekranı · Baran Arçeken
- [x] 11. 3 parametreli SQL fonksiyonu, en az birinde RECORD + CURSOR · `fn_recommend_animals`, `fn_shelter_report`, `fn_user_application_history` · öneriler / barınak raporu / geçmişim · Baran Aktan
- [x] 12. 2 trigger, arayüzden tetiklenir, arayüze bilgilendirme mesajı · `trg_application_approved`, `trg_animal_shelter_count`, ek kontroller `trg_application_animal_available`, `trg_check_applicant`, `trg_check_promotion` · başvuru onay / hayvan ekle-sil / başvuru yap · Baran Aktan + Yunus · *Tamer, Baran Aktan ve Yunus arayüzde doğruladı.*
- [x] 13. ≥2 rol ve yetki · `admin_role`, `candidate_role` (`06_roles.sql`) + login, aday kaydı, admin yetkisi verme ve `SET ROLE` · Tamer + Yunus

## PawMatch konu maddeleri
- [x] Hayvanlar tür, yaş, aşı durumu ve sağlık bilgileriyle kaydedilir.
- [x] Adaylar başvuru yapar; başvurular onaylanır veya reddedilir.
- [x] Her sahiplenme sonrası doluluk oranı ve sahiplenme istatistikleri güncellenir.

## Rapor (PDF)
- [x] ER diyagramı (ders notasyonu) · `ekip/rapor/er-diyagrami.drawio` ve `.png` · Tamer · *Baran Aktan, Baran Arçeken ve Yunus onayladı*
- [x] Her tablonun ekran görüntüsü · `ekip/rapor/ekran/tablo-*.png`
- [x] Madde 1–13 için kod blokları (+ ilgili arayüz ekran görüntüsü)

## Teslim (3 Ocak 2027 21:00)
- [x] Zip: proje kodları + `pawmatch_schema.sql` + `rapor.pdf`
- [x] Zip içinde `slaytlar/`, `projekonusu/`, `ekip/` yok (zip açılıp kontrol edilir)
- [x] `pawmatch_schema.sql` boş DB'de hatasız çalışıyor
- [ ] Forma yüklendi
- [ ] Sunum provası yapıldı; 4–5 Ocak randevusuna herkes katılıyor
