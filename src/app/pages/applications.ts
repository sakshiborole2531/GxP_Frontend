import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../core/api';
import { Head, Loader, State, Tag } from '../shared/ui';

@Component({
  selector: 'app-applications', imports: [Head, State, Tag, RouterLink],
  template: `
    <app-head title="My applications" text="Open an application to enter a record. All of them run on the same form, workflow, signature and audit services." />
    <app-state [loading]="apps.loading()" [error]="apps.error()" [empty]="apps.value()?.length === 0" text="No application is assigned to your role." />
    <div class="mk">
      @for (app of apps.value(); track app.applicationId) {
        <div class="card"><div class="row"><app-tag [value]="app.status" /><span class="mu sm">v{{ app.version }}</span>@if (app.readOnly) { <span class="tg">Read only here</span> }</div>
          <h2>{{ app.name }}</h2><p>{{ app.description }}</p><p class="sm">{{ app.canOpen ? app.records + ' records, ' + app.inProgress + ' in progress' : 'You have no access to its records.' }}</p>
          <div class="row"><a class="b s p" [routerLink]="[app.applicationId]">{{ app.canOpen ? 'Open' : 'Manage' }}</a>@if (app.canCreate) { <a class="b s" [routerLink]="[app.applicationId, 'new']">New record</a> }</div></div>
      }
    </div>`
})
export class Applications {
  private readonly api = inject(ApiService);
  readonly apps = new Loader(() => this.api.applications());

  constructor() {
    void this.apps.load();
  }
}
