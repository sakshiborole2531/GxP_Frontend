import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService } from '../core/api';
import { MasterItem } from '../core/models';
import { SessionStore } from '../core/session';
import { Head, Loader, State, Tag, Ui } from '../shared/ui';

/** Details that forms and rules look up. They are offered also while a list is still empty. */
const DETAILS: Record<string, string[]> = { employee: ['email', 'department', 'designation', 'manager', 'plant'], product: ['unit', 'bs'], line: ['cap', 'unit'], location: ['b', 'fl'] };
const NAMES: Record<string, string> = { manager: 'manager (employee ID)', bs: 'batch size', cap: 'capacity a day', b: 'building', fl: 'floor' };
const NUMBERS = ['bs', 'cap'];

@Component({
  selector: 'app-masters', imports: [Head, State, Tag, ReactiveFormsModule],
  template: `
    <app-head title="Master data" text="The lists that forms use. Entries are made inactive, never deleted." />
    <div class="nx-filter"><select aria-label="Master" (change)="type.set($any($event.target).value)">@for (item of names(); track item[0]) { <option [value]="item[0]" [selected]="item[0] === type()">{{ item[0] }} ({{ item[1] }})</option> }</select>
      <input type="search" placeholder="Search" aria-label="Search entries" (input)="text.set($any($event.target).value)">@if (canEdit) { <button type="button" class="b p" (click)="start(null)">New entry</button> }</div>
    <app-state [loading]="items.loading()" [error]="items.error() || types.error()" [empty]="!!items.value() && !shown().length" text="No entry matches." />
    @if (editing()) {
      <form class="card mb nx-form" [formGroup]="form" (ngSubmit)="save()">
        <label><span class="rq">Code</span><input formControlName="code" maxlength="40"></label><label><span class="rq">Name</span><input formControlName="name" maxlength="200"></label>
        <label><span>Parent code</span><input formControlName="parentCode" maxlength="40"></label><label><span class="rq">Status</span><select formControlName="status"><option>Active</option><option>Inactive</option></select></label>
        @for (key of keys(); track key) { <label><span>{{ labels[key] ?? key }}</span><input [value]="extra()[key] ?? ''" (change)="setExtra(key, $any($event.target).value)"></label> }
        <label class="wide"><span class="rq">Reason</span><input formControlName="reason" maxlength="1000"></label>
        <div class="wide row"><button type="submit" class="b p" [disabled]="form.invalid">Save</button><button type="button" class="b" (click)="editing.set(false)">Cancel</button></div>
      </form>
    }
    @if (shown().length) {
      <div class="sc"><table class="stack"><thead><tr><th>Code</th><th>Name</th><th>Parent</th><th>Details</th><th>Status</th><th></th></tr></thead><tbody>
        @for (item of shown(); track item.id) { <tr><td data-l="Code"><b>{{ item.code }}</b></td><td data-l="Name">{{ item.name }}</td><td data-l="Parent">{{ item.parentCode }}</td><td data-l="Details" class="sm mu">{{ details(item) }}</td><td data-l="Status"><app-tag [value]="item.status" /></td>
          <td>@if (canEdit) { <button type="button" class="b s" (click)="start(item)">Edit</button> }</td></tr> }
      </tbody></table></div>
    }`
})
export class Masters {
  private readonly api = inject(ApiService);
  private readonly ui = inject(Ui);
  readonly canEdit = inject(SessionStore).may('master.edit');
  readonly labels = NAMES;
  readonly type = signal('plant');
  readonly text = signal('');
  readonly editing = signal(false);
  private current: MasterItem | null = null;
  readonly extra = signal<Record<string, unknown>>({});
  readonly types = new Loader(() => this.api.masterTypes());
  readonly items = new Loader(() => this.api.master(this.type()));
  readonly names = computed(() => Object.entries(this.types.value() ?? {}));
  readonly shown = computed(() => (this.items.value() ?? []).filter(item => `${item.code} ${item.name} ${this.details(item)}`.toLowerCase().includes(this.text().toLowerCase())));
  readonly keys = computed(() => [...new Set([...(DETAILS[this.type()] ?? []), ...(this.items.value() ?? []).flatMap(item => Object.entries(item.attributes).filter(([key, value]) => key !== 'id' && typeof value !== 'object').map(([key]) => key))])]);
  readonly form = new FormGroup({
    code: new FormControl('', { nonNullable: true, validators: Validators.required }), name: new FormControl('', { nonNullable: true, validators: Validators.required }), parentCode: new FormControl('', { nonNullable: true }),
    status: new FormControl('Active', { nonNullable: true }), reason: new FormControl('', { nonNullable: true, validators: Validators.required })
  });

  constructor() {
    void this.types.load();
    effect(() => {
      this.type();
      this.editing.set(false);
      this.items.value.set(null);
      void this.items.load();
    });
  }

  details = (item: MasterItem) => Object.entries(item.attributes).filter(([key, value]) => key !== 'id' && value !== '' && typeof value !== 'object').map(([key, value]) => `${key}: ${value}`).join(', ');

  start(item: MasterItem | null): void {
    this.current = item;
    this.extra.set({ ...item?.attributes });
    this.form.reset(item ? { code: item.code, name: item.name, parentCode: item.parentCode, status: item.status } : {});
    if (item) this.form.controls.code.disable();
    else this.form.controls.code.enable();
    this.editing.set(true);
  }

  setExtra(key: string, value: string): void {
    const number = NUMBERS.includes(key) || (this.items.value() ?? []).some(item => typeof item.attributes[key] === 'number');
    this.extra.update(extra => ({ ...extra, [key]: number && value.trim() !== '' && !isNaN(Number(value)) ? Number(value) : value }));
  }

  async save(): Promise<void> {
    const body = { ...this.form.getRawValue(), attributes: this.extra(), version: this.current?.version ?? null };
    try {
      await (this.current ? this.api.updateMaster(this.current.id, body) : this.api.createMaster(this.type(), body));
      this.editing.set(false);
      this.ui.toast('The entry was saved.');
      void this.items.load();
      void this.types.load();
    } catch (error) {
      this.ui.fail(error);
    }
  }
}
