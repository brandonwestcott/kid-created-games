// The "2nd grade math" set. Change the numbers here to make it easier or harder.
const MIX = { add: .4, multiply: .25, subtract: .2, divide: .15 };      // must add up to 1
const SMALL_ADDS = .4, ROUND_ADDS = .3;             // additions with two-digit numbers, and with big numbers ending in 0; the rest are big numbers
const BIG_FIVES_TENS = .3, BIG_MAX = 99;            // how many multiplications are 13 to 99 times 5 or 10; the rest are the 12 x 12 table
const BIG_TAKES = .5, BORROWS = .35;                // subtractions from a number over 100; subtractions that go back past a ten (52 − 49)
const DIVIDE_MAX = 20;                              // biggest number to share out

const pick = (a, b, r) => a + Math.floor(r() * (b - a + 1)), any = (list, r) => list[pick(0, list.length - 1, r)];
const places = (a, b, sign, op) => [['Hundreds', 100], ['Tens', 10], ['Ones', 1]].filter(([, p]) => p < 100 || a > 99 || b > 99)
  .map(([name, p]) => { const x = Math.floor(a / p) % 10 * p, y = Math.floor(b / p) % 10 * p; return `${name}: ${x} ${sign} ${y} = ${op(x, y)}\n`; }).join('');

// Only one place may carry (23 + 29, 92 + 11), never two (93 + 18).
// With big numbers, tens and hundreds only carry when both numbers end in 0 (90 + 120, 130 + 920), so 158 + 170 is out.
function carriesOk(a, b) {
  let carry = 0, count = 0, high = false;
  for (let p = 1; p < 1000; p *= 10) { carry = Math.floor(a / p) % 10 + Math.floor(b / p) % 10 + carry > 9 ? 1 : 0; count += carry; if (carry && p > 1) high = true; }
  return count < 2 && !(high && Math.max(a, b) > 99 && (a % 10 || b % 10));
}
function add(r) {
  const x = r(); let a, b;
  do {
    if (x < SMALL_ADDS) { a = pick(10, 99, r); b = pick(10, 99, r); }
    else if (x < SMALL_ADDS + ROUND_ADDS) { a = pick(10, 99, r) * 10; b = pick(1, 99, r) * 10; }
    else { a = pick(100, 989, r); b = pick(10, 989, r); }
  } while (!carriesOk(a, b));
  if (r() < .5) [a, b] = [b, a];
  return { text: `${a} + ${b}`, answer: a + b, hint: places(a, b, '+', (x, y) => x + y) + 'Add them up!' };
}

// What to take from a number under 100. If the ones are too small, only go back into the ten just before: 58 − 49, not 58 − 39.
function takeSmall(a, r) {
  const tens = Math.floor(a / 10), ones = a % 10;
  if (tens && ones < 9 && r() < BORROWS) return (tens - 1) * 10 + pick(ones + 1, 9, r);
  let b; do b = pick(0, tens, r) * 10 + pick(0, ones, r); while (!b || b === a);
  return b;
}
function subtract(r) {
  let a, b;
  if (r() >= BIG_TAKES) { a = pick(11, 99, r); b = takeSmall(a, r); }
  else {
    const full = pick(1, 9, r) * 100, rest = pick(11, 99, r), kind = any(['same', 'same', 'hundreds', 'rest', 'tens', 'before'], r); a = full + rest;
    if (kind === 'same') b = full + takeSmall(rest, r);                                 // 284 − 275, 284 − 244
    else if (kind === 'hundreds') b = pick(1, full / 100, r) * 100;                     // 284 − 200, 284 − 100
    else if (kind === 'rest') b = pick(0, full / 100 - 1, r) * 100 + rest;              // 284 − 84, 284 − 184
    else if (kind === 'tens') b = rest - rest % 10;                                     // 284 − 80
    else { a = full; b = full - pick(1, 20, r); }                                       // 200 − 184
  }
  const borrows = a % 10 < b % 10 || a % 100 < b % 100;
  return { text: `${a} − ${b}`, answer: a - b, hint: borrows ? `They are close together!\nCount up from ${b} to ${a}.` : places(a, b, '−', (x, y) => x - y) + 'Put them together!' };
}

function multiply(r) {
  if (r() < BIG_FIVES_TENS) {
    const n = pick(13, BIG_MAX, r), by = any([5, 10], r);
    return { text: `${n} × ${by}`, answer: n * by, hint: by === 10 ? `Times 10 is a trick:\nput a 0 on the end of ${n}!` : `First ${n} × 10 = ${n * 10}\nThen take half of that!` };
  }
  const a = pick(2, 12, r), b = pick(2, 12, r);
  return { text: `${b} × ${a}`, answer: a * b, hint: `Count by ${a}s, ${b} times: ${a}, ${a * 2}${b > 2 ? `, ${a * 3}` : ''}${b > 3 ? '…' : ''}` };
}
function divide(r) {                                // always comes out even
  const by = pick(2, DIVIDE_MAX / 2, r), answer = pick(2, Math.floor(DIVIDE_MAX / by), r), a = by * answer;
  return { text: `${a} ÷ ${by}`, answer, hint: `Count by ${by}s until you get to ${a}.\nHow many numbers did you say?` };
}

const KINDS = { add, multiply, subtract, divide };
export default {
  name: '2nd grade math',
  make(r) { let x = r(); for (const k in KINDS) if ((x -= MIX[k]) < 0) return KINDS[k](r); return add(r); },
};
