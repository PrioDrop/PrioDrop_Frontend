import { Component, type ElementRef, Injector, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { FormField, form } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { PrioStore } from '../../core/prio-store';
import { fmtDate, vetoAllowed, type BloodRequest } from '../../core/priodrop';
import { Alert } from '../../shared/alert';
import { StatusBadge } from '../../shared/status-badge';

/** The own hospital's requests, with cancel (for allocated ones) and veto (for lost ones). */
@Component({
  selector: 'app-anfragen',
  imports: [FormField, RouterLink, Alert, StatusBadge],
  templateUrl: './anfragen.html',
})
export class Anfragen {
  private readonly store = inject(PrioStore);
  private readonly injector = inject(Injector);
  protected readonly user = this.store.user;
  protected readonly message = signal('');

  protected readonly rows = computed(() => {
    const state = this.store.state();
    const hospital = this.user()?.hospital ?? 'A';
    return state.requests
      .filter((r) => r.hospital === hospital)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.opAt.localeCompare(b.opAt))
      .map((r) => ({ r, opAt: fmtDate(r.opAt), veto: vetoAllowed(state, r) }));
  });

  /* ---------- Stornieren ---------- */
  private readonly cancelDialog = viewChild.required<ElementRef<HTMLDialogElement>>('cancelDialog');
  private readonly cancelId = signal<string | null>(null);
  protected readonly toCancel = computed(() => this.find(this.cancelId()));

  protected askCancel(id: string) {
    this.cancelId.set(id);
    this.cancelDialog().nativeElement.showModal();
  }

  protected confirmCancel() {
    const r = this.toCancel();
    if (r) {
      this.store.cancelRequest(r.id);
      this.message.set(`${r.patientId} storniert. Das Blut wurde freigegeben und dem nächsten Fall zugeteilt.`);
    }
    this.cancelDialog().nativeElement.close();
  }

  protected closeCancel() {
    this.cancelDialog().nativeElement.close();
  }

  /* ---------- Veto ---------- */
  private readonly vetoId = signal<string | null>(null);
  protected readonly vetoRequest = computed(() => this.find(this.vetoId()));
  protected readonly vetoModel = signal({ symptomText: '' });
  protected readonly vetoForm = form(this.vetoModel);
  private readonly vetoText = viewChild<ElementRef<HTMLTextAreaElement>>('vetoText');

  protected openVeto(r: BloodRequest) {
    this.vetoId.set(r.id);
    this.vetoModel.set({ symptomText: r.symptomText });
    // Move focus into the panel once it has rendered.
    afterNextRender(() => this.vetoText()?.nativeElement.focus(), { injector: this.injector });
  }

  protected submitVeto(event: Event) {
    event.preventDefault();
    const r = this.vetoRequest();
    if (!r) return;
    this.message.set(this.store.veto(r.id, this.vetoModel().symptomText));
    this.vetoId.set(null);
  }

  protected closeVeto() {
    this.vetoId.set(null);
  }

  private find(id: string | null) {
    return id ? this.store.state().requests.find((r) => r.id === id) : undefined;
  }
}
