import { DatePipe } from '@angular/common';
import { Component, computed, inject, Injectable, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { problem } from '../core/api';

export interface Ask {
  title: string;
  text?: string;
  ok: string;
  tone?: 'p' | 'g' | 'r';
  comment?: { label: string; required: boolean };
  password?: { meaning: string };
  choice?: { label: string; options: { id: string; name: string }[] };
  /** Does the work while the dialog is open, so a refused password or missing comment can be corrected at once. */
  run: (answer: { comment: string; password: string; choice: string }) => Promise<unknown>;
}

@Component({
  selector: 'app-ask', imports: [MatDialogModule, FormsModule],
  template: `
    <h2 mat-dialog-title>{{ ask.title }}</h2>
    <mat-dialog-content>
      <form (ngSubmit)="go()" #form="ngForm" novalidate>
        @if (ask.text) { <p class="mb">{{ ask.text }}</p> }
        @if (ask.choice; as choice) {
          <label class="f"><span class="req">{{ choice.label }}</span>
            <select name="choice" [(ngModel)]="answer.choice" [class.nx-bad-field]="errors()['choice']"><option value="">Select</option>
              @for (option of choice.options; track option.id) { <option [value]="option.id">{{ option.name }}</option> }
            </select>
            @if (errors()['choice']; as text) { <small class="nx-err">{{ text }}</small> }
          </label>
        }
        @if (ask.comment; as comment) {
          <label class="f"><span [class.req]="comment.required">{{ comment.label }}</span>
            <textarea name="comment" rows="3" maxlength="1000" [(ngModel)]="answer.comment" [class.nx-bad-field]="errors()['comment']"></textarea>
            @if (errors()['comment']; as text) { <small class="nx-err">{{ text }}</small> }
          </label>
        }
        @if (ask.password; as sign) {
          <div class="note mt">Your password is your electronic signature with the meaning <b>{{ sign.meaning }}</b>. It is legally binding like your handwritten signature.</div>
          <label class="f"><span class="req">Password</span>
            <input type="password" name="password" autocomplete="current-password" [(ngModel)]="answer.password" [class.nx-bad-field]="errors()['password']">
            @if (errors()['password']; as text) { <small class="nx-err">{{ text }}</small> }
          </label>
        }
        @if (failure()) { <p class="nx-err" role="alert">{{ failure() }}</p> }
        <div class="nx-actions">
          <button type="button" class="b" mat-dialog-close [disabled]="busy()">Cancel</button>
          <button type="submit" [class]="'b ' + (ask.tone ?? 'p')" [disabled]="busy()">{{ busy() ? 'Please wait' : ask.ok }}</button>
        </div>
      </form>
    </mat-dialog-content>`
})
export class AskDialog {
  readonly ask = inject<Ask>(MAT_DIALOG_DATA);
  private readonly dialog = inject(MatDialogRef<AskDialog, boolean>);
  readonly answer = { comment: '', password: '', choice: '' };
  readonly errors = signal<Record<string, string>>({});
  readonly failure = signal('');
  readonly busy = signal(false);

  async go(): Promise<void> {
    const missing: Record<string, string> = {};
    if (this.ask.choice && !this.answer.choice) missing['choice'] = 'Choose a value.';
    if (this.ask.comment?.required && !this.answer.comment.trim()) missing['comment'] = 'This is required.';
    if (this.ask.password && !this.answer.password) missing['password'] = 'Enter your password.';
    this.errors.set(missing);
    this.failure.set('');
    if (Object.keys(missing).length) return;
    this.busy.set(true);
    try {
      await this.ask.run({ ...this.answer, comment: this.answer.comment.trim() });
      this.dialog.close(true);
    } catch (error) {
      const { message, fields } = problem(error);
      this.answer.password = '';
      this.errors.set({ ...fields, ...(fields['reason'] ? { comment: fields['reason'] } : {}) });
      this.failure.set(message);
    } finally {
      this.busy.set(false);
    }
  }
}

@Injectable({ providedIn: 'root' })
export class Ui {
  private readonly dialogs = inject(MatDialog);
  private readonly bar = inject(MatSnackBar);

  toast(message: string, bad = false): void {
    this.bar.open(message, bad ? 'Close' : undefined, { duration: bad ? 9000 : 4000, horizontalPosition: 'right', panelClass: ['nx-toast', ...(bad ? ['nx-bad'] : [])], politeness: bad ? 'assertive' : 'polite' });
  }

  fail(error: unknown): void {
    this.toast(problem(error).message, true);
  }

  /** Resolves to true when the work was done. */
  async ask(ask: Ask): Promise<boolean> {
    return (await firstValueFrom(this.dialogs.open(AskDialog, { data: ask, width: '560px', maxWidth: '94vw', panelClass: 'nx-dialog' }).afterClosed())) === true;
  }
}

@Component({
  selector: 'app-head', imports: [RouterLink],
  template: `
    <div class="hd cmp">
      <div>
        <nav class="bc" aria-label="Breadcrumb"><a routerLink="/app/dashboard">Home</a>
          @for (crumb of crumbs(); track crumb[0]) { <span aria-hidden="true">/</span> <a [routerLink]="crumb[1]">{{ crumb[0] }}</a> }
        </nav>
        <div class="ht"><h1>{{ title() }}</h1></div>
        @if (text()) { <p>{{ text() }}</p> }
      </div>
      <div class="row"><ng-content /></div>
    </div>`
})
export class Head {
  readonly title = input.required<string>();
  readonly text = input('');
  readonly crumbs = input<[string, string][]>([]);
}

const GREEN = ['Approved', 'Released', 'Active', 'In use', 'Live', 'Completed', 'Published'];
const YELLOW = ['In progress', 'Returned', 'Open', 'Pending', 'Awaiting approval', 'Under calibration', 'Ready', 'Release requested', 'On hold'];
const RED = ['Rejected', 'Overdue', 'Locked', 'Do not use', 'Blocked'];
const DARK = ['Withdrawn', 'Retired', 'Inactive', 'Revoked', 'Expired', 'Deactivated', 'Cancelled'];

@Component({ selector: 'app-tag', template: '<span [class]="style()">{{ value() }}</span>' })
export class Tag {
  readonly value = input.required<string>();
  readonly style = computed(() => 'tg ' + (GREEN.includes(this.value()) ? 'g' : YELLOW.includes(this.value()) ? 'y' : RED.includes(this.value()) ? 'r' : DARK.includes(this.value()) ? 'k' : ''));
}

/** Loading, error and empty state of a list. */
@Component({
  selector: 'app-state',
  template: `
    @if (loading()) { <div class="em" role="status">Loading.</div> }
    @else if (error()) { <div class="note y" role="alert">{{ error() }}</div> }
    @else if (empty()) { <div class="em">{{ text() }}</div> }`
})
export class State {
  readonly loading = input(false);
  readonly error = input('');
  readonly empty = input(false);
  readonly text = input('Nothing here yet.');
}

export const DATE = 'dd MMM yyyy';
export const TIME = 'dd MMM yyyy HH:mm';

/** Holds the result of a request together with its loading and error state. */
export class Loader<T> {
  readonly value = signal<T | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  private round = 0;

  constructor(private readonly request: () => Promise<T>) {}

  /** Can be called from an effect: reading the own state here must not make the effect run again. */
  async load(): Promise<T | null> {
    const round = ++this.round;
    this.loading.set(untracked(this.value) === null);
    this.error.set('');
    try {
      const value = await untracked(this.request);
      if (round === this.round) {
        this.value.set(value);
      }
      return value;
    } catch (error) {
      if (round === this.round) {
        this.error.set(problem(error).message);
      }
      return null;
    } finally {
      if (round === this.round) {
        this.loading.set(false);
      }
    }
  }
}

export { DatePipe };
