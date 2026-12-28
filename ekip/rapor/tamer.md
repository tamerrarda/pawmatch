# Rapor bölümü: ER diyagramı, Madde 2, 3, 7, 8 ve 13 (veritabanı tarafı) (Tamer)

Kod blokları `sql/01_schema.sql`, `sql/06_roles.sql` ve `app/src/queries.js` dosyalarından alındı; o dosyalar değişirse burası da güncellenmeli. Ekran görüntüleri `ekip/rapor/ekran/` klasöründen. Hata mesajları ve sorgu planı, `sql/` dosyaları boş bir PostgreSQL 18 veritabanına yüklenerek alındı.

## ER diyagramı

Diyagram derste kullanılan notasyonla (Chen / Silberschatz) çizildi.

![ER diyagramı](er-diyagrami.png)

**İlişkiler**

| İlişki | Tür | Açıklama |
|---|---|---|
| `belongs_to` | N:1 | Her hayvan tam olarak bir türe aittir. |
| `registered_at` | N:1 | Her hayvan tam olarak bir barınağa kayıtlıdır. |
| `has_record` | 1:N, tanımlayıcı | Sağlık kaydı hayvana bağlı zayıf varlıktır. |
| `animal_vaccine` | M:N | Bir hayvana birçok aşı, bir aşı birçok hayvana uygulanabilir. Uygulama tarihi (`applied_date`) ilişkinin niteliğidir. |
| `submits` | 1:N | Her başvuruyu tam olarak bir aday yapar. |
| `made_for` | N:1 | Her başvuru tam olarak bir hayvan içindir; bir hayvana birden fazla başvuru yapılabilir. |
| `results_in` | 1:1 | Her sahiplenme bir başvurudan doğar; bir başvurunun en fazla bir sahiplenmesi olur. |

**Tablolara dönüşüm**

- Yedi güçlü varlığın her biri bir tablo oldu.
- 1:N ilişkilerde yabancı anahtar "çok" tarafına kondu (`animal.species_id`, `animal.shelter_id`, `application.user_id`, `application.animal_id`).
- `health_record` zayıf varlık olduğu için birincil anahtarı, sahibinin anahtarı ile ayırıcıdan oluşur: `(animal_id, record_no)`.
- M:N ilişki `animal_vaccine` tablosuna dönüştü: `(animal_id, vaccine_id)` ve `applied_date`.
- 1:1 ilişkide yabancı anahtar tam katılımlı taraftadır: `adoption.application_id`. `UNIQUE` olması ilişkiyi bire bir tutar.

**Normalizasyon.** Bütün tablolar 3NF'dedir. Nitelikler atomiktir. Bileşik anahtarlı iki tabloda (`health_record`, `animal_vaccine`) diğer nitelikler anahtarın tamamına bağlıdır. Tür, barınak, aşı ve kullanıcı bilgileri yalnızca kendi tablolarında durur, diğer tablolar bunlara yabancı anahtarla bağlanır.

**Bilerek saklanan değer.** `shelter.current_count` hayvanlardan sayılarak da bulunabilir. Konu her sahiplenmeden sonra doluluğun güncellenmesini istediği için bu değer saklanır ve trigger'larla güncellenir (madde 12).

## Tabloların ekran görüntüleri

Görüntüler pgAdmin'den, `sql/` dosyaları boş veritabanına yüklendikten sonra alındı.

### `shelter`

![shelter tablosu](ekran/tablo-1-shelter.png)

### `species`

![species tablosu](ekran/tablo-2-species.png)

### `animal`

![animal tablosu](ekran/tablo-3-animal.png)

### `health_record`

![health_record tablosu](ekran/tablo-4-health_record.png)

### `vaccine`

![vaccine tablosu](ekran/tablo-5-vaccine.png)

### `animal_vaccine`

![animal_vaccine tablosu](ekran/tablo-6-animal_vaccine.png)

### `app_user`

![app_user tablosu](ekran/tablo-7-app_user.png)

### `application`

![application tablosu](ekran/tablo-8-application.png)

### `adoption`

![adoption tablosu](ekran/tablo-9-adoption.png)

## Madde 2: Birincil ve yabancı anahtarlar

Dokuz tablonun hepsinde birincil anahtar var. Tablolar sekiz yabancı anahtarla birbirine bağlı.

| Tablo | Birincil anahtar | Yabancı anahtar |
|---|---|---|
| `shelter` | `shelter_id` | |
| `species` | `species_id` | |
| `animal` | `animal_id` | `species_id` → `species`, `shelter_id` → `shelter` |
| `health_record` | `(animal_id, record_no)` | `animal_id` → `animal` |
| `vaccine` | `vaccine_id` | |
| `animal_vaccine` | `(animal_id, vaccine_id)` | `animal_id` → `animal`, `vaccine_id` → `vaccine` |
| `app_user` | `user_id` | |
| `application` | `application_id` | `user_id` → `app_user`, `animal_id` → `animal` |
| `adoption` | `adoption_id` | `application_id` → `application` |

Örnek olarak `animal` ve `health_record` tabloları:

```sql
CREATE TABLE animal (
  animal_id   INTEGER PRIMARY KEY DEFAULT nextval('animal_id_seq'),
  name        VARCHAR(60) NOT NULL,
  species_id  INTEGER NOT NULL REFERENCES species,
  shelter_id  INTEGER NOT NULL REFERENCES shelter,
  age         INTEGER NOT NULL CHECK (age >= 0),                          -- Req 3: number constraint
  gender      VARCHAR(6) NOT NULL CHECK (gender IN ('male', 'female')),
  status      VARCHAR(10) NOT NULL DEFAULT 'in_shelter'
              CHECK (status IN ('in_shelter', 'adopted')),
  intake_date DATE NOT NULL DEFAULT CURRENT_DATE
);

CREATE TABLE health_record (
  animal_id   INTEGER NOT NULL REFERENCES animal ON DELETE CASCADE,       -- Req 3: delete constraint
  record_no   INTEGER NOT NULL CHECK (record_no > 0),
  record_date DATE NOT NULL,
  description VARCHAR(500) NOT NULL,
  vet_name    VARCHAR(80) NOT NULL,
  PRIMARY KEY (animal_id, record_no)
);
```

## Madde 3: Silme ve sayı kısıtları

### Silme kısıtı

| Yabancı anahtar | Kural | Neden |
|---|---|---|
| `application.animal_id` | `RESTRICT` | Başvurusu olan hayvan silinemez, başvuru geçmişi kaybolmaz. |
| `animal_vaccine.vaccine_id` | `RESTRICT` | Bir hayvana uygulanmış aşı listeden silinemez. |
| `health_record.animal_id` | `CASCADE` | Hayvan silinince sağlık kayıtları da silinir. |
| `animal_vaccine.animal_id` | `CASCADE` | Hayvan silinince aşı kayıtları da silinir. |

**Senaryo (RESTRICT):** Personel, başvurusu olan bir hayvanı silmeye çalışır. PostgreSQL silmeyi reddeder, uygulama hatayı Türkçe gösterir.

```sql
DELETE FROM animal WHERE animal_id = 1;
```

```
ERROR:  update or delete on table "animal" violates RESTRICT setting of foreign key constraint "application_animal_id_fkey" on table "application"
DETAIL:  Key (animal_id)=(1) is referenced from table "application".
```

![Silme engellendi](ekran/16-silme-engellendi.png)

**Senaryo (CASCADE):** Başvurusu olmayan 2 numaralı hayvanın 2 sağlık ve 5 aşı kaydı vardı. Hayvan silinince iki tabloda da kaydı kalmadı.

### Sayı kısıtı

| Sütun | Kısıt |
|---|---|
| `shelter.capacity` | `CHECK (capacity > 0)` |
| `shelter.current_count` | `CHECK (current_count >= 0)` |
| `animal.age` | `CHECK (age >= 0)` |
| `health_record.record_no` | `CHECK (record_no > 0)` |
| `adoption.occupancy_rate_after` | `CHECK (occupancy_rate_after BETWEEN 0 AND 100)` |

Yaşı -1 olan bir hayvan eklenmek istenince:

```
ERROR:  new row for relation "animal" violates check constraint "animal_age_check"
```

Arayüz yaşı form gönderilince ayrıca kontrol eder. Kısıt, veri başka bir yoldan gelse de hatalı kaydı engeller.

## Madde 7: Index

**Senaryo:** Aday, arama ekranında tür ve yaş aralığı seçer (madde 5). Index bu iki sütun üzerindedir. Eşitlikle aranan `species_id` önce, aralıkla aranan `age` sonra gelir.

```sql
CREATE INDEX idx_animal_species_age ON animal (species_id, age);
```

**Ekran:** `/animals`, tür "Kedi", yaş 0-5

![Arama sonuçları](ekran/03-arama-sonuclari.png)

Aynı aramanın planı, `candidate_role` ile:

```sql
EXPLAIN (ANALYZE, BUFFERS OFF)
SELECT * FROM v_adoptable_animals
WHERE species_id = 2 AND age BETWEEN 0 AND 5;
```

```
Hash Join  (cost=6.93..17.78 rows=98 width=62) (actual time=0.028..0.052 rows=81.00 loops=1)
  Hash Cond: (a.shelter_id = sh.shelter_id)
  ->  Nested Loop  (cost=5.66..16.16 rows=98 width=34) (actual time=0.013..0.031 rows=81.00 loops=1)
        ->  Seq Scan on species s  (cost=0.00..1.14 rows=1 width=11) (actual time=0.002..0.002 rows=1.00 loops=1)
              Filter: (species_id = 2)
              Rows Removed by Filter: 10
        ->  Bitmap Heap Scan on animal a  (cost=5.66..14.04 rows=98 width=27) (actual time=0.010..0.023 rows=81.00 loops=1)
              Recheck Cond: ((species_id = 2) AND (age >= 0) AND (age <= 5))
              Filter: ((status)::text = 'in_shelter'::text)
              Rows Removed by Filter: 28
              Heap Blocks: exact=6
              ->  Bitmap Index Scan on idx_animal_species_age  (cost=0.00..5.64 rows=119 width=0) (actual time=0.004..0.004 rows=109.00 loops=1)
                    Index Cond: ((species_id = 2) AND (age >= 0) AND (age <= 5))
                    Index Searches: 1
  ->  Hash  (cost=1.12..1.12 rows=12 width=36) (actual time=0.011..0.011 rows=12.00 loops=1)
        Buckets: 1024  Batches: 1  Memory Usage: 9kB
        ->  Seq Scan on shelter sh  (cost=0.00..1.12 rows=12 width=36) (actual time=0.006..0.006 rows=12.00 loops=1)
Planning Time: 0.553 ms
Execution Time: 0.088 ms
```

`Bitmap Index Scan on idx_animal_species_age` satırı index'in kullanıldığını gösterir. `Index Cond` satırında hem tür hem yaş koşulu var, yani ikisi de index üzerinden aranır.

İkinci bir index iş kuralı için kullanılır: aynı adayın aynı hayvan için bekleyen en fazla bir başvurusu olabilir.

```sql
CREATE UNIQUE INDEX idx_application_one_pending ON application (user_id, animal_id)
WHERE status = 'pending';
```

## Madde 8: Sequence

**Senaryo:** Personel "Hayvan ekle" formunu doldurur. Formda numara sorulmaz, `animal_id` değerini `animal_id_seq` verir.

```sql
CREATE SEQUENCE animal_id_seq START 1;
-- animal tablosunda:
animal_id INTEGER PRIMARY KEY DEFAULT nextval('animal_id_seq')
```

Arayüzün çalıştırdığı sorguda `animal_id` yoktur, atanan numara `RETURNING` ile geri alınır:

```sql
INSERT INTO animal (name, species_id, shelter_id, age, gender, intake_date)
VALUES ($1, $2, $3, $4, $5, $6) RETURNING animal_id;
```

![Hayvan eklendi](ekran/14-hayvan-eklendi.png)

Örnek veride son numara #600 idi, eklenen hayvan #601 oldu. Numaralar arasında boşluk olabilir: sequence, geri alınan bir eklemede veya silinen bir kayıtta numarayı geri vermez. Böylece aynı numara iki kez kullanılmaz.

## Madde 13: Roller ve yetkiler (veritabanı tarafı)

Uygulama tarafı (giriş, `SET ROLE`, ekran koruması) bir sonraki başlıktadır.

| Rol | Görevi |
|---|---|
| `admin_role` | Barınak personeli |
| `candidate_role` | Sahiplenme adayı |
| `pawmatch_app` | Uygulamanın bağlandığı kullanıcı. Girişten önce yalnızca `app_user` tablosunu okur ve yeni aday hesabı ekler. |

| Nesne | `admin_role` | `candidate_role` |
|---|---|---|
| `animal` | SELECT, INSERT, UPDATE, DELETE | SELECT |
| `shelter` | SELECT, UPDATE | SELECT |
| `species`, `vaccine` | SELECT | SELECT |
| `application` | SELECT, UPDATE | SELECT, DELETE; INSERT yalnızca `user_id`, `animal_id`, `note` |
| `adoption` | SELECT, INSERT | yok |
| `health_record` | SELECT, INSERT, UPDATE | yok |
| `animal_vaccine` | SELECT, INSERT | SELECT |
| `app_user` | SELECT yalnızca `user_id`, `full_name`, `email`, `role`; UPDATE yalnızca `role` | yok |
| `v_adoptable_animals` | yok | SELECT |

```sql
GRANT admin_role, candidate_role TO pawmatch_app WITH INHERIT FALSE;
GRANT SELECT ON app_user TO pawmatch_app;
GRANT INSERT (full_name, email, password_hash) ON app_user TO pawmatch_app;

GRANT SELECT, INSERT, UPDATE, DELETE ON animal TO admin_role;
GRANT SELECT (user_id, full_name, email, role), UPDATE (role) ON app_user TO admin_role;  -- not password_hash

GRANT SELECT, DELETE ON application TO candidate_role;
GRANT INSERT (user_id, animal_id, note) ON application TO candidate_role;
```

- `INHERIT FALSE` sayesinde `pawmatch_app`, `SET ROLE` çalıştırmadan iki rolün yetkilerini kullanamaz.
- Kayıt ekranından yalnızca aday hesabı açılır. `pawmatch_app` `role` sütununa yazamaz, sütun varsayılan `'candidate'` değerini alır; bu yüzden kimse kendini admin yapamaz. İlk personel hesaplarını veritabanı sahibi ekler; personel daha sonra bir adaya admin yetkisi verebilir.
- Aday `status` sütununa değer yazamaz, bu yüzden kendi başvurusunu onaylanmış olarak ekleyemez.
- İki rol de şifre özetini okuyamaz.

Roller veritabanında denendi:

| Rol | İşlem | Sonuç |
|---|---|---|
| `candidate_role` | `animal` tablosuna ekleme | `permission denied for table animal` |
| `candidate_role` | `status = 'approved'` ile başvuru ekleme | `permission denied for table application` |
| `candidate_role` | `password_hash` okuma | `permission denied for table app_user` |
| `admin_role` | `password_hash` okuma | `permission denied for table app_user` |
| `admin_role` | `animal_vaccine` kaydı silme | `permission denied for table animal_vaccine` |
| `pawmatch_app` | `role = 'admin'` ile hesap ekleme | `permission denied for table app_user` |
| `pawmatch_app` | `SET ROLE` olmadan `animal` okuma | `permission denied for table animal` |
