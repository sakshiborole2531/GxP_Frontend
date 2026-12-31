import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatPaginatorModule } from '@angular/material/paginator';
import { Router, RouterLink } from '@angular/router';
import { ApiService } from '../core/api';
import { Person } from '../core/models';
import { SessionStore } from '../core/session';
import { DATE, Head, Loader, State, Tag, TIME, Ui } from '../shared/ui';

@Component({
  selector: 'app-application', imports: [Head, State, Tag, DatePipe, MatPaginatorModule, RouterLink, ReactiveFormsModule],
  template: `
    <app-state [loading]="detail.loading()" [error]="detail.error()" />
    @if (detail.value(); as app) {
      <app-head [title]="app.application.name" [text]="app.application.description" [crumbs]="[['My applications', '/app/applications']]">
        @for (form of app.forms; track form.layout.id) {
          @if (form.canCreate) { <a class="b" [class.p]="$first" [routerLink]="['new']" [queryParams]="{ form: form.layout.id || null }">New {{ app.forms.length > 1 ? form.layout.name : 'record' }}</a> }
        }
      </app-head>
      @if (app.readOnly) { <div class="note">This application uses a calculation engine that runs in the Studio. Its records can be read here but not changed.</div> }
      <div class="tabs" role="tablist">
        @for (name of tabs(); track name) { <button type="button" role="tab" [attr.aria-selected]="tab() === name" [class.on]="tab() === name" (click)="tab.set(name)">{{ name }}</button> }
      </div>
      @switch (tab()) {
        @case ('Records') {
          <div class="nx-filter">
            <input type="search" placeholder="Search records" aria-label="Search records" [value]="query().q" (change)="filter({ q: $any($event.target).value })">
            <select aria-label="Status" (change)="filter({ status: $any($event.target).value })"><option value="">All statuses</option>
              @for (status of statuses; track status) { <option [value]="status">{{ status }}</option> }
            </select>
            @if (app.forms.length > 1) {
              <select aria-label="Form" (change)="filter({ formId: $any($event.target).value })"><option value="*">All forms</option>@for (form of app.forms; track form.layout.id) { <option [value]="form.layout.id">{{ form.layout.name }}</option> }</select>
            }
            <select aria-label="Sort by" (change)="filter({ sort: $any($event.target).value })"><option value="updated">Newest change first</option><option value="created">Newest first</option><option value="id">Number</option><option value="subject">Subject</option></select>
            @if (app.canExport) { <button type="button" class="b" (click)="export()">Export CSV</button> }
          </div>
          <app-state [loading]="records.loading()" [error]="records.error()" [empty]="records.value()?.total === 0" text="No record matches." />
          @if (records.value(); as page) {
            @if (page.total) {
              <div class="sc"><table class="stack"><thead><tr><th>Record</th>@if (app.forms.length > 1) { <th>Form</th> }<th>Subject</th><th>Initiator</th><th>Department</th><th>Updated</th><th>Waiting for</th><th>Status</th></tr></thead><tbody>
                @for (row of page.items; track row.id) {
                  <tr class="lk" tabindex="0" (click)="open(row.id)" (keydown.enter)="open(row.id)"><td data-l="Record"><b class="nw">{{ row.id }}</b></td>@if (app.forms.length > 1) { <td data-l="Form">{{ row.formName }}</td> }
                    <td data-l="Subject">{{ row.subject }}</td><td data-l="Initiator">{{ row.createdBy }}</td><td data-l="Department">{{ row.department }}</td><td data-l="Updated"><span class="nw">{{ row.updatedAt | date: day }}</span></td>
                    <td data-l="Waiting for">{{ row.waitingFor }}</td><td data-l="Status"><app-tag [value]="row.status" /></td></tr>
                }
              </tbody></table></div>
              <mat-paginator [length]="page.total" [pageIndex]="page.page" [pageSize]="page.size" [pageSizeOptions]="[25, 50, 100]" (page)="turn($event.pageIndex, $event.pageSize)" aria-label="Pages of records" />
            }
          }
        }
        @case ('Versions') {
          <div class="sc"><table class="stack"><thead><tr><th>Version</th><th>Notes</th><th>Released by</th><th>Released</th><th>SHA-256 of the design</th></tr></thead><tbody>
            @for (version of app.versions; track version.version) {
              <tr><td data-l="Version"><b>{{ version.version }}</b> @if (version.version === app.application.liveVersion) { <app-tag value="Live" /> }</td><td data-l="Notes">{{ version.notes }}</td><td data-l="Released by">{{ version.publishedBy }}</td>
                <td data-l="Released"><span class="nw">{{ version.publishedAt | date: time }}</span></td><td data-l="SHA-256"><code>{{ version.hash }}</code></td></tr>
            }
          </tbody></table></div>
        }
        @case ('Access') {
          <p class="mu mb">{{ app.application.grantOnly ? 'Only the people listed here can open this application.' : 'Roles give access. An entry here takes the place of the role for that person.' }}</p>
          <form class="card mb nx-form" [formGroup]="access" (ngSubmit)="give()">
            <label><span class="rq">Person</span><select formControlName="userId"><option value="">Select</option>@for (person of people(); track person.id) { <option [value]="person.id">{{ person.name }}, {{ person.role }}</option> }</select></label>
            <label><span>Form</span><select formControlName="formId"><option value="">Whole application</option>@for (form of app.forms; track form.layout.id) { <option [value]="form.layout.id || 'main'">{{ form.layout.name }}</option> }</select></label>
            <label><span class="rq">Rights</span><select formControlName="rights">@for (set of rights; track set[0]) { <option [value]="set[1]">{{ set[0] }}</option> }</select></label>
            <label><span>Until</span><input type="date" formControlName="expiresOn"></label>
            <label class="wide"><span class="rq">Reason</span><input formControlName="reason" maxlength="1000"></label>
            <div class="wide"><button type="submit" class="b p" [disabled]="access.invalid">Give access</button></div>
          </form>
          <app-state [loading]="grants.loading()" [error]="grants.error()" [empty]="grants.value()?.length === 0" text="No entry yet." />
          @if (grants.value()?.length) {
            <div class="sc"><table class="stack"><thead><tr><th>Person</th><th>Form</th><th>Rights</th><th>Until</th><th>Reason</th><th>Given by</th><th>Status</th><th></th></tr></thead><tbody>
              @for (grant of grants.value(); track grant.id) {
                <tr><td data-l="Person">{{ grant.userId }}</td><td data-l="Form">{{ formName(grant.formId) }}</td><td data-l="Rights">{{ grant.blocked ? 'Blocked' : grant.capabilities.replaceAll(',', ', ') }}</td><td data-l="Until">{{ grant.expiresOn | date: day }}</td>
                  <td data-l="Reason">{{ grant.reason }}</td><td data-l="Given by">{{ grant.grantedBy }}</td><td data-l="Status"><app-tag [value]="grant.status" /></td>
                  <td>@if (grant.status === 'Active') { <button type="button" class="b s t" (click)="revoke(grant.id)">Revoke</button> }</td></tr>
              }
            </tbody></table></div>
          }
        }
        @case ('Status') {
          <div class="card"><p class="mb">The application is <app-tag [value]="app.application.status" />. A deactivated application can be read but not changed. Retired is final.</p>
            <div class="row">@for (status of nextStatus(app.application.status); track status) { <button type="button" class="b" [class.r]="status === 'Retired'" (click)="move(status)">{{ status === 'Released' ? 'Release again' : status === 'Retired' ? 'Retire' : 'Deactivate' }}</button> }</div></div>
        }
      }
    }`
})
export class ApplicationPage {
  private readonly api = inject(ApiService);
  private readonly ui = inject(Ui);
  private readonly router = inject(Router);
  private readonly session = inject(SessionStore);
  readonly id = input.required<string>();

  readonly statuses = ['Draft', 'In progress', 'Returned', 'Approved', 'Rejected', 'Withdrawn'];
  readonly rights: [string, string][] = [['View', 'view'], ['View and create', 'view,create'], ['View and approve', 'view,approve'], ['View, create, approve and export', 'view,create,approve,export'], ['Blocked', '']];
  readonly day = DATE;
  readonly time = TIME;
  readonly tab = signal('Records');
  readonly query = signal({ q: '', status: '', formId: '*', sort: 'updated', page: 0, size: 25 });
  readonly people = signal<Person[]>([]);
  readonly detail = new Loader(() => this.api.application(this.id()));
  readonly records = new Loader(() => {
    const query = this.query();
    return this.api.records({ applicationId: this.id(), ...query, descending: ['updated', 'created'].includes(query.sort) });
  });
  readonly grants = new Loader(() => this.api.grants(this.id()));
  readonly tabs = computed(() => [...(this.detail.value()?.canOpen ? ['Records'] : []), 'Versions', ...(this.session.may('user.manage') ? ['Access'] : []), ...(this.session.may('admin.config') ? ['Status'] : [])]);
  readonly access = new FormGroup({
    userId: new FormControl('', { nonNullable: true, validators: Validators.required }), formId: new FormControl('', { nonNullable: true }), rights: new FormControl('view', { nonNullable: true }),
    expiresOn: new FormControl('', { nonNullable: true }), reason: new FormControl('', { nonNullable: true, validators: Validators.required })
  });

  constructor() {
    effect(() => {
      this.id();
      void this.detail.load().then(detail => detail && !detail.canOpen && this.tab.set(this.session.may('user.manage') ? 'Access' : 'Versions'));
    });
    effect(() => {
      this.query();
      this.id();
      if (this.detail.value()?.canOpen) void this.records.load();
    });
    effect(() => {
      if (this.tab() === 'Access') {
        void this.grants.load();
        this.api.people().then(people => this.people.set(people)).catch(error => this.ui.fail(error));
      }
    });
  }

  filter(change: Partial<{ q: string; status: string; formId: string; sort: string }>): void {
    this.query.update(query => ({ ...query, ...change, page: 0 }));
  }

  turn(page: number, size: number): void {
    this.query.update(query => ({ ...query, page, size }));
  }

  open = (id: string) => this.router.navigate(['/app/records', id]);
  formName = (id: string) => (id ? this.detail.value()?.forms.find(form => (form.layout.id || 'main') === id)?.layout.name ?? id : 'Whole application');
  nextStatus = (status: string) => (status === 'Released' ? ['Deactivated', 'Retired'] : status === 'Deactivated' ? ['Released', 'Retired'] : []);

  export(): void {
    const { q, status, formId } = this.query();
    this.api.download('/records/export', { applicationId: this.id(), formId: formId === '*' ? '' : formId, status, q }).catch(error => this.ui.fail(error));
  }

  async give(): Promise<void> {
    const { rights, expiresOn, ...rest } = this.access.getRawValue();
    try {
      await this.api.grant(this.id(), { ...rest, capabilities: rights ? rights.split(',') : [], blocked: !rights, expiresOn: expiresOn || null });
      this.access.reset();
      this.ui.toast('The access was saved.');
      void this.grants.load();
    } catch (error) {
      this.ui.fail(error);
    }
  }

  async revoke(id: number): Promise<void> {
    if (await this.ui.ask({ title: 'Revoke this access', ok: 'Revoke', tone: 'r', comment: { label: 'Reason', required: true }, run: answer => this.api.revokeGrant(id, answer.comment) })) {
      void this.grants.load();
    }
  }

  async move(status: string): Promise<void> {
    if (await this.ui.ask({ title: `Set the application to ${status.toLowerCase()}`, ok: 'Confirm', tone: status === 'Retired' ? 'r' : 'p', comment: { label: 'Reason', required: true }, run: answer => this.api.setApplicationStatus(this.id(), status, answer.comment) })) {
      void this.detail.load();
    }
  }
}
