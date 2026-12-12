import { Component, computed, input } from '@angular/core';

const TONES = {
  error: 'border-blood/30 bg-blood-soft text-blood',
  ok: 'border-ok/30 bg-ok-soft text-ok',
  info: 'bg-muted text-muted-foreground',
} as const;

/** Message box. Errors are announced at once (role="alert"), the other tones politely (role="status"). */
@Component({
  selector: 'app-alert',
  host: {
    '[attr.role]': "tone() === 'error' ? 'alert' : 'status'",
    '[class]': 'classes()',
  },
  template: `<ng-content />`,
})
export class Alert {
  readonly tone = input<keyof typeof TONES>('error');
  protected readonly classes = computed(() => `block rounded-lg border px-4 py-3 text-sm ${TONES[this.tone()]}`);
}
