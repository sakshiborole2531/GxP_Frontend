import { Component, computed, inject, signal } from '@angular/core';
import { ApiService } from '../core/api';
import { Role } from '../core/models';
import { SessionStore } from '../core/session';
import { Head, Loader, State, Ui } from '../shared/ui';

@Component({
  selector: 'app-roles', imports: [Head, State],
  template: `
    <app-head title="Roles and permissions" text="Every request is checked on the server against these permissions." />
    <app-state [loading]="page.loading()" [error]="page.error()" />
    @if (page.value(); as page) {
      <div class="gr gs"><div class="sc"><table class="stack"><thead><tr><th>Role</th><th>Sees</th><th>Permissions</th></tr></thead><tbody>
        @for (role of page.roles; track role.name) { <tr class="lk" tabindex="0" (click)="choose(role)" (keydown.enter)="choose(role)" [attr.aria-selected]="role.name === selected()?.name"><td data-l="Role"><b>{{ role.name }}</b><br><span class="mu sm">{{ role.description }}</span></td><td data-l="Sees">{{ { all: 'All records', plant: 'Own plant', dept: 'Own department' }[role.scope] }}</td><td data-l="Permissions">{{ role.permissions.length }}</td></tr> }
      </tbody></table></div>
      <aside class="pl">@if (selected(); as role) {
          <h2>{{ role.name }}</h2>
          @for (permission of page.permissions; track permission[0]) { <label class="ck"><input type="checkbox" [checked]="chosen().includes(permission[0])" [disabled]="!canEdit" (change)="toggle(permission[0])">{{ permission[1] }}</label> }
          @if (canEdit && changed()) { <button type="button" class="b p mt" (click)="save(role)">Save permissions</button> }
        } @else { <p class="mu">Choose a role to see its permissions.</p> }</aside></div>
    }`
})
export class Roles {
  private readonly api = inject(ApiService);
  private readonly ui = inject(Ui);
  readonly canEdit = inject(SessionStore).may('admin.config');
  readonly page = new Loader(async () => {
    const [roles, permissions] = await Promise.all([this.api.roles(), this.api.permissions()]);
    return { roles, permissions: Object.entries(permissions).sort((a, b) => a[1].localeCompare(b[1])) };
  });
  readonly selected = signal<Role | null>(null);
  readonly chosen = signal<string[]>([]);
  readonly changed = computed(() => [...this.chosen()].sort().join() !== [...(this.selected()?.permissions ?? [])].sort().join());

  constructor() {
    void this.page.load();
  }

  choose(role: Role): void {
    this.selected.set(role);
    this.chosen.set(role.permissions);
  }

  toggle = (name: string) => this.chosen.update(list => (list.includes(name) ? list.filter(item => item !== name) : [...list, name]));

  async save(role: Role): Promise<void> {
    if (await this.ui.ask({ title: 'Change ' + role.name, text: 'The change works at once for everyone with this role.', ok: 'Save permissions', comment: { label: 'Reason', required: true }, run: answer => this.api.changeRole(role.name, this.chosen(), answer.comment) })) {
      const page = await this.page.load();
      const fresh = page?.roles.find(item => item.name === role.name);
      if (fresh) this.choose(fresh);
    }
  }
}
