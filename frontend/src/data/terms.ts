/** Bump the version when the terms change. */
export const TERMS_VERSION = '2026-12-23';
export const TERMS_CONTACT = 'Urban Agri-Care (Group 7, Workshop 2, UTeM)';

type Bilingual = [en: string, ms: string];
/** What the app really does with the user's data. Keep it in step with the code when a service is added or removed. */
export const termsSections: { title: Bilingual; body: Bilingual }[] = [
  {
    title: ['What the app does', 'Apa yang aplikasi ini lakukan'],
    body: [
      'Urban Agri-Care suggests what may be wrong with a leaf using an AI model. Results can be wrong. They are guidance, not professional advice. For a serious outbreak, ask your local agriculture office.',
      'Urban Agri-Care mencadangkan masalah yang mungkin ada pada daun menggunakan model AI. Keputusan boleh silap. Ia panduan, bukan nasihat profesional. Untuk wabak yang serius, tanya pejabat pertanian tempatan anda.',
    ],
  },
  {
    title: ['What stays on your phone', 'Apa yang kekal di telefon anda'],
    body: [
      'Your plants, saved photos, notes, care plans and reminders are saved only on this phone. There is no account and no advertising.',
      'Pokok, gambar yang disimpan, nota, pelan penjagaan dan peringatan anda disimpan hanya di telefon ini. Tiada akaun dan tiada iklan.',
    ],
  },
  {
    title: ['What is sent when you scan', 'Apa yang dihantar semasa anda mengimbas'],
    body: [
      'A leaf photo is sent to our server so the AI can check it. The server reads it and does not save it. Plant naming also sends the photo to Pl@ntNet, a plant identification service.',
      'Gambar daun dihantar ke pelayan kami supaya AI boleh memeriksanya. Pelayan membacanya dan tidak menyimpannya. Pengecaman nama pokok turut menghantar gambar itu ke Pl@ntNet, perkhidmatan pengecaman tumbuhan.',
    ],
  },
  {
    title: ['Advanced care and leaf chat', 'Rawatan lanjutan dan sembang daun'],
    body: [
      'These are written by an AI service called Groq. It receives the disease name, how badly the leaf is affected, the care steps and the questions you type. It does not receive your photo. Please do not type personal details in the chat.',
      'Bahagian ini ditulis oleh perkhidmatan AI bernama Groq. Ia menerima nama penyakit, tahap jangkitan daun, langkah rawatan dan soalan yang anda taip. Ia tidak menerima gambar anda. Jangan taip maklumat peribadi dalam sembang.',
    ],
  },
  {
    title: ['Weather and location', 'Cuaca dan lokasi'],
    body: [
      'If you allow location, your area rounded to about 1 km is sent to Open-Meteo for the forecast. If you do not, the app uses Kuala Lumpur.',
      'Jika anda membenarkan lokasi, kawasan anda yang dibundarkan kepada kira-kira 1 km dihantar ke Open-Meteo untuk ramalan cuaca. Jika tidak, aplikasi menggunakan Kuala Lumpur.',
    ],
  },
  {
    title: ['Your choices', 'Pilihan anda'],
    body: [
      'You can turn off the camera, photos, location and notifications in your phone settings. "Clear all data" in Settings removes your plants, scans, notes and saved photos. A backup is made first, and you can delete it in Settings too.',
      'Anda boleh mematikan kamera, gambar, lokasi dan pemberitahuan dalam tetapan telefon. "Padam semua data" dalam Tetapan membuang pokok, imbasan, nota dan gambar yang disimpan. Sandaran dibuat dahulu, dan anda juga boleh memadamnya dalam Tetapan.',
    ],
  },
];

export const hasConsent = (consent?: { version: string }) => consent?.version === TERMS_VERSION;
