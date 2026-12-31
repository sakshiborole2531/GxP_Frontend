import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ApiService } from '../core/api';
import { RecordRow, Usage } from '../core/models';
import { SessionStore } from '../core/session';
import { Loader, State, Tag } from '../shared/ui';

type Point = [string, number];

interface ChartTick { y: number; label: string }
interface ChartLabel { x: number; y: number; text: string }
interface ChartBar { x: number; y: number; width: number; height: number; label: string; value: number; tone: number }
interface Chart { right: number; ticks: ChartTick[]; labels: ChartLabel[]; bars: ChartBar[] }
interface BarRow { id?: string; label: string; value: number; pct: number }
interface LatestRow extends RecordRow { applicationName: string }
interface Kpi { value: number | string; label: string; hot: boolean; path: string | null }
interface BoardRow { app: Usage; cells: string[]; now: string; next: string | null; done: number }

const STAGES = ['Create', 'Data', 'Forms', 'Workflow', 'Security', 'Compliance', 'Validate', 'Publish', 'Monitor', 'Deactivate / Retire'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

@Component({
  selector: 'app-dashboard', imports: [RouterLink, State, Tag],
  template: `
    <app-state [loading]="apps.loading() || tasks.loading()" [error]="apps.error() || tasks.error()" />
    @if (loaded()) {
      <div class="hd cmp">
        <div>
          <div class="ht"><h1>{{ headline() }}</h1></div>
          <p>{{ subtitle() }}</p>
        </div>
        <div class="row">
          @if (session.may('app.create')) { <a class="b p" routerLink="/app/studio">Create application</a> }
          @if (creatable()) { <a class="b" [class.p]="!session.may('app.create')" routerLink="/app/applications">New record</a> }
        </div>
      </div>

      <div class="kp">
        @for (kpi of kpis(); track kpi.label) {
          @if (kpi.path) {
            <button type="button" [class.hot]="kpi.hot" (click)="go(kpi.path)"><b>{{ kpi.value }}</b><span>{{ kpi.label }}</span></button>
          } @else {
            <div [class.hot]="kpi.hot"><b>{{ kpi.value }}</b><span>{{ kpi.label }}</span></div>
          }
        }
      </div>

      @if (!visibleApps().length) {
        <section class="card" style="margin-top:20px"><h2>No applications yet</h2><p>You do not have access to any application. Ask your application owner or IT to grant access.</p></section>
      } @else {
        @if (boardRows().length) {
          <h2 style="margin:22px 0 10px">Where each application stands</h2>
          <div class="board">
            <div class="br bh"><span>Application</span>@for (stage of stages; track stage) { <span>{{ stage }}</span> }<span>Status</span></div>
            @for (row of boardRows(); track row.app.applicationId) {
              <button type="button" class="br" (click)="openApp(row.app.applicationId)" [attr.aria-label]="row.app.name + ', ' + row.done + ' of 10 stages complete'">
                <span><b style="font-weight:600">{{ row.app.name }}</b><span class="mu nw" style="margin-left:6px">v{{ row.app.version }}</span><span class="mob mu sm" style="display:none">Now: {{ row.now }}@if (row.next) { , next: {{ row.next }} }</span></span>
                @for (cell of row.cells; track $index) { <i [class]="cell" [attr.title]="stageTitle($index, cell)"></i> }
                <span><span [class]="'tg ' + tone(row.app.status)">{{ status(row.app.status) }}</span></span>
              </button>
            }
          </div>
          <p class="sm mu" style="margin-top:8px">Applications you can design or change. Green stages are complete, yellow is the current stage and the striped one comes next. A dash means the stage is skipped for a non-GxP application. Select an application to open its lifecycle.</p>
        }

        @if (openApps().length) {
          <h2 style="margin:22px 0 10px">My applications</h2>
          <div class="dapps">
            @for (app of openApps(); track app.applicationId) {
              <div class="card dapp">
                <div class="row" style="justify-content:space-between;align-items:flex-start;gap:8px">
                  <b style="font-weight:600">{{ app.name }} @if (app.status !== 'Released') { <span [class]="'tg ' + tone(app.status)">{{ status(app.status) }}</span> }</b>
                  @if (forMe(app); as count) { <span class="tg y">{{ count }} for me</span> }
                </div>
                <p class="sm mu" style="margin:4px 0 8px">{{ app.inProgress }} in progress, {{ app.records }} records you can see</p>
                <p class="sm" style="margin:0 0 10px">{{ capabilityText(app) }}</p>
                <div class="row" style="gap:6px">
                  <a class="b s" [routerLink]="['/app/applications', app.applicationId]">Open</a>
                  @if (app.canCreate) { <a class="b s p" [routerLink]="['/app/applications', app.applicationId, 'new']">New record</a> }
                </div>
              </div>
            }
          </div>
        }

        <div class="gr g2" style="margin-top:22px">
          <section class="card">
            <h2>Decisions per day, last 21 days</h2>
            <p class="sm mu" style="margin:-4px 0 6px">{{ scopeAll() ? 'Records in your applications' : 'Records you can see' }}</p>
            <div class="fig">
              <svg viewBox="0 0 600 210" role="img" aria-label="Decisions per day, last 21 days">
                @for (tick of decisionChart().ticks; track tick.label) {
                  <line x1="34" [attr.x2]="decisionChart().right" [attr.y1]="tick.y" [attr.y2]="tick.y" stroke="var(--ln)"/>
                  <text x="28" [attr.y]="tick.y + 4" text-anchor="end">{{ tick.label }}</text>
                }
                @for (bar of decisionChart().bars; track $index) {
                  <rect [attr.x]="bar.x" [attr.y]="bar.y" [attr.width]="bar.width" [attr.height]="bar.height" rx="3" [attr.fill]="'var(--c' + bar.tone + ')'"><title>{{ bar.label }}: {{ bar.value }}</title></rect>
                }
                @for (label of decisionChart().labels; track label.text) {
                  <text [attr.x]="label.x" [attr.y]="label.y" text-anchor="middle">{{ label.text }}</text>
                }
              </svg>
            </div>
          </section>
          <section class="card">
            <h2>Open records by application</h2>
            @if (openBars().length) {
              <div class="bars">
                @for (bar of openBars(); track bar.label) {
                  <button type="button" [attr.title]="bar.label + ': ' + bar.value" (click)="openApp(bar.id!)"><span>{{ bar.label }}</span><span><u [style.width.%]="bar.pct"></u></span><b>{{ bar.value }}</b></button>
                }
              </div>
            } @else { <div class="em">No data for this selection.</div> }
            <h2 style="margin-top:20px">Average approval time by step, hours</h2>
            @if (stepBars().length) {
              <div class="bars">
                @for (bar of stepBars(); track bar.label) {
                  <button type="button" tabindex="-1" style="cursor:default" [attr.title]="bar.label + ': ' + bar.value"><span>{{ bar.label }}</span><span><u [style.width.%]="bar.pct"></u></span><b>{{ bar.value }}</b></button>
                }
              </div>
            } @else { <div class="em">No data for this selection.</div> }
          </section>
        </div>

        <section style="margin-top:22px">
          <h2 style="margin-bottom:8px">Latest records</h2>
          @if (latest(); as rows) {
            @if (rows.length) {
              <div class="sc"><table class="stack"><thead><tr><th>Record</th><th>Subject</th><th>Application</th><th>Waiting for</th><th>Status</th></tr></thead><tbody>
                @for (row of rows; track row.id) {
                  <tr class="lk" tabindex="0" (click)="go('/app/records/' + row.id)" (keydown.enter)="go('/app/records/' + row.id)">
                    <td data-l="Record"><b class="nw">{{ row.id }}</b></td><td data-l="Subject">{{ row.subject }}</td><td data-l="Application">{{ row.applicationName }}</td>
                    <td data-l="Waiting for">{{ row.waitingFor }}</td><td data-l="Status"><app-tag [value]="row.status" /></td>
                  </tr>
                }
              </tbody></table></div>
            } @else { <p class="mu">No records yet.</p> }
          } @else { <div class="em" role="status">Loading.</div> }
        </section>
      }
    }`
})
export class Dashboard {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  readonly session = inject(SessionStore);
  readonly stages = STAGES;

  readonly apps = new Loader(() => this.api.applications());
  readonly tasks = new Loader(() => this.api.tasks('pending'));
  readonly signatures = signal<number | null>(null);
  readonly decisions = signal<Point[]>(this.lastDays());
  readonly steps = signal<Point[]>([]);
  readonly latest = signal<LatestRow[] | null>(null);

  readonly loaded = computed(() => this.apps.value() !== null && this.tasks.value() !== null);
  readonly designer = computed(() => {
    this.session.user();
    return this.session.may('app.create', 'app.design', 'wf.design', 'app.publish', 'val.edit', 'val.review', 'val.approve', 'admin.config');
  });
  readonly scopeAll = computed(() => {
    this.session.user();
    return this.session.may('audit.view', 'admin.config', 'user.manage');
  });
  readonly openApps = computed(() => (this.apps.value() ?? []).filter(app => app.canOpen));
  readonly visibleApps = computed(() => (this.apps.value() ?? []).filter(app => app.canOpen || (this.designer() && app.status !== 'Retired')));
  readonly boardApps = computed(() => this.designer() ? (this.apps.value() ?? []).filter(app => app.status !== 'Retired') : []);
  readonly tasksList = computed(() => this.tasks.value() ?? []);
  readonly waiting = computed(() => this.tasksList().length);
  readonly overdue = computed(() => this.tasksList().filter(task => this.late(task.dueAt)).length);
  readonly creatable = computed(() => this.openApps().some(app => app.canCreate));

  readonly headline = computed(() => {
    const waiting = this.waiting();
    const overdue = this.overdue();
    if (waiting) return `${waiting} approval${waiting > 1 ? 's need' : ' needs'} your decision`;
    if (overdue) return `${overdue} approval${overdue > 1 ? 's are' : ' is'} overdue`;
    return 'Nothing is waiting for you';
  });

  readonly subtitle = computed(() => {
    const user = this.session.user();
    const total = (this.apps.value() ?? []).length;
    return `${user?.name ?? ''}, ${user?.roles?.join(', ') ?? ''}. You see ${this.openApps().length} of ${total} applications, based on your access.`;
  });

  readonly kpis = computed<Kpi[]>(() => {
    const waiting = this.waiting();
    const overdue = this.overdue();
    const scope = this.scopeAll();
    const open = this.openApps();
    const board = this.boardRows();
    const signatures = this.signatures();
    const inProgress = open.reduce((sum, app) => sum + app.inProgress, 0);
    const released = board.filter(row => row.app.status === 'Released').length;
    const signatureLabel = this.session.may('audit.view') ? 'Electronic signatures' : 'My signatures';
    return [
      { value: waiting, label: 'Waiting for me', hot: waiting > 0, path: '/app/inbox' },
      { value: overdue, label: scope ? 'Overdue approvals' : 'My overdue approvals', hot: !waiting && overdue > 0, path: '/app/inbox' },
      { value: inProgress, label: scope ? 'Records in progress' : 'My records in progress', hot: false, path: '/app/applications' },
      board.length
        ? { value: released + ' of ' + board.length, label: 'Applications released', hot: false, path: '/app/applications' }
        : { value: open.length, label: 'Applications I can use', hot: false, path: '/app/applications' },
      { value: signatures ?? 0, label: signatureLabel, hot: false, path: this.session.may('audit.view') ? '/app/audit' : null }
    ];
  });

  readonly boardRows = computed<BoardRow[]>(() => this.boardApps().map(app => this.lifecycle(app)));

  readonly openBars = computed<BarRow[]>(() => {
    const rows: BarRow[] = this.openApps().filter(app => app.inProgress > 0)
      .map(app => ({ id: app.applicationId, label: app.name, value: app.inProgress, pct: 0 }))
      .sort((a, b) => b.value - a.value);
    const max = Math.max(1, ...rows.map(row => row.value));
    return rows.map(row => ({ ...row, pct: row.value / max * 100 }));
  });

  readonly stepBars = computed<BarRow[]>(() => {
    const rows: BarRow[] = this.steps().map(([label, value]) => ({ label, value, pct: 0 }));
    const max = Math.max(1, ...rows.map(row => row.value));
    return rows.map(row => ({ ...row, pct: row.value / max * 100 }));
  });

  readonly decisionChart = computed<Chart>(() => {
    const data = this.decisions();
    const width = 600, height = 210, left = 34, right = width - 6, top = 12, bottom = 24;
    const maxValue = Math.max(4, ...data.map(([, value]) => value));
    const step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find(size => maxValue / size <= 4) ?? maxValue;
    const cap = Math.ceil(maxValue / step) * step;
    const y = (value: number) => top + (height - top - bottom) * (1 - value / cap);
    const plot = right - left;
    const band = plot / data.length;
    const x = (index: number) => left + band * (index + 0.5);
    const ticks: ChartTick[] = [];
    for (let value = 0; value <= cap; value += step) ticks.push({ y: y(value), label: String(value) });
    const every = Math.max(1, Math.ceil(data.length / Math.floor(plot / 58)));
    const labels: ChartLabel[] = data.map(([label], index) => ({ x: x(index), y: height - 5, text: label })).filter((_, index) => index % every === 0);
    const barWidth = Math.min(26, band - 3);
    const bars: ChartBar[] = data.map(([label, value], index) => ({
      x: x(index) - barWidth / 2, y: y(value), width: barWidth, height: value ? Math.max(1, y(0) - y(value)) : 0, label, value, tone: 1
    })).filter(bar => bar.value > 0);
    return { right, ticks, labels, bars };
  });

  constructor() {
    void this.load();
  }

  private async load(): Promise<void> {
    void this.loadSummary();
    void this.tasks.load();
    const apps = await this.apps.load();
    await this.loadLatest(apps ?? []);
  }

  private async loadSummary(): Promise<void> {
    if (this.session.may('audit.view')) {
      void this.api.audit({ action: 'Electronic signature applied', size: 1 })
        .then(page => this.signatures.set(page.total))
        .catch(() => this.signatures.set(null));
      void this.loadDecisions().catch(() => undefined);
    }
    if (this.session.may('export') || this.session.may('audit.view')) {
      void this.api.serviceTimes().then(rows => {
        const top = rows.filter(row => row.averageHours > 0).sort((a, b) => b.averageHours - a.averageHours).slice(0, 5)
          .map(row => [row.step, Math.round(row.averageHours)] as Point);
        this.steps.set(top);
      }).catch(() => this.steps.set([]));
    }
    if (this.signatures() === null) this.signatures.set(0);
  }

  private async loadDecisions(): Promise<void> {
    const today = new Date();
    const from = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 20);
    const format = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    const counts = new Map<string, number>();
    let page = 0;
    while (page < 5) {
      const result = await this.api.audit({ action: 'Workflow decision', from: format(from), to: format(today), size: 200, page });
      for (const entry of result.items) {
        const date = new Date(entry.atMs);
        const key = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
      if (result.items.length < result.size || (page + 1) * result.size >= result.total) break;
      page++;
    }
    const days: Point[] = [];
    for (let offset = 20; offset >= 0; offset--) {
      const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
      const key = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
      days.push([`${date.getDate()} ${MONTHS[date.getMonth()]}`, counts.get(key) ?? 0]);
    }
    this.decisions.set(days);
  }

  private async loadLatest(apps: Usage[]): Promise<void> {
    const open = apps.filter(app => app.canOpen);
    if (!open.length) {
      this.latest.set([]);
      return;
    }
    const results = await Promise.allSettled(open.map(app =>
      this.api.records({ applicationId: app.applicationId, size: 7, page: 0, sort: 'updated', descending: true })
        .then(page => page.items.map(row => ({ ...row, applicationName: app.name })))
    ));
    const rows: LatestRow[] = [];
    for (const result of results) if (result.status === 'fulfilled') rows.push(...result.value);
    rows.sort((a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0));
    this.latest.set(rows.slice(0, 7));
  }

  private lastDays(): Point[] {
    const today = new Date();
    const days: Point[] = [];
    for (let offset = 20; offset >= 0; offset--) {
      const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
      days.push([`${date.getDate()} ${MONTHS[date.getMonth()]}`, 0]);
    }
    return days;
  }

  private lifecycle(app: Usage): BoardRow {
    const version = !!app.version;
    const ended = app.status === 'Retired';
    const stopped = app.status === 'Deactivated' || ended;
    const done = STAGES.map((_, index) => index < 9 ? version && app.status !== 'Draft' : ended);
    let cur: number;
    let next: number | null;
    if (stopped) {
      cur = 9;
      next = null;
    } else if (!version) {
      cur = 0;
      next = 1;
    } else {
      cur = 8;
      next = null;
    }
    const cells = STAGES.map((_, index) => {
      if (done[index]) return 'd';
      if (index === cur) return 'c';
      if (index === next) return 'n';
      return '';
    });
    return { app, cells, now: STAGES[cur] ?? '', next: next === null ? null : STAGES[next], done: done.filter(Boolean).length };
  }

  stageTitle(index: number, cls: string): string {
    const name = STAGES[index] ?? '';
    if (cls === 'd') return name + ', complete';
    if (cls === 'c') return name + ', current stage';
    if (cls === 'n') return name + ', next stage';
    return name;
  }

  status(value: string): string {
    return value || 'Draft';
  }

  tone(value: string): string {
    if (value === 'Released' || value === 'Active' || value === 'Approved') return 'g';
    if (value === 'Deactivated' || value === 'Rejected') return 'r';
    if (value === 'Retired' || value === 'Inactive') return 'k';
    return 'y';
  }

  forMe(app: Usage): number {
    return this.tasksList().filter(task => task.application === app.name).length;
  }

  capabilities(app: Usage): string[] {
    const list: string[] = [];
    if (app.canOpen) list.push('View records');
    if (app.canCreate) list.push('Create and submit');
    if (app.canOpen && this.session.may('record.view')) list.push('Approve and sign');
    if (app.canOpen && this.session.may('export')) list.push('Export');
    if (this.session.may('app.design')) list.push('Design and change');
    return list;
  }

  capabilityText(app: Usage): string {
    return this.capabilities(app).join(' · ') || 'View records';
  }

  late = (due: string) => Date.parse(due) < Date.now();
  openApp = (id: string) => this.router.navigate(['/app/applications', id]);
  go = (path: string) => this.router.navigateByUrl(path);
}
