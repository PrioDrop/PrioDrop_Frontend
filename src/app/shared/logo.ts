import { Component } from '@angular/core';

@Component({
  selector: 'app-logo',
  host: { class: 'flex items-center gap-2 text-xl font-semibold tracking-tight' },
  template: `
    <span class="h-2.5 w-2.5 shrink-0 rounded-full bg-blood" aria-hidden="true"></span>
    <span>Prio<span class="text-blood">Drop</span></span>
  `,
})
export class Logo {}
