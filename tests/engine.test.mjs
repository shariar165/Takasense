import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../app/engine.js';

const T = '2026-12-10';
let n = 0;
const base = (o = {}) => ({ ...E.emptyState(), profile: { ...E.emptyState().profile, payday: 1 }, accounts: [{ id: 'cash', name: 'Cash', kind: 'cash', opening: 0, spendable: true, opened: '2026-01-01' }], ...o });
const tx = o => ({ id: 't' + ++n, date: T, accountId: 'cash', ...o });
const bill = o => ({ id: 'b' + ++n, name: 'x', amount: 0, day: 15, since: '2026-12-01', ...o });

test('the proposal example: 25,000 leaves 8,200', () => {
  const s = base({
    accounts: [{ id: 'cash', name: 'Cash', kind: 'cash', opening: 25000, spendable: true, opened: '2026-01-01' }],
    bills: [bill({ name: 'Rent', amount: 8000 }), bill({ name: 'Utilities', amount: 1800, day: 20 })],
    debts: [{ id: 'd1', dir: 'owe', name: 'Loan', amount: 20000, installment: 2000, day: 25, since: '2026-12-01', opened: '2026-12-01' }],
    budgets: [{ category: 'groceries', amount: 5000 }],
  });
  const r = E.safeToSpend(s, T);
  assert.equal(r.commitments, 11800); assert.equal(r.safe, 8200); assert.equal(r.days, 22); assert.equal(r.perDay, 372);
});

test('food money is not subtracted twice once it is spent', () => {
  const s = base({ budgets: [{ category: 'groceries', amount: 5000 }] });
  s.accounts[0].opening = 10000;
  assert.equal(E.safeToSpend(s, T).safe, 5000);
  s.tx.push(tx({ type: 'expense', amount: 1200, category: 'groceries', nature: 'variable' }));
  assert.equal(E.safeToSpend(s, T).safe, 5000);
  s.tx.push(tx({ type: 'expense', amount: 5000, category: 'groceries', nature: 'variable' }));
  assert.equal(E.safeToSpend(s, T).safe, 3800, 'overspending the budget does reduce it');
});

test('paying a bill does not change what is safe; an unplanned purchase does', () => {
  const s = base({ bills: [bill({ id: 'rent', amount: 4000 })] });
  s.accounts[0].opening = 10000;
  assert.equal(E.safeToSpend(s, T).safe, 6000);
  s.tx.push(tx({ type: 'expense', amount: 4000, category: 'rent', nature: 'fixed', billId: 'rent', period: '2026-12' }));
  assert.equal(E.safeToSpend(s, T).safe, 6000);
  s.tx.push(tx({ type: 'expense', amount: 500, category: 'shopping', nature: 'variable' }));
  assert.equal(E.safeToSpend(s, T).safe, 5500);
});

test('transfers are not spending; a transfer to savings leaves the spendable pool', () => {
  const s = base(); s.accounts[0].opening = 9000;
  s.accounts.push({ id: 'bk', name: 'bKash', kind: 'mfs', opening: 0, spendable: true, opened: '2026-01-01' }, { id: 'dps', name: 'DPS', kind: 'deposit', opening: 0, spendable: false, opened: '2026-01-01' });
  s.tx.push(tx({ type: 'transfer', amount: 5000, toAccountId: 'bk' }));
  assert.equal(E.safeToSpend(s, T).safe, 9000);
  assert.equal(E.period(s, '2026-12').expense, 0);
  s.tx.push(tx({ type: 'transfer', amount: 1000, toAccountId: 'dps' }));
  assert.equal(E.safeToSpend(s, T).safe, 8000);
  assert.equal(E.netWorth(s).net, 9000);
  assert.equal(E.period(s, '2026-12').invested, 1000);
});

test('salary slip matches the proposal: 31,500 gross, 28,000 net', () => {
  const r = E.salaryTotals({ basic: 20000, allowances: [{ amount: 5000 }, { amount: 1000 }, { amount: 1000 }], bonus: 3000, overtime: 1500, leave: 1000, loan: 2000, other: 500 });
  assert.equal(r.gross, 31500); assert.equal(r.deductions, 3500); assert.equal(r.net, 28000);
  assert.equal(E.leaveCut(20000, 1.5), 1000);
});

test('a loan paid through payroll lowers the debt once and is never a second cash cost', () => {
  const s = base({ debts: [{ id: 'L', dir: 'owe', name: 'Loan', amount: 10000, installment: 2000, day: 15, since: '2026-12-01', opened: '2026-12-01', viaPayroll: true }] });
  s.tx.push(tx({ type: 'income', amount: 18000, regular: true, date: '2026-12-01', salary: { basic: 20000, loan: 2000, debtId: 'L' } }));
  assert.equal(E.outstanding(s, s.debts[0]), 8000);
  assert.equal(E.safeToSpend(s, T).safe, 18000);
  s.tx.push(tx({ type: 'repay', amount: 1000, debtId: 'L' }));
  assert.equal(E.outstanding(s, s.debts[0]), 7000);
  const p = E.period(s, '2026-12'); assert.equal(p.repaid, 1000); assert.equal(p.payrollLoan, 2000); assert.equal(p.expense, 0);
});

test('installments never exceed what is still owed', () => {
  const s = base({ debts: [{ id: 'L', dir: 'owe', name: 'L', amount: 2500, installment: 2000, day: 5, since: '2026-11-01', opened: '2026-11-01' }] });
  assert.deepEqual(E.dueItems(s, T, '2027-01-01').map(d => d.amount), [2000, 500]);
});

test('reserves: 12,000 a year is 1,000 a month and is due in full in its own cycle', () => {
  const p = { id: 'p', name: 'Insurance', amount: 12000, start: '2026-01-05', due: '2027-01-05' };
  assert.deepEqual(E.reserve(p, '2026-01-05'), { monthly: 1000, held: 1000 });
  assert.deepEqual(E.reserve(p, '2026-06-20'), { monthly: 1000, held: 6000 });
  const s = base({ periodic: [{ ...p, due: '2026-12-20' }] }); s.accounts[0].opening = 20000;
  const r = E.safeToSpend(s, T); assert.equal(r.commitments, 12000); assert.equal(r.reserved, 0);
});

test('goal money is protected only when it sits in a spending account', () => {
  const s = base({ goals: [{ id: 'g', target: 60000, saved: 25000, accountId: 'sav' }] });
  s.accounts[0].opening = 30000; s.accounts.push({ id: 'sav', name: 'Savings', kind: 'bank', opening: 25000, spendable: false, opened: '2026-01-01' });
  assert.equal(E.safeToSpend(s, T).safe, 30000);
  s.goals[0].accountId = 'cash';
  assert.equal(E.safeToSpend(s, T).safe, 5000);
  assert.equal(E.goalPlan(s.goals[0], T).pct, 41.7); assert.equal(E.goalPlan(s.goals[0], T).left, 35000);
});

test('pay cycle: short months, early pay, late pay', () => {
  const s = base(); s.profile.payday = 31;
  assert.equal(E.cycle(s, '2027-02-10').end, '2027-02-28');
  assert.equal(E.cycle(s, '2027-02-28').start, '2027-02-28');
  assert.equal(E.cycle(s, '2027-02-28').end, '2027-03-31');
  s.profile.payday = 1; s.profile.expectsPay = true;
  assert.equal(E.cycle(s, '2026-12-03').waiting, true, 'late salary is noticed');
  s.tx.push(tx({ type: 'income', amount: 1, regular: true, date: '2026-12-28' }));
  assert.deepEqual(E.cycle(s, '2026-12-29'), { start: '2026-12-28', end: '2027-02-01', waiting: false });
  assert.deepEqual(E.cycle(s, '2027-01-04'), { start: '2026-12-28', end: '2027-02-01', waiting: false });
});

test('early salary brings the next rent into view', () => {
  const s = base({ bills: [bill({ amount: 8000, day: 5, id: 'rent' })] });
  s.tx.push(tx({ type: 'expense', amount: 0, billId: 'rent', period: '2026-12' }), tx({ type: 'income', amount: 30000, regular: true, date: '2026-12-28' }));
  assert.equal(E.safeToSpend(s, '2026-12-29').safe, 22000);
});

test('an overdue bill still counts, and a skipped one does not', () => {
  const s = base({ bills: [bill({ amount: 700, day: 5 })] });
  const d = E.dueItems(s, T, '2027-01-01'); assert.equal(d.length, 1); assert.equal(d[0].overdue, true);
  s.bills[0].skips = ['2026-12']; assert.equal(E.dueItems(s, T, '2027-01-01').length, 0);
});

test('can I afford it: yes, no with consequences, and no cash', () => {
  const s = base({ bills: [bill({ amount: 6000 })], profile: { ...E.emptyState().profile, payday: 1, buffer: 2000, monthlyIncome: 11000 } });
  s.accounts[0].opening = 12000; // safe 4,000
  const yes = E.canAfford(s, T, 3000); assert.equal(yes.ok, true); assert.equal(yes.left, 1000);
  const no = E.canAfford(s, T, 7000); assert.equal(no.ok, false); assert.equal(no.short, 3000);
  assert.deepEqual(no.hits, [{ key: 'buffer', amount: 2000 }, { key: 'commitments', amount: 1000 }]);
  assert.equal(no.room, 5000); assert.equal(no.months, 1);
  assert.equal(E.canAfford(s, T, 13000).noCash, true);
});

test('money that came back is not counted as spending or income', () => {
  const s = base(); s.tx.push(tx({ type: 'expense', amount: 900, category: 'eating', refunded: 'r1', scope: 'reimbursable' }), tx({ id: 'r1', type: 'refund', amount: 900 }));
  const p = E.period(s, '2026-12'); assert.equal(p.expense, 0); assert.equal(p.income, 0); assert.equal(E.balance(s, s.accounts[0]), 0);
});

test('year report: averages use only months that have records', () => {
  const s = base();
  s.tx.push(tx({ type: 'income', amount: 30000, date: '2026-10-01' }), tx({ type: 'income', amount: 40000, date: '2026-11-01' }), tx({ type: 'expense', amount: 5000, date: '2026-11-03', category: 'rent', nature: 'fixed' }));
  const y = E.year(s, 2026, T); assert.equal(y.months.length, 12); assert.equal(y.used, 2); assert.equal(y.avgIncome, 35000); assert.equal(y.topIncome.month, '2026-11'); assert.equal(y.total.left, 65000);
});

test('amounts: Bangla digits, commas, and rejected text', () => {
  assert.equal(E.parseAmount('১২,৫০০'), 12500); assert.equal(E.parseAmount('৳ 1,00,000.50'), 100000.5);
  assert.ok(Number.isNaN(E.parseAmount('12a'))); assert.ok(Number.isNaN(E.parseAmount('')));
});

test('one-line entry in English, Banglish and Bangla', () => {
  const acc = [{ id: 'c', name: 'Cash', kind: 'cash' }, { id: 'b', name: 'bKash', kind: 'mfs' }];
  assert.deepEqual(E.readLine('bazar 500 bkash', acc), { type: 'expense', amount: 500, accountId: 'b', category: 'groceries', note: 'bazar' });
  assert.equal(E.readLine('রিকশা ৬০', acc).category, 'transport'); assert.equal(E.readLine('রিকশা ৬০', acc).amount, 60);
  assert.equal(E.readLine('বাজার ৩৫০টাকা বিকাশ', acc).accountId, 'b'); assert.equal(E.readLine('বাজার ৩৫০টাকা', acc).amount, 350);
  assert.equal(E.readLine('tuition pelam 4000', acc).type, 'income');
  assert.equal(E.readLine('hello', acc), null);
});

test('pasted wallet messages become drafts', () => {
  const acc = [{ id: 'c', name: 'Cash', kind: 'cash' }, { id: 'b', name: 'bKash', kind: 'mfs' }];
  const a = E.readSMS('Payment Tk 350.00 to SHOP successful. Ref 1. Fee Tk 0.00. Balance Tk 4,650.00. TrxID ABC1234XYZ at 09/12/2026 18:20', acc);
  assert.equal(a.type, 'expense'); assert.equal(a.amount, 350); assert.equal(a.after, 4650); assert.equal(a.date, '2026-12-09'); assert.equal(a.trx, 'ABC1234XYZ');
  const b = E.readSMS('You have received Tk 1,500.00 from 01700000000. Fee Tk 0.00. Balance Tk 6,150.00. TrxID ABC1234XYQ at 10/12/2026 10:00', acc);
  assert.equal(b.type, 'income'); assert.equal(b.amount, 1500);
  const c = E.readSMS('Cash Out Tk 1,000.00 to 01700000000 successful. Fee Tk 18.50. Balance Tk 5,131.50. TrxID ABC1234XYR at 10/12/2026 11:00', acc);
  assert.equal(c.type, 'transfer'); assert.equal(c.fee, 18.5); assert.equal(c.toAccountId, 'c');
  assert.equal(E.readSMS('Get Tk 50 cashback on your next recharge', acc), null, 'adverts are ignored');
});

test('CSV: quotes, formulas and Bangla survive', () => {
  const s = base(); s.tx.push(tx({ type: 'expense', amount: 5, category: 'other', note: '=1+1,"x"' }), tx({ type: 'expense', amount: 6, category: 'other', note: 'বাজার' }));
  const c = E.toCSV(s); assert.ok(c.startsWith('\ufeff')); assert.ok(c.includes(`"'=1+1,""x"""`)); assert.ok(c.includes('বাজার'));
});

test('broken backups are refused', () => {
  const s = base(); assert.ok(E.checkState(JSON.parse(JSON.stringify(s))));
  assert.equal(E.checkState({ v: 1 }), null); assert.equal(E.checkState({ ...s, tx: [{ id: 'a', date: 'x', amount: 1 }] }), null);
  assert.equal(E.checkState({ ...s, tx: [{ id: '"><img>', date: T, amount: 1 }] }), null);
});
