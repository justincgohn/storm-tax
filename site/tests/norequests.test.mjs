// The site makes no request to another host. Pages load nothing absolute, and
// no script fetches an absolute address.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const SITE = fileURLToPath(new URL("../", import.meta.url));
const read = (p) => readFileSync(join(SITE, p), "utf8");

function tags(html) {
  return [...html.matchAll(/<(script|link|img|source|iframe|video|audio)\b([^>]*)>/gi)].map((m) => ({ tag: m[1].toLowerCase(), attrs: m[2] }));
}

for (const page of ["index.html", "methodology.html"]) {
  test(`${page}: scripts, styles, fonts and images load only from this site`, () => {
    const list = tags(read(page));
    assert.ok(list.length > 3);
    for (const { tag, attrs } of list) {
      const url = (attrs.match(/\b(?:src|href)="([^"]*)"/) || [, ""])[1];
      const rel = (attrs.match(/\brel="([^"]*)"/) || [, ""])[1];
      if (tag === "link" && !/stylesheet|preload|icon|modulepreload/.test(rel)) continue;
      assert.doesNotMatch(url, /^(https?:)?\/\//, `${page}: ${tag} loads ${url}`);
    }
    assert.doesNotMatch(read(page), /@import|url\(\s*["']?https?:/);
  });
}

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else if (p.endsWith(".js")) out.push(p);
  }
  return out;
}

test("no script in site/js fetches an absolute address", () => {
  const files = walk(join(SITE, "js"));
  assert.ok(files.length >= 10);
  for (const f of files) {
    const src = readFileSync(f, "utf8");
    for (const m of src.matchAll(/\bfetch\(([^)]*)\)/g)) {
      assert.doesNotMatch(m[1], /["'`]\s*(https?:)?\/\//, `${f}: fetch(${m[1]})`);
    }
    assert.doesNotMatch(src, /\b(XMLHttpRequest|sendBeacon|WebSocket|EventSource)\b/, f);
  }
});

test("css loads no remote font or image", () => {
  for (const f of ["css/base.css", "css/print.css"]) assert.doesNotMatch(read(f), /url\(\s*["']?(https?:)?\/\//, f);
});
