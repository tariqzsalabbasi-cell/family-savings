// Small Apps Script stand-in so Code.gs can be tested. All figures here are made up unless a local seed is given.
const fs = require('fs'), vm = require('vm'), path = require('path'), crypto = require('crypto');
class Sheet {
  constructor(rows) { this.c = rows.map((r) => r.slice()); }
  getLastRow() { return this.c.length; }
  getLastColumn() { return Math.max(...this.c.map((r) => r.length)); }
  getRange(r, c, nr = 1, nc = 1) {
    const s = this;
    return {
      getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => (s.c[r - 1 + i] || [])[c - 1 + j] ?? '')),
      setNumberFormats(f) { this.f = f; return this; },
      setValues(v) { v.forEach((row, i) => { const t = s.c[r - 1 + i] = s.c[r - 1 + i] || []; row.forEach((x, j) => { t[c - 1 + j] = x; }); }); },
      setValue(v) { s.c[r - 1][c - 1] = v; }
    };
  }
}
module.exports = function make(seed) {
  const sheets = {}, props = {}; Object.keys(seed).forEach((k) => { sheets[k] = new Sheet(seed[k]); });
  let logged = '';
  const env = {
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: (n) => sheets[n] || null }), flush() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] ?? null, setProperty: (k, v) => { props[k] = String(v); }, deleteProperty: (k) => { delete props[k]; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: { MimeType: { JSON: 1 }, createTextOutput: (t) => ({ t, setMimeType() { return this; } }) },
    Utilities: { getUuid: () => crypto.randomUUID(), DigestAlgorithm: { SHA_256: 1 }, computeDigest: (_, s) => crypto.createHash('sha256').update(s).digest(), base64Encode: (b) => b.toString('base64'), formatDate: (d) => d.toISOString().slice(0, 10) },
    Logger: { log: (m) => { logged = m; } }
  };
  vm.createContext(env); vm.runInContext(fs.readFileSync(path.join(__dirname, '../apps-script/Code.gs'), 'utf8'), env);
  env.setup();
  return { sheets, props, key: logged.split(': ')[1], env, post: (b) => JSON.parse(env.doPost({ postData: { contents: JSON.stringify(b) } }).t) };
};
