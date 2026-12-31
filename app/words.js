// Words, numbers and dates in English, Bangla or both together.
import { toBangla } from './engine.js';
export const prefs = { lang: 'en', digits: 'en' };
/** Everyday text. Mixed mode reads as Bangla. */
export const L = (en, bn) => prefs.lang === 'en' ? en : bn;
/** Headings and money terms. Mixed mode shows both, so either word can be learned from the other. */
export const M = (en, bn) => prefs.lang === 'mix' ? `${bn} (${en})` : L(en, bn);
export const num = s => prefs.digits === 'bn' ? toBangla(s) : String(s);
export const plain = n => { const a = Math.abs(n), whole = Number.isInteger(a) ? 0 : 2; return num(a.toLocaleString('en-IN', { minimumFractionDigits: whole, maximumFractionDigits: whole })); };
export const tk = (n, plus) => (n < 0 ? '−' : plus && n > 0 ? '+' : '') + '৳' + plain(n);
/** 12,400 → 12K, for chart axes only. */
export const short = n => n >= 100000 ? num(+(n / 100000).toFixed(1)) + L('L', ' লাখ') : n >= 1000 ? num(+(n / 1000).toFixed(1)) + L('K', ' হা') : num(n);

const EN = 'January February March April May June July August September October November December'.split(' ');
const BN = 'জানুয়ারি ফেব্রুয়ারি মার্চ এপ্রিল মে জুন জুলাই আগস্ট সেপ্টেম্বর অক্টোবর নভেম্বর ডিসেম্বর'.split(' ');
const BS = 'জানু ফেব মার্চ এপ্রি মে জুন জুলা আগ সেপ্ট অক্টো নভে ডিসে'.split(' ');
export const month = (s, small) => { const i = +s.slice(5, 7) - 1; return L(small ? EN[i].slice(0, 3) : EN[i], small ? BS[i] : BN[i]); };
export const monthYear = s => `${month(s)} ${num(s.slice(0, 4))}`;
export const date = s => `${num(+s.slice(8))} ${L(EN[+s.slice(5, 7) - 1].slice(0, 3), BN[+s.slice(5, 7) - 1])}`;
export const fullDate = s => `${date(s)} ${num(s.slice(0, 4))}`;
export const days = n => L(`${num(n)} day${n === 1 ? '' : 's'}`, `${num(n)} দিন`);
export const months = n => L(`${num(n)} month${n === 1 ? '' : 's'}`, `${num(n)} মাস`);

// key: [English, Bangla, usual kind]
export const SPEND = {
  groceries: ['Groceries (bazar)', 'বাজার', 'variable'], eating: ['Eating out', 'বাইরে খাওয়া', 'variable'], transport: ['Transport', 'যাতায়াত', 'variable'],
  medicine: ['Medicine and doctor', 'ওষুধ ও ডাক্তার', 'variable'], recharge: ['Mobile recharge', 'মোবাইল রিচার্জ', 'variable'], shopping: ['Shopping', 'কেনাকাটা', 'variable'],
  rent: ['House rent', 'বাড়ি ভাড়া', 'fixed'], utilities: ['Electricity, gas, water', 'বিদ্যুৎ, গ্যাস, পানি', 'fixed'], internet: ['Internet', 'ইন্টারনেট', 'fixed'],
  service: ['Service charge and upkeep', 'সার্ভিস চার্জ ও রক্ষণাবেক্ষণ', 'fixed'], education: ['Education', 'পড়াশোনা', 'fixed'], family: ['Family contribution', 'পরিবারের খরচ', 'fixed'],
  insurance: ['Insurance', 'বিমা', 'periodic'], eid: ['Eid and Qurbani', 'ঈদ ও কোরবানি', 'periodic'], repairs: ['Repairs and servicing', 'মেরামত ও সার্ভিসিং', 'periodic'], tax: ['Tax', 'কর', 'periodic'],
  gadgets: ['Phone, laptop, furniture', 'ফোন, ল্যাপটপ, আসবাব', 'onetime'], emergency: ['Emergency', 'জরুরি খরচ', 'onetime'], fees: ['Charges and fees', 'চার্জ ও ফি', 'variable'], other: ['Other', 'অন্যান্য', 'variable'],
};
export const EARN = {
  salary: ['Salary', 'বেতন'], allowance: ['Money from family', 'পরিবার থেকে পাওয়া'], tuition: ['Tuition or scholarship', 'টিউশনি বা বৃত্তি'], freelance: ['Freelance work', 'ফ্রিল্যান্স কাজ'],
  business: ['Business', 'ব্যবসা'], rentin: ['Rent received', 'ভাড়া পাওয়া'], gift: ['Gift', 'উপহার'], other_income: ['Other income', 'অন্যান্য আয়'],
};
export const NATURE = { fixed: ['Fixed', 'নির্দিষ্ট'], variable: ['Changes monthly', 'পরিবর্তনশীল'], periodic: ['Once in a while', 'মাঝে মাঝে'], onetime: ['One time', 'একবারই'] };
export const SCOPE = { personal: ['Myself', 'নিজের'], household: ['Shared household', 'সংসারের'], family: ['Family contribution', 'পরিবারকে দেওয়া'], behalf: ['Paid for someone else', 'অন্যের হয়ে দেওয়া'], reimbursable: ['I will get this back', 'টাকা ফেরত পাব'] };
export const KIND = { cash: ['Cash', 'নগদ টাকা'], mfs: ['Mobile wallet', 'মোবাইল ওয়ালেট'], bank: ['Bank', 'ব্যাংক'], deposit: ['DPS or fixed deposit', 'ডিপিএস বা এফডিআর'], investment: ['Investment or gold', 'বিনিয়োগ বা সোনা'] };
export const HOME = { rent: ['I rent', 'ভাড়া বাসায় থাকি'], own: ['I own it, no loan', 'নিজের বাড়ি, ঋণ নেই'], ownloan: ['I own it, with a loan', 'নিজের বাড়ি, ঋণ আছে'], parents: ['With parents or family', 'বাবা-মা বা পরিবারের সঙ্গে'], hostel: ['Hostel or shared mess', 'হোস্টেল বা মেসে'], other: ['Something else', 'অন্য কিছু'] };
export const ROLE = { salaried: ['Salaried job', 'চাকরি করি'], student: ['Student', 'শিক্ষার্থী'], freelancer: ['Freelancer', 'ফ্রিল্যান্সার'], family: ['Running a household', 'সংসার চালাই'], other: ['Something else', 'অন্য কিছু'] };
export const word = (set, k) => set[k] ? L(set[k][0], set[k][1]) : k;
export const cat = k => word({ ...SPEND, ...EARN }, k);
export const options = set => Object.keys(set).map(k => [k, word(set, k)]);
