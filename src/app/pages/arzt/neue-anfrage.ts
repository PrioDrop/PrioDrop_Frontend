import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { FormField, form, pattern, required } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { PrioStore } from '../../core/prio-store';
import { GROUPS, PRODUCTS, type Group, type Product } from '../../core/priodrop';
import { Alert } from '../../shared/alert';

interface RequestModel {
  patientId: string;
  group: Group | '';
  product: Product | '';
  opAt: string;
  symptomText: string;
}

const STEPS = [
  'Anfrage wird gespeichert',
  'KI bewertet jedes Symptom mit 1 bis 10 Punkten',
  'Bestand reicht: direkte Zuteilung, sonst Vergleich des Dringlichkeits-Scores (Schwere und OP-Nähe, 0 bis 100)',
];

@Component({
  selector: 'app-neue-anfrage',
  imports: [FormField, RouterLink, Alert],
  templateUrl: './neue-anfrage.html',
})
export class NeueAnfrage {
  private readonly store = inject(PrioStore);
  protected readonly user = this.store.user;
  protected readonly groups = GROUPS;
  protected readonly products = PRODUCTS;
  protected readonly steps = STEPS;

  /** Day picked in the calendar (`?datum=YYYY-MM-DD`), bound by the router. */
  readonly datum = input<string>();
  protected readonly datumLabel = computed(() => {
    const d = this.datum();
    return d ? new Date(d).toLocaleDateString('de-DE') : '';
  });

  protected readonly model = linkedSignal<RequestModel>(() => emptyModel(this.datum()));
  protected readonly requestForm = form(this.model, (p) => {
    required(p.patientId);
    pattern(p.patientId, /^P-\d{4}$/i);
    required(p.group);
    required(p.product);
    required(p.opAt);
    required(p.symptomText);
  });

  protected readonly tried = signal(false);
  protected readonly error = signal('');
  protected readonly success = signal('');

  protected submit(event: Event) {
    event.preventDefault();
    this.success.set('');
    this.tried.set(true);
    if (this.requestForm().invalid()) {
      this.error.set('Unvollständige Angaben. Die Anfrage wurde nicht gespeichert.');
      return;
    }
    const m = this.model();
    const err = this.store.submitRequest({
      patientId: m.patientId,
      group: m.group as Group,
      product: m.product as Product,
      opAt: m.opAt,
      symptomText: m.symptomText,
    });
    if (err) {
      this.error.set(err);
      return;
    }
    this.error.set('');
    this.success.set(`Anfrage für ${m.patientId.trim().toUpperCase()} gespeichert und bewertet.`);
    this.tried.set(false);
    this.model.set(emptyModel());
  }

  /** Red outline only after a send attempt, as in the mockup. */
  protected invalid(field: 'patientId' | 'group' | 'product' | 'opAt' | 'symptomText') {
    return this.tried() && this.requestForm[field]().invalid();
  }
}

function emptyModel(datum?: string): RequestModel {
  return { patientId: '', group: '', product: '', opAt: datum ? `${datum}T08:00` : '', symptomText: '' };
}
