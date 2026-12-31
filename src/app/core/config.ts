import { InjectionToken } from '@angular/core';

/** Address of the API. The default is the server that delivers this page; override it in app.config.ts for another set-up. */
export const API = new InjectionToken<string>('API', { providedIn: 'root', factory: () => '/api/v1' });
