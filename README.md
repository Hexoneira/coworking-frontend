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

Aplicación de gestión de espacios y recursos compartidos construida con Next.js App Router, React, TypeScript y Tailwind CSS. Incluye un BFF same-origin que puede operar contra mocks locales en desarrollo o contra `coworking-api` en producción.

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

## Ejecutar en modo mock

Configura `.env.local` tomando como base [`.env.example`](.env.example) y conserva:

```env
API_MODE=mock
```

Credenciales de prueba:

| Rol | Documento | Contraseña |
| --- | --- | --- |
| Miembro | `20232020172` | `clave-temporal-segura` |
| Administración global | `1000000001` | `temporal-admin-2026` |
| Administración de grupo | `1000000002` | `grupo-admin-2026` |

Los valores `MOCK_*_PASSWORD` solo pertenecen al modo mock y nunca se usan en producción.

## Ejecutar contra FastAPI

1. Inicia los servicios de backend desde `../coworking-api`:

   ```bash
   docker compose up --build
   ```

2. Configura el frontend:

   ```env
   API_MODE=proxy
   COWORKING_API_URL=http://localhost:8000
   ```

3. Inicia la aplicación con `corepack pnpm dev`. El BFF reenvía cookies, CSRF, idempotencia, trazabilidad y, exclusivamente para los enlaces de pase de invitado, el bearer token que vive en el fragmento de la URL.

`API_MODE` debe ser exactamente `mock` o `proxy`; no existe fallback automático. En producción, solo se permite `proxy`.

## Contenedor de producción

Construye y ejecuta el frontend con el BFF configurado para FastAPI:

```bash
docker build -t coworking-frontend .
docker run --rm -p 3000:3000 -e API_MODE=proxy -e COWORKING_API_URL=http://host.docker.internal:8000 coworking-frontend
```

En Linux, sustituye `host.docker.internal` por una URL que el contenedor pueda resolver hacia la API.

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
- `src/features/workspace/`: carnet digital, navegación por permisos, grupos, usuarios, membresías e interfaces operativas.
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

- Base visual con tokens La Planta Común, fuentes autoalojadas, contraste revisado y modo claro/oscuro.
- Primitivas accesibles y estados compartidos de carga, vacío, error y éxito.
- Cliente OpenAPI tipado con pruebas unitarias de transporte y errores.
- BFF bajo `/api/v1/*` con allowlist, validación de configuración en runtime, CSRF, idempotencia, cookies, errores `application/problem+json` y mocks solo para desarrollo/test.
- Flujos de autenticación, carnet QR temporal, reservas, préstamos, inventario, membresías, invitaciones, convivencia, reportes, acceso, grupos y usuarios.
- Restricciones de navegación alineadas con los roles del contrato; el backend conserva la autorización definitiva.
- CI para instalación, lint, typegen, typecheck, pruebas unitarias y build; imagen de producción reproducible mediante Docker.
- La raíz dirige a la vista inicial de la sesión; las rutas operativas requieren una sesión válida y rol administrativo. La protección real de datos corresponde al backend.
- La verificación final contra FastAPI requiere PostgreSQL y Redis del backend en ejecución. En modo mock, los flujos pueden verificarse sin esas dependencias.

## Autor

**GLUD — Grupo GNU/Linux de la Universidad Distrital**

Universidad Distrital Francisco José de Caldas

Proyecto desarrollado para Bases de Datos, 2026-3.

## Licencia

Este proyecto se distribuye bajo la licencia MIT. Consulta [LICENSE](LICENSE).

<p align="center">
  <img src="https://capsule-render.vercel.app/api?type=waving&color=0:bb9af7,100:7aa2f7&height=110&section=footer" alt="Footer" />
</p>
