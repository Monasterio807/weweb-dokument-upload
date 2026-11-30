// A-086 (G5b-17): Fehler beim Löschen steht in der Liste beim Knopf (downloadError), nicht oben beim Upload-Feld.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const sfc = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'wwElement.vue'), 'utf8');
const start = sfc.indexOf('    async deleteFile(doc) {');
const ende = sfc.indexOf('    // ── Auto-Verarbeitung');
const quelle = sfc.slice(start, ende).trim().replace(/,\s*$/, '');
// Methode als Objekt-Methode auswerten, damit sie mit einem Fake-this läuft.
const methoden = new Function(`return { ${quelle} };`)();

function vm(fetchErgebnis) {
  return {
    baseUrl: 'https://db.example.ch', authHeaders: {}, documents: [{ id: 'd1' }], deleting: null, deleteTarget: null,
    uploadError: '', downloadError: 'alt', emitted: [],
    emitEvent(n) { this.emitted.push(n); },
    authedFetch: async () => { if (fetchErgebnis instanceof Error) throw fetchErgebnis; return fetchErgebnis; },
  };
}
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

describe('Löschen: Fehler erscheint in der Liste (G5b-17)', () => {
  it('Server lehnt ab: Satz steht in downloadError, uploadError bleibt leer', async () => {
    const v = vm(res(500, {}));
    await methoden.deleteFile.call(v, { id: 'd1' });
    expect(v.downloadError).toBe('Löschen hat nicht geklappt. Bitte versuche es nochmal.');
    expect(v.uploadError).toBe('');
  });
  it('Netzfehler: Satz steht in downloadError', async () => {
    const v = vm(new Error('netz'));
    await methoden.deleteFile.call(v, { id: 'd1' });
    expect(v.downloadError).toBe('Löschen hat nicht geklappt. Bitte versuche es nochmal.');
    expect(v.uploadError).toBe('');
  });
  it('Erfolg: alte Meldung in der Liste verschwindet', async () => {
    const v = vm(res(200, { success: true }));
    await methoden.deleteFile.call(v, { id: 'd1' });
    expect(v.downloadError).toBe('');
    expect(v.documents).toEqual([]);
  });
});
