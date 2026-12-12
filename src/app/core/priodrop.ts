/*
 * PrioDrop domain logic: types, urgency score, blood group compatibility,
 * simulated AI and the allocation rules. Everything here is pure and works on
 * plain objects, so the store can apply it to a copy of the state and tests
 * can call it directly.
 */

export const GROUPS = ['0 neg', '0 pos', 'A neg', 'A pos', 'B neg', 'B pos', 'AB neg', 'AB pos'] as const;
export const PRODUCTS = ['Erythrozytenkonzentrat', 'Thrombozytenkonzentrat', 'Frischplasma'] as const;
export type Group = (typeof GROUPS)[number];
export type Product = (typeof PRODUCTS)[number];
export type Hospital = 'A' | 'B';
export type Role = 'arzt' | 'personal' | 'chefarzt';
export type Status = 'wartend' | 'chefarzt' | 'zugeteilt' | 'unterlegen' | 'neu_bewertet' | 'storniert';

export const STATUS_LABEL: Record<Status, string> = {
  wartend: 'Wartet auf Bestand',
  chefarzt: 'Beim Chefarzt',
  zugeteilt: 'Zugeteilt',
  unterlegen: 'Unterlegen',
  neu_bewertet: 'Neu bewertet',
  storniert: 'Storniert',
};

export interface Symptom {
  name: string;
  score: number;
}

export interface BloodRequest {
  id: string;
  patientId: string;
  hospital: Hospital;
  product: Product;
  group: Group;
  opAt: string;
  symptomText: string;
  /** null = KI nicht erreichbar */
  symptoms: Symptom[] | null;
  createdAt: string;
  status: Status;
  vetoCount: number;
  caseId?: string;
}

export interface Case {
  id: string;
  product: Product;
  group: Group;
  a?: string;
  b?: string;
  reason?: string;
  receivedAt: string;
  status: 'offen' | 'abgeschlossen';
  winner?: Hospital;
  decidedBy?: 'Automatisch' | 'Chefarzt';
  kiAusfall: boolean;
  reasoning: string | null;
  stockDeducted: boolean;
}

export type Stock = Record<Product, Record<Group, number>>;

export interface User {
  email: string;
  name: string;
  role: Role;
  facility: string;
  roleLabel: string;
  hospital?: Hospital;
}

export interface State {
  requests: BloodRequest[];
  cases: Case[];
  stock: Stock;
  nextCase: number;
}

export interface NewRequestInput {
  patientId: string;
  product: Product;
  group: Group;
  opAt: string;
  symptomText: string;
}

/** Demo accounts of the prototype (test data only, see the login page footer). */
export const ACCOUNTS: (User & { password: string })[] = [
  { email: 'arzt@krankenhaus-a.de', password: 'demo1234', name: 'Dr. Lena Vogt', role: 'arzt', roleLabel: 'Arzt', facility: 'Krankenhaus A', hospital: 'A' },
  { email: 'arzt@krankenhaus-b.de', password: 'demo1234', name: 'Dr. Murat Aydın', role: 'arzt', roleLabel: 'Arzt', facility: 'Krankenhaus B', hospital: 'B' },
  { email: 'personal@blutspende.de', password: 'demo1234', name: 'Jonas Kern', role: 'personal', roleLabel: 'Personal', facility: 'Blutspendeeinrichtung' },
  { email: 'chefarzt@blutspende.de', password: 'demo1234', name: 'Prof. Dr. Anna Brandt', role: 'chefarzt', roleLabel: 'Chefarzt', facility: 'Blutspendeeinrichtung' },
];

export const homeFor = (role: Role) =>
  role === 'arzt' ? '/arzt/kalender' : role === 'chefarzt' ? '/chefarzt/offen' : '/bestand';

/* ---------- Formatierung ---------- */
export const fmt = (n: number) => n.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const f2 = (n: number) => n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
export const fmtShort = (iso: string) => new Date(iso).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' });
export const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

/* ---------- Dringlichkeits-Score (0–100) ---------- */

/** Schwere S: Leitsymptom s1 plus Bonus B = min(0,7; 0,05·(s2·[s2≥4] + s3·[s3≥4])), normiert auf 10,7. */
export function severity(scores: number[]) {
  const s = [...scores].sort((a, b) => b - a);
  const s1 = s[0] ?? 0;
  const s2 = s[1] ?? 0;
  const s3 = s[2] ?? 0;
  const bonus = Math.min(0.7, 0.05 * ((s2 >= 4 ? s2 : 0) + (s3 >= 4 ? s3 : 0)));
  return { s1, bonus, S: (s1 + bonus) / 10.7 };
}

/** OP-Nähe T = 0,5^(h/48), h = max(0, Stunden bis OP). */
export const proximity = (h: number) => Math.pow(0.5, Math.max(0, h) / 48);
export const hoursUntil = (opAt: string, now = new Date()) =>
  Math.max(0, (new Date(opAt).getTime() - now.getTime()) / 3_600_000);
export const scoreP = (scores: number[], h: number) => 70 * severity(scores).S + 30 * proximity(h);

export function priority(r: BloodRequest | undefined, now = new Date()) {
  if (!r?.symptoms) return null;
  const h = hoursUntil(r.opAt, now);
  const sv = severity(r.symptoms.map((x) => x.score));
  const T = proximity(h);
  return { ...sv, h, T, P: 70 * sv.S + 30 * T };
}
export type Priority = NonNullable<ReturnType<typeof priority>>;

export const total = (r?: BloodRequest, now = new Date()) => priority(r, now)?.P ?? null;

export type Decision =
  | { kind: 'auto'; winner: 'a' | 'b'; emergency: boolean }
  | { kind: 'chefarzt'; reason: string };

/** Konflikt zwischen zwei Krankenhäusern: Differenz > 5 oder Notfall (OP in ≤ 24 h) entscheidet automatisch. */
export function decideConflict(pa: number | null, pb: number | null, ha: number, hb: number): Decision {
  if (pa === null || pb === null) return { kind: 'chefarzt', reason: 'KI nicht erreichbar' };
  const d = Math.abs(pa - pb);
  const emergency = ha <= 24 || hb <= 24;
  if (d > 5 || (emergency && d > 0)) return { kind: 'auto', winner: pa > pb ? 'a' : 'b', emergency: d <= 5 };
  return { kind: 'chefarzt', reason: `Differenz ${fmt(d)}` };
}

/* ---------- Blutgruppen-Kompatibilität ---------- */
const abo = (g: Group) => g.split(' ')[0] as '0' | 'A' | 'B' | 'AB';
const rhPos = (g: Group) => g.endsWith('pos');

/** N(X): Spendergruppen, die ein Patient mit Gruppe X erhalten darf. */
export function donors(product: Product, g: Group): Group[] {
  const r = abo(g);
  return GROUPS.filter((d) => {
    const a = abo(d);
    if (product === 'Frischplasma') return a === 'AB' || a === r || r === '0';
    const aboOk = a === '0' || a === r || r === 'AB';
    return aboOk && (rhPos(g) || !rhPos(d));
  });
}

export const vol = (stock: Stock, product: Product, set: Group[]) =>
  [...new Set(set)].reduce((n, g) => n + (stock[product][g] ?? 0), 0);

/** Können beide Anfragen (je qa/qb Einheiten) gleichzeitig bedient werden? */
export function bothServable(stock: Stock, product: Product, ga: Group, gb: Group, qa = 1, qb = 1) {
  const na = donors(product, ga);
  const nb = donors(product, gb);
  return qa <= vol(stock, product, na) && qb <= vol(stock, product, nb) && qa + qb <= vol(stock, product, [...na, ...nb]);
}

/** Eine Einheit abziehen, bevorzugt die eigene Gruppe. */
function takeUnit(stock: Stock, product: Product, g: Group, avoid: Group[] = []) {
  const opts = donors(product, g).filter((d) => stock[product][d] > 0);
  const pick = opts.find((d) => d === g) ?? opts.find((d) => !avoid.includes(d)) ?? opts[0];
  if (pick) stock[product][pick] -= 1;
  return pick ?? null;
}

const overlaps = (p: Product, a: Group, b: Group) => donors(p, a).some((d) => donors(p, b).includes(d));

/* ---------- Simulierte KI ---------- */
const KNOWN: [RegExp, number][] = [
  [/h(ä|ae)moglobin|hb/i, 8],
  [/tachykard/i, 7],
  [/blutung|hämorrhag/i, 7],
  [/hypoton|blutdruck/i, 6],
  [/schock/i, 9],
  [/bewusst/i, 8],
  [/thrombozytopen/i, 7],
  [/gerinnung/i, 6],
  [/dyspnoe|atemnot/i, 6],
  [/blässe|blass/i, 3],
  [/schwindel/i, 4],
  [/müdigkeit|fatigue/i, 2],
];

export const splitSymptoms = (text: string) =>
  text
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

export function scoreSymptoms(text: string): Symptom[] {
  return splitSymptoms(text).map((name) => {
    const hit = KNOWN.find(([re]) => re.test(name));
    if (hit) return { name, score: hit[1] };
    // Unbekanntes Symptom: deterministischer Wert aus dem Text, ganzzahlig 2 bis 8
    let h = 0;
    for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 997;
    return { name, score: 2 + (h % 7) };
  });
}

export function reasoningFor(a?: BloodRequest, b?: BloodRequest, now = new Date()) {
  const part = (r?: BloodRequest) => {
    const p = priority(r, now);
    if (!r?.symptoms || !p) return '';
    const top = [...r.symptoms].sort((x, y) => y.score - x.score)[0];
    return (
      `Krankenhaus ${r.hospital} (${r.patientId}): Leitsymptom „${top?.name}“ mit ${fmt(top?.score ?? 0)} von 10 Punkten, ` +
      `da es auf einen akuten Bedarf hinweist${p.bonus > 0 ? `, Begleitsymptome ergeben einen Bonus von ${f2(p.bonus)}` : ''}. ` +
      `Schwere ${f2(p.S)}, OP in ${Math.round(p.h)} Stunden (OP-Nähe ${f2(p.T)}), Dringlichkeits-Score ${fmt(p.P)}.`
    );
  };
  const pa = total(a, now);
  const pb = total(b, now);
  return (
    [part(a), part(b)].filter(Boolean).join(' ') +
    (pa !== null && pb !== null ? ` Differenz des Dringlichkeits-Scores: ${fmt(Math.abs(pa - pb))}.` : '')
  );
}

/* ---------- Testdaten ---------- */
const d = (s: string) => new Date(s).toISOString();

type RequestSeed = Partial<BloodRequest> &
  Pick<BloodRequest, 'id' | 'patientId' | 'hospital' | 'product' | 'group' | 'opAt' | 'status'>;

const req = (p: RequestSeed, sym: [string, number][] | null): BloodRequest => ({
  symptomText: sym ? sym.map((s) => s[0]).join(', ') : 'Akute Blutung, Hypotonie',
  symptoms: sym ? sym.map(([name, score]) => ({ name, score })) : null,
  createdAt: d('2026-11-27T06:00:00'),
  vetoCount: 0,
  ...p,
});

export function seed(): State {
  const requests: BloodRequest[] = [
    req({ id: 'r1', patientId: 'P-0412', hospital: 'A', product: 'Erythrozytenkonzentrat', group: '0 neg', opAt: d('2026-12-03T09:30:00'), status: 'chefarzt', caseId: '0412' }, [['Hämoglobin-Abfall', 8], ['Tachykardie', 7]]),
    req({ id: 'r2', patientId: 'P-1188', hospital: 'B', product: 'Erythrozytenkonzentrat', group: '0 neg', opAt: d('2026-12-03T11:00:00'), status: 'chefarzt', caseId: '0412' }, [['Blutung postoperativ', 8], ['Hypotonie', 6]]),
    req({ id: 'r3', patientId: 'P-0418', hospital: 'A', product: 'Thrombozytenkonzentrat', group: 'A pos', opAt: d('2026-12-04T08:00:00'), status: 'chefarzt', caseId: '0418', vetoCount: 2 }, [['Thrombozytopenie', 7], ['Petechien', 5]]),
    req({ id: 'r4', patientId: 'P-1193', hospital: 'B', product: 'Thrombozytenkonzentrat', group: 'A pos', opAt: d('2026-12-04T10:15:00'), status: 'chefarzt', caseId: '0418' }, [['Gerinnungsstörung', 6], ['Blutung nach Punktion', 7], ['Schwindel', 4]]),
    req({ id: 'r5', patientId: 'P-0421', hospital: 'A', product: 'Frischplasma', group: 'AB neg', opAt: d('2026-12-05T13:00:00'), status: 'chefarzt', caseId: '0421' }, null),
    req({ id: 'r6', patientId: 'P-1201', hospital: 'B', product: 'Frischplasma', group: 'AB neg', opAt: d('2026-12-05T07:45:00'), status: 'chefarzt', caseId: '0421' }, null),
    req({ id: 'r7', patientId: 'P-0398', hospital: 'A', product: 'Erythrozytenkonzentrat', group: 'A neg', opAt: d('2026-11-26T10:00:00'), status: 'zugeteilt', caseId: '0398' }, [['Hämoglobin-Abfall', 8], ['Schock', 9]]),
    req({ id: 'r8', patientId: 'P-1150', hospital: 'B', product: 'Erythrozytenkonzentrat', group: 'A neg', opAt: d('2026-11-26T12:00:00'), status: 'unterlegen', caseId: '0398' }, [['Blässe', 3], ['Müdigkeit', 2]]),
    req({ id: 'r9', patientId: 'P-0401', hospital: 'A', product: 'Thrombozytenkonzentrat', group: '0 pos', opAt: d('2026-11-25T09:00:00'), status: 'unterlegen', caseId: '0401' }, [['Petechien', 5], ['Schwindel', 4]]),
    req({ id: 'r10', patientId: 'P-1162', hospital: 'B', product: 'Thrombozytenkonzentrat', group: '0 pos', opAt: d('2026-11-25T11:00:00'), status: 'zugeteilt', caseId: '0401' }, [['Thrombozytopenie', 7], ['Gerinnungsstörung', 6]]),
    req({ id: 'r11', patientId: 'P-0433', hospital: 'A', product: 'Frischplasma', group: 'B pos', opAt: d('2026-12-02T08:30:00'), status: 'unterlegen', caseId: '0405' }, [['Blässe', 3], ['Schwindel', 4]]),
    req({ id: 'r12', patientId: 'P-1170', hospital: 'B', product: 'Frischplasma', group: 'B pos', opAt: d('2026-12-01T09:00:00'), status: 'zugeteilt', caseId: '0405' }, [['Hypotonie', 6], ['Blutung intraoperativ', 7], ['Tachykardie', 7]]),
    req({ id: 'r13', patientId: 'P-0408', hospital: 'A', product: 'Erythrozytenkonzentrat', group: 'B neg', opAt: d('2026-11-29T07:30:00'), status: 'zugeteilt', caseId: '0408' }, [['Hämoglobin-Abfall', 8]]),
    req({ id: 'r14', patientId: 'P-0409', hospital: 'A', product: 'Erythrozytenkonzentrat', group: 'B neg', opAt: d('2026-11-30T15:00:00'), status: 'unterlegen', caseId: '0408' }, [['Tachykardie', 7]]),
    req({ id: 'r15', patientId: 'P-0390', hospital: 'A', product: 'Frischplasma', group: '0 pos', opAt: d('2026-11-28T14:00:00'), status: 'storniert' }, [['Gerinnungsstörung', 6]]),
    req({ id: 'r16', patientId: 'P-1210', hospital: 'B', product: 'Erythrozytenkonzentrat', group: 'AB pos', opAt: d('2026-11-29T12:00:00'), status: 'wartend' }, [['Blutung postoperativ', 7], ['Hypotonie', 6], ['Tachykardie', 7], ['Schock', 9]]),
  ];
  const byId = (id: string) => requests.find((r) => r.id === id);
  const mk = (c: Omit<Case, 'reasoning' | 'stockDeducted' | 'kiAusfall'> & { kiAusfall?: boolean }): Case => ({
    kiAusfall: false,
    stockDeducted: c.status === 'abgeschlossen',
    ...c,
    reasoning: c.kiAusfall ? null : reasoningFor(byId(c.a ?? ''), byId(c.b ?? '')),
  });
  const cases: Case[] = [
    mk({ id: '0398', product: 'Erythrozytenkonzentrat', group: 'A neg', a: 'r7', b: 'r8', receivedAt: d('2026-11-26T07:10:00'), status: 'abgeschlossen', winner: 'A', decidedBy: 'Automatisch' }),
    mk({ id: '0401', product: 'Thrombozytenkonzentrat', group: '0 pos', a: 'r9', b: 'r10', receivedAt: d('2026-11-26T08:05:00'), status: 'abgeschlossen', winner: 'B', decidedBy: 'Automatisch' }),
    mk({ id: '0405', product: 'Frischplasma', group: 'B pos', a: 'r11', b: 'r12', receivedAt: d('2026-11-26T09:40:00'), status: 'abgeschlossen', winner: 'B', decidedBy: 'Chefarzt', reason: 'Differenz 3,0' }),
    mk({ id: '0408', product: 'Erythrozytenkonzentrat', group: 'B neg', a: 'r13', b: 'r14', receivedAt: d('2026-11-26T14:20:00'), status: 'abgeschlossen', winner: 'A', decidedBy: 'Automatisch' }),
    mk({ id: '0412', product: 'Erythrozytenkonzentrat', group: '0 neg', a: 'r1', b: 'r2', receivedAt: d('2026-11-27T06:12:00'), status: 'offen', reason: '' }),
    mk({ id: '0418', product: 'Thrombozytenkonzentrat', group: 'A pos', a: 'r3', b: 'r4', receivedAt: d('2026-11-27T06:31:00'), status: 'offen', reason: 'zweites Veto' }),
    mk({ id: '0421', product: 'Frischplasma', group: 'AB neg', a: 'r5', b: 'r6', receivedAt: d('2026-11-27T06:48:00'), status: 'offen', reason: 'KI nicht erreichbar', kiAusfall: true }),
  ];
  // Fall 0408: zwei Anfragen desselben Krankenhauses, der frühere OP-Termin gewinnt
  const c408 = cases.find((c) => c.id === '0408');
  if (c408) c408.reasoning = 'Beide Anfragen stammen aus Krankenhaus A. Nach Regel erhält der frühere OP-Termin (P-0408) das Blutprodukt.';
  const c412 = cases.find((c) => c.id === '0412');
  if (c412) c412.reason = `Differenz ${fmt(Math.abs((total(byId('r1')) ?? 0) - (total(byId('r2')) ?? 0)))}`;

  const base = [
    [1, 6, 2, 9, 3, 5, 1, 2],
    [0, 4, 1, 3, 2, 3, 0, 1],
    [3, 8, 2, 7, 1, 4, 1, 2],
  ];
  const stock = {} as Stock;
  PRODUCTS.forEach((p, i) => {
    stock[p] = {} as Record<Group, number>;
    GROUPS.forEach((g, j) => (stock[p][g] = base[i]?.[j] ?? 0));
  });
  stock.Erythrozytenkonzentrat['AB pos'] = 0;
  return { requests, cases, stock, nextCase: 440 };
}

/* ---------- Zuteilung (alle Funktionen verändern den übergebenen Zustand) ---------- */

const nextCaseId = (s: State) => String(s.nextCase++).padStart(4, '0');
const side = (r: BloodRequest) => (r.hospital === 'A' ? { a: r.id } : { b: r.id });

/** Direkte Zuteilung ohne Konflikt: eine Einheit abziehen und einen abgeschlossenen Fall anlegen. */
function allocateDirect(s: State, r: BloodRequest, reasoning: string, now: Date) {
  takeUnit(s.stock, r.product, r.group);
  r.status = 'zugeteilt';
  r.caseId = nextCaseId(s);
  s.cases.push({
    id: r.caseId,
    product: r.product,
    group: r.group,
    ...side(r),
    receivedAt: now.toISOString(),
    status: 'abgeschlossen',
    winner: r.hospital,
    decidedBy: 'Automatisch',
    kiAusfall: false,
    reasoning,
    stockDeducted: true,
  });
}

/** Konflikt zweier Anfragen um dieselbe knappe Einheit. */
export function allocate(s: State, a: BloodRequest, b: BloodRequest, now = new Date()) {
  const caseId = nextCaseId(s);
  const [A, B] = a.hospital === 'A' ? [a, b] : [b, a];
  const ki = !a.symptoms || !b.symptoms;
  const base: Case = {
    id: caseId,
    product: a.product,
    group: a.group,
    a: A.id,
    b: B.id,
    receivedAt: now.toISOString(),
    status: 'offen',
    kiAusfall: ki,
    reasoning: ki ? null : reasoningFor(A, B, now),
    stockDeducted: false,
  };
  a.caseId = b.caseId = caseId;
  const win = (w: BloodRequest, l: BloodRequest, reasoning = base.reasoning): Case => {
    w.status = 'zugeteilt';
    l.status = 'unterlegen';
    takeUnit(s.stock, w.product, w.group);
    return { ...base, status: 'abgeschlossen', winner: w.hospital, decidedBy: 'Automatisch', stockDeducted: true, reasoning };
  };

  if (a.hospital === b.hospital) {
    const w = a.opAt <= b.opAt ? a : b;
    const l = w === a ? b : a;
    const c = win(w, l, 'Beide Anfragen stammen aus demselben Krankenhaus. Ohne Score-Vergleich erhält der frühere OP-Termin das Blutprodukt.');
    s.cases.push({ ...c, a: w.id, b: l.id });
    return;
  }

  const dec = decideConflict(total(A, now), total(B, now), hoursUntil(A.opAt, now), hoursUntil(B.opAt, now));
  if (dec.kind === 'chefarzt') {
    a.status = b.status = 'chefarzt';
    s.cases.push({ ...base, reason: dec.reason });
    return;
  }
  const [w, l] = dec.winner === 'a' ? [A, B] : [B, A];
  const c = win(w, l);
  if (dec.emergency && c.reasoning) {
    c.reasoning += ' Notfall (OP in höchstens 24 Stunden): Der höhere Score gewinnt auch bei einer Differenz von höchstens 5.';
  }
  s.cases.push(c);
}

/** Neue Anfrage speichern und sofort zuteilen. Gibt eine Fehlermeldung zurück oder null. */
export function submitRequest(s: State, hospital: Hospital, i: NewRequestInput, now = new Date()): string | null {
  const pid = i.patientId.trim().toUpperCase();
  if (s.requests.some((r) => r.patientId === pid && r.product === i.product && r.status !== 'storniert')) {
    return `Für ${pid} liegt bereits eine Anfrage für ${i.product} vor. Duplikate werden nicht gespeichert.`;
  }
  const r: BloodRequest = {
    id: crypto.randomUUID(),
    patientId: pid,
    hospital,
    product: i.product,
    group: i.group,
    opAt: new Date(i.opAt).toISOString(),
    symptomText: i.symptomText,
    symptoms: scoreSymptoms(i.symptomText),
    createdAt: now.toISOString(),
    status: 'wartend',
    vetoCount: 0,
  };
  s.requests.push(r);

  const competitor = s.requests
    .filter((x) => x.id !== r.id && x.product === r.product && x.status === 'wartend' && overlaps(r.product, r.group, x.group))
    .sort((x, y) => x.createdAt.localeCompare(y.createdAt))[0];

  if (competitor && bothServable(s.stock, r.product, r.group, competitor.group)) {
    const note = 'Bestand reicht für beide Anfragen (kompatible Blutgruppen): kein Konflikt.';
    allocateDirect(s, competitor, `${reasoningFor(competitor, undefined, now)} ${note}`.trim(), now);
    allocateDirect(s, r, `${reasoningFor(r, undefined, now)} ${note}`.trim(), now);
  } else if (competitor) {
    allocate(s, r, competitor, now);
  } else if (vol(s.stock, r.product, donors(r.product, r.group)) > 0) {
    const note = 'Keine konkurrierende Anfrage, kompatibler Bestand vorhanden: direkte Zuteilung.';
    allocateDirect(s, r, `${reasoningFor(r, undefined, now)} ${note}`.trim(), now);
  }
  return null;
}

/** Zugeteilte Anfrage stornieren: die Einheit geht an den nächsten wartenden Fall oder zurück in den Bestand. */
export function cancelRequest(s: State, id: string, now = new Date()) {
  const r = s.requests.find((x) => x.id === id);
  if (!r || r.status !== 'zugeteilt') return;
  r.status = 'storniert';
  const next = s.requests
    .filter((x) => x.product === r.product && x.group === r.group && x.status === 'wartend')
    .sort((x, y) => x.opAt.localeCompare(y.opAt))[0];
  if (!next) {
    s.stock[r.product][r.group] += 1;
    return;
  }
  // Die freigegebene Einheit wird direkt weitergegeben, nicht erst in den Bestand gebucht.
  next.status = 'zugeteilt';
  next.caseId = nextCaseId(s);
  s.cases.push({
    id: next.caseId,
    product: next.product,
    group: next.group,
    ...side(next),
    receivedAt: now.toISOString(),
    status: 'abgeschlossen',
    winner: next.hospital,
    decidedBy: 'Automatisch',
    kiAusfall: false,
    reasoning: `Freigabe durch Stornierung von ${r.patientId}. Nächster wartender Fall (früherer OP-Termin): ${next.patientId}.`,
    stockDeducted: true,
  });
}

export function vetoAllowed(s: State, r: BloodRequest, now = new Date()) {
  if (r.status !== 'unterlegen' && r.status !== 'neu_bewertet') return { ok: false, why: '' };
  if (new Date(r.opAt) < now) return { ok: false, why: 'OP-Termin vorbei' };
  const c = s.cases.find((x) => x.id === r.caseId);
  if (c?.winner === r.hospital) return { ok: false, why: 'Blut bereits beim eigenen Krankenhaus' };
  if (r.vetoCount >= 2) return { ok: false, why: 'Veto ausgeschöpft' };
  return { ok: true, why: '' };
}

/** Veto gegen eine verlorene Zuteilung. Gibt die Meldung für den Arzt zurück. */
export function veto(s: State, id: string, text: string, now = new Date()): string {
  const r = s.requests.find((x) => x.id === id);
  const c = s.cases.find((x) => x.id === r?.caseId);
  if (!r || !c || !vetoAllowed(s, r, now).ok) return '';
  const w = s.requests.find((x) => x.id === (c.a === r.id ? c.b : c.a));
  if (text.trim()) {
    r.symptomText = text.trim();
    r.symptoms = scoreSymptoms(text);
  }
  r.vetoCount += 1;
  const reasonFor = () => reasoningFor(s.requests.find((x) => x.id === c.a), s.requests.find((x) => x.id === c.b), now);
  const reopen = (reason: string) => {
    c.status = 'offen';
    c.reason = reason;
    delete c.winner;
    delete c.decidedBy;
    c.receivedAt = now.toISOString();
    c.reasoning = reasonFor();
    r.status = 'chefarzt';
    if (w) w.status = 'chefarzt';
  };

  if (r.vetoCount >= 2) {
    reopen('zweites Veto');
    return 'Zweites Veto: Der Fall liegt jetzt beim Chefarzt.';
  }
  const dec = decideConflict(total(r, now), total(w, now), hoursUntil(r.opAt, now), w ? hoursUntil(w.opAt, now) : 999);
  if (dec.kind === 'chefarzt') {
    reopen(dec.reason);
    return 'Neubewertung knapp: Der Fall liegt jetzt beim Chefarzt.';
  }
  if (dec.winner === 'a' && w) {
    r.status = 'zugeteilt';
    w.status = 'unterlegen';
    c.winner = r.hospital;
    c.reasoning = reasonFor();
    return 'Neubewertung: Ihr Fall liegt jetzt vorne und erhält das Blutprodukt.';
  }
  r.status = 'neu_bewertet';
  return 'Neubewertung abgeschlossen: Der andere Fall bleibt vorne.';
}

/** Entscheidung des Chefarztes für einen offenen Fall. */
export function decide(s: State, caseId: string, h: Hospital) {
  const c = s.cases.find((x) => x.id === caseId);
  if (!c || c.status !== 'offen') return;
  const a = s.requests.find((x) => x.id === c.a);
  const b = s.requests.find((x) => x.id === c.b);
  const [w, l] = h === 'A' ? [a, b] : [b, a];
  if (w) w.status = 'zugeteilt';
  if (l) l.status = 'unterlegen';
  c.status = 'abgeschlossen';
  c.winner = h;
  c.decidedBy = 'Chefarzt';
  if (!c.stockDeducted) {
    takeUnit(s.stock, c.product, c.group);
    c.stockDeducted = true;
  }
}
