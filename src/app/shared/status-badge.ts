import { Component, computed, input } from '@angular/core';
import { STATUS_LABEL, type Status } from '../core/priodrop';

@Component({
  selector: 'app-status-badge',
  template: `<span [class]="classes()">{{ label() }}</span>`,
})
export class StatusBadge {
  readonly status = input.required<Status>();
  protected readonly label = computed(() => STATUS_LABEL[this.status()]);
  protected readonly classes = computed(
    () =>
      'inline-block rounded-md border px-2 py-0.5 text-xs font-medium ' +
      (this.status() === 'zugeteilt' ? 'border-ok/30 bg-ok-soft text-ok' : 'text-muted-foreground'),
  );
}
