/* Family Savings: screens. Figures are only kept in memory while the app is unlocked. */
const C = window.Calc, $ = (q, r = document) => r.querySelector(q), $$ = (q, r = document) => [...r.querySelectorAll(q)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = { get(k) { try { return JSON.parse(localStorage.getItem('fs_' + k)); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem('fs_' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } }, del(k) { try { localStorage.removeItem('fs_' + k); } catch (e) { /* private mode */ } } };
const NAME = { tareq: 'Tareq', faten: 'Faten', zeyad: 'Zeyad' }, MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ic = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const I = { home: ic('<path d="M5 20V12M12 20V4M19 20v-6M3 20h18"/>'), dep: ic('<path d="M12 4v11m-5-5 5 5 5-5M4 20h16"/>'), inv: ic('<path d="M4 9h16M6 9v8m4-8v8m4-8v8m4-8v8M3 20h18M12 3 4 8h16z"/>'), zak: ic('<path d="M19 14.5A8 8 0 1 1 9.5 5a6.500 6.500 0 0 0 9.500 9.500z"/>'), kid: ic('<circle cx="12" cy="8" r="4"/><path d="M5 20c.6-4 3.400-6 7-6s6.400 2 7 6"/>'), gear: ic('<path d="M4 7h9m5 0h2M4 17h2m5 0h9"/><circle cx="15.500" cy="7" r="2.500"/><circle cx="8.500" cy="17" r="2.500"/>'), ok: ic('<path d="m5 12.500 4.500 4.500L19 7.500"/>'), go: ic('<path d="M4 12h15m-6-6 6 6-6 6"/>'), del: ic('<path d="M9 5h11v14H9l-6-7zM12 9.500l5 5m0-5-5 5"/>') };
const app = $('#app'), dlg = $('#sheet');
let conn = store.get('conn'), me = store.get('me'), pin = '', S = null, tab = 'home', busy = false, fc = null, zy = null, hidAt = 0;

/* ---------- small helpers ---------- */
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const bd = (v) => { const x = Math.round((Number(v) || 0) * 1000) / 1000; return (x < 0 ? '−' : '') + Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 }); };
const plus = (v) => (Math.round(v * 1000) > 0 ? '+' : '') + bd(v);
const day = (d) => d ? +d.slice(8, 10) + ' ' + MON[+d.slice(5, 7) - 1] + ' ' + d.slice(0, 4) : 'not set';
const mon = (m) => MON[+m.slice(5, 7) - 1] + ' ' + m.slice(0, 4);
const pct = (v) => (v * 100).toFixed(2) + '%';
const uid = (p) => p + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
/* Accepts 1,250.500 and 1250,5 and Arabic digits. Returns '' when empty and NaN when it is not an amount. */
function num(v) {
  v = String(v ?? '').replace(/[٠-٩]/g, (c) => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/٫/g, '.').replace(/[\s٬]/g, '');
  if (v === '') return '';
  if (v.includes('.') || /^[1-9]\d{0,2}(,\d{3})+$/.test(v)) v = v.replace(/,/g, ''); else v = v.replace(',', '.');
  return /^\d*\.?\d+$|^\d+\.$/.test(v) ? Number(v) : NaN;
}
let tt; function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3200); }

/* ---------- talking to the sheet ---------- */
async function api(action, extra) {
  let r;
  try { r = await fetch(conn.url, { method: 'POST', body: JSON.stringify({ key: conn.key, person: me, pin, action, ...extra }) }); }
  catch (e) { throw new Error('No connection to the sheet. Check your internet and try again.'); }
  let j; try { j = await r.json(); } catch (e) { throw new Error('The sheet did not answer properly. Check the web app link.'); }
  if (!j.ok) { const e = new Error(j.error || 'Something went wrong'); e.code = j.code; throw e; }
  return j;
}
async function run(fn) {
  if (busy) return false; busy = true; document.body.classList.add('busy');
  try { return await fn(); } finally { busy = false; document.body.classList.remove('busy'); }
}
async function save(what, row, msg) {
  return run(async () => { S = await api('save', { what, row }); if (dlg.open) dlg.close(); draw(); if (msg) toast(msg); return true; });
}
const trySave = (...a) => save(...a).catch((e) => { toast(e.message); return false; });

/* ---------- remember this phone: skips the PIN for 30 days after it was last entered ---------- */
const KEEP = 30 * 864e5;
const keepOn = () => store.get('keep') !== false;
const remember = () => { if (keepOn()) store.set('open', { who: me, pin, until: Date.now() + KEEP }); else store.del('open'); };
const forget = () => store.del('open');
function remembered() { const o = store.get('open'); if (keepOn() && o && o.who === me && o.until > Date.now()) return o; if (o) forget(); return null; }
async function start() {
  const o = remembered(); if (!o) return gatePin();
  S = null; pin = o.pin; if (dlg.open) dlg.close();
  app.innerHTML = `<div class="gate"><h1>Hello, ${NAME[me]}</h1><p class="soft" role="status">Opening your savings…</p></div>`;
  try { await run(async () => { S = await api('load'); }); tab = 'home'; draw(); }
  catch (e) {
    if (e.code === 'KEY') { forget(); store.del('conn'); conn = null; return gateConnect(e.message); }
    if (e.code) { forget(); return gatePin(); }
    stuck(e.message, start);
  }
}
function stuck(msg, again) { app.innerHTML = `<div class="gate"><h1>Can’t open your savings yet</h1><p class="soft">${esc(msg)}</p><button class="btn wide" id="again" style="margin-top:20px">Try again</button></div>`; $('#again').onclick = () => again(); }

/* ---------- first use and PIN ---------- */
function gateConnect(err) {
  app.innerHTML = `<div class="gate"><img class="logo" src="icons/icon-192.png" alt=""><h1>Connect to your savings sheet</h1><p class="soft">You only do this once on each phone.</p>
    <form id="f"><label>Web app link<input name="url" autocomplete="off" autocapitalize="off" placeholder="https://script.google.com/…/exec"></label><label>App key<input name="key" autocomplete="off" autocapitalize="off"></label>
    <p class="soft small" style="margin-top:12px">Been sent a connection code? Paste it into the first box and leave the key empty.</p><p class="err">${esc(err || '')}</p><button class="btn wide" style="margin-top:14px">Connect</button></form></div>`;
  $('#f').onsubmit = (e) => {
    e.preventDefault(); let url = e.target.url.value.trim(), key = e.target.key.value.trim();
    if (url.startsWith('FS1.')) try { [url, key] = JSON.parse(atob(url.slice(4))); } catch (x) { $('.err').textContent = 'That code is incomplete. Copy it again.'; return; }
    if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(url)) { $('.err').textContent = 'The link should start with https://script.google.com and end with /exec.'; return; }
    if (!key) { $('.err').textContent = 'Enter the app key.'; return; }
    conn = { url, key }; run(() => api('hello')).then(() => { store.set('conn', conn); gateWho(); }).catch((x) => { conn = null; $('.err').textContent = x.message; });
  };
}
function gateWho() {
  app.innerHTML = `<div class="gate"><img class="logo" src="icons/icon-192.png" alt=""><h1>Who is using this phone?</h1><div class="who"><button class="tareq" data-w="tareq">Tareq</button><button class="faten" data-w="faten">Faten</button></div></div>`;
  $$('[data-w]').forEach((b) => { b.onclick = () => { me = b.dataset.w; store.set('me', me); forget(); gatePin(); }; });
}
async function gatePin() {
  S = null; pin = ''; if (dlg.open) dlg.close();
  let make = false, first = '';
  const paint = (title, note, bad) => {
    app.innerHTML = `<div class="gate"><h1>${title}</h1><p class="soft">${note}</p><div class="dots" aria-hidden="true"><i></i><i></i><i></i><i></i></div><p class="msg ${bad ? 'bad' : 'soft'}" role="status">${esc(bad || '')}</p>
      <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => `<button data-k="${k}">${k}</button>`).join('')}<button class="bare" data-k="who">Not ${NAME[me]}?</button><button data-k="0">0</button><button class="bare" data-k="del" aria-label="Delete">${I.del}</button></div></div>`;
    $$('[data-k]').forEach((b) => { b.onclick = () => key(b.dataset.k); });
  };
  const ask = (bad) => { pin = ''; if (make) paint(first ? 'Enter it once more' : 'Create your PIN', first ? 'So we know it’s right.' : `Choose any four digits, ${NAME[me]}. You’ll use them to open the app.`, bad); else paint(`Hello, ${NAME[me]}`, 'Enter your PIN.', bad); };
  const key = async (k) => {
    if (busy) return; if (k === 'who') return gateWho();
    if (k === 'del') pin = pin.slice(0, -1); else if (pin.length < 4) pin += k;
    $$('.dots i').forEach((d, i) => d.classList.toggle('on', i < pin.length));
    if (pin.length < 4) return;
    if (make && !first) { first = pin; return ask(); }
    if (make && first !== pin) { first = ''; return ask('The two PINs were different. Start again.'); }
    $('.msg').className = 'msg soft'; $('.msg').textContent = 'Opening…';
    try { await run(async () => { S = await api(make ? 'createPin' : 'load'); }); remember(); tab = 'home'; draw(); }
    catch (e) { if (e.code === 'NOPIN') { make = true; first = ''; } if (e.code === 'HASPIN') { make = false; first = ''; } if (e.code === 'KEY') { store.del('conn'); conn = null; return gateConnect(e.message); } if (make) first = ''; ask(e.code === 'NOPIN' ? '' : e.message); }
  };
  gatePin.key = () => {};
  app.innerHTML = `<div class="gate"><h1>Hello, ${NAME[me]}</h1><p class="soft" role="status">Checking your account…</p></div>`;
  try { const h = await api('hello'); make = !h.hasPin[me]; gatePin.key = key; ask(); }
  catch (e) {
    if (e.code === 'KEY') { store.del('conn'); conn = null; return gateConnect(e.message); }
    stuck(e.message, gatePin);
  }
}
document.addEventListener('keydown', (e) => { if (!S && $('.pad')) { if (/^\d$/.test(e.key)) gatePin.key(e.key); if (e.key === 'Backspace') gatePin.key('del'); } });

/* ---------- screens ---------- */
const TABS = [['home', 'Home', I.home], ['dep', 'Deposits', I.dep], ['inv', 'Invested', I.inv], ['zak', 'Zakat', I.zak], ['kid', 'Zeyad', I.kid]];
function draw() {
  if (!S) return; const T = today(), y = scrollY, same = draw.last === tab; draw.last = tab;
  app.innerHTML = `<main>${{ home, dep, inv, zak, kid, set }[tab](T)}</main><nav aria-label="Main">${TABS.map(([k, n, i]) => `<button data-tab="${k}" ${k === tab ? 'aria-current="page"' : ''}>${i}${n}</button>`).join('')}</nav>`;
  scrollTo(0, same ? y : 0);
}
const top_ = (t) => `<div class="top"><h1>${t}</h1><button class="icon" data-tab="set" aria-label="Settings">${I.gear}</button></div>`;

function pending(T) { const out = []; C.months(S.settings.start_month, T.slice(0, 7)).forEach((m) => C.STREAMS.forEach((st) => { const d = C.deposit(S, m, st.id); if (d.status === 'waiting' && d.amount > 0) out.push({ m, st, d }); })); return out; }
const toWhom = (st) => st.owner === st.payer ? 'own savings' : 'Zeyad';
function depRow(m, st, T) {
  const d = C.deposit(S, m, st.id), mine = st.payer === me, act = `data-m="${m}" data-s="${st.id}"`;
  const right = d.status === 'received' ? (mine ? `<button class="tick" data-do="undo" ${act} aria-label="Deposited. Tap to change">${I.ok}Done</button>` : `<span class="tick">${I.ok}Done</span>`)
    : d.status === 'skipped' ? (mine ? `<button class="link" data-do="undo" ${act}>Skipped</button>` : '<span class="soft">Skipped</span>')
      : mine ? `<button class="btn slim" data-do="confirm" ${act}>Confirm</button>` : '<span class="soft small">Waiting</span>';
  const auto = (S.deposits.find((x) => x.Month === m && x.Stream === st.id) || {}).UpdatedBy === 'bank' && d.status === 'received';
  return `<div class="${st.owner}"><span class="dot"></span><div class="g">${NAME[st.payer]} to ${toWhom(st)}<span class="small soft">${bd(d.amount)}${auto ? ', seen in the bank' : ''}</span></div>${right}</div>`;
}
const debtRow = (d) => `<button class="${d.From}" data-debt="${esc(d.ID)}"><span class="dot"></span><div class="g">${NAME[d.To]} paid for ${NAME[d.From]}<span class="small soft">${esc(d.Note || day(d.Date))}</span></div><span class="num">${bd(d.Amount)}</span></button>`;
function payoutBox(i) {
  const p = C.payout(S, i); if (!p) return '';
  return `<div class="pay"><b>When it pays out</b>${p.rows.map((r) => `<div><span>${NAME[r.o]}’s share${r.off ? `<span class="small soft">${bd(Math.max(0, r.send))} if you take off the difference</span>` : ''}</span><b class="num">${bd(r.share)}</b></div>`).join('')}</div>`;
}
const stamp = (t) => (t.slice(0, 10) === today() ? 'today' : day(t).replace(/ \d{4}$/, '')) + ' ' + t.slice(11);
const CLOSE = 0.1; // small rounding is not worth a warning
const diffText = (r) => (Math.abs(r.diff) <= CLOSE ? '<span class="small good">Matches the app</span>' : `<span class="small soft">${bd(Math.abs(r.diff))} ${r.diff > 0 ? 'more' : 'less'} than the app</span>`);
function bankBox(T) {
  const R = C.bankCheck(S, T); if (!R.length) return '';
  return `<section><h2>In the bank</h2><div class="list">${R.map((r) => `<button class="${r.o}" data-person="${r.o}"><span class="dot"></span><div class="g">${esc(r.list.map((b) => b.Name).join(' and '))}<span class="small soft">${stamp(r.list.map((b) => b.AsOf).sort()[0])}</span></div><div class="num">${bd(r.bank)}${diffText(r)}</div></button>`).join('')}</div></section>`;
}
const arrived = () => (S.bankIn || []).filter((b) => b.Result === 'check');
const arrivedBox = () => (arrived().length ? `<section class="panel"><h2 class="h">Money arrived</h2><div class="list">${arrived().map((b) => `<div class="${b.Owner}"><span class="dot"></span><div class="g">${bd(b.Amount)}<span class="small soft">${esc(bankName(b))}, ${day(b.Date)}</span></div><button class="btn slim" data-arrived="${esc(b.ID)}">What is it?</button></div>`).join('')}</div></section>` : '');
const bankName = (b) => ((S.bank || []).find((x) => x.ID === b.Bank) || { Name: NAME[b.Owner] }).Name;
function home(T) {
  const p = C.position(S, T, T), max = Math.max(...C.OWNERS.map((o) => p[o].total), 1), H = 144, m = T.slice(0, 7);
  const wait = pending(T), mine = wait.filter((x) => x.st.payer === me), other = wait.filter((x) => x.st.payer !== me);
  const act = C.live(S.investments).filter((i) => !i.Received).sort((a, b) => (a.Maturity < b.Maturity ? -1 : 1)), nx = act[0], z = C.zakat(S, zakDate(T), T), w = bd(p.all.total).split('.');
  fc = fc && fc > m ? fc : C.addMonths(m, 6); const f = C.position(S, C.monthEnd(fc), T);
  return `${top_('Family savings')}<p class="total">${w[0]}<small>.${w[1]} BHD</small></p><p class="soft">${bd(p.all.cash)} in cash, ${bd(p.all.invested)} invested</p>
  <div class="stacks">${C.OWNERS.map((o) => { const q = p[o]; return `<button class="stack ${o}" data-person="${o}"><div class="box"><div class="cash" style="height:${Math.max(0, q.cash) / max * H}px"></div><div class="held" style="height:${q.invested / max * H}px"></div></div><b>${NAME[o]}</b><span class="num">${bd(q.total)}</span></button>`; }).join('')}</div>
  <div class="key"><span><i></i>Invested</span><span><i class="c"></i>Cash</span></div>
  ${wait.length ? `<section class="panel"><h2 class="h">${mine.length ? 'Your deposits' : 'Deposits'}</h2><div class="list">${mine.map((x) => `<div class="${x.st.owner}"><span class="dot"></span><div class="g">${mon(x.m)}, ${x.st.owner === me ? 'your savings' : 'Zeyad'}<span class="small soft">${bd(x.d.amount)}, due ${day(x.d.date)}</span></div><button class="btn slim" data-do="confirm" data-m="${x.m}" data-s="${x.st.id}">Confirm</button></div>`).join('')}${other.length ? `<div><span class="g soft">Waiting for ${NAME[other[0].st.payer]} to confirm ${other.length === 1 ? '1 deposit' : other.length + ' deposits'}</span></div>` : ''}</div></section>` : ''}
  ${arrivedBox()}${bankBox(T)}
  ${C.debts(S).length ? `<section><h2>Differences</h2><div class="list">${C.debts(S).map(debtRow).join('')}</div></section>` : ''}
  <section><h2>Coming up</h2><div class="list">${nx ? `<button data-tab="inv"><div class="g">${esc(nx.Name)}<span class="small soft">${nx.Maturity <= T ? 'Matured' : 'Matures'} ${day(nx.Maturity)}</span></div><span class="num">${bd(C.invest(nx).back)}</span></button>` : ''}<button data-tab="zak"><div class="g">Zakat<span class="small soft">${day(z.date)}</span></div><span class="num">${bd(z.total)}</span></button></div></section>
  <section><div class="h"><h2>Looking ahead</h2></div><select id="fc" aria-label="Month">${C.months(C.addMonths(m, 1), C.addMonths(m, 36)).map((x) => `<option value="${x}" ${x === fc ? 'selected' : ''}>End of ${mon(x)}</option>`).join('')}</select>
  <div class="list" style="margin-top:10px">${C.OWNERS.map((o) => `<div class="${o}"><span class="dot"></span><span class="g">${NAME[o]}</span><span class="num">${bd(f[o].total)}</span></div>`).join('')}<div><b class="g">Family</b><b class="num">${bd(f.all.total)}</b></div></div><p class="small soft" style="margin-top:8px">If every monthly deposit is made and current investments pay out. New investments are not guessed.</p></section>`;
}
function dep(T) {
  const now = T.slice(0, 7), ms = C.months(S.settings.start_month, now).reverse(), moves = C.live(S.moves).sort((a, b) => (a.Date < b.Date ? 1 : -1));
  return `${top_('Deposits')}<section class="panel" style="margin-top:6px"><div class="h"><h2>${mon(now)}</h2><span class="small soft">due ${day(C.dueDate(S, now))}</span></div><div class="list">${C.STREAMS.map((st) => depRow(now, st, T)).join('')}</div>${T > C.dueDate(S, now) ? skipBtn(now) : ''}</section>
  <section><h2>Monthly amounts</h2><div class="list">${C.STREAMS.map((st) => { const next = S.rates.filter((r) => r.Stream === st.id && r.Month > now).sort((a, b) => (a.Month < b.Month ? -1 : 1))[0]; return `<button class="${st.owner}" data-rate="${st.id}"><span class="dot"></span><div class="g">${NAME[st.payer]} to ${toWhom(st)}${next ? `<span class="small soft">${bd(next.Amount)} ${next.Once ? 'only in' : 'from'} ${mon(next.Month)}</span>` : ''}</div><span class="num">${bd(C.rate(S, st.id, now))}</span><span style="color:var(--act);font-weight:650">Change</span></button>`; }).join('')}</div></section>
  <section><h2>Extra money in or out</h2><div class="pair"><button class="btn alt" data-move="extra">Add extra</button><button class="btn alt" data-move="withdrawal">Withdraw</button></div>
  ${moves.length ? `<div class="list" style="margin-top:14px">${moves.map((x) => `<button class="${x.Owner}" data-move="${x.Type}" data-id="${esc(x.ID)}"><span class="dot"></span><div class="g">${esc(x.Note || (x.Type !== 'extra' ? 'Withdrawal' : x.Owner === 'zeyad' ? 'Gift' : 'Extra deposit'))}<span class="small soft">${NAME[x.Owner]}, ${day(x.Date)}</span></div><span class="num ${x.Type === 'extra' ? 'good' : ''}">${x.Type === 'extra' ? '+' : '−'}${bd(x.Amount)}</span></button>`).join('')}</div>` : ''}</section>
  ${ms.length > 1 ? `<section><h2>Earlier months</h2><div class="list">${ms.slice(1).map((m) => { const ds = C.STREAMS.map((st) => C.deposit(S, m, st.id)), w = ds.filter((d) => d.status === 'waiting' && d.amount > 0).length; return `<button data-month="${m}"><div class="g">${mon(m)}<span class="small ${w ? 'bad' : 'soft'}">${w ? w + ' not confirmed' : 'Complete'}</span></div><span class="num">${bd(ds.reduce((a, d) => a + (d.status === 'received' ? d.amount : 0), 0))}</span></button>`; }).join('')}</div></section>` : ''}`;
}
function invCard(i, T) {
  const v = C.invest(i), done = i.Received, tb = i.Kind === 'tbill', left = i.Maturity ? C.days(T, i.Maturity) : 0, prog = v.days ? Math.min(100, Math.max(0, C.days(i.Start, T) / v.days * 100)) : 0;
  return `<div class="panel"><button class="inv" data-inv="${esc(i.ID)}" style="padding:0"><span class="kind">${tb ? 'T-bill' : 'Fixed deposit'}</span><div class="row"><h3>${esc(i.Name)}</h3><b class="good num">${plus(v.profit)}</b></div>
  <div class="flow"><div><span class="small soft">${tb ? 'Paid' : 'Principal'}</span><b>${bd(v.cost)}</b></div>${I.go}<div><span class="small soft">${tb ? 'Face value' : 'With profit'}</span><b>${bd(v.back)}</b></div></div>
  ${done ? `<p class="small soft">Received ${day(i.Received)}</p>` : `<div class="bar"><i style="width:${prog}%"></i></div><div class="under"><span>${i.Start > T ? 'Starts ' + day(i.Start) : left > 0 ? left + (left === 1 ? ' day left' : ' days left') : 'Matured'}</span><span>${day(i.Maturity)}</span></div>`}
  ${i.StartApprox ? '<p class="note">Add the real purchase date to see the yearly return.</p>' : `<p class="small soft" style="margin-top:8px">${pct(v.yearly)} a year</p>`}</button>
  ${done ? '' : payoutBox(i)}${!done && left <= 0 ? `<button class="btn wide" style="margin-top:14px" data-receive="${esc(i.ID)}">Mark as received</button>` : ''}</div>`;
}
function inv(T) {
  const all = C.live(S.investments), a = all.filter((i) => !i.Received).sort((x, y) => (x.Maturity < y.Maturity ? -1 : 1)), d = all.filter((i) => i.Received).sort((x, y) => (x.Received < y.Received ? 1 : -1)), p = C.position(S, T, T);
  return `${top_('Invested')}<p class="soft">${bd(p.all.cash)} in cash is free to invest</p><div class="pair" style="margin:16px 0 18px"><button class="btn" data-new="tbill">Add T-bill</button><button class="btn" data-new="fd">Add fixed deposit</button></div>
  ${a.length ? a.map((i) => invCard(i, T)).join('') : '<p class="soft">Nothing is invested right now. Add a T-bill or a fixed deposit to start.</p>'}
  <section><div class="h"><h2>Differences</h2><button class="link" data-debt="">Add</button></div>${C.debts(S).length ? `<div class="list">${C.debts(S).map(debtRow).join('')}</div>` : '<p class="soft">No differences.</p>'}<p class="small soft" style="margin-top:8px">Keeps track of when one of you paid for another. It does not change anyone’s savings.</p></section>
  ${d.length ? `<section><h2>Received</h2>${d.map((i) => invCard(i, T)).join('')}</section>` : ''}`;
}
function zakDate(T) { const L = C.zakatDates(S, 40), next = L.findIndex((d) => d >= T), prev = next > 0 ? L[next - 1] : null; return prev && C.days(prev, T) <= 45 ? prev : (L[next] || L[L.length - 1]); }
const late = (D, T) => pending(T).filter((x) => x.d.date <= D).length + C.live(S.investments).filter((i) => !i.Received && i.Maturity <= D).length;
function zak(T) {
  const L = C.zakatDates(S, 40), cur = zakDate(T), k = L.indexOf(cur), opts = L.slice(Math.max(0, k - 1), k + 4), D = zy && L.includes(zy) ? zy : cur, z = C.zakat(S, D, T);
  return `${top_('Zakat')}<div class="seg">${opts.map((d) => `<button data-zy="${d}" aria-pressed="${d === D}">${d.slice(0, 4)}</button>`).join('')}</div>
  <p class="soft" style="margin-top:20px">${D > T ? 'Expected on' : 'For'} ${day(D)}</p><p class="total">${bd(z.total).replace(/\.(\d+)$/, '<small>.$1 BHD</small>')}</p>
  ${D <= T && late(D, T) ? `<p class="note">${late(D, T) === 1 ? '1 deposit or payout due by this date is' : late(D, T) + ' deposits or payouts due by this date are'} not confirmed, so the money is not counted. Check Deposits and Invested.</p>` : ''}
  <section style="margin-top:18px"><div class="list">${C.OWNERS.map((o) => `<div class="${o}"><span class="dot"></span><div class="g">${NAME[o]}<span class="small soft">${pct(z.rate).replace('0%', '%')} of ${bd(z.own[o].base)}</span></div><span class="num">${bd(z.own[o].due)}</span></div>`).join('')}</div><p class="small soft" style="margin-top:8px">Zeyad’s zakat is paid by Tareq. Paying zakat does not change any balance here; if you pay from these savings, add a withdrawal.</p></section>
  <section class="panel"><h2 class="h">Zeyad’s gold</h2><div class="list"><div><span class="g">Weight</span><span class="num">${z.weight} g</span></div><div><div class="g">Price per gram<span class="small soft">${z.locked ? 'Fixed for ' + z.year : z.price ? 'Live price today' : 'Live price not available'}</span></div><span class="num">${z.price ? bd(z.price) : 'Not set'}</span></div><div><span class="g">Value</span><span class="num">${bd(z.gold)}</span></div></div>
  ${z.weight && !z.price ? '<p class="note">Gold is not counted until there is a price.</p>' : ''}<button class="btn alt wide" style="margin-top:14px" data-gprice="${z.year}" ${D > T ? 'disabled' : ''}>${z.locked ? 'Change the price' : 'Set the price for zakat day'}</button>${D > T ? `<p class="small soft" style="margin-top:8px">Opens on ${day(D)}, so the gold is valued on the day you pay.</p>` : ''}</section>`;
}
function kid(T) {
  const p = C.position(S, T, T).zeyad, w = C.goldWeight(S), gold = w * (S.goldPrice || 0), H = S.history.filter((h) => h.Owner === 'zeyad'), sum = (k) => H.filter((h) => h.Kind === k).reduce((a, h) => a + C.n(h.In), 0);
  const old = H.filter((h) => h.Kind === 'investment'), prof = old.reduce((a, h) => a + C.n(h.Out) - C.n(h.In), 0), G = C.live(S.gold).sort((a, b) => (a.Date < b.Date ? 1 : -1)), worth = (g) => (C.isGift(g) && g.Cost === '' ? g.Weight * (S.goldPrice || 0) : C.n(g.Cost)), cost = G.reduce((a, g) => a + worth(g), 0), t = p.total + gold;
  const gifts = C.live(S.moves).filter((x) => x.Owner === 'zeyad' && x.Type === 'extra').sort((a, b) => (a.Date < b.Date ? 1 : -1)), giftGold = G.filter(C.isGift).reduce((a, g) => a + worth(g), 0), first = sum('gift');
  return `${top_('Zeyad')}<p class="total">${bd(t).replace(/\.(\d+)$/, '<small>.$1 BHD</small>')}</p><p class="soft">${bd(p.total)} in savings, ${bd(gold)} in gold</p>
  <div class="pair" style="margin-top:16px"><button class="btn" data-gift="">Add gift</button><button class="btn alt" data-gold="">Add gold</button></div>
  <section><h2>Where it came from</h2><div class="list"><div><span class="g">Gifts</span><span class="num">${bd(first + p.extra + giftGold)}</span></div><div><span class="g">Deposits from Tareq and Faten</span><span class="num">${bd(sum('deposit') + p.deposits)}</span></div><div><span class="g">Profit from investments, after fees</span><span class="num">${bd(prof + p.profit - p.fees)}</span></div>${p.out ? `<div><span class="g">Withdrawals</span><span class="num">−${bd(p.out)}</span></div>` : ''}<div><span class="g">Change in gold value</span><span class="num ${gold < cost ? 'bad' : 'good'}">${S.goldPrice ? plus(gold - cost) : ''}</span></div></div></section>
  <section><h2>Cash gifts</h2><div class="list">${gifts.map((x) => `<button data-gift="${esc(x.ID)}"><div class="g">${esc(x.Note || 'Gift')}<span class="small soft">${day(x.Date)}</span></div><span class="num good">+${bd(x.Amount)}</span></button>`).join('')}${first ? `<div><div class="g">Earlier gifts<span class="small soft">Before ${mon(S.settings.start_month)}</span></div><span class="num">${bd(first)}</span></div>` : ''}${!gifts.length && !first ? '<div class="soft">No gifts yet</div>' : ''}</div></section>
  <section><h2>Gold</h2><div class="list">${G.map((g) => `<button data-gold="${esc(g.ID)}"><div class="g">${g.Weight} g<span class="small soft">${C.isGift(g) ? `Gift, ${day(g.Date)}${g.Cost === '' ? '' : `, worth ${bd(g.Cost)} then`}` : `Bought ${day(g.Date)} for ${bd(g.Cost)}`}</span></div><span class="num">${S.goldPrice ? bd(g.Weight * S.goldPrice) : ''}</span></button>`).join('') || '<div class="soft">No gold yet</div>'}</div><p class="small soft" style="margin-top:8px">${S.goldPrice ? `Live price ${bd(S.goldPrice)} per gram` : 'The live gold price is not available right now.'}</p></section>
  ${old.length ? `<section><h2>Investments before ${mon(S.settings.start_month)}</h2><div class="list">${old.map((h) => `<div><div class="g">${esc(h.Label)}<span class="small soft">${bd(h.In)} became ${bd(h.Out)}</span></div><span class="num good">${plus(h.Out - h.In)}</span></div>`).join('')}</div></section>` : ''}
  <section><button class="btn alt wide" data-person="zeyad">See every change</button></section>`;
}
function set() {
  const o = me === 'tareq' ? 'faten' : 'tareq';
  return `<div class="top"><h1>Settings</h1></div><section style="margin-top:8px"><h2>Starting balances</h2><p class="small soft" style="margin-bottom:6px">What each person had at the start of ${mon(S.settings.start_month)}. Changing one moves every later balance.</p><div class="list">${C.OWNERS.map((x) => `<button class="${x}" data-start><span class="dot"></span><span class="g">${NAME[x]}</span><span class="num">${bd(S.settings['start_' + x])}</span></button>`).join('')}</div><button class="btn alt wide" style="margin-top:14px" data-start>Change starting balances</button></section>
  <section><h2>${NAME[me]}</h2><div class="list"><button data-set="keep" role="switch" aria-checked="${keepOn()}"><div class="g">Remember this phone<span class="small soft">${keepOn() ? 'Asks for your PIN once every 30 days' : 'Asks for your PIN every time'}</span></div><span class="num" style="color:var(--act)">${keepOn() ? 'On' : 'Off'}</span></button><button data-set="pin"><span class="g">Change my PIN</span></button><button data-set="spendly"><div class="g">Copy Spendly link code<span class="small soft">Paste it in your Spendly app. Spendly can then report your savings balances here.</span></div></button><button data-set="lock"><div class="g">Lock the app now<span class="small soft">Needs your PIN to open again</span></div></button></div></section>
  <section><h2>${NAME[o]}</h2><div class="list"><button data-set="code"><div class="g">Copy connection code<span class="small soft">To connect ${NAME[o]}’s phone. Send it privately and delete it afterwards.</span></div></button><button data-set="reset"><div class="g">Reset ${NAME[o]}’s PIN<span class="small soft">If it was forgotten. ${NAME[o]} creates a new one.</span></div></button></div></section>`;
}

/* ---------- forms ---------- */
function sheet(html, wire) { dlg.innerHTML = html; dlg.showModal(); dlg.scrollTop = 0; $$('[data-close]', dlg).forEach((b) => { b.onclick = () => dlg.close(); }); if (wire) wire(dlg); }
dlg.addEventListener('click', (e) => { if (e.target === dlg) { const r = dlg.getBoundingClientRect(); if (e.clientY < r.top) dlg.close(); } });
const F = (label, name, val, x = '') => `<label>${label}<input name="${name}" inputmode="decimal" autocomplete="off" value="${esc(val === '' || val == null ? '' : val)}" ${x}></label>`;
const DT = (label, name, val, x = '') => `<label>${label}<input type="date" name="${name}" value="${esc(val || '')}" ${x}></label>`;
const acts = (s, del) => `<p class="err" role="alert"></p><div class="acts">${del ? '<button type="button" class="btn no" data-del>Delete</button>' : '<button type="button" class="btn alt" data-close>Cancel</button>'}<button class="btn">${s}</button></div>`;
/* read() returns {row} or throws a message; live() refreshes the preview while typing */
function form(html, { what, read, msg, live, del, then }) {
  sheet(`<form novalidate>${html}</form>`, (d) => {
    const f = $('form', d), err = (m) => { $('.err', d).textContent = m; };
    if (live) { f.oninput = () => live(f); live(f); }
    f.onsubmit = async (e) => { e.preventDefault(); let row; try { row = read(f); } catch (x) { return err(x.message); } err(''); const b = $('.acts .btn:last-child', d); b.disabled = true; try { await save(what, row, msg); if (then) try { await run(() => then(f)); draw(); } catch (x) { toast('Saved, but the differences are still listed. Mark them as paid back.'); } } catch (x) { err(x.message); } b.disabled = false; };
    if (del) { const b = $('[data-del]', d); let sure = false; b.onclick = async () => { if (!sure) { sure = true; b.textContent = 'Tap again to delete'; return; } try { await save(what, del, 'Deleted'); } catch (x) { err(x.message); } }; }
    $$('.seg button', d).forEach((b) => { b.onclick = () => { $$('button', b.parentNode).forEach((x) => x.setAttribute('aria-pressed', x === b)); if (live) live(f); }; });
  });
}
const seg = (name, opts, v) => `<div class="seg" data-seg="${name}">${opts.map(([k, n]) => `<button type="button" data-v="${k}" aria-pressed="${k === v}">${n}</button>`).join('')}</div>`;
const segv = (f, name) => ($(`[data-seg=${name}] [aria-pressed=true]`, f) || { dataset: {} }).dataset.v;
const need = (v, label) => { const x = num(v); if (x === '' || isNaN(x)) throw new Error(`Enter ${label}.`); return x; };
const opt = (v, label) => { const x = num(v); if (x !== '' && isNaN(x)) throw new Error(`Check ${label}.`); return x; };

function rateForm(id) {
  const st = C.STREAMS.find((x) => x.id === id), now = today().slice(0, 7), done = C.deposit(S, now, id).status !== 'waiting', start = done ? C.addMonths(now, 1) : now;
  form(`<h2>${NAME[st.payer]} to ${toWhom(st)}</h2>${F('New monthly amount', 'a', C.rate(S, id, start))}<label>Month<select name="m">${C.months(now, C.addMonths(now, 24)).slice(done ? 1 : 0).map((m) => `<option value="${m}">${mon(m)}</option>`).join('')}</select></label>${seg('w', [['on', 'From then on'], ['once', 'That month only']], 'on')}${acts('Save amount')}`,
    { what: 'rates', msg: 'Amount saved', read: (f) => { const once = segv(f, 'w') === 'once', m = f.m.value; return { ID: `${id}|${m}|${once ? 'once' : 'on'}`, Stream: id, Month: m, Once: once, Amount: need(f.a.value, 'the amount') }; } });
}
function moveForm(type, id) {
  const x = S.moves.find((q) => q.ID === id) || { ID: uid('mv'), Date: today(), Owner: me, Type: type, Amount: '', Note: '' }, out = type === 'withdrawal';
  form(`<h2>${out ? 'Withdrawal' : 'Extra deposit'}</h2><p class="soft">Whose savings?</p>${seg('o', C.OWNERS.map((o) => [o, NAME[o]]), x.Owner)}${F('Amount (BHD)', 'a', x.Amount)}${DT('Date', 'd', x.Date, `max="${today()}"`)}<label>Note <span class="soft">(optional)</span><input name="n" maxlength="60" value="${esc(x.Note)}" placeholder="${out ? 'Such as car repair' : 'Such as bonus or Eid gift'}"></label><div class="hint"></div>${acts('Save', !!id)}`,
    { what: 'moves', msg: out ? 'Withdrawal saved' : 'Extra deposit saved', del: id ? { ID: x.ID, Owner: x.Owner, Type: x.Type, Deleted: true } : null,
      live: (f) => { const o = segv(f, 'o'), cash = C.position(S, today(), today())[o].cash + (id && x.Owner === o && out ? C.n(x.Amount) : 0), a = num(f.a.value); $('.hint', f).innerHTML = out && a > cash + 0.0005 ? `<p class="note">${NAME[o]} has ${bd(cash)} in cash. The rest is invested.</p>` : ''; },
      read: (f) => { const a = need(f.a.value, 'the amount'); if (!a) throw new Error('Enter the amount.'); if (!f.d.value || f.d.value > today()) throw new Error('Choose today or an earlier date.'); if (f.d.value < S.settings.start_month + '-01') throw new Error(`Choose a date from ${mon(S.settings.start_month)} on.`); return { ID: x.ID, Type: type, Owner: segv(f, 'o'), Amount: a, Date: f.d.value, Note: f.n.value.trim() }; } });
}
function invForm(kind, id) {
  const x = S.investments.find((q) => q.ID === id) || { ID: uid('inv'), Kind: kind, Name: '', Start: today(), Maturity: '', Debit: '', Fee: '', Tareq: '', Faten: '', Zeyad: '', Rate: '', Expected: '', Received: '', Profit: '' }, tb = kind === 'tbill';
  const get = (f) => {
    const r = { ID: x.ID, Kind: kind, Name: f.name_.value.trim() || (tb ? 'Treasury bill' : 'Fixed deposit'), Start: f.s.value, StartApprox: !!x.StartApprox && f.s.value === x.Start, Maturity: f.e.value, Received: x.Received || '', Deleted: false };
    C.OWNERS.forEach((o) => { r[C.cap(o)] = opt(f[o].value, NAME[o] + '’s amount'); });
    if (tb) { r.Debit = opt(f.debit.value, 'the total taken from the account'); r.Fee = opt(f.fee.value, 'the fee') || 0; } else { r.Rate = opt(f.rate.value, 'the rate'); r.Expected = opt(f.exp.value, 'the profit'); }
    if (x.Received) { r.Received = f.rec.value; if (!tb) r.Profit = opt(f.prof.value, 'the profit received'); }
    return r;
  };
  form(`<h2>${id ? '' : 'Add '}${tb ? 'T-bill' : (id ? 'Fixed deposit' : 'fixed deposit')}</h2><p class="soft">${tb ? 'You pay less than the face value and get the full face value at maturity.' : 'You get your principal back at maturity, plus profit.'}</p>
    <label>Bank or name<input name="name_" maxlength="50" value="${esc(x.Name)}" placeholder="${tb ? 'Such as ila Treasury bill' : 'Such as Beyon fixed deposit'}"></label>
    <div class="two">${DT(tb ? 'Bought on' : 'Starts on', 's', x.Start)}${DT('Matures on', 'e', x.Maturity)}</div>
    <p style="margin-top:18px;font-weight:700">${tb ? 'Face value for each person' : 'Principal for each person'}</p><div class="three">${C.OWNERS.map((o) => F(NAME[o], o, x[C.cap(o)])).join('')}</div>
    ${tb ? `<div class="two">${F('Total taken, with fee', 'debit', x.Debit)}${F('Bank fee', 'fee', x.Fee)}</div>` : `<div class="two">${F('Rate a year (%)', 'rate', x.Rate)}${F('Or exact profit', 'exp', x.Expected)}</div><p class="small soft" style="margin-top:6px">If the bank told you the exact profit, enter it and it is used instead of the rate.</p>`}
    ${x.Received ? `<div class="two">${DT('Received on', 'rec', x.Received, `max="${today()}"`)}${tb ? '' : F('Profit received', 'prof', x.Profit)}</div>` : ''}<div class="hint"></div>${acts('Save', !!id)}`,
    { what: 'investments', msg: tb ? 'T-bill saved' : 'Fixed deposit saved', del: id ? { ID: x.ID, Kind: kind, Deleted: true } : null,
      live: (f) => {
        let r; try { r = get(f); } catch (e) { $('.hint', f).innerHTML = ''; return; }
        const v = C.invest(r), h = [], ready = v.total > 0 && (tb ? r.Debit > 0 : (r.Rate > 0 || r.Expected !== '')) && r.Start && r.Maturity > r.Start; if (!ready) { $('.hint', f).innerHTML = ''; return; }
        h.push(`<div class="sum"><div><span>Profit at maturity</span><b class="${v.profit < 0 ? 'bad' : 'good'}">${plus(v.profit)}</b></div>${C.OWNERS.filter((o) => v.own[o].put).map((o) => `<div class="soft"><span>${NAME[o]}</span><span>${plus(v.own[o].profit)}</span></div>`).join('')}<div><span>You get back</span><b>${bd(v.back)}</b></div>${r.StartApprox ? '' : `<div><span>Yearly return</span><b>${pct(v.yearly)}</b></div>`}</div>`);
        if (!r.Received) { const s2 = { ...S, investments: S.investments.filter((q) => q.ID !== x.ID) }, p = C.position(s2, today(), today()); C.OWNERS.forEach((o) => { const w = v.own[o].cost + v.own[o].fee; if (w > p[o].cash + 0.0005) h.push(`<p class="note">${NAME[o]} has ${bd(p[o].cash)} in cash, and this needs ${bd(w)}.</p>`); }); }
        $('.hint', f).innerHTML = h.join('');
      },
      read: (f) => { const r = get(f), v = C.invest(r); if (!v.total) throw new Error('Enter at least one person’s amount.'); if (!r.Start || !r.Maturity) throw new Error('Enter both dates.'); if (r.Maturity <= r.Start) throw new Error('The maturity date must be after the start date.'); if (r.Start < S.settings.start_month + '-01') throw new Error(`Choose a start date from ${mon(S.settings.start_month)} on.`); if (tb && !(r.Debit > 0)) throw new Error('Enter the total taken from the account.'); if (tb && v.profit < 0) throw new Error('The total paid is more than the face value. Check the amounts.'); if (!tb && r.Rate === '' && r.Expected === '') throw new Error('Enter the rate or the exact profit.'); if (x.Received && (!r.Received || r.Received > today() || r.Received < r.Start)) throw new Error('Check the received date.'); if (x.Received && !tb && r.Profit === '') throw new Error('Enter the profit received.'); return r; } });
}
function receiveForm(id) {
  const x = S.investments.find((q) => q.ID === id), v = C.invest(x), tb = x.Kind === 'tbill', T = today(), pay = C.payout(S, x), owe = C.debts(S, id);
  form(`<h2>Mark as received</h2><p class="soft">${esc(x.Name)}</p>${DT('Money arrived on', 'd', x.Maturity <= T ? x.Maturity : T, `max="${T}"`)}${tb ? `<div class="sum"><div><span>Face value</span><b>${bd(v.back)}</b></div><div><span>Profit</span><b class="good">${plus(v.profit)}</b></div></div>` : F('Profit the bank paid', 'p', Math.round(v.profit * 1000) / 1000) + '<p class="small soft" style="margin-top:6px">Filled in with the estimate. Change it if the bank paid a different amount.</p>'}${pay ? `${payoutBox(x)}<label class="check"><input type="checkbox" name="done"><span>I took the differences off, so mark them as paid back</span></label>` : ''}${acts('Mark as received')}`,
    { what: 'investments', msg: 'Received. The money is back in cash.', then: async (f) => { if (pay && f.done.checked) for (const d of owe) S = await api('save', { what: 'debts', row: { ID: d.ID, From: d.From, To: d.To, Settled: true } }); }, read: (f) => { if (!f.d.value || f.d.value > T || f.d.value < x.Start) throw new Error('Check the date.'); return { ID: id, Kind: x.Kind, Received: f.d.value, Profit: tb ? '' : need(f.p.value, 'the profit') }; } });
}
function giftForm(id) {
  const x = S.moves.find((q) => q.ID === id) || { ID: uid('mv'), Date: today(), Amount: '', Note: '' };
  form(`<h2>${id ? 'Gift' : 'Add a gift for Zeyad'}</h2><p class="soft">Cash added to his savings.</p>${F('Amount (BHD)', 'a', x.Amount)}${DT('Date', 'd', x.Date, `max="${today()}"`)}<label>From or occasion <span class="soft">(optional)</span><input name="n" maxlength="60" value="${esc(x.Note)}" placeholder="Such as Eid, from grandparents"></label>${acts('Save gift', !!id)}`,
    { what: 'moves', msg: 'Gift saved', del: id ? { ID: x.ID, Owner: 'zeyad', Type: 'extra', Deleted: true } : null,
      read: (f) => { const a = need(f.a.value, 'the amount'); if (!a) throw new Error('Enter the amount.'); if (!f.d.value || f.d.value > today()) throw new Error('Choose today or an earlier date.'); if (f.d.value < S.settings.start_month + '-01') throw new Error(`Choose a date from ${mon(S.settings.start_month)} on. Earlier gifts are already counted.`); return { ID: x.ID, Type: 'extra', Owner: 'zeyad', Amount: a, Date: f.d.value, Note: f.n.value.trim() }; } });
}
function debtForm(id) {
  const x = (S.debts || []).find((q) => q.ID === id) || { ID: uid('debt'), From: me === 'tareq' ? 'faten' : 'tareq', To: me, Amount: '', Note: '', Investment: '', Date: today() }, act = C.live(S.investments).filter((i) => !i.Received || i.ID === x.Investment);
  form(`<h2>${id ? 'Difference' : 'Add a difference'}</h2><p class="soft">Who paid?</p>${seg('t', C.OWNERS.map((o) => [o, NAME[o]]), x.To)}<p class="soft" style="margin-top:14px">Who was it for?</p>${seg('f', C.OWNERS.map((o) => [o, NAME[o]]), x.From)}${F('Amount (BHD)', 'a', x.Amount)}<label>What for <span class="soft">(optional)</span><input name="n" maxlength="60" value="${esc(x.Note)}" placeholder="Such as T-bill share and fee"></label>${act.length ? `<label>Which investment? <span class="soft">(optional)</span><select name="i"><option value="">None</option>${act.map((i) => `<option value="${esc(i.ID)}" ${i.ID === x.Investment ? 'selected' : ''}>${esc(i.Name)}, ${day(i.Maturity)}</option>`).join('')}</select></label>` : ''}${id ? '<button type="button" class="btn alt wide" style="margin-top:18px" id="paid">Mark as paid back</button>' : ''}${acts('Save', !!id)}`,
    { what: 'debts', msg: 'Saved', del: id ? { ID: x.ID, From: x.From, To: x.To, Deleted: true } : null,
      read: (f) => { const a = need(f.a.value, 'the amount'), from = segv(f, 'f'), to = segv(f, 't'); if (!a) throw new Error('Enter the amount.'); if (from === to) throw new Error('Choose two different people.'); return { ID: x.ID, From: from, To: to, Amount: a, Note: f.n.value.trim(), Investment: f.i ? f.i.value : x.Investment, Date: x.Date }; } });
  if (id) $('#paid').onclick = () => save('debts', { ID: x.ID, From: x.From, To: x.To, Settled: true }, 'Marked as paid back').catch((e) => { $('.err', dlg).textContent = e.message; });
}
function goldForm(id) {
  const x = S.gold.find((g) => g.ID === id) || { ID: '', Date: today(), Cost: '', Weight: '' }, key = uid(''), from0 = S.settings.start_month + '-01', isG = (f) => (id ? C.isGift(x) : segv(f, 'k') === 'gift');
  form(`<h2>${id ? (C.isGift(x) ? 'Gifted gold' : 'Gold bought') : 'Add gold'}</h2>${id ? '' : seg('k', [['gift', 'A gift'], ['buy', 'From his savings']], 'gift')}<div class="two">${F('Weight (grams)', 'w', x.Weight)}<label><span id="cl"></span><input name="c" inputmode="decimal" autocomplete="off" value="${esc(x.Cost)}"></label></div>${DT('Date', 'd', x.Date, `max="${today()}"`)}<div class="hint"></div>${acts('Save gold', !!id)}`,
    { what: 'gold', msg: 'Gold saved', del: id ? { ID: id, Deleted: true } : null,
      live: (f) => {
        const g = isG(f), c = num(f.c.value); $('#cl', f).textContent = g ? 'Worth that day' : 'Cost (BHD)'; f.c.placeholder = g ? 'Optional' : '';
        const cash = C.position({ ...S, gold: S.gold.filter((q) => q.ID !== x.ID) }, today(), today()).zeyad.cash;
        $('.hint', f).innerHTML = g ? '<p class="small soft" style="margin-top:12px">His cash savings stay the same. If you leave the worth empty, the gold counts at today’s price.</p>' : f.d.value && f.d.value < from0 ? `<p class="small soft" style="margin-top:12px">Bought before ${mon(S.settings.start_month)}, so it is already part of his starting balance.</p>` : c > cash + 0.0005 ? `<p class="note">Zeyad has ${bd(cash)} in cash. The rest is invested.</p>` : '<p class="small soft" style="margin-top:12px">The cost is taken from his cash savings for you.</p>';
      },
      read: (f) => { const g = isG(f), w = need(f.w.value, 'the weight'); if (!w) throw new Error('Enter the weight.'); if (!f.d.value || f.d.value > today()) throw new Error('Choose today or an earlier date.'); return { ID: id || (g ? 'gift' : 'gold') + key, Weight: w, Cost: g ? opt(f.c.value, 'what it was worth that day') : need(f.c.value, 'the cost'), Date: f.d.value }; } });
}
function gpriceForm(year) {
  const l = S.zakatGold.find((z) => z.Year === year);
  form(`<h2>Gold price for zakat ${year}</h2>${F('Price per gram on the day you pay (BHD)', 'p', l && l.Price ? l.Price : (S.goldPrice || ''))}<p class="small soft" style="margin-top:6px">This fixes the gold value for ${year}. Clear the box to go back to the live price.</p>${acts('Save price')}`,
    { what: 'zakatGold', msg: 'Price saved', read: (f) => ({ Year: year, Price: opt(f.p.value, 'the price') }) });
}
function startForm() {
  form(`<h2>Starting balances</h2><p class="soft">At the start of ${mon(S.settings.start_month)}</p>${C.OWNERS.map((o) => F(NAME[o], o, S.settings['start_' + o])).join('')}${acts('Save balances')}`,
    { what: 'settings', msg: 'Starting balances saved', read: (f) => { const r = {}; C.OWNERS.forEach((o) => { r['start_' + o] = need(f[o].value, NAME[o] + '’s starting balance'); }); return r; } });
}
function undoSheet(m, id) {
  const st = C.STREAMS.find((x) => x.id === id), d = C.deposit(S, m, id);
  sheet(`<h2>${mon(m)}, ${toWhom(st)}</h2><p class="soft">${d.status === 'skipped' ? 'Skipped.' : `${bd(d.amount)} counted on ${day(d.date)}.`}</p><div class="acts"><button class="btn alt" data-close>Keep</button><button class="btn" id="un">Undo</button></div>`, () => { $('#un').onclick = () => trySave('deposits', { Month: m, Stream: id, Status: '', Amount: '', Date: '' }, 'Undone'); });
}
function arrivedSheet(id) {
  const b = S.bankIn.find((x) => x.ID === id), T = today(), mine = pending(T).filter((x) => x.st.payer === me && x.st.owner === b.Owner), inv = C.live(S.investments).find((i) => !i.Received && Math.abs(C.invest(i).back - b.Amount) < 0.01);
  const done = (r) => ({ ID: b.ID, Result: r });
  sheet(`<h2>${bd(b.Amount)} arrived</h2><p class="soft">${esc(bankName(b))}, ${day(b.Date)}</p>${inv ? `<p class="note">This is the payout amount of ${esc(inv.Name)}. If so, mark it as received under Invested, then choose “Already counted”.</p>` : ''}
    <div class="list" style="margin-top:12px">${mine.map((x, k) => `<button data-as="${k}"><span class="g">The ${mon(x.m)} deposit${Math.abs(x.d.amount - b.Amount) > 0.0005 ? `<span class="small soft">Expected ${bd(x.d.amount)}</span>` : ''}</span></button>`).join('')}<button data-as="extra"><span class="g">${b.Owner === 'zeyad' ? 'A gift for Zeyad' : 'Extra money, such as interest or a bonus'}</span></button><button data-as="no"><span class="g">Already counted, or not savings</span></button></div><p class="err" role="alert"></p><div class="acts"><button class="btn alt" data-close>Decide later</button></div>`, (d) => {
    $$('[data-as]', d).forEach((q) => { q.onclick = () => run(async () => {
      const k = q.dataset.as; let r = 'ignored';
      if (k === 'extra') { S = await api('save', { what: 'moves', row: { ID: 'mv-' + b.ID.slice(0, 40), Owner: b.Owner, Type: 'extra', Amount: b.Amount, Date: b.Date, Note: b.Owner === 'zeyad' ? 'Gift' : 'Extra deposit' } }); r = 'added'; }
      else if (k !== 'no') { const x = mine[+k]; S = await api('save', { what: 'deposits', row: { Month: x.m, Stream: x.st.id, Status: 'received', Amount: b.Amount, Date: b.Date } }); r = `counted ${x.m}|${x.st.id}`; }
      S = await api('save', { what: 'bankIn', row: done(r) }); d.close(); draw(); toast('Saved');
    }).catch((e) => { $('.err', d).textContent = e.message; }); });
  });
}
function monthSheet(m) { sheet(`<h2>${mon(m)}</h2><div class="list">${C.STREAMS.map((st) => depRow(m, st)).join('')}</div>${skipBtn(m)}<div class="acts"><button class="btn alt" data-close>Close</button></div>`); }
const skipBtn = (m) => C.STREAMS.filter((st) => st.payer === me && C.deposit(S, m, st.id).status === 'waiting' && C.rate(S, st.id, m) > 0).map((st) => `<button class="link" style="padding-left:0;display:block" data-do="skip" data-m="${m}" data-s="${st.id}">Not paid this month: ${toWhom(st)}</button>`).join('');
function personSheet(o) {
  const T = today(), p = C.position(S, T, T)[o];
  sheet(`<h2>${NAME[o]}</h2><div class="list"><div><span class="g">Cash</span><span class="num">${bd(p.cash)}</span></div><div><span class="g">Invested</span><span class="num">${bd(p.invested)}</span></div><div><b class="g">Total</b><b class="num">${bd(p.total)}</b></div></div>${C.owed(S, o) ? `<section><h2 class="h">In the bank</h2><div class="list">${C.debts(S).filter((d) => d.From === o || d.To === o).map((d) => `<div><span class="g">${d.To === o ? `Paid for ${NAME[d.From]}` : `Paid by ${NAME[d.To]}`}</span><span class="num">${bd(d.Amount)}</span></div>`).join('')}<div><div class="g"><b>Should be in the account now</b><span class="small soft">Cash ${C.owed(S, o) > 0 ? 'less' : 'plus'} the differences</span></div><b class="num">${bd(p.cash - C.owed(S, o))}</b></div></div></section>` : ''}${C.bankCheck(S, T).filter((r) => r.o === o).map((r) => `<section><h2 class="h">Bank balance</h2><div class="list">${r.list.map((b) => `<div><div class="g">${esc(b.Name)}<span class="small soft">${stamp(b.AsOf)}</span></div><b class="num">${bd(b.Balance)}</b></div>`).join('')}</div>${diffText(r)}</section>`).join('')}<section><h2 class="h">Every change</h2><div class="list">${C.ledger(S, o, T).map((l) => `<div><div class="g">${esc(l.label)}<span class="small soft">${day(l.date)}</span></div><span class="num ${l.amount > 0 ? 'good' : ''}">${l.label === 'Starting balance' ? bd(l.amount) : plus(l.amount)}</span></div>`).join('')}</div></section><div class="acts"><button class="btn alt" data-close>Close</button></div>`);
}
function pinSheet() {
  sheet(`<form><h2>Change my PIN</h2><label>New PIN, 4 digits<input name="a" type="password" inputmode="numeric" maxlength="4" autocomplete="off"></label><label>Enter it again<input name="b" type="password" inputmode="numeric" maxlength="4" autocomplete="off"></label>${acts('Change PIN')}</form>`, (d) => {
    $('form', d).onsubmit = (e) => { e.preventDefault(); const a = e.target.a.value, b = e.target.b.value, er = $('.err', d); if (!/^\d{4}$/.test(a)) { er.textContent = 'Use 4 digits.'; return; } if (a !== b) { er.textContent = 'The two PINs are different.'; return; } run(async () => { S = await api('changePin', { newPin: a }); pin = a; remember(); dlg.close(); toast('PIN changed'); }).catch((x) => { er.textContent = x.message; }); };
  });
}
function settingsDo(k) {
  const o = me === 'tareq' ? 'faten' : 'tareq';
  if (k === 'pin') pinSheet(); if (k === 'lock') { forget(); gatePin(); }
  if (k === 'keep') { store.set('keep', !keepOn()); remember(); draw(); toast(keepOn() ? 'This phone is remembered for 30 days' : 'The PIN is needed every time'); }
  if (k === 'code') { const c = 'FS1.' + btoa(JSON.stringify([conn.url, conn.key])); (navigator.clipboard ? navigator.clipboard.writeText(c) : Promise.reject()).then(() => toast('Connection code copied')).catch(() => sheet(`<h2>Connection code</h2><label>Copy all of it<input readonly value="${esc(c)}"></label><div class="acts"><button class="btn alt" data-close>Close</button></div>`)); }
  if (k === 'spendly') run(async () => { S = await api('linkCode'); const c = 'SL1.' + btoa(JSON.stringify([conn.url, S.linkKey])); delete S.linkKey; try { await navigator.clipboard.writeText(c); toast('Spendly link code copied'); } catch (e) { sheet(`<h2>Spendly link code</h2><label>Copy all of it<input readonly value="${esc(c)}"></label><div class="acts"><button class="btn alt" data-close>Close</button></div>`); } }).catch((e) => toast(e.message));
  if (k === 'reset') sheet(`<h2>Reset ${NAME[o]}’s PIN?</h2><p class="soft">${NAME[o]} creates a new PIN next time the app is opened.</p><div class="acts"><button class="btn alt" data-close>Cancel</button><button class="btn" id="rs">Reset PIN</button></div>`, () => { $('#rs').onclick = () => run(async () => { S = await api('resetOther'); dlg.close(); toast('PIN reset'); }).catch((e) => toast(e.message)); });
}

/* ---------- taps ---------- */
document.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b || !S || busy) return; const d = b.dataset;
  if (d.tab) { tab = d.tab; draw(); }
  else if (d.do) {
    const st = C.STREAMS.find((x) => x.id === d.s), T = today(), due = C.dueDate(S, d.m);
    if (d.do === 'undo') { if (dlg.open) dlg.close(); undoSheet(d.m, d.s); }
    else trySave('deposits', { Month: d.m, Stream: d.s, Status: d.do === 'skip' ? 'skipped' : 'received', Amount: d.do === 'skip' ? 0 : C.rate(S, d.s, d.m), Date: due < T ? due : T }, d.do === 'skip' ? 'Skipped' : `Confirmed: ${bd(C.rate(S, d.s, d.m))} to ${toWhom(st)}`);
  }
  else if (d.rate) rateForm(d.rate); else if (d.move) moveForm(d.move, d.id); else if (d.month) monthSheet(d.month);
  else if (d.new) invForm(d.new); else if (d.inv) { const x = S.investments.find((q) => q.ID === d.inv); invForm(x.Kind, x.ID); } else if (d.receive) receiveForm(d.receive);
  else if (d.zy) { zy = d.zy; draw(); } else if (d.gprice) gpriceForm(d.gprice); else if ('gold' in d) goldForm(d.gold || undefined); else if ('gift' in d) giftForm(d.gift || undefined); else if (d.arrived) arrivedSheet(d.arrived); else if ('debt' in d) debtForm(d.debt || undefined);
  else if (d.person) personSheet(d.person); else if ('start' in d) startForm(); else if (d.set) settingsDo(d.set);
});
document.addEventListener('change', (e) => { if (e.target.id === 'fc') { fc = e.target.value; draw(); } });
/* On return: pick up the other person's changes. A phone that is not remembered locks after 5 minutes away. */
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hidAt = Date.now(); return; } if (!S) return;
  if (Date.now() - hidAt > 5 * 60000 && !remembered()) return gatePin();
  if (!dlg.open && !busy) run(async () => { S = await api('load'); if (!dlg.open) draw(); }).catch(() => {});
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
if (!conn) gateConnect(); else if (!me) gateWho(); else start();
