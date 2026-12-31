import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, effect, inject, signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../core/api';
import { Order } from '../core/models';
import { SessionStore } from '../core/session';
import { DATE, Head, Loader, State, Tag, Ui } from '../shared/ui';
import { OrderDialog, OrderDialogData } from './order-dialog';

@Component({
  selector: 'app-orders', imports: [Head, State, Tag, DatePipe, DecimalPipe],
  template: `
    <app-head title="Orders" text="Production orders with their allocation to a line. Each order is a record of the Production Schedule application.">@if (context.value()?.canCreate) { <button type="button" class="b p" (click)="edit(null)">New order</button> }</app-head>
    <div class="nx-filter"><input type="search" placeholder="Search orders" aria-label="Search orders" (change)="query.set({ q: $any($event.target).value, status: query().status })">
      <select aria-label="Status" (change)="query.set({ q: query().q, status: $any($event.target).value })"><option value="">All statuses</option>@for (status of ['Draft', 'In progress', 'Returned', 'Approved', 'Rejected', 'Withdrawn']; track status) { <option>{{ status }}</option> }</select></div>
    <app-state [loading]="orders.loading()" [error]="orders.error()" [empty]="orders.value()?.length === 0" text="No order matches." />
    @if (orders.value()?.length) {
      <div class="sc"><table class="stack"><thead><tr><th>Order</th><th>Product</th><th>Line</th><th>Planned</th><th>Quantity</th><th>Load</th><th>Planning status</th><th></th></tr></thead><tbody>
        @for (order of orders.value(); track order.id) {
          <tr><td data-l="Order"><button type="button" class="b s t" (click)="open(order.id)">{{ order.id }}</button></td><td data-l="Product">{{ order.product }}<br><span class="mu sm">Sales order {{ order.salesOrder }}{{ order.batchNumber ? ', batch ' + order.batchNumber : '' }}</span></td>
            <td data-l="Line">{{ order.productionLine }}<br><span class="mu sm">{{ order.shift }}</span></td><td data-l="Planned"><span class="nw">{{ order.plannedStart | date: day }}</span><br><span class="nw mu sm">to {{ order.plannedEnd | date: day }}</span></td>
            <td data-l="Quantity" class="nx-right">{{ order.plannedQuantity | number }} {{ order.unit }}@if (order.actualQuantity !== null) { <br><span class="mu sm">actual {{ order.actualQuantity | number }}</span> }</td>
            <td data-l="Load" class="nx-right"><span [class.nx-err]="(order.capacityPercent ?? 0) > 100">{{ order.capacityPercent === null ? '' : order.capacityPercent + '%' }}</span></td>
            <td data-l="Planning status"><app-tag [value]="order.scheduleStatus || order.status" />@if (order.conflicts.length) { <br><small class="nx-err">Overlaps {{ order.conflicts.join(', ') }}</small> }</td>
            <td>@if (['Draft', 'Returned'].includes(order.status) && order.createdBy === session.user()?.id) { <div class="row"><button type="button" class="b s" (click)="edit(order)">Edit</button><button type="button" class="b s t" (click)="withdraw(order)">Withdraw</button></div> }</td></tr>
        }
      </tbody></table></div>
    }`
})
export class Orders {
  private readonly api = inject(ApiService);
  private readonly ui = inject(Ui);
  private readonly router = inject(Router);
  private readonly dialogs = inject(MatDialog);
  readonly session = inject(SessionStore);
  readonly day = DATE;
  readonly query = signal({ q: '', status: '' });
  readonly orders = new Loader(() => this.api.orders(this.query()));
  readonly context = new Loader(async () => {
    const { id } = await this.api.orderApplication();
    const form = (await this.api.application(id)).forms.find(item => item.layout.id === '')!;
    return { canCreate: form.canCreate, shifts: form.layout.fields.find(field => field.k === 'shift')?.opts ?? [] };
  });

  constructor() {
    void this.context.load();
    effect(() => {
      this.query();
      void this.orders.load();
    });
  }

  open = (id: string) => this.router.navigate(['/app/records', id]);

  async edit(order: Order | null): Promise<void> {
    try {
      const [plants, products, lines] = await Promise.all(['plant', 'product', 'line'].map(type => this.api.master(type)));
      const active = (list: typeof plants) => list.filter(item => item.status === 'Active');
      const data: OrderDialogData = { order, plants: active(plants), products: active(products), lines, shifts: this.context.value()?.shifts ?? [] };
      const message = await firstValueFrom(this.dialogs.open<OrderDialog, OrderDialogData, string>(OrderDialog, { data, width: '680px', maxWidth: '94vw', panelClass: 'nx-dialog' }).afterClosed());
      if (message) this.ui.toast(message);
      await this.orders.load();
    } catch (error) {
      this.ui.fail(error);
    }
  }

  async withdraw(order: Order): Promise<void> {
    if (await this.ui.ask({ title: 'Withdraw ' + order.id, text: 'The order stays in the list with the status Withdrawn.', ok: 'Withdraw', tone: 'r', comment: { label: 'Reason', required: true }, run: answer => this.api.withdrawOrder(order.id, order.version, answer.comment) })) {
      await this.orders.load();
    }
  }
}
