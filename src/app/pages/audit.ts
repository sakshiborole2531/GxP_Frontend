import { DatePipe } from '@angular/common';
import { Component, effect, inject, signal } from '@angular/core';
import { MatPaginatorModule } from '@angular/material/paginator';
import { ApiService } from '../core/api';
import { Usage } from '../core/models';
import { SessionStore } from '../core/session';
import { Head, Loader, State, Ui } from '../shared/ui';

@Component({
  selector: 'app-audit', imports: [Head, State, DatePipe, MatPaginatorModule],
  template: `
    <app-head title="Audit trail" text="Each event holds the hash of the one before it, so a change or a gap is detected."><button type="button" class="b p" [disabled]="busy()" (click)="verify()">Verify the chain</button>@if (canExport) { <button type="button" class="b" (click)="export()">Export CSV</button> }</app-head>
    @if (result()) { <div class="note" [class.y]="!intact()" role="status">{{ result() }}</div> }
    <div class="nx-filter"><input type="search" placeholder="Reference, event, field or value" aria-label="Search the audit trail" (change)="filter({ q: $any($event.target).value })">
      <select aria-label="Event" (change)="filter({ action: $any($event.target).value })"><option value="">All events</option>@for (action of actions(); track action) { <option>{{ action }}</option> }</select>
      <select aria-label="Application" (change)="filter({ applicationId: $any($event.target).value })"><option value="">All applications</option>@for (app of apps(); track app.applicationId) { <option [value]="app.applicationId">{{ app.name }}</option> }</select>
      <input type="text" placeholder="User ID" aria-label="User ID" style="max-width:150px" (change)="filter({ user: $any($event.target).value.trim() })">
      <label>From <input type="date" (change)="filter({ from: $any($event.target).value })"></label><label>To <input type="date" (change)="filter({ to: $any($event.target).value })"></label></div>
    <app-state [loading]="entries.loading()" [error]="entries.error()" [empty]="entries.value()?.total === 0" text="No event matches." />
    @if (entries.value(); as page) {
      @if (page.total) {
        <div class="sc"><table class="stack"><thead><tr><th>No.</th><th>Time</th><th>User</th><th>Event</th><th>Reference</th><th>Old value</th><th>New value</th><th>Reason</th></tr></thead><tbody>
          @for (entry of page.items; track entry.seq) { <tr><td data-l="No.">{{ entry.seq }}</td><td data-l="Time"><span class="nw">{{ entry.atMs | date: 'dd MMM yyyy HH:mm:ss' }}</span></td><td data-l="User">{{ entry.userId }}</td><td data-l="Event">{{ entry.action }}@if (entry.field) { <br><span class="mu sm">{{ entry.field }}</span> }</td><td data-l="Reference" class="nx-wrap">{{ entry.reference }}</td>
            <td data-l="Old value" class="nx-wrap">{{ entry.oldValue }}</td><td data-l="New value" class="nx-wrap">{{ entry.newValue }}</td><td data-l="Reason" class="nx-wrap">{{ entry.reason }}</td></tr> }
        </tbody></table></div>
        <mat-paginator [length]="page.total" [pageIndex]="page.page" [pageSize]="page.size" [pageSizeOptions]="[50, 100, 200]" (page)="turn($event.pageIndex, $event.pageSize)" aria-label="Pages of events" />
      }
    }`
})
export class Audit {
  private readonly api = inject(ApiService);
  private readonly ui = inject(Ui);
  readonly canExport = inject(SessionStore).may('export');
  readonly query = signal({ q: '', action: '', applicationId: '', user: '', from: '', to: '', page: 0, size: 50 });
  readonly entries = new Loader(() => this.api.audit(this.query()));
  readonly actions = signal<string[]>([]);
  readonly apps = signal<Usage[]>([]);
  readonly busy = signal(false);
  readonly result = signal('');
  readonly intact = signal(true);

  constructor() {
    this.api.auditActions().then(actions => this.actions.set(actions)).catch(error => this.ui.fail(error));
    this.api.applications().then(apps => this.apps.set(apps)).catch(error => this.ui.fail(error));
    effect(() => {
      this.query();
      void this.entries.load();
    });
  }

  filter = (change: object) => this.query.update(query => ({ ...query, ...change, page: 0 }));
  turn = (page: number, size: number) => this.query.update(query => ({ ...query, page, size }));

  async verify(): Promise<void> {
    this.busy.set(true);
    try {
      const check = await this.api.verifyAudit();
      this.intact.set(check.valid);
      this.result.set(check.valid ? `All ${check.entries.toLocaleString()} events are intact.` : `The chain is broken at event ${check.brokenAt}. Inform quality assurance.`);
      await this.entries.load();
    } catch (error) {
      this.ui.fail(error);
    } finally {
      this.busy.set(false);
    }
  }

  export(): void {
    const { q, action, applicationId, user, from, to } = this.query();
    this.api.download('/audit/export', { q, action, applicationId, user, ...(from ? { from } : {}), ...(to ? { to } : {}) }).catch(error => this.ui.fail(error));
  }
}
