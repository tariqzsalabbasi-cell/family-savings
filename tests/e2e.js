// Runs the app in a phone-sized browser against Code.gs. SEED=path uses another data file; SHOTS=dir saves pictures.
const { chromium } = require(process.env.PW || '/opt/npm-tools/node_modules/playwright');
const http = require('http'), fs = require('fs'), path = require('path'), a = require('assert');
const make = require('./gas.js'), g = make(require(process.env.SEED ? path.resolve(process.env.SEED) : './seed.js'));
const ROOT = path.join(__dirname, '..'), SH = process.env.SHOTS, TY = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/json' };
const srv = http.createServer((q, r) => { let p = q.url.split('?')[0]; if (p === '/') p = '/index.html'; const f = path.join(ROOT, p); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TY[path.extname(f)] || 'text/plain' }); fs.createReadStream(f).pipe(r); }).listen(8777);
const URL_ = 'https://script.google.com/macros/s/TEST/exec', errs = [];
(async () => {
  const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  async function phone(o = {}) {
    const c = await br.newContext({ viewport: { width: o.w || 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: o.dark ? 'dark' : 'light', timezoneId: 'Asia/Bahrain', serviceWorkers: 'block' });
    await c.route('https://script.google.com/**', (r) => r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(g.post(JSON.parse(r.request().postData()))) }));
    const p = await c.newPage(); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    await p.clock.setFixedTime(new Date(o.at || '2026-12-28T10:00:00+03:00')); await p.goto('http://localhost:8777/'); return p;
  }
  const pin = async (p, d) => { for (const k of d) await p.click(`[data-k="${k}"]`); };
  const go = (p, t) => p.click(`nav [data-tab=${t}]`);
  const shot = async (p, n, full) => {
    const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); a(over <= 0, n + ' is wider than the screen by ' + over);
    if (SH) { await p.waitForTimeout(260); await p.screenshot({ path: `${SH}/${n}.png`, fullPage: !!full }); }
  };
  const total = (p) => p.textContent('.total');
  async function login(p, who, code, first) {
    await p.fill('[name=url]', code || URL_); if (!code) await p.fill('[name=key]', g.key); await p.click('.btn'); await p.click(`[data-w=${who}]`);
    if (first) { await p.waitForSelector('text=Create your PIN'); await pin(p, '1234'); await p.waitForSelector('text=Enter it once more'); }
    await pin(p, '1234'); await p.waitForSelector('nav');
  }
  const p = await phone(); await shot(p, '01-connect'); await login(p, 'tareq', null, true);
  const before = await total(p); await shot(p, '02-home', true); console.log('home', before);
  // Tareq sees two taps: his own and Zeyad's
  a.equal(await p.locator('[data-do=confirm]').count(), 2);
  await p.click('[data-do=confirm] >> nth=0'); await p.waitForTimeout(700); await p.waitForSelector('text=Confirmed', {timeout:3000}); await p.click('[data-do=confirm] >> nth=0'); await p.waitForFunction(() => !document.querySelector('[data-do=confirm]'));
  const after = await total(p); console.log('after Tareq', after); await shot(p, '03-home-waiting');
  // Faten joins with a connection code
  const f = await phone({ dark: true, w: 375 }); await login(f, 'faten', 'FS1.' + Buffer.from(JSON.stringify([URL_, g.key])).toString('base64'), true);
  a.equal(await f.locator('[data-do=confirm]').count(), 2); await shot(f, '04-faten-dark', true);
  let r = g.post({ key: g.key, person: 'faten', pin: '1234', action: 'save', what: 'deposits', row: { Month: '2026-12', Stream: 'T', Status: 'received', Amount: 5, Date: '2026-12-28' } }); a(!r.ok && /Only Tareq/.test(r.error));
  await go(f, 'dep'); await f.click('[data-do=confirm] >> nth=0'); await f.waitForSelector('text=Confirmed'); await f.click('[data-do=confirm] >> nth=0'); await f.waitForFunction(() => !document.querySelector('[data-do=confirm]')); await shot(f, '05-deposits-dark', true);
  await go(f, 'home'); console.log('after Faten', await total(f));
  // undo and confirm again
  await go(f, 'dep'); await f.click('[data-do=undo] >> nth=0'); await f.click('#un'); await f.waitForSelector('[data-do=confirm]'); await f.click('[data-do=confirm]'); await f.waitForFunction(() => !document.querySelector('[data-do=confirm]'));
  // changed amount, from February and for one month
  await f.click('[data-rate=F]'); await f.fill('[name=a]', '450'); await f.selectOption('[name=m]', '2027-02'); await shot(f, '06-amount'); await f.click('dialog .btn:last-child'); await f.waitForSelector('text=from Feb 2027');
  // fixed deposit by Faten and Tareq
  await p.reload(); await p.waitForSelector('nav'); await go(p, 'inv'); await shot(p, '07-invest', true);
  await p.click('[data-new=fd]'); await p.fill('[name=name_]', 'Beyon fixed deposit'); await p.fill('[name=s]', '2026-12-28'); await p.fill('[name=e]', '2027-06-28'); await p.fill('[name=tareq]', '1,000'); await p.fill('[name=faten]', '500'); await p.fill('[name=rate]', '5'); await shot(p, '08-fd-form'); await p.click('dialog .btn:last-child'); await p.waitForSelector('text=Fixed deposit saved');
  const fd = g.sheets.App_Investments.c.at(-1); a.equal(fd[1], 'fd'); a.equal(fd[8], 1000);
  await p.click('[data-new=tbill]'); await p.fill('[name=s]', '2026-12-28'); await p.fill('[name=e]', '2027-03-28'); await p.fill('[name=zeyad]', '9000'); await p.fill('[name=debit]', '8900'); await p.fill('[name=fee]', '10.143'); await p.waitForSelector('dialog .note'); await shot(p, '09-tbill-form'); await p.click('[data-close]');
  // extra and withdrawal
  await go(p, 'dep'); await p.click('[data-move=extra]'); await p.click('[data-v=zeyad]'); await p.fill('[name=a]', '50.5'); await p.fill('[name=n]', '=Eid gift'); await p.click('dialog .btn:last-child'); await p.waitForSelector('text=Extra deposit saved'); a.equal(g.sheets.App_Moves.c.at(-1)[5], ' =Eid gift');
  await p.click('.pair [data-move=withdrawal]'); await p.fill('[name=a]', '100'); await p.click('dialog .btn:last-child'); await p.waitForSelector('text=Withdrawal saved'); await shot(p, '10-deposits', true);
  await go(p, 'home'); const t1 = await total(p); console.log('after +50.5 -100', t1);
  await go(p, 'dep'); await p.click('.list [data-move=withdrawal]'); await p.click('[data-del]'); await p.click('[data-del]'); await p.waitForSelector('text=Deleted');
  await go(p, 'zak'); await shot(p, '11-zakat', true); a(await p.locator('[data-gprice]').isDisabled()); await go(p, 'kid'); await shot(p, '12-zeyad', true);
  // gifts: cash adds to savings, gifted gold does not touch them, bought gold comes out of them; the sources always add up
  const zey = () => p.evaluate(() => { const v = (t) => Number(t.replace(/[^\d.−-]/g, '').replace('−', '-')); return { total: v(document.querySelector('.total').textContent), cash: v(document.querySelector('.total + p').textContent.split(' in savings')[0]), parts: [...document.querySelectorAll('section:first-of-type .num')].reduce((s, x) => s + v(x.textContent), 0) }; });
  const near = (x, y, m) => a(Math.abs(x - y) < 0.002, `${m}: ${x} vs ${y}`), z0 = await zey(); near(z0.total, z0.parts, 'sources');
  await p.click('[data-gift=""]'); await p.fill('[name=a]', '100'); await p.fill('[name=n]', 'Eid, from grandparents'); await shot(p, '20-gift'); await p.click('dialog .btn:last-child'); await p.waitForSelector('text=Gift saved'); const z1 = await zey(); near(z1.cash, z0.cash + 100, 'cash gift'); near(z1.total, z1.parts, 'sources after gift');
  await p.click('[data-gold=""]'); await p.fill('[name=w]', '5'); await p.fill('[name=c]', '190'); await shot(p, '21-gold-gift'); await p.click('dialog .btn:last-child'); await p.waitForSelector('text=Gold saved'); const z2 = await zey(); near(z2.cash, z1.cash, 'gifted gold leaves cash'); near(z2.total, z1.total + 200, 'gifted gold adds value'); near(z2.total, z2.parts, 'sources after gold gift');
  await p.click('[data-gold=""]'); await p.click('[data-v=buy]'); await p.fill('[name=w]', '2'); await p.fill('[name=c]', '90'); await p.click('dialog .btn:last-child'); await p.waitForFunction(() => !document.querySelector('dialog').open); const z3 = await zey(); near(z3.cash, z2.cash - 90, 'bought gold'); near(z3.total, z3.parts, 'sources after buying'); await shot(p, '22-zeyad', true);
  await p.click('[data-gold=""]'); await p.fill('[name=w]', '3'); await p.fill('[name=d]', '2025-05-01'); await shot(p, '23-gold-blank'); await p.click('dialog .btn:last-child'); await p.waitForFunction(() => !document.querySelector('dialog').open); const z4 = await zey(); near(z4.cash, z3.cash, 'old gift leaves cash'); near(z4.total, z3.total + 120, 'gift without a value'); near(z4.total, z4.parts, 'sources without a value');
  await p.click('.top [data-tab=set]'); await shot(p, '13-settings', true); await go(p, 'home'); await p.click('[data-person=zeyad]'); await shot(p, '14-person');
  const link = g.post({ key: g.key, action: 'linkCode', person: 'tareq', pin: '1234' }).linkKey;
  a(g.post({ action: 'bank', link, accounts: [{ id: 'kanz', name: 'ila Al Kanz', balance: 3062.46, asOf: '2026-12-28 09:10' }, { id: 'zeyad', name: "Zeyad's savings", balance: 1507.5, asOf: '2026-12-28 09:12' }], credits: [{ id: 'credit-x1', bank: 'kanz', amount: 26.06, date: '2026-12-28', from: '30' }, { id: 'credit-x2', bank: 'kanz', amount: 12, date: '2026-12-28', from: '30' }] }).ok);
  await p.click('[data-close]'); await p.reload(); await p.waitForSelector('text=Money arrived'); await shot(p, '30-bank', true);
  await p.click('[data-arrived] >> nth=0'); await shot(p, '31-arrived'); await p.click('[data-as=extra]'); await p.waitForFunction(() => document.querySelectorAll('[data-arrived]').length === 1); a.equal(g.sheets.App_Moves.c.at(-1)[4], 26.06);
  await p.click('[data-arrived]'); await p.click('[data-as=no]'); await p.waitForFunction(() => !document.querySelector('[data-arrived]')); await p.click('[data-person=zeyad]');
  await p.click('[data-close]'); await shot(p, '25-home-owed', true); await p.click('[data-person=tareq]'); a(/Should be in the account now/.test(await p.textContent('dialog'))); await shot(p, '26-tareq'); await p.click('[data-close]');
  await go(p, 'inv'); const had = await p.evaluate(() => Calc.position(S, '2026-12-28', '2026-12-28').all.total); await p.click('[data-debt=""]'); await shot(p, '27-owe-form'); await p.fill('[name=a]', '20'); await p.click('dialog .btn:last-child'); await p.waitForSelector('text=Tareq paid for Faten >> nth=1'); a.equal(await p.evaluate(() => Calc.position(S, '2026-12-28', '2026-12-28').all.total), had);
  await p.click('.list [data-debt] >> nth=2'); await p.click('#paid'); await p.waitForSelector('text=Marked as paid back'); await go(p, 'home'); await p.click('[data-person=zeyad]');
  // remembered for 30 days, then asked again; Lock and Off ask straight away; a reset PIN stops working
  await p.click('[data-close]'); await p.clock.setFixedTime(new Date('2027-01-26T10:00:00+03:00')); await p.reload(); await p.waitForSelector('nav');
  await p.clock.setFixedTime(new Date('2027-01-28T10:00:00+03:00')); await p.reload(); await p.waitForSelector('text=Enter your PIN'); await pin(p, '1234'); await p.waitForSelector('nav');
  await p.click('.top [data-tab=set]'); await p.click('[data-set=lock]'); await p.waitForSelector('text=Enter your PIN'); await p.reload(); await p.waitForSelector('text=Enter your PIN'); await pin(p, '1234'); await p.waitForSelector('nav');
  await p.click('.top [data-tab=set]'); await p.click('[data-set=keep]'); await p.waitForSelector('text=every time'); await p.reload(); await p.waitForSelector('text=Enter your PIN'); await pin(p, '1234'); await p.waitForSelector('nav');
  await p.click('.top [data-tab=set]'); await p.click('[data-set=reset]'); await p.click('#rs'); await p.waitForSelector('text=PIN reset'); await f.reload(); await f.waitForSelector('text=Create your PIN'); await pin(f, '5678'); await f.waitForSelector('text=Enter it once more'); await pin(f, '5678'); await f.waitForSelector('nav');
  // maturity day, then zakat day
  const q = await phone({ at: '2027-01-20T09:00:00+03:00' }); await login(q, 'tareq'); const b2 = await total(q); await go(q, 'inv'); a(/Faten.s share.*2,797\.000.*3,000\.000/s.test(await q.textContent('.pay'))); a(/Zeyad.s share.*997\.000.*1,000\.000/s.test(await q.textContent('.pay'))); await shot(q, '24-payout', true); await q.click('[data-receive]'); await shot(q, '15-receive'); a(!(await q.isChecked('[name=done]'))); await q.check('[name=done]'); await q.click('dialog .btn:last-child'); await q.waitForSelector('text=No differences'); a.equal(g.sheets.App_Debts.c.filter((r) => r[7] === true).length, 3); await go(q, 'home'); console.log('T-bill received', b2, await total(q)); 
  const z = await phone({ at: '2027-06-06T09:00:00+03:00' }); await login(z, 'tareq'); await go(z, 'zak'); await z.click('[data-gprice]'); await z.fill('[name=p]', '50'); await z.click('dialog .btn:last-child'); await z.waitForSelector('text=Fixed for 2027'); await shot(z, '16-zakat-day', true);
  // wrong PINs lock the person out, and the key alone gives nothing
  for (let i = 0; i < 5; i++) r = g.post({ key: g.key, person: 'faten', pin: '0000', action: 'load' }); r = g.post({ key: g.key, person: 'faten', pin: '5678', action: 'load' }); a.equal(r.code, 'WAIT');
  a.equal(g.post({ key: 'x', person: 'tareq', pin: '1234', action: 'load' }).code, 'KEY'); a.equal(g.post({ key: g.key, person: 'tareq', pin: '9', action: 'createPin' }).code, 'HASPIN');
  a.equal(await z.evaluate(() => JSON.stringify(localStorage).includes('start_tareq')), false);
  a.deepEqual(errs, []); console.log('ALL PASSED'); await br.close(); srv.close();
})().catch((e) => { console.log('FAILED', e.message, errs); process.exit(1); });
