import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';
import { PrioStore } from './core/prio-store';

describe('App routing', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter(routes, withComponentInputBinding())] });
  });

  it('zeigt die Anmeldung auf /', async () => {
    const harness = await RouterTestingHarness.create('/');
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain('Anmelden');
  });

  it('leitet ohne Anmeldung auf die Anmeldung um', async () => {
    const harness = await RouterTestingHarness.create('/chefarzt/offen');
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain('Anmelden');
  });

  it('leitet eine fremde Rolle auf die eigene Startseite um', async () => {
    TestBed.inject(PrioStore).login('personal@blutspende.de', 'demo1234');
    const harness = await RouterTestingHarness.create('/chefarzt/offen');
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain('Blutbestand');
  });

  it('zeigt dem Chefarzt die offenen Aufträge', async () => {
    TestBed.inject(PrioStore).login('chefarzt@blutspende.de', 'demo1234');
    const harness = await RouterTestingHarness.create('/chefarzt/offen');
    const el = harness.routeNativeElement!;
    expect(el.querySelector('h1')?.textContent).toContain('Offene Aufträge');
    expect(el.textContent).toContain('Fall 0412');
  });

  it('lehnt ein falsches Passwort ab', () => {
    expect(TestBed.inject(PrioStore).login('chefarzt@blutspende.de', 'falsch')).toBeNull();
  });
});
