# Proje Şartları (Veritabanı Lab 2627 — Proje Duyurusu)

Bu dosya, hocanın proje duyurusundaki şartların bizim konumuzla ilgili kısmının birebir aktarımıdır. Orijinal PDF repoda tutulmaz; ekip bu dosyayı esas alır. Agent'ın önerisi bu şartlarla çelişirse **bu dosya kazanır**.

## Genel
- Arayüzü olan, veritabanına bağlanan bir uygulama.
- Veritabanı **PostgreSQL** olmalı. Platform/dil serbest.
- Tabloların oluşturulması ve verilerin girilmesi bize ait.

## İstenenler (13 madde)
1. Veritabanı en az **4 tablo** içermeli. Her tabloda en az **10 kayıt** bulunmalı.
2. Tablolarda **primary key ve foreign key** kısıtları kullanılmalı.
3. En az bir tabloda **silme kısıtı** ve **sayı kısıtı** olmalı.
4. Arayüzden en az birer tane **insert, update ve delete** işlemi gerçekleştirilebilmeli.
5. Arayüzden **girilecek bir değere göre** ekrana sonuçların listelendiği bir sorgu olmalı.
6. Arayüzden çağrılan sorgulardan en az biri **view** olarak tanımlanmış olmalı.
7. Tabloların en az birinde gerekli görülen bir sütun için **index** oluşturulmalı. **Arayüzden yapılan arama işlemi arka planda bu index üzerinden gerçekleşmeli.**
8. En az bir **sequence** oluşturulmalı ve **arayüzden yapılacak insert** sırasında ilgili sütundaki değerler otomatik atanmalı.
9. Arayüzden çağrılan sorgulardan en az birinde **union veya intersect veya except** kullanılmalı.
10. Sorgulardan en az biri **aggregate fonksiyon** içermeli, **having** kullanılmalı.
11. Arayüzden girilen değerleri **parametre** olarak alıp ekrana sonuç döndüren **3 farklı SQL fonksiyonu** tanımlanmalı. Bu fonksiyonların en az birinde **record** ve **cursor** tanımı ve kullanımı olmalı.
12. **2 adet trigger** tanımlanmalı ve **arayüzden girilecek değerlerle** tetiklenmeli. Trigger'ın çalıştığına dair **arayüze bilgilendirme mesajı** döndürülmeli.
13. Programda en az **2 farklı rolde ve yetkide kullanıcı profili** olmalı (örn. admin, user).

## Konumuz: Hayvan Barınağı Sahiplendirme Sistemi (PawMatch)
- Barınaktaki hayvanlar **tür, yaş, aşı durumu ve sağlık bilgileriyle** kaydedilir.
- Adaylar **sahiplenme başvurusu** yapabilir, başvurular **onaylanır veya reddedilir**.
- Her sahiplenme sonrası barınağın **doluluk oranı** ve **sahiplenme istatistikleri** güncellenir.

## Rapor (PDF)
- Tasarlanan veritabanına ait **ER diyagramı**.
- Tabloların **ekran görüntüleri**.
- Yukarıdaki maddelerin sağlandığını gösteren **kod blokları** (ör. madde 4 için yazılan `INSERT INTO …`, `UPDATE …` SQL kodları).

## Teslim
- Zip içeriği: **proje kodları**, **.sql uzantılı veritabanı şema dosyası** (tablo oluşturma kodları), **proje raporu (PDF)**.
- Son teslim: **3 Ocak 2027 Pazar 21:00**. Yükleme, ileride linki ilan edilecek forma yapılacak.
- Sunum: **4–5 Ocak**, verilen randevu saatinde, **15 dakika**, **Zoom** üzerinden. Puan alınabilmesi için sunum **şart**; sunuma katılmayan gruplar **70 üzerinden** değerlendirilir.

## Puanlama
- Tasarım (ER diyagramı): **10**
- Sorgular, fonksiyonlar ve trigger'lar: **65**
- Arayüz tasarımı ve sistemin kullanılabilirliği: **25**
- **Önemli:** Sorgu ve fonksiyonların **mantıklı işler yapması, kullanışlı olması ve birbirinden farklı senaryoları gerçeklemesi** puanlamayı etkiler.
- Projenin ders notuna etkisi: **%10**.
