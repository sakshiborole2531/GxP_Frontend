import { Routes } from '@angular/router';
import { signedIn } from './core/session';

const STUDIO = ['app.create', 'app.design', 'wf.design', 'app.publish', 'val.edit', 'val.review', 'val.approve', 'change.manage', 'integ.manage', 'repo.manage', 'admin.config'];

export const routes: Routes = [
  { path: 'app/login', title: 'Sign in', loadComponent: () => import('./pages/login').then(m => m.Login) },
  { path: 'app/password', title: 'Change password', loadComponent: () => import('./pages/password').then(m => m.Password) },
  {
    path: 'app', loadComponent: () => import('./pages/shell').then(m => m.Shell),
    children: [
      { path: 'dashboard', title: 'Dashboard', canActivate: [signedIn], loadComponent: () => import('./pages/dashboard').then(m => m.Dashboard) },
      { path: 'applications', title: 'My applications', canActivate: [signedIn], loadComponent: () => import('./pages/applications').then(m => m.Applications) },
      { path: 'applications/:id', title: 'Application', canActivate: [signedIn], loadComponent: () => import('./pages/application').then(m => m.ApplicationPage) },
      { path: 'applications/:id/new', title: 'New record', canActivate: [signedIn], loadComponent: () => import('./pages/record-new').then(m => m.RecordNew) },
      { path: 'records/:id', title: 'Record', canActivate: [signedIn], loadComponent: () => import('./pages/record').then(m => m.RecordPage) },
      { path: 'inbox', title: 'My inbox', canActivate: [signedIn], loadComponent: () => import('./pages/inbox').then(m => m.Inbox) },
      { path: 'notifications', title: 'Notifications', canActivate: [signedIn], loadComponent: () => import('./pages/notifications').then(m => m.Notifications) },
      { path: 'orders', title: 'Orders', canActivate: [signedIn], loadComponent: () => import('./pages/orders').then(m => m.Orders) },
      { path: 'lines', title: 'Line schedule', canActivate: [signedIn], loadComponent: () => import('./pages/lines').then(m => m.Lines) },
      { path: 'inventory', title: 'Inventory', canActivate: [signedIn], data: { any: ['record.view', 'master.edit'] }, loadComponent: () => import('./pages/inventory').then(m => m.Inventory) },
      { path: 'reports', title: 'Reports', canActivate: [signedIn], data: { any: ['export', 'audit.view'] }, loadComponent: () => import('./pages/reports').then(m => m.Reports) },
      { path: 'masters', title: 'Master data', canActivate: [signedIn], loadComponent: () => import('./pages/masters').then(m => m.Masters) },
      { path: 'audit', title: 'Audit trail', canActivate: [signedIn], data: { any: ['audit.view'] }, loadComponent: () => import('./pages/audit').then(m => m.Audit) },
      { path: 'users', title: 'Users', canActivate: [signedIn], data: { any: ['user.manage', 'audit.view'] }, loadComponent: () => import('./pages/users').then(m => m.Users) },
      { path: 'roles', title: 'Roles and permissions', canActivate: [signedIn], loadComponent: () => import('./pages/roles').then(m => m.Roles) },
      { path: 'studio', title: 'Studio', canActivate: [signedIn], data: { any: STUDIO }, loadComponent: () => import('./pages/studio').then(m => m.Studio) },
      { path: 'releases', title: 'Releases', canActivate: [signedIn], data: { any: STUDIO }, loadComponent: () => import('./pages/releases').then(m => m.Releases) },
      { path: '**', redirectTo: 'dashboard' }
    ]
  },
  { path: '**', redirectTo: 'app/dashboard' }
];
