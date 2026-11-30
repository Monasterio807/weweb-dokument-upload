// A-087 G5b-16: Löschen-Rückfrage mit Fokus, Fokus-Falle und Escape.
// Der <script>-Block des SFC wird mit seinen Nachbar-Modulen in einen Temp-Ordner
// geschrieben und als ESM geladen (Muster wie in den Node-Test-Repos, A-016).
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const sfc = readFileSync(join(here, 'wwElement.vue'), 'utf8');
const scriptStart = sfc.indexOf('<script>');
const scriptEnd = sfc.indexOf('\n</script>');
const tpl = sfc.slice(0, scriptStart);
const dir = mkdtempSync(join(tmpdir(), 'du-a087-'));
for (const f of ['dialog-fokus.js', 'dokument-logik.js']) writeFileSync(join(dir, f), readFileSync(join(here, f), 'utf8'), 'utf8');
const modPath = join(dir, 'wwElement.options.mjs');
writeFileSync(modPath, sfc.slice(scriptStart + '<script>'.length, scriptEnd), 'utf8');
const options = (await import(/* @vite-ignore */ pathToFileURL(modPath).href)).default;

function makeVm() {
  const vm = { ...options.data(), content: {}, $refs: {}, $nextTick(fn) { if (fn) fn(); return Promise.resolve(); } };
  for (const [name, fn] of Object.entries(options.methods)) vm[name] = fn.bind(vm);
  return vm;
}

test('A-087 G5b-16: Dialog-Box hat ref, tabindex und Tasten-Handler, Abbrechen ist Startfokus', () => {
  const box = tpl.match(/<div [^>]*class="modal-box"[^>]*>/)[0];
  assert.match(box, /role="dialog"/);
  assert.match(box, /aria-modal="true"/);
  assert.match(box, /ref="loeschDlg"/);
  assert.match(box, /tabindex="-1"/);
  assert.match(box, /@keydown="loeschTaste"/);
  assert.match(tpl, /<button ref="loeschStart" type="button" class="du-bk" @click="deleteTarget = null">Abbrechen<\/button>/);
});

test('A-087 G5b-16: Escape schliesst die Rückfrage', () => {
  const vm = makeVm();
  vm.deleteTarget = { id: 1 };
  vm.$refs = { loeschDlg: { querySelectorAll: () => [], contains: () => false, focus() {} } };
  let verhindert = false;
  vm.loeschTaste({ key: 'Escape', preventDefault() { verhindert = true; }, stopPropagation() {} });
  assert.equal(vm.deleteTarget, null);
  assert.ok(verhindert);
});

test('A-087 G5b-16: Öffnen setzt den Fokus auf Abbrechen, Schliessen gibt ihn dem Auslöser zurück', () => {
  const vm = makeVm();
  let fokus = null;
  const ausloeser = { focus() { fokus = 'ausloeser'; } };
  const abbrechen = { focus() { fokus = 'abbrechen'; } };
  vm.$refs = { loeschDlg: { querySelectorAll: () => [abbrechen], querySelector: () => null, contains: () => true, focus() {} }, loeschStart: abbrechen };
  const w = options.watch.deleteTarget;
  globalThis.document = { activeElement: ausloeser };
  try {
    w.call(vm, { id: 1 }, null);
    assert.equal(fokus, 'abbrechen');
    w.call(vm, null, { id: 1 });
    assert.equal(fokus, 'ausloeser');
  } finally { delete globalThis.document; }
});

test('A-087 G5b-16: während des Löschens wartet der Fokus, danach Ersatz-Ziel, wenn die Zeile weg ist', () => {
  const vm = makeVm();
  let fokus = null;
  const zeile = { isConnected: true, disabled: true, focus() { fokus = 'zeile'; } };
  const liste = { hasAttribute: () => true, setAttribute() {}, focus() { fokus = 'liste'; } };
  vm.$el = { querySelector: (sel) => (sel === '#du-t-liste' ? liste : null) };
  vm._loeschOpener = zeile;
  vm.deleting = 'd1';
  options.watch.deleteTarget.call(vm, null, { id: 'd1' });
  assert.equal(fokus, null);
  zeile.isConnected = false;
  options.watch.deleting.call(vm, null, 'd1');
  assert.equal(fokus, 'liste');
});
