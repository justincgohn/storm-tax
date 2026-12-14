// County search: an index of every county and its short names, matching, and
// the combobox that uses them.
//
// Matching ignores case, accents and punctuation. A county matches when the
// query is found in its name, in "<name>, <state>", or in one of its aliases
// (aliases.json, for example "manhattan" for New York County). A match at the
// start of a field beats a match inside one. Then the label A to Z. A county
// is listed once however many of its fields match.
//
// This box is the keyboard and screen reader route to a county: the map's
// shapes are not reachable by keyboard. mountSearch(input, {names, aliases,
// onSelect}) calls onSelect(fips) when a county is chosen. The page wires that
// to the map's selection. The key rules are in createCombobox, which has no
// DOM and is tested on its own.

// Lower case, no accents, every run of punctuation or space as one space.
export function normalize(text) {
  return String(text ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// "Travis County, TX".
export function labelFor(county) {
  if (!county) return "";
  return county.state ? `${county.name}, ${county.state}` : county.name;
}

// names: meta.names, {fips: [name, state]}. aliases: {alias: fips}.
export function buildIndex(names, aliases = {}) {
  const rows = names || {};
  const extra = new Map();
  for (const [alias, fips] of Object.entries(aliases || {})) {
    if (!rows[fips]) continue;
    if (!extra.has(fips)) extra.set(fips, []);
    extra.get(fips).push(alias);
  }
  const entries = [];
  for (const [fips, pair] of Object.entries(rows)) {
    if (!Array.isArray(pair) || !pair[0]) continue;
    const county = { name: pair[0], state: pair[1] };
    const label = labelFor(county);
    const texts = [county.name, label, ...(extra.get(fips) || [])];
    entries.push({
      fips,
      label,
      sortLabel: normalize(label),
      fields: [...new Set(texts.map(normalize).filter(Boolean))],
    });
  }
  return { entries };
}

// 0 for a match at the start of a field, 1 for a match inside one, null for none.
function quality(entry, q) {
  let best = null;
  for (const f of entry.fields) {
    const at = f.indexOf(q);
    if (at === 0) return 0;
    if (at > 0) best = 1;
  }
  return best;
}

// Up to `limit` matches as [{fips, label}], best first.
export function find(index, query, limit = 10) {
  const q = normalize(query);
  if (!q || !index) return [];
  const hits = [];
  for (const e of index.entries) {
    const m = quality(e, q);
    if (m !== null) hits.push({ e, m });
  }
  hits.sort((a, b) => a.m - b.m || a.e.sortLabel.localeCompare(b.e.sortLabel));
  return hits.slice(0, limit).map(({ e }) => ({ fips: e.fips, label: e.label }));
}

// The most results shown at once.
export const SEARCH_LIMIT = 40;

// ---------- The combobox rules (no DOM) ----------

// A list box with the focus kept in the text box (aria-activedescendant).
//   setQuery(text)  the text changed
//   setText(text)   set the text without searching
//   key(name)       a key was pressed; returns true when the page should call
//                   preventDefault. Names are event.key values.
//   pick(i)         choose result i (a click)
//   focus()         the box got focus
//   blur()          the box lost focus
//   state           {query, open, results, active, more, message, announce}
// `onChange(state)` runs after every change. `onSelect(fips)` runs on a pick.
export function createCombobox({ index, limit = SEARCH_LIMIT, onSelect, onChange }) {
  const state = { query: "", open: false, results: [], active: -1, more: false, message: "", announce: "" };

  const changed = () => {
    if (onChange) onChange(state);
  };

  function close() {
    state.open = false;
    state.active = -1;
  }

  function refresh() {
    if (!state.query.trim()) {
      state.results = [];
      state.more = false;
      state.message = "";
      state.announce = "";
      close();
      return;
    }
    const found = find(index, state.query, limit + 1);
    state.more = found.length > limit;
    state.results = found.slice(0, limit);
    state.active = -1;
    state.open = true;
    const n = state.results.length;
    state.message = !n ? "No county matches." : state.more ? `Showing the first ${limit}. Type more to narrow the list.` : "";
    state.announce = !n ? "No matches." : `${n}${state.more ? " or more" : ""} ${n === 1 ? "match" : "matches"}. Use the arrow keys to choose.`;
  }

  function choose(i) {
    const r = state.results[i];
    if (!r) return;
    state.query = r.label;
    close();
    state.announce = `${r.label} selected.`;
    changed();
    if (onSelect) onSelect(r.fips);
  }

  return {
    state,
    setQuery(text) {
      state.query = String(text ?? "");
      refresh();
      changed();
    },
    // Set the text without searching, for a pick made elsewhere (the map).
    setText(text) {
      state.query = String(text ?? "");
      state.results = [];
      state.announce = "";
      close();
      changed();
    },
    key(name) {
      const n = state.results.length;
      let handled = false;
      if (name === "ArrowDown" || name === "ArrowUp") {
        handled = true;
        if (!state.open) refresh();
        if (state.results.length) {
          const last = state.results.length - 1;
          if (name === "ArrowDown") state.active = state.active < last ? state.active + 1 : 0;
          else state.active = state.active > 0 ? state.active - 1 : last;
        }
        changed();
      } else if (name === "Enter") {
        if (state.open && n) {
          handled = true;
          choose(state.active >= 0 ? state.active : 0);
        }
      } else if (name === "Escape") {
        handled = true;
        if (state.open) close();
        else {
          state.query = "";
          state.results = [];
          state.announce = "";
        }
        changed();
      } else if (name === "Home" || name === "End") {
        if (state.open && state.active >= 0 && n) {
          handled = true;
          state.active = name === "Home" ? 0 : n - 1;
          changed();
        }
      }
      return handled;
    },
    pick: choose,
    focus() {
      if (state.query.trim() && !state.open) {
        refresh();
        changed();
      }
    },
    blur() {
      close();
      changed();
    },
  };
}

// ---------- The DOM ----------

function h(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") node.className = v;
    else if (k === "text") node.textContent = v;
    else node.setAttribute(k, v);
  }
  node.append(...children);
  return node;
}

let comboCount = 0;

// Turn a text input into a combobox over every county. Arrow keys move
// through the list, Enter picks, Escape closes the list or clears the box.
// Returns {input, setValue}.
export function mountSearch(input, { names, aliases, onSelect }) {
  const index = buildIndex(names, aliases);
  const id = `county-results-${++comboCount}`;
  const listbox = h("ul", { class: "search-results", id, role: "listbox", "aria-label": "Matching counties" });
  const note = h("p", { class: "search-note" });
  const popup = h("div", { class: "search-popup" }, listbox, note);
  const status = h("p", { class: "visually-hidden", role: "status", "aria-live": "polite" });
  const wrap = h("div", { class: "search-wrap" });
  input.replaceWith(wrap);
  wrap.append(input, popup, status);
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-controls", id);
  input.setAttribute("autocomplete", "off");

  let drawn = null;

  function render(s) {
    if (drawn !== s.results) {
      drawn = s.results;
      listbox.replaceChildren(
        ...s.results.map((r, i) =>
          h(
            "li",
            { id: `${id}-${i}`, role: "option", "aria-selected": "false", class: "search-option", "data-index": String(i) },
            h("span", { class: "search-option-label", text: r.label }),
          ),
        ),
      );
    }
    popup.hidden = !s.open;
    listbox.hidden = !s.results.length;
    note.textContent = s.message;
    note.hidden = !s.message;
    input.setAttribute("aria-expanded", String(s.open));
    const items = listbox.querySelectorAll("[role=option]");
    items.forEach((li, j) => li.setAttribute("aria-selected", String(j === s.active)));
    if (s.open && s.active >= 0 && items[s.active]) {
      input.setAttribute("aria-activedescendant", items[s.active].id);
      items[s.active].scrollIntoView({ block: "nearest" });
    } else {
      input.removeAttribute("aria-activedescendant");
    }
    if (input.value !== s.query) input.value = s.query;
    status.textContent = s.announce;
  }

  const combo = createCombobox({ index, onSelect, onChange: render });
  render(combo.state);

  input.addEventListener("input", () => combo.setQuery(input.value));
  input.addEventListener("keydown", (event) => {
    if (combo.key(event.key)) event.preventDefault();
  });
  // mousedown keeps focus in the box, so the list does not close before the click.
  listbox.addEventListener("mousedown", (event) => event.preventDefault());
  listbox.addEventListener("click", (event) => {
    const li = event.target.closest(".search-option");
    if (li) combo.pick(Number(li.dataset.index));
  });
  input.addEventListener("blur", () => combo.blur());
  input.addEventListener("focus", () => combo.focus());

  return { input, setValue: (text) => combo.setText(text) };
}
