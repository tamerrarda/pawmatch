// Turns PostgreSQL errors into Turkish messages for the UI.

// Messages for specific constraints, keyed by constraint name.
const CONSTRAINT_MESSAGES = {
  animal_vaccine_pkey: 'Bu aşı bu hayvan için zaten kaydedilmiş.',
  // The interface only inserts into animal_vaccine, so these mean an unknown id.
  animal_vaccine_vaccine_id_fkey: 'Seçilen aşı bulunamadı.',
  animal_vaccine_animal_id_fkey: 'Hayvan bulunamadı.',
  idx_application_one_pending: 'Bu hayvan için zaten bekleyen bir başvurunuz var.',
  app_user_email_key: 'Bu e-posta ile kayıtlı bir hesap var. Giriş yapmayı deneyin.',
};

const FK_MESSAGE = 'Bu kayıt başka kayıtlarla ilişkili olduğu için işlem yapılamadı. (Örneğin başvurusu olan bir hayvan silinemez.)';

const CODE_MESSAGES = {
  '23503': FK_MESSAGE,
  // PostgreSQL 18 reports ON DELETE RESTRICT violations as 23001 instead of 23503.
  '23001': FK_MESSAGE,
  '23505': 'Bu kayıt zaten mevcut.',
  '23514': 'Girilen değer kurallara uymuyor. (Örneğin yaş negatif olamaz.)',
  '23502': 'Zorunlu bir alan boş bırakıldı.',
  '22P02': 'Girilen değerin biçimi geçersiz.',
  '22003': 'Girilen sayı izin verilen aralığın dışında.',
  '22008': 'Girilen tarih geçersiz.',
  '42501': 'Bu işlem için yetkiniz yok.',
  // Rare: two approvals for the same animal at the same moment. Data stays consistent.
  '40P01': 'İşlem aynı anda yapılan başka bir işlemle çakıştı. Lütfen tekrar deneyin.',
  '42P01': 'Veritabanında gereken tablo veya görünüm henüz tanımlı değil.',
  '42883': 'Veritabanında gereken fonksiyon henüz tanımlı değil.',
  '3D000': 'Veritabanı bulunamadı. .env içindeki PGDATABASE değerini kontrol edin.',
  '28P01': 'Veritabanı kullanıcı adı veya şifresi hatalı.',
};

export function isPgError(err) {
  return typeof err?.code === 'string' && /^[0-9A-Z]{5}$/.test(err.code);
}

export function toTurkishMessage(err) {
  if (err?.code === 'ECONNREFUSED') return 'Veritabanına bağlanılamadı. PostgreSQL çalışıyor mu?';
  // Set by withRole. The write may have been saved just before the connection broke.
  if (err?.connectionLost) return 'Veritabanı bağlantısı koptu. Bir kayıt işlemi yapıyorsanız tekrar denemeden önce kaydedilip kaydedilmediğini kontrol edin.';
  if (!isPgError(err)) return 'Beklenmeyen bir hata oluştu.';
  // P0001: RAISE EXCEPTION from our own functions/triggers; their text is already Turkish.
  if (err.code === 'P0001') return err.message;
  if (err.constraint && CONSTRAINT_MESSAGES[err.constraint]) return CONSTRAINT_MESSAGES[err.constraint];
  return CODE_MESSAGES[err.code] ?? 'Veritabanı işlemi başarısız oldu.';
}
