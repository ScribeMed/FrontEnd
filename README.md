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

## Estructura

```
FrontEnd/src/app/
├── core/           # Servicios transversales
│   ├── auth.service.ts    # Login/register JWT + storage
│   └── auth.guard.ts      # Guard de rutas autenticadas
├── pages/
│   ├── login/             # Pantalla de inicio de sesion
│   ├── register/          # Pantalla de registro
│   └── dashboard/         # Panel del medico
├── app.routes.ts          # Rutas (lazy loading + guard)
└── app.config.ts          # Providers (router, HttpClient)
```

## Rutas

| Ruta | Componente | Acceso |
|------|-----------|--------|
| `/login` | LoginComponent | Público |
| `/register` | RegisterComponent | Público |
| `/dashboard` | DashboardComponent | Requiere sesión (authGuard) |

## Stack

- Angular 22 (standalone components, signals)
- TypeScript 6
- ReactiveForms para formularios
- HttpClient para comunicación con la API

## Estrategia Git

GitHub Flow: `main` → `develop` → `feature/*` (PR obligatorio, Conventional Commits).
