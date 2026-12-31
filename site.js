import { parseAmount, toBangla, salaryTotals, reserve } from './app/engine.js';
const $ = q => document.querySelector(q);
let bn = false; try { bn = (localStorage.getItem('ts-lang') || (navigator.language || '').slice(0, 2)) === 'bn'; } catch { /* private mode */ }
const L = (e, b) => bn ? b : e, num = n => bn ? toBangla(n) : String(n), tk = n => (n < 0 ? '−' : '') + '৳' + num(Math.abs(n).toLocaleString('en-IN'));
document.querySelectorAll('[data-bn]').forEach(e => { e.dataset.en = e.textContent; });

// The hero page: the same sum the app does, with amounts anyone can change.
const rows = [
  { en: 'Money you have now', bn: 'এখন হাতে আছে', v: 25000, plus: 1 }, { en: 'House rent', bn: 'বাড়ি ভাড়া', v: 8000, c: 'var(--r1)' }, { en: 'Electricity and internet', bn: 'বিদ্যুৎ ও ইন্টারনেট', v: 1800, c: 'var(--r2)' },
  { en: 'Loan installment', bn: 'ঋণের কিস্তি', v: 2000, c: 'var(--r3)' }, { en: 'Bazar and transport', bn: 'বাজার ও যাতায়াত', v: 5000, c: 'var(--r4)' }, { en: 'Set aside for Eid', bn: 'ঈদের জন্য আলাদা', v: 1000, c: 'var(--r5)' },
];
const DAYS = 15;
function drawRows() { $('#rows').innerHTML = rows.map((r, i) => `<li><label for="r${i}">${L(r.en, r.bn)}</label><span class="f">${r.plus ? '' : '−'}৳<input id="r${i}" data-i="${i}" inputmode="numeric" autocomplete="off" maxlength="9" value="${num(r.v.toLocaleString('en-IN'))}"></span></li>`).join(''); }
function sum() {
  const safe = rows.reduce((t, r) => t + (r.plus ? r.v : -r.v), 0), out = $('#safe');
  out.textContent = tk(safe); out.classList.toggle('low', safe < 0);
  $('#perday').textContent = safe < 0 ? L(`Short by ${tk(-safe)} before payday.`, `বেতনের আগে ${tk(-safe)} কম পড়বে।`) : L(`About ${tk(Math.floor(safe / DAYS))} a day if payday is ${DAYS} days away.`, `বেতনের ${num(DAYS)} দিন বাকি থাকলে দিনে প্রায় ${tk(Math.floor(safe / DAYS))}।`);
  const parts = rows.filter(r => !r.plus && r.v > 0).map(r => [L(r.en, r.bn), r.v, r.c]); if (safe > 0) parts.push([L('Safe to spend', 'নিরাপদে খরচযোগ্য'), safe, 'var(--free)']);
  $('#splitline').textContent = safe >= 0 ? L(`Of ${tk(rows[0].v)}, only ${tk(safe)} is really free.`, `${tk(rows[0].v)} এর মধ্যে আসলে হাতে থাকে ${tk(safe)}।`) : L(`${tk(rows[0].v)} does not cover what is coming.`, `সামনের খরচের জন্য ${tk(rows[0].v)} যথেষ্ট নয়।`);
  $('#bar').innerHTML = parts.map(([, v, c]) => `<i style="flex:${v} 1 0;--c:${c}"></i>`).join(''); $('#bar').setAttribute('aria-label', parts.map(p => `${p[0]} ${tk(p[1])}`).join(', '));
  $('#legend').innerHTML = parts.map(([n, v, c]) => `<li><i style="--c:${c}"></i>${n} <b>${tk(v)}</b></li>`).join('');
}
$('#rows').addEventListener('input', e => { const v = parseAmount(e.target.value || '0'); if (v >= 0) { rows[e.target.dataset.i].v = Math.round(v); sum(); } });
$('#rows').addEventListener('focusout', e => { if (e.target.dataset.i) e.target.value = num(rows[e.target.dataset.i].v.toLocaleString('en-IN')); });

function eid() {
  const cost = +$('#cost').value, m = +$('#mon').value, r = reserve({ amount: cost, start: '2026-01-01', due: m === 12 ? '2027-01-01' : `2026-${String(m + 1).padStart(2, '0')}-01` }, '2026-01-01').monthly;
  $('#costOut').textContent = tk(cost); $('#monOut').textContent = L(`${m} month${m > 1 ? 's' : ''}`, `${num(m)} মাস`);
  $('#cost').setAttribute('aria-valuetext', tk(cost)); $('#mon').setAttribute('aria-valuetext', $('#monOut').textContent);
  $('#permonth').innerHTML = `${tk(r)}<small>${L(`a month, and ${tk(cost)} is ready in time`, `করে মাসে রাখলে সময়মতো ${tk(cost)} তৈরি`)}</small>`;
  $('#jars').innerHTML = Array.from({ length: m }, (_, i) => `<i style="height:${(i + 1) / m * 100}%"></i>`).join('');
}
$('#cost').oninput = $('#mon').oninput = eid;

const s = { basic: 20000, allowances: [{ amount: 7000 }], bonus: 3000, overtime: 1500, leave: 1000, loan: 2000, other: 500 }, t = salaryTotals(s);
const slip = () => { $('#slip').innerHTML = [['Basic salary', 'মূল বেতন', s.basic], ['House, medical and transport allowance', 'বাড়ি ভাড়া, চিকিৎসা ও যাতায়াত ভাতা', t.allowances], ['Bonus and overtime', 'বোনাস ও ওভারটাইম', t.extras], ['Before cuts', 'কাটার আগে', t.gross, 's'], ['Unpaid leave', 'বিনা বেতনে ছুটি', -t.leave], ['Loan installment', 'ঋণের কিস্তি', -t.loan], ['Other cuts', 'অন্যান্য কর্তন', -t.other], ['In your hand', 'হাতে পেলেন', t.net, 't']].map(([e, b, v, c]) => `<tr class="${c || ''}"><td>${L(e, b)}</td><td>${tk(v)}</td></tr>`).join(''); };

const HOMES = [
  ['Rented flat', 'ভাড়া বাসা', [['House rent', 'বাড়ি ভাড়া'], ['Electricity, gas and water', 'বিদ্যুৎ, গ্যাস ও পানি'], ['Service charge', 'সার্ভিস চার্জ'], ['Internet', 'ইন্টারনেট']]],
  ['Own home', 'নিজের বাড়ি', [['Electricity, gas and water', 'বিদ্যুৎ, গ্যাস ও পানি'], ['Building upkeep', 'বাড়ির রক্ষণাবেক্ষণ'], ['Internet', 'ইন্টারনেট']]],
  ['Own home with a loan', 'নিজের বাড়ি, ঋণ আছে', [['Housing loan installment', 'বাড়ির ঋণের কিস্তি'], ['Electricity, gas and water', 'বিদ্যুৎ, গ্যাস ও পানি'], ['Building upkeep', 'বাড়ির রক্ষণাবেক্ষণ'], ['Internet', 'ইন্টারনেট']]],
  ['With parents', 'বাবা-মায়ের সঙ্গে', [['Family contribution', 'পরিবারের খরচ'], ['Internet', 'ইন্টারনেট'], ['Education', 'পড়াশোনা']]],
  ['Hostel or mess', 'হোস্টেল বা মেস', [['Hostel or mess', 'হোস্টেল বা মেস'], ['Internet', 'ইন্টারনেট'], ['Education', 'পড়াশোনা']]],
];
let at = 0; const homes = () => { $('#homes').innerHTML = HOMES.map((h, i) => `<button data-h="${i}" aria-pressed="${i === at}">${L(h[0], h[1])}</button>`).join(''); $('#bills').innerHTML = HOMES[at][2].map(b => `<li>${L(...b)}</li>`).join(''); };
$('#homes').onclick = e => { const b = e.target.closest('[data-h]'); if (b) { at = +b.dataset.h; homes(); $(`[data-h="${at}"]`).focus(); } };

// Marigolds, as on every new-year ledger.
const petals = (x, y, r, a) => { const ring = (R, n, c, o = 0) => Array.from({ length: n }, (_, i) => { const q = (i + o) / n * 6.283; return `<circle cx="${(x + Math.cos(q) * R).toFixed(1)}" cy="${(y + Math.sin(q) * R).toFixed(1)}" r="${(r * .24).toFixed(1)}" fill="${c}"/>`; }).join(''); return `<circle cx="${x + 6}" cy="${y + 7}" r="${r * .98}" fill="#4a0612" opacity=".45"/>` + ring(r * .78, 13, a[0]) + ring(r * .56, 10, a[1], .5) + ring(r * .32, 7, a[2]) + `<circle cx="${x}" cy="${y}" r="${r * .2}" fill="${a[3]}"/>`; };
$('#fl').innerHTML = petals(58, 78, 34, ['#e07a00', '#f39a0b', '#ffb81c', '#ffd772']) + petals(146, 88, 30, ['#e79a00', '#ffb81c', '#ffcf55', '#ffe6a3']) + petals(106, 42, 38, ['#d96c00', '#ee8f06', '#ffad14', '#ffd36a']);

function speak() {
  document.documentElement.lang = bn ? 'bn' : 'en';
  document.querySelectorAll('[data-bn]').forEach(e => { e.textContent = bn ? e.dataset.bn : e.dataset.en; });
  $('#lang').textContent = bn ? 'English' : 'বাংলা'; $('#lang').lang = bn ? 'en' : 'bn';
  drawRows(); sum(); eid(); slip(); homes();
}
$('#lang').onclick = () => { bn = !bn; try { localStorage.setItem('ts-lang', bn ? 'bn' : 'en'); } catch { /* private mode */ } speak(); };
speak();

let ask; addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; $('#add').hidden = false; });
$('#add').onclick = async () => { ask?.prompt(); await ask?.userChoice; $('#add').hidden = true; };
if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
