# Rapor bölümü: Madde 4 ve 13 (uygulama tarafı) ve arayüz (Yunus)

Kod blokları `app/src/queries.js`, `app/src/routes/` ve `app/src/db.js` ile aynıdır; o dosyalar değişirse burası da güncellenmeli. Ekran görüntüleri `ekip/rapor/ekran/` klasöründe, deneme verisiyle (`sql/02_seed.sql`) alındı.

## Arayüz

- **Teknoloji:** Node.js, Express ve EJS şablonları. Veritabanına `pg` (node-postgres) ile bağlanılır. ORM yoktur: bütün sorgular `app/src/queries.js` içinde, parametreli ham SQL olarak durur (`$1, $2 …`). Kullanıcı girdisi SQL metnine eklenmez.
- **İki rol, iki ekran grubu:** barınak personeli (admin) ve sahiplenme adayı (candidate). Girişten sonra herkes kendi ana sayfasına yönlendirilir; diğer rolün sayfaları açılmaz.
- **Mesajlar:** trigger'ların `RAISE NOTICE` mesajları mavi "Sistem bildirimi" kutusunda, `RAISE EXCEPTION` ve kısıt hataları kırmızı "İşlem yapılamadı" kutusunda, başarılı işlemler yeşil "Tamam" kutusunda gösterilir. PostgreSQL hata kodları `app/src/pgErrors.js` içinde Türkçe mesajlara çevrilir.
- **Form doğrulama:** sayılar, tarihler, metin uzunlukları ve seçimler veritabanına gitmeden önce sunucuda kontrol edilir (`app/src/http.js`). Hatalı girişte form aynı sayfada Türkçe mesajla geri döner.
- **Telefon uyumu:** bütün ekranlar telefon genişliğinde yatay kaydırma olmadan açılır. Sığmayan tablolar satır başına bir kart olacak şekilde dizilir.

| Giriş | Aday ana sayfa |
|---|---|
| ![Giriş ekranı](ekran/01-giris.png) | ![Aday ana sayfa](ekran/02-aday-ana-sayfa.png) |

| Barınak personeli paneli | Telefonda başvurular |
|---|---|
| ![Admin paneli](ekran/11-admin-panel.png) | ![Telefon görünümü](ekran/26-mobil-basvurular.png) |

## Madde 4: Arayüzden INSERT, UPDATE ve DELETE

### INSERT: barınak personeli hayvan ekler

**Senaryo:** Personel "Hayvanlar → + Hayvan ekle" formunu doldurur. Numara (`animal_id`) formda sorulmaz, `animal_id_seq` sequence'inden otomatik gelir (madde 8). Barınak doluysa `trg_animal_shelter_count` kaydı engeller (madde 12).

```sql
INSERT INTO animal (name, species_id, shelter_id, age, gender, intake_date)
VALUES ($1, $2, $3, $4, $5, $6) RETURNING animal_id;
```

```js
adminRouter.post('/animals', action(async (req, res) => {
  const b = req.body;
  const params = [
    textField(b.name, 'Ad', { maxLength: 60 }),
    intField(b.species_id, 'Tür', { min: 1 }),
    intField(b.shelter_id, 'Barınak', { min: 1 }),
    intField(b.age, 'Yaş', { min: 0, max: 40 }),
    oneOf(b.gender, 'Cinsiyet', ['male', 'female']),
    dateField(b.intake_date, 'Kabul tarihi'),
  ];
  const id = await req.db(async (c) => (await c.query(q.ADD_ANIMAL, params)).rows[0].animal_id);
  flash(req, 'success', `Hayvan eklendi. Otomatik atanan numara: #${id}`);
  res.redirect('/admin/animals');
}));
```

| Form | Eklendi: numara otomatik, trigger bildirimi |
|---|---|
| ![Hayvan ekleme formu](ekran/13-hayvan-ekle-formu.png) | ![Hayvan eklendi](ekran/14-hayvan-eklendi.png) |

Aynı barınak dolduktan sonra ikinci deneme trigger tarafından reddedilir:

![Barınak dolu hatası](ekran/15-barinak-dolu.png)

### INSERT: aday başvuru yapar

**Senaryo:** Aday bir hayvan kartında "Sahiplenmek istiyorum" butonuna basar, isteğe bağlı kısa bir not yazar ve gönderir. `user_id` formdan değil oturumdan alınır; aday başkası adına başvuru yapamaz.

```sql
INSERT INTO application (user_id, animal_id, note)
VALUES ($1, $2, $3) RETURNING application_id;
```

| Başvuru formu | Başvuru alındı |
|---|---|
| ![Başvuru formu](ekran/04-basvuru-formu.png) | ![Başvuru alındı](ekran/05-basvuru-alindi.png) |

Sahiplendirilmiş bir hayvana başvuru `trg_application_animal_available` tarafından engellenir:

![Sahiplendirilmiş hayvana başvuru](ekran/07-sahiplenilmis-hayvana-basvuru.png)

### UPDATE: başvuru onaylanır veya reddedilir

**Senaryo:** Personel "Başvurular" ekranında bekleyen bir başvuruyu onaylar ya da reddeder. Onayda `trg_application_approved` hayvanı sahiplendirilmiş yapar, barınak sayacını düşürür, `adoption` kaydı ekler ve aynı hayvanın diğer bekleyen başvurularını reddeder; bunları ekrana bildirir (madde 12). Güncellenen satır yoksa (olmayan başvuru numarası) arayüz başarı yerine hata gösterir.

```sql
UPDATE application SET status = $2, decided_at = now()
WHERE application_id = $1;
```

```js
adminRouter.post('/applications/:id/decision', action(async (req, res) => {
  const id = intField(req.params.id, 'Başvuru', { min: 1 });
  const decision = oneOf(req.body.decision, 'Karar', ['approved', 'rejected']);
  const { rowCount } = await req.db((c) => c.query(q.DECIDE_APPLICATION, [id, decision]));
  if (!rowCount) flash(req, 'error', `#${id} numaralı başvuru bulunamadı.`);
  else flash(req, 'success', decision === 'approved' ? 'Başvuru onaylandı.' : 'Başvuru reddedildi.');
  res.redirect('/admin/applications');
}));
```

| Bekleyen başvurular | Onaylandı: trigger bildirimleri |
|---|---|
| ![Bekleyen başvurular](ekran/18-bekleyen-basvurular.png) | ![Başvuru onaylandı](ekran/19-basvuru-onaylandi.png) |

Karara bağlanmış bir başvurunun durumu değiştirilemez:

![Karar değiştirilemez](ekran/20-karar-degistirilemez.png)

### UPDATE: sağlık kaydı düzenlenir

**Senaryo:** Personel bir hayvanın sağlık kayıtları sayfasında açıklamayı değiştirip "Güncelle"ye basar. Aynı sayfadan yeni kayıt da eklenir; kayıt numarası hayvana göre sırayla verilir (`health_record` zayıf varlık). Sayfanın altında hayvanın aşıları listelenir, eksik bir aşı tarihiyle kaydedilebilir.

```sql
UPDATE health_record SET description = $3
WHERE animal_id = $1 AND record_no = $2;
```

![Sağlık kayıtları](ekran/21-saglik-kayitlari.png)

### DELETE: aday bekleyen başvurusunu geri çeker

**Senaryo:** Aday "Başvurularım" ekranında yalnızca kendi bekleyen başvurularını geri çekebilir. Koşul sorgunun içindedir: başka adayın ya da karara bağlanmış bir başvuru silinmez.

```sql
DELETE FROM application
WHERE application_id = $1 AND user_id = $2 AND status = 'pending';
```

![Başvuru geri çekildi](ekran/06-basvuru-geri-cekildi.png)

### DELETE: barınak personeli hayvan siler

**Senaryo:** Personel "Hayvanlar" listesinden bir hayvanı siler. Silinince `trg_animal_shelter_count` barınak sayacını düşürür ve bildirir. Başvurusu olan bir hayvan `ON DELETE RESTRICT` yüzünden silinemez (madde 3); arayüz bu hatayı Türkçe gösterir.

```sql
DELETE FROM animal WHERE animal_id = $1;
```

| Silindi: trigger bildirimi | Başvurusu olan hayvan silinemez |
|---|---|
| ![Hayvan silindi](ekran/17-hayvan-silindi.png) | ![Silme engellendi](ekran/16-silme-engellendi.png) |

PostgreSQL 16 bu hatayı `23503`, PostgreSQL 18 `23001` koduyla verir; ikisi de aynı mesaja çevrilir:

```js
const FK_MESSAGE = 'Bu kayıt başka kayıtlarla ilişkili olduğu için işlem yapılamadı. (Örneğin başvurusu olan bir hayvan silinemez.)';

const CODE_MESSAGES = {
  '23503': FK_MESSAGE,
  // PostgreSQL 18 reports ON DELETE RESTRICT violations as 23001 instead of 23503.
  '23001': FK_MESSAGE,
  // ...
};
```

## Madde 13: İki rol ve yetki (uygulama tarafı)

Veritabanı tarafı (`admin_role`, `candidate_role` ve GRANT'ler) bir önceki başlıkta ve `sql/06_roles.sql` içinde. Uygulama tarafında dört parça var.

**1. Giriş.** Uygulama veritabanına `pawmatch_app` kullanıcısıyla bağlanır. Bu kullanıcı yalnızca giriş ve kayıt sorgularını çalıştırabilir. Şifre veritabanında bcrypt özeti olarak durur ve uygulamada kontrol edilir; kullanıcının rolü oturuma yazılır.

```sql
SELECT user_id, full_name, role, password_hash
FROM app_user WHERE email = $1;
```

```js
if (!row || !(await bcrypt.compare(password, row.password_hash))) {
  return fail('E-posta veya şifre hatalı.');
}
startSession(req, row, (err) => {       // new session id, stores id, name and role
  if (err) return fail('Oturum açılamadı, tekrar deneyin.');
  res.redirect(homeFor(req.session.user));
});
```

Yeni adaylar "Kayıt ol" ekranından hesap açar. Şifre en az 8 karakter olmalı, harf ve rakam içermeli ve iki kez aynı yazılmalıdır. Kurallar yazarken ekranda gösterilir, sunucuda da yeniden kontrol edilir; ikisi de `app/public/js/auth-rules.js` dosyasını kullanır. Rol formdan alınmaz: sorguda `role` sütunu yoktur, veritabanı varsayılan `'candidate'` değerini yazar. `pawmatch_app` kullanıcısının bu sütuna yazma yetkisi olmadığı için arayüzden admin hesabı açılamaz; ilk personel hesapları veritabanından eklenir.

```sql
INSERT INTO app_user (full_name, email, password_hash)
VALUES ($1, $2, $3) RETURNING user_id, full_name, role;
```

![Kayıt ekranı](ekran/28-kayit.png)

**2. Her istekte `SET ROLE`.** Girişten sonraki her istek havuzdan kendi bağlantısını alır, önce kullanıcının veritabanı rolüne geçer, iş bitince `RESET ROLE` yapar. Böylece yetkileri PostgreSQL de denetler: aday rolüyle çalışan bir sorgu `animal` tablosuna yazamaz, şifre sütununu okuyamaz. Rol adı parametre alamadığı için yalnızca bu iki sabit ad kullanılır.

Bağlantı iş sırasında koparsa uygulama kapanmaz, bozuk bağlantı havuzdan çıkarılır. İşlem kendiliğinden tekrarlanmaz, çünkü kayıt yapılmış olabilir.

```js
const DB_ROLES = { admin: 'admin_role', candidate: 'candidate_role' };

export async function withRole(appRole, fn) {
  const dbRole = DB_ROLES[appRole];
  if (!dbRole) throw new Error(`Unknown app role: ${appRole}`);

  const client = await pool.connect();
  // The pool listens for errors only while a connection is idle. Without this
  // listener, losing the connection here would end the process.
  let connectionLost = false;
  const onError = (err) => {
    connectionLost = true;
    console.warn(`Database connection lost during a request: ${err.message}`);
  };
  client.on('error', onError);

  const notices = [];
  const onNotice = (msg) => notices.push(msg.message);
  client.on('notice', onNotice);          // Req 12: trigger messages for the UI

  let failure;
  try {
    await client.query(`SET ROLE ${dbRole}`);
    const result = await fn(client);
    return { result, notices };
  } catch (err) {
    failure = err;
    err.notices = notices;
    throw err;
  } finally {
    client.off('notice', onNotice);
    if (!connectionLost) {
      try {
        await client.query('RESET ROLE');
      } catch {
        connectionLost = true;
      }
    }
    if (failure) failure.connectionLost = connectionLost;
    client.release(connectionLost);   // true: the pool drops this connection
    client.off('error', onError);     // the pool listens again from here on
  }
}
```

**3. Ekran koruması.** Her ekran grubu yalnızca kendi rolüne açılır. Rol her istekte veritabanından yeniden okunur; verilen veya geri alınan yetki, kişi çıkış yapmadan geçerli olur. Giriş yapmamış kullanıcı giriş sayfasına, yanlış roldeki kullanıcı "Yetkisiz" sayfasına yönlendirilir.

```js
export function requireRole(role) {
  return async (req, res, next) => {
    const user = req.session.user;
    if (!user) {
      flash(req, 'notice', 'Devam etmek için giriş yapın.');
      return res.redirect('/login');
    }
    // The role may have changed since login, so it is read again on every request.
    let row;
    try {
      ({ rows: [row] } = await queryAsApp(q.CURRENT_ROLE, [user.id]));
    } catch (err) {
      console.warn(err.message);
      return res.status(500).render('error', { status: 500, title: 'Bir şeyler ters gitti', message: toTurkishMessage(err) });
    }
    if (!row) return req.session.destroy(() => res.redirect('/login'));
    if (row.role !== user.role) {
      user.role = row.role;
      flash(req, 'info', 'Yetkiniz değişti, ana sayfanıza yönlendirildiniz.');
      return res.redirect(homeFor(user));
    }
    if (user.role !== role) {
      return res.status(403).render('error', { status: 403, title: 'Yetkisiz', message: 'Bu sayfaya erişim yetkiniz yok.' });
    }
    req.db = (fn) => runAs(req, fn);
    next();
  };
}
```

| Rol | Ekranlar |
|---|---|
| Barınak personeli (`admin_role`) | Panel, hayvan listesi ve ekleme/silme, sağlık kayıtları, başvuru onay/red, aşı takibi, istatistik, barınak raporu, kullanıcılar |
| Sahiplenme adayı (`candidate_role`) | Dostlar (ana sayfa ve arama), bana önerilenler, başvuru yapma ve geri çekme, başvurularım |

**4. Personel yetkisi verme.** Personel, "Kullanıcılar" ekranında bir adayı admin yapabilir. Bekleyen başvurusu olan aday admin yapılamaz; yoksa kendi başvurusunu onaylayabilirdi. Başvuru ve yetki verme aynı anda yapılırsa iki trigger (madde 12d ve 12e) aynı kullanıcı satırı üzerinden işlemleri sıraya koyar ve ikincisini reddeder. Yetki uygulamadan geri alınmaz, bunu veritabanı sahibi yapar.

```sql
UPDATE app_user SET role = 'admin'
WHERE user_id = $1 AND role = 'candidate'
  AND NOT EXISTS (SELECT 1 FROM application
                  WHERE user_id = $1 AND status = 'pending')
RETURNING full_name;
```

![Kullanıcılar](ekran/29-kullanicilar.png)

Aday, personel sayfasını açmaya çalışınca:

![Yetkisiz](ekran/10-yetkisiz.png)

## Diğer maddelerin ekranları

Madde sorumluları kendi bölümlerinde bu görüntüleri kullanabilir.

| Madde | Ekran | Görüntü |
|---|---|---|
| 5, 7 | Tür ve yaş aralığına göre arama (`idx_animal_species_age`) | `ekran/03-arama-sonuclari.png` |
| 6 | Aday ana sayfa (`v_adoptable_animals`, sayfa başına 24 hayvan) | `ekran/02-aday-ana-sayfa.png`, `ekran/27-mobil-ana-sayfa.png` |
| 8 | Hayvan ekle, numara sequence'ten | `ekran/14-hayvan-eklendi.png` |
| 9 | Aşı takibi (EXCEPT) | `ekran/22-asi-takibi.png` |
| 10 | Tür bazında sahiplenme istatistiği (HAVING) | `ekran/23-istatistik.png` |
| 11a | Bana önerilenler (`fn_recommend_animals`) | `ekran/08-oneriler.png` |
| 11b | Barınak raporu (`fn_shelter_report`) | `ekran/24-barinak-raporu.png` |
| 11c | Başvurularım, durum filtresiyle (`fn_user_application_history`) | `ekran/09-basvuru-gecmisi.png` |
| 12 | T1 onay bildirimi, T2 ekleme/silme bildirimi ve "dolu" hatası, T3 başvuru engeli | `ekran/19-…`, `ekran/14-…`, `ekran/17-…`, `ekran/15-…`, `ekran/07-…` |
| 3 | RESTRICT: başvurusu olan hayvan silinemez | `ekran/16-silme-engellendi.png` |

## Kurulum

1. Veritabanını kökteki `README.md` → "Getting started" adımlarıyla kurun ve `.env` dosyasını doldurun.
2. `app/` klasöründe `npm install`, ardından `npm start`. Arayüz `http://localhost:3000` adresinde açılır.
3. Aşağıdaki hesaplardan biriyle giriş yapın.

**Deneme hesapları**

| Rol | E-posta |
|---|---|
| Barınak personeli (admin) | `admin@pawmatch.test` |
| Sahiplenme adayı | `aday@pawmatch.test` |

**Yerel kurulum**

Yeni kurulum için örnek parolalar `sql/02_seed.sql` dosyasının başındaki açıklamada yer alır. Mevcut veritabanında bu dosyayı yeniden çalıştırmak tüm verileri siler.

**Canlı uygulama**

[Canlı giriş ekranında](https://pawmatch-k2vk.onrender.com/login) aynı e-posta adreslerini kullanın. Güncel canlı parolaları proje ekibinden alın.
