import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ApiService } from '../core/api';
import { Order } from '../core/models';
import { Head, Loader, State } from '../shared/ui';

const DAYS = 28;
const iso = (date: Date) => date.toLocaleDateString('sv');
const shift = (day: string, count: number) => {
  const date = new Date(day + 'T00:00:00');
  date.setDate(date.getDate() + count);
  return iso(date);
};

@Component({
  selector: 'app-lines', imports: [Head, State, DecimalPipe, DatePipe],
  template: `
    <app-head title="Line schedule" [text]="'Four weeks from ' + (from() | date: 'dd MMM yyyy') + '. Drafts are shown but do not count for the load.'"><button type="button" class="b" (click)="move(-7)">Earlier</button><button type="button" class="b" (click)="today()">Today</button><button type="button" class="b" (click)="move(7)">Later</button></app-head>
    <app-state [loading]="lines.loading()" [error]="lines.error()" [empty]="lines.value()?.length === 0" text="No production line is set up." />
    @if (lines.value()?.length) {
      <div class="sc"><table style="min-width:980px;table-layout:fixed"><thead><tr><th style="width:190px">Line</th><th style="width:110px">Highest load</th>@for (day of days(); track day) { <th style="padding:4px 1px;text-align:center;font-size:12px" [style.color]="weekend(day) ? 'var(--mut)' : null">{{ day | date: 'd' }}<br>{{ day | date: 'EEEEE' }}</th> }</tr></thead><tbody>
        @for (line of lines.value(); track line.name) {
          <tr><td><b>{{ line.name }}</b><br><span class="mu sm">{{ line.capacityPerDay | number }} {{ line.unit }} a day</span></td>
            <td><div class="nx-meter"><i [class.over]="line.peakPercent > 100" [style.width.%]="line.peakPercent"></i></div><span class="sm">{{ line.peakPercent }}%</span></td>
            @for (day of days(); track day) {
              @let orders = on(line.orders, day);
              <td style="padding:2px 1px">@for (order of orders; track order.id) { <button type="button" [title]="order.id + ' ' + order.product + ', ' + order.shift + ', ' + (order.scheduleStatus || order.status)" [attr.aria-label]="order.id + ' ' + order.product" (click)="open(order.id)"
                [style.background]="color(order)" style="display:block;width:100%;height:18px;border:0;margin-bottom:2px"></button> }</td>
            }</tr>
        }
      </tbody></table></div>
      <div class="row mt sm"><span><i style="display:inline-block;width:12px;height:12px;background:#d5dcea"></i> Draft</span><span><i style="display:inline-block;width:12px;height:12px;background:#ffe600"></i> Awaiting approval</span><span><i style="display:inline-block;width:12px;height:12px;background:#00753a"></i> Published</span><span><i style="display:inline-block;width:12px;height:12px;background:#0a1f44"></i> Completed</span><span><i style="display:inline-block;width:12px;height:12px;background:#c01229"></i> Overlap</span></div>
    }`
})
export class Lines {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  readonly from = signal(shift(iso(new Date()), -3));
  readonly days = computed(() => Array.from({ length: DAYS }, (_, index) => shift(this.from(), index)));
  readonly lines = new Loader(() => this.api.lines(this.from(), shift(this.from(), DAYS - 1)));

  constructor() {
    effect(() => {
      this.from();
      void this.lines.load();
    });
  }

  move = (count: number) => this.from.set(shift(this.from(), count));
  today = () => this.from.set(shift(iso(new Date()), -3));
  weekend = (day: string) => [0, 6].includes(new Date(day + 'T00:00:00').getDay());
  on = (orders: Order[], day: string) => orders.filter(order => order.plannedStart! <= day && (order.plannedEnd ?? order.plannedStart!) >= day);
  color = (order: Order) => (order.conflicts.length ? '#c01229' : order.status === 'Draft' || order.status === 'Returned' ? '#d5dcea' : order.scheduleStatus === 'Published' ? '#00753a' : order.status === 'Approved' ? '#0a1f44' : '#ffe600');
  open = (id: string) => this.router.navigate(['/app/records', id]);
}
