import { Service, computed, signal } from '@angular/core';
import * as prio from './priodrop';
import { ACCOUNTS, type Hospital, type NewRequestInput, type State, type Stock, type User } from './priodrop';

/**
 * In-memory state of the prototype. Each action runs the pure domain function
 * on a copy of the state and then sets the copy, so signals see a new value.
 */
@Service()
export class PrioStore {
  private readonly _state = signal<State>(prio.seed());
  private readonly _user = signal<User | null>(null);

  readonly state = this._state.asReadonly();
  readonly user = this._user.asReadonly();
  readonly openCaseCount = computed(() => this._state().cases.filter((c) => c.status === 'offen').length);

  login(email: string, password: string): User | null {
    const account = ACCOUNTS.find((a) => a.email === email.trim().toLowerCase() && a.password === password);
    if (!account) return null;
    const { password: _password, ...user } = account;
    this._user.set(user);
    return user;
  }

  logout() {
    this._user.set(null);
  }

  submitRequest(input: NewRequestInput): string | null {
    const hospital = this._user()?.hospital ?? 'A';
    return this.apply((s) => prio.submitRequest(s, hospital, input), (err) => err === null);
  }

  cancelRequest(id: string) {
    this.apply((s) => prio.cancelRequest(s, id));
  }

  veto(id: string, text: string): string {
    return this.apply((s) => prio.veto(s, id, text));
  }

  decide(caseId: string, hospital: Hospital) {
    this.apply((s) => prio.decide(s, caseId, hospital));
  }

  saveStock(stock: Stock) {
    this._state.update((s) => ({ ...s, stock: structuredClone(stock) }));
  }

  /** Runs `fn` on a copy of the state; the copy replaces the state unless `keep` says no. */
  private apply<T>(fn: (s: State) => T, keep: (result: T) => boolean = () => true): T {
    const copy = structuredClone(this._state());
    const result = fn(copy);
    if (keep(result)) this._state.set(copy);
    return result;
  }
}
