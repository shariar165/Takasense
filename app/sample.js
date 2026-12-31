// Made-up records so the app can be explored before typing anything. Always mid pay-cycle.
import { iso, parse, addDays, addMonth, onDay, ym, emptyState, effect, leaveCut, salaryTotals } from './engine.js';

export function sample(today, lang = 'en', digits = 'en') {
  const L = (en, bn) => lang === 'en' ? en : bn;
  let seed = 7, n = 0; const rnd = (a, b, step = 10) => { seed = (seed * 16807) % 2147483647; return Math.round((a + (b - a) * (seed / 2147483647)) / step) * step; };
  const s = emptyState(), id = p => p + ++n;
  const pay = Math.min(28, parse(addDays(today, -9)).getDate()), day = k => ((pay - 1 + k) % 28) + 1;
  s.ready = true; s.sample = true; s.checked = addDays(today, -1);
  s.prefs = { lang, digits };
  s.profile = { ...s.profile, role: 'salaried', home: 'rent', payday: pay, buffer: 2000, expectsPay: true };
  const slip = { basic: 24000, allowances: [{ k: 'house', amount: 6000 }, { k: 'medical', amount: 1500 }, { k: 'transport', amount: 1500 }], bonus: 0, overtime: 0, commission: 0, leave: 0, loan: 0, other: 500 };
  s.salary = { ...slip, accountId: 'bank' };
  const acc = (i, name, kind, spendable) => ({ id: i, name, kind, spendable, opening: 0, opened: onDay(addMonth(ym(today), -13), 1) });
  s.accounts = [acc('cash', L('Cash', 'নগদ টাকা'), 'cash', true), acc('bkash', 'bKash', 'mfs', true), acc('bank', L('Bank', 'ব্যাংক'), 'bank', true), acc('dps', 'DPS', 'deposit', false)];
  s.bills = [
    { id: 'rent', name: L('House rent', 'বাড়ি ভাড়া'), category: 'rent', amount: 9000, day: day(14), accountId: 'bank' },
    { id: 'net', name: L('Internet', 'ইন্টারনেট'), category: 'internet', amount: 800, day: day(12), accountId: 'bkash' },
    { id: 'power', name: L('Electricity and gas', 'বিদ্যুৎ ও গ্যাস'), category: 'utilities', amount: 1500, day: day(17), accountId: 'bkash' },
    { id: 'home', name: L('Money to parents', 'বাবা-মাকে পাঠানো'), category: 'family', amount: 5000, day: day(3), accountId: 'bkash' },
  ];
  s.budgets = [{ category: 'groceries', amount: 5500 }, { category: 'transport', amount: 2000 }];
  s.debts = [
    { id: 'loan', dir: 'owe', name: L('Office loan', 'অফিসের ঋণ'), amount: 24000, installment: 2000, day: day(20), opened: onDay(addMonth(ym(today), -6), 1) },
    { id: 'lent', dir: 'lent', name: L('Lent to Rafi', 'রাফিকে ধার'), amount: 3000, opened: addDays(today, -40) },
  ];
  const start = addMonth(ym(today), -12);
  for (let i = 0; i <= 12; i++) {
    const p0 = addMonth(start, i), payDate = onDay(p0, pay); if (payDate > today) break;
    const at = k => addDays(payDate, k), end = addDays(onDay(addMonth(p0, 1), pay), -1);
    const put = o => { if (o.date <= today && o.date <= end) s.tx.push({ id: id('t'), ...o }); };
    const spend = (k, amount, category, accountId, note = '', nature = 'variable', more = {}) => put({ type: 'expense', date: at(k), amount, category, accountId, note, nature, scope: 'personal', ...more });
    const raise = i < 5 ? 2000 : 0;
    const x = { ...slip, basic: slip.basic - raise, bonus: i === 3 || i === 5 ? 12000 : 0, overtime: [0, 1200, 0, 800, 0, 0, 1500, 0, 900, 0, 1600, 0, 1200][i] };
    if (i === 8) x.leave = leaveCut(x.basic, 2);
    const net = salaryTotals(x).net;
    put({ type: 'income', date: payDate, amount: net, category: 'salary', accountId: 'bank', note: '', regular: true, salary: x });
    put({ type: 'transfer', date: at(0), amount: 6800, accountId: 'bank', toAccountId: 'cash', note: '' });
    put({ type: 'transfer', date: at(1), amount: 10000, accountId: 'bank', toAccountId: 'bkash', note: '' });
    put({ type: 'transfer', date: at(2), amount: 3500, accountId: 'bank', toAccountId: 'dps', note: '' });
    for (const b of s.bills) {
      const k = [...Array(31).keys()].find(k => at(k) <= end && Number(at(k).slice(8)) === b.day);
      if (k !== undefined) spend(k, b.id === 'power' ? rnd(1100, 2100) : b.amount - (b.id === 'rent' && i < 6 ? 500 : 0), b.category, b.accountId, b.name, 'fixed', { billId: b.id, period: ym(at(k)), scope: b.id === 'home' ? 'family' : 'household' });
    }
    if (i >= 6) { const k = [...Array(31).keys()].find(k => Number(at(k).slice(8)) === s.debts[0].day); put({ type: 'repay', date: at(k), amount: 2000, debtId: 'loan', accountId: 'bank', period: ym(at(k)), note: s.debts[0].name }); }
    for (const k of [1, 5, 8, 13, 18, 22, 26]) spend(k, rnd(450, 980), 'groceries', 'cash', L('Bazar', 'বাজার'), 'variable', { scope: 'household' });
    for (const k of [2, 6, 11, 16, 21, 25]) spend(k, rnd(150, i === 12 ? 620 : 420), 'transport', 'cash', L('Bus and rickshaw', 'বাস ও রিকশা'));
    for (const k of [4, 7, 15, 24]) spend(k, rnd(150, 560), 'eating', 'bkash', L('Eating out', 'বাইরে খাওয়া'));
    spend(6, 299, 'recharge', 'bkash', L('Mobile recharge', 'মোবাইল রিচার্জ'));
    if (i % 3 === 1) spend(10, rnd(400, 1500), 'medicine', 'cash');
    if (i % 2 === 0 && i !== 12) spend(17, rnd(800, 2400), 'shopping', 'bkash');
    if (i === 3) spend(12, 9500, 'eid', 'bank', L('Eid shopping', 'ঈদের কেনাকাটা'), 'periodic', { scope: 'family' });
    if (i === 5) spend(16, 15000, 'eid', 'bank', L('Qurbani share', 'কোরবানির ভাগ'), 'periodic', { scope: 'family' });
    if (i === 9) spend(9, 13500, 'gadgets', 'bank', L('Phone', 'ফোন'), 'onetime');
  }
  s.bills.forEach(b => { b.since = onDay(start, pay); });
  s.debts[0].since = s.debts[0].opened;
  // Earlier unpaid dates in the first sample month would look overdue, so start each bill at its first payment.
  s.bills.forEach(b => { b.since = s.tx.filter(t => t.billId === b.id).map(t => t.date).sort()[0]; });
  s.debts[0].since = s.tx.filter(t => t.debtId === 'loan').map(t => t.date).sort()[0];
  s.periodic = [
    { id: 'eid', name: L('Eid shopping', 'ঈদের কেনাকাটা'), category: 'eid', amount: 10000, every: 12, start: addDays(today, -62), due: iso(new Date(parse(today).getFullYear(), parse(today).getMonth() + 4, 12)), saved: 0, accountId: 'bank' },
    { id: 'ins', name: L('Life insurance', 'জীবন বিমা'), category: 'insurance', amount: 6000, every: 12, start: addDays(today, -31), due: iso(new Date(parse(today).getFullYear(), parse(today).getMonth() + 9, 5)), saved: 0, accountId: 'bank' },
  ];
  s.goals = [{ id: 'laptop', name: L('Laptop', 'ল্যাপটপ'), target: 60000, saved: 16500, date: iso(new Date(parse(today).getFullYear() + 1, parse(today).getMonth() + 4, 1)), accountId: 'dps' }];
  const want = { cash: 3150, bkash: 4820, bank: 26400, dps: 52000 };
  for (const a of s.accounts) a.opening = Math.round(want[a.id] - s.tx.reduce((t, x) => t + effect(x, a.id), 0));
  s.tx.sort((a, b) => a.date.localeCompare(b.date));
  return s;
}

/** Switch the made-up names between languages without losing what was changed while exploring. */
export function translate(s, today, lang) {
  const from = sample(today, lang === 'en' ? 'bn' : 'en'), to = sample(today, lang), map = new Map();
  for (const k of ['accounts', 'bills', 'debts', 'periodic', 'goals', 'tx']) from[k].forEach((x, i) => { for (const f of ['name', 'note']) if (x[f]) map.set(x[f], to[k][i][f]); });
  for (const k of ['accounts', 'bills', 'debts', 'periodic', 'goals', 'tx']) for (const x of s[k]) for (const f of ['name', 'note']) if (map.has(x[f])) x[f] = map.get(x[f]);
}
