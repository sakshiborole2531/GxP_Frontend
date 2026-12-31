import { Component, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { ApiService } from '../core/api';
import { DynamicForm } from '../shared/dynamic-form';
import { Head, Loader, State, Ui } from '../shared/ui';

@Component({
  selector: 'app-record-new', imports: [Head, State, DynamicForm],
  template: `
    <app-state [loading]="page.loading()" [error]="page.error()" />
    @if (page.value(); as page) {
      <app-head [title]="'New ' + page.layout.name" text="Fields with an asterisk are required to submit. A draft can be saved at any time." [crumbs]="[['My applications', '/app/applications'], [page.app.application.name, '/app/applications/' + id()]]" />
      <div class="card fcard">
        <app-dynamic-form [layout]="page.layout" [initial]="page.view" [applicationId]="id()" />
        <div class="row mt"><span class="sp"></span><button type="button" class="b t" (click)="leave()">Cancel</button><button type="button" class="b" [disabled]="busy()" (click)="save(false)">Save draft</button>
          <button type="button" class="b p" [disabled]="busy()" (click)="save(true)">Submit for approval</button></div>
      </div>
    }`
})
export class RecordNew {
  private readonly api = inject(ApiService);
  private readonly ui = inject(Ui);
  private readonly router = inject(Router);
  readonly id = input.required<string>();
  readonly form = input<string>();
  readonly formId = computed(() => this.form() ?? '');
  readonly busy = signal(false);
  private readonly body = viewChild(DynamicForm);

  readonly page = new Loader(async () => {
    const [app, view] = await Promise.all([this.api.application(this.id()), this.api.blank(this.id(), this.formId())]);
    return { app, view, layout: app.forms.find(form => form.layout.id === this.formId())!.layout };
  });

  constructor() {
    effect(() => {
      this.id();
      this.formId();
      void this.page.load();
    });
  }

  leave = () => this.router.navigate(['/app/applications', this.id()]);

  async save(submit: boolean): Promise<void> {
    const body = this.body()!;
    this.busy.set(true);
    try {
      if (submit && !(await body.check())) {
        this.ui.toast('Check the marked fields.', true);
        return;
      }
      const saved = await this.api.createRecord(this.id(), this.formId(), body.data());
      if (submit) {
        try {
          await this.api.submitRecord(saved.id, saved.version);
        } catch (error) {
          // The draft exists. It opens so that the problem can be corrected there.
          this.ui.fail(error);
          await this.router.navigate(['/app/records', saved.id]);
          return;
        }
      }
      this.ui.toast(saved.id + (submit ? ' was submitted.' : ' was saved as a draft.'));
      await this.router.navigate(['/app/records', saved.id]);
    } catch (error) {
      body.accept(error);
    } finally {
      this.busy.set(false);
    }
  }
}
