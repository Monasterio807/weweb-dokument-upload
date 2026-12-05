// A-233: Vorlage und Ablauf der Komponente (Quelltext-Prüfung wie loeschen-fehler.test.js).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const sfc = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'wwElement.vue'), 'utf8');

describe('A-233 Vorlage', () => {
  it('Hinweis zum Arbeitsvertrag steht schon bei der Kategorie, ohne gewählte Datei', () => {
    expect(sfc).toContain('<div v-if="isArbeitsvertrag" class="hrk-note');
    expect(sfc).toContain('Findet sie niemanden, legt sie eine neue Person an.');
    expect(sfc).not.toContain('legt den Mitarbeiter an');
  });
  it('Ergebnis-Karte übergibt den gespeicherten Namen', () => {
    expect(sfc).toContain('name: employeeName(importResult.employee_id)');
    expect(sfc).toMatch(/await this\.loadEmployees\(\);\s+this\.importResult = body;/);
  });
  it('Liste zeigt die Zusatzzeile unter dem Namen', () => {
    expect(sfc).toMatch(/doc-item__name">\{\{ docLabel\(doc\)\.name \}\}<\/p>\s+<p v-if="vertragsZeile\(doc\)"/);
  });
  it('mehrere Personen: fester Satz statt «von Hand erfassen»', () => {
    expect(sfc).toMatch(/person_mehrdeutig'\) \{\s+this\.importError = MSG_PERSON_MEHRDEUTIG;/);
  });
});
