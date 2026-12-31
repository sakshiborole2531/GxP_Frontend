/** Types of the API. They follow the Java records in com.gxp.appstudio.web. */
export type Data = Record<string, unknown>;

export interface Page<T> { items: T[]; total: number; page: number; size: number }

export interface Me { id: string; name: string; email: string; roles: string[]; permissions: string[]; mustChangePassword: boolean }
export interface Session { token: string; expiresAt: string; user: Me }

export interface Usage {
  applicationId: string; name: string; version: string; status: string; records: number; inProgress: number; canCreate: boolean; readOnly: boolean; description: string; canOpen: boolean;
}

export interface Column { k: string; l: string; t: string; req?: unknown; opts?: string[]; src?: string; total?: unknown }
export interface Field {
  id: string; k: string; l: string; t: string; w?: number | string; help?: string; opts?: string[]; cols?: Column[]; at?: string; min?: unknown; max?: unknown; ph?: string;
}
export interface Layout { id: string; name: string; fields: Field[]; steps: string[]; signature: boolean; recall: boolean; buttons: { id: string; name: string }[] }
export interface FormInfo { layout: Layout; canCreate: boolean }
export interface AppVersion { version: string; notes: string; publishedBy: string; publishedAt: string; hash: string }
export interface AppDetail {
  application: { id: string; code: string; name: string; description: string; status: string; liveVersion: string; grantOnly: boolean };
  readOnly: boolean; canOpen: boolean; canExport: boolean; forms: FormInfo[]; versions: AppVersion[];
}

export interface FieldState { visible: boolean; readOnly: boolean; required: boolean; locked: boolean }
export interface FormView { data: Data; states: Record<string, FieldState>; options: Record<string, string[]>; errors: Record<string, string> }

export interface RecordRow {
  id: string; applicationId: string; formId: string; formName: string; subject: string; status: string; department: string; plant: string; createdBy: string; updatedAt: string; waitingFor: string;
}
export interface RecordEntity {
  id: string; applicationId: string; formId: string; versionNo: string; revision: number; status: string; subject: string; data: Data; locked: boolean; createdBy: string; createdAt: string; version: number;
}
export interface TaskView {
  id: number; name: string; waitingFor: string; meaning: string; signature: boolean; justification: boolean; dueAt: string; overdue: boolean; mine: boolean; onBehalfOf: string | null; status: string;
  decidedBy: string | null; decidedAt: string | null; comment: string; revision: number;
}
export interface HistoryLine { id: number; at: string; userId: string; action: string; comment: string }
export interface Signature { id: string; userId: string; userName: string; meaning: string; comment: string; signedAt: number; revision: string; valid: boolean }
export interface Actions { edit: boolean; submit: boolean; recall: boolean; withdraw: boolean; revise: boolean; reassign: boolean }
export interface RecordDetail {
  record: RecordEntity; formName: string; readOnly: boolean; layout: Layout; form: FormView; tasks: TaskView[]; history: HistoryLine[]; signatures: Signature[]; actions: Actions; activeStep: string | null;
}
export interface Saved { id: string; status: string; version: number }
export type Decision = 'APPROVE' | 'RETURN' | 'REJECT';
export interface InboxTask {
  recordId: string; application: string; subject: string; step: string; createdBy: string; dueAt: string; status: string; onBehalfOf: string | null; decidedAt: string | null;
}

export interface Order {
  id: string; status: string; scheduleStatus: string; plant: string; product: string; unit: string; salesOrder: string; processOrder: string; batchNumber: string; productionLine: string; shift: string;
  plannedStart: string | null; plannedEnd: string | null; plannedQuantity: number | null; actualStart: string | null; actualEnd: string | null; actualQuantity: number | null; capacityPercent: number | null;
  conflicts: string[]; createdBy: string; version: number;
}
export interface Line { name: string; capacityPerDay: number | null; unit: string; peakPercent: number; orders: Order[] }

export interface InventoryItem {
  id: number; kind: string; code: string; name: string; category: string; plant: string; location: string; serialNo: string; status: string; gxpCritical: boolean; responsible: string;
  nextDue: string | null; updatedBy: string; updatedAt: string; version: number;
}
export interface InventoryView { item: InventoryItem; next: string[] }

export interface UserView {
  id: string; name: string; employeeId: string; email: string; status: string; roles: string[]; hasPassword: boolean; mustChangePassword: boolean; lastLoginAt: string | null; version: number;
}
export interface Person { id: string; name: string; role: string }
export interface Role { name: string; description: string; scope: string; permissions: string[] }
export interface MasterItem { id: number; type: string; code: string; name: string; parentCode: string; status: string; attributes: Data; version: number }
export interface Grant {
  id: number; userId: string; applicationId: string; formId: string; capabilities: string; blocked: boolean; expiresOn: string | null; reason: string; grantedBy: string; grantedAt: string; status: string;
}
export interface Delegation { id: number; fromUser: string; toUser: string; applicationId: string; startsOn: string; endsOn: string; reason: string; ended: boolean }
export interface Notice { id: number; at: string; kind: string; message: string; recordId: string; read: boolean }

export interface AuditEntry {
  seq: number; atMs: number; userId: string; action: string; applicationId: string; reference: string; field: string; oldValue: string; newValue: string; reason: string; hash: string;
}
export interface ChainCheck { valid: boolean; entries: number; brokenAt: number }
export interface StepTime { application: string; step: string; decided: number; averageHours: number; decidedLate: number; open: number; openOverdue: number }
export interface Month { application: string; month: string; submitted: number; approved: number }

export interface Candidate { key: string; code: string; name: string; version: string; liveVersion: string; state: string; problems: string[] }
export interface Release {
  id: number; code: string; name: string; version: string; notes: string; hash: string; requestedBy: string; requestedAt: string; status: string; decidedBy: string | null; decidedAt: string | null; comment: string;
  rowVersion: number;
}

/** The error format of the API. */
export interface Problem { status: number; code: string; message: string; fields: Record<string, string>; traceId: string }
