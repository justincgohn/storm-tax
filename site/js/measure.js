// The measure: classes, deciles and the largest year.
//
// Mirrors pipeline/stormtax/measure.py. Both are tested against
// shared/measure-cases.json, so a change to one rule must change both.
//
// Rounding is half up and written as Math.floor(x * 10^d + 0.5) / 10^d, never
// Math.round(x * 10^d) / 10^d, so both languages give the same bits.

export const MODELED_CUTS = [1000, 1500, 2000, 3000];
export const CLAIMS_CUTS = [5, 25, 100, 500];
export const TOO_FEW = 50;

export const MODELED_LABELS = ["Under $1,000", "$1,000 to $1,500", "$1,500 to $2,000", "$2,000 to $3,000", "$3,000 and over"];
export const CLAIMS_LABELS = ["Under $5", "$5 to $25", "$25 to $100", "$100 to $500", "$500 and over"];
export const FEW_LABEL = "Too few to call";
export const NONE_LABEL = "No claims paid";
export const NA_LABEL = "Not available";

export function round0(x) {
  return Math.floor(x + 0.5);
}
export function round1(x) {
  return Math.floor(x * 10 + 0.5) / 10;
}
export function round2(x) {
  return Math.floor(x * 100 + 0.5) / 100;
}

// 0 to cuts.length. A value equal to a cut goes to the higher class.
export function classOf(value, cuts) {
  let k = 0;
  for (const cut of cuts) if (value >= cut) k += 1;
  return k;
}

// "none" with no paid claims, "few" under TOO_FEW, else 0..4 from the rate.
export function claimsClass(n, rate) {
  if (n === 0) return "none";
  if (n < TOO_FEW) return "few";
  if (rate === null || rate === undefined) throw new Error("claimsClass needs a rate when n is 50 or more");
  return classOf(rate, CLAIMS_CUTS);
}

// The earliest year with the largest value and its share of the sum in percent
// (1 decimal). {year: null, share: null} when every value is 0.
export function largestYear(years, values) {
  const top = values.reduce((a, b) => (b > a ? b : a), 0);
  if (top <= 0) return { year: null, share: null };
  const total = values.reduce((a, b) => a + b, 0);
  return { year: years[values.indexOf(top)], share: round1((top / total) * 100) };
}

// Decile 0..9 per entry, in input order. share = (counties with a smaller rate)
// / (N - 1); decile = floor(share * 10), in exact integer math.
export function deciles(rates) {
  const n = rates.length;
  if (n <= 1) return rates.map(() => 0);
  const ordered = [...rates].sort((a, b) => a - b);
  return rates.map((rate) => {
    let lo = 0;
    let hi = n;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (ordered[mid] < rate) lo = mid + 1;
      else hi = mid;
    }
    return Math.min(9, Math.floor((lo * 10) / (n - 1)));
  });
}

// The sentence part for a county's decile. 9 and 0 never read as 100% or 0%.
export function decilePhrase(d) {
  if (d >= 9) return "among the highest tenth of counties";
  if (d <= 0) return "among the lowest tenth of counties";
  return `higher than about ${d * 10}% of counties`;
}
