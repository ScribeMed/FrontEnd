import { Routes } from '@angular/router';
import { adminGuard } from './core/admin.guard';
import { authGuard } from './core/auth.guard';

export const routes: Routes = [
  { path: 'login', loadComponent: () => import('./pages/login/login.component').then((m) => m.LoginComponent) },
  { path: 'register', loadComponent: () => import('./pages/register/register.component').then((m) => m.RegisterComponent) },
  {
    path: 'dashboard',
    loadComponent: () => import('./pages/dashboard/dashboard.component').then((m) => m.DashboardComponent),
    canMatch: [authGuard],
  },
  {
    path: 'grabacion',
    loadComponent: () => import('./pages/grabacion/grabacion.component').then((m) => m.GrabacionComponent),
    canMatch: [authGuard],
  },
  {
    path: 'pacientes',
    loadComponent: () => import('./pages/pacientes/pacientes.component').then((m) => m.PacientesComponent),
    canMatch: [authGuard],
  },
  {
    path: 'pacientes/:id',
    loadComponent: () =>
      import('./pages/paciente-detalle/paciente-detalle.component').then(
        (m) => m.PacienteDetalleComponent
      ),
    canMatch: [authGuard],
  },
  {
    path: 'consultas/:id',
    loadComponent: () =>
      import('./pages/consulta-detalle/consulta-detalle.component').then(
        (m) => m.ConsultaDetalleComponent
      ),
    canMatch: [authGuard],
  },
  {
    path: 'admin',
    loadComponent: () => import('./pages/admin/admin.component').then((m) => m.AdminComponent),
    canMatch: [authGuard, adminGuard],
  },
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  { path: '**', redirectTo: 'dashboard' },
];
