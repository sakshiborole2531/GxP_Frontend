import { Component, inject, input, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { problem } from '../core/api';
import { SessionStore } from '../core/session';

@Component({
  selector: 'app-login', imports: [ReactiveFormsModule],
  template: `
    <div id="login-screen" class="nx-login">
      <div class="lg-left">
        <div class="lg-brand">
          <svg viewBox="0 0 34 34" width="36" height="36" aria-hidden="true"><path d="M0 0h34v34H0z" fill="#0a1f44"/><path d="M6 9h22M6 15h13M6 21h22" stroke="#ffe600" stroke-width="2.6"/><path d="m18 25 4 4 7-8" stroke="#ffe600" stroke-width="2.6" fill="none"/></svg>
          <span>Enterprise GxP AppStudio</span>
        </div>
        <div class="lg-hero">
          <h2>Validated Low-Code Platform for Life Sciences</h2>
          <p>Design forms, workflows, and business rules with built-in electronic signatures, tamper-evident audit trails, and controlled GxP releases.</p>
          <div class="lg-badges"><span>21 CFR Part 11</span><span>EU GMP Annex 11</span><span>GAMP 5</span><span>ALCOA+</span></div>
        </div>
        <div class="lg-foot">Sample Pharma Ltd • Regulated Application Environment</div>
      </div>
      <div class="lg-right">
        <form class="lg-card" id="login-form" [formGroup]="form" (ngSubmit)="signIn()">
          <div class="lg-card-head"><h1>Welcome back</h1><p class="lg-sub">Sign in with your organization credentials to continue</p></div>
          <label class="f" for="lg-uid"><span class="req">User ID</span>
            <div class="lg-field"><svg class="lg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
              <input id="lg-uid" type="text" formControlName="userId" autocomplete="username" placeholder="Enter your user ID"></div>
            @if (tried() && form.controls.userId.invalid) { <small class="nx-err">Enter your user ID.</small> }
          </label>
          <label class="f" for="lg-pw"><span class="req">Password</span>
            <div class="lg-field"><svg class="lg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
              <input id="lg-pw" [type]="shown() ? 'text' : 'password'" formControlName="password" autocomplete="current-password" placeholder="Enter your password" (keyup)="caps($event)" (keydown)="caps($event)">
              <button type="button" class="lg-eye" [attr.aria-label]="shown() ? 'Hide password' : 'Show password'" [attr.title]="shown() ? 'Hide password' : 'Show password'" (click)="shown.set(!shown())"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg></button></div>
            @if (capsOn()) { <div class="lg-caps">Caps Lock is on</div> }
            @if (tried() && form.controls.password.invalid) { <small class="nx-err">Enter your password.</small> }
          </label>
          <div class="lg-opts"><label><input type="checkbox" formControlName="remember"> Remember my User ID</label><button type="button" class="lg-link" (click)="forgot()">Forgot password?</button></div>
          <p class="err" role="alert">{{ error() }}</p>
          @if (message()) { <p class="lg-info" role="status">{{ message() }}</p> }
          <button type="submit" class="lg-btn" [disabled]="busy()">{{ busy() ? 'Signing in' : 'Sign in' }}</button>
          <div class="lg-div">or</div>
          <button type="button" class="lg-sso" (click)="sso()">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 8h10M7 12h6M7 16h4"/></svg>
            <span>Sign in with SSO (Active Directory)</span>
          </button>
          <div class="lg-sec-note"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg><span>Authorized personnel only. All sign-in attempts are time-stamped and logged in the GxP audit trail.</span></div>
        </form>
      </div>
    </div>`
})
export class Login {
  private readonly session = inject(SessionStore);
  private readonly router = inject(Router);
  readonly next = input<string>();

  readonly form = new FormGroup({
    userId: new FormControl(localStorage.getItem('appstudio.remember') ?? '', { nonNullable: true, validators: Validators.required }),
    password: new FormControl('', { nonNullable: true, validators: Validators.required }),
    remember: new FormControl(!!localStorage.getItem('appstudio.remember'), { nonNullable: true })
  });
  readonly shown = signal(false);
  readonly capsOn = signal(false);
  readonly tried = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly message = signal<string>((history.state as { message?: string } | null)?.message ?? '');

  forgot(): void {
    this.error.set('');
    this.message.set('Please contact your Platform Administrator to reset your password.');
  }

  sso(): void {
    this.error.set('');
    this.message.set('Single Sign-On (Active Directory / SAML 2.0) is not configured here. Please sign in with your User ID and password.');
  }

  caps(event: KeyboardEvent): void {
    this.capsOn.set(event.getModifierState?.('CapsLock') ?? false);
  }

  async signIn(): Promise<void> {
    this.tried.set(true);
    if (this.form.invalid) return;
    const { userId, password, remember } = this.form.getRawValue();
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    try {
      const user = await this.session.signIn(userId, password);
      if (remember) localStorage.setItem('appstudio.remember', userId);
      else localStorage.removeItem('appstudio.remember');
      const next = this.next();
      await this.router.navigateByUrl(user.mustChangePassword ? '/app/password' : next?.startsWith('/app/') ? next : '/app/dashboard');
    } catch (error) {
      this.error.set(problem(error).message);
      this.form.controls.password.reset();
      this.tried.set(false);
    } finally {
      this.busy.set(false);
    }
  }
}
