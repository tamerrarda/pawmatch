# Duyuru Şartları Kontrol Listesi

Şartların tam metni `ekip/REQUIREMENTS.md`'de. Her madde için sırasıyla şunlar yazılı: SQL nesnesi · arayüz ekranı · sorumlu. Bitince `[x]` yap ve PR'da belirt.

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
- [ ] 11. 3 parametreli SQL fonksiyonu, en az birinde RECORD + CURSOR · `fn_recommend_animals`, `fn_shelter_report`, `fn_user_application_history` · öneriler / barınak raporu / geçmişim · Baran Aktan
- [ ] 12. 2 trigger, arayüzden tetiklenir, arayüze bilgilendirme mesajı · `trg_application_approved`, `trg_animal_shelter_count` · başvuru onay / hayvan ekle-sil · Baran Aktan + Yunus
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
