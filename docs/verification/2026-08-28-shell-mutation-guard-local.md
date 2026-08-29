# Verificación local — Shell-A4 bloqueo de mutaciones sin conexión

Fecha: 2026-08-28  
Entorno: árbol local de integración; sin cambios en staging, producción o la
web pública

## Alcance

- `apps/admin-ui/src/app/mutation-guard.ts` expone una única guardia para
  mutaciones. Rechaza antes de invocar `fetch` cuando el navegador informa
  `navigator.onLine === false` y devuelve `OfflineMutationError` con código
  `OFFLINE`, estado `0`, marca `retryable` y el mensaje:
  `Sin conexión. No se guardó ningún cambio. Conecta internet y vuelve a intentarlo.`
- Si la red desaparece mientras la solicitud está en curso, el mismo error se
  presenta únicamente cuando el navegador confirma el estado offline. Otros
  fallos conservan el error original para el manejo específico de cada módulo.
- La guardia se usa en todas las mutaciones de Clientes, Productos (incluidas
  categorías y metadatos de imágenes), Cotizaciones, Pedidos, Pagos, Marketing,
  Configuración y Página web. Las lecturas no se bloquean por esta utilidad.
- Las vistas principales usan el mensaje accionable y conservan el borrador;
  el usuario debe reintentar de forma explícita al recuperar conexión. No se
  creó cola local, outbox operativo, almacenamiento persistente ni reintento
  automático.

## Archivos principales

- `apps/admin-ui/src/app/mutation-guard.ts`
- `apps/admin-ui/src/app/mutation-guard.test.ts`
- `apps/admin-ui/src/app/mutation-guard.integration.test.ts`
- Clientes `*-api.ts` de los módulos de escritura
- Vistas de Clientes, Productos, Pedidos, Cotizaciones, Pagos, Marketing,
  Configuración y Página web para el mensaje offline

## Verificación automática

Pruebas focales:

```text
pnpm.cmd --filter @publiex/admin-ui test -- --run src/app/mutation-guard.test.ts src/app/mutation-guard.integration.test.ts src/features/products/products-api.test.ts src/features/settings/settings-api.test.ts src/features/web/web-api.test.ts src/features/marketing/marketing-api.test.ts src/features/orders/orders-api.test.ts src/features/quotes/quotes-api.test.ts
```

Resultado: 48 archivos y 269 pruebas de Admin UI aprobadas. La prueba de
integración recorre una mutación representativa por módulo y confirma que no se
invoca `fetch` estando offline.

Pipeline integrado:

```text
pnpm.cmd check
```

Resultado:

- estructura: 21 rutas requeridas presentes;
- lint: 0 errores y un warning preexistente de Fast Refresh en
  `CustomerDetailPage.tsx`;
- formato y TypeScript: aprobados;
- pruebas: 51 contrato + 10 dominio + 17 UI + 269 Admin UI + 201 Worker =
  **548 aprobadas**;
- build Vite y Wrangler `--dry-run`: aprobados;
- escaneo del bundle: 3 archivos sin marcadores de secretos.

## Seguridad, UX y rollback

- El navegador nunca recibe credenciales de Turso o R2 y no se introdujo
  almacenamiento local operativo.
- El guardia no afirma que el servidor rechazó una operación: comunica que la
  solicitud no se envió o que se perdió la conexión antes de confirmarla.
- Las claves `Idempotency-Key` siguen siendo responsabilidad de cada cliente;
  el guardia no las regenera ni hace reintentos en segundo plano.
- Para revertir este subcorte, retirar las llamadas a `fetchMutation`, la
  utilidad y sus pruebas; las rutas del Worker y los contratos permanecen sin
  cambios.

Este cierre es exclusivamente local. No crea recursos Cloudflare, no modifica
Turso/R2, no despliega, no toca la web pública y no hace commit ni push.
