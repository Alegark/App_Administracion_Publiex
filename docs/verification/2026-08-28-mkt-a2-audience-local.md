# Verificación local MKT-A2 — vista previa de audiencia

**Fecha:** 2026-08-28  
**Entorno:** árbol de trabajo local, sin despliegue  
**Alcance:** vista previa server-side de audiencias de Marketing

## Resultado

El corte MKT-A2 queda verificado localmente. La nueva superficie calcula una
audiencia de clientes con correo utilizable desde Turso a través del Worker,
aplica filtros combinables y la muestra en un panel responsive. La fecha de
corte se obtiene del reloj del servidor y la respuesta está protegida por un
contrato estricto.

## Implementado

- Contrato `MarketingAudienceQuery`/`MarketingAudienceResponse` con allowlist de
  parámetros, rechazo de duplicados, límites, fechas y enteros seguros.
- Segmentos `all`, inactividad de 3/6/12 meses calendario y días personalizados
  (1–3650), más gasto histórico mínimo en centavos USD y pedidos mínimos.
- Repositorio Worker con agregación server-side de clientes y pedidos, exclusión
  de clientes archivados o con correo inválido, orden estable y paginación.
- Ruta privada `GET /api/v1/marketing/audience` con respuestas `401`, `400`,
  `405` y `503` uniformes.
- Cliente API tipado y panel de Marketing con chips accesibles, filtros
  combinables, estados de cálculo/error/vacío, reintento y diseño responsive.
- No se guardan segmentos, no se crean destinatarios, no se envían campañas, no
  se integra proveedor/outbox y no se calcula atribución comercial en este corte.

## Comandos ejecutados

| Comprobación | Resultado |
| --- | --- |
| `pnpm.cmd --filter @publiex/api-contract test -- marketing-audience-validators.test.ts` | 9 archivos / 46 pruebas, OK |
| `pnpm.cmd --filter @publiex/api-worker exec vitest run src/marketing-audience-repository.test.ts --reporter=dot` | 1 archivo / 3 pruebas, OK |
| `pnpm.cmd --filter @publiex/api-worker exec vitest run src/index.test.ts --reporter=dot` | 1 archivo / 35 pruebas, OK |
| `pnpm.cmd --filter @publiex/admin-ui exec vitest run src/features/marketing/marketing-api.test.ts src/features/marketing/MarketingPage.test.tsx --reporter=dot` | 2 archivos / 8 pruebas, OK |
| `pnpm.cmd check` | estructura, lint, formato, typecheck, 501 pruebas, builds, Wrangler dry-run y bundle scan, OK |

El lint conserva únicamente el warning preexistente de Fast Refresh en
`apps/admin-ui/src/features/customers/CustomerDetailPage.tsx`; no fue introducido
por este corte. El build de Vite mantiene el warning informativo de chunk mayor
de 500 kB.

## Límites de la evidencia

La verificación es local y no demuestra staging, producción, Turso remoto, R2,
proveedor de correo ni la web pública. En este entorno no se ejecutó un smoke
visual autenticado mediante navegador; la cobertura responsive queda respaldada
por los estilos `@media`, el render de UI y el pipeline. Es necesario un smoke
visual autenticado antes de declarar MKT-A2 operativo fuera de local.

## Rollback

El corte es aditivo y local. Para revertirlo sin tocar datos ni servicios
externos, retirar los archivos del contrato/repositorio, las exportaciones de la
ruta, el cliente/UI, sus pruebas y esta evidencia; no se ejecutó ninguna
migración nueva ni se modificó staging.
