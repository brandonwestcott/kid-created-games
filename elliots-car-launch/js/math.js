// Maths problems for the "Double money" button, at about 2nd grade level.
// Change the numbers here to make them easier or harder.
const MIX = { add: .5, multiply: .3 };              // the rest (20%) is subtraction
const ADD_MAX = 999, SMALL_ADDS = .4;               // biggest addition answer; how many additions stay under 100
const TABLES = [2, 2, 3, 4, 5, 5, 10];              // times tables to practise (listed twice = asked more often)

const pick = (a, b, r) => a + Math.floor(r() * (b - a + 1));

function add(r) {
  const max = r() < SMALL_ADDS ? 99 : ADD_MAX;
  let a = pick(max > 99 ? 100 : 11, max - 11, r), b = pick(10, max - a, r);
  if (r() < .5) [a, b] = [b, a];
  const part = (n, p) => Math.floor(n / p) % 10 * p, line = (name, p) => `${name}: ${part(a, p)} + ${part(b, p)} = ${part(a, p) + part(b, p)}\n`;
  return { text: `${a} + ${b}`, answer: a + b, hint: (a > 99 || b > 99 ? line('Hundreds', 100) : '') + line('Tens', 10) + line('Ones', 1) + 'Add them up!' };
}
function subtract(r) {                              // both numbers under 100, answer never below 1
  const a = pick(21, 99, r), b = pick(10, a - 1, r), tens = b - b % 10;
  return { text: `${a} − ${b}`, answer: a - b, hint: b % 10 ? `First ${a} − ${tens} = ${a - tens}\nThen take away ${b % 10} more!` : `Count back by tens, ${b / 10} ${b > 10 ? 'times' : 'time'}, from ${a}.` };
}
function multiply(r) {
  const a = TABLES[pick(0, TABLES.length - 1, r)], b = pick(2, 10, r);
  return { text: `${b} × ${a}`, answer: a * b, hint: `Count by ${a}s, ${b} times: ${a}, ${a * 2}${b > 2 ? `, ${a * 3}` : ''}${b > 3 ? '…' : ''}` };
}
export function makeProblem(r = Math.random) {
  const x = r();
  return x < MIX.add ? add(r) : x < MIX.add + MIX.multiply ? multiply(r) : subtract(r);
}
