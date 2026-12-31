import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { ApiService, problem } from '../core/api';
import { UserView } from '../core/models';
import { SessionStore } from '../core/session';
import { Head, Loader, State, Tag, TIME, Ui } from '../shared/ui';

@Component({
  selector: 'app-user-dialog', imports: [MatDialogModule, ReactiveFormsModule],
  template: `
    <h2 mat-dialog-title>{{ data.user ? 'Edit ' + data.user.name : 'Create user' }}</h2>
    <mat-dialog-content><form class="nx-form" [formGroup]="form" (ngSubmit)="save()">
      <label><span class="rq">User ID</span><input formControlName="id" maxlength="80" autocomplete="off">@if (bad('id', 'Use small letters, digits, dot, dash and underscore.'); as text) { <small class="nx-err">{{ text }}</small> }</label>
      <label><span class="rq">Name</span><input formControlName="name" maxlength="160">@if (bad('name', 'Enter the name.'); as text) { <small class="nx-err">{{ text }}</small> }</label>
      <label><span>Employee ID</span><input formControlName="employeeId" maxlength="40"></label>
      <label><span>Email</span><input type="email" formControlName="email" maxlength="200">@if (bad('email', 'Enter a full email address.'); as text) { <small class="nx-err">{{ text }}</small> }</label>
      <div class="wide"><span class="fl req">Roles</span><div class="nx-checks">@for (role of data.roles; track role) { <label class="ck"><input type="checkbox" [checked]="chosen().includes(role)" (change)="toggle(role)">{{ role }}</label> }</div>@if (tried() && !chosen().length) { <small class="nx-err">Choose at least one role.</small> }</div>
      @if (!data.user) { <label class="wide"><span>First password</span><input type="password" formControlName="password" autocomplete="new-password"><small class="mu">The user has to change it at the first sign-in. Without a password the user cannot sign in yet.</small></label> }
      <label class="wide"><span class="rq">Reason</span><input formControlName="reason" maxlength="1000">@if (bad('reason', 'Enter a reason.'); as text) { <small class="nx-err">{{ text }}</small> }</label>
      @if (failure()) { <p class="nx-err wide" role="alert">{{ failure() }}</p> }
      <div class="nx-actions wide"><button type="button" class="b" mat-dialog-close>Cancel</button><button type="submit" class="b p" [disabled]="busy()">Save</button></div>
    </form></mat-dialog-content>`
})
export class UserDialog {
  readonly data = inject<{ user: UserView | null; roles: string[] }>(MAT_DIALOG_DATA);
  private readonly dialog = inject(MatDialogRef<UserDialog, boolean>);
  private readonly api = inject(ApiService);
  private readonly user = this.data.user;
  readonly form = new FormGroup({
    id: new FormControl({ value: this.user?.id ?? '', disabled: !!this.user }, { nonNullable: true, validators: [Validators.required, Validators.pattern('[a-z0-9][a-z0-9._-]{1,79}')] }),
    name: new FormControl(this.user?.name ?? '', { nonNullable: true, validators: Validators.required }), employeeId: new FormControl(this.user?.employeeId ?? '', { nonNullable: true }),
    email: new FormControl(this.user?.email ?? '', { nonNullable: true, validators: Validators.email }), password: new FormControl('', { nonNullable: true }), reason: new FormControl('', { nonNullable: true, validators: Validators.required })
  });
  readonly chosen = signal<string[]>(this.user?.roles ?? []);
  readonly tried = signal(false);
  readonly busy = signal(false);
  readonly failure = signal('');
  readonly errors = signal<Record<string, string>>({});

  bad = (name: 'id' | 'name' | 'email' | 'reason', text: string) => this.errors()[name] ?? (this.tried() && this.form.controls[name].invalid ? text : '');
  toggle = (role: string) => this.chosen.update(roles => (roles.includes(role) ? roles.filter(item => item !== role) : [...roles, role]));

  async save(): Promise<void> {
    this.tried.set(true);
    if (this.form.invalid || !this.chosen().length) return;
    this.busy.set(true);
    this.failure.set('');
    const body = { ...this.form.getRawValue(), roles: this.chosen(), version: this.user?.version ?? null };
    try {
      await (this.user ? this.api.updateUser(this.user.id, body) : this.api.createUser(body));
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
  selector: 'app-password-dialog', imports: [MatDialogModule, ReactiveFormsModule],
  template: `
    <h2 mat-dialog-title>Reset the password of {{ data.name }}</h2>
    <mat-dialog-content><form [formGroup]="form" (ngSubmit)="save()">
      <p>The user has to change this password at the next sign-in. A locked account is opened.</p>
      <label class="f"><span class="req">Temporary password</span><input type="password" formControlName="password" autocomplete="new-password"></label>
      <label class="f"><span class="req">Reason</span><input formControlName="reason" maxlength="1000"></label>
      <p class="nx-err" role="alert">{{ failure() }}</p>
      <div class="nx-actions"><button type="button" class="b" mat-dialog-close>Cancel</button><button type="submit" class="b p" [disabled]="form.invalid">Reset password</button></div>
    </form></mat-dialog-content>`
})
export class PasswordDialog {
  readonly data = inject<UserView>(MAT_DIALOG_DATA);
  private readonly dialog = inject(MatDialogRef<PasswordDialog, boolean>);
  private readonly api = inject(ApiService);
  readonly failure = signal('');
  readonly form = new FormGroup({ password: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(8)] }), reason: new FormControl('', { nonNullable: true, validators: Validators.required }) });

  async save(): Promise<void> {
    try {
      await this.api.resetPassword(this.data.id, this.form.getRawValue().password, this.form.getRawValue().reason);
      this.dialog.close(true);
    } catch (error) {
      this.failure.set(problem(error).message);
    }
  }
}

@Component({
  selector: 'app-users', imports: [Head, State, Tag, DatePipe],
  template: `
    <app-head title="Users" [text]="count('Active') + ' active, ' + count('Locked') + ' locked'">@if (canManage) { <button type="button" class="b p" (click)="edit(null)">Create user</button> }</app-head>
    <div class="nx-filter"><input type="search" placeholder="Search" aria-label="Search users" (input)="text.set($any($event.target).value)"></div>
    <app-state [loading]="users.loading()" [error]="users.error()" [empty]="!!users.value() && !shown().length" text="No user matches." />
    @if (shown().length) {
      <div class="sc"><table class="stack"><thead><tr><th>User</th><th>Roles</th><th>Last sign-in</th><th>Status</th><th></th></tr></thead><tbody>
        @for (user of shown(); track user.id) {
          <tr><td data-l="User"><b>{{ user.name }}</b><br><span class="mu">{{ user.id }}{{ user.employeeId ? ', ' + user.employeeId : '' }}</span></td><td data-l="Roles">{{ user.roles.join(', ') }}</td><td data-l="Last sign-in"><span class="nw">{{ user.lastLoginAt | date: time }}</span>@if (!user.hasPassword) { <span class="mu sm">No password yet</span> }</td><td data-l="Status"><app-tag [value]="user.status" /></td>
            <td>@if (canManage) { <div class="row"><button type="button" class="b s" (click)="edit(user)">Edit</button><button type="button" class="b s t" (click)="reset(user)">Reset password</button>@if (user.id !== session.user()?.id) { <button type="button" class="b s t" (click)="status(user)">{{ user.status === 'Inactive' ? 'Activate' : 'Deactivate' }}</button> }</div> }</td></tr>
        }
      </tbody></table></div>
    }`
})
export class Users {
  private readonly api = inject(ApiService);
  private readonly ui = inject(Ui);
  private readonly dialogs = inject(MatDialog);
  readonly session = inject(SessionStore);
  readonly canManage = this.session.may('user.manage');
  readonly time = TIME;
  readonly text = signal('');
  readonly users = new Loader(() => this.api.users());
  readonly shown = computed(() => (this.users.value() ?? []).filter(user => `${user.name} ${user.id} ${user.roles.join(' ')} ${user.email}`.toLowerCase().includes(this.text().toLowerCase())));

  constructor() {
    void this.users.load();
  }

  count = (status: string) => (this.users.value() ?? []).filter(user => user.status === status).length;

  async edit(user: UserView | null): Promise<void> {
    try {
      const roles = (await this.api.roles()).map(role => role.name);
      if (await firstValueFrom(this.dialogs.open(UserDialog, { data: { user, roles }, width: '680px', maxWidth: '94vw', panelClass: 'nx-dialog' }).afterClosed())) {
        this.ui.toast('The user was saved.');
        await this.users.load();
      }
    } catch (error) {
      this.ui.fail(error);
    }
  }

  async reset(user: UserView): Promise<void> {
    if (await firstValueFrom(this.dialogs.open(PasswordDialog, { data: user, width: '520px', maxWidth: '94vw', panelClass: 'nx-dialog' }).afterClosed())) {
      this.ui.toast('The password was reset.');
      await this.users.load();
    }
  }

  async status(user: UserView): Promise<void> {
    const next = user.status === 'Inactive' ? 'Active' : 'Inactive';
    if (await this.ui.ask({ title: `${next === 'Active' ? 'Activate' : 'Deactivate'} ${user.name}`, text: next === 'Inactive' ? 'The user is signed out at once. Records and the audit trail stay.' : undefined, ok: 'Confirm', tone: next === 'Active' ? 'g' : 'r', comment: { label: 'Reason', required: true }, run: answer => this.api.userStatus(user.id, next, answer.comment) })) {
      await this.users.load();
    }
  }
}
