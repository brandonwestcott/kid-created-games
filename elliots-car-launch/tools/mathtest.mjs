// Checks the 2nd grade maths rules on many random problems. node tools/mathtest.mjs
import { makeProblem } from '../js/math.js';
const digits = n => [n % 10, Math.floor(n / 10) % 10, Math.floor(n / 100)];
const small = (a, b) => b < a && (a % 10 >= b % 10 || Math.floor(b / 10) === Math.floor(a / 10) - 1);
const RULES = {
  '+': (a, b) => {
    const x = digits(a), y = digits(b), sums = x.map((d, i) => d + y[i]), over = sums.filter(s => s > 9).length;
    const chain = sums.some((s, i) => s === 9 && sums[i - 1] > 9), high = sums[1] > 9 || sums[2] > 9;
    return over < 2 && !chain && !(high && (a > 99 || b > 99) && (x[0] || y[0]));
  },
  '−': (a, b) => {
    if (b < 1 || b >= a) return false; if (a < 100) return small(a, b);
    const h = Math.floor(a / 100), rest = a % 100;
    return (Math.floor(b / 100) === h && small(rest, b % 100)) || b % 100 === 0 || b % 100 === rest || b === rest - rest % 10 || (!rest && a - b <= 20);
  },
  '×': (a, b) => (a <= 12 && b <= 12) || (a <= 99 && (b === 5 || b === 10)),
  '÷': (a, b) => a <= 20 && a % b === 0,
};
const DO = { '+': (a, b) => a + b, '−': (a, b) => a - b, '×': (a, b) => a * b, '÷': (a, b) => a / b };
const check = t => { const [a, o, b] = t.split(' '); return RULES[o](+a, +b); };
let bad = 0; const fail = (...x) => { if (bad++ < 20) console.log('FAIL', ...x); };
for (const t of ['23 + 29', '92 + 11', '130 + 920', '90 + 120', '58 − 49', '52 − 49', '58 − 22', '284 − 275', '284 − 244', '284 − 84', '284 − 200', '284 − 100', '200 − 184', '284 − 80']) if (!check(t)) fail('should be allowed:', t);
for (const t of ['93 + 18', '158 + 170', '58 − 39', '284 − 76', '284 − 137', '284 − 93']) if (check(t)) fail('should not be allowed:', t);
const N = 200000, seen = {}, samples = {};
for (let i = 0; i < N; i++) {
  const p = makeProblem(), [a, o, b] = p.text.split(' '); seen[o] = (seen[o] || 0) + 1; (samples[o] ||= []).length < 14 && samples[o].push(p.text);
  if (!check(p.text)) fail('breaks a rule:', p.text);
  if (p.answer !== DO[o](+a, +b) || !Number.isInteger(p.answer) || p.answer < 1 || p.answer > 9999) fail('wrong answer:', p.text, p.answer);
  if (!p.hint || /undefined|NaN|-\d/.test(p.hint)) fail('bad hint:', p.text, p.hint);
}
for (const o in seen) console.log(o, Math.round(seen[o] / N * 100) + '%', samples[o].join(' | '));
console.log(bad ? `${bad} problems failed` : 'PASS'); process.exit(bad ? 1 : 0);
