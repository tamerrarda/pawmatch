# Ekip ve Agent Çalışma Rehberi

Bu rehber, dört kişinin kendi seçtiği AI agent'larla (Claude Code, Codex, Cursor, Copilot, Gemini vb.) aynı şekilde çalışabilmesi içindir. Hangi agent olursa olsun bu kurallara uyulur. Hocaya teslim edilmez.

## 0. Agent'a ilk iş olarak okut (bu sırayla)
1. `ekip/AGENT_GUIDE.md` (bu dosya): çalışma kuralları.
2. `ekip/REQUIREMENTS.md`: hocanın proje şartları. Her şeyin üstündedir.
3. `ekip/PLAN.md`: plan, tablolar, 13 maddenin karşılanması, kim ne yapacak.
4. `ekip/CHECKLIST.md`: her maddenin durumu. Bir maddeyi bitirince burayı güncelle. İşe başlamadan önce "Açık işler" bölümünde kendi adına yazılanlara bak; başkasından bir şey gerekiyorsa sen de oraya yaz.
5. `ekip/API_CONTRACT.md`: arayüzün çağırdığı sorgu ve fonksiyon imzaları. İmza değiştirmeden önce ekibe sor.
6. `ekip/NOTATION.md`: dersin ER notasyonu ve ER→tablo dönüşüm kuralları (ER/şema işinde).
7. `ekip/SQL_REFERENCE.md`: dersin SQL kalıpları (fonksiyon, cursor, trigger, view, index, rol). SQL yazarken bu kalıplara uy.

## Değişmez kurallar
- Ders slaytları ve duyuru PDF'i (`slaytlar/`, `projekonusu/`) yalnızca Tamer'in makinesinde durur: asla commit'lenmez, push'lanmaz, zip'e konmaz. Ekibin onlara ihtiyacı yok; gereken her şey `REQUIREMENTS.md`, `NOTATION.md` ve `SQL_REFERENCE.md`'de.
- Hiçbir AI agent co-author değildir: commit ve PR mesajlarına `Co-Authored-By: ...` veya `Generated with ...` satırı eklenmez. İşi birlikte yapan ekip üyeleri `Co-authored-by` ile yazılabilir.
- Proje duyurusundaki her şart karşılanmalı. Emin olmadığında `ekip/REQUIREMENTS.md`'ye ve `ekip/CHECKLIST.md`'ye bak; agent'ın önerisi şartlarla çelişirse şartlar kazanır.
- Kendi görev alanının dışındaki dosyaları değiştirmeden önce sahibine haber ver (bkz. bölüm 2).

## 1. İlk kurulum (herkes bir kez yapar)
```sh
git clone <repo-url> pawmatch && cd pawmatch
git config user.name  "<Adın Soyadın>"
git config user.email "<GitHub e-postan>"
```
- PostgreSQL 16+ kur. Yerel DB adı: `pawmatch`. Bağlantı bilgisi `.env` içinde (`.env.example`'dan kopyala), asla commit'leme. `pawmatch_app` parolasını herkes kendisi belirler (`README.md` → "Getting started").
- Bazı agent'lar commit/PR mesajlarına kendiliğinden `Co-Authored-By: ...` veya `Generated with ...` satırı ekler. Her commit'te kontrol et; eklendiyse `git commit --amend` ile sil.

## 2. Görev sahipliği
- **Tamer**: `sql/01_schema.sql` (tablolar, PK/FK, CHECK, silme kısıtları, sequence, index), `sql/06_roles.sql` (roller, GRANT), ER diyagramı, entegrasyon, rapor birleştirme, zip.
- **Baran Aktan**: `sql/04_functions.sql` (3 fonksiyon, en az biri record + cursor), `sql/05_triggers.sql` (3 trigger + bilgilendirme mesajları), test senaryoları.
- **Baran Arçeken**: `sql/02_seed.sql` (her tabloda ≥10 kayıt, `animal`'da yüzlerce), `sql/03_views_queries.sql` (view, arama, EXCEPT/UNION, aggregate + HAVING).
- **Yunus**: `app/` (arayüz; teknoloji seçimi onun, ORM yok), login + rol ekranları, CRUD, arama, trigger mesajlarının gösterimi.
- **Herkes**: kendi kısmının rapor bölümü → `ekip/rapor/<isim>.md` (kod blokları + ekran görüntüleri).

## 3. SQL dosya düzeni
`sql/` altındaki dosyalar numara sırasıyla, boş bir veritabanında baştan sona hatasız çalışmalı:
```
sql/01_schema.sql  sql/02_seed.sql  sql/03_views_queries.sql  sql/04_functions.sql  sql/05_triggers.sql  sql/06_roles.sql
```
- Her dosya yeniden çalıştırılabilir olsun (`DROP ... IF EXISTS` / `CREATE OR REPLACE`).
- Test: `dropdb --if-exists pawmatch && createdb pawmatch && for f in sql/0*.sql; do psql -v ON_ERROR_STOP=1 -d pawmatch -f "$f" || break; done`
- Her dosya `SET client_encoding = 'UTF8';` ile başlasın. Yoksa Windows'ta Türkçe harfler bozulabilir.
- Fonksiyon, trigger ve yetki testleri (bütün `sql/0*.sql` dosyaları yüklendikten sonra): `for f in sql/tests/*.sql; do psql -v ON_ERROR_STOP=1 -d pawmatch -f "$f" || break; done`. Her dosya sonunda `all checks passed` yazmalı. Testler kendi verisini geri alır. `test_roles.sql` rol değiştirdiği için testler süper kullanıcıyla çalıştırılır. Şema, fonksiyon, trigger veya yetki değiştiren herkes bunları çalıştırır.
- Her SQL nesnesinin üstüne hangi duyuru maddesini karşıladığını yaz: `-- Req 11: function with RECORD + CURSOR`.

## 4. İsimlendirme
- Tüm DB nesneleri İngilizce, snake_case. Tablolar tekil: `animal`, `application`, `animal_vaccine`. `user` gibi ayrılmış kelimeler kullanılmaz (`app_user`).
- PK: `<tablo>_id` (ör. `animal_id`). FK aynı adı taşır.
- Durum değerleri küçük harf İngilizce: `'in_shelter'`, `'adopted'`, `'pending'`, `'approved'`, `'rejected'`.
- Arayüzde kullanıcıya görünen metinler, rapor ve sunum Türkçe.
- View `v_`, fonksiyon `fn_`, trigger `trg_`, trigger fonksiyonu `trgf_`, index `idx_`, sequence `_seq` ile.
- Uygulama kodu, değişkenler ve yorumlar İngilizce.

## 5. Git akışı
- İşe başlarken güncel `main`'den yeni branch aç: `git switch main && git pull && git switch -c feat/<isim>-<konu>`.
- Branch: `feat/<isim>-<konu>` (ör. `feat/baran-aktan-triggers`). Küçük, sık commit.
- Commit mesajı İngilizce, emir kipinde: `Add adoption approval trigger`. AI agent için Co-Authored-By satırı yok.
- PR açmadan önce: SQL testini (bu rehberin 3. bölümü) çalıştır, `ekip/CHECKLIST.md`'yi güncelle.
- PR'ı en az 1 kişi onaylar, sonra `main`'e merge edilir. `main`'e doğrudan push yok.
- İşin `main`'e merge edilince gruba haber ver; başkaları onu bekliyor olabilir.

## 6. Agent'a nasıl iş verilir
- Göreve başlarken: "ekip/AGENT_GUIDE.md, ekip/PLAN.md, ekip/CHECKLIST.md ve ekip/API_CONTRACT.md'yi oku; ben <isim>, görevim <X>."
- Agent duyuru şartıyla çelişen bir şey önerirse `ekip/REQUIREMENTS.md` kazanır. Plan değişikliği gerekiyorsa `ekip/PLAN.md` için PR açılır.
- `ekip/API_CONTRACT.md`'deki imzalar sözleşmedir: değişiklik gerekiyorsa Yunus'a ve imzanın sahibine haber ver.
- Tablo ve sütun adları `ekip/PLAN.md`'deki gibi kalır. Farklı bir ad gerekiyorsa önce gruba yaz: fonksiyonlar, trigger'lar, seed ve arayüz bu adlara bağlı.
- Agent'tan commit istediğinde mesajın İngilizce olduğunu ve AI agent için co-author satırı olmadığını kontrol et.
