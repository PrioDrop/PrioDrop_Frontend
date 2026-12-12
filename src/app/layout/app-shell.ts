import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { map } from 'rxjs';
import { PrioStore } from '../core/prio-store';
import type { Role } from '../core/priodrop';
import { Logo } from '../shared/logo';

interface NavItem {
  path: string;
  label: string;
  count?: number;
}

/** Sidebar layout for the signed-in area; which links it shows depends on the route's `data.role`. */
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Logo],
  host: { class: 'flex min-h-screen' },
  template: `
    <aside class="sticky top-0 flex h-screen w-[240px] shrink-0 flex-col border-r border-blood-line/60 bg-card p-4">
      <div class="px-2 py-2"><app-logo /></div>
      <nav class="mt-6 flex flex-col gap-1" aria-label="Hauptnavigation">
        @for (n of nav(); track n.path) {
          <a
            class="navlink"
            [routerLink]="n.path"
            routerLinkActive="bg-blood-soft font-medium text-blood"
            ariaCurrentWhenActive="page"
          >
            {{ n.label }}
            @if (n.count !== undefined) {
              <span class="num rounded-md border border-blood-line px-1.5 text-xs text-blood">
                {{ n.count }}<span class="sr-only"> offen</span>
              </span>
            }
          </a>
        }
      </nav>
      @if (store.user(); as user) {
        <div class="mt-auto border-t px-2 pt-4 text-sm">
          <div class="font-medium">{{ user.roleLabel }}</div>
          <div class="text-muted-foreground">{{ user.facility }}</div>
          <div class="mt-1 text-xs text-subtle">{{ user.name }}</div>
          <button type="button" class="btn btn-secondary mt-3 w-full" (click)="logout()">Abmelden</button>
        </div>
      }
    </aside>
    <main class="min-w-0 flex-1 p-8">
      <router-outlet />
    </main>
  `,
})
export class AppShell {
  protected readonly store = inject(PrioStore);
  private readonly router = inject(Router);
  private readonly role = toSignal(inject(ActivatedRoute).data.pipe(map((d) => d['role'] as Role)));

  protected readonly nav = computed<NavItem[]>(() => {
    switch (this.role()) {
      case 'arzt':
        return [
          { path: '/arzt/kalender', label: 'OP-Kalender' },
          { path: '/arzt/neu', label: 'Neue Blutanfrage' },
          { path: '/arzt/anfragen', label: 'Meine Anfragen' },
        ];
      case 'chefarzt':
        return [
          { path: '/chefarzt/offen', label: 'Offene Aufträge', count: this.store.openCaseCount() },
          { path: '/chefarzt/abgeschlossen', label: 'Abgeschlossene Aufträge' },
        ];
      default:
        return [{ path: '/bestand', label: 'Blutbestand' }];
    }
  });

  protected logout() {
    this.store.logout();
    void this.router.navigateByUrl('/');
  }
}
