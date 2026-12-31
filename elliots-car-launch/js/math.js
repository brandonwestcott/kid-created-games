// Maths problems for the "Double money" and rocket buttons. Each level is a set in js/math/ with a name and
// make(random), which gives { text, answer, hint }. To add a level, write a new set and list it here.
import grade2 from './math/grade2.js';

export const MATH_SETS = { grade2 };
export const DEFAULT_SET = 'grade2';
export const makeProblem = (set = DEFAULT_SET, r = Math.random) => MATH_SETS[set].make(r);
