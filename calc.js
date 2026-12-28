/* Family Savings: all money calculations. No figures live here; everything comes from the sheet. */
(function (root) {
  const OWNERS = ['tareq', 'faten', 'zeyad'];
  const STREAMS = [
    { id: 'T', payer: 'tareq', owner: 'tareq' },
    { id: 'TZ', payer: 'tareq', owner: 'zeyad' },
    { id: 'F', payer: 'faten', owner: 'faten' },
    { id: 'FZ', payer: 'faten', owner: 'zeyad' }
  ];
  const n = (v) => Number(v) || 0;
  const pad = (x) => String(x).padStart(2, '0');
  const utc = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
  const days = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
  const iso = (t) => { const d = new Date(t); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); };
  const addMonths = (m, k) => { const t = +m.slice(0, 4) * 12 + (+m.slice(5, 7) - 1) + k; return Math.floor(t / 12) + '-' + pad(t % 12 + 1); };
  const monthEnd = (m) => iso(utc(addMonths(m, 1) + '-01') - 864e5);
  const months = (from, to) => { const out = []; for (let m = from; m <= to; m = addMonths(m, 1)) out.push(m); return out; };
  const live = (list) => (list || []).filter((x) => !x.Deleted);

  const dueDate = (s, m) => m + '-' + pad(n(s.settings.deposit_day) || 28);

  /* Monthly amount: a one-month change wins, then the latest change that has started. */
  function rate(s, stream, m) {
    const mine = s.rates.filter((r) => r.Stream === stream);
    const once = mine.find((r) => r.Once && r.Month === m);
    if (once) return n(once.Amount);
    const on = mine.filter((r) => !r.Once && r.Month <= m).sort((a, b) => (a.Month < b.Month ? 1 : -1))[0];
    return on ? n(on.Amount) : 0;
  }
  function deposit(s, m, stream) {
    const d = s.deposits.find((x) => x.Month === m && x.Stream === stream && x.Status);
    return d ? { status: d.Status, amount: d.Status === 'received' ? n(d.Amount) : 0, date: d.Date }
      : { status: 'waiting', amount: rate(s, stream, m), date: dueDate(s, m) };
  }

  /* T-bill: pay less now, get the face value back. Cost is shared by face value.
     Fixed deposit: put in a principal, get it back plus profit. Profit is shared by principal. */
  function invest(i) {
    const put = OWNERS.map((o) => n(i[cap(o)])), total = put.reduce((a, b) => a + b, 0);
    const part = put.filter((x) => x > 0).length || 1;
    const fee = n(i.Fee), each = Math.round(fee / part * 1000) / 1000;
    const len = i.Start && i.Maturity ? days(i.Start, i.Maturity) : 0;
    let cost, profit;
    if (i.Kind === 'tbill') { cost = n(i.Debit) - fee; profit = total - cost; }
    else {
      cost = total;
      profit = i.Received ? n(i.Profit) : (i.Expected !== '' && i.Expected != null ? n(i.Expected) : total * n(i.Rate) / 100 * len / 365);
    }
    const own = {}; let first = true;
    OWNERS.forEach((o, k) => {
      const sh = total ? put[k] / total : 0;
      let f = 0; if (put[k] > 0) { f = first ? fee - each * (part - 1) : each; first = false; }
      own[o] = { put: put[k], cost: cost * sh, profit: profit * sh, fee: f };
    });
    const yearly = cost > 0 && len > 0 ? (i.Kind === 'fd' && !i.Received && !(n(i.Expected)) ? n(i.Rate) / 100 : profit / cost * (i.Kind === 'tbill' ? 360 : 365) / len) : 0; // T-bill rates are quoted on a 360-day year
    return { cost, profit, fee, total, back: cost + profit, days: len, yearly, own };
  }
  const cap = (o) => o[0].toUpperCase() + o.slice(1);

  /* Gold is either a gift (its ID starts with "gift-") or bought with Zeyad's savings.
     Gold bought since the start month comes out of his savings; earlier gold is already in the starting balance. */
  const isGift = (g) => String(g.ID).startsWith('gift-');
  const paidGold = (s) => live(s.gold).filter((g) => !isGift(g) && g.Date >= s.settings.start_month + '-01');

  /* Where everyone stands on a date. After today it adds deposits still due and profit still to come. */
  function position(s, D, today) {
    const future = D > today, out = {};
    OWNERS.forEach((o) => { out[o] = { total: n(s.settings['start_' + o]), invested: 0, deposits: 0, profit: 0, fees: 0, extra: 0, out: 0 }; });
    const last = D.slice(0, 7);
    months(s.settings.start_month, last).forEach((m) => STREAMS.forEach((st) => {
      const d = deposit(s, m, st.id);
      if (d.status === 'skipped' || d.date > D || (d.status === 'waiting' && !future)) return;
      out[st.owner].total += d.amount; out[st.owner].deposits += d.amount;
    }));
    live(s.moves).forEach((x) => {
      if (x.Date > D || !out[x.Owner]) return;
      const a = n(x.Amount);
      if (x.Type === 'withdrawal') { out[x.Owner].total -= a; out[x.Owner].out += a; } else { out[x.Owner].total += a; out[x.Owner].extra += a; }
    });
    paidGold(s).forEach((g) => { if (g.Date <= D) out.zeyad.total -= n(g.Cost); });
    live(s.investments).forEach((i) => {
      if (!i.Start || i.Start > D) return;
      const v = invest(i), ended = i.Received ? i.Received <= D : (future && i.Maturity <= D);
      OWNERS.forEach((o) => {
        const p = out[o], w = v.own[o];
        p.total -= w.fee; p.fees += w.fee;
        if (ended) { p.total += w.profit; p.profit += w.profit; } else p.invested += w.cost;
      });
    });
    const all = { total: 0, invested: 0, deposits: 0, profit: 0, fees: 0, extra: 0, out: 0 };
    OWNERS.forEach((o) => { out[o].cash = out[o].total - out[o].invested; Object.keys(all).forEach((k) => { all[k] += out[o][k]; }); });
    all.cash = all.total - all.invested;
    out.all = all;
    return out;
  }

  function goldWeight(s, D) { return live(s.gold).filter((g) => !D || g.Date <= D).reduce((a, g) => a + n(g.Weight), 0); }

  function zakatDates(s, count) {
    const out = []; let d = s.settings.zakat_first;
    for (let k = 0; k < count && d; k++) {
      out.push(d);
      const m = addMonths(d.slice(0, 7), 12), day = Math.min(+d.slice(8), +monthEnd(m).slice(8));
      d = iso(utc(m + '-' + pad(day)) + n(s.settings.zakat_shift) * 864e5);
    }
    return out;
  }
  function zakat(s, D, today) {
    const year = D.slice(0, 4), lock = s.zakatGold.find((z) => String(z.Year) === year && n(z.Price) > 0);
    const price = lock ? n(lock.Price) : (n(s.goldPrice) || null), weight = goldWeight(s, D);
    const p = position(s, D, today), r = n(s.settings.zakat_rate), out = { year, date: D, price, locked: !!lock, weight, gold: weight * (price || 0), rate: r, total: 0, own: {} };
    OWNERS.forEach((o) => {
      const base = p[o].total + (o === 'zeyad' ? out.gold : 0);
      out.own[o] = { savings: p[o].total, base, due: Math.max(0, base * r) }; out.total += out.own[o].due;
    });
    return out;
  }

  /* Money that sits in the wrong person's account. It never changes anyone's savings, only who holds the cash. */
  const debts = (s, inv) => live(s.debts).filter((d) => !d.Settled && (!inv || d.Investment === inv));
  const owed = (s, o) => debts(s).reduce((a, d) => a + (d.To === o ? n(d.Amount) : d.From === o ? -n(d.Amount) : 0), 0);
  /* When an investment pays out to the person who is owed: what they pass on to each of the others. */
  function payout(s, i) {
    const list = debts(s, i.ID), to = list.length ? list[0].To : null; if (!to || list.some((d) => d.To !== to)) return null;
    const v = invest(i);
    return { to, back: v.back, rows: OWNERS.filter((o) => o !== to && v.own[o].put).map((o) => { const share = v.own[o].cost + v.own[o].profit, off = list.filter((d) => d.From === o).reduce((a, d) => a + n(d.Amount), 0); return { o, share, off, send: share - off }; }) };
  }

  /* Bank balance reported by Spendly, next to what the app expects in that person's account. */
  function bankCheck(s, today) {
    const p = position(s, today, today);
    return OWNERS.map((o) => {
      const list = (s.bank || []).filter((b) => b.Owner === o); if (!list.length) return null;
      const bank = list.reduce((a, b) => a + n(b.Balance), 0), expect = p[o].cash - owed(s, o);
      return { o, list, bank, expect, diff: Math.round((bank - expect) * 1000) / 1000 };
    }).filter(Boolean);
  }

  /* One person's money, line by line, newest first. */
  function ledger(s, o, today) {
    const L = [];
    s.deposits.forEach((d) => { const st = STREAMS.find((x) => x.id === d.Stream); if (st && st.owner === o && d.Status === 'received') L.push({ date: d.Date, label: 'Monthly deposit' + (o === 'zeyad' ? ' from ' + cap(st.payer) : ''), amount: n(d.Amount) }); });
    live(s.moves).forEach((x) => { if (x.Owner === o) L.push({ date: x.Date, label: x.Note || (x.Type === 'withdrawal' ? 'Withdrawal' : o === 'zeyad' ? 'Gift' : 'Extra deposit'), amount: (x.Type === 'withdrawal' ? -1 : 1) * n(x.Amount) }); });
    live(s.investments).forEach((i) => {
      const w = invest(i).own[o]; if (!w.put) return;
      if (w.fee && i.Start <= today) L.push({ date: i.Start, label: i.Name + ' fee', amount: -w.fee });
      if (i.Received) L.push({ date: i.Received, label: i.Name + ' profit', amount: w.profit });
    });
    if (o === 'zeyad') paidGold(s).forEach((g) => L.push({ date: g.Date, label: 'Gold bought, ' + g.Weight + ' g', amount: -n(g.Cost) }));
    L.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    L.push({ date: s.settings.start_month + '-01', label: 'Starting balance', amount: n(s.settings['start_' + o]) });
    return L;
  }

  const Calc = { OWNERS, STREAMS, n, cap, days, iso, utc, addMonths, monthEnd, months, live, dueDate, rate, deposit, invest, position, isGift, paidGold, goldWeight, zakatDates, zakat, ledger, debts, owed, payout, bankCheck };
  if (typeof module !== 'undefined') module.exports = Calc; else root.Calc = Calc;
})(typeof window !== 'undefined' ? window : globalThis);
