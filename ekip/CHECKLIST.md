# Duyuru Şartları Kontrol Listesi

Şartların tam metni `ekip/REQUIREMENTS.md`'de. Her madde için sırasıyla şunlar yazılı: SQL nesnesi · arayüz ekranı · sorumlu. Bitince `[x]` yap ve PR'da belirt.

## Açık işler (kişi bazında)
Başka birinin işini bekleyen veya ekipten birine iletilen notlar. Biten satırı sil. Ayrıntılar `ekip/API_CONTRACT.md`'de.

**Sıra:** Yunus ekran görüntülerini yeniler ve küçük düzeltmeleri yapar → Tamer ve Baran Arçeken kendi raporlarını kontrol eder → Tamer PDF'i ve zip'i hazırlar. Görüntüler çekildikten sonra arayüzün görünümü değiştirilmemeli.
- **Herkes:** `06_roles.sql` yüklendikten sonra kendi bilgisayarında `pawmatch_app` için parola belirleyip `.env`'e yazmalı (`README.md` → "Getting started").
- Mevcut veritabanı olanlar: aday kaydı, başvuru filtresi ve aşı kaydı için `README.md`'deki `ALTER TABLE` komutu, `04_functions.sql`, `05_triggers.sql` ve `06_roles.sql` çalıştırılmalı (`README.md` → "Updating an existing database"), sonra uygulama yeniden başlatılmalı.
- Tam test yapıldı (Tamer, gerçek seed ve view ile, PostgreSQL 16 ve 18): bütün `sql/` dosyaları boş veritabanına yükleniyor, `sql/tests/` geçiyor, arayüz baştan sona çalışıyor. PostgreSQL 18'deki `23001` kodu artık `pgErrors.js`'te `23503` ile aynı mesajı veriyor. Yunus PostgreSQL 17 ile yeniden denedi. Baran Aktan, PR #19 dahil son hali PostgreSQL 16 ve 18'de baştan sona denedi: testler geçiyor, arayüz iki sürümde aynı sonucu veriyor.

### Tamer
- [ ] `14-hayvan-eklendi.png` yeniden çekilince `tamer.md` madde 8'deki "#600'den sonra #658" cümlesini yeni görüntüdeki numaraya göre düzelt.
- [ ] Rapor PDF'i ve zip (`ekip/rapor/tamer.md` hazır, dört bölüm birleştirilecek). Görüntüler yenilendikten sonra.
- [ ] 9 tablonun pgAdmin ekran görüntüleri (rapor için, kodu beklemez).
- [ ] Kod bitince: `pawmatch_schema.sql` (`sql/0*.sql` dosyaları sırayla tek dosyada), boş veritabanında dene.

### Yunus
- [ ] `ekip/rapor/ekran/` içindeki 27 görüntüyü yeniden çek: hepsi PR #18'deki yeni logo ve tasarımdan önce alındı. Dosya adları ve girilen değerler (tür, yaş, aşı, eşik) aynı kalsın; raporlar bunlara göre yazıldı. `01-giris.png` artık "Kayıt ol" bağlantısını göstermeli; yeni `28-kayit.png` ve `29-kullanicilar.png` hazır. Admin görüntülerinin menüsünde artık "Kullanıcılar" da var.
- [ ] `app/src/db.js`: `pool.on('error', ...)` ekle. Şu an uygulama açıkken PostgreSQL kapanır veya yeniden başlarsa uygulama da kapanıyor. Ekledikten sonra PostgreSQL'i yeniden başlatıp dene.
- [ ] `ekip/rapor/yunus.md` → "Kurulum" 3. adım: deneme hesaplarını doğrudan yaz. Şu an `ekip/API_CONTRACT.md`'ye yönlendiriyor, `ekip/` ise zip'e girmiyor.
- [ ] `app/src/pgErrors.js`: aynı hayvana ikinci başvuruda yalnızca "Bu kayıt zaten mevcut." çıkıyor. `CONSTRAINT_MESSAGES`'a `idx_application_one_pending` için açık bir mesaj ekle (örneğin "Bu hayvan için zaten bekleyen bir başvurunuz var.").
- [ ] Artık kullanılmayan `app/public/img/mascot-dog.png` ve `app/public/models/dog.glb` dosyalarını sil (önce Baran Arçeken'e sor).
- `ekip/rapor/yunus.md` hazır; arayüz ekran görüntüleri `ekip/rapor/ekran/` klasöründe, diğer maddeler için de kullanılabilir (liste `yunus.md`'nin sonunda).

### Baran Aktan
- [ ] `sql/05_triggers.sql`'e iki ek kontrol eklendi (T4 `trg_check_applicant`, T5 `trg_check_promotion`) ve rapora 12d, 12e olarak yazıldı. Oku; sunumda sorulabilir, özellikle `SECURITY DEFINER` ve `FOR SHARE`.
- `ekip/rapor/baran-aktan.md` hazır. 7 görüntüsü yeni tasarımla çekildi (`ekip/rapor/ekran/aktan-*.png`); numaralı görüntülerden bağımsızdır, yeniden çekilmesi gerekmez.

### Baran Arçeken
- [ ] Görüntüler yenilenince `ekip/rapor/baran-arceken.md` içindeki 4 görüntünün metne uyduğunu kontrol et.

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
- [ ] Hayvanlar tür, yaş, aşı durumu ve sağlık bilgileriyle kaydedilir.
- [ ] Adaylar başvuru yapar; başvurular onaylanır veya reddedilir.
- [ ] Her sahiplenme sonrası doluluk oranı ve sahiplenme istatistikleri güncellenir.

## Rapor (PDF)
- [x] ER diyagramı (ders notasyonu) · `ekip/rapor/er-diyagrami.drawio` ve `.png` · Tamer · *Baran Aktan, Baran Arçeken ve Yunus onayladı*
- [ ] Her tablonun ekran görüntüsü
- [ ] Madde 1–13 için kod blokları (+ ilgili arayüz ekran görüntüsü)

## Teslim (3 Ocak 2027 21:00)
- [ ] Zip: proje kodları + `pawmatch_schema.sql` + `rapor.pdf`
- [ ] Zip içinde `slaytlar/`, `projekonusu/`, `ekip/` yok (zip açılıp kontrol edilir)
- [ ] `pawmatch_schema.sql` boş DB'de hatasız çalışıyor
- [ ] Forma yüklendi
- [ ] Sunum provası yapıldı; 4–5 Ocak randevusuna herkes katılıyor
