// Methodology page: fills the Connecticut statewide total from meta.json. The
// page reads the same without it, so a failed load leaves the plain text.

import { money } from "./format.js";

async function fill() {
  const el = document.getElementById("ct-paid");
  if (!el) return;
  try {
    const res = await fetch("data/meta.json");
    if (!res.ok) return;
    const meta = await res.json();
    const paid = meta.notes && meta.notes.connecticut_paid;
    if (typeof paid === "number" && paid > 0) el.textContent = money(paid);
  } catch {
    // keep the plain text
  }
}

fill();
