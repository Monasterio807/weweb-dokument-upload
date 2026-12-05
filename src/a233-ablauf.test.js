// A-233: Methoden mit Fake-this ausführen (Muster loeschen-fehler.test.js).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { dokumentZuordnen, mapEmployees } from './dokument-logik.js';

const sfc = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'wwElement.vue'), 'utf8');
const methode = (von, bis) => {
  const a = sfc.indexOf(von);
  const q = sfc.slice(a, sfc.indexOf(bis, a)).trim().replace(/,\s*$/, '');
  return new Function('dokumentZuordnen', 'mapEmployees', `return { ${q} };`)(dokumentZuordnen, mapEmployees);
};
const { loadEmployees } = methode('    async loadEmployees(', '    // ── Download (Signed URL)');
const { erneutZuordnen } = methode('    async erneutZuordnen()', '    /**\n     * DB-Spaltennamen');

describe('A-233 Auffrischen der Mitarbeitenden', () => {
  const vm = (authedFetch) => ({ baseUrl: 'x', authHeaders: {}, employees: [{ id: 'a' }], employeesLoaded: true, employeesLoading: false, employeesError: '', authedFetch });
  for (const [was, f] of [['HTTP-Fehler', async () => ({ ok: false })], ['Netzfehler', async () => { throw new Error('netz'); }]]) {
    it(`${was} beim stillen Auffrischen lässt die Liste stehen`, async () => {
      const v = vm(f);
      await loadEmployees.call(v, { still: true });
      expect(v.employees).toEqual([{ id: 'a' }]);
      expect(v.employeesLoaded).toBe(true);
      expect(v.employeesError).toBe('');
    });
  }
});

describe('A-233 Erneut zuordnen', () => {
  const vm = (waehrend) => {
    const v = {
      baseUrl: 'x', authHeaders: {}, zuordnungLaeuft: false, zuordnungDocId: 'alt', zuordnungError: 'offen',
      importResult: { employee_id: 'e-1' }, zugeordnet: [],
      zeigeZugeordnet(d, e) { this.zugeordnet.push([d, e]); },
      authedFetch: async () => { waehrend(v); return { ok: true }; },
    };
    return v;
  };
  it('Erfolg: Satz weg, Zeile nennt die Person', async () => {
    const v = vm(() => {});
    await erneutZuordnen.call(v);
    expect(v.zuordnungError).toBe('');
    expect(v.zugeordnet).toEqual([['alt', 'e-1']]);
  });
  it('inzwischen neuer Upload: dessen Meldung bleibt', async () => {
    const v = vm((x) => { x.zuordnungDocId = 'neu'; x.zuordnungError = 'neuer Fehler'; });
    await erneutZuordnen.call(v);
    expect(v.zuordnungError).toBe('neuer Fehler');
    expect(v.zuordnungLaeuft).toBe(false);
  });
});
