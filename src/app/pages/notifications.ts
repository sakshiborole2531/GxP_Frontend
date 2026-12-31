import { DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../core/api';
import { Head, Loader, State, TIME, Ui } from '../shared/ui';

@Component({
  selector: 'app-notifications', imports: [Head, State, DatePipe, RouterLink],
  template: `
    <app-head title="Notifications" [text]="(notices.value()?.unread ?? 0) + ' unread'"><button type="button" class="b" (click)="read()">Mark all as read</button></app-head>
    <app-state [loading]="notices.loading()" [error]="notices.error()" [empty]="notices.value()?.items?.length === 0" text="No message yet." />
    @for (item of notices.value()?.items; track item.id) {
      <div [class]="'note ' + (item.read ? '' : 'y')"><b>{{ item.kind }}</b> <span class="sm">{{ item.at | date: time }}</span><br>{{ item.message }} @if (item.recordId) { <a [routerLink]="['/app/records', item.recordId]">Open {{ item.recordId }}</a> }</div>
    }`
})
export class Notifications {
  private readonly api = inject(ApiService);
  private readonly ui = inject(Ui);
  readonly time = TIME;
  readonly notices = new Loader(() => this.api.notifications());

  constructor() {
    void this.notices.load();
  }

  async read(): Promise<void> {
    try {
      await this.api.markRead();
      await this.notices.load();
    } catch (error) {
      this.ui.fail(error);
    }
  }
}
