# Rapor bölümü: Madde 11 ve 12 (Baran Aktan)

Kod blokları `sql/04_functions.sql` ve `sql/05_triggers.sql` ile aynıdır; o dosyalar değişirse burası da güncellenmeli. Ekran görüntüleri `ekip/rapor/ekran/` klasöründe, deneme verisiyle (`sql/02_seed.sql`) alındı.

## Madde 11: Parametre alan üç SQL fonksiyonu

Üç fonksiyon da parametrelerini arayüzden alır, sonucu ekranda tablo olarak gösterilir. Her biri farklı bir ihtiyacı karşılar.

### 11a. `fn_recommend_animals`: adaya hayvan önerisi (RECORD + CURSOR)

**Senaryo:** Aday bir tür ve en büyük yaş seçer. Sistem uygun hayvanları 100 üzerinden puanlar ve en iyi 10 tanesini nedeniyle birlikte gösterir. Adayın daha önce başvurduğu hayvanlar listeye girmez.

**Puanlama:**
- Tamamlanan zorunlu aşılar: en fazla 40 puan
- Genç yaş: en fazla 30 puan
- Barınakta bekleme süresi: en fazla 30 puan (bir yılda tamamlanır). Böylece uzun süredir bekleyen hayvanlar öne çıkar.

**RECORD ve CURSOR kullanımı:**
- `cur_animals CURSOR FOR ...` puana göre sıralı sorguyu tanımlar.
- `rec RECORD` okunan satırı tutar.
- `OPEN` cursor'ı açar, `FETCH ... INTO rec` sıradaki satırı okur, `CLOSE` kapatır.
- Döngü her hayvan için duruma göre bir açıklama metni kurar ve 10 satırda durur. Satır satır işlem gerektiği için burada cursor kullanıldı.

**Arayüzden çağrı:** `SELECT * FROM fn_recommend_animals($1, $2, $3);`

```sql
CREATE FUNCTION fn_recommend_animals(p_user_id INTEGER, p_species_id INTEGER, p_max_age INTEGER)
RETURNS TABLE (
  animal_id     INTEGER,
  animal_name   TEXT,
  age           INTEGER,
  shelter_name  TEXT,
  city          TEXT,
  vaccine_count INTEGER,
  score         INTEGER,
  reason        TEXT
)
LANGUAGE plpgsql
AS $$
DECLARE
  c_max_results CONSTANT INTEGER := 10;
  v_mandatory_total INTEGER;
  v_result_count    INTEGER := 0;
  rec RECORD;
  cur_animals CURSOR FOR
    SELECT m.*,
           ROUND(40.0 * m.mandatory_done / GREATEST(v_mandatory_total, 1)
               + 30.0 * (p_max_age - m.animal_age) / GREATEST(p_max_age, 1)
               + 30.0 * LEAST(m.waiting_days, 365) / 365) AS total_score
    FROM (
      SELECT a.animal_id AS id, a.name, a.age AS animal_age,
             sh.name AS shelter, sh.city AS shelter_city,
             GREATEST(CURRENT_DATE - a.intake_date, 0) AS waiting_days,
             (SELECT COUNT(*)
              FROM animal_vaccine av
              WHERE av.animal_id = a.animal_id) AS vaccines_done,
             (SELECT COUNT(*)
              FROM animal_vaccine av
              JOIN vaccine v ON v.vaccine_id = av.vaccine_id
              WHERE av.animal_id = a.animal_id AND v.is_mandatory) AS mandatory_done
      FROM animal a
      JOIN shelter sh ON sh.shelter_id = a.shelter_id
      WHERE a.status = 'in_shelter'
        AND a.species_id = p_species_id
        AND a.age <= p_max_age
        AND NOT EXISTS (SELECT 1
                        FROM application ap
                        WHERE ap.animal_id = a.animal_id
                          AND ap.user_id = p_user_id)
    ) m
    ORDER BY total_score DESC, m.waiting_days DESC, m.id;
BEGIN
  SELECT COUNT(*) INTO v_mandatory_total FROM vaccine v WHERE v.is_mandatory;

  OPEN cur_animals;
  LOOP
    FETCH cur_animals INTO rec;
    EXIT WHEN NOT FOUND OR v_result_count >= c_max_results;

    animal_id     := rec.id;
    animal_name   := rec.name;
    age           := rec.animal_age;
    shelter_name  := rec.shelter;
    city          := rec.shelter_city;
    vaccine_count := rec.vaccines_done;
    score         := rec.total_score;

    -- Build the explanation from whatever applies to this animal.
    reason := '';
    IF v_mandatory_total > 0 AND rec.mandatory_done = v_mandatory_total THEN
      reason := reason || 'Zorunlu aşıları tamam. ';
    END IF;
    IF rec.animal_age <= 1 THEN
      reason := reason || 'Henüz yavru. ';
    END IF;
    IF rec.waiting_days >= 180 THEN
      reason := reason || rec.waiting_days || ' gündür yuva bekliyor. ';
    END IF;
    IF reason = '' THEN
      reason := 'Seçtiğiniz tür ve yaşa uygun.';
    END IF;
    reason := TRIM(reason);

    v_result_count := v_result_count + 1;
    RETURN NEXT;
  END LOOP;
  CLOSE cur_animals;
END;
$$;
```

Tür "Kedi", en büyük yaş 5 seçildiğinde listenin başı:

![Bana önerilenler](ekran/aktan-1-oneriler.png)

### 11b. `fn_shelter_report`: barınak raporu

**Senaryo:** Personel bir barınak seçer; doluluk oranını, toplam ve son 30 gündeki sahiplenme sayısını ve karar bekleyen başvuruları görür. Barınak bulunamazsa fonksiyon Türkçe bir hata verir.

**Arayüzden çağrı:** `SELECT * FROM fn_shelter_report($1);`

```sql
CREATE FUNCTION fn_shelter_report(p_shelter_id INTEGER)
RETURNS TABLE (
  shelter_name           TEXT,
  city                   TEXT,
  capacity               INTEGER,
  current_count          INTEGER,
  occupancy_pct          NUMERIC,
  total_adoptions        INTEGER,
  adoptions_last_30_days INTEGER,
  pending_applications   INTEGER
)
LANGUAGE plpgsql
AS $$
DECLARE
  v_total   INTEGER;
  v_recent  INTEGER;
  v_pending INTEGER;
BEGIN
  SELECT COUNT(*),
         COUNT(*) FILTER (WHERE ad.adopted_at >= CURRENT_DATE - 30)
  INTO v_total, v_recent
  FROM adoption ad
  JOIN application ap ON ap.application_id = ad.application_id
  JOIN animal a       ON a.animal_id = ap.animal_id
  WHERE a.shelter_id = p_shelter_id;

  SELECT COUNT(*) INTO v_pending
  FROM application ap
  JOIN animal a ON a.animal_id = ap.animal_id
  WHERE a.shelter_id = p_shelter_id AND ap.status = 'pending';

  RETURN QUERY
  SELECT sh.name::TEXT, sh.city::TEXT, sh.capacity, sh.current_count,
         ROUND(100.0 * sh.current_count / sh.capacity, 1),
         v_total, v_recent, v_pending
  FROM shelter sh
  WHERE sh.shelter_id = p_shelter_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION '% numaralı barınak bulunamadı.', p_shelter_id;
  END IF;
END;
$$;
```

"Umut Patileri Barınağı" seçildiğinde:

![Barınak raporu](ekran/aktan-2-barinak-raporu.png)

### 11c. `fn_user_application_history`: adayın başvuru geçmişi

**Senaryo:** Aday bir durum seçer (Tümü, Bekliyor, Onaylandı, Reddedildi) ve o durumdaki başvurularını en yeniden eskiye görür. Durumu "Bekliyor" olan başvurunun yanında "Geri çek" butonu çıkar.

**Parametreler:** `p_status` ekrandaki filtreden gelir; "Tümü" seçilince `NULL` gönderilir ve bütün başvurular döner. `p_user_id` formdan değil oturumdan alınır, böylece aday yalnızca kendi başvurularını görür.

**Arayüzden çağrı:** `SELECT * FROM fn_user_application_history($1, $2);`

```sql
CREATE FUNCTION fn_user_application_history(p_user_id INTEGER, p_status TEXT)
RETURNS TABLE (
  application_id INTEGER,
  animal_name    TEXT,
  species_name   TEXT,
  shelter_name   TEXT,
  status         TEXT,
  applied_at     TIMESTAMPTZ,
  decided_at     TIMESTAMPTZ,
  note           TEXT
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT ap.application_id, a.name::TEXT, s.name::TEXT, sh.name::TEXT,
         ap.status::TEXT, ap.applied_at::TIMESTAMPTZ, ap.decided_at::TIMESTAMPTZ, ap.note::TEXT
  FROM application ap
  JOIN animal a   ON a.animal_id = ap.animal_id
  JOIN species s  ON s.species_id = a.species_id
  JOIN shelter sh ON sh.shelter_id = a.shelter_id
  WHERE ap.user_id = p_user_id
    AND (p_status IS NULL OR ap.status = p_status)
  ORDER BY ap.applied_at DESC, ap.application_id DESC;
END;
$$;
```

Durum "Bekliyor" seçildiğinde:

![Başvurularım](ekran/aktan-3-basvurularim.png)

## Madde 12: Trigger'lar ve arayüze dönen mesajlar

Duyuru iki trigger istiyor. Bu şartı 12a ve 12b karşılar; 12c, 12d ve 12e ek kontrollerdir.

Trigger'lar bilgi mesajlarını `RAISE NOTICE`, hataları `RAISE EXCEPTION` ile verir. Arayüz ilkini "Sistem bildirimi", ikincisini "İşlem yapılamadı" kutusunda gösterir. Hata durumunda işlem tamamen geri alınır.

### 12a. `trg_application_approved`: başvuru onayı

**Arayüzde tetikleyen işlem:** Personelin "Onayla" veya "Reddet" butonuna basması.

```sql
UPDATE application SET status = $2, decided_at = now() WHERE application_id = $1;
```

**Onaylanınca:**
1. Hayvanın durumu `adopted` olur.
2. Barınağın `current_count` değeri bir azalır.
3. `adoption` tablosuna yeni doluluk oranıyla bir kayıt eklenir.
4. Aynı hayvan için bekleyen diğer başvurular reddedilir.

**Engellenen durumlar:** Sahiplendirilmiş bir hayvan için ikinci onay verilemez. Karara bağlanmış bir başvuru değiştirilemez; değişseydi sahiplenme kaydı ve doluluk yanlış kalırdı.

Diğer tablolar güncellendiği için `AFTER` trigger kullanıldı. `WHEN` koşulu, durum gerçekten değişmediyse trigger'ı çalıştırmaz.

```sql
CREATE OR REPLACE FUNCTION trgf_application_approved()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_animal   RECORD;
  v_shelter  RECORD;
  v_rate     NUMERIC;
  v_rejected INTEGER;
BEGIN
  IF OLD.status <> 'pending' THEN
    RAISE EXCEPTION '% numaralı başvuru daha önce karara bağlanmış, değiştirilemez.', OLD.application_id;
  END IF;

  -- Rejections (including the automatic ones below) need no further work.
  IF NEW.status <> 'approved' THEN
    RETURN NEW;
  END IF;

  -- The status condition makes sure an animal is adopted only once, even if
  -- two applications for it are approved at the same time.
  UPDATE animal SET status = 'adopted'
  WHERE animal_id = NEW.animal_id AND status = 'in_shelter'
  RETURNING name, shelter_id INTO v_animal;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Bu hayvan zaten sahiplendirilmiş, başvuru onaylanamaz.';
  END IF;

  UPDATE shelter SET current_count = current_count - 1
  WHERE shelter_id = v_animal.shelter_id
  RETURNING name, current_count, capacity INTO v_shelter;

  v_rate := ROUND(100.0 * v_shelter.current_count / v_shelter.capacity, 1);

  INSERT INTO adoption (application_id, adopted_at, occupancy_rate_after)
  VALUES (NEW.application_id, now(), v_rate);

  UPDATE application SET status = 'rejected', decided_at = now()
  WHERE animal_id = NEW.animal_id
    AND application_id <> NEW.application_id
    AND status = 'pending';
  GET DIAGNOSTICS v_rejected = ROW_COUNT;

  RAISE NOTICE '% sahiplendirildi. % doluluğu: %/% (%%%).',
    v_animal.name, v_shelter.name, v_shelter.current_count, v_shelter.capacity, v_rate;
  IF v_rejected > 0 THEN
    RAISE NOTICE 'Aynı hayvan için bekleyen % başvuru otomatik reddedildi.', v_rejected;
  END IF;

  RETURN NEW;
END;
$$;
```

```sql
CREATE TRIGGER trg_application_approved
AFTER UPDATE OF status ON application
FOR EACH ROW
WHEN (NEW.status IS DISTINCT FROM OLD.status)
EXECUTE FUNCTION trgf_application_approved();
```

**Örnek mesaj:** `Dost sahiplendirildi. Bozkır Dostları Barınağı doluluğu: 32/60 (%53.3).`

Aynı hayvan için bekleyen ikinci bir başvuru da vardı; trigger onu reddetti ve bildirdi:

![Onay sonrası sistem bildirimi](ekran/aktan-4-onay-bildirimi.png)

### 12b. `trg_animal_shelter_count`: kapasite kontrolü ve sayaç

**Arayüzde tetikleyen işlem:** Personelin hayvan eklemesi veya silmesi.

- **Ekleme:** Barınak doluysa kayıt reddedilir, değilse `current_count` bir artar.
- **Silme:** Hayvan barınaktaysa `current_count` bir azalır. Sahiplendirilmiş hayvan zaten sayaçtan düşmüştür.
- Hayvanın başvurusu varsa `ON DELETE RESTRICT` silmeyi engeller; sayaçtaki değişiklik de geri alınır.

Kontrol kayıt eklenmeden önce yapılmalı, bu yüzden `BEFORE` trigger kullanıldı. İşlem türü `TG_OP` ile ayırt edilir.

```sql
CREATE OR REPLACE FUNCTION trgf_animal_shelter_count()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_shelter RECORD;
BEGIN
  IF TG_OP = 'INSERT' THEN
    -- An animal recorded as already adopted takes no place in the shelter.
    IF NEW.status <> 'in_shelter' THEN
      RETURN NEW;
    END IF;

    UPDATE shelter SET current_count = current_count + 1
    WHERE shelter_id = NEW.shelter_id AND current_count < capacity
    RETURNING name, current_count, capacity INTO v_shelter;

    IF NOT FOUND THEN
      SELECT name, current_count, capacity INTO v_shelter
      FROM shelter WHERE shelter_id = NEW.shelter_id;
      IF FOUND THEN
        RAISE EXCEPTION '% dolu (%/%), yeni hayvan eklenemez.',
          v_shelter.name, v_shelter.current_count, v_shelter.capacity;
      END IF;
      RETURN NEW;   -- unknown shelter: the foreign key reports it
    END IF;

    RAISE NOTICE '% barınağa eklendi. % doluluğu: %/% (%%%).',
      NEW.name, v_shelter.name, v_shelter.current_count, v_shelter.capacity,
      ROUND(100.0 * v_shelter.current_count / v_shelter.capacity, 1);
    RETURN NEW;
  END IF;

  -- DELETE: an adopted animal has already left the count (T1).
  -- If the foreign key then refuses the delete, this update is rolled back too.
  IF OLD.status = 'in_shelter' THEN
    UPDATE shelter SET current_count = current_count - 1
    WHERE shelter_id = OLD.shelter_id
    RETURNING name, current_count, capacity INTO v_shelter;

    RAISE NOTICE '% kaydı silindi. % doluluğu: %/% (%%%).',
      OLD.name, v_shelter.name, v_shelter.current_count, v_shelter.capacity,
      ROUND(100.0 * v_shelter.current_count / v_shelter.capacity, 1);
  END IF;
  RETURN OLD;
END;
$$;
```

```sql
CREATE TRIGGER trg_animal_shelter_count
BEFORE INSERT OR DELETE ON animal
FOR EACH ROW
EXECUTE FUNCTION trgf_animal_shelter_count();
```

**Örnek mesajlar:**
- `Limon barınağa eklendi. Umut Patileri Barınağı doluluğu: 53/95 (%55.8).`
- `Karadeniz Pati Barınağı dolu (38/38), yeni hayvan eklenemez.`

Hayvan eklenince:

![Hayvan ekleme bildirimi](ekran/aktan-5-hayvan-eklendi.png)

Barınak doluyken:

![Dolu barınağa ekleme hatası](ekran/aktan-6-barinak-dolu.png)

### 12c. `trg_application_animal_available`: sahiplendirilmiş hayvana başvuru kontrolü

**Arayüzde tetikleyen işlem:** Adayın "Başvuruyu gönder" butonuna basması.

**Neden gerekli:** Aday sayfayı açık tutarken hayvan başkasına verilmiş olabilir. Bu kontrol olmasaydı başvuru kabul edilir, ama hiçbir zaman onaylanamazdı.

Kayıt eklenmeden önce kontrol edildiği için `BEFORE INSERT` trigger kullanıldı.

```sql
CREATE OR REPLACE FUNCTION trgf_application_animal_available()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM animal
             WHERE animal_id = NEW.animal_id AND status = 'adopted') THEN
    RAISE EXCEPTION 'Bu hayvan sahiplendirilmiş, yeni başvuru yapılamaz.';
  END IF;
  RETURN NEW;   -- unknown animal: the foreign key reports it
END;
$$;
```

```sql
CREATE TRIGGER trg_application_animal_available
BEFORE INSERT ON application
FOR EACH ROW
EXECUTE FUNCTION trgf_application_animal_available();
```

**Mesaj:** `Bu hayvan sahiplendirilmiş, yeni başvuru yapılamaz.`

Aday sayfayı hayvan sahiplendirilmeden önce açmış, başvuruyu sonra göndermiştir:

![Sahiplendirilmiş hayvana başvuru hatası](ekran/aktan-7-sahiplendirilmis-hayvan.png)

### 12d. `trg_check_applicant`: yalnızca adaylar başvurabilir

**Arayüzde tetikleyen işlem:** Adayın "Başvuruyu gönder" butonuna basması.

**Neden gerekli:** Personel bir adayı admin yapabilir. Bir adminin bekleyen başvurusu olsaydı kendi başvurusunu onaylayabilirdi. 12d ve 12e bunu birlikte engeller.

```sql
CREATE OR REPLACE FUNCTION trgf_check_applicant()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_role TEXT;
BEGIN
  SELECT role INTO v_role FROM public.app_user
  WHERE user_id = NEW.user_id FOR SHARE;
  IF v_role <> 'candidate' THEN
    RAISE EXCEPTION 'Yalnızca adaylar başvuru yapabilir.';
  END IF;
  RETURN NEW;   -- unknown user: the foreign key reports it
END;
$$;
```

```sql
CREATE TRIGGER trg_check_applicant
BEFORE INSERT OR UPDATE OF user_id ON application
FOR EACH ROW
EXECUTE FUNCTION trgf_check_applicant();
```

- `FOR SHARE`, kullanıcı satırını kilitler. Başvuru ile yetki verme aynı anda yapılırsa biri diğerinin bitmesini bekler, ikincisi reddedilir.
- `SECURITY DEFINER`, fonksiyonu sahibinin yetkisiyle çalıştırır. `candidate_role` `app_user` tablosunu okuyamadığı ve kilitleyemediği için gereklidir. `search_path` sabitlendiği için fonksiyon başka bir şemadaki aynı adlı tabloya yönlendirilemez.

**Mesaj:** `Yalnızca adaylar başvuru yapabilir.`

### 12e. `trg_check_promotion`: bekleyen başvurusu olan aday admin yapılamaz

**Arayüzde tetikleyen işlem:** Personelin "Kullanıcılar" ekranında "Admin yap" butonuna basması.

```sql
CREATE OR REPLACE FUNCTION trgf_check_promotion()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM application
             WHERE user_id = NEW.user_id AND status = 'pending') THEN
    RAISE EXCEPTION 'Bekleyen başvurusu olan aday admin yapılamaz.';
  END IF;
  RETURN NEW;
END;
$$;
```

```sql
CREATE TRIGGER trg_check_promotion
BEFORE UPDATE OF role ON app_user
FOR EACH ROW
WHEN (OLD.role = 'candidate' AND NEW.role = 'admin')
EXECUTE FUNCTION trgf_check_promotion();
```

`WHEN` koşulu sayesinde trigger yalnızca bir aday admin yapılırken çalışır.

**Mesaj:** `Bekleyen başvurusu olan aday admin yapılamaz.` Arayüzdeki sorgu bekleyen başvuruyu kendisi de kontrol ettiği için bu mesaj yalnızca başvuru tam o anda geldiyse görünür.

### `current_count` neden saklanıyor?

Bu değer `animal` tablosundan hesaplanabilir. Duyuru doluluğun her sahiplenmeden sonra güncellenmesini istediği için bilinçli olarak saklandı; 12a ve 12b değeri her ekleme, silme ve sahiplenmede doğru tutar.

## Testler

`sql/tests/test_functions.sql` ve `sql/tests/test_triggers.sql` hem başarılı hem hatalı durumları `ASSERT` ile kontrol eder ve sonunda `ROLLBACK` ile kendi verisini geri alır.
