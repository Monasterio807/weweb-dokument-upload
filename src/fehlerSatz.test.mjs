// =============================================================================
// fehlerSatz.test.mjs — gleiche Tests in jeder Komponente (A-220 M2, P4 11.12.2026)
// Läuft mit vitest UND mit `node --test` (darum der Import unten).
// =============================================================================
import assert from 'node:assert/strict';
import {
  fehlerSatz, fehlerSatzAusAntwort, serverSatz, istKundenSatz, istKontingent, retryAfterSekunden,
  SATZ_BREMSE, SATZ_BREMSE_LANG, SATZ_NETZ, SATZ_SERVER,
} from './fehlerSatz.mjs';

const { describe, it } = await import(process.env.VITEST ? 'vitest' : 'node:test');

const ALT = 'Das hat nicht geklappt. Bitte versuch es nochmal.';
const kopf = (ra) => ({ get: (n) => (String(n).toLowerCase() === 'retry-after' ? ra : null) });

describe('fehlerSatz: 429 trennen', () => {
  it('kurze Bremse ohne Code: fester Satz (W15), nicht der alte Satz', () => {
    const r = fehlerSatz({ status: 429, data: { error: 'Zu viele Anfragen. Bitte warte kurz.' }, headers: kopf('60') }, ALT);
    assert.equal(r.art, 'bremse');
    assert.equal(r.satz, SATZ_BREMSE);
    assert.equal(SATZ_BREMSE, 'Gerade zu viele Anfragen. Versuch es in einer Minute nochmal.');
  });
  it('Bremse mit Retry-After über 60 s: kein «in einer Minute»', () => {
    const r = fehlerSatz({ status: 429, data: {}, headers: kopf('3600') }, ALT);
    assert.equal(r.art, 'bremse');
    assert.equal(r.satz, SATZ_BREMSE_LANG);
    assert.doesNotMatch(r.satz, /Minute/);
  });
  it('Bremse ohne Retry-After: Satz vom Server (kennt die Grenze), sonst W15-Satz', () => {
    const srv = 'Zu viele Anfragen in kurzer Zeit. Warte einen Moment und probiere es dann nochmal.';
    assert.deepEqual(fehlerSatz({ status: 429, data: { error: srv } }, ALT), { art: 'bremse', satz: srv });
    assert.deepEqual(fehlerSatz({ status: 429, data: { error: 'rate_limited' } }, ALT), { art: 'bremse', satz: SATZ_BREMSE });
    assert.deepEqual(fehlerSatz({ status: 429, data: null }, ALT), { art: 'bremse', satz: SATZ_BREMSE });
  });
  it('Kontingent-Codes sind nie Bremse und zeigen den Serversatz', () => {
    for (const code of ['kauf_noetig', 'emily_limit_erreicht', 'limit_erreicht', 'kontingent_erreicht', 'monatslimit']) {
      const r = fehlerSatz({ status: 429, data: { error: code, message: 'Dein Kontingent für diesen Monat ist aufgebraucht. Am 1. geht es weiter.' } }, ALT);
      assert.equal(r.art, 'kontingent', code);
      assert.equal(r.satz, 'Dein Kontingent für diesen Monat ist aufgebraucht. Am 1. geht es weiter.');
    }
  });
  it('Kontingent ohne brauchbaren Satz: Satz der Komponente', () => {
    const r = fehlerSatz({ status: 429, data: { kauf_noetig: true } }, ALT);
    assert.equal(r.art, 'kontingent');
    assert.equal(r.satz, ALT);
  });
  it('Kontingent auch als `code` und bei 402', () => {
    const r = fehlerSatz({ status: 402, data: { code: 'kontingent_erreicht' } }, ALT);
    assert.equal(r.art, 'kontingent');
  });
});

describe('fehlerSatz: Netz, Server, Zeit', () => {
  const mitOnline = (wert, fn) => {
    const alt = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    Object.defineProperty(globalThis, 'navigator', { value: { onLine: wert }, configurable: true, writable: true });
    try { return fn(); } finally {
      if (alt) Object.defineProperty(globalThis, 'navigator', alt); else delete globalThis.navigator;
    }
  };
  it('fetch wirft und Browser offline: Netz-Satz', () => {
    const r = mitOnline(false, () => fehlerSatz({ fehler: new TypeError('Failed to fetch') }, ALT));
    assert.equal(r.art, 'netz');
    assert.equal(r.satz, SATZ_NETZ);
  });
  it('fetch wirft, Browser online (Absturz, CORS): Satz der Komponente, nie «Keine Internetverbindung»', () => {
    const r = mitOnline(true, () => fehlerSatz({ fehler: new TypeError('Failed to fetch') }, ALT));
    assert.deepEqual(r, { art: 'unbekannt', satz: ALT });
    const r2 = mitOnline(undefined, () => fehlerSatz({ fehler: new TypeError('Failed to fetch') }, ALT));
    assert.equal(r2.satz, ALT);
  });
  it('Abbruch durch Zeitgrenze: Komponente entscheidet (fallback)', () => {
    const e = new Error('aborted'); e.name = 'AbortError';
    assert.deepEqual(fehlerSatz({ fehler: e }, ALT), { art: 'zeit', satz: ALT });
    const t = new Error('t'); t.name = 'TimeoutError';
    assert.equal(fehlerSatz({ fehler: t }, ALT).art, 'zeit');
  });
  it('5xx: fester Server-Satz, Server-Text nie', () => {
    for (const status of [500, 502, 503, 504]) {
      const r = fehlerSatz({ status, data: { message: 'Stripe ist gerade nicht erreichbar. Versuch es gleich nochmal.' } }, ALT);
      assert.equal(r.art, 'server');
      assert.equal(r.satz, SATZ_SERVER);
    }
  });
  it('5xx mit auch5xx: Serversatz, wenn kundentauglich', () => {
    const m = 'Dein Abo konnte nicht gekündigt werden. Dein Konto bleibt bestehen.';
    assert.deepEqual(fehlerSatz({ status: 500, data: { success: false, error: m } }, ALT, { auch5xx: true }), { art: 'server', satz: m });
    assert.deepEqual(fehlerSatz({ status: 500, data: { error: 'Konto-Löschung fehlgeschlagen' } }, ALT, { auch5xx: true }), { art: 'server', satz: SATZ_SERVER });
  });
  it('`hinweis` gilt als Grund (nach message und error)', () => {
    const h = 'Die Löschung deines Kontos läuft bereits. Warte bitte ein paar Minuten und versuche es dann nochmal.';
    assert.deepEqual(fehlerSatz({ status: 409, data: { success: false, error: 'loeschung_laeuft', hinweis: h } }, ALT), { art: 'grund', satz: h });
  });
  it('401: Satz der Komponente (Anmeldung regelt sie selbst)', () => {
    assert.deepEqual(fehlerSatz({ status: 401, data: { message: 'Bitte melde dich neu an, deine Sitzung ist vorbei.' } }, ALT), { art: 'anmeldung', satz: ALT });
  });
  it('nichts bekannt: Satz der Komponente', () => {
    assert.deepEqual(fehlerSatz({}, ALT), { art: 'unbekannt', satz: ALT });
    assert.deepEqual(fehlerSatz(undefined, ALT), { art: 'unbekannt', satz: ALT });
  });
});

describe('fehlerSatz: Grund vom Server (4xx)', () => {
  it('`message` vor `error`', () => {
    const r = fehlerSatz({ status: 409, data: { error: 'already_subscribed', message: 'Du hast bereits ein aktives Abo.' } }, ALT);
    assert.deepEqual(r, { art: 'grund', satz: 'Du hast bereits ein aktives Abo.' });
  });
  it('`error` als ganzer Satz geht auch', () => {
    const r = fehlerSatz({ status: 400, data: { error: 'Pflichtfelder fehlen: Funktion und Eintritt.' } }, ALT);
    assert.equal(r.art, 'grund');
  });
  it('Code, Technik, Englisch: Satz der Komponente', () => {
    const roh = [
      { error: 'kein_abo' },
      { error: 'HTTP 400: bad request' },
      { error: 'TypeError: cannot read properties of undefined.' },
      { message: 'Invalid input syntax for type uuid.' },
      { message: 'duplicate key value violates unique constraint "x".' },
      { error: 'Something went wrong, please try again.' },
      { message: 'Siehe https://status.example.ch für Details.' },
      'Internal Server Error',
      { message: 'Schreib an hilfe@imploya.ch für mehr.' },
      { message: 'Achtung, das geht so nicht!' },
      { message: 'Fehler: Die Datei fehlt noch.' },
      { message: 'Das ist NICHT erlaubt in deinem Abo.' },
      { message: 'Fall 4711230 ist schon abgeschlossen.' },
      { message: 'Die Supabase-Anfrage ist gescheitert.' },
      { message: 'Die KI hat das Dokument nicht gelesen.' },
    ];
    for (const data of roh) assert.deepEqual(fehlerSatz({ status: 400, data }, ALT), { art: 'unbekannt', satz: ALT }, JSON.stringify(data));
  });
  it('Sie-Form, scharfes S und Umlaut-Ersatz kommen nie durch', () => {
    for (const m of ['Bitte prüfen Sie Ihre Angaben.', 'Die Datei ist zu gro\u00DF für den Upload.', 'Bitte spaeter nochmal versuchen.', 'Das Feld fuer den Lohn fehlt noch.', 'Nicht unterstuetztes Format. Erlaubt sind PDF und JPG.', 'Ungueltiges Token beim Anmelden.']) {
      assert.equal(fehlerSatz({ status: 400, data: { message: m } }, ALT).art, 'unbekannt', m);
    }
  });
});

describe('Bausteine', () => {
  it('istKundenSatz: Grenzen', () => {
    assert.equal(istKundenSatz('Die Datei ist zu gross. Nimm ein PDF unter 7 MB.'), true);
    assert.equal(istKundenSatz('zu gross.'), false);
    assert.equal(istKundenSatz('kleingeschrieben fängt kein Satz an.'), false);
    assert.equal(istKundenSatz('Ohne Punkt am Ende geht es nicht'), false);
    assert.equal(istKundenSatz('A'.repeat(300) + ' b.'), false);
    assert.equal(istKundenSatz(null), false);
    assert.equal(istKundenSatz('Dein Abo läuft bis am 12.12.2026. Danach geht es weiter.'), true);
    assert.equal(istKundenSatz('Sie ist schon angelegt. Prüf die Liste.'), true);
    assert.equal(istKundenSatz('Bitte prüfen Sie die Liste.'), false);
    assert.equal(istKundenSatz('Die AHV-Nummer fehlt noch.'), true);
    assert.equal(istKundenSatz('Deine Finanzen sind hier nicht betroffen.'), true);
    assert.equal(istKundenSatz('Die IBAN fehlt. Die SUVA-Police als JPEG geht auch.'), true);
    assert.equal(istKundenSatz('Ergebnis: NaN Franken.'), false);
    assert.equal(istKundenSatz('Bitte melden Sie sich neu an.'), false);
  });
  it('serverSatz: Text-Body und leere Antworten', () => {
    assert.equal(serverSatz('Der Link ist abgelaufen. Lade die Seite neu.'), 'Der Link ist abgelaufen. Lade die Seite neu.');
    assert.equal(serverSatz(null), '');
    assert.equal(serverSatz({}), '');
  });
  it('istKontingent', () => {
    assert.equal(istKontingent({ kauf_noetig: true }), true);
    assert.equal(istKontingent({ error: 'Zu viele Anfragen.' }), false);
    assert.equal(istKontingent(null), false);
  });
  it('retryAfterSekunden', () => {
    assert.equal(retryAfterSekunden(kopf('30')), 30);
    assert.equal(retryAfterSekunden(kopf(null)), null);
    assert.equal(retryAfterSekunden(null), null);
    assert.equal(retryAfterSekunden({ get: () => { throw new Error('x'); } }), null);
  });
  it('fehlerSatzAusAntwort liest JSON und Text', async () => {
    const json = { status: 429, headers: kopf('60'), text: async () => JSON.stringify({ error: 'x' }) };
    assert.equal((await fehlerSatzAusAntwort(json, ALT)).art, 'bremse');
    const txt = { status: 400, headers: kopf(null), text: async () => 'Die Datei ist zu gross. Nimm ein PDF unter 7 MB.' };
    assert.equal((await fehlerSatzAusAntwort(txt, ALT)).art, 'grund');
    const kaputt = { status: 400, headers: null, text: async () => { throw new Error('x'); } };
    assert.deepEqual(await fehlerSatzAusAntwort(kaputt, ALT), { art: 'unbekannt', satz: ALT });
  });
});
