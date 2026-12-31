import { DatePipe } from '@angular/common';
import { Component, effect, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatPaginatorModule } from '@angular/material/paginator';
import { firstValueFrom } from 'rxjs';
import { ApiService, problem } from '../core/api';
import { InventoryItem } from '../core/models';
import { SessionStore } from '../core/session';
import { DATE, Head, Loader, State, Tag, Ui } from '../shared/ui';

@Component({
  selector: 'app-inventory-dialog', imports: [MatDialogModule, ReactiveFormsModule],
  template: `
    <h2 mat-dialog-title>{{ data.item ? 'Change ' + data.item.code : 'New item' }}</h2>
    <mat-dialog-content><form class="nx-form" [formGroup]="form" (ngSubmit)="save()">
      <label><span class="rq">Kind</span><select formControlName="kind"><option value="INSTRUMENT">Instrument</option><option value="ASSET">GxP asset</option></select></label>
      <label><span class="rq">Code or tag</span><input formControlName="code" maxlength="40">@if (bad('code'); as text) { <small class="nx-err">{{ text }}</small> }</label>
      <label class="wide"><span class="rq">Name</span><input formControlName="name" maxlength="200">@if (bad('name'); as text) { <small class="nx-err">{{ text }}</small> }</label>
      <label><span>Category or parameter</span><input formControlName="category" maxlength="80"></label>
      <label><span>Plant</span><select formControlName="plant"><option value="">Select</option>@for (plant of data.plants; track plant) { <option>{{ plant }}</option> }</select></label>
      <label><span>Location</span><input formControlName="location" maxlength="200"></label><label><span>Serial number</span><input formControlName="serialNo" maxlength="80"></label>
      <label><span>Responsible person</span><input formControlName="responsible" maxlength="160"></label><label><span>Next calibration or review</span><input type="date" formControlName="nextDue"></label>
      <label class="wide ck"><input type="checkbox" formControlName="gxpCritical">GxP critical</label>
      <label class="wide"><span class="rq">Reason</span><input formControlName="reason" maxlength="1000">@if (bad('reason'); as text) { <small class="nx-err">{{ text }}</small> }</label>
      @if (failure()) { <p class="nx-err wide" role="alert">{{ failure() }}</p> }
      <div class="nx-actions wide"><button type="button" class="b" mat-dialog-close>Cancel</button><button type="submit" class="b p" [disabled]="busy()">Save</button></div>
    </form></mat-dialog-content>`
})
export class InventoryDialog {
  readonly data = inject<{ item: InventoryItem | null; plants: string[] }>(MAT_DIALOG_DATA);
  private readonly dialog = inject(MatDialogRef<InventoryDialog, boolean>);
  private readonly api = inject(ApiService);
  private readonly item = this.data.item;
  private readonly plain = (value: string | null | undefined, required = false) => new FormControl(value ?? '', { nonNullable: true, validators: required ? Validators.required : [] });
  readonly form = new FormGroup({
    kind: new FormControl({ value: this.item?.kind ?? 'INSTRUMENT', disabled: !!this.item }, { nonNullable: true }), code: new FormControl({ value: this.item?.code ?? '', disabled: !!this.item }, { nonNullable: true, validators: Validators.required }),
    name: this.plain(this.item?.name, true), category: this.plain(this.item?.category), plant: this.plain(this.item?.plant), location: this.plain(this.item?.location), serialNo: this.plain(this.item?.serialNo),
    responsible: this.plain(this.item?.responsible), nextDue: this.plain(this.item?.nextDue), gxpCritical: new FormControl(this.item?.gxpCritical ?? true, { nonNullable: true }), reason: this.plain('', true)
  });
  readonly tried = signal(false);
  readonly busy = signal(false);
  readonly failure = signal('');
  readonly errors = signal<Record<string, string>>({});

  bad = (name: 'code' | 'name' | 'reason') => this.errors()[name] ?? (this.tried() && this.form.controls[name].invalid ? 'This is required.' : '');

  async save(): Promise<void> {
    this.tried.set(true);
    if (this.form.invalid) return;
    this.busy.set(true);
    this.failure.set('');
    const value = this.form.getRawValue();
    const body = { ...value, nextDue: value.nextDue || null, version: this.item?.version ?? null };
    try {
      await (this.item ? this.api.updateItem(this.item.id, body) : this.api.createItem(body));
      this.dialog.close(true);
    } catch (error) {
      const { message, fields } = problem(error);
      this.errors.set(fields);
      this.failure.set(message);
    } finally {
      this.busy.set(false);
    }
  }
}

@Component({
  selector: 'app-inventory', imports: [Head, State, Tag, DatePipe, MatPaginatorModule],
  template: `
    <app-head title="Inventory" text="Instruments and GxP assets with their status and next due date.">@if (canEdit) { <button type="button" class="b p" (click)="edit(null)">New item</button> }</app-head>
    <div class="nx-filter"><input type="search" placeholder="Code, name, serial number or place" aria-label="Search inventory" (change)="filter({ q: $any($event.target).value })">
      <select aria-label="Kind" (change)="filter({ kind: $any($event.target).value })"><option value="">All kinds</option><option value="INSTRUMENT">Instruments</option><option value="ASSET">GxP assets</option></select>
      <select aria-label="Status" (change)="filter({ status: $any($event.target).value })"><option value="">All statuses</option>@for (status of ['In use', 'Under calibration', 'Do not use', 'Retired']; track status) { <option>{{ status }}</option> }</select>
      <select aria-label="Plant" (change)="filter({ plant: $any($event.target).value })"><option value="">All plants</option>@for (plant of plants(); track plant) { <option>{{ plant }}</option> }</select>
      <select aria-label="Due" (change)="filter({ dueBy: $any($event.target).value })"><option value="">Any due date</option><option [value]="ahead(0)">Overdue or due today</option><option [value]="ahead(30)">Due in 30 days</option><option [value]="ahead(90)">Due in 90 days</option></select>
      <select aria-label="Sort by" (change)="filter({ sort: $any($event.target).value })"><option value="code">Code</option><option value="name">Name</option><option value="due">Due date</option></select></div>
    <app-state [loading]="items.loading()" [error]="items.error()" [empty]="items.value()?.total === 0" text="No item matches." />
    @if (items.value(); as page) {
      @if (page.total) {
        <div class="sc"><table class="stack"><thead><tr><th>Code</th><th>Name</th><th>Category</th><th>Plant and place</th><th>Next due</th><th>Status</th><th></th></tr></thead><tbody>
          @for (item of page.items; track item.id) {
            <tr><td data-l="Code"><b class="nw">{{ item.code }}</b><br><span class="mu sm">{{ item.kind === 'ASSET' ? 'Asset' : 'Instrument' }}{{ item.gxpCritical ? ', critical' : '' }}</span></td><td data-l="Name">{{ item.name }}</td><td data-l="Category">{{ item.category }}</td>
              <td data-l="Plant and place">{{ item.plant }}<br><span class="mu sm">{{ item.location }}</span></td><td data-l="Next due"><span class="nw" [class.nx-err]="item.nextDue && item.nextDue < ahead(0) && item.status !== 'Retired'">{{ item.nextDue | date: day }}</span></td><td data-l="Status"><app-tag [value]="item.status" /></td>
              <td>@if (canEdit && item.status !== 'Retired') { <div class="row"><button type="button" class="b s" (click)="edit(item)">Edit</button><button type="button" class="b s" (click)="move(item)">Status</button></div> }</td></tr>
          }
        </tbody></table></div>
        <mat-paginator [length]="page.total" [pageIndex]="page.page" [pageSize]="page.size" [pageSizeOptions]="[25, 50, 100]" (page)="turn($event.pageIndex, $event.pageSize)" aria-label="Pages of items" />
      }
    }`
})
export class Inventory {
  private readonly api = inject(ApiService);
  private readonly ui = inject(Ui);
  private readonly dialogs = inject(MatDialog);
  readonly canEdit = inject(SessionStore).may('master.edit');
  readonly day = DATE;
  readonly plants = signal<string[]>([]);
  readonly query = signal({ q: '', kind: '', status: '', plant: '', dueBy: '', sort: 'code', page: 0, size: 25 });
  readonly items = new Loader(() => this.api.inventory(this.query()));

  constructor() {
    this.api.master('plant').then(plants => this.plants.set(plants.filter(item => item.status === 'Active').map(item => item.name))).catch(error => this.ui.fail(error));
    effect(() => {
      this.query();
      void this.items.load();
    });
  }

  ahead = (days: number) => new Date(Date.now() + days * 86_400_000).toLocaleDateString('sv');
  filter = (change: object) => this.query.update(query => ({ ...query, ...change, page: 0 }));
  turn = (page: number, size: number) => this.query.update(query => ({ ...query, page, size }));

  async edit(item: InventoryItem | null): Promise<void> {
    if (await firstValueFrom(this.dialogs.open(InventoryDialog, { data: { item, plants: this.plants() }, width: '680px', maxWidth: '94vw', panelClass: 'nx-dialog' }).afterClosed())) {
      this.ui.toast('The item was saved.');
      await this.items.load();
    }
  }

  async move(item: InventoryItem): Promise<void> {
    try {
      const { item: fresh, next } = await this.api.inventoryItem(item.id);
      if (await this.ui.ask({ title: `Status of ${item.code}`, text: `Now: ${fresh.status}.`, ok: 'Change status', choice: { label: 'New status', options: next.map(status => ({ id: status, name: status })) }, comment: { label: 'Reason', required: true }, run: answer => this.api.moveItem(item.id, answer.choice, fresh.version, answer.comment) })) {
        await this.items.load();
      }
    } catch (error) {
      this.ui.fail(error);
    }
  }
}
