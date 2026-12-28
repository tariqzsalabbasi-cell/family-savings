/**
 * Family Savings: data API for the app.
 * Lives inside the Family Savings Tracker sheet (Extensions > Apps Script).
 *
 * @OnlyCurrentDoc
 *
 *  - Every request needs the app key AND the person's PIN. Five wrong PINs lock that person for 15 minutes.
 *  - Only the App_ tabs are written to. The other tabs are never changed.
 *  - Rows are never removed; a deleted item is only marked as deleted.
 *  - Each person can only confirm their own monthly deposits.
 *  - Spendly has its own key. It can only report account balances and money that arrived, and never reads anything.
 */
var PEOPLE = ['tareq', 'faten'];
var PAYER = { T: 'tareq', TZ: 'tareq', F: 'faten', FZ: 'faten' };
var STAMP = ['UpdatedBy', 'UpdatedAt'];
var TABS = {
  rates: { tab: 'App_Rates', key: 'ID', num: ['Amount'], bool: ['Once'], month: ['Month'], text: ['ID', 'Stream'] },
  deposits: { tab: 'App_Deposits', key: 'ID', num: ['Amount'], date: ['Date'], month: ['Month'], text: ['ID', 'Stream', 'Status'] },
  investments: { tab: 'App_Investments', key: 'ID', num: ['Debit', 'Fee', 'Tareq', 'Faten', 'Zeyad', 'Rate', 'Expected', 'Profit'], bool: ['StartApprox', 'Deleted'], date: ['Start', 'Maturity', 'Received'], text: ['ID', 'Kind', 'Name'] },
  moves: { tab: 'App_Moves', key: 'ID', num: ['Amount'], bool: ['Deleted'], date: ['Date'], text: ['ID', 'Owner', 'Type', 'Note'] },
  gold: { tab: 'App_Gold', key: 'ID', num: ['Cost', 'Weight'], bool: ['Deleted'], date: ['Date'], text: ['ID'] },
  zakatGold: { tab: 'App_ZakatGold', key: 'Year', num: ['Price'], text: ['Year'] },
  debts: { tab: 'App_Debts', key: 'ID', num: ['Amount'], bool: ['Settled', 'Deleted'], date: ['Date'], text: ['ID', 'From', 'To', 'Note', 'Investment'] },
  bank: { tab: 'App_Bank', num: ['Balance'], text: ['ID', 'Owner', 'Name', 'AsOf'] },
  bankIn: { tab: 'App_BankIn', key: 'ID', num: ['Amount'], date: ['Date'], text: ['ID', 'Bank', 'Owner', 'Source', 'Result'] },
  history: { tab: 'App_History', num: ['In', 'Out'], text: ['Owner', 'Kind', 'Label'] }
};
/* Which accounts each person's Spendly may report, and whose savings they hold. */
var BANKS = { tareq: { kanz: 'tareq', zeyad: 'zeyad' }, faten: { savings: 'faten' } };
var SETTINGS = { start_tareq: 'num', start_faten: 'num', start_zeyad: 'num' };

/* ---------- run this once from the editor ---------- */
function setup() {
  var p = PropertiesService.getScriptProperties(), key = p.getProperty('KEY');
  if (!key) { key = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').slice(0, 40); p.setProperty('KEY', key); }
  load_();
  Logger.log('YOUR APP KEY (copy this into the app): ' + key);
}
/** Only if both of you forget your PINs: run this from the editor. */
function clearPins() {
  var p = PropertiesService.getScriptProperties();
  PEOPLE.forEach(function (w) { p.deleteProperty('PIN_' + w); p.deleteProperty('BAD_' + w); });
}

function doGet() { return json_({ ok: false, error: 'Open the Family Savings app instead.' }); }
function doPost(e) {
  var lock;
  try {
    var q = JSON.parse(e.postData.contents), p = PropertiesService.getScriptProperties(), key = p.getProperty('KEY');
    if (q.action === 'bank') {
      var who = PEOPLE.filter(function (w) { var k = p.getProperty('LINK_' + w); return k && k === String(q.link); })[0];
      if (!who) return json_({ ok: false, code: 'LINK', error: 'Link Spendly again from the Savings app.' });
      lock = LockService.getScriptLock(); lock.waitLock(20000);
      return json_(bank_(who, q));
    }
    if (!key || String(q.key) !== key) return json_({ ok: false, code: 'KEY', error: 'The app key is not right.' });
    lock = LockService.getScriptLock(); lock.waitLock(20000);
    if (q.action === 'hello') return json_({ ok: true, hasPin: { tareq: !!p.getProperty('PIN_tareq'), faten: !!p.getProperty('PIN_faten') } });
    if (PEOPLE.indexOf(q.person) < 0) return json_({ ok: false, error: 'Choose who you are.' });
    if (q.action === 'createPin') {
      if (p.getProperty('PIN_' + q.person)) return json_({ ok: false, code: 'HASPIN', error: 'A PIN already exists.' });
      savePin_(p, q.person, q.pin);
    } else {
      var no = checkPin_(p, q.person, q.pin); if (no) return json_(no);
    }
    if (q.action === 'changePin') savePin_(p, q.person, q.newPin);
    else if (q.action === 'resetOther') { var other = q.person === 'tareq' ? 'faten' : 'tareq'; p.deleteProperty('PIN_' + other); p.deleteProperty('BAD_' + other); }
    else if (q.action === 'save') { save_(q.person, q.what, q.row || {}); SpreadsheetApp.flush(); }
    else if (q.action !== 'load' && q.action !== 'createPin' && q.action !== 'linkCode') throw new Error('Unknown request');
    var s = load_(); s.ok = true;
    if (q.action === 'linkCode') {
      s.linkKey = p.getProperty('LINK_' + q.person);
      if (!s.linkKey) { s.linkKey = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').slice(0, 40); p.setProperty('LINK_' + q.person, s.linkKey); }
    }
    return json_(s);
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  } finally { if (lock) lock.releaseLock(); }
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/* ---------- PINs ---------- */
function hash_(person, pin, salt) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + '|' + person + '|' + pin));
}
function savePin_(p, person, pin) {
  if (!/^\d{4}$/.test(String(pin || ''))) throw new Error('The PIN must be 4 digits.');
  var salt = Utilities.getUuid(); p.setProperty('PIN_' + person, salt + ' ' + hash_(person, pin, salt)); p.deleteProperty('BAD_' + person);
}
function checkPin_(p, person, pin) {
  var saved = p.getProperty('PIN_' + person); if (!saved) return { ok: false, code: 'NOPIN', error: 'Create a PIN first.' };
  var bad = JSON.parse(p.getProperty('BAD_' + person) || '{"n":0,"until":0}'), now = Date.now();
  if (bad.until > now) return { ok: false, code: 'WAIT', error: 'Too many wrong PINs. Try again in ' + Math.ceil((bad.until - now) / 60000) + ' min.' };
  var x = saved.split(' ');
  if (hash_(person, String(pin), x[0]) === x[1]) { if (bad.n) p.deleteProperty('BAD_' + person); return null; }
  bad.n++; bad.until = 0; if (bad.n >= 5) { bad.n = 0; bad.until = now + 15 * 60000; }
  p.setProperty('BAD_' + person, JSON.stringify(bad));
  return { ok: false, code: 'PIN', error: bad.until ? 'Too many wrong PINs. Try again in 15 min.' : 'Wrong PIN.' };
}

/* ---------- reading ---------- */
function sheet_(name) { var s = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name); if (!s) throw new Error('Missing tab: ' + name); return s; }
function grid_(name) {
  var sh = sheet_(name), v = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getValues();
  return { sh: sh, head: v[0].map(String), rows: v.slice(1) };
}
function has_(list, x) { return !!list && list.indexOf(x) >= 0; }
function clean_(d, col, v) {
  if (has_(d.num, col)) return v === '' || v === null || isNaN(Number(v)) ? '' : Number(v);
  if (has_(d.bool, col)) return v === true || String(v).toUpperCase() === 'TRUE';
  if (Object.prototype.toString.call(v) === '[object Date]') return Utilities.formatDate(v, 'Asia/Bahrain', has_(d.month, col) ? 'yyyy-MM' : 'yyyy-MM-dd');
  return String(v === null || v === undefined ? '' : v);
}
function load_() {
  var out = { settings: {} };
  var st = grid_('App_Settings');
  st.rows.forEach(function (r) {
    if (!r[0]) return;
    if (r[0] === 'gold_price') { out.goldPrice = typeof r[1] === 'number' && r[1] > 0 ? r[1] : null; return; }
    out.settings[r[0]] = Object.prototype.toString.call(r[1]) === '[object Date]' ? Utilities.formatDate(r[1], 'Asia/Bahrain', r[0] === 'start_month' ? 'yyyy-MM' : 'yyyy-MM-dd') : r[1];
  });
  Object.keys(TABS).forEach(function (k) {
    var d = TABS[k], g = grid_(d.tab);
    out[k] = g.rows.filter(function (r) { return r[0] !== ''; }).map(function (r) {
      var o = {}; g.head.forEach(function (h, i) { if (h && h !== 'UpdatedAt') o[h] = clean_(d, h, r[i]); }); return o;
    });
  });
  return out;
}

/* ---------- what Spendly reports ---------- */
function rate_(rates, stream, m) {
  var mine = rates.filter(function (r) { return r.Stream === stream; });
  var once = mine.filter(function (r) { return r.Once && r.Month === m; })[0]; if (once) return Number(once.Amount) || 0;
  var on = mine.filter(function (r) { return !r.Once && r.Month <= m; }).sort(function (a, b) { return a.Month < b.Month ? 1 : -1; })[0];
  return on ? Number(on.Amount) || 0 : 0;
}
function bank_(who, q) {
  var s = load_(), mine = BANKS[who], added = 0, confirmed = 0;
  (q.accounts || []).slice(0, 5).forEach(function (a) {
    if (!mine[a.id] || !isFinite(Number(a.balance)) || !/^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(a.asOf)) return;
    var old = s.bank.filter(function (b) { return b.ID === a.id; })[0]; if (old && old.AsOf > a.asOf) return;
    put_({ tab: TABS.bank.tab, key: 'ID', num: TABS.bank.num, text: TABS.bank.text }, { ID: a.id, Owner: mine[a.id], Name: safe_(a.name), Balance: Number(a.balance), AsOf: a.asOf }, who);
  });
  var from = String(s.settings.bank_from || '9999-99-99');
  (q.credits || []).slice(0, 200).sort(function (a, b) { return a.date < b.date ? -1 : 1; }).forEach(function (c) {
    var amount = Number(c.amount);
    if (!mine[c.bank] || !/^[\w-]{6,80}$/.test(c.id) || !(amount > 0) || !/^\d{4}-\d\d-\d\d$/.test(c.date) || c.date < from) return;
    if (s.bankIn.some(function (b) { return b.ID === c.id; })) return;
    var src = !c.from ? 'own' : String(c.from) === String(s.settings.bank_faten) ? 'faten' : 'other';
    var stream = c.bank === 'kanz' ? 'T' : c.bank === 'savings' ? 'F' : src === 'faten' ? 'FZ' : src === 'own' ? 'TZ' : null;
    var row = { ID: c.id, Bank: c.bank, Owner: mine[c.bank], Amount: amount, Date: c.date, Source: src, Result: stream ? match_(s, stream, amount, c.date) : '' };
    if (row.Result) confirmed++; else row.Result = 'check';
    put_(TABS.bankIn, row, who); s.bankIn.push(row); added++;
  });
  return { ok: true, added: added, confirmed: confirmed };
}
/* The month a deposit belongs to: up to the 10th it can still be last month's. Each month takes one deposit. */
function match_(s, stream, amount, date) {
  var m = date.slice(0, 7), prev = Number(m.slice(5)) === 1 ? (Number(m.slice(0, 4)) - 1) + '-12' : m.slice(0, 5) + ('0' + (Number(m.slice(5)) - 1)).slice(-2);
  var list = Number(date.slice(8)) <= 10 ? [prev, m] : [m];
  for (var i = 0; i < list.length; i++) {
    var id = list[i] + '|' + stream, tag = 'counted ' + id;
    if (list[i] < s.settings.start_month || Math.abs(rate_(s.rates, stream, list[i]) - amount) > 0.0005) continue;
    if (s.bankIn.some(function (b) { return b.Result === tag; })) continue;
    var d = s.deposits.filter(function (x) { return x.ID === id; })[0];
    if (d && d.Status === 'skipped') continue;
    if (!d || !d.Status) {
      var row = { ID: id, Month: list[i], Stream: stream, Status: 'received', Amount: amount, Date: date };
      put_(TABS.deposits, row, 'bank'); if (d) d.Status = 'received'; else s.deposits.push(row);
    }
    return tag;
  }
  return '';
}

/* ---------- writing ---------- */
function safe_(v) { v = String(v === null || v === undefined ? '' : v).slice(0, 120); return /^[=+\-@']/.test(v) ? ' ' + v : v; }
function check_(what, d, row) {
  var o = {};
  Object.keys(row).forEach(function (c) {
    var v = row[c];
    if (has_(d.num, c)) { if (v === '' || v === null) { o[c] = ''; return; } v = Number(v); if (!isFinite(v) || v < 0 || v > 1e8) throw new Error('Check the amount in ' + c); o[c] = v; }
    else if (has_(d.bool, c)) o[c] = v === true;
    else if (has_(d.date, c)) { if (v && !/^\d{4}-\d\d-\d\d$/.test(v)) throw new Error('Check the date'); o[c] = v || ''; }
    else if (has_(d.month, c)) { if (!/^\d{4}-\d\d$/.test(v)) throw new Error('Check the month'); o[c] = v; }
    else if (has_(d.text, c)) o[c] = safe_(v);
  });
  return o;
}
function save_(person, what, row) {
  if (what === 'settings') return saveSettings_(row);
  var d = TABS[what]; if (!d || !d.key) throw new Error('Cannot save that');
  var o = check_(what, d, row);
  if (what === 'deposits' || what === 'rates') { if (!PAYER[o.Stream]) throw new Error('Unknown deposit'); }
  if (what === 'deposits') {
    if (PAYER[o.Stream] !== person) throw new Error('Only ' + (PAYER[o.Stream] === 'tareq' ? 'Tareq' : 'Faten') + ' can confirm this deposit.');
    if (['received', 'skipped', ''].indexOf(o.Status) < 0) throw new Error('Unknown status');
    o.ID = o.Month + '|' + o.Stream;
  }
  if (!o[d.key]) throw new Error('Missing ID');
  if (what === 'moves' && (['tareq', 'faten', 'zeyad'].indexOf(o.Owner) < 0 || ['extra', 'withdrawal'].indexOf(o.Type) < 0)) throw new Error('Choose a person');
  if (what === 'debts' && (['tareq', 'faten', 'zeyad'].indexOf(o.From) < 0 || ['tareq', 'faten', 'zeyad'].indexOf(o.To) < 0 || o.From === o.To)) throw new Error('Choose two different people');
  if (what === 'investments' && ['tbill', 'fd'].indexOf(o.Kind) < 0) throw new Error('Choose T-bill or fixed deposit');
  if (what === 'bankIn' && (['ignored', 'added'].indexOf(o.Result) < 0 && !/^counted /.test(o.Result))) throw new Error('Unknown result');
  put_(d, o, person);
}
function put_(d, o, person) {
  o.UpdatedBy = person; o.UpdatedAt = new Date().toISOString();
  var g = grid_(d.tab), k = g.head.indexOf(d.key), at = -1;
  g.rows.forEach(function (r, i) { if (String(r[k]) === String(o[d.key])) at = i; });
  var vals = g.head.map(function (h, i) { return h in o ? o[h] : (at >= 0 ? clean_(d, h, g.rows[at][i]) : (has_(d.bool, h) ? false : '')); });
  var range = g.sh.getRange((at >= 0 ? at : g.rows.length) + 2, 1, 1, g.head.length);
  range.setNumberFormats([g.head.map(function (h) { return has_(d.num, h) ? '#,##0.000' : has_(d.bool, h) ? 'General' : '@'; })]);
  range.setValues([vals]);
}
function saveSettings_(row) {
  var g = grid_('App_Settings');
  Object.keys(row).forEach(function (k) {
    if (!SETTINGS[k]) throw new Error('Cannot change ' + k);
    var v = Number(row[k]); if (!isFinite(v) || v < 0 || row[k] === '') throw new Error('Check the starting balance');
    g.rows.forEach(function (r, i) { if (r[0] === k) g.sh.getRange(i + 2, 2).setValue(v); });
  });
}
