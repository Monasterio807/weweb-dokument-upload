// P4 (A-197 F4, F11; F5/F6): Auto-Import und Police-Auslesen zeigen den Grund vom Server,
// wenn er kundentauglich ist (Helfer fehlerSatz.mjs). Sonst bleibt der alte Satz.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { buildExtractBody } from './dokument-logik.js';
import { autoFehlerSatz } from './autoFehlerSatz.js';
import { SATZ_SERVER } from './fehlerSatz.mjs';

const sfc = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'wwElement.vue'), 'utf8');
function methode(name, endeMarke) {
  const start = sfc.indexOf(`    async ${name}(`);
  const ende = sfc.indexOf(endeMarke, start);
  return sfc.slice(start, ende).trim().replace(/,\s*$/, '');
}
const quelleImport = methode('importEmployee', '    /**\n     * DB-Spaltennamen');
const quelleExtract = methode('extractInsurance', '\n  },\n};');
// Methoden mit Fake-this auswerten; importierte Helfer als Parameter hineinreichen.
const methoden = new Function('autoFehlerSatz', 'buildExtractBody',
  `return { ${quelleImport}, ${quelleExtract} };`)(autoFehlerSatz, buildExtractBody);

const ALT_IMPORT = 'Der automatische Import hat nicht geklappt. Du kannst die Person von Hand erfassen. Das Dokument ist gespeichert.';
const ALT_EXTRACT = 'Das Auslesen hat nicht geklappt. Du kannst die Angaben unter «Betriebsangaben» von Hand eintragen. Das Dokument ist gespeichert.';
const NETZ_IMPORT = 'Keine Verbindung beim automatischen Import. Du kannst die Person von Hand erfassen. Das Dokument ist gespeichert.';
const NETZ_EXTRACT = 'Keine Verbindung beim Auslesen der Police. Du kannst die Angaben unter «Betriebsangaben» von Hand eintragen. Das Dokument ist gespeichert.';
const ZEIT_IMPORT = 'Der Import hat zu lange gedauert. Bitte versuche es nochmal.';
const ZEIT_EXTRACT = 'Das Auslesen hat zu lange gedauert. Bitte versuche es nochmal.';
const G = ' Das Dokument ist gespeichert.';

const ABO = 'Das Auslesen von Dokumenten ist im Abo dabei, der erste Monat kostet dich nichts. Die Angaben kannst du jederzeit auch von Hand erfassen.';
const BREMSE = 'Zu viele Anfragen in kurzer Zeit. Warte einen Moment und probiere es dann nochmal.';
const GROSS = 'Datei zu gross (max ~8 MB).';
const FORMAT = 'Format nicht unterstützt. Erlaubt: PDF, JPG, PNG, WebP, GIF.';

function vm(ergebnis) {
  return {
    baseUrl: 'https://db.example.ch', authHeaders: {},
    importLoading: false, importError: 'alt', importResult: null,
    extractLoading: false, extractError: 'alt', extractResult: null,
    emitted: [],
    emitEvent(n) { this.emitted.push(n); },
    fileToBase64: async () => 'QUJD',
    authedFetch: async () => { if (ergebnis instanceof Error) throw ergebnis; return ergebnis; },
  };
}
const res = (status, body, headers = {}) => ({
  ok: status >= 200 && status < 300, status,
  headers: { get: (k) => headers[k.toLowerCase()] ?? null },
  json: async () => body,
});
const datei = { name: 'v.pdf', type: 'application/pdf' };
const abbruch = () => Object.assign(new Error('abgebrochen'), { name: 'AbortError' });

async function importSatz(r) { const v = vm(r); await methoden.importEmployee.call(v, datei, 'd1'); return v.importError; }
async function extractSatz(r) { const v = vm(r); await methoden.extractInsurance.call(v, datei, 'ktg'); return v.extractError; }

describe.each([
  ['importEmployee', importSatz, ALT_IMPORT, NETZ_IMPORT, ZEIT_IMPORT],
  ['extractInsurance', extractSatz, ALT_EXTRACT, NETZ_EXTRACT, ZEIT_EXTRACT],
])('%s: Fehlersatz (P4)', (_n, satz, ALT, NETZ, ZEIT) => {
  it('402 abo_noetig: freigegebener Serversatz + gespeichert', async () => {
    expect(await satz(res(402, { error: 'abo_noetig', message: ABO, upgrade_url: '/abo' }))).toBe(ABO + G);
  });
  it('429 ohne Retry-After: Serversatz + gespeichert', async () => {
    expect(await satz(res(429, { error: BREMSE }))).toBe(BREMSE + G);
  });
  it('413: Serversatz + gespeichert', async () => {
    expect(await satz(res(413, { error: GROSS }))).toBe(GROSS + G);
  });
  it('400 Format: Serversatz + gespeichert', async () => {
    expect(await satz(res(400, { error: FORMAT }))).toBe(FORMAT + G);
  });
  it('400 Rohcode: alter Satz', async () => {
    expect(await satz(res(400, { error: 'file_base64 fehlt' }))).toBe(ALT);
  });
  it('400 Umlaut-Ersatz: alter Satz', async () => {
    expect(await satz(res(400, { error: 'Nicht unterstuetztes Format. Erlaubt: PDF, JPG, PNG.' }))).toBe(ALT);
  });
  it('200 ohne success: alter Satz', async () => {
    expect(await satz(res(200, { success: false }))).toBe(ALT);
  });
  it('401: alter Satz', async () => {
    expect(await satz(res(401, { error: 'Nicht angemeldet. Bitte melde dich neu an.' }))).toBe(ALT);
  });
  it('500: alter Satz (kein «nochmal», sonst doppelter Upload)', async () => {
    expect(await satz(res(500, { error: 'boom' }))).toBe(ALT);
    expect(await satz(res(500, { error: 'boom' }))).not.toContain(SATZ_SERVER);
  });
  it('503 nicht_verfuegbar: alter Satz, kein 5xx-Text vom Server', async () => {
    expect(await satz(res(503, { error: 'nicht_verfuegbar', message: 'Das klappt gerade nicht. Versuch es später.' }))).toBe(ALT);
  });
  it('Netzfehler: bisheriger Verbindungssatz bleibt (kein «nochmal», sonst doppelter Upload)', async () => {
    expect(await satz(new TypeError('Failed to fetch'))).toBe(NETZ);
  });
  it('Abbruch: alter Zeit-Satz exakt', async () => {
    expect(await satz(abbruch())).toBe(ZEIT);
  });
  it('Satz mit «Das Dokument ist gespeichert.» wird nicht doppelt angehängt', async () => {
    const s = 'Datei zu gross. Das Dokument ist gespeichert.';
    expect(await satz(res(413, { error: s }))).toBe(s);
  });
});

describe('Erfolg bleibt unverändert', () => {
  it('importEmployee: Ergebnis gesetzt, Fehler leer', async () => {
    const v = vm(res(200, { success: true, employee_id: 'e1' }));
    v.authedFetch = async (url) => url.includes('/rest/v1/') ? { ok: true } : res(200, { success: true, employee_id: 'e1' });
    await methoden.importEmployee.call(v, datei, 'd1');
    expect(v.importError).toBe('');
    expect(v.importResult).toEqual({ success: true, employee_id: 'e1' });
    expect(v.emitted).toEqual(['employee-imported']);
  });
  it('extractInsurance: Ergebnis gesetzt, Fehler leer', async () => {
    const v = vm(res(200, { success: true, fields: {} }));
    await methoden.extractInsurance.call(v, datei, 'ktg');
    expect(v.extractError).toBe('');
    expect(v.emitted).toEqual(['insurance-extracted']);
  });
});
