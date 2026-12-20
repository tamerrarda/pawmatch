# Ders ER Notasyonu (BLM3041, Hafta IX–X)

Kaynak: ders slaytları SQL9 (ER ile Kavramsal Tasarım) ve SQL10-1 (ER-EER ve İlişkisel Şema Dönüşümü). Rapordaki ER diyagramı **bu notasyonla** (Chen / Silberschatz kitap notasyonu) çizilir; crow's foot (pgAdmin ERD) yalnızca ek olabilir.

## Semboller
- **Varlık kümesi**: dikdörtgen; nitelikler dikdörtgenin içine yazılır.
- **Birincil anahtar**: altı çizili nitelik.
- **İlişki kümesi**: elmas (♦), içinde ilişki adı.
- **Bileşik nitelik**: girintili alt bileşenler (`address` → `city`, `street`).
- **Çok değerli nitelik**: `{ phone }`.
- **Türetilmiş nitelik**: `age ( )`.
- **İlişki niteliği**: ilişkiye **kesikli çizgiyle** bağlanan dikdörtgen içinde (ör. `animal_vaccine.applied_date`).
- **Ok (→)**: "en fazla bir" (one) tarafı. Ok yok: "birçok" (many).
- **Çift çizgi**: tam (total) katılım. Tek çizgi: kısmi (partial) katılım.
- **l..h**: min..max katılım (`0..*`, `1..1`). l=0 kısmi, l=1 tam; h=1 en fazla bir, h=* sınırsız.
- **Rol etiketi**: rekürsif ilişkilerde çizgi üstüne rol adı.
- **Zayıf varlık**: çift dikdörtgen; ayırıcı (discriminator) **kesikli alt çizgi**; tanımlayıcı ilişki **çift elmas**.
- **ISA**: üçgen; disjoint (tek ok) / overlapping (birden fazla ok); total / partial.
- Üçlü ilişkide en fazla bir ok kullanılır.

## ER → Tablo dönüşüm kuralları
- Güçlü varlık → aynı niteliklerle tablo.
- Zayıf varlık → PK = sahibin PK'si + ayırıcı; tanımlayıcı ilişki için ayrı tablo gerekmez.
- Bileşik nitelik → bileşenler ayrı sütun (düzleştirme).
- Çok değerli nitelik → ayrı tablo (sahibin PK'si, değer).
- Türetilmiş nitelik → tabloya yazılmaz, sorguda hesaplanır (PawMatch istisnası: `shelter.current_count`; aşağıya bakın).
- M:N → ayrı tablo, iki PK + ilişki nitelikleri.
- 1:N / N:1 → "çok" tarafına FK.
- 1:1 → tam katılımlı tarafa FK.
- Rekürsif → aynı PK iki kez, rol adlarıyla.

## PawMatch'e uygulanışı (ilk toplantıda kilitlenecek)
- `shelter`, `species`, `animal`, `vaccine`, `app_user`, `application`, `adoption`: güçlü varlıklar (tek dikdörtgen).
- `health_record`: zayıf varlık, sahibi `animal` (çift dikdörtgen + çift elmas). Ayırıcı `record_no` kesikli alt çizgiyle gösterilir; PK = (animal_id, record_no).
- `animal`–`vaccine`: M:N ilişki; ilişki niteliği `applied_date` kesikli çizgiyle bağlanır. Tabloya `animal_vaccine` olarak dönüşür.
- `animal` → `species` ve `animal` → `shelter`: N:1, ok "bir" tarafını gösterir; `animal` tam katılımlı (çift çizgi).
- `application`: `app_user` (aday) ile `animal` arasında. Her başvuru tam olarak bir adaya ve bir hayvana aittir; bir hayvanın 0..* başvurusu olabilir.
- `adoption`: onaylanan bir başvuruya 1..1 bağlı. Her başvurunun en fazla bir sahiplenme kaydı olur.
- `animal.age` saklanır (`age ( )` türetilmiş gösterimi kullanılmaz); bekleme süresi gibi değerler sorguda hesaplanır.
- `shelter.current_count` türetilebilir bir değer. Duyuru "her sahiplenme sonrası güncellenir" dediği için trigger ile tutulur; bu bilinçli bir karar ve raporda gerekçesiyle yazılacak.
