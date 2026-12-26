# Tamer'in rapor notları: madde 7 kanıtı ve 3NF kontrolü

> Ham notlar. `ekip/rapor/tamer.md` kod bitince bunlardan yazılacak.
> 26 Aralık 2026'da `main` (`484931a`) boş veritabanına yüklenerek alındı.

## Madde 7: `EXPLAIN ANALYZE`

Arama ekranında tür "Kedi", yaş 1-3 seçilince çalışan sorgu, `candidate_role` ile (PostgreSQL 16):

```sql
EXPLAIN ANALYZE
SELECT * FROM v_adoptable_animals
WHERE species_id = 2 AND age BETWEEN 1 AND 3;
```

```
Hash Join  (cost=6.04..14.70 rows=40 width=62) (actual time=0.026..0.040 rows=28 loops=1)
  Hash Cond: (a.shelter_id = sh.shelter_id)
  ->  Nested Loop  (cost=4.77..13.29 rows=40 width=34) (actual time=0.012..0.023 rows=28 loops=1)
        ->  Seq Scan on species s  (cost=0.00..1.14 rows=1 width=11) (actual time=0.001..0.003 rows=1 loops=1)
              Filter: (species_id = 2)
              Rows Removed by Filter: 10
        ->  Bitmap Heap Scan on animal a  (cost=4.77..11.75 rows=40 width=27) (actual time=0.009..0.017 rows=28 loops=1)
              Recheck Cond: ((species_id = 2) AND (age >= 1) AND (age <= 3))
              Filter: ((status)::text = 'in_shelter'::text)
              Rows Removed by Filter: 11
              Heap Blocks: exact=6
              ->  Bitmap Index Scan on idx_animal_species_age  (cost=0.00..4.76 rows=49 width=0) (actual time=0.005..0.005 rows=39 loops=1)
                    Index Cond: ((species_id = 2) AND (age >= 1) AND (age <= 3))
  ->  Hash  (cost=1.12..1.12 rows=12 width=36) (actual time=0.006..0.006 rows=12 loops=1)
        Buckets: 1024  Batches: 1  Memory Usage: 9kB
        ->  Seq Scan on shelter sh  (cost=0.00..1.12 rows=12 width=36) (actual time=0.002..0.003 rows=12 loops=1)
Planning Time: 0.572 ms
Execution Time: 0.083 ms
```

- Kanıt satırı: `Bitmap Index Scan on idx_animal_species_age`. Hem tür hem yaş koşulu index üzerinde (`Index Cond`).
- PostgreSQL 18 aynı planı seçiyor.
- Arayüzden gelen gerçek arama isteğinin planı sunucuda `auto_explain` ile yakalandı: aynı plan, aynı index.
- 11 türün hepsi 0-40 (formun varsayılanı), 0-2, 1-3 ve 0-10 aralıklarıyla denendi: hepsi index'i kullanıyor.
- 600 hayvanlık seed üzerinde planlayıcının tahmini toplam maliyeti index kullanılan planda 14.70, sıralı tarama kullanılan planda 20.95. Çalışma süreleri için tekrarlı karşılaştırma yapılmadı.

## 3NF kontrolü

Bütün nitelikler atomik (1NF). Aşağıda her tablonun aday anahtarları ve anahtar olmayan niteliklerin bağımlılığı var.

| Tablo | Aday anahtar | Bağımlılık |
|---|---|---|
| `shelter` | `shelter_id` | → `name, city, capacity, current_count` |
| `species` | `species_id`; `name` | anahtar dışı nitelik yok |
| `animal` | `animal_id` | → `name, species_id, shelter_id, age, gender, status, intake_date` |
| `health_record` | `(animal_id, record_no)` | → `record_date, description, vet_name` |
| `vaccine` | `vaccine_id`; `name` | → `is_mandatory` |
| `animal_vaccine` | `(animal_id, vaccine_id)` | → `applied_date` |
| `app_user` | `user_id`; `email` | → `full_name, password_hash, role` |
| `application` | `application_id` | → `user_id, animal_id, status, applied_at, decided_at, note` |
| `adoption` | `adoption_id`; `application_id` | → `adopted_at, occupancy_rate_after` |

- Kısmi bağımlılık yok: bileşik anahtarlı iki tabloda nitelikler anahtarın tamamına bağlı (2NF).
- Dolaylı bağımlılık yok: tür, barınak, aşı ve kullanıcı bilgileri kendi tablolarında, diğer tablolarda yalnızca FK var (3NF).
- **Sonuç:** 9 tablonun hepsi 3NF'yi sağlıyor.

Sorulursa: bilerek saklanan türetilebilir değerler. Üçü de kendi tablosunun anahtarına bağlı olduğu için 3NF'yi bozmaz.
- `shelter.current_count`: hayvanlardan sayılabilir. Doluluk her sahiplenmede trigger ile güncellensin diye saklanıyor (madde 12). Seed'den ve arayüz testinden sonra bütün barınaklarda gerçek sayıyla eşit.
- `animal.status`: sahiplendirilmiş olması onaylı başvurudan anlaşılabilir. Arama ve view kolay olsun diye saklanıyor, trigger güncelliyor.
- `adoption.occupancy_rate_after`: sahiplenme anındaki oranın kaydı. Barınak sayısı sonradan değiştiği için bugünkü veriden okunamaz.
