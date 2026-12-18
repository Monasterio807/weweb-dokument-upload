// E-LOGIN-408-W (18.12.2026): Satz der Sperre im Import «Dokument hochladen»
import { describe, it, expect } from 'vitest';
import { autoFehlerSatz, SATZ_GESPEICHERT } from './autoFehlerSatz.js';

const ALT = 'Der automatische Import hat nicht geklappt.';

describe('autoFehlerSatz: Versicherungssatz-Sperre', () => {
  it('zeigt den Satz des Servers und sagt, dass das Dokument gespeichert ist', () => {
    const r = autoFehlerSatz({ status: 422, data: { success: false, error: 'versicherungssatz_fehlt', message: 'Trag zuerst den KTG-Satz ein.' }, headers: new Headers() }, ALT);
    expect(r).toBe(`Trag zuerst den KTG-Satz ein. ${SATZ_GESPEICHERT}`);
  });
  it('ohne Satz im Body bleibt der alte Satz', () => {
    const r = autoFehlerSatz({ status: 422, data: { success: false, error: 'versicherungssatz_fehlt' }, headers: new Headers() }, ALT);
    expect(r).toBe(ALT);
  });
  it('andere Fehler bleiben unveraendert', () => {
    const r = autoFehlerSatz({ status: 500, data: { error: 'Interner Fehler' }, headers: new Headers() }, ALT);
    expect(r).toBe(ALT);
  });
});
