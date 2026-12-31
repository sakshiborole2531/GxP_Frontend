import { Component, inject, signal } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { ApiService } from '../core/api';
import { Head, Ui } from '../shared/ui';

@Component({
  selector: 'app-studio', imports: [Head, RouterLink], host: { '(window:message)': 'heard($event)' },
  template: `
    <app-head title="Studio" text="Your own design workspace: the original AppStudio with all of its designers. Records and users in it are samples for testing."><span class="sm mu" role="status">{{ state() }}</span><button type="button" class="b" (click)="reset()">Start over</button><a class="b p" routerLink="/app/releases">Release to live use</a></app-head>
    @if (open()) { <iframe class="nx-studio" title="AppStudio designer" [src]="address"></iframe> }`
})
export class Studio {
  private readonly api = inject(ApiService);
  private readonly ui = inject(Ui);
  readonly address = inject(DomSanitizer).bypassSecurityTrustResourceUrl('/studio/host.html');
  readonly open = signal(true);
  readonly state = signal('');

  heard(event: MessageEvent<{ studio?: string }>): void {
    if (event.origin !== location.origin || !event.data?.studio) return;
    this.state.set(event.data.studio === 'saved' ? 'Workspace saved on the server' : 'Saving failed. Your last changes are only in this browser.');
  }

  async reset(): Promise<void> {
    if (await this.ui.ask({ title: 'Start over with the sample workspace', text: 'Every design in your workspace is deleted. Live applications are not affected.', ok: 'Delete my workspace', tone: 'r', comment: { label: 'Reason', required: true }, run: answer => this.api.resetStudio(answer.comment) })) {
      this.open.set(false);
      Object.keys(localStorage).filter(key => key.startsWith('gxp-')).forEach(key => localStorage.removeItem(key));
      setTimeout(() => this.open.set(true));
    }
  }
}
