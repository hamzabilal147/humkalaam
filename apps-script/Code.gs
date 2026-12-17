/**
 * Humkalaam — Apps Script API for the Humkalaam artist-management app.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * SETUP NOTES (the README has the same steps with more detail)
 *
 * 1. Open the Google Sheet your form writes to → Extensions → Apps Script.
 * 2. Delete anything in Code.gs, paste this whole file, click Save.
 * 3. Project Settings (gear icon) → Time zone → "(GMT+05:30) India Standard Time".
 * 4. Reload the Google Sheet. A "Humkalaam" menu appears (may take ~10 s).
 *    Humkalaam → "1. Run setup". Approve the permissions Google asks for.
 *    Setup: creates the Tracking / Contact Log / Templates tabs, adds the
 *    "Artist ID" column, gives IDs to existing rows (backfill), installs the
 *    form-submit trigger, seeds the templates and creates your secret token.
 * 5. Humkalaam → "2. Show API token". Copy it into the app's setup screen.
 * 6. Apps Script editor → Deploy → New deployment → type "Web app":
 *      Execute as: Me      Who has access: Anyone
 *    Copy the Web app URL (ends in /exec) into the app's setup screen.
 * 7. After pasting a NEW version of this file later: Deploy → Manage
 *    deployments → pencil icon → Version: "New version" → Deploy.
 *    (This keeps the same URL. "New deployment" would create a new URL.)
 *
 * SECURITY
 * - The token lives only in Script Properties (and on your phone). It is never
 *   written to the sheet, the repository or the execution log.
 * - Every API call must carry the token. Wrong token → rejected.
 * - All write inputs are validated, length-limited and protected against
 *   spreadsheet formula injection.
 * ─────────────────────────────────────────────────────────────────────────
 */

var SCRIPT_VERSION = '1.0.0';

var CONFIG = {
  // Used only if the script cannot find the tab linked to your Google Form.
  RESPONSES_SHEET_FALLBACK: 'Form Responses 1',
  ID_HEADER: 'Artist ID',
  ID_PREFIX: 'HWA-',
  ID_DIGITS: 4,
  TRACKING: 'Tracking',
  LOG: 'Contact Log',
  TEMPLATES: 'Templates'
};

var TRACKING_HEADERS = ['Artist ID', 'Status', 'Interest', 'Next follow-up', 'Notes',
  'Last contacted', 'Follow-up count', 'Updated at'];
var LOG_HEADERS = ['Timestamp', 'Artist ID', 'Channel', 'Template used', 'Summary', 'Outcome'];
var TEMPLATE_HEADERS = ['Key', 'Title', 'Body'];

var STATUSES = ['New', 'Contacted', 'Interested', 'Invited', 'Confirmed', 'Recorded',
  'Not interested', 'Archived'];
var INTERESTS = ['', 'High', 'Medium', 'Low'];
var CHANNELS = ['WhatsApp', 'Call', 'Email', 'In person'];
var OUTCOMES = ['Message sent', 'No response', 'Replied', 'Interested', 'Not interested',
  'Invited', 'Confirmed', 'Rescheduled', 'Recorded', 'Other'];
// Outcome → status it sets. Outcomes not listed leave the status alone
// (except the first contact with a "New" artist, which becomes "Contacted").
var OUTCOME_STATUS = {
  'Interested': 'Interested',
  'Not interested': 'Not interested',
  'Invited': 'Invited',
  'Confirmed': 'Confirmed',
  'Recorded': 'Recorded'
};

var LIMITS = { notes: 2000, summary: 1000, title: 100, body: 2000, template: 100 };

/* ═════════════════════════ Menu (runs when the Sheet opens) ═════════════════════════ */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Humkalaam')
    .addItem('1. Run setup', 'setup')
    .addItem('2. Show API token', 'showToken')
    .addSeparator()
    .addItem('Give IDs to rows without one (backfill)', 'backfillArtistIds')
    .addItem('Create a new token (old one stops working)', 'rotateToken')
    .addToUi();
}

/* ═════════════════════════ One-time setup ═════════════════════════ */

function setup() {
  var ss = SpreadsheetApp.getActive();
  var responses = getResponsesSheet_();
  ensureIdColumn_(responses);
  ensureSheet_(ss, CONFIG.TRACKING, TRACKING_HEADERS);
  ensureSheet_(ss, CONFIG.LOG, LOG_HEADERS);
  var templates = ensureSheet_(ss, CONFIG.TEMPLATES, TEMPLATE_HEADERS);
  // Store follow-up dates as plain text (yyyy-mm-dd) so they never shift by time zone.
  ss.getSheetByName(CONFIG.TRACKING).getRange('D:D').setNumberFormat('@');
  if (templates.getLastRow() < 2) seedTemplates_(templates);
  var assigned = backfillArtistIds_();
  installFormTrigger_();
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('API_TOKEN')) props.setProperty('API_TOKEN', newToken_());
  notify_('Setup complete.\n\nResponses tab: "' + responses.getName() + '"\n' +
    'New Artist IDs given: ' + assigned + '\n\n' +
    'Next: Humkalaam → "2. Show API token", then deploy the web app (see README).');
}

function showToken() {
  var token = PropertiesService.getScriptProperties().getProperty('API_TOKEN');
  if (!token) { notify_('No token yet. Run "1. Run setup" first.'); return; }
  // Shown only in a dialog to you. Never written to the log.
  notify_('Your API token (copy it into the app; do not share it):\n\n' + token);
}

function rotateToken() {
  PropertiesService.getScriptProperties().setProperty('API_TOKEN', newToken_());
  notify_('A new token was created. The old token no longer works.\n' +
    'Use "2. Show API token" and enter the new one in the app (Settings → Change connection).');
}

function newToken_() {
  return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
}

function notify_(msg) {
  try {
    SpreadsheetApp.getUi().alert(msg);
  } catch (err) {
    // Run from the editor: no dialog available. Never log the token itself.
    Logger.log(msg.indexOf('token (copy') >= 0
      ? 'Open the Google Sheet and use Humkalaam → Show API token.' : msg);
  }
}

function installFormTrigger_() {
  var exists = ScriptApp.getProjectTriggers().some(function (t) {
    return t.getHandlerFunction() === 'onFormSubmitHandler';
  });
  if (!exists) {
    ScriptApp.newTrigger('onFormSubmitHandler')
      .forSpreadsheet(SpreadsheetApp.getActive()).onFormSubmit().create();
  }
}

function ensureSheet_(ss, name, headers) {
  var sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

/* ═════════════════════════ Responses sheet + Artist IDs ═════════════════════════ */

function getResponsesSheet_() {
  var ss = SpreadsheetApp.getActive();
  var sheets = ss.getSheets();
  for (var i = 0; i < sheets.length; i++) {
    try { if (sheets[i].getFormUrl()) return sheets[i]; } catch (e) { /* not linked */ }
  }
  var fallback = ss.getSheetByName(CONFIG.RESPONSES_SHEET_FALLBACK);
  if (!fallback) throw new Error('Responses tab not found. Set RESPONSES_SHEET_FALLBACK in Code.gs.');
  return fallback;
}

/** Returns the 1-based column of "Artist ID", adding it after the last column if missing. */
function ensureIdColumn_(sh) {
  var lastCol = Math.max(sh.getLastColumn(), 1);
  var headers = sh.getRange(1, 1, 1, lastCol).getValues()[0];
  for (var i = 0; i < headers.length; i++) {
    if (String(headers[i]).trim() === CONFIG.ID_HEADER) return i + 1;
  }
  var col = lastCol + 1;
  sh.getRange(1, col).setValue(CONFIG.ID_HEADER).setFontWeight('bold');
  return col;
}

function formatId_(n) {
  var s = String(n);
  while (s.length < CONFIG.ID_DIGITS) s = '0' + s;
  return CONFIG.ID_PREFIX + s;
}

/** Next number, never reused: max(stored counter, highest ID in the sheet + 1). */
function nextIdNumber_(existingIds) {
  var props = PropertiesService.getScriptProperties();
  var stored = parseInt(props.getProperty('NEXT_ID') || '1', 10);
  var maxSeen = 0;
  existingIds.forEach(function (id) {
    var m = String(id).match(/(\d+)$/);
    if (m) maxSeen = Math.max(maxSeen, parseInt(m[1], 10));
  });
  return Math.max(stored, maxSeen + 1);
}

function saveNextId_(n) {
  PropertiesService.getScriptProperties().setProperty('NEXT_ID', String(n));
}

/** Installable trigger: gives the new response its Artist ID. */
function onFormSubmitHandler(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var sh = getResponsesSheet_();
    var idCol = ensureIdColumn_(sh);
    var row = e && e.range ? e.range.getRow() : sh.getLastRow();
    if (String(sh.getRange(row, idCol).getValue()).trim()) return;
    var ids = sh.getLastRow() > 1 ? sh.getRange(2, idCol, sh.getLastRow() - 1, 1).getValues()
      .map(function (r) { return r[0]; }) : [];
    var n = nextIdNumber_(ids);
    sh.getRange(row, idCol).setValue(formatId_(n));
    saveNextId_(n + 1);
  } finally {
    lock.releaseLock();
  }
  // Rows that missed the trigger earlier (if any) are caught here too.
  backfillArtistIds_();
}

/** Menu item: gives IDs to any rows without one, in sheet order. */
function backfillArtistIds() {
  var n = backfillArtistIds_();
  notify_('Artist IDs given: ' + n);
}

function backfillArtistIds_() {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var sh = getResponsesSheet_();
    var idCol = ensureIdColumn_(sh);
    var last = sh.getLastRow();
    if (last < 2) return 0;
    var tsVals = sh.getRange(2, 1, last - 1, 1).getValues();
    var range = sh.getRange(2, idCol, last - 1, 1);
    var ids = range.getValues();
    var n = nextIdNumber_(ids.map(function (r) { return r[0]; }));
    var assigned = 0;
    for (var i = 0; i < ids.length; i++) {
      var hasAnswer = String(tsVals[i][0]).trim() !== '';
      if (hasAnswer && !String(ids[i][0]).trim()) {
        ids[i][0] = formatId_(n++);
        assigned++;
      }
    }
    if (assigned) { range.setValues(ids); saveNextId_(n); }
    return assigned;
  } finally {
    lock.releaseLock();
  }
}

/* ═════════════════════════ Web API ═════════════════════════ */

function doGet() {
  return json_({ ok: false, error: 'Use POST.' });
}

function doPost(e) {
  var req;
  try {
    req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return json_({ ok: false, error: 'Bad request.' });
  }
  if (!checkToken_(req.token)) return json_({ ok: false, error: 'unauthorized' });
  try {
    switch (req.action) {
      case 'ping': return json_({ ok: true, version: SCRIPT_VERSION });
      case 'getAll': return json_(getAll_());
      case 'updateTracking': return json_(withLock_(function () { return updateTracking_(req); }));
      case 'logContact': return json_(withLock_(function () { return logContact_(req); }));
      case 'saveTemplate': return json_(withLock_(function () { return saveTemplate_(req); }));
      case 'deleteTemplate': return json_(withLock_(function () { return deleteTemplate_(req); }));
      default: return json_({ ok: false, error: 'Unknown action.' });
    }
  } catch (err) {
    // Validation messages are safe to return; they never contain personal data.
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function checkToken_(given) {
  var real = PropertiesService.getScriptProperties().getProperty('API_TOKEN');
  if (!real || typeof given !== 'string' || given.length !== real.length) return false;
  var diff = 0;
  for (var i = 0; i < real.length; i++) diff |= real.charCodeAt(i) ^ given.charCodeAt(i);
  return diff === 0;
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

/* ─────────── Reading ─────────── */

function tz_() { return Session.getScriptTimeZone() || 'Asia/Kolkata'; }

function iso_(v) {
  return v instanceof Date && !isNaN(v) ? v.toISOString() : '';
}

/** Follow-up date as yyyy-mm-dd, whether the cell holds text or a real date. */
function ymd_(v) {
  if (v instanceof Date && !isNaN(v)) return Utilities.formatDate(v, tz_(), 'yyyy-MM-dd');
  var s = String(v || '').trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
}

/** Phone numbers stored as numbers: write all digits (no 9.17E+11). */
function cellText_(v) {
  if (typeof v === 'number') return isFinite(v) && Math.floor(v) === v ? v.toFixed(0) : String(v);
  if (v instanceof Date) return Utilities.formatDate(v, tz_(), 'dd MMM yyyy, HH:mm');
  return String(v == null ? '' : v);
}

function getAll_() {
  backfillArtistIds_(); // self-heal: any row without an ID gets one
  var ss = SpreadsheetApp.getActive();
  var sh = getResponsesSheet_();
  var values = sh.getDataRange().getValues();
  var headers = values.length ? values[0].map(function (h) { return String(h).trim(); }) : [];
  var idCol = headers.indexOf(CONFIG.ID_HEADER);

  var tracking = readTracking_(ss);
  var artists = [];
  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    var id = idCol >= 0 ? String(row[idCol]).trim() : '';
    if (!id) continue;
    var answers = [];
    for (var c = 0; c < headers.length; c++) {
      if (c === idCol || !headers[c]) continue;
      answers.push([headers[c], c === 0 ? iso_(row[c]) : cellText_(row[c])]);
    }
    artists.push({
      id: id,
      timestamp: iso_(row[0]),
      answers: answers,
      tracking: tracking[id] || null
    });
  }

  return {
    ok: true,
    version: SCRIPT_VERSION,
    serverTime: new Date().toISOString(),
    headers: headers.filter(function (h, i) { return i !== idCol; }),
    artists: artists,
    log: readLog_(ss),
    templates: readTemplates_(ss)
  };
}

function readTracking_(ss) {
  var sh = ss.getSheetByName(CONFIG.TRACKING);
  var out = {};
  if (!sh || sh.getLastRow() < 2) return out;
  sh.getRange(2, 1, sh.getLastRow() - 1, TRACKING_HEADERS.length).getValues().forEach(function (r) {
    var id = String(r[0]).trim();
    if (id) out[id] = trackingObj_(r);
  });
  return out;
}

function trackingObj_(r) {
  return {
    status: STATUSES.indexOf(String(r[1])) >= 0 ? String(r[1]) : 'New',
    interest: String(r[2] || ''),
    nextFollowUp: ymd_(r[3]),
    notes: String(r[4] || ''),
    lastContacted: iso_(r[5]),
    followUpCount: Number(r[6]) || 0,
    updatedAt: iso_(r[7])
  };
}

function readLog_(ss) {
  var sh = ss.getSheetByName(CONFIG.LOG);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, LOG_HEADERS.length).getValues()
    .filter(function (r) { return String(r[1]).trim(); })
    .map(logObj_);
}

function logObj_(r) {
  return {
    timestamp: iso_(r[0]), artistId: String(r[1]), channel: String(r[2]),
    template: String(r[3]), summary: String(r[4]), outcome: String(r[5])
  };
}

function readTemplates_(ss) {
  var sh = ss.getSheetByName(CONFIG.TEMPLATES);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 3).getValues()
    .filter(function (r) { return String(r[0]).trim(); })
    .map(function (r) { return { key: String(r[0]), title: String(r[1]), body: String(r[2]) }; });
}

/* ─────────── Validation ─────────── */

function cleanText_(v, max, field) {
  if (v == null) v = '';
  if (typeof v !== 'string') throw new Error(field + ' must be text.');
  // Drop control characters except newline and tab.
  v = v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  if (v.length > max) throw new Error(field + ' is too long (max ' + max + ' characters).');
  return v;
}

/** Stop text like "=IMPORTXML(...)" being run as a spreadsheet formula. */
function safeCell_(v) {
  return typeof v === 'string' && /^[=+\-@]/.test(v) ? "'" + v : v;
}

function oneOf_(v, list, field) {
  if (list.indexOf(v) < 0) throw new Error(field + ' is not valid.');
  return v;
}

function cleanDate_(v, field) {
  if (v == null || v === '') return '';
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Error(field + ' must be a date.');
  var p = v.split('-').map(Number);
  var d = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
  if (d.getUTCMonth() !== p[1] - 1 || p[0] < 2020 || p[0] > 2100) throw new Error(field + ' is not a real date.');
  return v;
}

function requireArtist_(id) {
  if (typeof id !== 'string' || !/^[A-Z]{2,5}-\d{1,8}$/.test(id)) throw new Error('Artist ID is not valid.');
  var sh = getResponsesSheet_();
  var idCol = ensureIdColumn_(sh);
  var found = sh.getLastRow() > 1 && sh.getRange(2, idCol, sh.getLastRow() - 1, 1).getValues()
    .some(function (r) { return String(r[0]).trim() === id; });
  if (!found) throw new Error('Artist not found.');
  return id;
}

/* ─────────── Writing ─────────── */

/** Finds (or creates) the Tracking row for an artist. Returns {sheet, row, values}. */
function trackingRow_(id) {
  var sh = SpreadsheetApp.getActive().getSheetByName(CONFIG.TRACKING);
  if (!sh) throw new Error('Tracking tab missing. Run setup.');
  var last = sh.getLastRow();
  if (last > 1) {
    var ids = sh.getRange(2, 1, last - 1, 1).getValues();
    for (var i = 0; i < ids.length; i++) {
      if (String(ids[i][0]).trim() === id) {
        return { sheet: sh, row: i + 2, values: sh.getRange(i + 2, 1, 1, TRACKING_HEADERS.length).getValues()[0] };
      }
    }
  }
  return { sheet: sh, row: last + 1, values: [id, 'New', '', '', '', '', 0, ''] };
}

function writeTracking_(t) {
  t.sheet.getRange(t.row, 4).setNumberFormat('@');
  t.sheet.getRange(t.row, 1, 1, TRACKING_HEADERS.length).setValues([t.values.map(safeCell_)]);
}

function updateTracking_(req) {
  var id = requireArtist_(req.artistId);
  var status = oneOf_(req.status, STATUSES, 'Status');
  var interest = oneOf_(req.interest || '', INTERESTS, 'Interest');
  var next = cleanDate_(req.nextFollowUp, 'Next follow-up');
  var notes = cleanText_(req.notes, LIMITS.notes, 'Notes');

  var t = trackingRow_(id);
  t.values[1] = status;
  t.values[2] = interest;
  t.values[3] = next;
  t.values[4] = notes;
  t.values[7] = new Date();
  writeTracking_(t);
  return { ok: true, tracking: trackingObj_(t.values) };
}

function logContact_(req) {
  var id = requireArtist_(req.artistId);
  var channel = oneOf_(req.channel, CHANNELS, 'Channel');
  var outcome = oneOf_(req.outcome, OUTCOMES, 'Outcome');
  var template = cleanText_(req.template, LIMITS.template, 'Template');
  var summary = cleanText_(req.summary, LIMITS.summary, 'Summary');
  var next = cleanDate_(req.nextFollowUp, 'Next follow-up');
  var now = new Date();

  var row = [now, id, channel, template, summary, outcome];
  SpreadsheetApp.getActive().getSheetByName(CONFIG.LOG).appendRow(row.map(safeCell_));

  var t = trackingRow_(id);
  var current = STATUSES.indexOf(String(t.values[1])) >= 0 ? String(t.values[1]) : 'New';
  t.values[1] = OUTCOME_STATUS[outcome] || (current === 'New' ? 'Contacted' : current);
  t.values[3] = next;
  t.values[5] = now;
  t.values[6] = (Number(t.values[6]) || 0) + 1;
  t.values[7] = now;
  writeTracking_(t);
  return { ok: true, tracking: trackingObj_(t.values), entry: logObj_(row) };
}

function saveTemplate_(req) {
  var key = req.key;
  if (typeof key !== 'string' || !/^[a-z0-9_]{1,40}$/.test(key)) throw new Error('Template key is not valid.');
  var title = cleanText_(req.title, LIMITS.title, 'Title');
  var body = cleanText_(req.body, LIMITS.body, 'Message');
  if (!title || !body) throw new Error('Title and message are required.');
  var sh = SpreadsheetApp.getActive().getSheetByName(CONFIG.TEMPLATES);
  var last = sh.getLastRow();
  var keys = last > 1 ? sh.getRange(2, 1, last - 1, 1).getValues() : [];
  var row = last + 1;
  for (var i = 0; i < keys.length; i++) if (String(keys[i][0]) === key) { row = i + 2; break; }
  sh.getRange(row, 1, 1, 3).setValues([[key, title, body].map(safeCell_)]);
  return { ok: true, template: { key: key, title: title, body: body } };
}

function deleteTemplate_(req) {
  var sh = SpreadsheetApp.getActive().getSheetByName(CONFIG.TEMPLATES);
  var last = sh.getLastRow();
  if (last < 2) throw new Error('Template not found.');
  var keys = sh.getRange(2, 1, last - 1, 1).getValues();
  for (var i = 0; i < keys.length; i++) {
    if (String(keys[i][0]) === req.key) { sh.deleteRow(i + 2); return { ok: true }; }
  }
  throw new Error('Template not found.');
}

/* ═════════════════════════ Seed templates ═════════════════════════ */

function seedTemplates_(sh) {
  var sign = '\n\nWarm regards,\nHamza Bilal\nHumkalaam with Hamza';
  var rows = [
    ['introduction', 'Introduction',
      'Adaab {{name}} ji,\n\nI am Hamza Bilal, host of "Humkalaam with Hamza", a show of poetry, ' +
      'literature and conversation in Hindi, Urdu and Punjabi, recorded at {{studio}} with The Unmute.' +
      '\n\nThank you for registering with us. I would love to know more about your work and stay in touch.' + sign],
    ['invitation', 'Invitation to the show',
      'Adaab {{name}} ji,\n\nIt would be an honour to have you as a guest on "Humkalaam with Hamza". ' +
      'We would share your poetry and talk about your journey with words, in a relaxed conversation ' +
      'recorded at {{studio}}.\n\nPlease let me know if you would like to join us, and I will share ' +
      'possible recording dates.' + sign],
    ['date_proposal', 'Recording date proposal',
      'Adaab {{name}} ji,\n\nWould {{date}} at {{time}} suit you for our recording at {{studio}}? ' +
      'If another day works better, please suggest a time and I will do my best to arrange it.' + sign],
    ['confirmation', 'Recording confirmation',
      'Adaab {{name}} ji,\n\nThis is to confirm your recording for "Humkalaam with Hamza":\n\n' +
      'Date: {{date}}\nTime: {{time}}\nPlace: {{studio}}\n\nPlease bring the pieces you would like to ' +
      'present. I am looking forward to it.' + sign],
    ['directions', 'Studio directions',
      'Adaab {{name}} ji,\n\nHere is the location of {{studio}}:\n{{studio_location}}\n\n' +
      'Please call or message me on this number if you need any help finding us.' + sign],
    ['reminder', 'Reminder',
      'Adaab {{name}} ji,\n\nA gentle reminder of our recording on {{date}} at {{time}} at {{studio}}. ' +
      'Looking forward to welcoming you.' + sign],
    ['reschedule', 'Reschedule',
      'Adaab {{name}} ji,\n\nI am sorry, but we need to move our recording. Would {{date}} at {{time}} ' +
      'work for you instead? Please let me know what suits you, and thank you for your understanding.' + sign],
    ['thank_you', 'Thank you after recording',
      'Adaab {{name}} ji,\n\nThank you for joining us on "Humkalaam with Hamza". It was a pleasure to ' +
      'hear your work and talk with you. I will let you know as soon as the episode is published.' + sign],
    ['published', 'Episode published',
      'Adaab {{name}} ji,\n\nYour episode of "Humkalaam with Hamza" is now live:\n{{link}}\n\n' +
      'Please share it with your friends and readers. Thank you once again for being part of Humkalaam.' + sign],
    ['community', 'WhatsApp Community invitation',
      'Adaab {{name}} ji,\n\nAs requested in your registration, here is the link to join the Humkalaam ' +
      'WhatsApp Community:\n{{community_link}}\n\nWelcome to the family.' + sign]
  ];
  sh.getRange(2, 1, rows.length, 3).setValues(rows);
}
