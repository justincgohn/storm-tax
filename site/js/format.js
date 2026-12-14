// Number and date formatting for every page.
// Inputs are finite numbers. Callers decide what to show for missing values.

const WHOLE = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

const LONG_DATE = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  month: "long",
  day: "numeric",
  year: "numeric",
});

// Round half away from zero to a whole number.
function roundHalfAway(x) {
  const r = Math.sign(x) * Math.floor(Math.abs(x) + 0.5);
  return r === 0 ? 0 : r;
}

// Two significant figures for a positive whole number, as a number.
function twoSig(size) {
  const digits = Math.floor(Math.log10(size)) + 1;
  const step = 10 ** (digits - 2);
  return roundHalfAway(size / step) * step;
}

// Drop a trailing ".0" so "4.0 million" reads "4 million".
function trimmed(x) {
  return String(Number(x.toFixed(1)));
}

// Dollars for a sentence. Under $1,000 it is exact: "$760". From $1,000 it is
// two significant figures: "$260,000", "$4.1 million", "$110 billion". The unit
// is read after rounding, so 999,999 gives "$1 million". Callers add "about"
// where a total is rounded. A sign is dropped; amounts are never negative here.
export function money(n) {
  const size = Math.abs(roundHalfAway(n));
  if (size < 1000) return `$${WHOLE.format(size)}`;
  const rounded = twoSig(size);
  if (rounded >= 1_000_000_000) {
    const b = rounded / 1_000_000_000;
    return `$${b < 10 ? trimmed(b) : WHOLE.format(roundHalfAway(b))} billion`;
  }
  if (rounded >= 1_000_000) {
    const m = rounded / 1_000_000;
    return `$${m < 10 ? trimmed(m) : WHOLE.format(roundHalfAway(m))} million`;
  }
  return `$${WHOLE.format(rounded)}`;
}

// A rate in dollars a year per $1 million of building value. Whole dollars
// under $1,000 ("$761"). From $1,000 two significant figures ("$1,900").
export function rate(n) {
  const size = Math.abs(roundHalfAway(n));
  if (size < 1000) return `$${WHOLE.format(size)}`;
  return `$${WHOLE.format(twoSig(size))}`;
}

// A share in percent as a whole number: share(41.2) is "41%". Above 0 and under
// 1 it is "under 1%". Above 99 and under 100 it is "over 99%", so a share never
// reads 100% unless it is all. Zero is "0%".
export function share(pct) {
  if (pct > 0 && pct < 1) return "under 1%";
  if (pct > 99 && pct < 100) return "over 99%";
  return `${roundHalfAway(pct)}%`;
}

// An integer with thousands commas: whole(110195) is "110,195".
export function whole(n) {
  return WHOLE.format(roundHalfAway(n));
}

// An ISO date written out: longDate("2026-12-13") is "December 13, 2026".
export function longDate(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) throw new RangeError(`Expected YYYY-MM-DD, got ${iso}`);
  return LONG_DATE.format(new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))));
}
