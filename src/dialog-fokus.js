// =============================================================================
// dialog-fokus.js — Muster K «Dialog mit Tastatur» (A-016, 24.11.2026)
//
// Ein gemeinsamer Baustein für alle Dialoge, damit sie mit der Tastatur und mit
// dem Screenreader bedienbar sind. Vier Regeln:
//   1. Beim Öffnen wandert der Fokus in den Dialog (auf das angegebene Element,
//      sonst auf das erste bedienbare, sonst auf den Dialog selbst).
//   2. Tab und Shift+Tab bleiben im Dialog (Fokus-Falle, springt im Kreis).
//   3. Escape schliesst den Dialog.
//   4. Beim Schliessen kehrt der Fokus auf den Auslöser zurück.
//
// Reine Funktionen ohne Vue. Das Dokument wird bei Bedarf übergeben (Standard:
// das globale `document`), damit die Funktionen ohne Browser prüfbar sind.
// Die Datei ist zum Kopieren gedacht: jedes Komponenten-Repo baut für sich, es
// gibt kein gemeinsames Paket. Änderungen in allen Kopien gleich nachziehen
// (Liste: docs/claude/pakete/A-016-tastatur-screenreader-handy.md).
// Vorlagen im Code: trapDialogFocus in weweb-dokument-anzeigen und im Cockpit,
// reminderTrapFocus in weweb-dashboard-start.
//
// Aufruf im Vue-Dialog:
//   <div ref="dlg" role="dialog" aria-modal="true" aria-label="…" tabindex="-1"
//        @keydown="dialogTaste($event, $refs.dlg, { schliessen: schliessen })">
//   beim Öffnen:  this._opener = dialogOeffnen(this.$refs.dlg, { startFokus: '[data-start]' });
//   beim Schliessen: dialogSchliessen(this._opener);
// =============================================================================

export const DIALOG_FOKUS_VERSION = '2026-11-24';

export const FOKUSSIERBAR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]):not([type="hidden"]), ' +
  'select:not([disabled]), [tabindex]:not([tabindex="-1"])';

function doc_(doc) {
  return doc || (typeof document !== 'undefined' ? document : null);
}

// Alle Elemente im Dialog, die den Fokus nehmen können und nicht versteckt sind.
export function fokussierbare(dialog) {
  if (!dialog || typeof dialog.querySelectorAll !== 'function') return [];
  return Array.prototype.slice.call(dialog.querySelectorAll(FOKUSSIERBAR)).filter((el) => {
    if (el.hidden || el.getAttribute('aria-hidden') === 'true') return false;
    // offsetParent ist im echten Browser null bei display:none; in Tests fehlt die Eigenschaft.
    if ('offsetParent' in el && el.offsetParent === null && typeof el.getClientRects === 'function' && el.getClientRects().length === 0) return false;
    return true;
  });
}

// Regel 1. Gibt den Auslöser zurück, den der Aufrufer für dialogSchliessen aufbewahrt.
export function dialogOeffnen(dialog, opts, doc) {
  const o = opts || {};
  const d = doc_(doc);
  const opener = o.ausloeser || (d ? d.activeElement : null) || null;
  if (!dialog) return opener;
  let ziel = null;
  if (o.startFokus && typeof o.startFokus === 'string' && typeof dialog.querySelector === 'function') ziel = dialog.querySelector(o.startFokus);
  else if (o.startFokus && typeof o.startFokus === 'object') ziel = o.startFokus;
  if (!ziel) ziel = fokussierbare(dialog)[0] || dialog;
  try { if (ziel && typeof ziel.focus === 'function') ziel.focus(); } catch (e) { /* best-effort */ }
  return opener;
}

// Regel 2. Gibt true zurück, wenn der Fokus umgelenkt wurde.
export function dialogTab(evt, dialog, doc) {
  if (!evt || evt.key !== 'Tab' || !dialog) return false;
  const d = doc_(doc);
  const liste = fokussierbare(dialog);
  const aktiv = d ? d.activeElement : null;
  if (!liste.length) { // nichts bedienbar: Fokus bleibt auf dem Dialog
    evt.preventDefault();
    if (typeof dialog.focus === 'function') dialog.focus();
    return true;
  }
  const erst = liste[0];
  const letzt = liste[liste.length - 1];
  const draussen = !(typeof dialog.contains === 'function' && dialog.contains(aktiv)) || aktiv === dialog;
  if (evt.shiftKey && (aktiv === erst || draussen)) { evt.preventDefault(); letzt.focus(); return true; }
  if (!evt.shiftKey && (aktiv === letzt || draussen)) { evt.preventDefault(); erst.focus(); return true; }
  return false;
}

// Regel 3 und 2 zusammen, als ein einziger @keydown-Handler am Dialog.
export function dialogTaste(evt, dialog, opts, doc) {
  if (!evt) return false;
  const o = opts || {};
  if (evt.key === 'Escape' || evt.key === 'Esc') {
    if (typeof o.schliessen === 'function') {
      if (typeof evt.preventDefault === 'function') evt.preventDefault();
      if (typeof evt.stopPropagation === 'function') evt.stopPropagation();
      o.schliessen();
      return true;
    }
    return false;
  }
  return dialogTab(evt, dialog, doc);
}

// Regel 4.
export function dialogSchliessen(opener) {
  try { if (opener && typeof opener.focus === 'function') opener.focus(); } catch (e) { /* best-effort */ }
}
