import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { ApiService, problem } from '../core/api';
import { MasterItem, Order } from '../core/models';

export interface OrderDialogData { order: Order | null; plants: MasterItem[]; products: MasterItem[]; lines: MasterItem[]; shifts: string[] }

const period = (group: AbstractControl): ValidationErrors | null => {
  const { plannedStart, plannedEnd } = group.value as { plannedStart: string; plannedEnd: string };
  return plannedStart && plannedEnd && plannedEnd < plannedStart ? { period: true } : null;
};

@Component({
  selector: 'app-order-dialog', imports: [MatDialogModule, ReactiveFormsModule],
  template: `
    <h2 mat-dialog-title>{{ data.order ? 'Change order ' + data.order.id : 'New order' }}</h2>
    <mat-dialog-content>
      <form class="nx-form" [formGroup]="form" (ngSubmit)="save(false)">
        <label><span class="rq">Plant</span><select formControlName="plant" (change)="form.controls.productionLine.setValue('')"><option value="">Select</option>@for (item of data.plants; track item.id) { <option>{{ item.name }}</option> }</select>@if (bad('plant'); as text) { <small class="nx-err">{{ text }}</small> }</label>
        <label><span class="rq">Production line</span><select formControlName="productionLine"><option value="">Select</option>@for (item of lines(); track item.id) { <option>{{ item.name }}</option> }</select>@if (bad('productionLine'); as text) { <small class="nx-err">{{ text }}</small> }</label>
        <label class="wide"><span class="rq">Product</span><select formControlName="product"><option value="">Select</option>@for (item of data.products; track item.id) { <option>{{ item.name }}</option> }</select>@if (bad('product'); as text) { <small class="nx-err">{{ text }}</small> }</label>
        <label><span class="rq">Sales order</span><input formControlName="salesOrder" maxlength="80">@if (bad('salesOrder'); as text) { <small class="nx-err">{{ text }}</small> }</label>
        <label><span>Process order</span><input formControlName="processOrder" maxlength="80"></label>
        <label><span>Batch number</span><input formControlName="batchNumber" maxlength="80"></label>
        <label><span class="rq">Shift</span><select formControlName="shift"><option value="">Select</option>@for (shift of data.shifts; track shift) { <option>{{ shift }}</option> }</select>@if (bad('shift'); as text) { <small class="nx-err">{{ text }}</small> }</label>
        <label><span class="rq">Planned start</span><input type="date" formControlName="plannedStart">@if (bad('plannedStart'); as text) { <small class="nx-err">{{ text }}</small> }</label>
        <label><span class="rq">Planned end</span><input type="date" formControlName="plannedEnd">@if (bad('plannedEnd'); as text) { <small class="nx-err">{{ text }}</small> } @else if (tried() && form.hasError('period')) { <small class="nx-err">The end is before the start.</small> }</label>
        <label><span class="rq">Planned quantity{{ unit() ? ', ' + unit() : '' }}</span><input type="number" min="0" step="any" formControlName="plannedQuantity">@if (bad('plannedQuantity'); as text) { <small class="nx-err">{{ text }}</small> }</label>
        <div><span class="mu sm">{{ load() }}</span></div>
        @if (data.order?.status === 'Returned') { <label class="wide"><span class="rq">Reason for the change</span><input formControlName="reason" maxlength="1000">@if (errors()['reason']; as text) { <small class="nx-err">{{ text }}</small> }</label> }
        @if (failure()) { <p class="nx-err wide" role="alert">{{ failure() }}</p> }
        <div class="nx-actions wide"><button type="button" class="b" mat-dialog-close>Cancel</button><button type="submit" class="b" [disabled]="busy()">Save draft</button><button type="button" class="b p" [disabled]="busy()" (click)="save(true)">Save and submit</button></div>
      </form>
    </mat-dialog-content>`
})
export class OrderDialog {
  readonly data = inject<OrderDialogData>(MAT_DIALOG_DATA);
  private readonly dialog = inject(MatDialogRef<OrderDialog, string>);
  private readonly api = inject(ApiService);
  private current = this.data.order;

  readonly form = new FormGroup({
    plant: this.text(this.current?.plant), product: this.text(this.current?.product), salesOrder: this.text(this.current?.salesOrder), productionLine: this.text(this.current?.productionLine), shift: this.text(this.current?.shift),
    plannedStart: this.text(this.current?.plannedStart), plannedEnd: this.text(this.current?.plannedEnd), processOrder: new FormControl(this.current?.processOrder ?? '', { nonNullable: true }), batchNumber: new FormControl(this.current?.batchNumber ?? '', { nonNullable: true }),
    plannedQuantity: new FormControl<number | null>(this.current?.plannedQuantity ?? null, [Validators.required, Validators.min(0.000001)]), reason: new FormControl('', { nonNullable: true })
  }, { validators: period });
  private readonly value = toSignal(this.form.valueChanges, { initialValue: this.form.value });
  readonly tried = signal(false);
  readonly busy = signal(false);
  readonly failure = signal('');
  readonly errors = signal<Record<string, string>>({});
  readonly lines = computed(() => {
    const plant = this.data.plants.find(item => item.name === this.value().plant);
    return this.data.lines.filter(item => item.status === 'Active' && item.parentCode === plant?.code);
  });
  readonly unit = computed(() => String(this.data.products.find(item => item.name === this.value().product)?.attributes['unit'] ?? ''));
  readonly load = computed(() => {
    const { productionLine, plannedStart, plannedEnd, plannedQuantity } = this.value();
    const capacity = Number(this.data.lines.find(item => item.name === productionLine)?.attributes['cap']);
    if (!capacity || !plannedStart || !plannedEnd || plannedEnd < plannedStart || !plannedQuantity) return '';
    const days = Math.round((Date.parse(plannedEnd) - Date.parse(plannedStart)) / 86_400_000) + 1;
    return `Needs ${Math.round((plannedQuantity / days / capacity) * 100)}% of the daily capacity of ${capacity.toLocaleString()}.`;
  });

  private text(value: string | null | undefined): FormControl<string> {
    return new FormControl(value ?? '', { nonNullable: true, validators: Validators.required });
  }

  bad(name: keyof typeof this.form.controls): string {
    const control = this.form.controls[name];
    return this.errors()[name] ?? (this.tried() && control.invalid ? (control.hasError('min') ? 'Enter a number above zero.' : 'This is required.') : '');
  }

  async save(submit: boolean): Promise<void> {
    this.tried.set(true);
    this.errors.set({});
    this.failure.set('');
    if (this.form.invalid) return;
    this.busy.set(true);
    try {
      const body = { ...this.form.getRawValue(), version: this.current?.version ?? null };
      this.current = this.current ? await this.api.updateOrder(this.current.id, body) : await this.api.createOrder(body);
      if (submit) this.current = await this.api.submitOrder(this.current.id, this.current.version);
      this.dialog.close(`${this.current.id} was ${submit ? 'submitted for approval' : 'saved'}.`);
    } catch (error) {
      const { message, fields } = problem(error);
      this.errors.set(fields);
      this.failure.set(message + (this.current && !this.data.order ? ` The draft ${this.current.id} was saved.` : ''));
    } finally {
      this.busy.set(false);
    }
  }
}
