// autoFehlerSatz.js — P4 (A-220 M2), eigene Datei, damit offene Zweige an dokument-logik.js nicht kollidieren.
import { fehlerSatz } from './fehlerSatz.mjs';

// P4 (A-197 F4, F11): Auto-Import und Police-Auslesen laufen erst, wenn das Dokument
// schon gespeichert ist (uploadFile: nach saveMetadata ok). Darum haengt jeder neue
// Satz «Das Dokument ist gespeichert.» an. Nur Grund, Kontingent, Bremse und Server
// bekommen einen neuen Satz; alles andere (401, Rohcode, Umlaut-Ersatz) = alter Satz.
export const SATZ_GESPEICHERT = 'Das Dokument ist gespeichert.';
// 5xx bleibt beim alten Satz: «versuch es nochmal» hiesse hier neu hochladen (doppeltes
// Dokument, zweiter KI-Aufruf); der alte Satz sagt «von Hand erfassen» (Prüfer 11.12.).
const AUTO_SATZ_ARTEN = ['grund', 'kontingent', 'bremse'];

/** Satz fuer eine Fehler-Antwort von import-contract-employee / extract-insurance-data. */
export function autoFehlerSatz({ status, data, headers }, alt) {
  // E-LOGIN-408-W (18.12.2026): der Import ist gesperrt, solange KTG- oder NBU-Satz im Betrieb fehlen.
  // Der Server liefert den geprüften Satz selbst (422); den zeigen wir statt des allgemeinen Satzes.
  if (data && data.error === 'versicherungssatz_fehlt' && typeof data.message === 'string' && data.message.trim()) {
    const m = data.message.trim();
    return m.includes(SATZ_GESPEICHERT) ? m : `${m} ${SATZ_GESPEICHERT}`;
  }
  const r = fehlerSatz({ status, data, headers }, alt);
  if (!AUTO_SATZ_ARTEN.includes(r.art)) return alt;
  const satz = String(r.satz || '').trim();
  if (!satz) return alt;
  return satz.includes(SATZ_GESPEICHERT) ? satz : `${satz} ${SATZ_GESPEICHERT}`;
}
