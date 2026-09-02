# CUS-A1/A2/A3 y Shell-A2 — Smoke autenticado de Clientes en staging

Fecha de ejecución: 2026-09-02T22:43Z

Worker: `publiex-admin`

URL: <https://publiex-admin.publiex.workers.dev/>

Sesión: Cloudflare Access autenticada

## Flujo comprobado

Se usó el cliente sintético `Cliente smoke Gmail` que ya existía en staging
para la prueba autorizada de correo. No se crearon, editaron ni archivaron
registros durante este corte.

- Clientes cargó una fila activa con sus métricas agregadas: `0` pedidos,
  comprado `$0.00`, saldo `$0.00` y última compra `Sin compras`.
- La pestaña `+6 meses sin comprar` se pudo seleccionar sin error.
- La búsqueda global por `Cliente smoke Gmail` devolvió un único resultado en
  `CLIENTES`.
- Seleccionar el resultado abrió la ficha de Cliente por su identificador
  estable, sin crear un registro nuevo.
- La ficha mostró las pestañas `Resumen`, `Pedidos`, `Cotizaciones`, `Pagos`,
  `Datos` y `Notas`, además de las acciones existentes y el enlace `mailto:`
  para `dagarcia2@urbe.edu.ve`.

## Límites

Este smoke cubre lectura, filtros y selección profunda en una sesión
autenticada. No ejecuta altas, ediciones, archivo, notas, WhatsApp, pedidos ni
pagos. La validación de mutaciones con fixtures permanece en sus evidencias
específicas. No se tocaron migraciones, producción, Supabase, R2, secretos ni
la web pública.

## Rollback

No hay datos ni servicios que revertir. La evidencia solo registra el recorrido
de lectura sobre el fixture sintético existente.
