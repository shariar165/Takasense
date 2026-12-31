// TakaSense calculation engine.
// Pure functions only: no DOM, no storage, no clock. "today" is always passed in,
// so every number the app shows can be tested in Node (see tests/engine.test.mjs).

/* ---------- dates (local calendar days as 'YYYY-MM-DD') ---------- */
const pad = n => String(n).padStart(2, '0');
export const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const ym = s => s.slice(0, 7);
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
export const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
const lastDay = (y, m) => new Date(y, m + 1, 0).getDate();
/** The given day of month, pulled back to the last day when the month is shorter. */
export const onDay = (month, day) => {
  const [y, m] = month.split('-').map(Number);
  return `${month}-${pad(Math.min(day, lastDay(y, m - 1)))}`;
};
export const addMonth = (month, n) => {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};
export const monthsApart = (a, b) => {
  const [y1, m1] = a.split('-').map(Number), [y2, m2] = b.split('-').map(Number);
  return (y2 - y1) * 12 + (m2 - m1);
};

export const money = n => Math.round((Number(n) || 0) * 100) / 100;
const sum = (list, f) => money(list.reduce((t, x) => t + (Number(f(x)) || 0), 0));

/* ---------- typing numbers ---------- */
const BN = '০১২৩৪৫৬৭৮৯';
export const toLatin = s => String(s ?? '').replace(/[০-৯]/g, c => BN.indexOf(c));
export const toBangla = s => String(s).replace(/[0-9]/g, c => BN[c]);
/** Accepts ১২,৫০০ / 12,500 / ৳12500. Returns NaN when it is not a plain amount. */
export function parseAmount(raw) {
  const s = toLatin(raw).replace(/[৳,\s]/g, '');
  return /^-?\d+(\.\d{1,2})?$/.test(s) ? Number(s) : NaN;
}

/* ---------- accounts ---------- */
/** How one transaction changes one account. Transfers never create income or spending. */
export function effect(tx, accountId) {
  let v = 0;
  if (tx.accountId === accountId) {
    if (['income', 'refund', 'borrow', 'collect', 'adjust'].includes(tx.type)) v += tx.amount;
    if (['expense', 'transfer', 'repay', 'lend'].includes(tx.type)) v -= tx.amount;
  }
  if (tx.type === 'transfer' && tx.toAccountId === accountId) v += tx.amount;
  return v;
}
export const balance = (state, account, upto = '9999-12-31') =>
  (account.opened || '0000') > upto ? 0
    : money((account.opening || 0) + sum(state.tx.filter(t => t.date <= upto), t => effect(t, account.id)));

/* ---------- salary ---------- */
export function salaryTotals(s) {
  const allowances = sum(s.allowances || [], a => a.amount);
  const extras = money((s.bonus || 0) + (s.overtime || 0) + (s.commission || 0));
  const gross = money((s.basic || 0) + allowances + extras);
  const leave = money(s.leave || 0);
  const loan = money(s.loan || 0);
  const other = money(s.other || 0);
  const deductions = money(leave + loan + other);
  return { basic: money(s.basic), allowances, extras, gross, leave, loan, other, deductions, net: money(gross - deductions) };
}
/** One day of unpaid leave as basic ÷ 30. Employers differ, so the form lets people overwrite it. */
export const leaveCut = (basic, days) => Math.round((basic || 0) / 30 * (days || 0));

/* ---------- debts ---------- */
export function outstanding(state, debt, upto = '9999-12-31') {
  if ((debt.opened || '0000') > upto) return 0;
  const paid = sum(state.tx.filter(t => t.date <= upto && t.debtId === debt.id && ['repay', 'collect'].includes(t.type)), t => t.amount)
    + sum(state.tx.filter(t => t.date <= upto && t.salary && t.salary.debtId === debt.id), t => t.salary.loan);
  return Math.max(0, money(debt.amount - paid));
}

/* ---------- pay cycle ---------- */
/**
 * The stretch of days the current money has to cover.
 * Ends the day before the next payday. Pay that arrives up to 7 days early
 * starts the next cycle early; otherwise the new month's rent would be ignored
 * while the new month's salary was already being counted.
 */
export function cycle(state, today) {
  const day = state.profile.payday || 1;
  let last = onDay(ym(today), day);
  if (last > today) last = onDay(addMonth(ym(today), -1), day);
  let next = onDay(addMonth(ym(last), 1), day);
  const regular = state.tx.filter(t => t.type === 'income' && t.regular && t.date <= today).map(t => t.date).sort();
  const early = regular.find(d => d >= addDays(next, -7) && d > last);
  if (early) return { start: early, end: onDay(addMonth(ym(next), 1), day), waiting: false };
  const forThis = regular.find(d => d >= addDays(last, -7) && d <= last);
  return {
    start: forThis || last,
    end: next,
    waiting: !!state.profile.expectsPay && !regular.some(d => d >= addDays(last, -7)),
  };
}

/* ---------- commitments ---------- */
/** Unpaid monthly dates from `since` up to, not including, `end`. Older unpaid ones stay as overdue. */
function occurrences(since, day, end, isDone) {
  const out = [];
  for (let m = ym(since); m <= ym(end); m = addMonth(m, 1)) {
    const due = onDay(m, day);
    if (due >= since && due < end && !isDone(m)) out.push({ period: m, due });
  }
  return out;
}
export function dueItems(state, today, end) {
  const items = [];
  for (const b of state.bills) {
    const done = m => (b.skips || []).includes(m) || state.tx.some(t => t.billId === b.id && t.period === m);
    for (const o of occurrences(b.since, b.day, end, done))
      items.push({ kind: 'bill', id: b.id, name: b.name, amount: b.amount, overdue: o.due < today, ...o });
  }
  for (const d of state.debts) {
    // Installments the employer already takes from salary must not be taken a second time.
    if (d.dir !== 'owe' || !d.installment || d.viaPayroll) continue;
    let left = outstanding(state, d);
    const done = m => (d.skips || []).includes(m) || state.tx.some(t => t.debtId === d.id && t.period === m);
    for (const o of occurrences(d.since, d.day || 1, end, done)) {
      const amount = Math.min(d.installment, left);
      if (amount <= 0) break;
      left = money(left - amount);
      items.push({ kind: 'debt', id: d.id, name: d.name, amount, overdue: o.due < today, ...o });
    }
  }
  for (const p of state.periodic) {
    if (p.due < end) items.push({ kind: 'periodic', id: p.id, name: p.name, amount: p.amount, due: p.due, period: ym(p.due), overdue: p.due < today });
  }
  return items.sort((a, b) => a.due.localeCompare(b.due));
}

/** Set aside a little every month for a cost that comes once in a while. */
export function reserve(p, today) {
  const months = Math.max(1, monthsApart(ym(p.start), ym(p.due)));
  const already = p.saved || 0;
  const monthly = Math.ceil(Math.max(0, p.amount - already) / months);
  const passed = Math.min(months, Math.max(0, monthsApart(ym(p.start), ym(today))) + 1);
  return { monthly, held: Math.min(p.amount, money(already + monthly * passed)) };
}

export const counts = t => t.type === 'expense' && !t.refunded; // money that came back was not spending

/* ---------- Safe-to-Spend ---------- */
export function safeToSpend(state, today) {
  const c = cycle(state, today);
  const spendable = state.accounts.filter(a => a.spendable);
  const available = sum(spendable, a => balance(state, a));
  const due = dueItems(state, today, c.end);
  const commitments = sum(due, d => d.amount);

  const budgets = state.budgets.map(b => {
    const spent = sum(state.tx.filter(t => counts(t) && t.category === b.category && t.date >= c.start && !t.billId && !t.periodicId), t => t.amount);
    return { ...b, spent, left: Math.max(0, money(b.amount - spent)) };
  });
  const essentials = sum(budgets, b => b.left);

  const reserves = state.periodic.filter(p => p.due >= c.end).map(p => ({ id: p.id, name: p.name, due: p.due, ...reserve(p, today) }));
  const reserved = sum(reserves, r => r.held);

  // Goal money only needs protecting when it sits in an account you spend from.
  const goals = state.goals.filter(g => { const a = state.accounts.find(x => x.id === g.accountId); return !a || a.spendable; });
  const goalMoney = sum(goals, g => g.saved);

  const buffer = money(state.profile.buffer || 0);
  const safe = money(available - commitments - essentials - reserved - goalMoney - buffer);
  const days = Math.max(1, daysBetween(today, c.end));
  return { available, commitments, essentials, reserved, goalMoney, buffer, safe, days, perDay: Math.floor(Math.max(0, safe) / days), cycle: c, due, budgets, reserves, goals };
}

/** What a normal month leaves over once every known obligation is met. */
export function monthlyRoom(state, today) {
  const income = money(state.salary?.basic ? salaryTotals(state.salary).net : state.profile.monthlyIncome || 0);
  const bills = sum(state.bills, b => b.amount);
  const debts = sum(state.debts.filter(d => d.dir === 'owe' && !d.viaPayroll && outstanding(state, d) > 0), d => d.installment || 0);
  const budgets = sum(state.budgets, b => b.amount);
  const reserves = sum(state.periodic, p => reserve(p, today).monthly);
  return { income, bills, debts, budgets, reserves, room: money(income - bills - debts - budgets - reserves) };
}

/** "Can I buy this?" answered with the consequences, not only yes or no. */
export function canAfford(state, today, price) {
  const s = safeToSpend(state, today);
  if (price <= s.safe) {
    const left = money(s.safe - price);
    return { ok: true, price, safe: s.safe, left, perDay: Math.floor(left / s.days), days: s.days, hits: [], end: s.cycle.end };
  }
  // Who would lose money first, from the easiest to postpone to the hardest.
  let gap = money(price - Math.max(0, s.safe));
  const hits = [];
  for (const [key, amount] of [['goalMoney', s.goalMoney], ['buffer', s.buffer], ['reserved', s.reserved], ['essentials', s.essentials], ['commitments', s.commitments]]) {
    const take = Math.min(gap, amount);
    if (take > 0) hits.push({ key, amount: money(take) });
    gap = money(gap - take);
    if (gap <= 0) break;
  }
  const room = monthlyRoom(state, today).room;
  return {
    ok: false, price, safe: s.safe, short: money(price - s.safe), hits, days: s.days, end: s.cycle.end,
    noCash: price > s.available, room,
    months: room > 0 ? Math.ceil((price - s.safe) / room) : null,
  };
}

/* ---------- goals ---------- */
export function goalPlan(g, today) {
  const left = Math.max(0, money(g.target - g.saved));
  const months = g.date ? Math.max(1, monthsApart(ym(today), ym(g.date))) : null;
  return { left, pct: g.target > 0 ? Math.min(100, Math.round(g.saved / g.target * 1000) / 10) : 0, months, monthly: months && left ? Math.ceil(left / months) : 0, late: !!g.date && g.date < today && left > 0 };
}

/* ---------- reports ---------- */
export function period(state, prefix) {
  const tx = state.tx.filter(t => t.date.startsWith(prefix));
  const inc = tx.filter(t => t.type === 'income'), exp = tx.filter(counts);
  const slips = inc.filter(t => t.salary).map(t => salaryTotals(t.salary));
  const nature = { fixed: 0, variable: 0, periodic: 0, onetime: 0 }, category = {}, scope = {};
  for (const t of exp) {
    nature[t.nature || 'variable'] = money((nature[t.nature || 'variable'] || 0) + t.amount);
    category[t.category] = money((category[t.category] || 0) + t.amount);
    scope[t.scope || 'personal'] = money((scope[t.scope || 'personal'] || 0) + t.amount);
  }
  const income = sum(inc, t => t.amount), expense = sum(exp, t => t.amount);
  const repaid = sum(tx.filter(t => t.type === 'repay'), t => t.amount);
  const investIds = new Set(state.accounts.filter(a => ['investment', 'deposit'].includes(a.kind)).map(a => a.id));
  return {
    income, expense, repaid, left: money(income - expense - repaid),
    salaryNet: sum(slips, s => s.net), gross: sum(slips, s => s.gross), deductions: sum(slips, s => s.deductions),
    allowancesBonuses: sum(slips, s => s.allowances + s.extras), leave: sum(slips, s => s.leave), payrollLoan: sum(slips, s => s.loan),
    invested: sum(tx.filter(t => t.type === 'transfer' && investIds.has(t.toAccountId) && !investIds.has(t.accountId)), t => t.amount),
    nature, category, scope, count: inc.length + exp.length,
  };
}
export function year(state, y, today) {
  const months = Array.from({ length: 12 }, (_, i) => ({ month: `${y}-${pad(i + 1)}`, ...period(state, `${y}-${pad(i + 1)}`) }));
  const live = months.filter(m => m.count);
  const total = period(state, String(y));
  const top = (k) => live.reduce((a, b) => (!a || b[k] > a[k] ? b : a), null);
  const avg = k => live.length ? Math.round(sum(live, m => m[k]) / live.length) : 0;
  const end = `${y}-12-31` < today ? `${y}-12-31` : today;
  return {
    months, total, used: live.length, avgIncome: avg('income'), avgExpense: avg('expense'),
    topIncome: top('income'), topExpense: top('expense'),
    worthStart: netWorth(state, `${y - 1}-12-31`).net, worthEnd: netWorth(state, end).net,
  };
}
export function netWorth(state, upto = '9999-12-31') {
  const accounts = sum(state.accounts, a => balance(state, a, upto));
  const lent = sum(state.debts.filter(d => d.dir === 'lent'), d => outstanding(state, d, upto));
  const owed = sum(state.debts.filter(d => d.dir === 'owe'), d => outstanding(state, d, upto));
  return { accounts, lent, owed, net: money(accounts + lent - owed) };
}

/** Compare like with like: this month so far against the same days of last month. */
export function changes(state, today) {
  const m = ym(today), prev = addMonth(m, -1), cut = onDay(prev, Number(today.slice(8)));
  const by = (from, to) => { const o = {}; for (const t of state.tx) if (counts(t) && !['fixed', 'onetime', 'periodic'].includes(t.nature) && t.date >= from && t.date <= to) o[t.category] = money((o[t.category] || 0) + t.amount); return o; };
  const now = by(`${m}-01`, today), before = by(`${prev}-01`, cut);
  return Object.keys({ ...now, ...before })
    .map(category => ({ category, now: now[category] || 0, before: before[category] || 0 }))
    .map(x => ({ ...x, diff: money(x.now - x.before) }))
    .filter(x => x.before > 0 && Math.abs(x.diff) >= 300 && Math.abs(x.diff) / x.before >= 0.25)
    .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
}
/** Estimate from the last three finished months. Needs at least two months with records. */
export function forecast(state, today) {
  const seen = {};
  for (let i = 1; i <= 3; i++) {
    const p = period(state, addMonth(ym(today), -i));
    if (!p.count) continue;
    for (const t of new Set(state.tx.filter(t => counts(t) && t.nature === 'variable' && ym(t.date) === addMonth(ym(today), -i)).map(t => t.category)))
      (seen[t] ||= []).push(p.category[t]);
  }
  return Object.entries(seen).filter(([, v]) => v.length >= 2)
    .map(([category, v]) => ({ category, low: Math.min(...v), high: Math.max(...v), avg: Math.round(v.reduce((a, b) => a + b, 0) / v.length) }))
    .sort((a, b) => b.avg - a.avg);
}

/* ---------- one-line entry ---------- */
const WORDS = {
  groceries: 'bazar bajar bazaar grocery groceries বাজার মুদি chal চাল dal ডাল mach মাছ sobji সবজি',
  eating: 'lunch dinner breakfast nasta nashta cha tea coffee burger biryani restaurant food khabar নাস্তা চা কফি খাবার লাঞ্চ ডিনার বিরিয়ানি রেস্টুরেন্ট হোটেল',
  transport: 'bus rickshaw riksha rikshaw cng uber pathao metro train fare bhara transport বাস রিকশা সিএনজি উবার পাঠাও মেট্রো ট্রেন ভাড়া যাতায়াত',
  medicine: 'medicine osudh oshudh doctor pharmacy ওষুধ ঔষধ ডাক্তার ফার্মেসি',
  recharge: 'recharge flexiload mb minute রিচার্জ ফ্লেক্সিলোড এমবি',
  shopping: 'shopping dress shirt shoes jama kapor শপিং জামা কাপড় জুতা শার্ট',
  utilities: 'electricity bidyut current gas water বিদ্যুৎ গ্যাস পানি কারেন্ট',
  internet: 'internet wifi broadband ইন্টারনেট ওয়াইফাই',
  education: 'book books khata tuition course exam বই খাতা কোচিং পরীক্ষা',
  family: 'family ma baba amma abba পরিবার মা বাবা আম্মা আব্বা',
};
const INCOME = 'received income got pelam paisi beton salary আয় পেলাম পেয়েছি বেতন টিউশনি'.split(' ');
const ALIAS = { bkash: 'bkash বিকাশ', nagad: 'nagad নগদ', rocket: 'rocket রকেট', cash: 'cash নগদে হাতে ক্যাশ', bank: 'bank ব্যাংক card কার্ড' };
/** "bazar 500 bkash" or "রিকশা ৬০" → a draft the user still confirms. Null when there is no amount. */
export function readLine(text, accounts) {
  const tokens = toLatin(text).toLowerCase().normalize('NFC').split(/[\s;]+/).filter(Boolean);
  let amount = NaN; const rest = [];
  for (const t of tokens) {
    const v = parseAmount(t.replace(/(tk|taka|টাকা|\/-)$/i, ''));
    if (Number.isNaN(amount) && v > 0) amount = v; else if (!['tk', 'taka', 'টাকা'].includes(t)) rest.push(t);
  }
  if (!(amount > 0)) return null;
  const has = (list, w) => list.normalize('NFC').split(' ').includes(w);
  let account = null, category = null; const income = rest.some(w => INCOME.map(x => x.normalize('NFC')).includes(w)); const note = [];
  for (const w of rest) {
    const byName = accounts.find(a => a.name.toLowerCase().normalize('NFC') === w) ||
      accounts.find(a => Object.entries(ALIAS).some(([k, list]) => has(list, w) && (a.name.toLowerCase().includes(k) || has(list, a.name.toLowerCase().normalize('NFC')) || a.kind === k)));
    if (!account && byName) { account = byName.id; continue; }
    category ||= Object.keys(WORDS).find(k => has(WORDS[k], w)) || null;
    note.push(w);
  }
  return { type: income ? 'income' : 'expense', amount, accountId: account, category: income ? 'other_income' : category || 'other', note: note.join(' ') };
}

/* ---------- pasted wallet message ---------- */
/**
 * Reads a bKash / Nagad / Rocket style SMS that the user pastes in. Wording differs between
 * services and changes over time, so this only prepares a draft and never saves by itself.
 */
export function readSMS(text, accounts) {
  const s = toLatin(text).replace(/\s+/g, ' ');
  const amt = re => { const m = s.match(re); return m ? Number(m[1].replace(/,/g, '')) : null; };
  const N = '(?:Tk|BDT|৳)\\.?\\s*([\\d,]+(?:\\.\\d{1,2})?)';
  const fee = amt(new RegExp('(?:fee|charge)\\s*:?\\s*' + N, 'i')) || 0;
  const after = amt(new RegExp('balance\\s*:?\\s*' + N, 'i'));
  const amount = amt(new RegExp('(?:amount\\s*:?\\s*|received\\s+(?:payment\\s+|deposit\\s+(?:of\\s+)?)?|payment\\s+(?:of\\s+)?|cash\\s*(?:out|in)\\s+|send\\s*money\\s+(?:of\\s+)?|sent\\s+|recharge\\s+(?:request\\s+of\\s+)?|bill\\s+|add\\s*money\\s+(?:of\\s+)?)' + N, 'i'));
  const trx = (s.match(/(?:TrxID|TxnID|Trx\s*ID|Txn\s*ID)\s*:?\s*([A-Z0-9]{6,})/i) || [])[1];
  if (!(amount > 0) || !(trx || after !== null)) return null;
  const kind = /cash\s*out/i.test(s) ? 'transfer' : /cash\s*in|add\s*money|received|deposit/i.test(s) ? 'income' : 'expense';
  const from = /nagad/i.test(s) ? 'nagad' : /rocket|dbbl/i.test(s) ? 'rocket' : 'bkash';
  const wallets = accounts.filter(a => a.kind === 'mfs');
  const wallet = wallets.find(a => a.name.toLowerCase().includes(from) || ALIAS[from].split(' ').includes(a.name)) || wallets[0];
  const d = s.match(/(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/);
  const date = d && +d[2] <= 12 && +d[1] <= 31 ? `${d[3]}-${pad(+d[2])}-${pad(+d[1])}` : null;
  return {
    type: kind, amount, fee, after, trx: trx || null, date, accountId: wallet?.id || null,
    toAccountId: kind === 'transfer' ? accounts.find(a => a.kind === 'cash')?.id || null : null,
    category: kind === 'income' ? 'other_income' : /recharge/i.test(s) ? 'recharge' : /bill/i.test(s) ? 'utilities' : 'other',
    note: [/recharge/i.test(s) ? 'Recharge' : /cash\s*out/i.test(s) ? 'Cash out' : /payment/i.test(s) ? 'Payment' : /send|sent/i.test(s) ? 'Send money' : /received/i.test(s) ? 'Received' : '', trx].filter(Boolean).join(' '),
    seen: false,
  };
}

/** Days since the person last confirmed real balances. The headline number is only as good as this. */
export const staleDays = (state, today) => state.checked ? Math.max(0, daysBetween(state.checked, today)) : null;

/* ---------- export ---------- */
export function toCSV(state, label = x => x) {
  const name = id => state.accounts.find(a => a.id === id)?.name || '';
  // A leading apostrophe stops spreadsheet programs from running a note as a formula.
  const cell = v => { let s = String(v ?? ''); if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const head = ['Date', 'Type', 'Amount (BDT)', 'Category', 'Kind', 'For', 'Account', 'To account', 'Note', 'Gross salary', 'Payroll deductions'];
  const rows = [...state.tx].sort((a, b) => a.date.localeCompare(b.date)).map(t => {
    const s = t.salary && salaryTotals(t.salary);
    return [t.date, t.type, t.amount, t.category ? label(t.category) : '', t.type === 'expense' ? t.nature || '' : '', t.type === 'expense' ? t.scope || '' : '', name(t.accountId), name(t.toAccountId), t.note || '', s ? s.gross : '', s ? s.deductions : ''];
  });
  return '\ufeff' + [head, ...rows].map(r => r.map(cell).join(',')).join('\r\n');
}

/* ---------- shape ---------- */
export const emptyState = () => ({
  v: 1, ready: false,
  profile: { name: '', role: 'salaried', home: 'rent', payday: 1, buffer: 0, expectsPay: false, monthlyIncome: 0 },
  prefs: { lang: 'en', digits: 'en' },
  salary: null, checked: null, accounts: [], tx: [], bills: [], budgets: [], periodic: [], goals: [], debts: [],
});
/** Refuse a backup that would break the calculations instead of loading half of it. */
export function checkState(s) {
  if (!s || typeof s !== 'object' || s.v !== 1) return null;
  const base = emptyState(), lists = ['accounts', 'tx', 'bills', 'budgets', 'periodic', 'goals', 'debts'];
  if (!lists.every(k => Array.isArray(s[k]) && s[k].every(x => x && typeof x === 'object'))) return null;
  const date = d => /^\d{4}-\d{2}-\d{2}$/.test(d), num = n => typeof n === 'number' && Number.isFinite(n), id = x => typeof x === 'string' && /^[\w-]{1,40}$/.test(x);
  if (!s.tx.every(t => id(t.id) && date(t.date) && num(t.amount))) return null;
  if (!s.accounts.every(a => id(a.id) && num(a.opening) && typeof a.name === 'string')) return null;
  if (!s.bills.every(b => id(b.id) && num(b.amount) && num(b.day) && date(b.since))) return null;
  if (!s.periodic.every(p => id(p.id) && num(p.amount) && date(p.due) && date(p.start))) return null;
  if (!s.debts.every(d => id(d.id) && num(d.amount) && (!d.installment || date(d.since)))) return null;
  if (!s.goals.every(g => id(g.id) && num(g.target) && num(g.saved))) return null;
  if (!s.budgets.every(b => typeof b.category === 'string' && num(b.amount))) return null;
  return { ...base, ...s, profile: { ...base.profile, ...s.profile }, prefs: { ...base.prefs, ...s.prefs } };
}
