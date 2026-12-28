// What Spendly may and may not do, and how arriving money is matched.
const a = require('assert'), make = require('./gas.js'), seed = require('./seed.js'), g = make(seed);
let s = g.post({ key: g.key, action: 'createPin', person: 'tareq', pin: '1234' }); a(s.ok, s.error); a(!s.linkKey);
s = g.post({ key: g.key, action: 'linkCode', person: 'tareq', pin: '1234' }); const link = s.linkKey; a(/^\w{40}$/.test(link));
a.equal(g.post({ key: g.key, action: 'linkCode', person: 'tareq', pin: '1234' }).linkKey, link);
a.equal(g.post({ action: 'bank', link: 'x' }).code, 'LINK'); a.equal(g.post({ action: 'bank' }).code, 'LINK'); a.equal(g.post({ key: link, person: 'tareq', pin: '1234', action: 'load' }).code, 'KEY');
const load = () => g.post({ key: g.key, action: 'load', person: 'tareq', pin: '1234' }), dep = (id) => load().deposits.find((d) => d.ID === id), res = (id) => (load().bankIn.find((b) => b.ID === id) || {}).Result;
const send = (credits, accounts) => { const r = g.post({ action: 'bank', link, credits, accounts }); a(r.ok, r.error); a(!r.settings && !r.deposits); return r; };
const c = (id, bank, amount, date, from) => ({ id: 'credit-' + id, bank, amount, date, from });
let r = send([c('old', 'kanz', 50, '2026-12-01', '1'), c('t', 'kanz', 50, '2026-12-27', '30'), c('fz', 'zeyad', 50, '2026-12-28', '77'), c('tz', 'zeyad', 50, '2026-12-27', '')], [{ id: 'kanz', name: 'ila Al Kanz', balance: 900.5, asOf: '2026-12-27 10:00' }, { id: 'zeyad', name: 'Zeyad', balance: 700, asOf: '2026-12-28 15:55' }, { id: 'savings', name: 'not mine', balance: 1, asOf: '2026-12-28 15:55' }]);
a.deepEqual([r.added, r.confirmed], [3, 3]); a.equal(res('credit-old'), undefined); a.equal(load().bank.length, 2);
a.equal(dep('2026-12|T').Status, 'received'); a.equal(dep('2026-12|T').UpdatedBy, 'bank'); a.equal(dep('2026-12|FZ').Date, '2026-12-28'); a.equal(dep('2026-12|TZ').Status, 'received'); a(!dep('2026-12|F'));
a.equal(send([c('t', 'kanz', 50, '2026-12-27', '30')]).added, 0);                                    // sent twice, counted once
send([c('t2', 'kanz', 50, '2026-12-29', '30')]); a.equal(res('credit-t2'), 'check');                  // a second one in the same month is asked about
send([c('odd', 'kanz', 75, '2026-12-29', '30'), c('who', 'zeyad', 50, '2026-12-29', '12')]); a.equal(res('credit-odd'), 'check'); a.equal(res('credit-who'), 'check');
send([c('early', 'kanz', 50, '2027-01-03', '30')]); a.equal(res('credit-early'), 'counted 2027-01|T'); // December is taken, so it is January's
g.post({ key: g.key, person: 'tareq', pin: '1234', action: 'save', what: 'deposits', row: { Month: '2027-02', Stream: 'T', Status: 'received', Amount: 50, Date: '2027-02-27' } });
send([c('feb', 'kanz', 50, '2027-02-27', '30')]); a.equal(res('credit-feb'), 'counted 2027-02|T'); a.equal(load().deposits.filter((d) => d.ID === '2027-02|T').length, 1); a.equal(dep('2027-02|T').UpdatedBy, 'tareq');
send([c('late', 'zeyad', 50, '2027-02-05', '77')]); a.equal(res('credit-late'), 'counted 2027-01|FZ');  // January was still open
send([], [{ id: 'kanz', name: 'ila Al Kanz', balance: 1, asOf: '2026-12-01 10:00' }]); a.equal(load().bank.find((b) => b.ID === 'kanz').Balance, 900.5); // older balance is ignored
a(!g.post({ key: g.key, person: 'tareq', pin: '1234', action: 'save', what: 'bank', row: { ID: 'kanz', Balance: 5 } }).ok);
a(g.post({ key: g.key, person: 'tareq', pin: '1234', action: 'save', what: 'bankIn', row: { ID: 'credit-odd', Result: 'ignored' } }).ok); a.equal(res('credit-odd'), 'ignored'); a.equal(load().bankIn.find((b) => b.ID === 'credit-odd').Amount, 75);
console.log('BANK PASSED');
