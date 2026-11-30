// Tests für dialog-fokus.js (A-016). Lauf: vitest run (Kopie für Vitest-Repos, A-087)
// Kopie liegt als tests/dialog-fokus.test.mjs in jedem Repo, das den Baustein nutzt.
import { test } from "vitest";
import assert from "node:assert/strict";
import * as m from "./dialog-fokus.js";

function el(name, extra = {}) {
  const e = { name, hidden: false, focus() { doc.activeElement = e; }, getAttribute() { return null; }, ...extra };
  return e;
}
const doc = { activeElement: null };
function dialogMit(kinder) {
  const d = {
    name: "dialog",
    querySelectorAll: () => kinder,
    querySelector: (sel) => kinder.find((k) => k.sel === sel) || null,
    contains: (x) => x === d || kinder.includes(x),
    focus() { doc.activeElement = d; },
  };
  return d;
}
function taste(key, shift = false) {
  const e = { key, shiftKey: shift, prevented: false, stopped: false, preventDefault() { e.prevented = true; }, stopPropagation() { e.stopped = true; } };
  return e;
}

test("Fokus rein: Startelement per Selektor, sonst erstes, sonst Dialog", () => {
  const a = el("abbrechen", { sel: "[data-start]" }), b = el("ok");
  const auslöser = el("loeschen"); doc.activeElement = auslöser;
  const d = dialogMit([b, a]);
  const opener = m.dialogOeffnen(d, { startFokus: "[data-start]" }, doc);
  assert.equal(opener, auslöser);
  assert.equal(doc.activeElement, a);
  m.dialogOeffnen(d, {}, doc);
  assert.equal(doc.activeElement, b);
  const leer = dialogMit([]);
  m.dialogOeffnen(leer, {}, doc);
  assert.equal(doc.activeElement, leer);
});

test("Tab im Kreis: am Ende zum ersten, Shift+Tab am Anfang zum letzten", () => {
  const a = el("a"), b = el("b"), c = el("c"); const d = dialogMit([a, b, c]);
  c.focus(); let e = taste("Tab");
  assert.equal(m.dialogTab(e, d, doc), true); assert.ok(e.prevented); assert.equal(doc.activeElement, a);
  a.focus(); e = taste("Tab", true);
  assert.equal(m.dialogTab(e, d, doc), true); assert.equal(doc.activeElement, c);
  b.focus(); e = taste("Tab");
  assert.equal(m.dialogTab(e, d, doc), false); assert.ok(!e.prevented);
});

test("Tab von ausserhalb holt den Fokus in den Dialog", () => {
  const a = el("a"), b = el("b"); const d = dialogMit([a, b]);
  const draussen = el("draussen"); draussen.focus();
  m.dialogTab(taste("Tab"), d, doc);
  assert.equal(doc.activeElement, a);
});

test("Dialog ohne bedienbare Elemente hält den Fokus auf sich", () => {
  const d = dialogMit([]); const e = taste("Tab");
  assert.equal(m.dialogTab(e, d, doc), true); assert.equal(doc.activeElement, d);
});

test("Escape schliesst, andere Tasten nicht", () => {
  const d = dialogMit([el("a")]); let n = 0;
  const e = taste("Escape");
  assert.equal(m.dialogTaste(e, d, { schliessen: () => n++ }, doc), true);
  assert.equal(n, 1); assert.ok(e.prevented && e.stopped);
  assert.equal(m.dialogTaste(taste("Enter"), d, { schliessen: () => n++ }, doc), false);
  assert.equal(n, 1);
});

test("Fokus zurück auf den Auslöser", () => {
  const auslöser = el("loeschen"), a = el("a"); a.focus();
  m.dialogSchliessen(auslöser);
  assert.equal(doc.activeElement, auslöser);
  assert.doesNotThrow(() => m.dialogSchliessen(null));
});

test("Versteckte Elemente zählen nicht", () => {
  const a = el("a", { hidden: true }), b = el("b"); const d = dialogMit([a, b]);
  assert.deepEqual(m.fokussierbare(d).map((x) => x.name), ["b"]);
});
