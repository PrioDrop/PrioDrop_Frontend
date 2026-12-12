import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PrioStore } from '../../core/prio-store';
import { STATUS_LABEL, fmtTime, type BloodRequest } from '../../core/priodrop';

const DAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

interface DayCell {
  key: string;
  day: number;
  label: string;
  past: boolean;
  today: boolean;
  ops: { r: BloodRequest; time: string; info: string; tone: string }[];
}

/** Month view of the own hospital's operations; a click on a future day starts a new blood request for it. */
@Component({
  selector: 'app-kalender',
  imports: [RouterLink],
  templateUrl: './kalender.html',
})
export class Kalender {
  private readonly store = inject(PrioStore);
  protected readonly user = this.store.user;
  protected readonly days = DAYS;

  private readonly month = signal(firstOfMonth(new Date()));
  protected readonly monthLabel = computed(() =>
    this.month().toLocaleDateString('de-DE', { month: 'long', year: 'numeric' }),
  );

  protected readonly cells = computed<(DayCell | null)[]>(() => {
    const m = this.month();
    const hospital = this.user()?.hospital;
    const mine = this.store.state().requests.filter((r) => r.hospital === hospital && r.status !== 'storniert');
    const today = dayKey(new Date());
    const leading = (m.getDay() + 6) % 7; // Monday first
    const count = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
    const cells: (DayCell | null)[] = Array.from({ length: leading }, () => null);
    for (let i = 1; i <= count; i++) {
      const date = new Date(m.getFullYear(), m.getMonth(), i);
      const key = dayKey(date);
      cells.push({
        key,
        day: i,
        label: date.toLocaleDateString('de-DE'),
        past: key < today,
        today: key === today,
        ops: mine
          .filter((r) => dayKey(new Date(r.opAt)) === key)
          .sort((a, b) => a.opAt.localeCompare(b.opAt))
          .map((r) => ({
            r,
            time: fmtTime(r.opAt),
            info: `${r.product} · ${r.group} · ${STATUS_LABEL[r.status]}`,
            tone:
              r.status === 'zugeteilt'
                ? 'border-ok/30 bg-ok-soft text-ok'
                : r.status === 'unterlegen'
                  ? 'border-blood/30 text-blood'
                  : 'bg-card',
          })),
      });
    }
    while (cells.length % 7) cells.push(null);
    return cells;
  });

  protected shift(by: number) {
    this.month.update((m) => new Date(m.getFullYear(), m.getMonth() + by, 1));
  }
}

function firstOfMonth(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}
