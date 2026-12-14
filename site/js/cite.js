// Source lines under every exhibit, the "Cite this view" line, and the copy
// and print buttons.

import { toSearch } from "./state.js";

export const SITE_TITLE = "Storm Tax";
export const SITE_URL = "https://justincgohn.github.io/storm-tax/";
export const BYLINE = "Justin C Gohn CRE MAI";
export const BYLINE_URL = "https://justingohn.com";

// The source line under each kind of exhibit.
export const SOURCES = {
  modeled: "Source: FEMA National Risk Index 1.20 (December 2025).",
  claims: "Source: FEMA, OpenFEMA NFIP Redacted Claims v3, loss years 1996 to 2025, in 2025 dollars.",
  prices: "Source: U.S. Bureau of Labor Statistics, Producer Price Index and Consumer Price Index.",
};

// The source line for a view ("modeled" or "claims") or for "prices".
export function line(view) {
  const text = SOURCES[view];
  if (!text) throw new Error(`No source line for ${view}`);
  return text;
}

// The link for a view. Defaults and the nation (no county) are left out; the
// query comes from state.toSearch so the two always agree.
function link(view) {
  return `${SITE_URL}${toSearch({ county: view.fips, view: view.view })}`;
}

// The citation for the current view, for copying.
// view: {fips, name, view}. `name` is the place as written ("Chester County,
// PA" or "United States"); `view` is "modeled" or "claims". Dates come from
// meta: the NRI date and the claims "as of" date.
export function citation(view, meta) {
  const what = view.view === "claims" ? "Paid flood claims" : "Modeled building loss";
  const dates = view.view === "claims" ? `NFIP claims as of ${meta.sources.claims.as_of}` : `NRI ${meta.sources.nri.version}, ${meta.sources.nri.date}`;
  return `${SITE_TITLE}: ${what}, ${view.name}. ${dates}. By ${BYLINE}. ${link(view)}`;
}

// Fill a .source-line element.
export function fillSourceLine(el, view) {
  el.textContent = line(view);
}

// Wire the copy and print buttons once.
export function mount({ textEl, copyButton, printButton, statusEl }) {
  copyButton.addEventListener("click", async () => {
    const text = textEl.textContent;
    try {
      await navigator.clipboard.writeText(text);
      statusEl.textContent = "Copied.";
    } catch {
      const range = document.createRange();
      range.selectNodeContents(textEl);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      statusEl.textContent = "Selected. Press Command C or Control C to copy.";
    }
    setTimeout(() => { statusEl.textContent = ""; }, 4000);
  });
  if (printButton) printButton.addEventListener("click", () => window.print());
}
