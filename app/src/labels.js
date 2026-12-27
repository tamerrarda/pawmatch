// Turkish display labels for stored English values.
export const labels = {
  status: {
    in_shelter: 'Barınakta',
    adopted: 'Sahiplendirildi',
    pending: 'Bekliyor',
    approved: 'Onaylandı',
    rejected: 'Reddedildi',
  },
  gender: { male: 'Erkek', female: 'Dişi' },
  role: { admin: 'Barınak personeli', candidate: 'Sahiplenme adayı' },
  // Column headers for result tables whose shape comes from SQL functions.
  column: {
    animal_id: 'No', name: 'Ad', species: 'Tür', species_name: 'Tür', age: 'Yaş', gender: 'Cinsiyet',
    status: 'Durum', shelter: 'Barınak', shelter_name: 'Barınak', city: 'Şehir',
    application_id: 'Başvuru no', applied_at: 'Başvuru tarihi', decided_at: 'Karar tarihi', note: 'Not',
    adoptions: 'Sahiplenme', avg_wait_days: 'Ort. bekleme (gün)', score: 'Puan',
    capacity: 'Kapasite', current_count: 'Mevcut', occupancy_rate: 'Doluluk', occupancy_pct: 'Doluluk (%)',
    intake_date: 'Kabul tarihi', animal_name: 'Hayvan',
    vaccine_count: 'Aşı sayısı', reason: 'Öneri nedeni', total_adoptions: 'Toplam sahiplenme',
    adoptions_last_30_days: 'Son 30 günde sahiplenme', pending_applications: 'Bekleyen başvuru',
  },
};

export function formatCell(value) {
  if (value === null || value === undefined) return '–';
  if (value instanceof Date) return value.toLocaleDateString('tr-TR');
  if (typeof value === 'boolean') return value ? 'Evet' : 'Hayır';
  return String(value);
}

labels.format = formatCell;
