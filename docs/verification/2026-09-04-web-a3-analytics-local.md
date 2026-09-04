# WEB-A3 — Analítica comercial local

Fecha: 2026-09-04 (UTC)

## Alcance

Se implementó el corte vertical local para la pestaña Analíticas de Página web:

- contrato compartido para `add_to_cart` y `whatsapp_checkout`;
- migración aditiva `0029_analytics_events` e índices por fecha, producto y
  fuente;
- endpoint público anónimo de ingesta con validación estricta, snapshot de
  producto e idempotencia por `event_id`;
- endpoint privado de consulta con rangos de 1–31 días;
- panel responsive con selector de 7/14/31 días, métricas comerciales,
  gráfico diario, ranking de productos y fuentes;
- instrumentación best-effort del catálogo público transitorio. Un fallo de
  analítica nunca bloquea el carrito ni la apertura de WhatsApp.

No se guardan IP, user-agent, correo, teléfono ni otros identificadores
personales. No se conectó Cloudflare Web Analytics, no se copiaron históricos
de Supabase y no se hicieron escrituras en staging, producción, Turso remoto ni
R2.

La revisión visual posterior del mismo corte sustituyó ese selector por los
periodos visibles Hoy/3/7/30/Mes actual/Personalizado y fijó el gráfico en una
sola fila con ejes; ver `docs/verification/2026-09-04-web-a3-chart-local.md`.

## Comportamiento comprobado

- `event_id` repetido no duplica el evento ni los agregados.
- `add_to_cart` exige un producto activo resoluble y guarda el snapshot de
  nombre/categoría para que el ranking no dependa de cambios futuros del
  catálogo.
- Los días sin eventos se rellenan con cero y se conserva el rango solicitado.
- Visitas y vistas de página se muestran como `No disponible` con estado
  `not_configured`; no se presentan como cero.
- El endpoint privado requiere Access y el público rechaza métodos y queries
  no permitidos.
- La ruta de compatibilidad del cliente deja un estado explícito si un Worker
  anterior todavía no expone el endpoint.

## Gates ejecutados

`pnpm check` pasó el 2026-09-04:

- estructura: 21 rutas requeridas;
- lint y Prettier: correctos;
- TypeScript: correcto en los paquetes del workspace;
- tests: 777 (69 api-contract, 10 domain, 22 ui, 363 admin-ui, 308
  api-worker, 5 de inventario);
- build: 1.816 módulos transformados; Wrangler dry-run con 35 assets y el
  binding `MEDIA_BUCKET` de staging sin desplegar;
- escaneo del bundle: 3 archivos sin marcadores de secretos.

El build conserva el aviso no bloqueante de chunk JavaScript mayor a 500 kB.

## Rollback y siguiente gate

El rollback de este corte es redeplegar el SHA anterior o revertir el commit;
la migración `0029` es aditiva y no se aplicó a Turso remoto. El siguiente
trabajo separado es conectar Cloudflare Web Analytics y, después, extender la
atribución de cotización/compra solo cuando existan contratos y datos
confirmados. La extracción de `/catalog`, la migración masiva y el cutover de
los Workers público/administrativo no forman parte de este corte.
