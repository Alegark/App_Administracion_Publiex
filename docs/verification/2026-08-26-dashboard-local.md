# Verificación local — F6-A Dashboard operativo

**Fecha:** 2026-08-26  
**Entorno:** rama de integración local  
**Alcance:** primer corte server-side del dashboard, sin despliegue remoto.

## Qué se verificó

- `GET /api/v1/dashboard` está protegido por Access y acepta únicamente el
  parámetro opcional `month` con formato `YYYY-MM`.
- El contrato valida la respuesta completa: métricas, ventas diarias,
  pedidos pendientes, alertas de atención, actividad reciente y oportunidades.
- El repositorio calcula las métricas desde Turso en unidades menores de dinero,
  completa todos los días del mes y limita las listas para evitar respuestas
  sin acotar.
- Las alertas usan las reglas del dominio: pedidos hechos con más de tres días,
  saldos pendientes, cotizaciones abiertas con más de tres días y clientes sin
  compra durante seis meses.
- El dashboard de Admin UI consume el cliente API tipado, muestra estados de
  carga/error/vacío, permite reintentar y respeta el selector USD/VES.
- Se eliminó el módulo histórico de fixtures `dashboard-data.ts`; no se
  conservan datos de demostración en la pantalla.
- Los botones de las tarjetas navegan a destinos existentes; no se inventaron
  mutaciones ni nuevas rutas de negocio.

## Evidencia automatizada

`pnpm.cmd check` finalizó correctamente fuera del sandbox (el primer intento
aislado fue bloqueado por `spawn EPERM` de Vitest):

- estructura: 21 rutas requeridas presentes;
- lint: 0 errores; permanece únicamente el warning preexistente de Fast Refresh
  en `apps/admin-ui/src/features/customers/CustomerDetailPage.tsx:70`;
- formato: todas las rutas coinciden con Prettier;
- typecheck: los cinco proyectos pasan;
- tests: 403 en total — api-contract 27, domain 10, ui 17, admin-ui 202 y
  api-worker 147;
- build: Vite 1771 módulos; Wrangler dry-run con 35 archivos, 344.46 KiB de
  carga (54.04 KiB comprimidos);
- escaneo de bundle: 3 archivos inspeccionados, sin marcadores de secretos.

Los tests específicos del corte también pasaron: validadores del contrato,
repositorio server-side, ruta protegida del Worker, cliente API y render de
estados del dashboard.

El smoke HTTP local se ejecutó con Vite en `5173` y Wrangler en `8787` (la
configuración cargó `.dev.vars` sin imprimir valores):

- `/` → `200` (`Publiex Administrativo`);
- `/api/v1/health` → `200` con `service=publiex-admin` y `status=ok`;
- `/api/v1/control` → `401 UNAUTHORIZED` sin assertion Access;
- `/api/v1/dashboard` → `401 UNAUTHORIZED` sin assertion Access.

## Límites y seguridad

- No se aprovisionó ni modificó Turso remoto, R2, Supabase, Access, DNS o
  secretos.
- No se migraron datos ni se creó SQLite operativo; el repositorio usa el
  ejecutor Turso inyectado por el Worker.
- Ningún secreto llega al navegador y los importes permanecen en unidades
  menores hasta su formateo en la UI.
- Staging y producción siguen sin cambios. Esta evidencia no demuestra un
  despliegue remoto.

## Verificación visual

No fue posible ejecutar el smoke de viewport en navegador en este corte: las
herramientas locales de automatización disponibles no expusieron una sesión de
navegador utilizable. Por tanto, no se afirma validación visual autenticada en
393×852 ni en escritorio; queda como gate antes de marcar el módulo operativo
en staging.

## Rollback

El rollback local es reversible eliminando los archivos nuevos del dashboard,
revirtiendo sus cambios en `apps/api-worker/src/index.ts` y
`packages/api-contract/src/index.ts`, y restaurando el módulo histórico de
fixtures si se necesitara comparar comportamientos. No requiere rollback de
base de datos porque este corte no añade migraciones ni cambia datos remotos.

## Estado

F6-A queda **cerrado localmente**. Para declararlo operativo falta desplegar un
artefacto aprobado en staging, ejecutar smoke autenticado móvil/escritorio y
confirmar observabilidad. Informes, marketing, Web Analytics, eventos propios,
R2/imágenes y el PDF persistible continúan siendo cortes separados.
