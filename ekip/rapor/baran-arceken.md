# Rapor bölümü: Madde 1, 5, 6, 9 ve 10 (Baran Arçeken)

Kod blokları `sql/02_seed.sql`, `sql/03_views_queries.sql` ve `app/src/queries.js` ile aynıdır; o dosyalar değişirse burası da güncellenmeli. Ekran görüntüleri `ekip/rapor/ekran/` klasöründen.

## Madde 1: Tablolar ve kayıtlar

Veritabanında 9 tablo var ve her birinde en az 10 kayıt bulunuyor.

| Tablo | Kayıt |
|---|---|
| `shelter` | 12 |
| `species` | 11 |
| `animal` | 600 |
| `health_record` | 1094 |
| `vaccine` | 11 |
| `animal_vaccine` | 3242 |
| `app_user` | 61 |
| `application` | 241 |
| `adoption` | 105 |

- Barınak, tür, aşı ve personel listeleri elle yazıldı. Hayvanlar `generate_series` ile üretildi; tür, yaş, barınak ve tarihler her yüklemede aynı sonucu veren bir fonksiyonla dağıtılıyor.
- Tarihler bugünden geriye doğru hesaplanıyor, bu yüzden "son 30 gün" gibi raporlar her zaman dolu görünür.
- Veriler kendi içinde tutarlı: onaylanan her başvurunun hayvanı sahiplendirilmiş durumda, bir `adoption` kaydı var ve barınak sayaçları gerçek hayvan sayısına eşit. Dosyanın sonundaki kontroller bir çelişki bulursa hiçbir kayıt yüklenmez.

```sql
INSERT INTO animal (name, species_id, shelter_id, age, gender, status, intake_date)
SELECT name, species_id, shelter_id, age, gender,
       CASE WHEN adopted_ago IS NULL THEN 'in_shelter' ELSE 'adopted' END,
       CURRENT_DATE - intake_ago
FROM seed_animal
ORDER BY intake_ago DESC, n;
```

Sahiplenme anındaki doluluk oranı, o gün barınakta bulunan hayvanlardan hesaplanır:

```sql
INSERT INTO adoption (application_id, adopted_at, occupancy_rate_after)
SELECT ap.application_id, ap.decided_at,
       ROUND(100.0 * (SELECT COUNT(*)
                      FROM animal other
                      LEFT JOIN application other_ap ON other_ap.animal_id = other.animal_id
                                                    AND other_ap.status = 'approved'
                      WHERE other.shelter_id = a.shelter_id
                        AND other.intake_date <= ap.decided_at::date
                        AND (other_ap.decided_at IS NULL OR other_ap.decided_at > ap.decided_at))
             / sh.capacity, 1)
FROM application ap
JOIN animal a   ON a.animal_id = ap.animal_id
JOIN shelter sh ON sh.shelter_id = a.shelter_id
WHERE ap.status = 'approved'
ORDER BY ap.decided_at, ap.application_id;
```

## Madde 5: Girilen değere göre listeleme

**Senaryo:** Aday bir tür ve yaş aralığı girer, uygun hayvanlar listelenir. Sorgu view üzerinden çalışır; koşullar `animal` tablosuna iner ve `idx_animal_species_age` index'ini kullanır (madde 7).

**Ekran:** `/animals`

```sql
SELECT * FROM v_adoptable_animals
WHERE species_id = $1 AND age BETWEEN $2 AND $3;
```

Tür "Kedi", yaş 0-5 girildiğinde:

![Arama sonuçları](ekran/03-arama-sonuclari.png)

## Madde 6: View

**Senaryo:** Aday ana sayfası, yuva bekleyen bütün hayvanları barınak ve şehir bilgisiyle gösterir. View, üç tablonun birleşimini ve `in_shelter` koşulunu tek yerde toplar; ana sayfa ve arama aynı tanımı kullanır. Ana sayfa sonucu 24'er hayvanlık sayfalar halinde listeler.

**Ekran:** `/animals`

```sql
CREATE OR REPLACE VIEW v_adoptable_animals AS
SELECT a.animal_id, a.name, a.species_id, s.name AS species_name, a.age, a.gender,
       sh.name AS shelter_name, sh.city
FROM animal a
JOIN species s  ON s.species_id = a.species_id
JOIN shelter sh ON sh.shelter_id = a.shelter_id
WHERE a.status = 'in_shelter';
```

Ana sayfanın çalıştırdığı sorgu (`$1` = sayfa boyu, `$2` = başlangıç):

```sql
SELECT * FROM v_adoptable_animals
ORDER BY animal_id
LIMIT $1 OFFSET $2;
```

![Aday ana sayfa](ekran/02-aday-ana-sayfa.png)

## Madde 9: EXCEPT

**Senaryo:** Personel bir aşı seçer, barınaklarda bu aşıyı henüz olmamış hayvanları görür. Barınaktaki hayvanlar kümesinden aşıyı olmuş hayvanlar kümesi çıkarılır. En uzun süredir bekleyen hayvan üstte gelir, barınak ve şehir de listelenir.

**Ekran:** `/admin/vaccines`

```sql
SELECT a.animal_id, a.name, s.name AS species_name, a.age,
       sh.name AS shelter_name, sh.city, a.intake_date
FROM (
  SELECT animal_id FROM animal WHERE status = 'in_shelter'
  EXCEPT
  SELECT animal_id FROM animal_vaccine WHERE vaccine_id = $1
) AS missing
JOIN animal a   ON a.animal_id = missing.animal_id
JOIN species s  ON s.species_id = a.species_id
JOIN shelter sh ON sh.shelter_id = a.shelter_id
ORDER BY a.intake_date, a.animal_id;
```

"Kuduz" aşısı seçildiğinde:

![Aşı takibi](ekran/22-asi-takibi.png)

## Madde 10: Aggregate fonksiyon ve HAVING

**Senaryo:** Personel hangi türlerin daha çok sahiplenildiğini ve ortalama kaç gün beklediğini görür. Girilen eşik `HAVING` ile uygulanır: çok az sahiplenilen türlerin ortalaması yanıltıcı olacağı için listeden çıkarılabilir.

**Ekran:** `/admin/stats`

```sql
SELECT s.name AS species_name,
       COUNT(*) AS adoptions,
       ROUND(AVG(ad.adopted_at::date - a.intake_date), 1) AS avg_wait_days
FROM adoption ad
JOIN application ap ON ap.application_id = ad.application_id
JOIN animal a       ON a.animal_id = ap.animal_id
JOIN species s      ON s.species_id = a.species_id
GROUP BY s.species_id, s.name
HAVING COUNT(*) >= $1
ORDER BY adoptions DESC, avg_wait_days;
```

En az sahiplenme sayısı 1 girildiğinde:

![Sahiplenme istatistikleri](ekran/23-istatistik.png)
