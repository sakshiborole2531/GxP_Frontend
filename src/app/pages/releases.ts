import { DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { ApiService } from '../core/api';
import { Candidate, Release } from '../core/models';
import { SessionStore } from '../core/session';
import { Head, Loader, State, Tag, TIME, Ui } from '../shared/ui';

@Component({
  selector: 'app-releases', imports: [Head, State, Tag, DatePipe],
  template: `
    <app-head title="Releases" text="A design becomes live when a second person approves it with an electronic signature." />
    <h2 class="mb">Designs in my workspace</h2>
    <app-state [loading]="designs.loading()" [error]="designs.error()" [empty]="designs.value()?.length === 0" text="Your workspace is not saved yet. Open the Studio and change a design first." />
    @if (designs.value()?.length) {
      <div class="sc mb"><table class="stack"><thead><tr><th>Application</th><th>Released in the Studio</th><th>Live version</th><th>State</th><th></th></tr></thead><tbody>
        @for (item of designs.value(); track item.key) { <tr><td data-l="Application"><b>{{ item.name }}</b><br><span class="mu sm">{{ item.code }}</span></td><td data-l="Released in the Studio">{{ item.version || 'No' }}</td><td data-l="Live version">{{ item.liveVersion || 'None' }}</td>
          <td data-l="State"><app-tag [value]="item.state" />@for (text of item.problems; track text) { <small class="nx-err">{{ text }}</small> }</td><td>@if (item.state === 'Ready' && !item.problems.length && session.may('app.publish')) { <button type="button" class="b s p" (click)="request(item)">Request release</button> }</td></tr> }
      </tbody></table></div>
    }
    <h2 class="mb">Requests</h2>
    <app-state [loading]="releases.loading()" [error]="releases.error()" [empty]="releases.value()?.length === 0" text="No release was requested yet." />
    @for (item of releases.value(); track item.id) {
      <div class="card mb"><div class="row"><b>{{ item.name }} {{ item.version }}</b><app-tag [value]="item.status" /></div><p>{{ item.notes }}</p>
        <p class="sm mu">Requested by {{ item.requestedBy }}, {{ item.requestedAt | date: time }}.@if (item.decidedBy) { {{ item.status }} by {{ item.decidedBy }}, {{ item.decidedAt | date: time }}. {{ item.comment }} }</p><p class="sm"><code>SHA-256 {{ item.hash }}</code></p>
        @if (item.status === 'Pending' && session.may('val.approve') && item.requestedBy !== session.user()?.id) { <div class="row mt"><button type="button" class="b g" (click)="decide(item, true)">Approve release</button><button type="button" class="b r" (click)="decide(item, false)">Reject</button></div> }</div>
    }`
})
export class Releases {
  private readonly api = inject(ApiService);
  private readonly ui = inject(Ui);
  readonly session = inject(SessionStore);
  readonly time = TIME;
  readonly designs = new Loader(() => this.api.candidates());
  readonly releases = new Loader(() => this.api.releases());

  constructor() {
    this.load();
  }

  private load(): void {
    void this.designs.load();
    void this.releases.load();
  }

  async request(item: Candidate): Promise<void> {
    if (await this.ui.ask({ title: `Request the release of ${item.name} ${item.version}`, ok: 'Request release', comment: { label: 'What is new and why', required: true }, run: answer => this.api.requestRelease(item.key, answer.comment) })) {
      this.load();
    }
  }

  async decide(item: Release, approve: boolean): Promise<void> {
    const done = await this.ui.ask({
      title: `${approve ? 'Approve' : 'Reject'} ${item.name} ${item.version}`, text: `The signature covers the design with SHA-256 ${item.hash}.`, ok: approve ? 'Sign and release' : 'Sign and reject', tone: approve ? 'g' : 'r', comment: { label: 'Comments', required: !approve },
      password: { meaning: approve ? 'Approved' : 'Rejected' }, run: answer => this.api.decideRelease(item.id, { approve, comment: answer.comment, version: item.rowVersion, password: answer.password })
    });
    if (done) {
      this.ui.toast(approve ? `${item.name} ${item.version} is live.` : 'The release was rejected.');
      this.load();
    }
  }
}
