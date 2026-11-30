<p align="center">
  <img src="https://capsule-render.vercel.app/api?type=waving&color=0:7aa2f7,100:bb9af7&height=190&section=header&text=Coworking-UD&fontSize=54&fontColor=ffffff&animation=fadeIn" alt="Coworking-UD" />
</p>

<p align="center">
  <img src="docs/assets/logo-principal.svg" width="150" alt="Logotipo de Coworking-UD" />
</p>

<p align="center">
  <a href="https://git.io/typing-svg"><img src="https://readme-typing-svg.demolab.com?font=Fira+Code&weight=500&size=20&pause=1000&color=7AA2F7&center=true&vCenter=true&width=660&lines=Frontend+de+Coworking-UD;Next.js+%C2%B7+React+%C2%B7+TypeScript;Espacios+y+recursos+compartidos" alt="Presentación de Coworking-UD" /></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-16.4.6-24283b?style=for-the-badge&logo=nextdotjs&logoColor=7aa2f7" alt="Next.js 16.4.6" />
  <img src="https://img.shields.io/badge/React-19.3.0-24283b?style=for-the-badge&logo=react&logoColor=7dcfff" alt="React 19.3.0" />
  <img src="https://img.shields.io/badge/TypeScript-Strict-24283b?style=for-the-badge&logo=typescript&logoColor=7aa2f7" alt="TypeScript strict" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-4.3.3-24283b?style=for-the-badge&logo=tailwindcss&logoColor=7dcfff" alt="Tailwind CSS 4.3.3" />
</p>

<p align="center">
  <img src="https://img.shields.io/badge/pnpm-11.22.0-24283b?style=for-the-badge&logo=pnpm&logoColor=e0af68" alt="pnpm 11.22.0" />
  <img src="https://img.shields.io/badge/Node.js-24.16.0-24283b?style=for-the-badge&logo=nodedotjs&logoColor=9ece6a" alt="Node.js 24.16.0" />
  <img src="https://img.shields.io/badge/Licencia-MIT-24283b?style=for-the-badge&logo=opensourceinitiative&logoColor=bb9af7" alt="Licencia MIT" />
  <img src="https://img.shields.io/badge/Autor-GLUD-24283b?style=for-the-badge&logo=linux&logoColor=73daca" alt="Autor GLUD" />
</p>

> Frontend del sistema integral de espacios y recursos compartidos de la Universidad Distrital

Aplicación creada con Next.js App Router, React, TypeScript y Tailwind CSS. Incluye la autenticación y una primera navegación responsive para el carnet y las vistas operativas; estas últimas son demostrativas hasta que exista una API de dominio.

## Stack

- **Framework:** Next.js 16.4.6 con App Router y Turbopack.
- **UI:** React 19.3.0 y Tailwind CSS 4.3.3.
- **Tipado:** TypeScript en modo estricto.
- **Calidad inicial:** ESLint, TypeScript y build de producción.
- **Gestor:** pnpm 11.22.0 mediante Corepack.
- **Runtime:** Node.js 24.16.0.

## Inicio rápido

Instala las dependencias:

```bash
corepack pnpm install
```

Inicia el servidor de desarrollo:

```bash
corepack pnpm dev
```

Abre [http://localhost:3000](http://localhost:3000) en el navegador.

## Comandos

```bash
corepack pnpm dev
corepack pnpm lint
corepack pnpm exec next typegen
corepack pnpm exec tsc --noEmit
corepack pnpm test
corepack pnpm build
corepack pnpm start
```

## Contrato OpenAPI

Los tipos HTTP se generan desde `../coworking-docs/openapi/openapi.yaml` y quedan versionados en `src/lib/api/schema.d.ts`. Para regenerarlos después de un cambio acordado del contrato:

```bash
corepack pnpm gen:api
```

CI no necesita la carpeta hermana de documentación. El cliente HTTP usa cookies same-origin, `cache: "no-store"`, CSRF, idempotencia en memoria y errores `application/problem+json`.

## Variables de entorno (BFF)

Configura `.env.local` tomando como base [`.env.example`](.env.example):

- `API_MODE`: `mock` (solo desarrollo o pruebas) o `proxy` (obligatorio en producción). No existe fallback automático a mocks.
- `COWORKING_API_URL`: URL base de `coworking-api` (por ejemplo `http://localhost:8000`). Es obligatoria en runtime cuando `API_MODE=proxy`, pero **no** se requiere durante `next build`.
- `MOCK_MEMBER_PASSWORD` y `MOCK_ADMIN_PASSWORD`: credenciales ficticias exclusivas del mock local. No se usan en producción ni sustituyen cuentas reales.

> **Integración real pendiente:** `coworking-api` aún no está disponible, por lo que el BFF de autenticación está validado con pruebas unitarias sobre `fetch` simulado y modo `mock` acotado; la verificación contra FastAPI + PostgreSQL se ejecutará en cuanto el servicio esté operativo.

## Autenticación: base técnica

`src/features/auth/` contiene esquemas Zod, servicios, hooks de formulario, errores y navegación segura. `src/proxy.ts` actúa únicamente como primera barrera por presencia de cookie; no demuestra que la sesión sea válida ni reemplaza la autorización de FastAPI.

La interfaz de login y cambio de contraseña usa estos hooks y servicios. Incluye validación, errores, mostrar/ocultar clave, estados de envío y navegación segura.

## Estructura

- `src/app/login/`: acceso con documento universitario y contraseña.
- `src/app/cambiar-clave/`: cambio obligatorio de contraseña temporal.
- `src/app/`: rutas, layout, Route Handler BFF (`/api/v1/[[...path]]`) y tokens globales.
- `src/components/ui/`: primitivas de botones, campos y tarjetas.
- `src/components/shared/`: estados compartidos, badges y selector de tema.
- `src/lib/api/`: esquema generado, cliente HTTP, idempotencia y errores.
- `src/lib/bff/`: configuración en runtime, allowlist, proxy y mocks de autenticación, usuarios y grupos.
- `src/features/auth/`: esquemas, servicios, hooks y navegación de autenticación.
- `src/features/auth/components/`: presentación responsive de login y cambio de contraseña.
- `src/features/workspace/`: carnet digital de muestra, navegación de sesión, directorio real de usuarios/grupos y vistas operativas ilustrativas.
- `src/proxy.ts`: primera barrera de navegación por presencia de cookie.
- `public/brand/`: logotipos y favicon oficiales del manual de marca.
- `docs/adr/`: decisiones de arquitectura.
- `docs/assets/`: recursos usados por la documentación.
- `.github/workflows/`: validación continua del repositorio.

## Flujo de trabajo

1. Crea una rama corta `feat/...`, `fix/...` o `chore/...` desde `main`.
2. Mantén cada PR limitada a un issue o flujo.
3. Exige una aprobación de la otra persona del equipo y CI en verde.
4. Integra mediante merge commit, sin squash, rebase ni force-push sobre trabajo publicado.

## Documentación

- [ADR 001 — BFF, mocks y caché](docs/adr/001-bff-mocks-cache.md).
- [Flujo de trabajo y decisiones pendientes del contrato](docs/CONTRATO-DECISIONES.md).

El contrato funcional de backend se mantiene fuera de este repositorio, en `../coworking-docs/CONTRATO-BACKEND.md`, con su OpenAPI en `../coworking-docs/openapi/openapi.yaml`.

## Estado actual

- Base visual con tokens La Planta Común, fuentes autoalojadas y modo claro/oscuro.
- Primitivas accesibles y estados compartidos de carga, vacío, error y éxito.
- Cliente OpenAPI tipado con pruebas unitarias de transporte y errores.
- BFF de autenticación bajo `/api/v1/auth/*` con allowlist, validación de configuración en runtime y mocks dinámicos solo para desarrollo/test.
- Base headless e interfaz responsive de autenticación con pruebas unitarias y barrera inicial `proxy.ts`.
- Directorio real de usuarios y grupos con superadmin, creación de grupo, administradores y membresías.
- Carnet digital con QR de demostración no válido, resumen, inventario, miembros, invitados, convivencia y solicitudes con datos no persistentes.
- CI para instalación, peers, lint, typegen, typecheck, pruebas unitarias y build.
- La raíz dirige a la vista inicial de la sesión; las rutas operativas requieren una sesión válida y rol administrativo. La protección real de datos corresponde al backend.
- Las vistas de grupos, usuarios y miembros consultan el directorio mock. Las demás vistas operativas siguen siendo demostraciones no persistentes.
- Sin pruebas E2E visuales, Docker ni despliegue configurado.

## Autor

**GLUD — Grupo GNU/Linux de la Universidad Distrital**

Universidad Distrital Francisco José de Caldas

Proyecto desarrollado para Bases de Datos, 2026-3.

## Licencia

Este proyecto se distribuye bajo la licencia MIT. Consulta [LICENSE](LICENSE).

<p align="center">
  <img src="https://capsule-render.vercel.app/api?type=waving&color=0:bb9af7,100:7aa2f7&height=110&section=footer" alt="Footer" />
</p>
