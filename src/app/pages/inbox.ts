import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from '../core/api';
import { Person, Usage } from '../core/models';
import { SessionStore } from '../core/session';
import { DATE, Head, Loader, State, Tag, TIME, Ui } from '../shared/ui';

@Component({
  selector: 'app-inbox', imports: [Head, State, Tag, DatePipe, ReactiveFormsModule],
  template: `
    <app-head title="My inbox" [text]="(pending.value()?.length ?? 0) + ' waiting, ' + late() + ' overdue'" />
    <div class="tabs" role="tablist">@for (name of ['Pending', 'Decided', 'Delegation']; track name) { <button type="button" role="tab" [attr.aria-selected]="tab() === name" [class.on]="tab() === name" (click)="tab.set(name)">{{ name }}</button> }</div>
    @if (tab() !== 'Delegation') {
      @let source = tab() === 'Pending' ? pending : decided;
      <app-state [loading]="source.loading()" [error]="source.error()" [empty]="source.value()?.length === 0" [text]="tab() === 'Pending' ? 'Nothing waits for you.' : 'You have not decided anything yet.'" />
      @if (source.value()?.length) {
        <div class="sc"><table class="stack"><thead><tr><th>Record</th><th>Application</th><th>Subject</th><th>Step</th><th>Initiator</th><th>{{ tab() === 'Pending' ? 'Due' : 'Decided' }}</th><th>Status</th></tr></thead><tbody>
          @for (task of source.value(); track $index) {
            <tr class="lk" tabindex="0" (click)="open(task.recordId)" (keydown.enter)="open(task.recordId)"><td data-l="Record"><b class="nw">{{ task.recordId }}</b></td><td data-l="Application">{{ task.application }}</td><td data-l="Subject">{{ task.subject }}</td>
              <td data-l="Step">{{ task.step }}@if (task.onBehalfOf) { <br><span class="mu sm">for {{ task.onBehalfOf }}</span> }</td><td data-l="Initiator">{{ task.createdBy }}</td><td data-l="Date"><span class="nw">{{ (task.decidedAt ?? task.dueAt) | date: time }}</span></td>
              <td data-l="Status"><app-tag [value]="task.status !== 'Open' ? task.status : overdue(task.dueAt) ? 'Overdue' : 'Pending'" /></td></tr>
          }
        </tbody></table></div>
      }
    } @else {
      <form class="card mb nx-form" [formGroup]="form" (ngSubmit)="delegate()">
        <label><span class="rq">Delegate to</span><select formControlName="to"><option value="">Select</option>@for (person of people(); track person.id) { <option [value]="person.id">{{ person.name }}, {{ person.role }}</option> }</select></label>
        <label><span>Application</span><select formControlName="applicationId"><option value="">All applications</option>@for (app of apps(); track app.applicationId) { <option [value]="app.applicationId">{{ app.name }}</option> }</select></label>
        <label><span class="rq">From</span><input type="date" formControlName="from"></label><label><span class="rq">Until</span><input type="date" formControlName="until"></label>
        <label class="wide"><span class="rq">Reason</span><input formControlName="reason" maxlength="1000"></label>
        <div class="wide"><button type="submit" class="b p" [disabled]="form.invalid">Delegate</button></div>
      </form>
      <app-state [loading]="delegations.loading()" [error]="delegations.error()" [empty]="delegations.value()?.length === 0" text="No delegation yet." />
      @if (delegations.value()?.length) {
        <div class="sc"><table class="stack"><thead><tr><th>From</th><th>To</th><th>Period</th><th>Reason</th><th></th></tr></thead><tbody>
          @for (item of delegations.value(); track item.id) {
            <tr><td data-l="From">{{ item.fromUser }}</td><td data-l="To">{{ item.toUser }}</td><td data-l="Period">{{ item.startsOn | date: day }} to {{ item.endsOn | date: day }}</td><td data-l="Reason">{{ item.reason }}</td>
              <td>@if (item.ended) { <app-tag value="Ended" /> } @else if (item.fromUser === session.user()?.id) { <button type="button" class="b s" (click)="end(item.id)">End now</button> }</td></tr>
          }
        </tbody></table></div>
      }
    }`
})
export class Inbox {
  private readonly api = inject(ApiService);
  private readonly ui = inject(Ui);
  private readonly router = inject(Router);
  readonly session = inject(SessionStore);
  readonly day = DATE;
  readonly time = TIME;
  readonly tab = signal('Pending');
  readonly pending = new Loader(() => this.api.tasks('pending'));
  readonly decided = new Loader(() => this.api.tasks('decided'));
  readonly delegations = new Loader(() => this.api.delegations());
  readonly people = signal<Person[]>([]);
  readonly apps = signal<Usage[]>([]);
  readonly late = computed(() => (this.pending.value() ?? []).filter(task => this.overdue(task.dueAt)).length);
  readonly form = new FormGroup({
    to: new FormControl('', { nonNullable: true, validators: Validators.required }), applicationId: new FormControl('', { nonNullable: true }), from: new FormControl('', { nonNullable: true, validators: Validators.required }),
    until: new FormControl('', { nonNullable: true, validators: Validators.required }), reason: new FormControl('', { nonNullable: true, validators: Validators.required })
  });

  constructor() {
    void this.pending.load();
    void this.decided.load();
    void this.delegations.load();
    this.api.people().then(people => this.people.set(people.filter(person => person.id !== this.session.user()?.id))).catch(error => this.ui.fail(error));
    this.api.applications().then(apps => this.apps.set(apps)).catch(error => this.ui.fail(error));
  }

  overdue = (due: string) => Date.parse(due) < Date.now();
  open = (id: string) => this.router.navigate(['/app/records', id]);

  async delegate(): Promise<void> {
    try {
      await this.api.delegate(this.form.getRawValue());
      this.form.reset();
      this.ui.toast('The delegation was saved.');
      void this.delegations.load();
    } catch (error) {
      this.ui.fail(error);
    }
  }

  async end(id: number): Promise<void> {
    try {
      await this.api.endDelegation(id);
      void this.delegations.load();
    } catch (error) {
      this.ui.fail(error);
    }
  }
}
