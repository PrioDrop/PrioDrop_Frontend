import { Component, computed, inject, signal } from '@angular/core';
import { PrioStore } from '../../core/prio-store';
import { fmtTime, total, type Hospital } from '../../core/priodrop';
import { Alert } from '../../shared/alert';
import { HospitalColumn } from '../../shared/hospital-column';

/** Close cases handed to the chief physician: compare both hospitals and allocate. */
@Component({
  selector: 'app-offen',
  imports: [Alert, HospitalColumn],
  templateUrl: './offen.html',
})
export class Offen {
  private readonly store = inject(PrioStore);
  protected readonly message = signal('');
  private readonly selectedId = signal<string | null>(null);

  protected readonly open = computed(() =>
    this.store
      .state()
      .cases.filter((c) => c.status === 'offen')
      .sort((a, b) => a.receivedAt.localeCompare(b.receivedAt))
      .map((c) => ({ ...c, time: fmtTime(c.receivedAt) })),
  );

  /** Selected case, or the oldest one. */
  protected readonly current = computed(() => {
    const open = this.open();
    return open.find((c) => c.id === this.selectedId()) ?? open[0];
  });

  protected readonly pair = computed(() => {
    const c = this.current();
    const requests = this.store.state().requests;
    const a = requests.find((r) => r.id === c?.a);
    const b = requests.find((r) => r.id === c?.b);
    const ta = total(a);
    const tb = total(b);
    return { a, b, leadA: ta !== null && tb !== null && ta > tb, leadB: ta !== null && tb !== null && tb > ta };
  });

  protected select(id: string) {
    this.selectedId.set(id);
  }

  protected allocate(h: Hospital) {
    const c = this.current();
    if (!c) return;
    this.store.decide(c.id, h);
    this.message.set(`Fall ${c.id}: Krankenhaus ${h} zugeteilt. Der Bestand wurde reduziert.`);
    this.selectedId.set(null);
  }
}
