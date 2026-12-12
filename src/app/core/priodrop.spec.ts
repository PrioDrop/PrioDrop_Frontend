import {
  type State,
  bothServable,
  cancelRequest,
  decide,
  decideConflict,
  donors,
  proximity,
  scoreP,
  seed,
  severity,
  submitRequest,
  veto,
  vetoAllowed,
} from './priodrop';

describe('Dringlichkeits-Score', () => {
  it('Bonus nur für s2/s3 ≥ 4, gedeckelt bei 0,7', () => {
    expect(severity([5, 5, 5, 5, 5, 5]).bonus).toBeCloseTo(0.5);
    expect(severity([9, 3, 3]).bonus).toBe(0);
    expect(severity([10, 10, 10]).bonus).toBeCloseTo(0.7);
  });

  it('OP-Nähe halbiert sich alle 48 h', () => {
    expect(proximity(0)).toBe(1);
    expect(proximity(48)).toBeCloseTo(0.5);
    expect(proximity(96)).toBeCloseTo(0.25);
  });

  it('Beispiel: A=[9] 69,5 gegen B=[5×6] 46,6', () => {
    expect(scoreP([9], 72)).toBeCloseTo(69.5, 1);
    expect(scoreP([5, 5, 5, 5, 5, 5], 72)).toBeCloseTo(46.6, 1);
  });

  it('Δ ≤ 5 geht an den Chefarzt, außer Notfall', () => {
    expect(decideConflict(60, 57, 72, 72).kind).toBe('chefarzt');
    expect(decideConflict(60, 57, 20, 72)).toMatchObject({ kind: 'auto', winner: 'a' });
    expect(decideConflict(50, 60, 72, 72)).toMatchObject({ kind: 'auto', winner: 'b' });
    expect(decideConflict(null, 60, 72, 72)).toEqual({ kind: 'chefarzt', reason: 'KI nicht erreichbar' });
  });
});

describe('Blutgruppen-Bestand', () => {
  const stock = (zeroNeg: number, abPos: number) =>
    ({
      Erythrozytenkonzentrat: { '0 neg': zeroNeg, '0 pos': 0, 'A neg': 0, 'A pos': 0, 'B neg': 0, 'B pos': 0, 'AB neg': 0, 'AB pos': abPos },
    }) as unknown as State['stock'];

  it('0 neg darf nur 0 neg erhalten (Erythrozyten)', () => {
    expect(donors('Erythrozytenkonzentrat', '0 neg')).toEqual(['0 neg']);
  });

  it('eine Einheit 0 neg reicht nicht für zwei 0-neg-Patienten', () => {
    expect(bothServable(stock(1, 5), 'Erythrozytenkonzentrat', '0 neg', '0 neg')).toBe(false);
    expect(bothServable(stock(1, 5), 'Erythrozytenkonzentrat', '0 neg', 'AB pos')).toBe(true);
  });
});

describe('Zuteilung', () => {
  const now = new Date('2026-11-28T08:00:00');
  let s: State;
  beforeEach(() => (s = seed()));

  it('teilt direkt zu, wenn kompatibler Bestand da ist, und zieht eine Einheit ab', () => {
    const before = s.stock.Thrombozytenkonzentrat['0 pos'];
    const err = submitRequest(s, 'A', { patientId: 'p-0500', product: 'Thrombozytenkonzentrat', group: '0 pos', opAt: '2026-12-01T08:00', symptomText: 'Blutung' }, now);
    expect(err).toBeNull();
    const r = s.requests.at(-1)!;
    expect(r.patientId).toBe('P-0500');
    expect(r.status).toBe('zugeteilt');
    expect(s.stock.Thrombozytenkonzentrat['0 pos']).toBe(before - 1);
  });

  it('lehnt eine doppelte Anfrage ab', () => {
    const err = submitRequest(s, 'A', { patientId: 'P-0412', product: 'Erythrozytenkonzentrat', group: '0 neg', opAt: '2026-12-01T08:00', symptomText: 'x' }, now);
    expect(err).toContain('Duplikate');
  });

  it('bleibt wartend, wenn kein kompatibler Bestand da ist', () => {
    s.stock.Frischplasma['AB neg'] = 0;
    s.stock.Frischplasma['AB pos'] = 0;
    submitRequest(s, 'A', { patientId: 'P-0600', product: 'Frischplasma', group: 'AB neg', opAt: '2026-12-01T08:00', symptomText: 'Schwindel' }, now);
    expect(s.requests.at(-1)!.status).toBe('wartend');
  });

  it('Chefarzt-Entscheidung schließt den Fall und reduziert den Bestand genau einmal', () => {
    const before = s.stock.Erythrozytenkonzentrat['0 neg'];
    decide(s, '0412', 'B');
    decide(s, '0412', 'A'); // zweiter Klick auf einen abgeschlossenen Fall ändert nichts
    const c = s.cases.find((x) => x.id === '0412')!;
    expect(c).toMatchObject({ status: 'abgeschlossen', winner: 'B', decidedBy: 'Chefarzt' });
    expect(s.requests.find((r) => r.id === 'r2')!.status).toBe('zugeteilt');
    expect(s.requests.find((r) => r.id === 'r1')!.status).toBe('unterlegen');
    expect(s.stock.Erythrozytenkonzentrat['0 neg']).toBe(before - 1);
  });

  it('Stornierung ohne wartenden Fall bucht die Einheit zurück in den Bestand', () => {
    const before = s.stock.Erythrozytenkonzentrat['B neg'];
    cancelRequest(s, 'r13', now);
    expect(s.requests.find((r) => r.id === 'r13')!.status).toBe('storniert');
    expect(s.stock.Erythrozytenkonzentrat['B neg']).toBe(before + 1);
  });

  it('Veto: erst Neubewertung, das zweite geht an den Chefarzt', () => {
    // r9 (KH A) hat Fall 0401 gegen r10 verloren; OP-Termin in die Zukunft legen, damit ein Veto erlaubt ist
    const r9 = s.requests.find((r) => r.id === 'r9')!;
    r9.opAt = '2026-12-10T09:00:00.000Z';
    expect(vetoAllowed(s, r9, now).ok).toBe(true);

    expect(veto(s, 'r9', '', now)).toContain('Neubewertung');
    expect(r9.vetoCount).toBe(1);

    expect(veto(s, 'r9', '', now)).toContain('Chefarzt');
    expect(s.cases.find((c) => c.id === '0401')).toMatchObject({ status: 'offen', reason: 'zweites Veto' });
    expect(vetoAllowed(s, r9, now).ok).toBe(false);
  });

  it('kein Veto nach dem OP-Termin', () => {
    const r8 = s.requests.find((r) => r.id === 'r8')!;
    expect(vetoAllowed(s, r8, now)).toEqual({ ok: false, why: 'OP-Termin vorbei' });
  });
});
