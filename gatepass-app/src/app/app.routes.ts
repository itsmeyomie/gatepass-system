import { Routes } from '@angular/router';
import { authGuard, guestGuard, roleGuard } from './core/guards/auth.guard';
import { subscriptionGuard } from './core/guards/subscription.guard';
import { platformGuard } from './core/guards/platform.guard';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./features/auth/login/login').then((m) => m.Login),
    canActivate: [guestGuard],
  },
  {
    path: 'signup',
    loadComponent: () => import('./features/auth/signup/signup').then((m) => m.Signup),
    canActivate: [guestGuard],
  },
  {
    path: '',
    loadComponent: () => import('./layout/main-layout/main-layout').then((m) => m.MainLayout),
    canActivate: [authGuard],
    canActivateChild: [subscriptionGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'dashboard',
        loadComponent: () => import('./features/dashboard/dashboard').then((m) => m.Dashboard),
        canActivate: [roleGuard],
        data: { permission: 'dashboard' },
      },
      {
        path: 'visitors',
        loadComponent: () => import('./features/visitors/visitor-list/visitor-list').then((m) => m.VisitorList),
        canActivate: [roleGuard],
        data: { permission: 'visitors.list' },
      },
      {
        path: 'visitors/register',
        loadComponent: () => import('./features/visitors/visitor-register/visitor-register').then((m) => m.VisitorRegister),
        canActivate: [roleGuard],
        data: { permission: 'visitors.register' },
      },
      {
        path: 'visitors/:id',
        loadComponent: () => import('./features/visitors/visitor-detail/visitor-detail').then((m) => m.VisitorDetail),
        canActivate: [roleGuard],
        data: { permission: 'visitors.list' },
      },
      {
        path: 'approvals',
        loadComponent: () => import('./features/approvals/approval-list/approval-list').then((m) => m.ApprovalList),
        canActivate: [roleGuard],
        data: { permission: 'approvals' },
      },
      {
        path: 'vehicles',
        loadComponent: () => import('./features/vehicles/vehicle-list/vehicle-list').then((m) => m.VehicleList),
        canActivate: [roleGuard],
        data: { permission: 'vehicles.list' },
      },
      {
        path: 'vehicles/register',
        loadComponent: () => import('./features/vehicles/vehicle-register/vehicle-register').then((m) => m.VehicleRegister),
        canActivate: [roleGuard],
        data: { permission: 'vehicles.register' },
      },
      {
        path: 'plate-recognition',
        loadComponent: () => import('./features/plate-recognition/plate-recognition').then((m) => m.PlateRecognition),
        canActivate: [roleGuard],
        data: { permission: 'plateRecognition' },
      },
      {
        path: 'live-captures',
        loadComponent: () =>
          import('./features/live-plate-captures/live-plate-captures').then((m) => m.LivePlateCaptures),
        canActivate: [roleGuard],
        data: { permission: 'plateCaptures' },
      },
      {
        path: 'gate-passes',
        loadComponent: () => import('./features/gate-passes/gate-pass-list/gate-pass-list').then((m) => m.GatePassList),
        canActivate: [roleGuard],
        data: { permission: 'gatePasses' },
      },
      {
        path: 'employees',
        loadComponent: () => import('./features/employees/employee-list/employee-list').then((m) => m.EmployeeList),
        canActivate: [roleGuard],
        data: { permission: 'employees' },
      },
      {
        path: 'reports',
        loadComponent: () => import('./features/reports/reports').then((m) => m.Reports),
        canActivate: [roleGuard],
        data: { permission: 'reports' },
      },
      {
        path: 'resources',
        loadComponent: () =>
          import('./features/resources/resource-center/resource-center').then((m) => m.ResourceCenter),
        canActivate: [roleGuard],
        data: { permission: 'resources' },
      },
      {
        path: 'admin/users',
        loadComponent: () => import('./features/admin/user-management/user-management').then((m) => m.UserManagement),
        canActivate: [roleGuard],
        data: { permission: 'users.manage' },
      },
      {
        path: 'admin/departments',
        loadComponent: () =>
          import('./features/admin/department-management/department-management').then((m) => m.DepartmentManagement),
        canActivate: [roleGuard],
        data: { permission: 'departments.manage' },
      },
      {
        path: 'admin/settings',
        loadComponent: () => import('./features/admin/system-config/system-config').then((m) => m.SystemConfig),
        canActivate: [roleGuard],
        data: { permission: 'system.config' },
      },
      {
        path: 'billing',
        loadComponent: () => import('./features/billing/billing').then((m) => m.Billing),
        canActivate: [roleGuard],
        data: { permission: 'billing' },
      },
      {
        path: 'billing/callback',
        loadComponent: () =>
          import('./features/billing/billing-callback/billing-callback').then((m) => m.BillingCallback),
        canActivate: [roleGuard],
        data: { permission: 'billing' },
      },
    ],
  },
  {
    path: 'platform',
    loadComponent: () => import('./features/platform/platform-shell/platform-shell').then((m) => m.PlatformShell),
    canActivate: [platformGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'organizations' },
      {
        path: 'organizations',
        loadComponent: () => import('./features/platform/org-list/org-list').then((m) => m.OrgList),
      },
    ],
  },
  {
    path: 'forbidden',
    loadComponent: () => import('./features/misc/forbidden/forbidden').then((m) => m.Forbidden),
  },
  { path: '**', redirectTo: '' },
];
