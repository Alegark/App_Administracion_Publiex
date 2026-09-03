# F8-A4 — Controles visibles honestos y cierre seguro de mutaciones

Fecha: 2026-09-02  
Alcance: auditoría local del administrativo; no se hicieron escrituras remotas,
despliegues ni cambios en `Alegark/CatalogoPubliex`, Vercel o producción.

## Auditoría por superficie

| Superficie | Controles revisados | Resultado |
|---|---|---|
| Shell, Dashboard y búsqueda | navegación principal, moneda, menú `Nuevo`, búsqueda y reintentos | Navegan, cambian estado o ejecutan la consulta correspondiente; los accesos rápidos de cliente/producto conservan sus intents explícitos |
| Clientes | alta/edición, filtros, ficha, notas, contacto, archivo y reintentos | Acciones conectadas a estado local, navegación, `mailto:`, WhatsApp o mutaciones reales; no se renderiza correo sin dirección válida |
| Productos y categorías | CRUD, visibilidad, switches, variantes, ofertas, media y paginación | Cada control tiene handler y estado de carga; las funciones de media/R2 siguen separadas de este corte |
| Cotizaciones, pedidos y pagos | edición, estados, corte, conversión, recibo, filtros, registro y listboxes | Acciones con contexto real, descarga/impresión bajo demanda y estados deshabilitados durante la operación |
| Marketing | audiencia, filtros, campañas, resultados, plantillas y despacho | Controles de consulta, borrador, preparación, activación/pausa y resultados; el despacho requiere la configuración del proveedor y conserva su confirmación explícita |
| Página web | tasa, publicación preferida, banners, carga/reemplazo y analíticas | Tasa y banners tienen mutaciones locales; publicación automática solo guarda la preferencia y Analíticas mantiene un estado explicativo sin controles ficticios |
| Informes y Configuración | filtros/exportes, preferencias, cuentas, sesión y numeración | Exportes imprimen/descargan; preferencias y configuración guardan datos; backup, logo y correo muestran claramente sus límites actuales |

## Brecha corregida

Los botones de cancelar/guardar se deshabilitaban durante varias mutaciones,
pero el `Escape` global del modal todavía podía ejecutar el cierre. Los modales
de alta de cliente, registro de pago, cierre de cotización y aviso de pedido
ahora ignoran `Escape` mientras guardan; los demás modales mutables ya usaban la
misma guardia. Esto evita perder el contexto de una operación en curso y alinea
teclado, botones visibles y estado de la mutación.

El texto de `Backup automático diario` ahora indica que el interruptor solo
guarda la preferencia y que la ejecución queda pendiente de configurar el
servicio de backups. No se habilitó un proveedor ni se simularon copias.

## Verificación ejecutada

Pruebas focales:

```text
pnpm exec vitest run apps/admin-ui/src/features/orders/OrderDoneReminderDialog.test.tsx \
  apps/admin-ui/src/features/quotes/QuoteDetailPage.test.tsx \
  apps/admin-ui/src/features/payments/OrderPaymentModal.test.tsx \
  apps/admin-ui/src/features/settings/SettingsPage.test.tsx \
  apps/admin-ui/src/features/customers/CustomerFormModal.accessibility.test.tsx
```

La auditoría está respaldada además por la suite completa de Admin UI y por
`pnpm check`, que cubre estructura, lint, formato, typecheck, pruebas, build,
Wrangler dry-run y escaneo del bundle. El dry-run no realiza escrituras
remotas; el warning `EROFS` del log local de Wrangler es preexistente. Resultado
del pipeline: **755 pruebas del workspace + 1 del manifest (756 comprobaciones)**,
todo aprobado.

## Límites y rollback

La auditoría no activa publicación pública, analíticas, backups, delivery ni
integraciones externas. El `/catalog` transitorio queda fuera del alcance para
no mezclarlo con el repositorio público. Si se revierte el corte, solo se
restauran las guardias de cierre de estos modales y el texto informativo de
backups; no hay migraciones ni datos externos que revertir.
