import { HttpClient, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, firstValueFrom, throwError } from 'rxjs';
import { API } from './config';
import { Me, Session } from './models';

const TOKEN = 'appstudio.token';
const USER = 'appstudio.user';
const RENEW_BEFORE = 5 * 60_000;

/** The signed-in person. The token lives in this browser tab only and ends with it. */
@Injectable({ providedIn: 'root' })
export class SessionStore {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API);
  private readonly router = inject(Router);
  private expires = 0;
  private lastAction = Date.now();

  readonly user = signal<Me | null>(this.restore());
  readonly initials = computed(() => (this.user()?.name ?? '').split(' ').map(part => part[0]).join('').slice(0, 2).toUpperCase());

  constructor() {
    for (const event of ['pointerdown', 'keydown']) {
      addEventListener(event, () => (this.lastAction = Date.now()), { passive: true });
    }
    setInterval(() => this.renew(), 60_000);
  }

  private restore(): Me | null {
    this.expires = this.token ? Date.now() + RENEW_BEFORE : 0;
    return this.token ? JSON.parse(sessionStorage.getItem(USER) ?? 'null') : null;
  }

  get token(): string | null {
    return sessionStorage.getItem(TOKEN);
  }

  may(...permissions: string[]): boolean {
    return permissions.some(permission => this.user()?.permissions.includes(permission));
  }

  private accept(session: Session): void {
    sessionStorage.setItem(TOKEN, session.token);
    sessionStorage.setItem(USER, JSON.stringify(session.user));
    this.expires = Date.parse(session.expiresAt);
    this.user.set(session.user);
  }

  async signIn(userId: string, password: string): Promise<Me> {
    const session = await firstValueFrom(this.http.post<Session>(`${this.api}/auth/login`, { userId, password }));
    this.accept(session);
    return session.user;
  }

  async changePassword(current: string, next: string): Promise<void> {
    this.accept(await firstValueFrom(this.http.post<Session>(`${this.api}/auth/password`, { current, next })));
  }

  async signOut(): Promise<void> {
    try {
      await firstValueFrom(this.http.post(`${this.api}/auth/logout`, {}));
    } catch {
      // The token may have ended already. The browser forgets it in any case.
    }
    this.forget();
  }

  forget(message = ''): void {
    sessionStorage.removeItem(TOKEN);
    sessionStorage.removeItem(USER);
    sessionStorage.removeItem('gxp-logged-in');
    this.user.set(null);
    void this.router.navigate(['/app/login'], { state: { message } });
  }

  /** Renews the token while the person works. Without any action the sign-in ends. */
  private renew(): void {
    if (!this.user() || Date.now() < this.expires - RENEW_BEFORE) {
      return;
    }
    if (Date.now() - this.lastAction < RENEW_BEFORE * 2) {
      this.http.post<Session>(`${this.api}/auth/refresh`, {}).subscribe({ next: session => this.accept(session), error: () => undefined });
    } else if (Date.now() > this.expires) {
      this.forget('You were signed out because there was no activity.');
    }
  }
}

export const tokenInterceptor: HttpInterceptorFn = (request, next) => {
  const session = inject(SessionStore);
  const own = request.url.startsWith(inject(API));
  const token = session.token;
  const sent = own && token ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : request;
  return next(sent).pipe(catchError((error: HttpErrorResponse) => {
    if (own && error.status === 401 && session.user() && !request.url.endsWith('/auth/login')) {
      session.forget('Your sign-in has ended. Sign in again.');
    }
    return throwError(() => error);
  }));
};

export const signedIn: CanActivateFn = (route, state) => {
  const user = inject(SessionStore).user();
  const router = inject(Router);
  if (!user) {
    return router.createUrlTree(['/app/login'], { queryParams: { next: state.url } });
  }
  if (user.mustChangePassword) {
    return router.createUrlTree(['/app/password']);
  }
  const needed = route.data['any'] as string[] | undefined;
  return !needed || needed.some(permission => user.permissions.includes(permission)) || router.createUrlTree(['/app/dashboard']);
};
