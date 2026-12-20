# Arayüz ↔ Veritabanı Sözleşmesi

Arayüz (Yunus) yalnızca burada listelenen nesneleri ve sorguları çağırır. Bu bir taslak: ilk toplantıda ER ile birlikte kilitlenir. Sonrasında bir imza değişecekse imzanın sahibi ve Yunus birlikte karar verir. Tablo tanımları için `ekip/PLAN.md`'deki "Tablolar" bölümüne bakın.

## Bağlantı ve roller (Req 13)
- Uygulama `pawmatch_app` kullanıcısıyla bağlanır (`.env`).
- Giriş: `SELECT user_id, role, password_hash FROM app_user WHERE email = $1;` ve ardından şifre kontrolü uygulamada yapılır.
- Girişten sonra oturum rolüne geçilir: `SET ROLE admin_role;` ya da `SET ROLE candidate_role;`. Çıkışta `RESET ROLE;`.
- Bağlantı havuzu kullanılıyorsa `SET ROLE` her istekte, o isteğin bağlantısında yapılır.

## Mesaj yakalama (Req 12)
- Trigger'lar `RAISE NOTICE` ile bilgi, `RAISE EXCEPTION` ile hata döndürür. Arayüz sürücüsü notice'leri dinlemeli (ör. node-postgres `client.on('notice')`, psycopg `conn.add_notice_handler`, JDBC `getWarnings()`) ve kullanıcıya göstermeli.
- Kısıt ihlalleri (FK RESTRICT, CHECK) yakalanıp anlaşılır Türkçe mesajla gösterilir.
- Tüm sorgular parametrelidir (`$1, $2 …`); kullanıcı girdisi SQL metnine eklenmez.

## Admin (barınak personeli)
- Hayvan ekle (Req 4, 8, 12-T2): `INSERT INTO animal (name, species_id, shelter_id, age, gender, intake_date) VALUES ($1, $2, $3, $4, $5, $6) RETURNING animal_id;`. `animal_id` sequence'ten gelir; barınak doluysa T2 hata verir.
- Hayvan sil (Req 4, 3, 12-T2): `DELETE FROM animal WHERE animal_id = $1;`. Başvurusu varsa RESTRICT hatası verir; silinirse T2 sayacı düşürür.
- Başvuru onayla/reddet (Req 4, 12-T1): `UPDATE application SET status = $2, decided_at = now() WHERE application_id = $1;`
- Sağlık kaydı ekle/düzenle (Req 4): `INSERT INTO health_record (animal_id, record_no, record_date, description, vet_name) VALUES ($1, (SELECT COALESCE(MAX(record_no), 0) + 1 FROM health_record WHERE animal_id = $1), $2, $3, $4);` / `UPDATE health_record SET description = $3 WHERE animal_id = $1 AND record_no = $2;`
- Aşı takip (Req 9): `$1 = vaccine_id` → o aşıyı olmamış sahiplenilebilir hayvanlar (EXCEPT).
- İstatistik (Req 10): `$1 = min_adoptions` → tür bazında sahiplenme sayısı ve ortalama bekleme günü (GROUP BY + HAVING).
- Barınak raporu (Req 11b): `SELECT * FROM fn_shelter_report($1);`

## Aday (candidate)
- Ana sayfa (Req 6): `SELECT * FROM v_adoptable_animals;`
- Arama (Req 5, 7): `SELECT * FROM v_adoptable_animals WHERE species_id = $1 AND age BETWEEN $2 AND $3;`. Arama `idx_animal_species_age` index'ini kullanır; bunun için view `species_id` ve `age` sütunlarını döndürmeli.
- Öneriler (Req 11a): `SELECT * FROM fn_recommend_animals($1, $2, $3);` (user_id, species_id, max_age).
- Başvuru yap (Req 4): `INSERT INTO application (user_id, animal_id, note) VALUES ($1, $2, $3) RETURNING application_id;`
- Başvuru geri çek (Req 4): `DELETE FROM application WHERE application_id = $1 AND user_id = $2 AND status = 'pending';`
- Geçmişim (Req 11c): `SELECT * FROM fn_user_application_history($1);`
