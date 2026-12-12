import { Component, computed, input } from '@angular/core';
import { f2, fmt, fmtShort, priority, type BloodRequest } from '../core/priodrop';
import { SymptomList } from './symptom-list';

/** One side of a conflict: urgency score, how it is made up, and the AI's per-symptom scores. */
@Component({
  selector: 'app-hospital-column',
  imports: [SymptomList],
  host: { class: 'card card-hover block p-5' },
  template: `
    <div class="flex items-baseline justify-between">
      <h3 class="font-semibold">{{ label() }}</h3>
      <span class="num text-sm text-subtle">{{ request()?.patientId }}</span>
    </div>
    <div class="mt-1 text-sm text-muted-foreground">
      OP-Termin <span class="num">{{ opAt() }}</span>
    </div>
    <div class="num mt-4 text-5xl font-semibold" [class.text-blood]="lead()">{{ score() }}</div>
    <div class="text-xs text-subtle">Dringlichkeits-Score <span class="num">(0–100)</span></div>
    <div class="mt-3 h-2 rounded-full bg-muted" aria-hidden="true">
      <div class="h-full rounded-full" [class]="lead() ? 'bg-blood' : 'bg-blood/25'" [style.width.%]="barWidth()"></div>
    </div>
    @if (p(); as p) {
      <dl class="mt-4 space-y-1.5 border-t pt-3 text-sm">
        <div class="flex justify-between gap-3">
          <dt class="text-muted-foreground">
            Schwere S (Leitsymptom <span class="num">{{ fmt(p.s1) }}</span> + Bonus <span class="num">{{ f2(p.bonus) }}</span>)
          </dt>
          <dd class="num whitespace-nowrap">{{ f2(p.S) }} · {{ fmt(70 * p.S) }} P.</dd>
        </div>
        <div class="flex justify-between gap-3">
          <dt class="text-muted-foreground">
            OP-Nähe T (in <span class="num">{{ round(p.h) }}</span> h{{ p.h <= 24 ? ', Notfall' : '' }})
          </dt>
          <dd class="num whitespace-nowrap" [class.text-blood]="p.h <= 24">{{ f2(p.T) }} · {{ fmt(30 * p.T) }} P.</dd>
        </div>
      </dl>
    }
    <div class="mt-5">
      <div class="label">Einzelbewertung der KI (1 bis 10)</div>
      @if (request()?.symptoms; as symptoms) {
        <app-symptom-list [symptoms]="symptoms" />
      } @else {
        <p class="text-sm text-subtle">
          Symptome: {{ request()?.symptomText }}<br />
          Ohne Punkte (KI nicht erreichbar).
        </p>
      }
    </div>
  `,
})
export class HospitalColumn {
  readonly label = input.required<string>();
  readonly request = input<BloodRequest>();
  readonly lead = input(false);

  protected readonly p = computed(() => priority(this.request()));
  protected readonly score = computed(() => {
    const p = this.p();
    return p ? fmt(p.P) : '–';
  });
  protected readonly barWidth = computed(() => Math.min(100, this.p()?.P ?? 0));
  protected readonly opAt = computed(() => {
    const r = this.request();
    return r ? fmtShort(r.opAt) : '–';
  });
  protected readonly fmt = fmt;
  protected readonly f2 = f2;
  protected readonly round = Math.round;
}
