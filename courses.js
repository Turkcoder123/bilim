// ============================================================
// BILIM Education Center — kurs katalogy (courses.js)
// Kategoriýalar, derejeler, mugallymlar, synplar we kurs özetleri.
// ============================================================

const COURSE_CATS = [
  { id: 'en', code: 'EN', name: 'Iňlis dili', note: 'Headway · English File' },
  { id: 'ru', code: 'RU', name: 'Rus dili', note: 'Дорого в Россию · Русский сувенир' },
  { id: 'zh', code: 'ZH', name: 'Hytaý dili', note: 'HSK 1–3' },
  { id: 'web', code: 'WEB', name: 'Web design', note: 'Bir kurs' },
  { id: 'py', code: 'PY', name: 'Python programming', note: 'Bir kurs' }
];

/* Süzgüçdäki derejeler: diňe şu üçüsi */
const COURSE_LEVELS = ['Başlangyç', 'Orta', 'Ýokary'];

/* Synp seçimleri (karta ekrandaky otaglar bilen gabat gelýär) */
const CLASS_OPTIONS = [
  { id: 'c-a', name: 'Synp A', time: '09:00 - 10:20', room: 'Room 1' },
  { id: 'c-b', name: 'Synp B', time: '11:00 - 12:20', room: 'Room 2' },
  { id: 'c-c', name: 'Synp C', time: '14:00 - 15:20', room: 'Room 3' },
  { id: 'c-on', name: 'Onlaýn synp', time: '18:00 - 19:20', room: 'Onlaýn' }
];

/* Kategoriýa boýunça mugallymlar */
const COURSE_TEACHERS = {
  en: ['Aýna Myradowa', 'Merdan Aşyrow', 'Selbi Nurýewa'],
  ru: ['Olga Kowalýowa', 'Natalýa Sokolowa'],
  zh: ['Li Wei', 'Aýgül Bäşimowa'],
  web: ['Rustem Durdyýew'],
  py: ['Kerim Alyýew']
};

let COURSES = [];

function course(cat, id, title, band, level, modules, fig, lead, text, what) {
  const meta = COURSE_CATS.find(c => c.id === cat) || { code: 'NEW', name: cat };
  COURSES.push({
    id, cat, code: meta.code, catName: meta.name,
    title, sub: '(' + band + ')', band, level, modules, fig,
    lead, summary: [text], what,
    teachers: COURSE_TEACHERS[cat] || []
  });
}

/* ---------- Iňlis dili: Headway (6 dereje) ---------- */
course('en', 'en-headway-beginner', 'English — Headway', 'Beginner', 'Başlangyç', 5, 'book',
  'Iňlis dilini noldan başlaýanlar üçin ilkinji ädim.',
  'Headway Beginner salamlaşmak, özüňi tanyşdyrmak we ýönekeý soraglara jogap bermek ýaly esasy gurluşlary öwredýär. Her modulda grammatika, söz baýlygy we gysga dialog bar.',
  ['Elipbiý, sanlar we salamlaşma', '«To be» we ýönekeý soraglar', 'Gündelik sözler: maşgala, öý, iş']);

course('en', 'en-headway-elementary', 'English — Headway', 'Elementary', 'Başlangyç', 5, 'book',
  'Başlangyç bilimli okuwçylar üçin gündelik söhbet derejesi.',
  'Headway Elementary häzirki we geçen zamanlary, sözleriň köplügini öwredýär; okuwçy ownuk söhbeti düşünip, özi gysga gürrüň berip bilýär.',
  ['Present Simple we Present Continuous', '«There is / there are» gurluşy', 'Söwda, ýol we wagt soraglary']);

course('en', 'en-headway-pre', 'English — Headway', 'Pre-Intermediate', 'Orta', 6, 'chat',
  'Söhbeti uzaltmak we pikir alyşmak üçin.',
  'Headway Pre-Intermediate geçen zamanlary, deňeşdirmeleri we meýilnamalary öwredýär. Modullaryň soňunda okuwçy gündelik temada birnäçe minutlap gürrüň edip bilýär.',
  ['Past Simple we Past Continuous', 'Deňeşdirme derejeleri', 'Meýilnama («going to», «will»)']);

course('en', 'en-headway-inter', 'English — Headway', 'Intermediate', 'Orta', 6, 'bridge',
  'Pikirleri anyk we düşnükli aýtmak üçin.',
  'Headway Intermediate şertli sözlemler, passiw gurluşlar we gytaklaýyn soraglar bilen işleýär; tekstleri okap, esasy pikiri çykarmagy öwredýär.',
  ['Conditional I-II, passiw gurluşlar', 'Tekst okamak we esasy pikir', 'Söhbet strategiýalary: pikir bildirmek']);

course('en', 'en-headway-upper', 'English — Headway', 'Upper-Intermediate', 'Ýokary', 6, 'columns',
  'Çylşyrymly tekstler we erkin söhbet derejesi.',
  'Headway Upper-Intermediate idiomlar, modal işlikler we akademik söz baýlygy bilen işleýär. Okuwçy çylşyrymly teksti düşünip, öz pikrini anyk beýan edýär.',
  ['Modal işlikler we çaklamalar', 'Idiomalar we söz düzümleri', 'Esse we hat ýazmak']);

course('en', 'en-headway-adv', 'English — Headway', 'Advanced', 'Ýokary', 6, 'dome',
  'Akademik we hünär iňlisçesi.',
  'Headway Advanced çylşyrymly grammatiki gurluşlary, stil tapawutlaryny we hünär dilini öwredýär. Kurs synaga we işe taýýarlaýar.',
  ['Inwersiýa we çylşyrymly gurluşlar', 'Stil: resmi we samsyk dil', 'Prezentasiýa we esse ýazmak']);

/* ---------- Iňlis dili: English File (6 dereje) ---------- */
course('en', 'en-file-beginner', 'English — English File', 'Beginner', 'Başlangyç', 5, 'book',
  'Söhbet we aýtys bilen başlanýan myhman dostlugy kursy.',
  'English File Beginner gysga dialoglar, aýtys maşklary we «Practical English» bölümleri bilen gurlan. Okuwçy ilkinji gününden gündelik sözlemleri ulanyp başlaýar.',
  ['Salamlaşma we tanyşlyk dialogyny', 'Harplar we sesler (aýtys)', 'Sözlem gurmak: «I am / You are»']);

course('en', 'en-file-elementary', 'English — English File', 'Elementary', 'Başlangyç', 5, 'book',
  'Gündelik ýagdaýlar üçin amaly sözlemler.',
  'English File Elementary söwda, kafe, ýol we wagt temalaryny öwredýär. Her bölümde diňlemek we takrarlamak üçin gysga ýazgylar bar.',
  ['Söwda we kafe söhbetleri', 'Sagat, sene we bahalar', 'Present Simple: gündelik hereketler']);

course('en', 'en-file-pre', 'English — English File', 'Pre-Intermediate', 'Orta', 6, 'chat',
  'Söhbeti dowam etdirmek we sorag bermek.',
  'English File Pre-Intermediate gündelik temalarda pikir alyşmagy, sorag bermegi we jogap bermegi öwredýär. Modullaryň soňunda okuwçy erkin söhbet gurýar.',
  ['Söz soraglary we gysga jogaplar', 'Häzirki zaman görnüşleri', 'Söhbet: iş, dynç alyş, maşgala']);

course('en', 'en-file-inter', 'English — English File', 'Intermediate', 'Orta', 6, 'bridge',
  'Diňlemek we düşünmek başarnygyny berkitmek.',
  'English File Intermediate hakyky ýazgylar bilen diňlemek we okamak başarnygyny ösdürýär; grammatika gündelik söhbetde ulanylýar.',
  ['Diňlemek: podkast we interwýu', 'Şertli sözlemler we maslahat', 'Okamak: gysga makalalar']);

course('en', 'en-file-upper', 'English — English File', 'Upper-Intermediate', 'Ýokary', 6, 'columns',
  'Erkin söhbet we çylşyrymly tekstler.',
  'English File Upper-Intermediate çylşyrymly grammatikany we dürli stil tapawutlaryny öwredýär. Okuwçy çalt gürleýişi düşünip, özi pikir bildirýär.',
  ['Çalt söhbet we düşüniş', 'Stil tapawutlary: resmi / samsyk', 'Tankydy okamak']);

course('en', 'en-file-adv', 'English — English File', 'Advanced', 'Ýokary', 6, 'dome',
  'Synag we hünär üçin iňlis dili.',
  'English File Advanced inçe grammatiki tapawutlary, idiomalary we akademik ýazuwy öwredýär. Kurs ýokary derejeli synaglara taýýarlaýar.',
  ['Idiomalar we çylşyrymly düşünjeler', 'Akademik ýazuw we referat', 'Prezentasiýa we söhbet tilsimi']);

/* ---------- Rus dili: Дорого в Россию (3 dereje) ---------- */
course('ru', 'ru-doroga-1', 'Дорого в Россию', 'Başlangyç (A1)', 'Başlangyç', 5, 'columns',
  'Rus dilini noldan: kiril elipbiýi we gündelik sözler.',
  '«Дорого в Россию» kursy kiril elipbiýinden başlap, salamlaşma, sanlar we söwda söhbetlerini öwredýär. Her modulda okalýan tekst we gysga dialog bar.',
  ['Kiril elipbiýi we okamak', 'Salamlaşma, tanşlyk, sanylar', 'Söwda we ýol soraglary']);

course('ru', 'ru-doroga-2', 'Дорого в Россию', 'Orta (A2)', 'Orta', 5, 'columns',
  'Söhbeti gurmak: iş, maşgala we şäher.',
  '«Дорого в Россию» orta derejesi rus diliniň düşümlerini (padež) we işlik zamanlaryny öwredýär. Okuwçy ownuk hekaýany aýdyp, soraglara jogap berip bilýär.',
  ['Düşümler (padež) bilen tanyşlyk', 'Işlik zamanlary we hereket', 'Şäher, ulag we duşuşyk']);

course('ru', 'ru-doroga-3', 'Дорого в Россию', 'Ýokary (B1)', 'Ýokary', 5, 'columns',
  'Erkin söhbet we rus medeniýeti bilen tanyşlyk.',
  '«Дорого в Россию» ýokary derejesi çylşyrymly düşüm gurluşlaryny, aspektleri we resmi ýazuwy öwredýär. Okuwçy erkin söhbet edip, tekst düşündirip bilýär.',
  ['Işligiň aspektleri', 'Resmi hat we beýannama', 'Tekst okamak we düşündirmek']);

/* ---------- Rus dili: Русский сувенир (3 dereje) ---------- */
course('ru', 'ru-suvenir-1', 'Русский сувенир', 'Başlangyç (A1)', 'Başlangyç', 5, 'dome',
  'Rus dili we medeniýet bir kitapda.',
  '«Русский сувенир» kursy dil bilen bilelikde rus medeniýetini, däp-dessurlaryny we baýramlaryny tanadyş edýär. Başlangyç modullar okamak we aýtys bilen başlaýar.',
  ['Kiril elipbiýi we aýtys', 'Baýramlar we däp-dessurlar', 'Bilelikdäki gysga söhbetler']);

course('ru', 'ru-suvenir-2', 'Русский сувенир', 'Orta (A2)', 'Orta', 5, 'dome',
  'Medeniýet arkaly dil öwreniş.',
  '«Русский сувенир» orta derejesinde surat, aýdym we gysga hekaýalar arkaly söz baýlygy ösdürilýär. Modullaryň soňunda okuwçy temada öz pikrini beýan edýär.',
  ['Tema boýunça söz baýlygy', 'Surat we hekaýa arkaly okamak', 'Öz pikriňi beýan etmek']);

course('ru', 'ru-suvenir-3', 'Русский сувенир', 'Ýokary (B1)', 'Ýokary', 5, 'dome',
  'Edebiýat we medeniýet boýunça söhbet.',
  '«Русский сувенир» ýokary derejesi rus edebiýatynyň gysga tekstleri we medeni tankydy okamak bilen gurlan. Kurs erkin söhbet we ýazuw işine taýýarlaýar.',
  ['Edebi tekstleri okamak', 'Medeniýet barada söhbet', 'Esse we pikir ýazmak']);

/* ---------- Hytaý dili: HSK 1–3 ---------- */
course('zh', 'zh-hsk1', 'Hytaý dili — HSK 1', 'HSK 1', 'Başlangyç', 5, 'book',
  'Iň esasy 150 söz, pinyin we 4 ton.',
  'HSK 1 kursy hytaý diliniň dört tonuna, pinyin ýazuwyna we iň zerur 150 sözi öwrenmäge gönükdirilen. Her modulda ýazuw tertibi we gysga dialog bar.',
  ['Pinyin we dört ton', '150 esasy söz', 'Ýönekeý dialog: salamlaşma, sanylar']);

course('zh', 'zh-hsk2', 'Hytaý dili — HSK 2', 'HSK 2', 'Orta', 5, 'chat',
  'Gündelik söhbet üçin 300 söz.',
  'HSK 2 kursy gündelik ýagdaýlarda (söwda, ýol, wagt) söhbet gurmak üçin zerur sözleri we gurluşlary öwredýär. Okuwçy gysga söhbeti düşünip bilýär.',
  ['300 söz we gündelik gurluşlar', 'Söwda, ýol we wagt söhbetleri', 'Ýazuw: 100 ieroglif']);

course('zh', 'zh-hsk3', 'Hytaý dili — HSK 3', 'HSK 3', 'Ýokary', 6, 'bridge',
  'Erkin söhbet sadasy: 600 söz.',
  'HSK 3 kursy çylşyrymly gurluşlar, deňeşdirmeler we netije baglaýjylar bilen işleýär; okuwçy uzyn tekstleri okap, pikirini beýan edýär.',
  ['600 söz we çylşyrymly gurluşlar', 'Uzyn tekst we hekaýa', 'Pikir beýan etmek we tankyt']);

/* ---------- Web design (bir kurs) ---------- */
course('web', 'web-design', 'Web design', 'Bir kurs', 'Başlangyç', 6, 'columns',
  'Saýt döretmegiň esaslary: HTML, CSS we dizaýn.',
  'Web design kursy sahypanyň gurluşyndan (HTML) başlap, stil berilmegine (CSS), ykjam düzüme we ýönekeý hereketlere çenli ähli ädimleri öwredýär. Kursyň soňunda okuwçy öz sahypasyny çap edip bilýär.',
  ['HTML gurluşy we semantika', 'CSS: reňk, tipografiýa, grid', 'Ykjam düzüm we hereket; sahypany çap etmek']);

/* ---------- Python programming (bir kurs) ---------- */
course('py', 'python', 'Python programming', 'Bir kurs', 'Orta', 8, 'calc',
  'Programmirlemäniň esaslaryndan kiçi taslama çenli.',
  'Python kursy üýtgeýänlerden we şertlerden başlap, funksiýalar, sanawlar, faýllar we OOP esaslaryna çenli yzygiderli geçýär. Her modulda amaly gönükmeler bar.',
  ['Sintaksis: üýtgeýän, şert, sikl', 'Funksiýalar, sanawlar we sözlükler', 'Faýl, modul we OOP; kiçi taslama']);

/* --- DATA-END --- */
