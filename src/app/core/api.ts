import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API } from './config';
import {
  AppDetail, AuditEntry, Candidate, ChainCheck, Data, Decision, Delegation, FormView, Grant, InboxTask, InventoryItem, InventoryView, Line, MasterItem, Month, Notice, Order, Page, Person, Problem,
  RecordDetail, RecordRow, Release, Role, Saved, StepTime, Usage, UserView
} from './models';

type Query = Record<string, string | number | boolean | null | undefined>;

/** Reads the problem out of any failed call, also when there was no answer at all. */
export function problem(error: unknown): Problem {
  if (error instanceof HttpErrorResponse) {
    if (error.error && typeof error.error === 'object' && 'message' in error.error && 'fields' in error.error) {
      return error.error as Problem;
    }
    const message = error.status === 0 ? 'The server cannot be reached. Check the connection and try again.' : `The server answered with an error (${error.status}).`;
    return { status: error.status, code: 'HTTP', message, fields: {}, traceId: '' };
  }
  return { status: 0, code: 'CLIENT', message: String(error), fields: {}, traceId: '' };
}

/** All calls of the API in one place. */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly base = inject(API);

  private get<T>(path: string, query: Query = {}): Promise<T> {
    const params: Record<string, string> = {};
    for (const [key, value] of Object.entries(query)) {
      if (value !== null && value !== undefined && value !== '') {
        params[key] = String(value);
      }
    }
    return firstValueFrom(this.http.get<T>(this.base + path, { params }));
  }

  private post<T>(path: string, body: unknown = {}): Promise<T> {
    return firstValueFrom(this.http.post<T>(this.base + path, body));
  }

  private put<T>(path: string, body: unknown): Promise<T> {
    return firstValueFrom(this.http.put<T>(this.base + path, body));
  }

  private id(value: string | number): string {
    return encodeURIComponent(value);
  }

  /** Files need the token in a header, so they are fetched and then handed to the browser. */
  async download(path: string, query: Record<string, string> = {}, name = 'download'): Promise<void> {
    const answer = await firstValueFrom(this.http.get(this.base + path, { params: query, responseType: 'blob', observe: 'response' }));
    const given = /filename\*=UTF-8''([^;]+)|filename="?([^";]+)/i.exec(answer.headers.get('Content-Disposition') ?? '');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(answer.body!);
    link.download = given ? decodeURIComponent(given[1] ?? given[2]) : name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  }

  // applications
  applications = () => this.get<Usage[]>('/applications');
  application = (id: string) => this.get<AppDetail>(`/applications/${this.id(id)}`);
  setApplicationStatus = (id: string, status: string, reason: string) => this.post(`/applications/${this.id(id)}/status`, { status, reason });
  grants = (id: string) => this.get<Grant[]>(`/applications/${this.id(id)}/grants`);
  grant = (id: string, body: object) => this.post<Grant>(`/applications/${this.id(id)}/grants`, body);
  revokeGrant = (id: number, reason: string) => this.post(`/grants/${id}/revoke`, { reason });

  // records
  records = (query: Query) => this.get<Page<RecordRow>>('/records', query);
  record = (id: string) => this.get<RecordDetail>(`/records/${this.id(id)}`);
  recordAudit = (id: string) => this.get<AuditEntry[]>(`/records/${this.id(id)}/audit`);
  blank = (applicationId: string, formId: string) => this.get<FormView>('/records/blank', { applicationId, formId });
  evaluate = (applicationId: string, formId: string, recordId: string | null, data: Data, check: boolean) =>
    this.post<FormView>('/records/evaluate', { applicationId, formId, recordId, data, check });
  createRecord = (applicationId: string, formId: string, data: Data) => this.post<Saved>('/records', { applicationId, formId, data });
  saveRecord = (id: string, version: number, data: Data, reason: string) => this.put<Saved>(`/records/${this.id(id)}`, { version, data, reason });
  submitRecord = (id: string, version: number) => this.post<Saved>(`/records/${this.id(id)}/submit`, { version });
  decide = (id: string, body: { taskId: number; version: number; decision: Decision; comment: string; password: string; data: Data }) => this.post<Saved>(`/records/${this.id(id)}/decision`, body);
  recordAction = (id: string, action: 'recall' | 'withdraw' | 'revision', version: number, reason: string) => this.post<Saved>(`/records/${this.id(id)}/${action}`, { version, reason });
  reassign = (id: string, taskId: number, to: string, reason: string) => this.post(`/records/${this.id(id)}/reassign`, { taskId, to, reason });
  runFlow = (id: string, flow: string) => this.post<{ created: number }>(`/records/${this.id(id)}/flows/${this.id(flow)}`);
  upload(file: File): Promise<Data> {
    const body = new FormData();
    body.append('file', file);
    return this.post<Data>('/attachments', body);
  }

  // inbox
  tasks = (view: 'pending' | 'decided') => this.get<InboxTask[]>('/tasks', { view });
  delegations = () => this.get<Delegation[]>('/delegations');
  delegate = (body: object) => this.post<Delegation>('/delegations', body);
  endDelegation = (id: number) => this.post(`/delegations/${id}/end`);
  notifications = () => this.get<{ unread: number; items: Notice[] }>('/notifications');
  markRead = () => this.post('/notifications/read');
  people = () => this.get<Person[]>('/people');

  // orders
  orders = (query: Query) => this.get<Order[]>('/orders', query);
  order = (id: string) => this.get<Order>(`/orders/${this.id(id)}`);
  orderApplication = () => this.get<{ id: string }>('/orders/application');
  lines = (from: string, to: string) => this.get<Line[]>('/orders/lines', { from, to });
  createOrder = (body: object) => this.post<Order>('/orders', body);
  updateOrder = (id: string, body: object) => this.put<Order>(`/orders/${this.id(id)}`, body);
  submitOrder = (id: string, version: number) => this.post<Order>(`/orders/${this.id(id)}/submit`, { version });
  withdrawOrder = (id: string, version: number, reason: string) => this.post<Order>(`/orders/${this.id(id)}/withdraw`, { version, reason });

  // inventory
  inventory = (query: Query) => this.get<Page<InventoryItem>>('/inventory', query);
  inventoryItem = (id: number) => this.get<InventoryView>(`/inventory/${id}`);
  createItem = (body: object) => this.post<InventoryView>('/inventory', body);
  updateItem = (id: number, body: object) => this.put<InventoryView>(`/inventory/${id}`, body);
  moveItem = (id: number, status: string, version: number, reason: string) => this.post<InventoryView>(`/inventory/${id}/status`, { status, version, reason });

  // administration
  users = () => this.get<UserView[]>('/users');
  createUser = (body: object) => this.post<UserView>('/users', body);
  updateUser = (id: string, body: object) => this.put<UserView>(`/users/${this.id(id)}`, body);
  userStatus = (id: string, status: string, reason: string) => this.post<UserView>(`/users/${this.id(id)}/status`, { status, reason });
  resetPassword = (id: string, password: string, reason: string) => this.post(`/users/${this.id(id)}/password`, { password, reason });
  roles = () => this.get<Role[]>('/roles');
  permissions = () => this.get<Record<string, string>>('/permissions');
  changeRole = (name: string, permissions: string[], reason: string) => this.put<Role>(`/roles/${this.id(name)}`, { permissions, reason });
  masterTypes = () => this.get<Record<string, number>>('/masters');
  master = (type: string) => this.get<MasterItem[]>(`/masters/${this.id(type)}`);
  createMaster = (type: string, body: object) => this.post<MasterItem>(`/masters/${this.id(type)}`, body);
  updateMaster = (id: number, body: object) => this.put<MasterItem>(`/masters/items/${id}`, body);

  // compliance and reports
  audit = (query: Query) => this.get<Page<AuditEntry>>('/audit', query);
  auditActions = () => this.get<string[]>('/audit/actions');
  verifyAudit = () => this.post<ChainCheck>('/audit/verify');
  serviceTimes = () => this.get<StepTime[]>('/reports/service-times');
  throughput = () => this.get<Month[]>('/reports/throughput');

  // studio
  candidates = () => this.get<Candidate[]>('/studio/candidates');
  releases = () => this.get<Release[]>('/studio/releases');
  requestRelease = (key: string, notes: string) => this.post<Release>('/studio/releases', { key, notes });
  decideRelease = (id: number, body: { approve: boolean; comment: string; version: number; password: string }) => this.post<Release>(`/studio/releases/${id}/decision`, body);
  resetStudio = (reason: string) => this.post('/studio/reset', { reason });
}
