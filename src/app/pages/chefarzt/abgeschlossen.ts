import { Component, computed, inject, signal } from '@angular/core';
import { PrioStore } from '../../core/prio-store';
import { fmt, total, type BloodRequest } from '../../core/priodrop';
import { Alert } from '../../shared/alert';
import { SymptomList } from '../../shared/symptom-list';

/** Decided cases with the AI's reasoning, for traceability. */
@Component({
  selector: 'app-abgeschlossen',
  imports: [Alert, SymptomList],
  templateUrl: './abgeschlossen.html',
})
export class Abgeschlossen {
  private readonly store = inject(PrioStore);
  private readonly selectedId = signal<string | null>(null);

  protected readonly done = computed(() =>
    this.store
      .state()
      .cases.filter((c) => c.status === 'abgeschlossen')
      .sort((a, b) => a.receivedAt.localeCompare(b.receivedAt)),
  );

  protected readonly current = computed(() => {
    const done = this.done();
    return done.find((c) => c.id === this.selectedId()) ?? done[0];
  });

  /** Both requests of the selected case that have AI scores, with their urgency score. */
  protected readonly sides = computed(() => {
    const c = this.current();
    const requests = this.store.state().requests;
    return [c?.a, c?.b]
      .map((id) => requests.find((r) => r.id === id))
      .filter((r): r is BloodRequest & { symptoms: NonNullable<BloodRequest['symptoms']> } => !!r?.symptoms)
      .map((r) => {
        const t = total(r);
        return { r, score: t === null ? '–' : fmt(t), won: c?.winner === r.hospital };
      });
  });

  protected select(id: string) {
    this.selectedId.set(id);
  }
}
