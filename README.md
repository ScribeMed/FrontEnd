# FrontEnd - ScribeMed

Aplicación Angular del asistente clínico inteligente basado en NLP.

## Requisitos

- Node.js 18+ (probado con Node 24)
- Backend corriendo en `http://localhost:8000` (ver [BackEnd](../BackEnd))

## Setup rápido

```powershell
npm install
npm start          # http://localhost:4200
```

## Verificación

```powershell
npx ng build              # build de producción
npx playwright test       # E2E (5 pruebas; requiere API + ng serve)
```

## Estructura

```
FrontEnd/src/app/
├── core/                    # Servicios transversales
│   ├── auth.service.ts      # Login/register JWT + storage
│   ├── auth.guard.ts        # Guard de sesion (authGuard)
│   ├── admin.guard.ts       # Guard de rol admin (adminGuard)
│   ├── admin.service.ts     # Metricas, auditoria, config y usuarios (HU23/24/25/29/30)
│   ├── audio.service.ts     # Captura de audio del microfono
│   ├── consulta.service.ts  # Consultas, transcripcion, historia, FHIR, PDF
│   └── paciente.service.ts  # Pacientes y sus consultas
├── pages/
│   ├── login/               # Inicio de sesion (HU01)
│   ├── register/            # Registro con rol
│   ├── dashboard/           # Panel del medico + aviso de sincronizacion (HU27)
│   ├── grabacion/           # Paciente -> captura -> transcripcion -> historia (HU08/16/19)
│   ├── pacientes/           # Lista con buscador en vivo
│   ├── paciente-detalle/    # Ficha del paciente y sus consultas
│   ├── consulta-detalle/    # Transcripcion, entidades, edicion y confirmacion (HU04/11/20/21/26)
│   └── admin/               # Panel admin: metricas, auditoria, configuracion (HU23/24/25/29/30)
├── shared/
│   ├── icon.component.ts    # Iconos Material Symbols
│   └── layout.component.ts  # Shell con sidebar responsive
├── app.routes.ts            # Rutas (lazy loading + guards)
└── app.config.ts            # Providers (router, HttpClient)
```

## Rutas

| Ruta | Componente | Acceso |
|------|-----------|--------|
| `/login` | LoginComponent | Público |
| `/register` | RegisterComponent | Público |
| `/dashboard` | DashboardComponent | Requiere sesión (authGuard) |
| `/grabacion` | GrabacionComponent | Requiere sesión |
| `/pacientes` | PacientesComponent | Requiere sesión |
| `/pacientes/:id` | PacienteDetalleComponent | Requiere sesión |
| `/consultas/:id` | ConsultaDetalleComponent | Requiere sesión |
| `/admin` | AdminComponent | Rol admin (adminGuard) |

## Stack

- Angular 22 (standalone components, signals)
- TypeScript 6
- ReactiveForms para formularios
- HttpClient para comunicación con la API

## Estrategia Git

GitHub Flow: `main` → `develop` → `feature/*` (PR obligatorio, Conventional Commits).
