import { Component, inject, signal } from '@angular/core';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { problem } from '../core/api';
import { SessionStore } from '../core/session';
import { Ui } from '../shared/ui';

function strong(control: AbstractControl<string>): ValidationErrors | null {
  const kinds = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter(kind => kind.test(control.value)).length;
  return control.value.length >= 8 && kinds >= 3 ? null : { weak: true };
}

@Component({
  selector: 'app-password', imports: [ReactiveFormsModule],
  template: `
    <main style="max-width:520px;margin:8vh auto;padding:0 16px"><div class="card">
      <h2>Change your password</h2>
      @if (session.user()?.mustChangePassword) { <p class="note y">Your password is temporary or older than 90 days. Choose a new one to continue.</p> }
      <form [formGroup]="form" (ngSubmit)="save()">
        <label class="f"><span class="req">Current password</span><input type="password" formControlName="current" autocomplete="current-password"></label>
        @if (tried() && form.controls.current.invalid) { <small class="nx-err">Enter the current password.</small> }
        <label class="f"><span class="req">New password</span><input type="password" formControlName="next" autocomplete="new-password"></label>
        <small class="mu">At least 8 characters with three of these: small letters, capital letters, digits, special characters.</small>
        @if (tried() && form.controls.next.invalid) { <small class="nx-err">The new password does not meet the rule.</small> }
        <label class="f"><span class="req">Repeat the new password</span><input type="password" formControlName="again" autocomplete="new-password"></label>
        @if (tried() && form.value.next !== form.value.again) { <small class="nx-err">The two entries are different.</small> }
        <p class="nx-err" role="alert">{{ error() }}</p>
        <div class="row mt"><button type="submit" class="b p" [disabled]="busy()">Change password</button><button type="button" class="b" (click)="session.signOut()">Sign out</button></div>
      </form></div></main>`
})
export class Password {
  readonly session = inject(SessionStore);
  private readonly router = inject(Router);
  private readonly ui = inject(Ui);
  readonly form = new FormGroup({
    current: new FormControl('', { nonNullable: true, validators: Validators.required }),
    next: new FormControl('', { nonNullable: true, validators: strong }),
    again: new FormControl('', { nonNullable: true })
  });
  readonly tried = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');

  async save(): Promise<void> {
    this.tried.set(true);
    const { current, next, again } = this.form.getRawValue();
    if (this.form.invalid || next !== again) return;
    this.busy.set(true);
    try {
      await this.session.changePassword(current, next);
      this.ui.toast('Your password was changed.');
      await this.router.navigateByUrl('/app/dashboard');
    } catch (error) {
      this.error.set(problem(error).message);
    } finally {
      this.busy.set(false);
    }
  }
}
