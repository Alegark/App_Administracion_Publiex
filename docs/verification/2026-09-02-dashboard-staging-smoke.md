# F6-A — Smoke autenticado de Dashboard en staging

Fecha de ejecución: 2026-09-01 (hora local; Cloudflare registra el 2026-09-02
UTC)

Worker: `publiex-admin`

URL: <https://publiex-admin.publiex.workers.dev/>

Sesión: Cloudflare Access autenticada

Versión Wrangler: `4b0b7adc-e4b7-43e4-84b2-c3cc950ee873`

Commit del Worker: `2b0751e`

## Métricas y datos

El Dashboard consultó `GET /api/v1/dashboard` con el fixture sintético de pago
ya existente en staging. Mostró:

- Ventas del mes: `$1.23`.
- Por cobrar: `$0.00`.
- Pedidos pendientes: `0`.
- Hechos por entregar: `0`.
- Actividad reciente del pedido y del pago sintéticos.

El gráfico de septiembre 2026 presentó un punto por cada día del período y
marcas semanales `1`, `7`, `14`, `21`, `28` más el último día `30`; el día con
venta mostró `$1.23` y los demás quedaron en cero. No se crearon ni alteraron
fixtures durante este corte.

## Acciones y moneda

- `Nuevo pedido` abrió el formulario de alta sin guardar datos.
- `Nueva cotización` abrió el formulario de alta sin guardar datos.
- `Ver todos` abrió la lista de Pedidos y se pudo volver al Dashboard.
- El selector `BsF` convirtió la métrica a `123,62 BsF`; volver a `USD`
  restauró `$1.23`.

Estas acciones se probaron sin enviar formularios ni cambiar Turso. Las
mutaciones de negocio iniciadas desde esos formularios quedan como smoke
separado cuando se necesite validar un fixture controlado.

## Responsive y consola

Con viewport explícito de `393×852`, el Dashboard conservó las métricas, las
acciones rápidas y la navegación. El navegador reportó `innerWidth=394`,
`body.scrollWidth=378`, `documentElement.scrollWidth=378` y
`clientWidth=378`; no hubo overflow horizontal. Los logs para `error` y `warn`
terminaron en `[]` tanto en escritorio como en móvil.

## Verificación automatizada y límites

El pipeline `pnpm check` del Worker desplegado está en verde: 64 pruebas de
`api-contract`, 10 de `domain`, 19 de `ui`, 324 de `admin-ui`, 271 de
`api-worker` y 1 de inventario; typecheck, lint, formato, build, dry-run de
Wrangler y escaneo del bundle correctos.

No se aplicaron migraciones, no se tocó producción, Supabase, R2 ni datos reales.
La validación de acciones que crean pedidos/cotizaciones y las alertas con un
conjunto de datos más amplio siguen fuera de este smoke. El rollback inmediato
es la versión anterior `1b7b1b0c-3797-4f82-b24a-039d7d33e9e2`.
