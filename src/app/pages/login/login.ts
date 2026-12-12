import { Component, inject, signal } from '@angular/core';
import { FormField, form } from '@angular/forms/signals';
import { Router } from '@angular/router';
import { PrioStore } from '../../core/prio-store';
import { ACCOUNTS, homeFor, type User } from '../../core/priodrop';
import { Alert } from '../../shared/alert';
import { Logo } from '../../shared/logo';

const accountLabel = (a: User) =>
  a.role === 'arzt' ? `Arzt ${a.facility}` : a.role === 'personal' ? 'Personal Blutspendeeinrichtung' : 'Chefarzt';

@Component({
  selector: 'app-login',
  imports: [FormField, Alert, Logo],
  templateUrl: './login.html',
})
export class Login {
  private readonly store = inject(PrioStore);
  private readonly router = inject(Router);

  protected readonly model = signal({ email: '', password: '' });
  protected readonly loginForm = form(this.model);
  protected readonly error = signal('');
  protected readonly accounts = ACCOUNTS.map((a) => ({ ...a, label: accountLabel(a) }));

  protected submit(event: Event) {
    event.preventDefault();
    const { email, password } = this.model();
    const user = this.store.login(email, password);
    if (!user) {
      this.error.set('E-Mail-Adresse oder Passwort ist falsch.');
      return;
    }
    void this.router.navigateByUrl(homeFor(user.role));
  }

  protected useAccount(email: string, password: string) {
    this.model.set({ email, password });
    this.error.set('');
  }
}
