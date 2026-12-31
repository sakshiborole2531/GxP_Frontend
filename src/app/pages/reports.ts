import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { ApiService } from '../core/api';
import { Head, Loader, State } from '../shared/ui';

@Component({
  selector: 'app-reports', imports: [Head, State, DecimalPipe],
  template: `
    <app-head title="Reports" text="Applications whose records you may see completely." />
    <div class="nx-filter"><select aria-label="Application" (change)="app.set($any($event.target).value)"><option value="">All applications</option>@for (name of names(); track name) { <option>{{ name }}</option> }</select></div>
    <h2 class="mb">Submitted and approved by month of submission</h2>
    <app-state [loading]="months.loading()" [error]="months.error()" [empty]="!!months.value() && !monthly().length" text="No submission yet." />
    @if (monthly().length) {
      <div class="card mb nx-bars" role="img" [attr.aria-label]="chart()">
        @for (month of monthly(); track month.month) { <div><span>{{ month.month }}</span><div class="nx-meter" [style.width.%]="(100 * month.submitted) / top()"><i style="background:#0a1f44" [style.width.%]="(100 * month.approved) / month.submitted"></i></div><span>{{ month.approved }} of {{ month.submitted }}</span></div> }
        <span class="sm mu">Bar: submitted. Dark part: approved by now.</span></div>
    }
    <h2 class="mb">Service time of each approval step</h2>
    <app-state [loading]="steps.loading()" [error]="steps.error()" [empty]="!!steps.value() && !shown().length" text="No decision yet." />
    @if (shown().length) {
      <div class="sc"><table class="stack"><thead><tr><th>Application</th><th>Step</th><th class="nx-right">Decided</th><th class="nx-right">Average hours</th><th class="nx-right">Decided late</th><th class="nx-right">Waiting</th><th class="nx-right">Waiting, overdue</th></tr></thead><tbody>
        @for (step of shown(); track step.application + step.step) { <tr><td data-l="Application">{{ step.application }}</td><td data-l="Step">{{ step.step }}</td><td data-l="Decided" class="nx-right">{{ step.decided }}</td><td data-l="Average hours" class="nx-right">{{ step.decided ? (step.averageHours | number: '1.1-1') : '' }}</td>
          <td data-l="Decided late" class="nx-right">{{ step.decidedLate }}</td><td data-l="Waiting" class="nx-right">{{ step.open }}</td><td data-l="Waiting, overdue" class="nx-right"><span [class.nx-err]="step.openOverdue">{{ step.openOverdue }}</span></td></tr> }
      </tbody></table></div>
    }`
})
export class Reports {
  private readonly api = inject(ApiService);
  readonly app = signal('');
  readonly steps = new Loader(() => this.api.serviceTimes());
  readonly months = new Loader(() => this.api.throughput());
  readonly names = computed(() => [...new Set((this.steps.value() ?? []).map(step => step.application))]);
  readonly shown = computed(() => (this.steps.value() ?? []).filter(step => !this.app() || step.application === this.app()));
  readonly monthly = computed(() => {
    const totals = new Map<string, { month: string; submitted: number; approved: number }>();
    for (const item of this.months.value() ?? []) {
      if (this.app() && item.application !== this.app()) continue;
      const total = totals.get(item.month) ?? { month: item.month, submitted: 0, approved: 0 };
      totals.set(item.month, { month: item.month, submitted: total.submitted + item.submitted, approved: total.approved + item.approved });
    }
    return [...totals.values()].sort((a, b) => a.month.localeCompare(b.month)).slice(-12);
  });
  readonly top = computed(() => Math.max(1, ...this.monthly().map(month => month.submitted)));
  readonly chart = computed(() => this.monthly().map(month => `${month.month}: ${month.submitted} submitted, ${month.approved} approved`).join('; '));

  constructor() {
    void this.steps.load();
    void this.months.load();
  }
}
