import { Component, DestroyRef, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { ApiService, problem } from '../core/api';
import { SessionStore } from '../core/session';
import { Ui } from '../shared/ui';

interface Leaf { label: string; path: string; query?: Record<string, string>; any?: string[]; badge?: 'inbox' | 'unread'; default?: boolean }
interface Group { label: string; icon: string; any?: string[]; items: Leaf[] }
interface Section { title: string; groups: Group[] }

const STUDIO = ['app.create', 'app.design', 'wf.design', 'app.publish', 'val.edit', 'val.review', 'val.approve', 'change.manage', 'integ.manage', 'repo.manage', 'admin.config'];
const MASTER = ['master.edit', 'app.design', 'admin.config'];
const VALIDATE = ['val.edit', 'val.review', 'admin.config'];
const REPORT = ['export', 'audit.view'];
const AUDIT = ['audit.view'];
const ACCESS = ['user.manage', 'audit.view', 'admin.config'];

const ICONS: Record<string, string> = {
  profile: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21a8 8 0 0 1 16 0',
  cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  apps: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  lxexp: 'M7 3h10v18H7zM11 18h2',
  lxflow: 'M3 12h4M17 12h4M12 7l5 5-5 5-5-5z',
  lxmodel: 'M4 4h6v5H4zM14 15h6v5h-6zM14 4h6v5h-6zM10 6.5h4M17 9v6',
  ai: 'M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z',
  db: 'M4 6c0-4 16-4 16 0v12c0 4-16 4-16 0zM4 6c0 4 16 4 16 0M4 12c0 4 16 4 16 0',
  plug: 'M9 3v5M15 3v5M6 8h12v4a6 6 0 0 1-12 0zM12 18v4',
  lxteam: 'M4 5h4v14H4zM10 5h4v9h-4zM16 5h4v6h-4z',
  lxag: 'M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M8 15h8',
  rocket: 'M12 3c5 3 6 8 4 13H8C6 11 7 6 12 3zM8 13l-4 4v3l4-2M16 13l4 4v3l-4-2M12 8v3',
  shield: 'M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6zM9 12l2 2 4-4',
  users: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-9 14-9 14 0M16 4a4 4 0 0 1 0 7M18 14c3 1 4 3 4 7',
  bell: 'M6 17V10a6 6 0 0 1 12 0v7l2 2H4zM10 21h4',
  gear: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3',
  menu: 'M3 6h18M3 12h18M3 18h18'
};

const MENU: Section[] = [
  {
    title: 'WORK',
    groups: [
      {
        label: 'Profile management', icon: 'profile',
        items: [
          { label: 'Dashboard', path: 'dashboard' },
          { label: 'My applications', path: 'applications' },
          { label: 'My inbox', path: 'inbox', badge: 'inbox' },
          { label: 'SLA monitoring', path: 'reports', query: { screen: 'sla' }, any: REPORT }
        ]
      },
      {
        label: 'Planning and scheduling', icon: 'cal',
        items: [
          { label: 'Schedule board', path: 'lines' },
          { label: 'Capacity planning', path: 'lines', query: { screen: 'capacity' } },
          { label: 'Schedule conflicts', path: 'orders', query: { screen: 'conflicts' } },
          { label: 'Plan versus actual', path: 'orders', query: { screen: 'plan-actual' } }
        ]
      },
      {
        label: 'Reporting and analytics', icon: 'chart',
        items: [
          { label: 'Reports', path: 'reports', any: REPORT },
          { label: 'Dashboard designer', path: 'reports', query: { screen: 'dashboard-designer' }, any: REPORT }
        ]
      }
    ]
  },
  {
    title: 'BUILD',
    groups: [
      {
        label: 'Application management', icon: 'apps', any: STUDIO,
        items: [
          { label: 'Application registry', path: 'applications', query: { screen: 'registry' } },
          { label: 'Create application', path: 'studio', query: { screen: 'create' } },
          { label: 'Application designer', path: 'studio', query: { screen: 'designer' }, default: true },
          { label: 'Status changes', path: 'releases', query: { screen: 'status' } }
        ]
      },
      {
        label: 'Forms and pages', icon: 'lxexp', any: STUDIO,
        items: [
          { label: 'Form designer', path: 'studio', query: { screen: 'form-designer' } },
          { label: 'UI designer', path: 'studio', query: { screen: 'ui-designer' } },
          { label: 'Document templates', path: 'studio', query: { screen: 'lx-docs' } },
          { label: 'Languages', path: 'studio', query: { screen: 'lx-lang' } },
          { label: 'Offline and mobile', path: 'studio', query: { screen: 'lx-offline' } }
        ]
      },
      {
        label: 'Workflow and logic', icon: 'lxflow', any: STUDIO,
        items: [
          { label: 'Workflow designer', path: 'studio', query: { screen: 'workflow-designer' } },
          { label: 'Logic builder', path: 'studio', query: { screen: 'logic-builder' } },
          { label: 'Server and device flows', path: 'studio', query: { screen: 'lx-flows' } },
          { label: 'Background jobs', path: 'studio', query: { screen: 'lx-jobs' } },
          { label: 'Business events', path: 'studio', query: { screen: 'lx-bus' } }
        ]
      },
      {
        label: 'Data model', icon: 'lxmodel', any: STUDIO,
        items: [
          { label: 'Domain model', path: 'masters', query: { screen: 'domain' } },
          { label: 'Enumerations and constants', path: 'masters', query: { screen: 'constants' } },
          { label: 'Queries', path: 'masters', query: { screen: 'queries' } },
          { label: 'Data import', path: 'masters', query: { screen: 'import' } },
          { label: 'Data catalogue', path: 'masters', query: { screen: 'catalogue' } }
        ]
      },
      {
        label: 'Artificial intelligence', icon: 'ai', any: STUDIO,
        items: [
          { label: 'AI assistant', path: 'studio', query: { screen: 'ai' } },
          { label: 'AI agents', path: 'studio', query: { screen: 'lx-agents' } }
        ]
      }
    ]
  },
  {
    title: 'DATA & INTEGRATION',
    groups: [
      {
        label: 'Master data management', icon: 'db', any: MASTER,
        items: [
          { label: 'Employee', path: 'masters', query: { type: 'employee' }, default: true },
          { label: 'Company', path: 'masters', query: { type: 'company' } },
          { label: 'Plant', path: 'masters', query: { type: 'plant' } },
          { label: 'Department', path: 'masters', query: { type: 'department' } },
          { label: 'Designation', path: 'masters', query: { type: 'designation' } },
          { label: 'Location', path: 'masters', query: { type: 'location' } },
          { label: 'Common masters', path: 'masters', query: { type: 'common' } }
        ]
      },
      {
        label: 'Integration studio', icon: 'plug', any: STUDIO,
        items: [
          { label: 'Connectors', path: 'studio', query: { screen: 'connectors' } },
          { label: 'Interface monitoring', path: 'studio', query: { screen: 'interfaces' } },
          { label: 'APIs and services', path: 'studio', query: { screen: 'lx-api' } }
        ]
      }
    ]
  },
  {
    title: 'TEST & RELEASE',
    groups: [
      {
        label: 'Team and versions', icon: 'lxteam', any: STUDIO,
        items: [
          { label: 'Stories and feedback', path: 'releases', query: { screen: 'stories' } },
          { label: 'Version control', path: 'releases', query: { screen: 'versions' } },
          { label: 'Marketplace', path: 'releases', query: { screen: 'marketplace' } }
        ]
      },
      {
        label: 'Quality', icon: 'lxag', any: [...REPORT, 'val.edit', 'val.review'],
        items: [
          { label: 'Unit tests', path: 'reports', query: { screen: 'unit-tests' } },
          { label: 'Quality and components', path: 'reports', query: { screen: 'quality' } }
        ]
      },
      {
        label: 'Deployment and hosting', icon: 'rocket', any: STUDIO,
        items: [
          { label: 'Release pipeline', path: 'releases', default: true },
          { label: 'Deployment history', path: 'releases', query: { screen: 'deployments' } },
          { label: 'Publish application', path: 'releases', query: { screen: 'publish' } },
          { label: 'Environments', path: 'releases', query: { screen: 'envs' } }
        ]
      }
    ]
  },
  {
    title: 'GOVERNANCE',
    groups: [
      {
        label: 'Compliance management', icon: 'shield', any: [...AUDIT, ...VALIDATE, 'change.manage', 'app.design', 'app.publish'],
        items: [
          { label: 'GxP classification', path: 'audit', query: { screen: 'gxp-class' }, any: [...AUDIT, 'val.edit', 'app.design'] },
          { label: 'Regulatory framework', path: 'audit', query: { screen: 'framework' }, any: [...AUDIT, ...VALIDATE] },
          { label: 'Validation', path: 'releases', query: { screen: 'validation' }, any: VALIDATE },
          { label: 'Change control', path: 'releases', query: { screen: 'change-control' }, any: ['change.manage', 'app.design', 'app.publish', 'admin.config'] },
          { label: 'Periodic review', path: 'audit', query: { screen: 'periodic-review' }, any: [...AUDIT, 'val.edit'] },
          { label: 'e-Signature', path: 'audit', query: { screen: 'esign' }, any: AUDIT },
          { label: 'Audit trail', path: 'audit', any: AUDIT, default: true }
        ]
      },
      {
        label: 'User and security', icon: 'users',
        items: [
          { label: 'Users', path: 'users', any: ['user.manage', 'audit.view'], default: true },
          { label: 'Roles', path: 'roles' },
          { label: 'Application access', path: 'applications', query: { screen: 'access' }, any: ACCESS },
          { label: 'GxP access register', path: 'users', query: { screen: 'access-register' }, any: ACCESS },
          { label: 'Sign-in and directory', path: 'users', query: { screen: 'ad' }, any: ['user.manage', 'admin.config'] },
          { label: 'Login history', path: 'users', query: { screen: 'logins' }, any: ['user.manage', 'audit.view'] }
        ]
      }
    ]
  },
  {
    title: 'ADMINISTRATION',
    groups: [
      {
        label: 'Notification center', icon: 'bell',
        items: [
          { label: 'My notifications', path: 'notifications', badge: 'unread' },
          { label: 'Notification templates', path: 'notifications', query: { screen: 'templates' }, any: ['notify.manage', 'admin.config'] },
          { label: 'Delivery log', path: 'notifications', query: { screen: 'outbox' }, any: ['notify.manage', 'admin.config'] },
          { label: 'Channels and schedules', path: 'notifications', query: { screen: 'channels' }, any: ['notify.manage', 'admin.config'] }
        ]
      },
      {
        label: 'System administration', icon: 'gear', any: ['user.manage', 'admin.config'],
        items: [
          { label: 'Administrator console', path: 'users', query: { screen: 'admin' }, any: ['user.manage', 'admin.config'] },
          { label: 'Control centre', path: 'users', query: { screen: 'lx-control' }, any: ['app.publish', 'admin.config'] },
          { label: 'Performance and alerts', path: 'reports', query: { screen: 'lx-apm' }, any: ['app.publish', 'admin.config'] },
          { label: 'Backup and restore', path: 'reports', query: { screen: 'backup' }, any: ['admin.config'] },
          { label: 'Platform blueprint', path: 'reports', query: { screen: 'blueprint' }, any: ['admin.config'] }
        ]
      }
    ]
  }
];

@Component({
  selector: 'app-shell', imports: [RouterOutlet, RouterLink],
  template: `
    <div id="shell" [class.menu]="open()">
      <nav id="side" aria-label="Main menu">
        <div class="brand-wrap">
          <div class="brand" id="brand" aria-label="Sample Pharma Ltd">
            <svg viewBox="0 0 34 34" aria-hidden="true"><path d="M0 0h34v34H0z" fill="#ffe600"/><path d="M6 8h22M6 14h13M6 20h22" stroke="#0a1f44" stroke-width="3"/><path d="m18 25 4 4 7-8" stroke="#0a1f44" stroke-width="3" fill="none"/></svg>
            <span>Sample Pharma Ltd</span>
          </div>
          <button type="button" class="side-toggle" id="side-toggle" (click)="toggleCollapse()" [attr.aria-label]="collapsed() ? 'Expand sidebar' : 'Collapse sidebar'" [attr.title]="collapsed() ? 'Expand sidebar' : 'Collapse sidebar'">«</button>
        </div>
        <div id="nav">
          @for (section of menu(); track section.title) {
            <div class="nav-sec">{{ section.title }}</div>
            @for (group of section.groups; track group.label) {
              @let isOpen = openGroup(group);
              <div class="ng" [class.on]="hasActive(group)" [class.open]="isOpen">
                <button type="button" [attr.aria-expanded]="isOpen" [attr.title]="group.label" (click)="toggle(group)">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icon(group.icon)"/></svg>
                  <span class="ng-label">{{ group.label }}</span>
                  @if (groupBadge(group); as count) { <span class="cnt">{{ count }}</span> }
                  <svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>
                </button>
                <div class="ng-sub"><div>
                  @for (item of group.items; track item.label) {
                    <a class="nl" [class.on]="active(item)" [routerLink]="['/app/' + item.path]" [queryParams]="item.query ?? null" (click)="open.set(false)">
                      <span class="ng-label">{{ item.label }}</span>
                      @if (badge(item); as count) { <span class="cnt">{{ count }}</span> }
                    </a>
                  }
                </div></div>
              </div>
            }
          }
        </div>
        <div id="side-brand" aria-label="Sample Pharma Ltd — Build, Comply, Innovate — version 1.0.0">
          <span class="sb-logo"><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M16 2.8 27.4 9.4v13.2L16 29.2 4.6 22.6V9.4L16 2.8Z"/><path d="M16 10v12M10 16h12" stroke-linecap="round"/></svg></span>
          <span class="sb-text"><b class="sb-name">Sample Pharma Ltd</b><span class="sb-row"><span class="sb-tag">Build • Comply • Innovate</span><span class="sb-ver">v1.0.0</span></span></span>
        </div>
      </nav>
      <div id="scrim" (click)="open.set(false)"></div>
      <div id="main">
        <header id="top">
          <button type="button" class="ib" id="burger" aria-label="Menu" [attr.aria-expanded]="open()" (click)="open.set(!open())"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path [attr.d]="icon('menu')"/></svg></button>
          <span class="pname">Enterprise GxP AppStudio</span><span class="sp"></span>
          <form class="srch" (submit)="$event.preventDefault(); jump(box.value); box.value = ''">
            <input #box id="gs" type="search" placeholder="Search or jump to (Ctrl+K)" aria-label="Search or jump to" autocomplete="off">
          </form>
          <span class="sm mu" id="sync" style="max-width:150px;line-height:1.2" title="Your work is stored in the platform database">Saved to your account</span>
          <a class="ib" routerLink="/app/notifications" [attr.aria-label]="'Notifications, ' + unread() + ' unread'"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7"><path [attr.d]="icon('bell')"/></svg>@if (unread()) { <i>{{ unread() }}</i> }</a>
          <span class="top-user">
            <a class="who" routerLink="/app/password" title="Change password"><span class="su-av">{{ session.initials() }}</span><span class="su-info"><b>{{ session.user()?.name }}</b><span class="su-status"><i class="su-dot"></i>Online</span></span></a>
            <button type="button" class="ib top-logout" aria-label="Sign out" title="Sign out" (click)="session.signOut()"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></svg></button>
          </span>
        </header>
        <main id="view" tabindex="-1"><router-outlet /></main>
      </div>
    </div>`
})
export class Shell {
  readonly session = inject(SessionStore);
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly ui = inject(Ui);
  private readonly destroy = inject(DestroyRef);
  private readonly box = viewChild<ElementRef<HTMLInputElement>>('box');
  readonly open = signal(false);
  readonly collapsed = signal(false);
  readonly unread = signal(0);
  readonly waiting = signal(0);
  readonly url = signal(this.router.url);
  readonly opened = signal<string | null>(null);
  readonly closed = signal<string | null>(null);

  readonly menu = computed<Section[]>(() => {
    this.session.user();
    return MENU.map(section => ({
      title: section.title,
      groups: section.groups
        .filter(group => !group.any || this.session.may(...group.any))
        .map(group => ({ ...group, items: group.items.filter(item => !item.any || this.session.may(...item.any)) }))
        .filter(group => group.items.length > 0)
    })).filter(section => section.groups.length > 0);
  });

  constructor() {
    void this.counts();
    this.router.events.pipe(filter(event => event instanceof NavigationEnd)).subscribe(() => {
      this.open.set(false);
      this.url.set(this.router.url);
      document.getElementById('view')?.scrollTo(0, 0);
      void this.counts();
    });
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        this.box()?.nativeElement.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    this.destroy.onDestroy(() => {
      document.removeEventListener('keydown', onKey);
      document.body.classList.remove('collapsed');
    });
  }

  icon(name: string): string {
    return ICONS[name] ?? ICONS['menu'];
  }

  active(item: Leaf): boolean {
    const [path, query] = this.url().split('?');
    const base = '/app/' + item.path;
    if (path !== base && !path.startsWith(base + '/')) return false;
    const params = new URLSearchParams(query ?? '');
    const entries = Object.entries(item.query ?? {});
    if (entries.length) {
      if (entries.every(([key, value]) => params.get(key) === value)) return true;
      return !!item.default && !params.has('screen') && !params.has('type');
    }
    return !params.has('screen') && !params.has('type');
  }

  hasActive(group: Group): boolean {
    return group.items.some(item => this.active(item));
  }

  openGroup(group: Group): boolean {
    const label = group.label;
    return this.opened() === label || (this.hasActive(group) && this.closed() !== label);
  }

  toggle(group: Group): void {
    if (this.openGroup(group)) {
      this.opened.set(null);
      this.closed.set(group.label);
    } else {
      this.opened.set(group.label);
      this.closed.set(null);
    }
  }

  badge(item: Leaf): number {
    if (item.badge === 'inbox') return this.waiting();
    if (item.badge === 'unread') return this.unread();
    return 0;
  }

  groupBadge(group: Group): number {
    if (this.openGroup(group)) return 0;
    return group.items.reduce((count, item) => count + this.badge(item), 0);
  }

  toggleCollapse(): void {
    document.body.classList.toggle('collapsed');
    this.collapsed.set(document.body.classList.contains('collapsed'));
  }

  private async counts(): Promise<void> {
    if (!this.session.user() || this.session.user()?.mustChangePassword) return;
    try {
      const [notices, tasks] = await Promise.all([this.api.notifications(), this.api.tasks('pending')]);
      this.unread.set(notices.unread);
      this.waiting.set(tasks.length);
    } catch {
      // The page itself reports a lost connection. The counters stay as they were.
    }
  }

  async jump(text: string): Promise<void> {
    const id = text.trim().toUpperCase();
    if (!id) return;
    try {
      await this.api.record(id);
      await this.router.navigate(['/app/records', id]);
    } catch (error) {
      this.ui.toast(problem(error).message, true);
    }
  }
}
