import { Component, computed, inject, signal } from '@angular/core';
import { FormField, form, pattern, required } from '@angular/forms/signals';
import { PrioStore } from '../../core/prio-store';
import { GROUPS, PRODUCTS, type Group, type Product, type Stock } from '../../core/priodrop';
import { Alert } from '../../shared/alert';

type Draft = Record<Product, Record<Group, string>>;

const toDraft = (s: Stock) =>
  Object.fromEntries(PRODUCTS.map((p) => [p, Object.fromEntries(GROUPS.map((g) => [g, String(s[p][g])]))])) as Draft;
const toStock = (d: Draft) =>
  Object.fromEntries(PRODUCTS.map((p) => [p, Object.fromEntries(GROUPS.map((g) => [g, Number(d[p][g].trim())]))])) as Stock;

/** Blood stock per product and group, maintained by the blood donation centre's staff. */
@Component({
  selector: 'app-bestand',
  imports: [FormField, Alert],
  templateUrl: './bestand.html',
})
export class Bestand {
  private readonly store = inject(PrioStore);
  protected readonly groups = GROUPS;
  protected readonly products = PRODUCTS;

  protected readonly draft = signal<Draft>(toDraft(this.store.state().stock));
  protected readonly stockForm = form(this.draft, (path) => {
    for (const p of PRODUCTS) {
      for (const g of GROUPS) {
        required(path[p][g]);
        // Whole, non-negative units only
        pattern(path[p][g], /^\s*\d+\s*$/);
      }
    }
  });

  protected readonly tried = signal(false);
  protected readonly saved = signal(false);
  protected readonly invalid = computed(() => this.stockForm().invalid());

  protected readonly reserved = computed(() =>
    this.store
      .state()
      .cases.filter((c) => c.status === 'offen' && !c.stockDeducted)
      .map((c) => ({ id: c.id, label: `${c.product.slice(0, 4)}. ${c.group}`, title: `${c.product} ${c.group}` })),
  );

  protected cellInvalid(p: Product, g: Group) {
    return this.tried() && this.stockForm[p][g]().invalid();
  }

  protected save(event: Event) {
    event.preventDefault();
    this.tried.set(true);
    this.saved.set(false);
    if (this.invalid()) return;
    this.store.saveStock(toStock(this.draft()));
    this.saved.set(true);
  }
}
