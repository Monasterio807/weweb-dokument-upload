// =============================================================================
// fehlerSatz.mjs — Fehler-Antwort lesen (A-220 Muster M2, Vorrat 11.12.2026 P4)
// Gleiche Datei in jeder Komponente (Komponenten teilen keinen Code). Wer hier
// etwas ändert, ändert es in allen Repos gleich (Prüfsumme in ERGEBNIS P4).
//
// Was der Helfer tut:
//  - 429 kurze Bremse   -> Retry-After bis 60 s: fester Satz (Vorlage W15);
//                          über 60 s: «etwas später»; ohne Retry-After: Satz
//                          vom Server (er kennt die Grenze), sonst W15-Satz
//  - 429 Kontingent     -> Satz vom Server (Codes unten), sonst Satz der Komponente
//  - kein Netz (Browser meldet offline) -> «Keine Internetverbindung …»;
//                          fetch wirft, Browser online -> Satz der Komponente
//  - 5xx                -> fester Satz «Gerade klemmt es auf unserer Seite …»
//                          (Server-Text bei 5xx nur mit { auch5xx: true })
//  - 4xx mit Kundensatz -> Satz vom Server (`message`, sonst `error`)
//  - alles andere       -> `fallback`, also der Satz, den die Komponente schon
//                          hat (Corina-Regel: bestehende Sätze bleiben gleich)
// Hinweis: Retry-After ist im Browser nur lesbar, wenn der Server ihn per
// Access-Control-Expose-Headers freigibt (heute nicht); sonst gilt der Serversatz.
// Zeitgrenzen (AbortError) entscheidet die Komponente selbst: art 'zeit',
// Satz = fallback. Dort darf nie blind «nochmal versuchen» stehen.
// =============================================================================

export const SATZ_BREMSE = 'Gerade zu viele Anfragen. Versuch es in einer Minute nochmal.';
export const SATZ_BREMSE_LANG = 'Gerade zu viele Anfragen. Versuch es etwas später nochmal.';
export const SATZ_NETZ = 'Keine Internetverbindung. Prüf dein WLAN oder Handynetz und versuch es nochmal.';
export const SATZ_SERVER = 'Gerade klemmt es auf unserer Seite. Versuche es in ein paar Minuten nochmal.';

// Codes, die ein echtes Kontingent meinen (nie «kurze Bremse»).
export const KONTINGENT_CODES = Object.freeze([
  'kauf_noetig',
  'emily_limit_erreicht',
  'limit_erreicht',
  'kontingent_erreicht',
  'monatslimit',
  'abo_noetig',
]);

export function istKontingent(data) {
  if (!data || typeof data !== 'object') return false;
  if (data.kauf_noetig === true) return true;
  return [data.error, data.code, data.reason].some((c) => typeof c === 'string' && KONTINGENT_CODES.includes(c));
}

// Wörter, die nie zum Kunden dürfen (Technik, Englisch, Sie-Form, Umlaut-Ersatz).
// Regeln nach Canon 11.12.2026: kein @, kein «!», kein «Fehler:», keine GROSSEN Wörter,
// keine langen Zahlen (IDs), keine internen Namen, nie «KI» (Emily-Regel).
const VERBOTEN = [
  /[_{}<>[\]\\|`]/,
  /https?:/i,
  /\b(HTTP|JSON|JWT|SQL|RLS|UUID|API)\b/,
  /(Error|Exception|undefined|\[object|stack|violates|constraint|duplicate key|null value)/i,
  /\bNaN\b/,
  /\b(the|please|failed|invalid|not found|unauthorized|forbidden|too many|request|internal)\b/i,
  /\b(Ihr|Ihre|Ihnen|Ihren|Ihrem|Ihres|Ihrer)\b/,
  /[^.!?»\s]\s+Sie\b/,
  /[@!]/,
  /^(Fehler|Error|Achtung)\s*:/i,
  /\d{5,}/,
  /\b(Supabase|Edge|Function|Stripe-ID|KI|HR-Kollegin)\b/,
  /\u00DF/,
  /(fuer\b|ueber|moeglich|koenn|pruef|spaeter|waehl|gueltig|zurueck|loesch|aender|naechst|geraet|groesse|oeffn|muess|faellig|haelt|laeuft|bestaetig|unterstuetz|verfuegbar|einloes|eingeloest)/i,
];

// Grosse Wörter sind Schreien, ausser bekannte Kürzel.
const KUERZEL = ['IBAN', 'SUVA', 'HEIC', 'JPEG', 'WEBP'];
function schreit(t) {
  return (t.match(/[A-ZÄÖÜ]{4,}/g) || []).some((w) => !KUERZEL.includes(w));
}

export function istKundenSatz(text) {
  if (typeof text !== 'string') return false;
  const t = text.trim();
  if (t.length < 12 || t.length > 280) return false;
  if (!/\s/.test(t)) return false;
  if (!/^[A-ZÄÖÜ«]/.test(t)) return false;
  if (!/[.!?»]$/.test(t)) return false;
  if (schreit(t)) return false;
  return !VERBOTEN.some((re) => re.test(t));
}

// Satz vom Server, nur wenn er kundentauglich ist. `message` vor `error` vor `hinweis`.
export function serverSatz(data) {
  if (typeof data === 'string') return istKundenSatz(data) ? data.trim() : '';
  if (!data || typeof data !== 'object') return '';
  for (const k of ['message', 'error', 'hinweis']) {
    if (istKundenSatz(data[k])) return data[k].trim();
  }
  return '';
}

export function retryAfterSekunden(headers) {
  try {
    const roh = headers && typeof headers.get === 'function' ? headers.get('retry-after') : null;
    const n = Number.parseInt(roh, 10);
    return Number.isFinite(n) && n >= 0 ? n : null;
  } catch (_) {
    return null;
  }
}

// Ein geworfener fetch heisst nicht sicher «kein Netz»: stürzt die Function ab oder
// fehlt der CORS-Kopf, wirft der Browser denselben TypeError. Darum Netz-Satz nur,
// wenn der Browser selbst «offline» meldet; sonst bleibt der Satz der Komponente.
export function istOffline() {
  try {
    return typeof navigator !== 'undefined' && navigator !== null && navigator.onLine === false;
  } catch (_) {
    return false;
  }
}

function istAbbruch(fehler) {
  return !!fehler && (fehler.name === 'AbortError' || fehler.name === 'TimeoutError');
}

/**
 * Liest eine Fehler-Antwort und gibt { art, satz } zurück.
 * art: 'zeit' | 'netz' | 'bremse' | 'kontingent' | 'anmeldung' | 'server' | 'grund' | 'unbekannt'
 *
 * @param {object} p
 * @param {number|null} [p.status]   HTTP-Status (fehlt, wenn keine Antwort kam)
 * @param {object|string} [p.data]   gelesener Body (JSON oder Text)
 * @param {Headers|object} [p.headers] Antwort-Header (für Retry-After)
 * @param {Error} [p.fehler]          geworfener Fehler, wenn fetch selbst scheiterte
 * @param {string} fallback           bestehender Satz der Komponente
 * @param {object} [opt]
 * @param {boolean} [opt.auch5xx]     bei 5xx einen kundentauglichen Serversatz zeigen
 *                                    (nur wo der Server dort den Zustand erklärt)
 */
export function fehlerSatz({ status = null, data = null, headers = null, fehler = null } = {}, fallback = '', opt = {}) {
  if (istAbbruch(fehler)) return { art: 'zeit', satz: fallback };
  if (!status) {
    if (fehler && istOffline()) return { art: 'netz', satz: SATZ_NETZ };
    return { art: 'unbekannt', satz: fallback };
  }
  if (status === 429) {
    if (istKontingent(data)) return { art: 'kontingent', satz: serverSatz(data) || fallback };
    const s = retryAfterSekunden(headers);
    if (s !== null) return { art: 'bremse', satz: s > 60 ? SATZ_BREMSE_LANG : SATZ_BREMSE };
    return { art: 'bremse', satz: serverSatz(data) || SATZ_BREMSE };
  }
  if (status === 401) return { art: 'anmeldung', satz: fallback };
  if (status >= 500) return { art: 'server', satz: (opt && opt.auch5xx && serverSatz(data)) || SATZ_SERVER };
  if (istKontingent(data)) return { art: 'kontingent', satz: serverSatz(data) || fallback };
  const grund = serverSatz(data);
  if (grund) return { art: 'grund', satz: grund };
  return { art: 'unbekannt', satz: fallback };
}

// Bequem für fetch: liest Body sicher (JSON, sonst Text) und ruft fehlerSatz.
export async function fehlerSatzAusAntwort(res, fallback = '', opt = {}) {
  let data = null;
  try {
    const txt = await res.text();
    try { data = JSON.parse(txt); } catch (_) { data = txt; }
  } catch (_) { data = null; }
  return fehlerSatz({ status: res && res.status, data, headers: res && res.headers }, fallback, opt);
}
