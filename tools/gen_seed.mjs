// ============================================================
// BILIM — seed.json öndüriji (DB üçin başlangyç mazmun)
// courses.js · books.js · app.js (EXAMS, EXAM_BANKS, LESSONS, GAMES, EVENTS, BOOKS)
//   node tools/gen_seed.mjs
// Netije: seed.json — init_db() boş content tablisasyny şundan doldurýar.
// ============================================================
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

function block(src, startMarker, endMarker) {
  const i = src.indexOf(startMarker);
  if (i < 0) throw new Error('tapylmady: ' + startMarker);
  const j = src.indexOf(endMarker, i);
  if (j < 0) throw new Error('aha tapylmady: ' + endMarker);
  return src.slice(i, j + endMarker.length);
}

/* --- courses.js: COURSES (course() bilen doldurylan) --- */
const coursesSrc = read('courses.js');
const courses = new Function(coursesSrc + '\nreturn { COURSES };')().COURSES;

/* --- books.js: BOOK_INFO --- */
const bookInfo = new Function(read('books.js') + '\nreturn BOOK_INFO;')();

/* --- app.js: katalog bloklary --- */
const app = read('app.js');
function evalBlock(marker, end, name) {
  const code = block(app, marker, end);
  return new Function(code + '\nreturn ' + name + ';')();
}
const EXAM_BANKS = evalBlock('const EXAM_BANKS = {', '\n};', 'EXAM_BANKS');
const EXAMS = evalBlock('const EXAMS = [', '\n];', 'EXAMS');
const LESSONS = evalBlock('const LESSONS = [', '\n];', 'LESSONS');
const GAMES = evalBlock('const GAMES = [', '\n];', 'GAMES');
const EVENTS = evalBlock('const EVENTS = [', '\n];', 'EVENTS');
const BOOKS = evalBlock('const BOOKS = {', '\n};', 'BOOKS');

const books = [];
for (const [level, list] of Object.entries(BOOKS)) {
  for (const b of list) {
    const info = bookInfo[b.title] || {};
    books.push({
      title: b.title, author: b.author, level, cover: b.cover || b.title,
      motif: b.motif || 'star', info: Object.assign({}, info, { pdf: info.pdf || '' })
    });
  }
}

const exams = EXAMS.map(ex => Object.assign({}, ex, { questions: EXAM_BANKS[ex.bank] || [] }));

const rooms = [
  { name: 'Elementary Group', members: 134 },
  { name: 'English Lovers', members: 98 },
  { name: 'Math Champions', members: 67 },
  { name: 'General Chat', members: 203 }
];

const seed = {
  version: 1,
  generated: new Date().toISOString(),
  courses, lessons: LESSONS, exams, events: EVENTS, books, games: GAMES, rooms
};

fs.writeFileSync(path.join(ROOT, 'seed.json'), JSON.stringify(seed, null, 1) + '\n');
console.log('seed.json: kurs', courses.length, '· sapak', LESSONS.length, '· synag', exams.length,
  '· çäre', EVENTS.length, '· kitap', books.length, '· oýun', GAMES.length, '· ota', rooms.length);
