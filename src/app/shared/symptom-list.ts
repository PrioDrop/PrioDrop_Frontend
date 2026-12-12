import { Component, input } from '@angular/core';
import { fmt, type Symptom } from '../core/priodrop';

/** AI score per symptom (1 to 10) as a labelled bar. */
@Component({
  selector: 'app-symptom-list',
  template: `
    <ul class="space-y-3">
      @for (s of symptoms(); track $index) {
        <li class="group">
          <div class="flex justify-between text-sm">
            <span class="transition-colors group-hover:text-blood">{{ s.name }}</span>
            <span class="num transition-colors group-hover:text-blood">{{ fmt(s.score) }}</span>
          </div>
          <div class="mt-1 h-1.5 rounded-full bg-muted" aria-hidden="true">
            <div class="h-full rounded-full bg-blood/70 transition-colors group-hover:bg-blood" [style.width.%]="s.score * 10"></div>
          </div>
        </li>
      }
    </ul>
  `,
})
export class SymptomList {
  readonly symptoms = input.required<Symptom[]>();
  protected readonly fmt = fmt;
}
