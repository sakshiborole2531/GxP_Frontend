import { Component, computed, ElementRef, inject, input, linkedSignal, output, signal } from '@angular/core';
import { ApiService, problem } from '../core/api';
import { Column, Data, Field, FormView, Layout } from '../core/models';
import { Ui } from './ui';

interface FormPage { title: string; fields: Field[] }

const LAYOUT = ['accordion', 'cardx', 'groupbox', 'section'];
const HIDDEN = ['datagrid', 'mtable', 'tree', 'kpi', 'chart', 'gauge', 'pivot', 'menu', 'crumbs', 'navtabs', 'action', 'search', 'filter', 'modalx', 'accview', 'apprlog'];
const WAIT = 450;

/** Draws any form of the designer. The server decides visibility, calculations, choices and errors; this component shows them. */
@Component({
  selector: 'app-dynamic-form',
  template: `
    @if (pages().length > 1) {
      <div class="tabs" role="tablist">
        @for (page of pages(); track $index) {
          <button type="button" role="tab" [attr.aria-selected]="$index === current()" [class.on]="$index === current()" (click)="current.set($index)">{{ page.title }}@if (pageErrors($index); as count) { ({{ count }}) }</button>
        }
      </div>
    }
    <div class="ff">
      @for (field of pages()[current()].fields; track field.id) {
        @if (section(field)) { <h2 class="sec">{{ field.l }}</h2> }
        @else if (view().states[field.k]; as state) {
          @if (state.visible) {
            <div [class]="width(field)">
              @let id = 'f-' + field.k;
              @let off = readOnly() || state.readOnly;
              @let bad = errors()[field.k];
              @if (group(field)) { <div class="fl" [class.req]="state.required" [id]="id + '-l'">{{ field.l }}</div> }
              @else { <label [for]="id" class="fl" [class.req]="state.required">{{ field.l }}</label> }
              @switch (field.t) {
                @case ('select') {
                  <select [id]="id" [disabled]="off" [class.nx-bad-field]="bad" [attr.aria-describedby]="bad ? id + '-e' : null" (change)="set(field, $any($event.target).value)">
                    <option value="">Select</option>
                    @for (option of choices(field); track option) { <option [value]="option" [selected]="option === data()[field.k]">{{ option }}</option> }
                  </select>
                }
                @case ('radio') {
                  <div class="row" role="radiogroup" [attr.aria-labelledby]="id + '-l'" style="min-height:42px;gap:6px 18px">
                    @for (option of choices(field, true); track option) {
                      <label class="ck"><input type="radio" [name]="id" [value]="option" [checked]="option === data()[field.k]" [disabled]="off" (change)="set(field, option)">{{ option }}</label>
                    }
                  </div>
                }
                @case ('multi') {
                  <div class="nx-checks" role="group" [attr.aria-labelledby]="id + '-l'">
                    @for (option of choices(field, true); track option) {
                      <label class="ck"><input type="checkbox" [checked]="has(field, option)" [disabled]="off" (change)="toggle(field, option)">{{ option }}</label>
                    } @empty { <span class="mu sm">No choice is available yet.</span> }
                  </div>
                }
                @case ('checkbox') {
                  <label class="ck"><input type="checkbox" [id]="id" [checked]="data()[field.k] === true" [disabled]="off" (change)="set(field, $any($event.target).checked)">Yes</label>
                }
                @case ('table') {
                  <div class="sc nx-grid"><table>
                    <thead><tr><th>#</th>@for (column of field.cols; track column.k) { <th>{{ column.l }}@if (column.req) { * }</th> }@if (!off) { <th></th> }</tr></thead>
                    <tbody>
                      @for (row of rows(field); track $index; let at = $index) {
                        <tr><td>{{ at + 1 }}</td>
                          @for (column of field.cols; track column.k) {
                            <td>
                              @if (off || column.t === 'calc') { {{ show(row[column.k]) }} }
                              @else if (column.t === 'select' || column.t === 'master') {
                                <select [attr.aria-label]="column.l + ', row ' + (at + 1)" (change)="cell(field, at, column, $any($event.target).value)"><option value="">Select</option>
                                  @for (option of view().options[field.k + '.' + column.k] ?? column.opts; track option) { <option [value]="option" [selected]="option === row[column.k]">{{ option }}</option> }
                                </select>
                              } @else if (column.t === 'checkbox') {
                                <input type="checkbox" [attr.aria-label]="column.l + ', row ' + (at + 1)" [checked]="row[column.k] === true" (change)="cell(field, at, column, $any($event.target).checked)">
                              } @else {
                                <input [type]="column.t === 'number' ? 'number' : column.t === 'date' ? 'date' : 'text'" step="any" [attr.aria-label]="column.l + ', row ' + (at + 1)" [value]="show(row[column.k])" (change)="cell(field, at, column, $any($event.target).value)">
                              }
                            </td>
                          }
                          @if (!off) { <td><button type="button" class="b s t" (click)="drop(field, at)" [attr.aria-label]="'Remove row ' + (at + 1)">Remove</button></td> }
                        </tr>
                      }
                    </tbody></table></div>
                  @if (!off) { <button type="button" class="b s" style="margin-top:6px" (click)="add(field)">Add row</button> }
                }
                @case ('file') {
                  @if (file(field); as stored) {
                    <div class="row"><span class="nx-wrap">{{ stored.name }}</span>
                      @if (stored.id) { <button type="button" class="b s" (click)="open(stored)">Download</button> }
                      @if (!off) { <button type="button" class="b s t" (click)="set(field, '')">Remove</button> }
                    </div>
                    @if (stored.sha256) { <small class="mu nx-wrap">SHA-256 {{ stored.sha256 }}</small> }
                  } @else if (off) { <span class="mu">No file</span> }
                  @else { <input type="file" [id]="id" (change)="upload(field, $any($event.target))"> }
                }
                @case ('image') {
                  @if (file(field); as stored) { <span class="nx-wrap">{{ stored.name }}</span> @if (!off) { <button type="button" class="b s t" (click)="set(field, '')">Remove</button> } }
                  @else if (!off) { <input type="file" accept="image/*" [id]="id" (change)="upload(field, $any($event.target))"> }
                  @else { <span class="mu">No image</span> }
                }
                @case ('sign') {
                  @if (data()[field.k]) { <img class="nx-sign" [src]="data()[field.k]" [alt]="field.l" width="320"> @if (!off) { <div><button type="button" class="b s t" (click)="set(field, '')">Clear</button></div> } }
                  @else if (off) { <span class="mu">Not signed</span> }
                  @else { <canvas class="nx-sign" [id]="id" width="320" height="110" [attr.aria-label]="field.l + ', draw with the mouse or finger'" (pointerdown)="stroke($event, true)" (pointermove)="stroke($event, false)" (pointerup)="finish(field, $event)"></canvas> }
                }
                @case ('textarea') { <textarea [id]="id" [value]="show(data()[field.k])" [disabled]="off" [class.nx-bad-field]="bad" [attr.aria-describedby]="bad ? id + '-e' : null" (input)="set(field, $any($event.target).value)"></textarea> }
                @case ('rich') { <textarea [id]="id" [value]="show(data()[field.k])" [disabled]="off" (input)="set(field, $any($event.target).value)"></textarea> }
                @case ('comments') { <textarea [id]="id" [value]="show(data()[field.k])" [disabled]="off" (input)="set(field, $any($event.target).value)"></textarea> }
                @default {
                  <input [id]="id" [type]="kind(field)" step="any" autocomplete="off" [value]="show(data()[field.k])" [disabled]="off" [placeholder]="field.t === 'auto' && !data()[field.k] ? 'Assigned when saved' : ''"
                    [attr.min]="limit(field.min)" [attr.max]="limit(field.max)" [class.nx-bad-field]="bad" [attr.aria-invalid]="!!bad" [attr.aria-describedby]="bad ? id + '-e' : null" (input)="set(field, $any($event.target).value)">
                }
              }
              @if (state.locked && !data()[field.k]) { <small class="mu">Filled in at the step {{ field.at }}</small> }
              @else if (field.help) { <small class="mu">{{ field.help }}</small> }
              @if (bad) { <small class="nx-err" [id]="id + '-e'">{{ bad }}</small> }
            </div>
          }
        }
      }
    </div>`
})
export class DynamicForm {
  private readonly api = inject(ApiService);
  private readonly ui = inject(Ui);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly layout = input.required<Layout>();
  readonly initial = input.required<FormView>();
  readonly applicationId = input.required<string>();
  readonly recordId = input<string | null>(null);
  readonly readOnly = input(false);
  readonly changed = output<Data>();

  readonly view = linkedSignal(() => this.initial());
  readonly data = linkedSignal<Data>(() => ({ ...this.initial().data }));
  readonly errors = linkedSignal<Record<string, string>>(() => this.initial().errors);
  readonly current = signal(0);
  private timer = 0;
  private round = 0;
  private checking = false;

  readonly pages = computed<FormPage[]>(() => {
    const pages: FormPage[] = [];
    let page: FormPage = { title: 'Main', fields: [] };
    for (const field of this.layout().fields) {
      if (field.t === 'page') {
        if (page.fields.length || pages.length) pages.push(page);
        page = { title: field.l, fields: [] };
      } else if (!HIDDEN.includes(field.t)) {
        page.fields.push(field);
      }
    }
    pages.push(page);
    return pages.filter(item => item.fields.some(field => !this.section(field)));
  });

  section = (field: Field) => LAYOUT.includes(field.t);
  group = (field: Field) => ['radio', 'multi', 'table', 'sign'].includes(field.t);
  width = (field: Field) => (Number(field.w) === 2 || ['textarea', 'table', 'rich', 'comments'].includes(field.t) ? 'w2' : 'wc6');
  kind = (field: Field) => ({ number: 'number', date: 'date', time: 'time', email: 'email' })[field.t] ?? 'text';
  limit = (value: unknown) => (value === 'today' ? new Date().toLocaleDateString('sv') : value === '' ? null : (value as string | null));
  show = (value: unknown) => (value === null || value === undefined ? '' : Array.isArray(value) ? value.join(', ') : typeof value === 'object' ? String((value as Data)['name'] ?? '') : String(value));
  rows = (field: Field) => (this.data()[field.k] as Data[] | undefined) ?? [];
  has = (field: Field, option: string) => ((this.data()[field.k] as string[] | undefined) ?? []).includes(option);
  file = (field: Field) => (this.data()[field.k] || null) as { id?: string; name: string; sha256?: string } | null;
  pageErrors = (page: number) => this.pages()[page].fields.filter(field => this.errors()[field.k]).length;

  /** The list from the server. A stored value that is no longer offered stays visible. All designed options are shown for radio buttons and check boxes. */
  choices(field: Field, all = false): string[] {
    const offered = this.view().options[field.k] ?? [];
    const base = all && field.opts?.length ? field.opts : offered;
    const own = this.data()[field.k];
    const stored = Array.isArray(own) ? (own as string[]) : own ? [String(own)] : [];
    return [...base, ...stored.filter(value => !base.includes(value))];
  }

  set(field: Field, value: unknown): void {
    this.data.update(data => ({ ...data, [field.k]: value }));
    if (this.errors()[field.k]) {
      this.errors.update(({ [field.k]: _, ...rest }) => rest);
    }
    this.changed.emit(this.data());
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => void this.refresh(this.checking), WAIT);
  }

  toggle(field: Field, option: string): void {
    const now = (this.data()[field.k] as string[] | undefined) ?? [];
    this.set(field, now.includes(option) ? now.filter(item => item !== option) : [...now, option]);
  }

  cell(field: Field, at: number, column: Column, value: unknown): void {
    const typed = column.t === 'number' && value !== '' ? Number(value) : value;
    this.set(field, this.rows(field).map((row, index) => (index === at ? { ...row, [column.k]: typed } : row)));
  }

  add(field: Field): void {
    this.set(field, [...this.rows(field), {}]);
  }

  drop(field: Field, at: number): void {
    this.set(field, this.rows(field).filter((_, index) => index !== at));
  }

  async upload(field: Field, element: HTMLInputElement): Promise<void> {
    const file = element.files?.[0];
    if (!file) return;
    try {
      this.set(field, await this.api.upload(file));
    } catch (error) {
      element.value = '';
      this.ui.fail(error);
    }
  }

  open(file: { id?: string; name: string }): void {
    this.api.download(`/attachments/${file.id}`, {}, file.name).catch(error => this.ui.fail(error));
  }

  stroke(event: PointerEvent, start: boolean): void {
    const canvas = event.target as HTMLCanvasElement;
    if (!start && !event.buttons) return;
    const pen = canvas.getContext('2d')!;
    const box = canvas.getBoundingClientRect();
    const x = ((event.clientX - box.left) * canvas.width) / box.width;
    const y = ((event.clientY - box.top) * canvas.height) / box.height;
    if (start) {
      canvas.setPointerCapture(event.pointerId);
      pen.lineWidth = 2.4;
      pen.lineCap = 'round';
      pen.beginPath();
      pen.moveTo(x, y);
    } else {
      pen.lineTo(x, y);
      pen.stroke();
    }
  }

  finish(field: Field, event: PointerEvent): void {
    this.set(field, (event.target as HTMLCanvasElement).toDataURL('image/png'));
  }

  /** Lets the server calculate the form. A late answer never overwrites what was typed since. */
  private async refresh(check: boolean): Promise<boolean> {
    const round = ++this.round;
    const sent = this.data();
    try {
      const view = await this.api.evaluate(this.applicationId(), this.layout().id, this.recordId(), sent, check);
      if (round !== this.round) return false;
      this.view.set(view);
      this.data.update(now => {
        const merged: Data = { ...now };
        for (const [key, value] of Object.entries(view.data)) {
          if (now[key] === sent[key]) merged[key] = value;
        }
        return merged;
      });
      if (check) this.errors.set(view.errors);
      return true;
    } catch (error) {
      this.ui.fail(error);
      return false;
    }
  }

  /** Checks the whole form. Opens the first page with an error and sets the focus there. */
  async check(): Promise<boolean> {
    clearTimeout(this.timer);
    this.checking = true;
    if (!(await this.refresh(true))) return false;
    this.reveal(this.errors());
    return Object.keys(this.errors()).length === 0;
  }

  reveal(errors: Record<string, string>): void {
    this.errors.set(errors);
    const page = this.pages().findIndex(item => item.fields.some(field => errors[field.k]));
    if (page < 0) return;
    this.current.set(page);
    const first = this.pages()[page].fields.find(field => errors[field.k])!;
    setTimeout(() => this.host.nativeElement.querySelector<HTMLElement>(`#f-${CSS.escape(first.k)}, [aria-labelledby="f-${CSS.escape(first.k)}-l"] input`)?.focus());
  }

  /** Shows errors of a save that failed. */
  accept(error: unknown): void {
    const { message, fields } = problem(error);
    this.reveal(fields);
    this.ui.toast(message, true);
  }
}
