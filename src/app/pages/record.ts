import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { ApiService } from '../core/api';
import { AuditEntry, Decision, TaskView } from '../core/models';
import { SessionStore } from '../core/session';
import { DynamicForm } from '../shared/dynamic-form';
import { DATE, Head, Loader, State, Tag, TIME, Ui } from '../shared/ui';

@Component({
  selector: 'app-record', imports: [Head, State, Tag, DatePipe, DynamicForm],
  template: `
    <app-state [loading]="detail.loading()" [error]="detail.error()" />
    @if (detail.value(); as page) {
      <app-head [title]="page.record.id + (page.record.revision > 1 ? ' rev ' + page.record.revision : '')" [text]="page.formName + ' v' + page.record.versionNo + '. Started by ' + page.record.createdBy + ' on ' + (page.record.createdAt | date: day) + '.'"
        [crumbs]="[['My applications', '/app/applications'], ['Records', '/app/applications/' + page.record.applicationId]]">
        <app-tag [value]="page.record.status" />@if (page.record.locked) { <span class="tg k">Locked</span> }
        @if (page.actions.recall) { <button type="button" class="b" (click)="reasoned('recall', 'Recall this record', 'Recall')">Recall</button> }
        @if (page.actions.revise) { <button type="button" class="b" (click)="reasoned('revision', 'Create a new revision', 'Create revision')">Create revision</button> }
        @if (page.actions.withdraw) { <button type="button" class="b t" (click)="reasoned('withdraw', 'Withdraw this record', 'Withdraw')">Withdraw</button> }
        @if (page.record.status === 'Approved' && !page.readOnly) { @for (button of page.layout.buttons; track button.id) { <button type="button" class="b" (click)="flow(button.id, button.name)">{{ button.name }}</button> } }
      </app-head>
      @if (page.readOnly) { <div class="note">This record can be read here but not changed.</div> }
      @if (mine(); as task) {
        <div class="note y"><div class="row" style="flex-wrap:wrap"><span style="flex:1 1 280px"><b>{{ task.name }}</b> waits for you{{ task.onBehalfOf ? ' on behalf of ' + task.onBehalfOf : '' }}. Due {{ task.dueAt | date: time }}.</span>
          <button type="button" class="b g" [disabled]="busy()" (click)="decide(task, 'APPROVE')">Approve</button><button type="button" class="b" [disabled]="busy()" (click)="decide(task, 'RETURN')">Return</button><button type="button" class="b r" [disabled]="busy()" (click)="decide(task, 'REJECT')">Reject</button></div></div>
      }
      <div class="gr gs">
        <div>
          <div class="tabs" role="tablist">@for (name of tabs(); track name) { <button type="button" role="tab" [attr.aria-selected]="tab() === name" [class.on]="tab() === name" (click)="show(name)">{{ name }}</button> }</div>
          <div class="card" [hidden]="tab() !== 'Record'">
            <app-dynamic-form [layout]="page.layout" [initial]="page.form" [applicationId]="page.record.applicationId" [recordId]="page.record.id" [readOnly]="!page.actions.edit && !page.activeStep" (changed)="touched.set(true)" />
            @if (page.actions.edit) {
              <div class="row mt"><span class="sp"></span><button type="button" class="b" [disabled]="busy() || !touched()" (click)="save(false)">Save</button><button type="button" class="b p" [disabled]="busy()" (click)="save(true)">{{ page.record.status === 'Returned' ? 'Submit again' : 'Submit for approval' }}</button></div>
            }
          </div>
          @if (tab() === 'Signatures') {
            <app-state [empty]="!page.signatures.length" text="No signature yet." />
            @for (item of page.signatures; track item.id) {
              <div class="card mb"><b>{{ item.userName }}</b> <app-tag [value]="item.meaning" /><p>{{ item.signedAt | date: 'dd MMM yyyy HH:mm:ss' }}, revision {{ item.revision }}. {{ item.comment }}</p><p class="sm mu">{{ item.id }}. {{ item.valid ? 'The seal is intact.' : 'THE SEAL IS BROKEN. Inform quality assurance.' }}</p></div>
            }
          }
          @if (tab() === 'Audit trail') {
            <div class="sc"><table class="stack"><thead><tr><th>Time</th><th>User</th><th>Event</th><th>Old value</th><th>New value</th><th>Reason</th></tr></thead><tbody>
              @for (entry of trail(); track entry.seq) {
                <tr><td data-l="Time"><span class="nw">{{ entry.atMs | date: 'dd MMM yyyy HH:mm:ss' }}</span></td><td data-l="User">{{ entry.userId }}</td><td data-l="Event">{{ entry.action }}@if (entry.field) { <br><span class="mu">{{ entry.field }}</span> }</td><td data-l="Old value" class="nx-wrap">{{ entry.oldValue }}</td><td data-l="New value" class="nx-wrap">{{ entry.newValue }}</td><td data-l="Reason">{{ entry.reason }}</td></tr>
              }
            </tbody></table></div>
          }
        </div>
        <aside>
          <div class="pl mb"><h2>Workflow</h2>
            @for (task of page.tasks; track task.id) {
              <div [class]="'nx-step ' + style(task)">{{ task.name }}<small>{{ task.status === 'Open' ? task.waitingFor + (task.overdue ? ', overdue' : ', waiting') : task.status === 'Cancelled' ? 'Cancelled' : task.status + ' by ' + task.decidedBy + (task.onBehalfOf ? ' for ' + task.onBehalfOf : '') + ', ' + (task.decidedAt | date: time) }}</small>
                @if (task.status === 'Open' && page.actions.reassign) { <button type="button" class="b s mt" (click)="reassign(task)">Reassign</button> }</div>
            } @empty { <p class="mu">The steps start with the submission: {{ page.layout.steps.join(', ') }}.</p> }
          </div>
          <h2 class="mb">Activity</h2>
          <ul class="nx-trail">@for (line of newest(); track line.id) { <li><b>{{ line.action }}</b><br><span class="mu">{{ line.userId }}, {{ line.at | date: time }}</span>@if (line.comment) { <br>{{ line.comment }} }</li> }</ul>
        </aside>
      </div>
    }`
})
export class RecordPage {
  private readonly api = inject(ApiService);
  private readonly ui = inject(Ui);
  private readonly session = inject(SessionStore);
  readonly id = input.required<string>();
  readonly day = DATE;
  readonly time = TIME;
  readonly tab = signal('Record');
  readonly busy = signal(false);
  readonly touched = signal(false);
  readonly trail = signal<AuditEntry[]>([]);
  private readonly body = viewChild(DynamicForm);
  readonly detail = new Loader(() => this.api.record(this.id()));
  readonly mine = computed(() => this.detail.value()?.tasks.find(task => task.mine) ?? null);
  readonly newest = computed(() => [...(this.detail.value()?.history ?? [])].reverse());
  readonly tabs = computed(() => ['Record', 'Signatures', ...(this.session.may('audit.view') ? ['Audit trail'] : [])]);

  constructor() {
    effect(() => {
      this.id();
      this.tab.set('Record');
      void this.reload();
    });
  }

  private async reload(): Promise<void> {
    this.touched.set(false);
    await this.detail.load();
    if (this.tab() === 'Audit trail') await this.show('Audit trail');
  }

  style = (task: TaskView) => (task.status === 'Open' ? 'now' : task.status === 'Approved' ? 'done' : 'off');

  async show(name: string): Promise<void> {
    this.tab.set(name);
    if (name === 'Audit trail') {
      this.api.recordAudit(this.id()).then(trail => this.trail.set(trail)).catch(error => this.ui.fail(error));
    }
  }

  private async work(done: string, run: () => Promise<unknown>): Promise<void> {
    this.busy.set(true);
    try {
      await run();
      if (done) this.ui.toast(done);
      await this.reload();
    } catch (error) {
      this.body()?.accept(error);
    } finally {
      this.busy.set(false);
    }
  }

  async save(submit: boolean): Promise<void> {
    const page = this.detail.value()!;
    const body = this.body()!;
    if (submit && !(await body.check())) {
      this.ui.toast('Check the marked fields.', true);
      return;
    }
    const run = async (reason: string) => {
      const saved = this.touched() ? await this.api.saveRecord(page.record.id, page.record.version, body.data(), reason) : page.record;
      if (submit) await this.api.submitRecord(page.record.id, saved.version);
    };
    const done = page.record.id + (submit ? ' was submitted.' : ' was saved.');
    if (page.record.status === 'Returned' && this.touched()) {
      if (await this.ui.ask({ title: 'Reason for the change', ok: submit ? 'Save and submit' : 'Save', comment: { label: 'Reason', required: true }, run: answer => run(answer.comment) })) {
        this.ui.toast(done);
      }
      await this.reload();
    } else {
      await this.work(done, () => run(''));
    }
  }

  async decide(task: TaskView, decision: Decision): Promise<void> {
    const page = this.detail.value()!;
    const body = this.body()!;
    if (decision === 'APPROVE' && page.layout.fields.some(field => field.at === task.name) && !(await body.check())) {
      this.tab.set('Record');
      this.ui.toast('Complete the fields for this step first.', true);
      return;
    }
    const label = { APPROVE: 'Approve', RETURN: 'Return for correction', REJECT: 'Reject' }[decision];
    const meaning = { APPROVE: task.meaning, RETURN: 'Returned', REJECT: 'Rejected' }[decision];
    const done = await this.ui.ask({
      title: label, text: `${task.name} for ${page.record.id}, revision ${page.record.revision}.`, ok: task.signature ? 'Sign and ' + label.toLowerCase() : label, tone: decision === 'APPROVE' ? 'g' : decision === 'REJECT' ? 'r' : 'p',
      comment: { label: task.justification ? 'Justification' : decision === 'APPROVE' ? 'Comments' : 'Comments to the initiator', required: decision !== 'APPROVE' || task.justification },
      password: task.signature ? { meaning } : undefined,
      run: answer => this.api.decide(page.record.id, { taskId: task.id, version: page.record.version, decision, comment: answer.comment, password: answer.password, data: body.data() })
    });
    if (done) {
      this.ui.toast(`${page.record.id}: ${meaning.toLowerCase()}.`);
      await this.reload();
    }
  }

  async reasoned(action: 'recall' | 'withdraw' | 'revision', title: string, ok: string): Promise<void> {
    const record = this.detail.value()!.record;
    if (await this.ui.ask({ title, ok, tone: action === 'withdraw' ? 'r' : 'p', comment: { label: 'Reason', required: true }, run: answer => this.api.recordAction(record.id, action, record.version, answer.comment) })) {
      await this.reload();
    }
  }

  async reassign(task: TaskView): Promise<void> {
    const people = (await this.api.people()).filter(person => person.id !== this.detail.value()!.record.createdBy);
    if (await this.ui.ask({ title: 'Reassign ' + task.name, ok: 'Reassign', choice: { label: 'New assignee', options: people.map(person => ({ id: person.id, name: `${person.name}, ${person.role}` })) }, comment: { label: 'Reason', required: true }, run: answer => this.api.reassign(this.id(), task.id, answer.choice, answer.comment) })) {
      await this.reload();
    }
  }

  async flow(id: string, name: string): Promise<void> {
    await this.work('', async () => {
      const { created } = await this.api.runFlow(this.id(), id);
      this.ui.toast(`${name}: ${created} drafts were created.`);
    });
  }
}
