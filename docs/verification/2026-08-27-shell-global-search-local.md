# Shell-A1 — búsqueda global agrupada (local)

Fecha: 2026-08-27  
Entorno: árbol local de integración; sin cambios en staging, producción o la web pública

## Alcance

- El buscador del shell dejó de ser un campo sin comportamiento y ahora espera
  una consulta de al menos dos caracteres con debounce de 220 ms.
- Los resultados se consultan mediante los contratos privados existentes y se
  agrupan en `Clientes`, `Pedidos`, `Cotizaciones` y `Productos`.
- Clientes y productos reutilizan sus búsquedas server-side existentes.
- Pedidos y cotizaciones aceptan `q` además de `customer_id` y buscan en el
  identificador, número de documento y snapshots de cliente/contacto. No se
  exponen snapshots privados en las respuestas resumidas.
- Cada resultado ofrece una acción `Ver` que abre el módulo correspondiente;
  la selección profunda de un registro y el smoke autenticado remoto quedan
  para un corte posterior.
- El panel tiene estados de carga, vacío, error y fallo parcial, es navegable
  por teclado mediante controles nativos y no se abre para sesiones no
  autorizadas.

## Archivos principales

- `apps/admin-ui/src/app/GlobalSearch.tsx`
- `apps/admin-ui/src/app/GlobalSearch.css`
- `apps/admin-ui/src/app/global-search-state.ts`
- `apps/api-worker/src/order-repository.ts`
- `apps/api-worker/src/quote-repository.ts`
- `packages/api-contract/src/index.ts`

## Verificación

Pruebas focales:

```text
pnpm.cmd --filter @publiex/admin-ui test -- --run src/app/GlobalSearch.test.tsx
pnpm.cmd --filter @publiex/api-worker test -- --run src/order-repository.test.ts src/quote-repository.test.ts
```

Resultado: correcto. La suite Admin UI queda en 244 pruebas y la del Worker en
175; los tests del contrato (43), dominio (10) y UI (17) también pasan.

Pipeline integrado:

```text
pnpm.cmd check
```

Resultado: correcto. Estructura (21 rutas), lint (0 errores), formato,
TypeScript, 489 pruebas, build Vite, Wrangler dry-run y escaneo del bundle
terminan satisfactoriamente. Se conserva únicamente el warning no bloqueante
de Fast Refresh ya existente en `CustomerDetailPage.tsx`; el build conserva
el aviso conocido de chunk mayor a 500 kB.

No hubo navegador automatizado disponible en esta ejecución, por lo que esta
nota no afirma un smoke visual autenticado. La revisión visual pendiente debe
comprobar el panel en escritorio, tablet y 393 px con una sesión de staging.

## Seguridad y rollback

- El navegador solo llama al Worker; no recibe credenciales de Turso ni R2.
- Las consultas se validan con una allowlist de parámetros y límite de 100
  caracteres para `q`.
- No se creó migración ni se modificaron datos o servicios externos.
- Para revertir el corte, retirar el componente y sus estilos/estado, restaurar
  `q` de los tipos/parsers y eliminar los predicados de búsqueda añadidos a los
  repositorios y sus pruebas.

