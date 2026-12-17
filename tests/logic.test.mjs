// Run: node --test tests/   (sample data only, no real artists)
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizePhone, whatsappUrl, fillTemplate, placeholdersIn, formatTime, formatLongDate,
  toYmd, addDays, parseYmd, prepareArtist, filterArtists, sortArtists, dashboardStats,
  statusAfterContact, followUpState, normCity, safeUrl, templateVars
} from '../js/logic.js';

test('phone: 10 digits get 91', () => {
  const r = normalizePhone('98765 43210');
  assert.equal(r.ok, true); assert.equal(r.digits, '919876543210'); assert.equal(r.display, '+91 98765 43210');
});
test('phone: strips + spaces dashes brackets', () => {
  assert.equal(normalizePhone('+91 (98765)-43210').digits, '919876543210');
  assert.equal(normalizePhone('91-98765-43210').digits, '919876543210');
});
test('phone: leading 0 removed with a note', () => {
  const r = normalizePhone('09876543210');
  assert.equal(r.digits, '919876543210'); assert.match(r.note, /Leading 0/);
});
test('phone: 00 prefix', () => {
  assert.equal(normalizePhone('00447911123456').digits, '447911123456');
});
test('phone: international kept with note', () => {
  const r = normalizePhone('+44 7911 123456');
  assert.equal(r.ok, true); assert.equal(r.digits, '447911123456'); assert.match(r.note, /International/);
});
test('phone: invalid ones are flagged, not guessed', () => {
  for (const bad of ['', '12345', '98765abc10', '9876543210123456', '0123456789', '91987654321', '91 98765 432100']) {
    assert.equal(normalizePhone(bad).ok, false, 'should flag: ' + bad);
  }
});
test('phone: possible landline warns', () => {
  assert.match(normalizePhone('1722345678').note, /landline/);
});
test('phone: number stored as number text', () => {
  assert.equal(normalizePhone('919876543210').digits, '919876543210');
});
test('wa.me URL encodes the message', () => {
  assert.equal(whatsappUrl('919876543210', 'Adaab ji & "hi"\nline 2'),
    'https://wa.me/919876543210?text=Adaab%20ji%20%26%20%22hi%22%0Aline%202');
  assert.equal(whatsappUrl('919876543210', 'उर्दू'), 'https://wa.me/919876543210?text=%E0%A4%89%E0%A4%B0%E0%A5%8D%E0%A4%A6%E0%A5%82');
});

test('template fill and missing placeholders', () => {
  const r = fillTemplate('Adaab {{name}} ji, {{ DATE }} at {{time}} — {{unknown}}', { name: 'Test Artist', date: 'Sunday', time: '' });
  assert.equal(r.text, 'Adaab Test Artist ji, Sunday at {{time}} — {{unknown}}');
  assert.deepEqual(r.missing, ['time', 'unknown']);
  assert.deepEqual(placeholdersIn('{{a}} {{b}} {{a}}'), ['a', 'b']);
});
test('date/time formatting', () => {
  assert.equal(formatTime('17:30'), '5:30 pm');
  assert.equal(formatTime('00:05'), '12:05 am');
  assert.equal(formatTime('12:00'), '12:00 pm');
  assert.match(formatLongDate('2026-12-20'), /Sunday.*20.*December.*2026/);
  assert.equal(formatLongDate('2026-02-30'), '');
  assert.equal(addDays('2026-12-30', 3), '2027-01-02');
  assert.equal(parseYmd('2026-13-01'), null);
  assert.equal(toYmd(new Date(2026, 0, 5)), '2026-01-05');
});

// ── Sample data (fictional)
const H = ['Timestamp', 'Full Name', 'Pen Name / Stage Name (if any)', 'WhatsApp Contact Number (with country code)',
  'Email Address (optional)', 'City', 'State', 'A Short Introduction / Literary Bio', 'Language(s) and Literary Form(s)',
  'Social Media / YouTube / Published Work Link (optional)', 'Would you like to join the Humkalaam WhatsApp Community?',
  'May we contact you about future Humkalaam episodes, literary events and opportunities?'];
const mk = (id, ts, vals, tracking) => ({ id, timestamp: ts, answers: H.map((q, i) => [q, i === 0 ? ts : (vals[i - 1] ?? '')]), tracking });
const now = new Date(2026, 11, 17, 12, 0);
const raw = [
  mk('HWA-0001', '2026-12-15T10:00:00Z', ['Asha Test', 'Sukhan', '98765 43210', 'a@example.com', ' chandigarh ', 'Chandigarh', 'Bio', 'Hindi ghazal, Urdu nazm', '', 'Yes, please send me the invitation link', 'Yes, I agree']),
  mk('HWA-0002', '2026-11-01T10:00:00Z', ['Bilal Sample', '', '+44 7911 123456', '', 'Mohali', 'Punjab', '', 'Punjabi poetry', '', 'No', 'No'],
    { status: 'Contacted', nextFollowUp: '2026-12-10', followUpCount: 1 }),
  mk('HWA-0003', '2026-12-16T10:00:00Z', ['Chetan Demo', 'Raahi', '12345', '', 'Chandigarh', '', '', 'English stories', '', '', 'Yes'],
    { status: 'Interested', nextFollowUp: '2026-12-17' }),
  mk('HWA-0004', '2026-10-01T10:00:00Z', ['Dua Example', '', '9811122233', '', 'Delhi', '', '', 'Stand-up', '', '', ''],
    { status: 'Archived', nextFollowUp: '2026-11-01' })
];
const list = raw.map(prepareArtist);

test('prepare: field mapping and tags', () => {
  const a = list[0];
  assert.equal(a.name, 'Asha Test'); assert.equal(a.penName, 'Sukhan'); assert.equal(a.city, 'Chandigarh');
  assert.deepEqual(a.languageTags, ['Hindi', 'Urdu']); assert.deepEqual(a.categoryTags, ['Ghazal', 'Nazm']);
  assert.equal(a.wantsCommunity, true); assert.equal(a.consentOk, true); assert.equal(a.tracking.status, 'New');
  assert.deepEqual(list[1].categoryTags, ['Poetry']); assert.equal(list[1].consentOk, false);
  assert.deepEqual(list[2].categoryTags, ['Story / Prose']); assert.deepEqual(list[3].categoryTags, ['Other']);
  assert.deepEqual(list[3].languageTags, ['Other']);
});
test('filter: search by name, pen name, city, phone', () => {
  assert.deepEqual(filterArtists(list, { q: 'sukhan' }).map(a => a.id), ['HWA-0001']);
  assert.deepEqual(filterArtists(list, { q: '7911 123' }).map(a => a.id), ['HWA-0002']);
  assert.deepEqual(filterArtists(list, { q: 'chandi' }).map(a => a.id), ['HWA-0001', 'HWA-0003']);
  assert.deepEqual(filterArtists(list, { q: 'asha chandigarh' }).map(a => a.id), ['HWA-0001']);
});
test('filter: status, category, language, city', () => {
  assert.deepEqual(filterArtists(list, { status: 'Contacted' }).map(a => a.id), ['HWA-0002']);
  assert.deepEqual(filterArtists(list, { category: 'Ghazal' }).map(a => a.id), ['HWA-0001']);
  assert.deepEqual(filterArtists(list, { language: 'Punjabi' }).map(a => a.id), ['HWA-0002']);
  assert.deepEqual(filterArtists(list, { city: 'Chandigarh', language: 'English' }).map(a => a.id), ['HWA-0003']);
});
test('sort: newest and follow-up date', () => {
  assert.deepEqual(sortArtists(list, 'newest').map(a => a.id), ['HWA-0003', 'HWA-0001', 'HWA-0002', 'HWA-0004']);
  assert.deepEqual(sortArtists(list, 'followup').map(a => a.id), ['HWA-0004', 'HWA-0002', 'HWA-0003', 'HWA-0001']);
});
test('dashboard counts', () => {
  const s = dashboardStats(list, now);
  assert.equal(s.total, 4); assert.equal(s.newThisWeek, 2);
  assert.equal(s.dueToday, 1); assert.equal(s.overdue, 1); // Archived is never overdue
  assert.deepEqual(s.due.map(a => a.id), ['HWA-0002', 'HWA-0003']);
  assert.equal(s.byStatus.New, 1); assert.equal(s.byStatus.Archived, 1);
  assert.equal(followUpState(list[3], '2026-12-17'), '');
});
test('status after a contact', () => {
  assert.equal(statusAfterContact('New', 'Message sent'), 'Contacted');
  assert.equal(statusAfterContact('Invited', 'No response'), 'Invited');
  assert.equal(statusAfterContact('Contacted', 'Interested'), 'Interested');
  assert.equal(statusAfterContact('Confirmed', 'Recorded'), 'Recorded');
});
test('misc helpers', () => {
  assert.equal(normCity('  new   delhi '), 'New Delhi');
  assert.equal(safeUrl('javascript:alert(1)'), '');
  assert.equal(safeUrl('https://youtube.com/@x'), 'https://youtube.com/@x');
  const v = templateVars(list[0], { studio: 'Studio X', studioLocation: '', communityLink: '' }, { date: '2026-12-20', time: '17:30' });
  assert.equal(v.first_name, 'Asha'); assert.equal(v.time, '5:30 pm'); assert.equal(v.studio, 'Studio X');
});
