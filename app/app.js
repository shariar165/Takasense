import * as E from './engine.js';
import * as store from './store.js';
import { sample, translate } from './sample.js';
import { prefs, L, M, num, tk, plain, short, month, monthYear, date, fullDate, days, months, SPEND, EARN, NATURE, SCOPE, KIND, HOME, ROLE, word, cat, options } from './words.js';

const $ = (q, root = document) => root.querySelector(q);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const uid = () => crypto.randomUUID().slice(0, 13);
const today = () => E.iso(new Date());
const demo = new URLSearchParams(location.search).has('demo');

let st = null;                       // the whole book
const view = { month: null, year: null, type: 'all', find: '', setup: 0, price: '', limit: 60 };
const main = $('#main'), dlg = $('#dialog');

/* ---------- saving ---------- */
async function persist() {
  try { await store.save(st); } catch { toast(L('Could not save. Your browser may be out of space or in private mode.', 'সংরক্ষণ করা যায়নি। ব্রাউজারে জায়গা নেই অথবা প্রাইভেট মোড চালু।')); }
}
function commit(change, message) {
  const before = JSON.stringify(st);
  change(st); st.tx.sort((a, b) => a.date.localeCompare(b.date));
  persist(); render();
  if (message) toast(message, () => { st = JSON.parse(before); persist(); render(); });
}
let toastTimer;
function toast(text, undo) {
  const t = $('#toast'); t.innerHTML = `<span>${esc(text)}</span>${undo ? `<button id="undo">${L('Undo', 'ফিরিয়ে নিন')}</button>` : ''}`; t.hidden = false;
  if (undo) $('#undo').onclick = () => { t.hidden = true; undo(); };
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 6500);
}

/* ---------- forms ---------- */
const accountOptions = (list = st.accounts) => list.map(a => [a.id, a.name]);
/** One dialog for every form: fields in, clean values out, errors beside the field that caused them. */
function form({ title, intro = '', fields, value = {}, submit = L('Save', 'সংরক্ষণ'), live, onSave, onDelete, deleteText }) {
  const one = f => {
    const v = value[f.k] ?? f.def ?? '', id = `f-${f.k}`, label = `<label for="${id}">${esc(f.label)}</label>`;
    let c;
    if (f.type === 'select') c = `${label}<select id="${id}">${f.options.map(([o, t]) => `<option value="${esc(o)}" ${String(o) === String(v) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
    else if (f.type === 'check') c = `<label class="check"><input type="checkbox" id="${id}" ${v ? 'checked' : ''}><span>${esc(f.label)}</span></label>`;
    else if (f.type === 'amount') c = `${label}<div class="amount"><span aria-hidden="true">৳</span><input id="${id}" inputmode="decimal" autocomplete="off" value="${v === '' || (v === 0 && !f.zero) ? '' : esc(num(v))}" placeholder="${num(0)}"></div>`;
    else if (f.type === 'area') c = `${label}<textarea id="${id}" rows="4" placeholder="${esc(f.hold || '')}">${esc(v)}</textarea>`;
    else c = `${label}<input id="${id}" type="${f.type || 'text'}" ${f.type === 'number' ? `min="${f.min ?? 0}" max="${f.max ?? 999}" step="${f.step || 1}" inputmode="decimal"` : ''} ${f.type === 'password' ? 'autocomplete="off"' : ''} maxlength="${f.max && f.type !== 'number' ? f.max : 80}" value="${esc(v)}" placeholder="${esc(f.hold || '')}">`;
    return `<div class="field" data-k="${f.k}">${c}${f.hint ? `<p class="hint">${esc(f.hint)}</p>` : ''}<p class="error" hidden></p></div>`;
  };
  const more = fields.filter(f => f.more);
  dlg.innerHTML = `<form novalidate><header><h2>${esc(title)}</h2><button type="button" class="icon" data-close aria-label="${L('Close', 'বন্ধ করুন')}">${ICON.close}</button></header>
    <div class="body">${intro ? `<p class="intro">${intro}</p>` : ''}${fields.filter(f => !f.more).map(one).join('')}${more.length ? `<details><summary>${L('More details', 'আরও তথ্য')}</summary>${more.map(one).join('')}</details>` : ''}<div id="live" aria-live="polite"></div></div>
    <footer>${onDelete ? `<button type="button" class="quiet danger" data-delete>${esc(deleteText || L('Delete', 'মুছুন'))}</button>` : ''}<button class="main">${esc(submit)}</button></footer></form>`;
  const el = k => $(`#f-${k}`, dlg);
  const read = () => Object.fromEntries(fields.map(f => {
    const x = el(f.k);
    if (f.type === 'check') return [f.k, x.checked];
    if (f.type === 'amount') return [f.k, x.value.trim() === '' ? 0 : E.parseAmount(x.value)];
    if (f.type === 'number') return [f.k, x.value === '' ? 0 : Number(E.toLatin(x.value))];
    return [f.k, x.value.trim()];
  }));
  const sync = () => {
    const v = read();
    for (const f of fields) if (f.when) $(`[data-k="${f.k}"]`, dlg).hidden = !f.when(v);
    if (live) $('#live', dlg).innerHTML = live(v, el) || '';
    return v;
  };
  const f0 = $('form', dlg);
  f0.oninput = f0.onchange = sync;
  f0.onsubmit = async e => {
    e.preventDefault(); const v = sync(); let bad = null;
    const fail = (k, text) => { const w = $(`[data-k="${k}"]`, dlg), p = $('.error', w); p.textContent = text; p.hidden = !text; el(k).setAttribute('aria-invalid', text ? 'true' : 'false'); if (text && !bad) { bad = el(k); const d = bad.closest('details'); if (d) d.open = true; } };
    for (const f of fields) {
      if (f.when && !f.when(v)) { fail(f.k, ''); continue; }
      const x = v[f.k]; let t = '';
      if (f.type === 'amount' && (Number.isNaN(x) || x < 0)) t = L('Enter an amount in numbers, such as 1,250', 'সংখ্যায় টাকার পরিমাণ লিখুন, যেমন ১,২৫০');
      else if (f.type === 'number' && (Number.isNaN(x) || x < (f.min ?? 0) || x > (f.max ?? 999))) t = L(`Enter a number from ${f.min ?? 0} to ${f.max ?? 999}`, `${num(f.min ?? 0)} থেকে ${num(f.max ?? 999)} এর মধ্যে লিখুন`);
      else if (f.type === 'date' && x && !/^\d{4}-\d{2}-\d{2}$/.test(x)) t = L('Pick a full date', 'পুরো তারিখ দিন');
      else if (f.req && (x === '' || x === 0)) t = f.type === 'amount' ? L('Enter an amount above zero', 'শূন্যের বেশি টাকা লিখুন') : L('Fill this in', 'এটি পূরণ করুন');
      else if (f.test) t = f.test(x, v) || '';
      fail(f.k, t);
    }
    if (bad) { bad.focus(); return; }
    const stop = await onSave(v, fail);
    if (stop !== false) dlg.close();
  };
  if (onDelete) $('[data-delete]', dlg).onclick = () => { dlg.close(); onDelete(); };
  sync(); if (!dlg.open) dlg.showModal();
  const first = $('input:not([type=checkbox]):not([type=date]),textarea,select', dlg); if (first && matchMedia('(pointer:fine)').matches) first.focus();
}
dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('[data-close]')) dlg.close(); });
const notFuture = x => x > today() ? L('This date is in the future', 'এই তারিখ এখনো আসেনি') : '';
const F = {
  amount: (more = {}) => ({ k: 'amount', label: L('Amount', 'টাকার পরিমাণ'), type: 'amount', req: true, ...more }),
  date: { k: 'date', label: L('Date', 'তারিখ'), type: 'date', req: true, test: notFuture },
  note: { k: 'note', label: L('Note', 'নোট'), type: 'text' },
  day: (label) => ({ k: 'day', label, type: 'number', min: 1, max: 31, req: true }),
};

/** Pay from the usual account unless it cannot cover the amount; then offer the fullest one. */
const payFrom = (id, amount) => {
  const list = st.accounts.filter(a => a.spendable).map(a => [a.id, E.balance(st, a)]).sort((a, b) => b[1] - a[1]), usual = list.find(a => a[0] === id);
  return usual && usual[1] >= amount ? id : list[0]?.[0] || id || lastAccount();
};
const needAccount = () => { if (st.accounts.length) return false; editAccount(); return true; };
const lastAccount = () => [...st.tx].reverse().find(t => t.type === 'expense' && st.accounts.some(a => a.id === t.accountId && a.spendable))?.accountId || st.accounts.find(a => a.spendable)?.id || st.accounts[0]?.id;

/* ---------- money in and out ---------- */
function editTx(t, draft = {}) {
  if (needAccount()) return;
  if (t?.salary) return salaryForm(t);
  const type = t?.type || draft.type || 'expense', acc = accountOptions(), isNew = !t;
  const value = { date: today(), accountId: lastAccount(), scope: 'personal', category: type === 'income' ? (st.profile.role === 'student' ? 'allowance' : 'other_income') : 'groceries', ...draft, ...t };
  if (!value.accountId) value.accountId = lastAccount();
  value.nature ||= SPEND[value.category]?.[2];
  const titles = { expense: [L('Money spent', 'খরচ'), L('Edit spending', 'খরচ ঠিক করুন')], income: [L('Money received', 'টাকা এসেছে'), L('Edit income', 'আয় ঠিক করুন')], transfer: [L('Move money', 'টাকা সরানো'), L('Edit transfer', 'টাকা সরানো ঠিক করুন')] };
  const fields = [F.amount()];
  if (type === 'expense') fields.push({ k: 'category', label: L('What for', 'কী বাবদ'), type: 'select', options: options(SPEND) });
  if (type === 'income') fields.push({ k: 'category', label: L('Where from', 'কোথা থেকে'), type: 'select', options: options(EARN).filter(([k]) => k !== 'salary' || value.category === 'salary') });
  const inflow = ['income', 'refund', 'borrow', 'collect', 'adjust'].includes(type);
  fields.push({ k: 'accountId', label: type === 'transfer' ? L('From', 'কোথা থেকে') : inflow ? L('Into', 'কোথায় এসেছে') : L('Paid from', 'কোথা থেকে দিয়েছেন'), type: 'select', options: acc });
  if (type === 'transfer') fields.push({ k: 'toAccountId', label: L('To', 'কোথায়'), type: 'select', options: acc, def: acc.find(a => a[0] !== value.accountId)?.[0], test: (x, v) => x === v.accountId ? L('Choose a different account', 'অন্য একটি অ্যাকাউন্ট বেছে নিন') : '' });
  fields.push(F.date, F.note);
  if (type === 'income') fields.push({ k: 'regular', label: L('This is my main income for the month', 'এটি আমার মাসের মূল আয়'), type: 'check' });
  if (type === 'expense') fields.push(
    { k: 'scope', label: L('Who was it for', 'কার জন্য'), type: 'select', options: options(SCOPE), more: true },
    { k: 'nature', label: L('Kind of cost', 'খরচের ধরন'), type: 'select', options: options(NATURE), more: true });
  form({
    title: titles[type]?.[isNew ? 0 : 1] || L('Edit record', 'রেকর্ড ঠিক করুন'), fields, value,
    intro: type === 'transfer' ? L('Moving money between your own accounts is not counted as spending.', 'নিজের এক অ্যাকাউন্ট থেকে আরেকটিতে টাকা সরালে তা খরচ হিসেবে ধরা হয় না।') : esc(draft.intro || ''),
    live: type === 'expense' ? (v, el) => { if (v.category !== value.lastCat) { if (value.lastCat) el('nature').value = SPEND[v.category][2]; value.lastCat = v.category; } } : null,
    onSave: v => {
      const row = { ...(t || { id: uid(), type }), ...v };
      if (draft.trx) row.trx = draft.trx;
      commit(s => {
        if (t) s.tx[s.tx.findIndex(x => x.id === t.id)] = row; else s.tx.push(row);
        if (isNew && draft.fee > 0) s.tx.push({ id: uid(), type: 'expense', amount: draft.fee, category: 'fees', nature: 'variable', scope: 'personal', accountId: v.accountId, date: v.date, note: L('Wallet charge', 'ওয়ালেট চার্জ') });
      }, isNew ? L('Saved', 'সংরক্ষণ হয়েছে') : L('Updated', 'বদলানো হয়েছে'));
    },
    onDelete: t && (() => commit(s => {
      s.tx = s.tx.filter(x => x.id !== t.id);
      s.tx.forEach(x => { if (x.refunded === t.id) delete x.refunded; });
    }, L('Record deleted', 'রেকর্ড মুছে ফেলা হয়েছে'))),
  });
}
function gotBack(t) {
  form({
    title: L('Got the money back', 'টাকা ফেরত পেয়েছি'), value: { accountId: t.accountId, date: today() }, submit: L('Record it', 'লিখে রাখুন'),
    intro: L(`${tk(t.amount)} will be added to the account you choose, and this cost will no longer count as your spending.`, `${tk(t.amount)} আপনার বাছাই করা অ্যাকাউন্টে যোগ হবে, আর এটি আপনার খরচ হিসেবে ধরা হবে না।`),
    fields: [{ k: 'accountId', label: L('Into', 'কোথায় এসেছে'), type: 'select', options: accountOptions() }, F.date],
    onSave: v => commit(s => { const id = uid(); s.tx.push({ id, type: 'refund', amount: t.amount, note: t.note || cat(t.category), ...v }); s.tx.find(x => x.id === t.id).refunded = id; }, L('Recorded', 'লেখা হয়েছে')),
  });
}

/* ---------- salary ---------- */
const slipRows = r => [[L('Basic', 'মূল বেতন'), r.basic], [L('Allowances', 'ভাতা'), r.allowances], [L('Bonus, overtime, commission', 'বোনাস, ওভারটাইম, কমিশন'), r.extras], [L('Total before cuts', 'কাটার আগে মোট'), r.gross, 1], [L('Unpaid leave', 'বিনা বেতনে ছুটি'), -r.leave], [L('Loan taken by employer', 'অফিস কেটে নেওয়া ঋণ'), -r.loan], [L('Other cuts', 'অন্যান্য কর্তন'), -r.other]].filter(x => x[1] || x[2]);
function salaryForm(t) {
  if (needAccount()) return;
  const base = t?.salary || st.salary || { basic: st.profile.monthlyIncome || 0, allowances: [] };
  const al = k => (base.allowances || []).find(a => a.k === k)?.amount || 0;
  const loans = st.debts.filter(d => d.dir === 'owe');
  const value = {
    basic: base.basic, house: al('house'), medical: al('medical'), transport: al('transport'), otherAl: al('other'), bonus: t?.salary.bonus || 0, overtime: t?.salary.overtime || 0, commission: t?.salary.commission || 0,
    leaveDays: 0, leave: t?.salary.leave || 0, loan: base.loan || 0, debtId: base.debtId || loans.find(d => d.viaPayroll)?.id || '', other: base.other || 0,
    accountId: t?.accountId || st.salary?.accountId || st.accounts.find(a => a.kind === 'bank')?.id || lastAccount(), date: t?.date || today(), keep: !t,
  };
  if (!t && !value.loan) { const d = loans.find(d => d.viaPayroll); if (d) value.loan = Math.min(d.installment || 0, E.outstanding(st, d)); }
  const A = (k, en, bn, extra = {}) => ({ k, label: L(en, bn), type: 'amount', ...extra });
  const pack = v => ({ basic: v.basic, allowances: ['house', 'medical', 'transport'].map(k => ({ k, amount: v[k] })).concat({ k: 'other', amount: v.otherAl }).filter(a => a.amount), bonus: v.bonus, overtime: v.overtime, commission: v.commission, leave: v.leave, loan: v.loan, debtId: v.loan ? v.debtId : '', other: v.other });
  let days0 = 0;
  form({
    title: t ? L('Edit salary', 'বেতন ঠিক করুন') : M('Salary received', 'বেতন পেয়েছি'), value, submit: t ? L('Save', 'সংরক্ষণ') : L('Add this salary', 'এই বেতন যোগ করুন'),
    fields: [
      A('basic', 'Basic salary', 'মূল বেতন', { req: true }), A('house', 'House allowance', 'বাড়ি ভাড়া ভাতা'), A('medical', 'Medical allowance', 'চিকিৎসা ভাতা'), A('transport', 'Transport allowance', 'যাতায়াত ভাতা'), A('otherAl', 'Other allowances', 'অন্যান্য ভাতা'),
      A('bonus', 'Bonus this month', 'এ মাসের বোনাস'), A('overtime', 'Overtime', 'ওভারটাইম'), A('commission', 'Commission', 'কমিশন'),
      { k: 'leaveDays', label: L('Days of unpaid leave', 'বিনা বেতনে ছুটির দিন'), type: 'number', min: 0, max: 31, step: 0.5 },
      A('leave', 'Cut for unpaid leave', 'ছুটির জন্য কাটা', { hint: L('Filled in as basic ÷ 30 for each day. Change it if your office counts differently.', 'প্রতি দিনের জন্য মূল বেতন ÷ ৩০ ধরে বসানো হয়। আপনার অফিসের হিসাব আলাদা হলে বদলে দিন।') }),
      A('loan', 'Loan installment cut from salary', 'বেতন থেকে কাটা ঋণের কিস্তি'),
      ...(loans.length ? [{ k: 'debtId', label: L('Which loan', 'কোন ঋণ'), type: 'select', options: [['', L('Not in my list', 'তালিকায় নেই')], ...loans.map(d => [d.id, d.name])], when: v => v.loan > 0, hint: L('The loan goes down by this amount. It will not be counted a second time.', 'এই পরিমাণ ঋণ কমবে। দ্বিতীয়বার হিসাবে ধরা হবে না।') }] : []),
      A('other', 'Other cuts (tax, provident fund)', 'অন্যান্য কর্তন (কর, প্রভিডেন্ট ফান্ড)'),
      { k: 'accountId', label: L('Paid into', 'কোথায় এসেছে'), type: 'select', options: accountOptions() }, F.date,
      ...(t ? [] : [{ k: 'keep', label: L('Remember basic, allowances and other cuts for next month', 'পরের মাসের জন্য মূল বেতন, ভাতা ও অন্যান্য কর্তন মনে রাখুন'), type: 'check' }]),
    ],
    live: (v, el) => {
      if (v.leaveDays !== days0) { days0 = v.leaveDays; const c = E.leaveCut(v.basic || 0, v.leaveDays || 0); el('leave').value = c ? num(c) : ''; v.leave = c; }
      const r = E.salaryTotals(pack(v)); if (Number.isNaN(r.net)) return '';
      return `<table class="slip">${slipRows(r).map(([n, a, b]) => `<tr class="${b ? 'sum' : ''}"><td>${n}</td><td>${tk(a)}</td></tr>`).join('')}<tr class="total"><td>${M('Net salary', 'হাতে পাওয়া বেতন')}</td><td>${tk(r.net)}</td></tr></table>`;
    },
    onSave: (v, fail) => {
      const slip = pack(v), net = E.salaryTotals(slip).net;
      if (net <= 0) { fail('other', L('The cuts are larger than the salary', 'কর্তন বেতনের চেয়ে বেশি')); return false; }
      const row = { ...(t || { id: uid(), type: 'income', category: 'salary', regular: true, note: '' }), amount: net, salary: slip, accountId: v.accountId, date: v.date };
      commit(s => {
        if (t) s.tx[s.tx.findIndex(x => x.id === t.id)] = row; else s.tx.push(row);
        if (v.keep) { s.salary = { ...slip, bonus: 0, overtime: 0, commission: 0, leave: 0, accountId: v.accountId }; s.profile.expectsPay = true; }
      }, L(`${tk(net)} added`, `${tk(net)} যোগ হয়েছে`));
    },
    onDelete: t && (() => commit(s => { s.tx = s.tx.filter(x => x.id !== t.id); }, L('Salary deleted', 'বেতন মুছে ফেলা হয়েছে'))),
  });
}

/* ---------- balance check: the cure for forgotten entries ---------- */
function checkBalances() {
  const list = st.accounts.filter(a => a.spendable);
  if (!list.length) return editAccount();
  const s = E.safeToSpend(st, today()), best = [...s.budgets].sort((a, b) => b.left - a.left)[0];
  const gaps = v => list.map(a => ({ a, gap: E.money(v[a.id] - E.balance(st, a)) })).filter(x => x.gap);
  form({
    title: M('Check my balances', 'ব্যালেন্স মিলিয়ে নিন'), submit: L('These are right', 'এগুলো ঠিক আছে'),
    intro: L('Look at your wallet, bKash and bank, and type what is really there. You do not need to remember every purchase.', 'মানিব্যাগ, বিকাশ ও ব্যাংক দেখে আসল টাকার পরিমাণ লিখুন। প্রতিটি খরচ মনে রাখার দরকার নেই।'),
    value: Object.fromEntries([...list.map(a => [a.id, E.balance(st, a)]), ['why', best?.left > 0 ? best.category : 'other']]),
    fields: [
      ...list.map(a => ({ k: a.id, label: a.name, type: 'amount', zero: true })),
      { k: 'why', label: L('What was the missing money mostly spent on', 'কমে যাওয়া টাকা মূলত কীসে খরচ হয়েছে'), type: 'select', options: options(SPEND), when: v => gaps(v).some(x => x.gap < 0), hint: L('Pick groceries or transport if it was everyday spending, so your plan shrinks with it.', 'নিত্যদিনের খরচ হলে বাজার বা যাতায়াত বাছুন, তাহলে বাকি বাজেটও ঠিক থাকবে।') },
    ],
    live: v => gaps(v).filter(x => !Number.isNaN(x.gap)).map(({ a, gap }) => `<p class="gap">${esc(a.name)}: ${gap < 0 ? L(`${tk(-gap)} less than recorded. It will be saved as spending.`, `হিসাবের চেয়ে ${tk(-gap)} কম। এটি খরচ হিসেবে লেখা হবে।`) : L(`${tk(gap)} more than recorded. The balance will be corrected.`, `হিসাবের চেয়ে ${tk(gap)} বেশি। ব্যালেন্স ঠিক করা হবে।`)}</p>`).join(''),
    onSave: v => commit(s => {
      for (const { a, gap } of gaps(v)) s.tx.push(gap < 0
        ? { id: uid(), type: 'expense', amount: -gap, category: v.why, nature: SPEND[v.why][2] === 'variable' ? 'variable' : SPEND[v.why][2], scope: 'personal', accountId: a.id, date: today(), note: L('Balance check', 'ব্যালেন্স মেলানো') }
        : { id: uid(), type: 'adjust', amount: gap, accountId: a.id, date: today(), note: L('Balance check', 'ব্যালেন্স মেলানো') });
      s.checked = today();
    }, L('Balances confirmed', 'ব্যালেন্স মিলেছে')),
  });
}

/* ---------- bills, reserves, budgets ---------- */
const passed = v => v.day >= 1 && v.day <= 31 && E.onDay(E.ym(today()), v.day) <= today();
function editBill(b) {
  if (needAccount()) return;
  form({
    title: b ? L('Edit bill', 'বিল ঠিক করুন') : L('Add a monthly bill', 'মাসিক বিল যোগ করুন'), value: b || { category: st.profile.home === 'rent' && !st.bills.some(x => x.category === 'rent') ? 'rent' : 'utilities', accountId: lastAccount(), day: 5, paid: true },
    fields: [
      { k: 'category', label: L('What for', 'কী বাবদ'), type: 'select', options: options(SPEND) }, { k: 'name', label: L('Name (optional)', 'নাম (ঐচ্ছিক)'), hold: L('For example, Desco bill', 'যেমন, ডেসকো বিল') },
      F.amount({ hint: L('If it changes every month, enter a usual amount. You can correct it when you pay.', 'প্রতি মাসে বদলালে সাধারণ পরিমাণটা লিখুন। দেওয়ার সময় ঠিক করতে পারবেন।') }), F.day(L('Day of the month it is due', 'মাসের কত তারিখে দিতে হয়')),
      ...(b ? [] : [{ k: 'paid', label: L("This month's is already paid", 'এ মাসেরটা দেওয়া হয়ে গেছে'), type: 'check', when: passed }]),
      { k: 'accountId', label: L('Usually paid from', 'সাধারণত যেখান থেকে দেন'), type: 'select', options: accountOptions() },
    ],
    onSave: ({ paid, ...v }) => {
      v.name ||= cat(v.category);
      commit(s => { if (b) Object.assign(s.bills.find(x => x.id === b.id), v); else s.bills.push({ id: uid(), since: `${E.ym(today())}-01`, skips: paid && passed(v) ? [E.ym(today())] : [], ...v }); }, L('Bill saved', 'বিল সংরক্ষণ হয়েছে'));
    },
    onDelete: b && (() => commit(s => { s.bills = s.bills.filter(x => x.id !== b.id); }, L('Bill removed. Past payments stay in your records.', 'বিল সরানো হয়েছে। আগের পেমেন্ট রেকর্ডে থাকবে।'))),
  });
}
function pay(kind, id, period, amount) {
  if (needAccount()) return;
  const item = { bill: st.bills, debt: st.debts, periodic: st.periodic }[kind].find(x => x.id === id); if (!item) return;
  const lent = item.dir === 'lent', left = kind === 'debt' ? E.outstanding(st, item) : Infinity;
  form({
    title: lent ? L(`Money back: ${item.name}`, `টাকা ফেরত: ${item.name}`) : L(`Pay: ${item.name}`, `পরিশোধ: ${item.name}`), submit: lent ? L('Record it', 'লিখে রাখুন') : L('Mark as paid', 'দেওয়া হয়েছে'),
    value: { amount: amount || Math.min(item.installment || item.amount, left), accountId: lent ? item.accountId || lastAccount() : payFrom(item.accountId, amount || Math.min(item.installment || item.amount, left)), date: today() },
    fields: [F.amount({ test: x => x > left ? L(`Only ${tk(left)} is left`, `বাকি আছে মাত্র ${tk(left)}`) : '' }), { k: 'accountId', label: lent ? L('Into', 'কোথায় এসেছে') : L('Paid from', 'কোথা থেকে দিয়েছেন'), type: 'select', options: accountOptions() }, F.date],
    onSave: v => commit(s => {
      const row = { id: uid(), ...v, note: item.name };
      if (kind === 'debt') Object.assign(row, { type: lent ? 'collect' : 'repay', debtId: id }, period ? { period } : {});
      else Object.assign(row, { type: 'expense', category: item.category, nature: kind === 'bill' ? 'fixed' : 'periodic', scope: item.category === 'family' ? 'family' : 'household' }, kind === 'bill' ? { billId: id, period } : { periodicId: id });
      s.tx.push(row);
      if (kind === 'periodic') {
        const p = s.periodic.find(x => x.id === id);
        if (p.every) Object.assign(p, { due: E.onDay(E.addMonth(E.ym(p.due), p.every), +p.due.slice(8)), start: today(), saved: 0 }); else s.periodic = s.periodic.filter(x => x.id !== id);
      }
    }, L('Payment recorded', 'পেমেন্ট লেখা হয়েছে')),
  });
}
const skip = (kind, id, period) => commit(s => { const x = (kind === 'bill' ? s.bills : s.debts).find(x => x.id === id); (x.skips ||= []).push(period); }, L('Skipped for this month', 'এ মাসের জন্য বাদ দেওয়া হয়েছে'));

function editPeriodic(p) {
  form({
    title: p ? L('Edit upcoming cost', 'আসন্ন খরচ ঠিক করুন') : L('Prepare for a bigger cost', 'বড় খরচের প্রস্তুতি'), value: p || { category: 'eid', every: 12, saved: 0 },
    intro: L('A little is set aside each month, so it does not arrive as a shock. It counts as spending only when you pay.', 'প্রতি মাসে অল্প করে আলাদা রাখা হয়, যাতে হঠাৎ চাপ না পড়ে। টাকা দেওয়ার পরই এটি খরচ হিসেবে ধরা হয়।'),
    fields: [
      { k: 'category', label: L('What for', 'কী বাবদ'), type: 'select', options: options(SPEND) }, { k: 'name', label: L('Name (optional)', 'নাম (ঐচ্ছিক)'), hold: L('For example, Qurbani share', 'যেমন, কোরবানির ভাগ') },
      F.amount(), { k: 'due', label: L('Needed by', 'কবে লাগবে'), type: 'date', req: true, test: x => x < today() && !p ? L('Pick a date that has not passed', 'সামনের কোনো তারিখ দিন') : '' },
      { k: 'every', label: L('Comes back', 'আবার কবে আসে'), type: 'select', options: [[12, L('Every year', 'প্রতি বছর')], [6, L('Every 6 months', 'প্রতি ৬ মাসে')], [3, L('Every 3 months', 'প্রতি ৩ মাসে')], [0, L('Only once', 'একবারই')]] },
      { k: 'saved', label: L('Already set aside', 'আগেই আলাদা রাখা আছে'), type: 'amount', test: (x, v) => x > v.amount ? L('This is more than the full cost', 'এটি মোট খরচের চেয়ে বেশি') : '' },
    ],
    live: v => v.amount > 0 && v.due > today() ? `<p class="gap">${L(`Set aside ${tk(E.reserve({ ...v, start: p?.start || today() }, today()).monthly)} a month`, `মাসে ${tk(E.reserve({ ...v, start: p?.start || today() }, today()).monthly)} করে আলাদা রাখুন`)}</p>` : '',
    onSave: v => { v.name ||= cat(v.category); v.every = +v.every; commit(s => { if (p) Object.assign(s.periodic.find(x => x.id === p.id), v); else s.periodic.push({ id: uid(), start: today(), ...v }); }, L('Saved', 'সংরক্ষণ হয়েছে')); },
    onDelete: p && (() => commit(s => { s.periodic = s.periodic.filter(x => x.id !== p.id); }, L('Removed', 'সরানো হয়েছে'))),
  });
}
function editBudget(b) {
  const free = Object.keys(SPEND).filter(k => k === b?.category || !st.budgets.some(x => x.category === k));
  form({
    title: b ? L('Edit everyday budget', 'নিত্যদিনের বাজেট ঠিক করুন') : L('Add an everyday budget', 'নিত্যদিনের বাজেট যোগ করুন'), value: b || { category: free[0] },
    intro: L('Money you know you will need before payday, such as bazar and bus fare. As you spend it, the amount held back shrinks.', 'বেতনের আগে যে টাকা লাগবেই, যেমন বাজার ও বাস ভাড়া। খরচ করলে আটকে রাখা টাকাও কমে।'),
    fields: [{ k: 'category', label: L('What for', 'কী বাবদ'), type: 'select', options: free.map(k => [k, cat(k)]) }, F.amount({ label: L('Amount from one payday to the next', 'এক বেতন থেকে পরের বেতন পর্যন্ত') })],
    onSave: v => commit(s => { if (b) Object.assign(s.budgets.find(x => x.category === b.category), v); else s.budgets.push(v); }, L('Budget saved', 'বাজেট সংরক্ষণ হয়েছে')),
    onDelete: b && (() => commit(s => { s.budgets = s.budgets.filter(x => x.category !== b.category); }, L('Budget removed', 'বাজেট সরানো হয়েছে'))),
  });
}
function editGoal(g) {
  if (needAccount()) return;
  form({
    title: g ? L('Edit goal', 'লক্ষ্য ঠিক করুন') : L('Add a savings goal', 'সঞ্চয়ের লক্ষ্য যোগ করুন'), value: g || { saved: 0, accountId: st.accounts.find(a => !a.spendable)?.id || lastAccount() },
    fields: [{ k: 'name', label: L('Saving for', 'কীসের জন্য'), req: true, hold: L('For example, a laptop', 'যেমন, ল্যাপটপ') }, { k: 'target', label: L('Total needed', 'মোট কত লাগবে'), type: 'amount', req: true }, { k: 'saved', label: L('Saved so far', 'এ পর্যন্ত জমেছে'), type: 'amount' },
      { k: 'date', label: L('Wanted by (optional)', 'কবের মধ্যে চাই (ঐচ্ছিক)'), type: 'date' }, { k: 'accountId', label: L('Where this money is kept', 'এই টাকা কোথায় রাখা'), type: 'select', options: accountOptions() }],
    onSave: v => commit(s => { if (g) Object.assign(s.goals.find(x => x.id === g.id), v); else s.goals.push({ id: uid(), ...v }); }, L('Goal saved', 'লক্ষ্য সংরক্ষণ হয়েছে')),
    onDelete: g && (() => commit(s => { s.goals = s.goals.filter(x => x.id !== g.id); }, L('Goal removed. The money stays in its account.', 'লক্ষ্য সরানো হয়েছে। টাকা অ্যাকাউন্টেই আছে।'))),
  });
}
function addToGoal(g) {
  form({
    title: L(`Add to ${g.name}`, `${g.name}: টাকা যোগ করুন`), value: { amount: E.goalPlan(g, today()).monthly, from: st.accounts.find(a => a.spendable && a.id !== g.accountId)?.id || g.accountId }, submit: L('Add', 'যোগ করুন'),
    fields: [F.amount(), { k: 'from', label: L('Take it from', 'কোথা থেকে নেবেন'), type: 'select', options: st.accounts.map(a => [a.id, a.id === g.accountId ? L(`${a.name} (already there)`, `${a.name} (আগেই সেখানে আছে)`) : a.name]) }],
    onSave: v => commit(s => { s.goals.find(x => x.id === g.id).saved = E.money(g.saved + v.amount); if (v.from !== g.accountId) s.tx.push({ id: uid(), type: 'transfer', amount: v.amount, accountId: v.from, toAccountId: g.accountId, date: today(), note: g.name }); }, L('Added to your goal', 'লক্ষ্যে যোগ হয়েছে')),
  });
}
function editDebt(d) {
  if (needAccount()) return;
  form({
    title: d ? L('Edit loan', 'ঋণ ঠিক করুন') : L('Add a loan', 'ঋণ যোগ করুন'), value: d || { dir: 'owe', day: 10, paid: true, moved: '' },
    fields: [
      { k: 'dir', label: L('Which way', 'কোন দিকের'), type: 'select', options: [['owe', L('I owe this', 'আমাকে শোধ করতে হবে')], ['lent', L('Someone owes me', 'আমি টাকা পাব')]] },
      { k: 'name', label: L('Name', 'নাম'), req: true, hold: L('For example, bank loan or Rafi', 'যেমন, ব্যাংক ঋণ বা রাফি') },
      { ...F.amount(), label: d ? L('Total when you added it', 'যোগ করার সময় মোট') : L('Total still to be paid, with interest', 'সুদসহ মোট যত বাকি') },
      { k: 'installment', label: L('Monthly installment (optional)', 'মাসিক কিস্তি (ঐচ্ছিক)'), type: 'amount', when: v => v.dir === 'owe' },
      { ...F.day(L('Day of the month it is due', 'মাসের কত তারিখে দিতে হয়')), when: v => v.dir === 'owe' && v.installment > 0 && !v.viaPayroll },
      ...(d ? [] : [{ k: 'paid', label: L("This month's is already paid", 'এ মাসেরটা দেওয়া হয়ে গেছে'), type: 'check', when: v => v.dir === 'owe' && v.installment > 0 && !v.viaPayroll && passed(v) }]),
      { k: 'viaPayroll', label: L('My employer takes it from my salary', 'অফিস বেতন থেকে কেটে নেয়'), type: 'check', when: v => v.dir === 'owe' && v.installment > 0 },
      ...(d ? [] : [{ k: 'moved', label: L('Did the money change hands today?', 'টাকা কি আজই হাতবদল হয়েছে?'), type: 'select', options: [['', L('No, it is an older loan', 'না, আগের ঋণ')], ...st.accounts.map(a => [a.id, L(`Yes, through ${a.name}`, `হ্যাঁ, ${a.name} দিয়ে`)])] }]),
    ],
    onSave: ({ paid, moved, ...v }) => commit(s => {
      if (d) return Object.assign(s.debts.find(x => x.id === d.id), v);
      const id = uid();
      s.debts.push({ id, opened: today(), since: `${E.ym(today())}-01`, skips: paid && passed(v) ? [E.ym(today())] : [], ...v });
      if (moved) s.tx.push({ id: uid(), type: v.dir === 'owe' ? 'borrow' : 'lend', amount: v.amount, accountId: moved, date: today(), note: v.name });
    }, L('Loan saved', 'ঋণ সংরক্ষণ হয়েছে')),
    onDelete: d && (() => commit(s => { s.debts = s.debts.filter(x => x.id !== d.id); }, L('Loan removed', 'ঋণ সরানো হয়েছে'))),
  });
}
function editAccount(a) {
  const used = a && st.tx.some(t => t.accountId === a.id || t.toAccountId === a.id);
  form({
    title: a ? L('Edit account', 'অ্যাকাউন্ট ঠিক করুন') : L('Add an account', 'অ্যাকাউন্ট যোগ করুন'), value: a ? { ...a, now: E.balance(st, a) } : { kind: 'mfs', spendable: true },
    fields: [{ k: 'name', label: L('Name', 'নাম'), req: true, hold: 'bKash' }, { k: 'kind', label: L('Type', 'ধরন'), type: 'select', options: options(KIND) },
      { k: 'now', label: a ? L('Value now', 'এখনকার পরিমাণ') : L('Money in it now', 'এখন কত টাকা আছে'), type: 'amount', zero: !!a, hint: L('Never enter a PIN, password or OTP here. Only the amount is needed.', 'এখানে কখনো পিন, পাসওয়ার্ড বা ওটিপি লিখবেন না। শুধু টাকার পরিমাণ লাগবে।') },
      { k: 'spendable', label: L('I use this for daily spending', 'দৈনন্দিন খরচে এটি ব্যবহার করি'), type: 'check' }],
    live: (v, el) => { if (!a && v.kind !== form.kind) { form.kind = v.kind; const on = !['deposit', 'investment'].includes(v.kind); el('spendable').checked = on; } return ''; },
    onSave: ({ now, ...v }) => commit(s => {
      if (!a) return s.accounts.push({ id: uid(), opening: now, opened: today(), ...v });
      Object.assign(s.accounts.find(x => x.id === a.id), v);
      const gap = E.money(now - E.balance(st, a)); if (gap) s.tx.push({ id: uid(), type: 'adjust', amount: gap, accountId: a.id, date: today(), note: L('Value updated', 'পরিমাণ হালনাগাদ') });
    }, L('Account saved', 'অ্যাকাউন্ট সংরক্ষণ হয়েছে')),
    onDelete: a && !used && (() => commit(s => { s.accounts = s.accounts.filter(x => x.id !== a.id); }, L('Account removed', 'অ্যাকাউন্ট সরানো হয়েছে'))),
  });
}
function pasteSMS() {
  if (needAccount()) return;
  form({
    title: L('Paste a wallet message', 'ওয়ালেটের এসএমএস পেস্ট করুন'), submit: L('Read it', 'পড়ে নিন'), fields: [{ k: 'text', label: L('bKash, Nagad or Rocket SMS', 'বিকাশ, নগদ বা রকেটের এসএমএস'), type: 'area', req: true, hold: 'Payment Tk 350.00 to ... successful. Balance Tk ... TrxID ...' }],
    intro: L('The message is read on this device and is not sent anywhere. You check the result before it is saved. Message wording varies, so some may not be recognised.', 'মেসেজ এই ডিভাইসেই পড়া হয়, কোথাও পাঠানো হয় না। সংরক্ষণের আগে আপনি দেখে নেবেন। মেসেজের ধরন আলাদা হলে কখনো পড়া নাও যেতে পারে।'),
    onSave: (v, fail) => {
      const d = E.readSMS(v.text, st.accounts);
      if (!d) { fail('text', L('No payment found in this message. You can add it by hand instead.', 'এই মেসেজে কোনো লেনদেন পাওয়া যায়নি। হাতে লিখে যোগ করতে পারেন।')); return false; }
      if (d.trx && st.tx.some(t => t.trx === d.trx)) { fail('text', L(`Already saved (TrxID ${d.trx})`, `আগেই সংরক্ষণ করা আছে (TrxID ${d.trx})`)); return false; }
      if (d.date && d.date > today()) d.date = today();
      if (!d.date) delete d.date;
      if (d.type === 'transfer' && !d.toAccountId) d.type = 'expense';
      editTx(null, { ...d, intro: [d.fee ? L(`The ${tk(d.fee)} charge will be saved as its own cost.`, `${tk(d.fee)} চার্জ আলাদা খরচ হিসেবে লেখা হবে।`) : '', d.after !== null ? L(`The message says ${tk(d.after)} is left.`, `মেসেজ অনুযায়ী ${tk(d.after)} বাকি আছে।`) : ''].join(' ').trim() });
      return false;
    },
  });
}

/* ---------- pieces ---------- */
const I = d => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON = {
  home: I('<path d="M4 11.5 12 5l8 6.5V20h-5.5v-5h-5v5H4z"/>'), activity: I('<path d="M5 4h14v16l-2.3-1.6L14.4 20 12 18.4 9.6 20l-2.3-1.6L5 20z"/><path d="M9 9h6M9 13h4"/>'),
  plan: I('<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>'), reports: I('<path d="M5 20V11M12 20V4M19 20v-6"/>'),
  accounts: I('<path d="M4 7.5h14.5A1.5 1.5 0 0 1 20 9v9a1.5 1.5 0 0 1-1.500 1.500H5.500A1.500 1.500 0 0 1 4 18zM4 7.500 15 4v3.500"/><path d="M15.500 13.500h.010"/>'),
  settings: I('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'), close: I('<path d="m6 6 12 12M18 6 6 18"/>'),
};
const btn = (act, text, cls = '', data = '') => `<button class="${cls}" data-act="${act}" ${data}>${text}</button>`;
const empty = (text, act, label) => `<div class="empty"><p>${text}</p>${act ? btn(act, label, 'line') : ''}</div>`;
const signed = t => { const out = ['expense', 'repay', 'lend'].includes(t.type); return t.type === 'transfer' ? tk(t.amount) : tk(out ? -t.amount : t.amount, true); };
const txName = t => t.note || ({ transfer: L('Moved', 'টাকা সরানো'), refund: L('Got back', 'ফেরত পাওয়া'), adjust: L('Balance corrected', 'ব্যালেন্স ঠিক করা'), borrow: L('Borrowed', 'ঋণ নেওয়া'), lend: L('Lent', 'ধার দেওয়া'), repay: L('Loan payment', 'ঋণ পরিশোধ'), collect: L('Money returned', 'ধার ফেরত') })[t.type] || cat(t.category);
const accName = id => st.accounts.find(a => a.id === id)?.name || L('Removed account', 'সরানো অ্যাকাউন্ট');
const txRow = t => {
  const sub = [t.note && t.category ? cat(t.category) : '', t.type === 'transfer' ? `${accName(t.accountId)} → ${accName(t.toAccountId)}` : accName(t.accountId), ['behalf', 'reimbursable'].includes(t.scope) && t.type === 'expense' ? (t.refunded ? L('money returned', 'টাকা ফেরত এসেছে') : word(SCOPE, t.scope)) : ''].filter(Boolean).join(' · ');
  const back = t.type === 'expense' && ['behalf', 'reimbursable'].includes(t.scope) && !t.refunded;
  return `<li class="row"><button class="hit" data-act="tx" data-id="${t.id}"><span><b>${esc(txName(t))}</b><small>${esc(sub)}</small></span><span class="n ${['income'].includes(t.type) ? 'in' : ''}">${signed(t)}</span></button>${back ? btn('gotback', L('Got it back', 'ফেরত পেয়েছি'), 'line small', `data-id="${t.id}"`) : ''}</li>`;
};
const dueRow = d => {
  const left = E.daysBetween(today(), d.due);
  const when = left < 0 ? L(`${days(-left)} late`, `${days(-left)} দেরি`) : left === 0 ? L('Due today', 'আজই দিতে হবে') : left === 1 ? L('Tomorrow', 'আগামীকাল') : `${date(d.due)}, ${L(`in ${days(left)}`, `${days(left)} বাকি`)}`;
  const data = `data-kind="${d.kind}" data-id="${d.id}" data-period="${d.period}" data-amount="${d.amount}"`;
  return `<li class="row due ${left < 0 ? 'late' : ''}"><span><b>${esc(d.name)}</b><small>${when}</small></span><span class="n">${tk(d.amount)}</span><span class="acts">${btn('pay', L('Paid', 'দিয়েছি'), 'line small', data)}${d.kind === 'periodic' ? '' : btn('skip', L('Skip', 'বাদ'), 'quiet small', data)}</span></li>`;
};

/* ---------- home ---------- */
function home() {
  const s = E.safeToSpend(st, today()), stale = E.staleDays(st, today()), m = E.period(st, E.ym(today())), low = s.safe < 0;
  const age = stale === null ? L('Balances not confirmed yet', 'ব্যালেন্স এখনো মেলানো হয়নি') : stale === 0 ? L('Balances confirmed today', 'আজ ব্যালেন্স মেলানো হয়েছে') : L(`Balances confirmed ${days(stale)} ago`, `${days(stale)} আগে ব্যালেন্স মেলানো হয়েছে`);
  const lines = [
    [L('Money you can use now', 'এখন হাতে থাকা টাকা'), s.available, st.accounts.filter(a => a.spendable).map(a => [a.name, E.balance(st, a)])],
    [L('Bills and loans before payday', 'বেতনের আগের বিল ও কিস্তি'), -s.commitments, s.due.map(d => [`${d.name}, ${date(d.due)}`, -d.amount])],
    [L('Everyday needs still to come', 'নিত্যদিনের বাকি খরচ'), -s.essentials, s.budgets.map(b => [L(`${cat(b.category)}, spent ${tk(b.spent)} of ${tk(b.amount)}`, `${cat(b.category)}, ${tk(b.amount)} এর মধ্যে ${tk(b.spent)} খরচ`), -b.left])],
    [L('Set aside for bigger costs', 'বড় খরচের জন্য আলাদা'), -s.reserved, s.reserves.map(r => [`${r.name}, ${fullDate(r.due)}`, -r.held])],
    [L('Goal savings in these accounts', 'এসব অ্যাকাউন্টে রাখা লক্ষ্যের টাকা'), -s.goalMoney, s.goals.map(g => [g.name, -g.saved])],
    [L('Emergency minimum', 'জরুরি ন্যূনতম টাকা'), -s.buffer, []],
  ].filter((x, i) => i === 0 || x[1]);
  const recent = [...st.tx].reverse().slice(0, 5);
  return `<section class="hero ${low ? 'low' : ''}"><div class="wrap">${thread}
    <div class="lead"><h1>${low ? L('Short before payday', 'বেতনের আগে টাকা কম পড়বে') : M('Safe to spend', 'নিরাপদে খরচযোগ্য')}</h1>
    <p class="big" data-safe="${s.safe}">${tk(Math.abs(s.safe))}</p>
    <p class="per">${low ? L(`Your plans need ${tk(-s.safe)} more than you have until ${date(s.cycle.end)}.`, `${date(s.cycle.end)} পর্যন্ত আপনার হাতে থাকা টাকার চেয়ে ${tk(-s.safe)} বেশি লাগবে।`) : L(`About ${tk(s.perDay)} a day for ${days(s.days)}, until ${date(s.cycle.end)}`, `${date(s.cycle.end)} পর্যন্ত ${days(s.days)}, দিনে প্রায় ${tk(s.perDay)}`)}</p></div>
    <div class="check ${stale === null || stale > 6 ? 'old' : ''}"><span>${age}${stale > 6 ? L('. The number may be too high.', '। হিসাবটা বেশি দেখাতে পারে।') : ''}</span>${btn('check', L('Check now', 'এখন মিলিয়ে নিন'), 'pill')}</div>
    ${s.cycle.waiting ? `<div class="check old"><span>${L(`Pay was expected on ${date(s.cycle.start)} and is not recorded yet.`, `${date(s.cycle.start)} বেতন আসার কথা ছিল, এখনো লেখা হয়নি।`)}</span>${btn('salary', L('Record salary', 'বেতন লিখুন'), 'pill')}</div>` : ''}</div></section>
  <section class="quick"><div class="wrap"><form id="quick"><label for="line">${L('Add in one line', 'এক লাইনে লিখুন')}</label><div class="join"><input id="line" autocomplete="off" enterkeyhint="done" placeholder="${L('bazar 500 bkash', 'বাজার ৫০০ বিকাশ')}"><button class="main">${L('Add', 'যোগ')}</button></div></form>
    <div class="chips">${btn('expense', L('Spent', 'খরচ'), 'line')}${btn('income', L('Received', 'আয়'), 'line')}${btn('salary', L('Salary', 'বেতন'), 'line')}${btn('transfer', L('Moved', 'সরানো'), 'line')}${btn('sms', L('Paste SMS', 'এসএমএস পেস্ট'), 'line')}</div></div></section>
  <div class="wrap cols"><div>
    <section><h2>${L('How this number is made', 'যেভাবে এই হিসাব')}</h2><div class="ledger">${lines.map(([n, a, sub]) => sub.length ? `<details><summary><span>${n}</span><span class="n">${tk(a)}</span></summary><ul>${sub.map(([x, y]) => `<li><span>${esc(x)}</span><span class="n">${tk(y)}</span></li>`).join('')}</ul></details>` : `<div class="flat"><span>${n}</span><span class="n">${tk(a)}</span></div>`).join('')}<div class="flat total"><span>${M('Safe to spend', 'নিরাপদে খরচযোগ্য')}</span><span class="n">${tk(s.safe)}</span></div></div></section>
    <section><h2>${L('Can I buy it?', 'এটা কি কিনতে পারি?')}</h2><form id="afford"><label for="price">${L('Price', 'দাম')}</label><div class="join"><div class="amount"><span aria-hidden="true">৳</span><input id="price" inputmode="decimal" autocomplete="off" value="${esc(view.price)}" placeholder="${num('12,000')}"></div><button class="main">${L('Check', 'দেখুন')}</button></div></form><div id="answer" aria-live="polite">${view.price ? answer(view.price) : ''}</div></section>
  </div><div>
    <section><h2>${L('Due before payday', 'বেতনের আগে যা দিতে হবে')}</h2>${s.due.length ? `<ul class="list">${s.due.map(dueRow).join('')}</ul>` : empty(L('Nothing is due before payday.', 'বেতনের আগে কিছু দিতে হবে না।'), 'addbill', L('Add a monthly bill', 'মাসিক বিল যোগ করুন'))}</section>
    <section><h2>${monthYear(today())}</h2><dl class="trio"><div><dt>${L('In', 'আয়')}</dt><dd>${tk(m.income)}</dd></div><div><dt>${L('Out', 'ব্যয়')}</dt><dd>${tk(m.expense + m.repaid)}</dd></div><div><dt>${L('Left', 'বাকি')}</dt><dd>${tk(m.left)}</dd></div></dl></section>
    <section><h2>${L('Latest records', 'সাম্প্রতিক হিসাব')}</h2>${recent.length ? `<ul class="list">${recent.map(txRow).join('')}</ul><p><a href="#activity">${L('See everything', 'সব দেখুন')}</a></p>` : empty(L('Your first record will show here.', 'প্রথম হিসাব এখানে দেখা যাবে।'), 'expense', L('Add spending', 'খরচ যোগ করুন'))}</section>
  </div></div>`;
}
const thread = `<svg class="thread" viewBox="0 0 220 320" preserveAspectRatio="xMaxYMid slice" aria-hidden="true"><path d="M150-10c-60 40 40 70-10 120s50 60 0 110 40 60-4 110M182-10c40 40-50 70-2 120s-50 60 0 110-40 60 2 110M166-10v340"/></svg>`;
const HIT = {
  goalMoney: () => L('goal savings', 'লক্ষ্যের সঞ্চয়'), buffer: () => L('your emergency minimum', 'জরুরি ন্যূনতম টাকা'), reserved: () => L('money set aside for bigger costs', 'বড় খরচের জন্য আলাদা রাখা টাকা'),
  essentials: () => L('food, transport and other everyday needs', 'খাবার, যাতায়াত ও নিত্যদিনের খরচ'), commitments: () => L('bills and loan payments', 'বিল ও ঋণের কিস্তি'),
};
function answer(raw) {
  const price = E.parseAmount(raw);
  if (!(price > 0)) return `<p class="error">${L('Enter a price in numbers, such as 12,000', 'সংখ্যায় দাম লিখুন, যেমন ১২,০০০')}</p>`;
  const r = E.canAfford(st, today(), price);
  if (r.ok) return `<div class="verdict yes"><h3>${L('Yes, this fits', 'হ্যাঁ, কেনা যায়')}</h3><p>${L(`You would still have ${tk(r.left)} safe to spend, about ${tk(r.perDay)} a day until ${date(r.end)}. Bills, everyday needs and savings stay covered.`, `কেনার পরও নিরাপদে খরচ করার মতো ${tk(r.left)} থাকবে, ${date(r.end)} পর্যন্ত দিনে প্রায় ${tk(r.perDay)}। বিল, নিত্যদিনের খরচ ও সঞ্চয় ঠিক থাকবে।`)}</p></div>`;
  return `<div class="verdict no"><h3>${r.noCash ? L('Not enough money for this', 'এর জন্য যথেষ্ট টাকা নেই') : L('Not safely, before payday', 'বেতনের আগে নিরাপদ নয়')}</h3><p>${L(`It is ${tk(r.short)} over what is safe.`, `এটি নিরাপদ সীমার চেয়ে ${tk(r.short)} বেশি।`)}${r.hits.length && !r.noCash ? ' ' + L('You would be using:', 'এগুলো থেকে টাকা নিতে হবে:') : ''}</p>${r.noCash ? '' : `<ul>${r.hits.map(h => `<li><span>${HIT[h.key]()}</span><span class="n">${tk(h.amount)}</span></li>`).join('')}</ul>`}<p>${r.months ? L(`Your plan leaves about ${tk(r.room)} in a normal month. Saving all of it, you could buy this in about ${months(r.months)}.`, `সাধারণ মাসে আপনার প্রায় ${tk(r.room)} বাঁচে। পুরোটা জমালে প্রায় ${months(r.months)} পর কিনতে পারবেন।`) : L('Your monthly plan has no room left to save for this yet.', 'আপনার মাসিক পরিকল্পনায় এর জন্য জমানোর মতো টাকা এখনো বাঁচে না।')}</p></div>`;
}

/* ---------- records ---------- */
function activity() {
  view.month ||= E.ym(today());
  const p = E.period(st, view.month), q = view.find.trim().toLowerCase();
  const kinds = { all: () => true, out: t => ['expense', 'repay', 'lend'].includes(t.type), in: t => ['income', 'refund', 'borrow', 'collect'].includes(t.type), move: t => ['transfer', 'adjust'].includes(t.type) };
  const list = [...st.tx].reverse().filter(t => (q ? true : t.date.startsWith(view.month)) && kinds[view.type](t) && (!q || [t.note, t.category && cat(t.category), accName(t.accountId), String(t.amount), t.trx].join(' ').toLowerCase().includes(E.toLatin(q))));
  const shown = list.slice(0, view.limit), groups = {}; for (const t of shown) (groups[t.date] ||= []).push(t);
  return `<div class="wrap page"><div class="top"><h1>${M('Money in and out', 'আয় ও ব্যয়')}</h1><div class="acts">${btn('expense', L('Spent', 'খরচ'), 'main')}${btn('income', L('Received', 'আয়'), 'line')}</div></div>
    <div class="tools"><div class="step">${btn('month', '‹', 'line sq', `data-n="-1" aria-label="${L('Previous month', 'আগের মাস')}"`)}<b>${monthYear(view.month)}</b>${btn('month', '›', 'line sq', `data-n="1" aria-label="${L('Next month', 'পরের মাস')}" ${view.month >= E.ym(today()) ? 'disabled' : ''}`)}</div>
    <div class="seg" role="group" aria-label="${L('Show', 'দেখান')}">${[['all', L('All', 'সব')], ['out', L('Out', 'ব্যয়')], ['in', L('In', 'আয়')], ['move', L('Moved', 'সরানো')]].map(([k, t]) => btn('type', t, view.type === k ? 'on' : '', `data-k="${k}" aria-pressed="${view.type === k}"`)).join('')}</div>
    <input id="find" type="search" value="${esc(view.find)}" placeholder="${L('Search all records', 'সব হিসাবে খুঁজুন')}" aria-label="${L('Search all records', 'সব হিসাবে খুঁজুন')}"></div>
    ${q ? '' : `<dl class="trio"><div><dt>${L('In', 'আয়')}</dt><dd>${tk(p.income)}</dd></div><div><dt>${L('Out', 'ব্যয়')}</dt><dd>${tk(p.expense + p.repaid)}</dd></div><div><dt>${L('Left', 'বাকি')}</dt><dd>${tk(p.left)}</dd></div></dl>`}
    ${Object.entries(groups).map(([d, ts]) => `<h3 class="dayhead">${q ? fullDate(d) : date(d)}</h3><ul class="list">${ts.map(txRow).join('')}</ul>`).join('') || empty(q ? L('No record matches this search.', 'এই খোঁজে কিছু পাওয়া যায়নি।') : L('Nothing recorded for this month.', 'এ মাসে কিছু লেখা হয়নি।'))}
    ${list.length > shown.length ? btn('more', L(`Show more (${num(list.length - shown.length)} left)`, `আরও দেখুন (${num(list.length - shown.length)} বাকি)`), 'line wide') : ''}</div>`;
}

/* ---------- plan ---------- */
function plan() {
  const r = E.monthlyRoom(st, today()), t = today();
  const row = (act, id, name, sub, amount, extra = '') => `<li class="row"><button class="hit" data-act="${act}" data-id="${esc(id)}"><span><b>${esc(name)}</b><small>${sub}</small></span><span class="n">${amount}</span></button>${extra}</li>`;
  const block = (title, act, items, none, note = '') => `<section><div class="top"><h2>${title}</h2>${btn(act, L('Add', 'যোগ করুন'), 'line small')}</div>${note}${items.length ? `<ul class="list">${items.join('')}</ul>` : empty(none)}</section>`;
  return `<div class="wrap page"><h1>${M('Plan', 'পরিকল্পনা')}</h1>
    <section class="room"><div><p class="label">${L('A normal month leaves', 'সাধারণ মাসে বাঁচে')}</p><p class="fig">${tk(r.room)}</p>${r.income ? '' : `<p>${L('Add your salary or usual income to see this.', 'এটি দেখতে বেতন বা নিয়মিত আয় লিখুন।')}</p>`}</div>
      <ul>${[[L('Usual income', 'নিয়মিত আয়'), r.income], [L('Monthly bills', 'মাসিক বিল'), -r.bills], [L('Loan installments', 'ঋণের কিস্তি'), -r.debts], [L('Everyday budgets', 'নিত্যদিনের বাজেট'), -r.budgets], [L('Set aside for bigger costs', 'বড় খরচের জন্য আলাদা'), -r.reserves]].map(([a, b]) => `<li><span>${a}</span><span class="n">${tk(b)}</span></li>`).join('')}</ul></section>
    <div class="cols"><div>
    ${block(L('Monthly bills', 'মাসিক বিল'), 'addbill', [...st.bills].sort((a, b) => a.day - b.day).map(b => row('bill', b.id, b.name, L(`Day ${num(b.day)} of each month`, `প্রতি মাসের ${num(b.day)} তারিখ`), tk(b.amount))), L('Rent, internet, electricity, money sent home.', 'ভাড়া, ইন্টারনেট, বিদ্যুৎ, বাড়িতে পাঠানো টাকা।'))}
    ${block(L('Everyday budgets', 'নিত্যদিনের বাজেট'), 'addbudget', E.safeToSpend(st, t).budgets.map(b => row('budget', b.category, cat(b.category), `<span class="meter"><i style="width:${Math.min(100, b.amount ? b.spent / b.amount * 100 : 0)}%"></i></span>${b.spent > b.amount ? L(`${tk(b.spent - b.amount)} over`, `${tk(b.spent - b.amount)} বেশি`) : L(`${tk(b.left)} left until payday`, `বেতন পর্যন্ত ${tk(b.left)} বাকি`)}`, tk(b.amount))), L('Bazar, transport and other needs between paydays.', 'দুই বেতনের মাঝের বাজার, যাতায়াত ও অন্যান্য খরচ।'))}
    </div><div>
    ${block(L('Bigger costs ahead', 'সামনের বড় খরচ'), 'addperiodic', [...st.periodic].sort((a, b) => a.due.localeCompare(b.due)).map(p => { const x = E.reserve(p, t); return row('periodic', p.id, p.name, L(`${fullDate(p.due)}. ${tk(x.held)} set aside, ${tk(x.monthly)} a month`, `${fullDate(p.due)}। ${tk(x.held)} আলাদা, মাসে ${tk(x.monthly)}`), tk(p.amount), btn('pay', L('Paid', 'দিয়েছি'), 'line small', `data-kind="periodic" data-id="${p.id}" data-period="${E.ym(p.due)}" data-amount="${p.amount}"`)); }), L('Eid, Qurbani, school admission, insurance, servicing.', 'ঈদ, কোরবানি, স্কুলে ভর্তি, বিমা, সার্ভিসিং।'), st.periodic.length ? `<p class="note">${L(`Setting aside ${tk(r.reserves)} a month covers these in time.`, `মাসে ${tk(r.reserves)} আলাদা রাখলে সময়মতো সব খরচ মিটবে।`)}</p>` : '')}
    ${block(L('Savings goals', 'সঞ্চয়ের লক্ষ্য'), 'addgoal', st.goals.map(g => { const x = E.goalPlan(g, t); return row('goal', g.id, g.name, `<span class="meter"><i style="width:${x.pct}%"></i></span>${x.left ? L(`${num(x.pct)}% saved, ${tk(x.left)} to go`, `${num(x.pct)}% জমেছে, ${tk(x.left)} বাকি`) + (x.late ? L('. The date has passed', '। তারিখ পেরিয়ে গেছে') : x.monthly ? L(`. Save ${tk(x.monthly)} a month for ${fullDate(g.date)}`, `। ${fullDate(g.date)} এর জন্য মাসে ${tk(x.monthly)} জমান`) : '') : L('Reached', 'পূরণ হয়েছে')}`, tk(g.target), x.left ? btn('addto', L('Add money', 'টাকা যোগ'), 'line small', `data-id="${g.id}"`) : ''); }), L('A laptop, an emergency fund, a trip.', 'ল্যাপটপ, জরুরি তহবিল, ভ্রমণ।'))}
    ${block(L('Loans', 'ঋণ ও ধার'), 'adddebt', st.debts.map(d => { const left = E.outstanding(st, d); return row('debt', d.id, d.name, `${d.dir === 'owe' ? L('You owe', 'আপনার দেনা') : L('Owed to you', 'আপনার পাওনা')}${!left ? L(', fully paid', ', শোধ হয়েছে') : d.installment ? L(`, ${tk(d.installment)} a month${d.viaPayroll ? ' from salary' : ''}`, `, মাসে ${tk(d.installment)}${d.viaPayroll ? ' বেতন থেকে' : ''}`) : ''}`, tk(left), left ? btn('pay', d.dir === 'owe' ? L('Pay', 'শোধ') : L('Got it back', 'ফেরত পেয়েছি'), 'line small', `data-kind="debt" data-id="${d.id}"`) : ''); }), L('Money you owe, and money people owe you.', 'আপনার দেনা, আর অন্যের কাছে আপনার পাওনা।'))}
    </div></div></div>`;
}

/* ---------- reports ---------- */
function reports() {
  const t = today(); view.year ||= +t.slice(0, 4);
  const y = E.year(st, view.year, t), T = y.total, old = E.year(st, view.year - 1, t), max = Math.max(1, ...y.months.flatMap(m => [m.income, m.expense + m.repaid]));
  const step = [1, 2, 2.5, 5, 10].map(k => k * 10 ** Math.floor(Math.log10(max / 3))).find(s => s * 4 >= max) || max / 3, ticks = []; for (let v = step; v <= max * 1.02; v += step) ticks.push(v); const top = Math.max(max, ticks.at(-1) || 1);
  if (!view.pick || !view.pick.startsWith(String(view.year))) view.pick = y.months.filter(m => m.count).at(-1)?.month || `${view.year}-01`;
  const m = y.months.find(x => x.month === view.pick), cats = Object.entries(m.category).sort((a, b) => b[1] - a[1]), big = cats[0]?.[1] || 1;
  const diff = view.year === +t.slice(0, 4) ? E.changes(st, t) : [], est = view.year === +t.slice(0, 4) ? E.forecast(st, t) : [];
  const bars = (list, whole) => `<ul class="bars">${list.map(([n, v]) => `<li><span>${n}</span><span class="n">${tk(v)}</span><i style="width:${v / whole * 100}%"></i></li>`).join('')}</ul>`;
  const before = v => old.used >= 3 ? ` (${L('last year', 'গত বছর')} ${tk(v)})` : ''; // one or two months would mislead
  return `<div class="wrap page"><div class="top"><h1>${M('Yearly report', 'বছরের প্রতিবেদন')}</h1><div class="step">${btn('year', '‹', 'line sq', `data-n="-1" aria-label="${L('Previous year', 'আগের বছর')}"`)}<b>${num(view.year)}</b>${btn('year', '›', 'line sq', `data-n="1" aria-label="${L('Next year', 'পরের বছর')}" ${view.year >= +t.slice(0, 4) ? 'disabled' : ''}`)}</div></div>
  ${!y.used ? empty(L('No records in this year yet.', 'এ বছরে এখনো কোনো হিসাব নেই।')) : `
    <dl class="figs"><div><dt>${M('Income', 'আয়')}</dt><dd>${tk(T.income)}</dd></div><div><dt>${M('Expenses', 'খরচ')}</dt><dd>${tk(T.expense)}</dd></div><div><dt>${L('Loans repaid', 'ঋণ পরিশোধ')}</dt><dd>${tk(T.repaid)}</dd></div><div><dt>${L('Left over', 'বেঁচে গেছে')}</dt><dd>${tk(T.left)}</dd></div></dl>
    <section><h2>${L('Money in and out, month by month', 'মাসে মাসে আয় ও ব্যয়')}</h2><p class="key"><span class="k in"></span>${L('In', 'আয়')} <span class="k out"></span>${L('Out, with loan payments', 'ব্যয়, ঋণ পরিশোধসহ')}</p>
    <div class="chart"><div class="axis" aria-hidden="true">${ticks.map(v => `<span style="bottom:${v / top * 100}%">${short(v)}</span>`).join('')}</div><div class="plot">${ticks.map(v => `<hr style="bottom:${v / top * 100}%">`).join('')}${y.months.map(x => `<button data-act="pick" data-m="${x.month}" class="${x.month === view.pick ? 'on' : ''}" aria-pressed="${x.month === view.pick}" aria-label="${monthYear(x.month)}: ${L('in', 'আয়')} ${tk(x.income)}, ${L('out', 'ব্যয়')} ${tk(x.expense + x.repaid)}"><span class="pair"><i class="in" style="height:${x.income / top * 100}%"></i><i class="out" style="height:${(x.expense + x.repaid) / top * 100}%"></i></span><small>${month(x.month, true)}</small><span class="tip"><b>${monthYear(x.month)}</b>${L('In', 'আয়')} ${tk(x.income)}<br>${L('Out', 'ব্যয়')} ${tk(x.expense + x.repaid)}<br>${L('Left', 'বাকি')} ${tk(x.left)}</span></button>`).join('')}</div></div>
    <details class="asTable"><summary>${L('Show as a table', 'ছক আকারে দেখুন')}</summary><div class="scroll"><table><thead><tr><th>${L('Month', 'মাস')}</th><th>${L('In', 'আয়')}</th><th>${L('Fixed', 'নির্দিষ্ট')}</th><th>${L('Changing', 'পরিবর্তনশীল')}</th><th>${L('Once in a while', 'মাঝে মাঝে')}</th><th>${L('One time', 'একবারই')}</th><th>${L('Loans', 'ঋণ')}</th><th>${L('Left', 'বাকি')}</th></tr></thead><tbody>${y.months.map(x => `<tr><td>${month(x.month)}</td>${x.count ? [x.income, x.nature.fixed, x.nature.variable, x.nature.periodic, x.nature.onetime, x.repaid, x.left].map(v => `<td>${tk(v)}</td>`).join('') : '<td colspan="7">–</td>'}</tr>`).join('')}</tbody></table></div></details></section>
    <div class="cols"><div><section><h2>${monthYear(m.month)}</h2>${m.count ? `<dl class="trio"><div><dt>${L('In', 'আয়')}</dt><dd>${tk(m.income)}</dd></div><div><dt>${L('Out', 'ব্যয়')}</dt><dd>${tk(m.expense + m.repaid)}</dd></div><div><dt>${L('Left', 'বাকি')}</dt><dd>${tk(m.left)}</dd></div></dl><h3>${L('Where it went', 'কোথায় গেছে')}</h3>${cats.length ? bars(cats.slice(0, 8).map(([k, v]) => [cat(k), v]).concat(cats.length > 8 ? [[L('Everything else', 'বাকি সব'), cats.slice(8).reduce((a, c) => a + c[1], 0)]] : []), big) : `<p>${L('No spending.', 'কোনো খরচ নেই।')}</p>`}` : empty(L('Nothing recorded for this month.', 'এ মাসে কিছু লেখা হয়নি।'))}</section>${T.gross ? `<section><h2>${M('Salary', 'বেতন')}</h2><ul class="facts">${[[L('Before cuts', 'কাটার আগে'), T.gross], [L('Allowances, bonus, overtime', 'ভাতা, বোনাস, ওভারটাইম'), T.allowancesBonuses], [L('Cut by employer', 'অফিস কেটেছে'), -T.deductions], [L('of which unpaid leave', 'এর মধ্যে বিনা বেতনে ছুটি'), -T.leave], [L('Received', 'হাতে পেয়েছেন'), T.salaryNet]].map(([a, b]) => `<li><span>${a}</span><b>${tk(b)}</b></li>`).join('')}</ul></section>` : ''}</div>
    <div><section><h2>${L('The year in short', 'এক নজরে বছর')}</h2><ul class="facts">${[
      [L('Average month, in', 'গড় মাসিক আয়'), tk(y.avgIncome) + before(old.avgIncome)], [L('Average month, spent', 'গড় মাসিক খরচ'), tk(y.avgExpense) + before(old.avgExpense)],
      [L('Highest income', 'সবচেয়ে বেশি আয়'), `${month(y.topIncome.month)}, ${tk(y.topIncome.income)}`], [L('Highest spending', 'সবচেয়ে বেশি খরচ'), `${month(y.topExpense.month)}, ${tk(y.topExpense.expense)}`],
      [L('Moved into savings and investments', 'সঞ্চয় ও বিনিয়োগে গেছে'), tk(T.invested)], [L('Change in net worth', 'মোট সম্পদের পরিবর্তন'), y.worthStart || old.used ? tk(E.money(y.worthEnd - y.worthStart), true) : L('Needs a year of records', 'এক বছরের হিসাব লাগবে')],
    ].map(([a, b]) => `<li><span>${a}</span><b>${b}</b></li>`).join('')}</ul><p class="note">${L(`Averages use the ${num(y.used)} months that have records.`, `যে ${num(y.used)} মাসের হিসাব আছে, গড় শুধু সেগুলো ধরে।`)}</p></section>
    ${diff.length ? `<section><h2>${L('Changed this month', 'এ মাসে যা বদলেছে')}</h2><ul class="say">${diff.slice(0, 3).map(d => `<li>${d.diff > 0 ? L(`${cat(d.category)} is up ${tk(d.diff)}: ${tk(d.now)} so far, ${tk(d.before)} by this day last month.`, `${cat(d.category)} ${tk(d.diff)} বেড়েছে: এখন পর্যন্ত ${tk(d.now)}, গত মাসে এই দিনে ছিল ${tk(d.before)}।`) : L(`${cat(d.category)} is down ${tk(-d.diff)}: ${tk(d.now)} so far, ${tk(d.before)} by this day last month.`, `${cat(d.category)} ${tk(-d.diff)} কমেছে: এখন পর্যন্ত ${tk(d.now)}, গত মাসে এই দিনে ছিল ${tk(d.before)}।`)}</li>`).join('')}</ul></section>` : ''}
    ${est.length ? `<section><h2>${L('Likely next month (estimate)', 'আগামী মাসে সম্ভাব্য খরচ (অনুমান)')}</h2><ul class="facts">${est.slice(0, 5).map(e => `<li><span>${cat(e.category)}</span><b>${e.low === e.high ? tk(e.low) : `${tk(e.low)} – ${plain(e.high)}`}</b></li>`).join('')}</ul><p class="note">${L('Lowest and highest of your last three months. Not a promise.', 'গত তিন মাসের সবচেয়ে কম ও বেশি। নিশ্চিত হিসাব নয়।')}</p></section>` : ''}
    </div></div>`}
    <div class="acts noprint">${btn('print', L('Print or save as PDF', 'প্রিন্ট বা পিডিএফ করুন'), 'line')}${btn('csv', L('Download CSV', 'সিএসভি নামান'), 'line')}</div></div>`;
}

/* ---------- accounts ---------- */
function accounts() {
  const w = E.netWorth(st), group = (title, list) => list.length ? `<section><h2>${title}</h2><ul class="list">${list.map(a => `<li class="row"><button class="hit" data-act="account" data-id="${a.id}"><span><b>${esc(a.name)}</b><small>${word(KIND, a.kind)}${a.kind === 'investment' ? L(', value entered by you', ', মূল্য আপনার লেখা') : ''}</small></span><span class="n">${tk(E.balance(st, a))}</span></button></li>`).join('')}</ul></section>` : '';
  return `<div class="wrap page"><div class="top"><h1>${M('Accounts', 'অ্যাকাউন্ট')}</h1>${btn('addaccount', L('Add account', 'অ্যাকাউন্ট যোগ'), 'main')}</div>
    <section class="room"><div><p class="label">${M('Net worth', 'মোট সম্পদ')}</p><p class="fig">${tk(w.net)}</p></div><ul>${[[L('In all accounts', 'সব অ্যাকাউন্টে'), w.accounts], [L('People owe you', 'আপনার পাওনা'), w.lent], [L('You owe', 'আপনার দেনা'), -w.owed]].map(([a, b]) => `<li><span>${a}</span><span class="n">${tk(b)}</span></li>`).join('')}</ul></section>
    ${st.accounts.length ? `<div class="cols"><div>${group(L('For daily spending', 'দৈনন্দিন খরচের জন্য'), st.accounts.filter(a => a.spendable))}<div class="acts">${btn('check', L('Check my balances', 'ব্যালেন্স মিলিয়ে নিন'), 'line')}${st.accounts.length > 1 ? btn('transfer', L('Move money', 'টাকা সরান'), 'line') : ''}</div></div><div>${group(L('Savings and investments', 'সঞ্চয় ও বিনিয়োগ'), st.accounts.filter(a => !a.spendable)) || `<section><h2>${L('Savings and investments', 'সঞ্চয় ও বিনিয়োগ')}</h2>${empty(L('DPS, fixed deposits, shares or gold you do not spend from.', 'ডিপিএস, এফডিআর, শেয়ার বা সোনা, যা থেকে খরচ করেন না।'), 'addaccount', L('Add one', 'যোগ করুন'))}</section>`}</div></div>` : empty(L('Add the places you keep money.', 'যেখানে টাকা রাখেন সেগুলো যোগ করুন।'), 'addaccount', L('Add account', 'অ্যাকাউন্ট যোগ'))}</div>`;
}

/* ---------- settings ---------- */
function settings() {
  const pick = (k, set, now) => `<div class="seg" role="group">${set.map(([v, t]) => btn('pref', t, now === v ? 'on' : '', `data-k="${k}" data-v="${v}" aria-pressed="${now === v}"`)).join('')}</div>`;
  const item = (t, d, c) => `<li class="set"><div><b>${t}</b>${d ? `<small>${d}</small>` : ''}</div>${c}</li>`;
  return `<div class="wrap page narrow"><h1>${M('Settings', 'সেটিংস')}</h1>
    <ul class="list">${item(L('Language', 'ভাষা'), '', pick('lang', [['bn', 'বাংলা'], ['en', 'English'], ['mix', 'বাংলা + English']], prefs.lang))}
    ${item(L('Numbers', 'সংখ্যা'), '', pick('digits', [['bn', '১২৩'], ['en', '123']], prefs.digits))}
    ${item(L('Payday, home and minimum', 'বেতনের দিন, বাসা ও ন্যূনতম টাকা'), L(`Payday ${num(st.profile.payday)}, ${word(HOME, st.profile.home).toLowerCase()}, keep at least ${tk(st.profile.buffer)}`, `বেতন ${num(st.profile.payday)} তারিখ, ${word(HOME, st.profile.home)}, অন্তত ${tk(st.profile.buffer)} রাখুন`), btn('profile', L('Change', 'বদলান'), 'line small'))}</ul>
    <h2>${L('Your records', 'আপনার হিসাব')}</h2>
    <ul class="list">${demo ? '' : item(L('Passcode', 'পাসকোড'), store.isLocked() ? L('On. Records on this device are encrypted.', 'চালু। এই ডিভাইসের হিসাব এনক্রিপ্ট করা।') : L('Off. Anyone who opens this browser can read your records.', 'বন্ধ। এই ব্রাউজার খুললে যে কেউ আপনার হিসাব দেখতে পারবে।'), btn('pass', store.isLocked() ? L('Turn off', 'বন্ধ করুন') : L('Set a passcode', 'পাসকোড দিন'), 'line small', store.canLock() ? '' : 'disabled'))}
    ${item(L('Backup file', 'ব্যাকআপ ফাইল'), st.backed ? L(`Last saved ${fullDate(st.backed)}`, `শেষ সংরক্ষণ ${fullDate(st.backed)}`) : L('Not saved yet. If this phone is lost, the records are lost with it.', 'এখনো নেওয়া হয়নি। ফোন হারালে হিসাবও হারাবে।'), btn('backup', L('Save backup', 'ব্যাকআপ নিন'), 'line small'))}
    ${demo ? '' : item(L('Restore', 'ফিরিয়ে আনুন'), L('Replaces what is here with a backup file.', 'এখানকার হিসাবের বদলে ব্যাকআপের হিসাব বসবে।'), btn('restore', L('Choose file', 'ফাইল বাছুন'), 'line small'))}
    ${item(L('Spreadsheet', 'স্প্রেডশিট'), L('Every record as a CSV file.', 'সব হিসাব সিএসভি ফাইলে।'), btn('csv', L('Download', 'নামান'), 'line small'))}
    ${item(demo ? L('Start my own book', 'নিজের হিসাব শুরু করুন') : L('Delete everything', 'সব মুছুন'), demo ? L('You are looking at made-up records.', 'আপনি বানানো হিসাব দেখছেন।') : L('Removes all records from this device.', 'এই ডিভাইস থেকে সব হিসাব মুছে যাবে।'), demo ? `<a class="btn line small" href="./">${L('Start', 'শুরু')}</a>` : btn('wipe', L('Delete', 'মুছুন'), 'line small danger'))}</ul>
    <p class="note">${L('TakaSense keeps records on this device only. There is no account and no cloud copy, and it never asks for a bank PIN, password or OTP. It is a record book and planner, not a bank or an investment adviser.', 'টাকাসেন্স শুধু এই ডিভাইসে হিসাব রাখে। কোনো অ্যাকাউন্ট বা ক্লাউড কপি নেই, আর এটি কখনো ব্যাংকের পিন, পাসওয়ার্ড বা ওটিপি চায় না। এটি হিসাবের খাতা ও পরিকল্পনার টুল, ব্যাংক বা বিনিয়োগ পরামর্শক নয়।')}</p></div>`;
}
function editProfile() {
  form({
    title: L('Payday, home and minimum', 'বেতনের দিন, বাসা ও ন্যূনতম টাকা'), value: st.profile,
    fields: [{ ...F.day(L('Day of the month your money comes', 'মাসের কত তারিখে টাকা আসে')), k: 'payday' }, { k: 'home', label: L('Your home', 'আপনার বাসা'), type: 'select', options: options(HOME) },
      { k: 'buffer', label: L('Always keep at least', 'সব সময় অন্তত রাখুন'), type: 'amount' }, { k: 'monthlyIncome', label: L('Usual monthly income', 'নিয়মিত মাসিক আয়'), type: 'amount', hint: st.salary ? L('Not used while a salary is saved.', 'বেতন লেখা থাকলে এটি ব্যবহার হয় না।') : '' }],
    onSave: v => commit(s => Object.assign(s.profile, v), L('Saved', 'সংরক্ষণ হয়েছে')),
  });
}
function download(name, text, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function restore() {
  const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json';
  i.onchange = async () => {
    let s = null; try { s = E.checkState(JSON.parse(await i.files[0].text())); } catch { /* not JSON */ }
    if (!s) return toast(L('This is not a TakaSense backup, or it is damaged. Nothing was changed.', 'এটি টাকাসেন্সের ব্যাকআপ নয় অথবা ফাইলটি নষ্ট। কিছু বদলানো হয়নি।'));
    s.ready = true; delete s.sample; commit(x => { for (const k in x) delete x[k]; Object.assign(x, s); Object.assign(prefs, s.prefs); }, L(`${num(s.tx.length)} records restored`, `${num(s.tx.length)}টি হিসাব ফিরেছে`));
  };
  i.click();
}
function passcode() {
  if (store.isLocked()) return form({ title: L('Turn off the passcode?', 'পাসকোড বন্ধ করবেন?'), intro: L('Your records will be stored without encryption on this device.', 'এই ডিভাইসে আপনার হিসাব এনক্রিপশন ছাড়া থাকবে।'), fields: [], submit: L('Turn off', 'বন্ধ করুন'), onSave: async () => { await store.setPass(null, st); render(); toast(L('Passcode is off', 'পাসকোড বন্ধ')); } });
  form({
    title: L('Set a passcode', 'পাসকোড দিন'), submit: L('Encrypt my records', 'হিসাব এনক্রিপ্ট করুন'),
    intro: L('There is no way to recover a forgotten passcode, so save a backup file first. A longer passcode is much harder to guess.', 'পাসকোড ভুলে গেলে ফেরানোর উপায় নেই, তাই আগে ব্যাকআপ নিন। পাসকোড যত লম্বা, অনুমান করা তত কঠিন।'),
    fields: [{ k: 'a', label: L('Passcode, at least 6 characters', 'পাসকোড, অন্তত ৬ অক্ষর'), type: 'password', req: true, test: x => x.length < 6 ? L('Use at least 6 characters', 'অন্তত ৬ অক্ষর দিন') : '' }, { k: 'b', label: L('Type it again', 'আবার লিখুন'), type: 'password', req: true, test: (x, v) => x !== v.a ? L('The two do not match', 'দুটি মিলছে না') : '' }],
    onSave: async v => { await store.setPass(v.a, st); render(); toast(L('Records are now encrypted', 'হিসাব এখন এনক্রিপ্ট করা')); },
  });
}

/* ---------- first run ---------- */
const draft = { role: 'salaried', home: 'rent', payday: '1', income: '', acc: {}, bills: {}, everyday: {}, big: {}, buffer: '' };
const START = [['cash', 'cash'], ['bKash', 'mfs'], ['Nagad', 'mfs'], ['bank', 'bank']];
const startName = k => k === 'cash' ? L('Cash', 'নগদ টাকা') : k === 'bank' ? L('Bank', 'ব্যাংক') : k;
const homeBills = () => ({
  rent: ['rent', 'utilities', 'internet', 'service', 'family'], own: ['utilities', 'internet', 'service', 'family'], ownloan: ['homeloan', 'utilities', 'internet', 'service'],
  parents: ['family', 'internet', 'education'], hostel: ['hostel', 'internet', 'education'], other: ['utilities', 'internet', 'family'],
})[draft.home];
const billName = k => k === 'homeloan' ? L('Housing loan installment', 'বাড়ির ঋণের কিস্তি') : k === 'hostel' ? L('Hostel or mess', 'হোস্টেল বা মেস') : cat(k);
const nextSeason = m => { const y = +today().slice(0, 4), d = `${y}-${m}-10`; return d > today() ? d : `${y + 1}-${m}-10`; };
function buildState() {
  const s = E.emptyState(), A = x => { const v = E.parseAmount(x || '0'); return v > 0 ? v : 0; }, t = today();
  s.prefs = { ...prefs };
  s.profile = { ...s.profile, role: draft.role, home: draft.home, payday: Math.min(31, Math.max(1, Math.round(A(draft.payday)) || 1)), buffer: A(draft.buffer), monthlyIncome: A(draft.income), expectsPay: draft.role === 'salaried' && A(draft.income) > 0 };
  for (const [k, kind] of START) if (k === 'cash' || A(draft.acc[k])) s.accounts.push({ id: uid(), name: startName(k), kind, spendable: true, opening: A(draft.acc[k]), opened: t });
  // The money on hand already includes the last pay, so this cycle is not waiting for it.
  for (const k of homeBills()) {
    const b = draft.bills[k] || {}, amount = A(b.amount), day = Math.min(31, Math.max(1, Math.round(A(b.day)) || 5)); if (!amount) continue;
    const skips = E.onDay(E.ym(t), day) <= t && !b.unpaid ? [E.ym(t)] : [], since = `${E.ym(t)}-01`;
    s.bills.push({ id: uid(), name: billName(k), category: k === 'homeloan' ? 'other' : k === 'hostel' ? 'rent' : k, amount, day, since, skips, accountId: [...s.accounts].sort((a, b) => b.opening - a.opening)[0].id });
  }
  for (const k of ['groceries', 'transport']) if (A(draft.everyday[k])) s.budgets.push({ category: k, amount: A(draft.everyday[k]) });
  for (const [k, c] of BIG()) if (A(draft.big[k]?.amount) && draft.big[k]?.due > t) s.periodic.push({ id: uid(), name: billBig(k), category: c, amount: A(draft.big[k].amount), due: draft.big[k].due, every: 12, start: t, saved: 0 });
  s.checked = t; s.ready = true; return s;
}
const BIG = () => [['eid', 'eid'], ['admission', 'education'], ['insurance', 'insurance']];
const billBig = k => ({ eid: L('Eid or Qurbani', 'ঈদ বা কোরবানি'), admission: L('School or course fees', 'স্কুল বা কোর্সের ফি'), insurance: L('Insurance', 'বিমা') })[k];
function setup() {
  const n = view.setup, val = (path, v = '') => `data-set="${path}" value="${esc(v)}"`;
  const amt = (id, label, path, v, hold = '') => `<div class="field"><label for="${id}">${label}</label><div class="amount"><span aria-hidden="true">৳</span><input id="${id}" inputmode="decimal" autocomplete="off" ${val(path, v)} placeholder="${hold || num(0)}"></div></div>`;
  const radio = (name, set, now) => `<div class="choices" role="radiogroup">${options(set).map(([k, t]) => `<label class="${now === k ? 'on' : ''}"><input type="radio" name="${name}" value="${k}" data-pick="${name}" ${now === k ? 'checked' : ''}>${t}</label>`).join('')}</div>`;
  const salaried = draft.role === 'salaried';
  const steps = [
    () => `<h1>${L('Know what you can safely spend', 'জানুন কত টাকা নিরাপদে খরচ করতে পারেন')}</h1><p class="lede">${L('A few questions, about two minutes. Everything stays on this device.', 'কয়েকটি প্রশ্ন, প্রায় দুই মিনিট। সব তথ্য এই ডিভাইসেই থাকবে।')}</p>
      <h2>${L('Language', 'ভাষা')}</h2><div class="seg">${[['bn', 'বাংলা'], ['en', 'English'], ['mix', 'বাংলা + English']].map(([v, t]) => btn('lang0', t, prefs.lang === v ? 'on' : '', `data-v="${v}" aria-pressed="${prefs.lang === v}"`)).join('')}</div>
      <p><a href="?demo">${L('Look around with made-up records first', 'আগে বানানো হিসাব দিয়ে দেখে নিন')}</a></p><p>${btn('restore', L('I have a backup file', 'আমার ব্যাকআপ ফাইল আছে'), 'link')}</p>`,
    () => `<h1>${L('About you', 'আপনার কথা')}</h1><h2>${L('What do you do?', 'আপনি কী করেন?')}</h2>${radio('role', ROLE, draft.role)}<h2>${L('Where do you live?', 'কোথায় থাকেন?')}</h2>${radio('home', HOME, draft.home)}
      <div class="two"><div class="field"><label for="payday">${salaried ? L('Payday (day of the month)', 'বেতনের দিন (মাসের তারিখ)') : L('Day your main money comes', 'মূল টাকা আসার তারিখ')}</label><input id="payday" inputmode="numeric" ${val('payday', draft.payday)}></div>${amt('income', salaried ? L('Usual take-home pay', 'হাতে পাওয়া বেতন') : L('Usual monthly income', 'নিয়মিত মাসিক আয়'), 'income', draft.income)}</div>`,
    () => `<h1>${L('Money you have now', 'এখন যত টাকা আছে')}</h1><p class="lede">${L('Look and type what is there. Leave the rest empty. Never enter a PIN.', 'দেখে লিখুন। বাকিগুলো খালি রাখুন। কখনো পিন লিখবেন না।')}</p>${START.map(([k]) => amt('a-' + k, startName(k), `acc.${k}`, draft.acc[k])).join('')}`,
    () => `<h1>${L('Monthly bills', 'মাসিক বিল')}</h1><p class="lede">${draft.home === 'own' ? L('You own your home, so there is no rent here.', 'নিজের বাড়ি, তাই এখানে ভাড়া নেই।') : L('Only what applies to you. Leave the rest empty.', 'যেগুলো আপনার জন্য প্রযোজ্য শুধু সেগুলো। বাকিগুলো খালি রাখুন।')}</p>${homeBills().map(k => { const b = draft.bills[k] || {}, past = E.parseAmount(b.amount || '') > 0 && passed({ day: Math.round(E.parseAmount(b.day || '5')) }); return `<div class="bill">${amt('b-' + k, billName(k), `bills.${k}.amount`, b.amount)}<div class="field"><label for="d-${k}">${L('Day due', 'তারিখ')}</label><input id="d-${k}" inputmode="numeric" ${val(`bills.${k}.day`, b.day ?? num(5))}></div><label class="check" ${past ? '' : 'hidden'}><input type="checkbox" data-set="bills.${k}.unpaid" ${b.unpaid ? 'checked' : ''}><span>${L("This month's is not paid yet", 'এ মাসেরটা এখনো দেওয়া হয়নি')}</span></label></div>`; }).join('')}`,
    () => `<h1>${L('Everyday and bigger costs', 'নিত্যদিনের ও বড় খরচ')}</h1><div class="two">${amt('e-g', L('Bazar for a month', 'মাসের বাজার'), 'everyday.groceries', draft.everyday.groceries)}${amt('e-t', L('Transport for a month', 'মাসের যাতায়াত'), 'everyday.transport', draft.everyday.transport)}</div>
      <h2>${L('Coming later this year', 'সামনে যা আসছে')}</h2>${BIG().map(([k], i) => `<div class="two">${amt('g-' + k, billBig(k), `big.${k}.amount`, draft.big[k]?.amount)}<div class="field"><label for="w-${k}">${L('Needed by', 'কবে লাগবে')}</label><input type="date" id="w-${k}" ${val(`big.${k}.due`, (draft.big[k] ||= { due: nextSeason(['03', '01', '06'][i]) }).due)}></div></div>`).join('')}
      <h2>${L('Emergency minimum', 'জরুরি ন্যূনতম টাকা')}</h2>${amt('buffer', L('Always keep at least', 'সব সময় অন্তত রাখুন'), 'buffer', draft.buffer)}`,
  ];
  return `<div class="setup"><div class="wrap narrow">${steps[n]()}</div><div class="bar"><div class="wrap narrow"><div id="peek" aria-live="polite">${n > 1 ? peek() : ''}</div><div class="acts">${n ? btn('back', L('Back', 'পেছনে'), 'quiet') : ''}${btn('next', n === steps.length - 1 ? L('See my number', 'আমার হিসাব দেখুন') : n ? L('Next', 'পরের ধাপ') : L('Start', 'শুরু করুন'), 'main')}</div></div></div></div>`;
}
const peek = () => { const s = E.safeToSpend(buildState(), today()); return `<small>${M('Safe to spend', 'নিরাপদে খরচযোগ্য')}</small><b>${tk(s.safe)}</b>`; };
function lockScreen(wrong) {
  document.body.className = 'locked';
  main.innerHTML = `<div class="setup"><form id="unlock" class="wrap narrow"><h1>${L('Enter your passcode', 'পাসকোড দিন')}</h1><div class="field"><label for="code">${L('Passcode', 'পাসকোড')}</label><input id="code" type="password" autocomplete="off" aria-invalid="${!!wrong}"><p class="error" ${wrong ? '' : 'hidden'}>${L('That passcode is not right. Try again.', 'পাসকোড ঠিক নয়। আবার চেষ্টা করুন।')}</p></div><button class="main">${L('Open', 'খুলুন')}</button></form></div>`;
  $('#code').focus();
}

/* ---------- drawing ---------- */
const SCREENS = { home, activity, plan, reports, accounts, settings };
const NAV = () => [['home', L('Home', 'হোম')], ['activity', L('Records', 'হিসাব')], ['plan', L('Plan', 'পরিকল্পনা')], ['reports', L('Reports', 'প্রতিবেদন')], ['accounts', L('Accounts', 'অ্যাকাউন্ট')], ['settings', L('Settings', 'সেটিংস')]];
let lastRoute = '';
function render() {
  if (!st) return;
  document.documentElement.lang = prefs.lang === 'en' ? 'en' : 'bn';
  if (!st.ready) { document.body.className = 'first'; main.innerHTML = setup(); return; }
  const r = SCREENS[location.hash.slice(1)] ? location.hash.slice(1) : 'home', open = r === lastRoute ? [...main.querySelectorAll('details')].map(d => d.open) : [];
  document.body.className = `at-${r}`;
  $('#nav').innerHTML = NAV().map(([k, t]) => `<a href="#${k}" class="${k}" ${k === r ? 'aria-current="page"' : ''}>${ICON[k]}<span>${t}</span></a>`).join('');
  $('#sample').innerHTML = demo ? `<div class="wrap">${L('Made-up records, for looking around.', 'দেখার জন্য বানানো হিসাব।')} <a href="./">${L('Start my own', 'নিজেরটা শুরু করুন')}</a></div>` : ''; $('#sample').hidden = !demo;
  main.innerHTML = SCREENS[r]();
  if (r === lastRoute) main.querySelectorAll('details').forEach((d, i) => { d.open = !!open[i]; }); else { scrollTo(0, 0); lastRoute = r; }
  document.title = r === 'home' ? 'TakaSense' : `${NAV().find(x => x[0] === r)[1]} · TakaSense`;
}

const by = (list, id) => list.find(x => x.id === id);
const ACT = {
  expense: () => editTx(null, { type: 'expense' }), income: () => editTx(null, { type: 'income' }), transfer: () => st.accounts.length > 1 ? editTx(null, { type: 'transfer' }) : editAccount(), salary: () => salaryForm(), sms: pasteSMS, check: checkBalances,
  tx: d => editTx(by(st.tx, d.id)), gotback: d => gotBack(by(st.tx, d.id)), pay: d => pay(d.kind, d.id, d.period, +d.amount), skip: d => skip(d.kind, d.id, d.period),
  addbill: () => editBill(), bill: d => editBill(by(st.bills, d.id)), addbudget: () => editBudget(), budget: d => editBudget(st.budgets.find(b => b.category === d.id)), addperiodic: () => editPeriodic(), periodic: d => editPeriodic(by(st.periodic, d.id)),
  addgoal: () => editGoal(), goal: d => editGoal(by(st.goals, d.id)), addto: d => addToGoal(by(st.goals, d.id)), adddebt: () => editDebt(), debt: d => editDebt(by(st.debts, d.id)), addaccount: () => editAccount(), account: d => editAccount(by(st.accounts, d.id)),
  month: d => { view.month = E.addMonth(view.month, +d.n); view.limit = 60; render(); }, type: d => { view.type = d.k; view.limit = 60; render(); }, more: () => { view.limit += 100; render(); },
  year: d => { view.year += +d.n; render(); }, pick: d => { view.pick = d.m; render(); $(`[data-m="${d.m}"]`)?.focus({ preventScroll: true }); }, print: () => print(),
  csv: () => download(`takasense-${today()}.csv`, E.toCSV(st, cat), 'text/csv;charset=utf-8'),
  backup: () => { st.backed = today(); download(`takasense-backup-${today()}.json`, JSON.stringify(st), 'application/json'); persist(); render(); toast(L('Backup saved. It is not encrypted, so keep it somewhere private.', 'ব্যাকআপ নেওয়া হয়েছে। এটি এনক্রিপ্ট করা নয়, তাই নিরাপদ জায়গায় রাখুন।')); },
  restore, pass: passcode, profile: editProfile,
  wipe: () => form({ title: L('Delete everything?', 'সব মুছবেন?'), intro: L(`All ${num(st.tx.length)} records on this device will be gone. This cannot be undone.`, `এই ডিভাইসের ${num(st.tx.length)}টি হিসাবই মুছে যাবে। আর ফেরানো যাবে না।`), fields: [], submit: L('Delete everything', 'সব মুছুন'), onSave: async () => { await store.wipe(); location.hash = ''; location.reload(); } }),
  pref: d => {
    prefs[d.k] = d.v; if (d.k === 'lang') { try { localStorage.setItem('ts-lang', d.v === 'en' ? 'en' : 'bn'); } catch { /* private mode */ } }
    commit(s => { s.prefs = { ...prefs }; if (demo && d.k === 'lang') translate(s, today(), d.v === 'en' ? 'en' : 'bn'); });
  },
  lang0: d => { prefs.lang = d.v; prefs.digits = d.v === 'en' ? 'en' : 'bn'; render(); },
  back: () => { view.setup--; render(); scrollTo(0, 0); },
  next: () => { if (view.setup < 4) { view.setup++; render(); scrollTo(0, 0); return; } st = buildState(); persist(); navigator.storage?.persist?.(); location.hash = 'home'; render(); scrollTo(0, 0); },
};
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) { ACT[b.dataset.act]?.(b.dataset); } });
document.addEventListener('submit', async e => {
  if (dlg.contains(e.target)) return; e.preventDefault();
  if (e.target.id === 'quick') {
    const raw = $('#line').value; if (!raw.trim()) return $('#line').focus();
    if (needAccount()) return;
    const d = E.readSMS(raw, st.accounts) || E.readLine(raw, st.accounts);
    if (!d) return toast(L('Write an amount too, such as: rickshaw 60', 'টাকার পরিমাণও লিখুন, যেমন: রিকশা ৬০'));
    if (d.trx || d.category === 'other' || d.type !== 'expense') { if (!d.date) delete d.date; return editTx(null, d); }
    commit(s => s.tx.push({ id: uid(), date: today(), scope: 'personal', nature: SPEND[d.category][2], ...d, accountId: d.accountId || lastAccount() }), L(`${tk(d.amount)}, ${cat(d.category)}, from ${accName(d.accountId || lastAccount())}`, `${tk(d.amount)}, ${cat(d.category)}, ${accName(d.accountId || lastAccount())} থেকে`));
    $('#line')?.focus();
  }
  if (e.target.id === 'afford') { view.price = $('#price').value; $('#answer').innerHTML = answer(view.price); }
  if (e.target.id === 'unlock') { const b = $('button', e.target); b.disabled = true; const s = await store.unlock($('#code').value); if (s) start(s); else lockScreen(true); }
});
document.addEventListener('input', e => {
  if (e.target.id === 'find') { view.find = e.target.value; const at = e.target.selectionStart; view.limit = 60; render(); const f = $('#find'); f.focus(); f.setSelectionRange(at, at); }
  const path = e.target.dataset?.set; if (!path) return;
  const keys = path.split('.'), last = keys.pop(); let o = draft; for (const k of keys) o = o[k] ||= {}; o[last] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
  if (keys[0] === 'bills') { const w = e.target.closest('.bill'), b = draft.bills[keys[1]]; $('.check', w).hidden = !(E.parseAmount(b.amount || '') > 0 && passed({ day: Math.round(E.parseAmount(b.day || '5')) })); }
  if (view.setup > 1) $('#peek').innerHTML = peek();
});
document.addEventListener('change', e => { const k = e.target.dataset?.pick; if (k) { draft[k] = e.target.value; const y = scrollY; render(); scrollTo(0, y); $(`[data-pick="${k}"][value="${e.target.value}"]`)?.focus({ preventScroll: true }); } });
addEventListener('hashchange', render);
let shownDay = today();
document.addEventListener('visibilitychange', () => { if (!document.hidden && today() !== shownDay && !dlg.open && st?.ready) { shownDay = today(); render(); } });
store.onOtherTab(async () => { if (dlg.open) return; const r = await store.load(); if (r.state) { st = r.state; Object.assign(prefs, st.prefs); render(); } else if (!r.locked) location.reload(); });

/* ---------- start ---------- */
function start(state) {
  st = state || E.emptyState();
  if (state) Object.assign(prefs, st.prefs);
  render();
}
(async () => {
  let wants; try { wants = localStorage.getItem('ts-lang'); } catch { /* private mode */ } wants ||= (navigator.language || '').slice(0, 2);
  prefs.lang = wants === 'bn' ? 'bn' : 'en'; prefs.digits = wants === 'bn' ? 'bn' : 'en';
  if (demo) { store.useSlot('demo'); st = sample(today(), prefs.lang, prefs.digits); render(); return persist(); }
  try {
    const r = await store.load();
    if (r.locked) lockScreen(); else start(r.state);
  } catch {
    main.innerHTML = `<div class="setup"><div class="wrap narrow"><h1>${L('Storage is blocked', 'সংরক্ষণ বন্ধ আছে')}</h1><p class="lede">${L('This browser does not allow saving on this device, often because of private mode. Open TakaSense in a normal window.', 'এই ব্রাউজারে ডিভাইসে সংরক্ষণ করা যাচ্ছে না, সম্ভবত প্রাইভেট মোডের কারণে। সাধারণ উইন্ডোতে খুলুন।')}</p><p><a href="?demo">${L('Look around with made-up records', 'বানানো হিসাব দিয়ে দেখুন')}</a></p></div></div>`;
  }
})();
if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('../sw.js').catch(() => {});
