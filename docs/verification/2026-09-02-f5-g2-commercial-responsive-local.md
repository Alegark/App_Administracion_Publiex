# F5-G2 — Gate responsive local de operación comercial

## Resultado

El 2026-09-02 se verificó localmente el flujo visible del administrativo en
escritorio (1280 × 720) y móvil (393 × 852), sin tocar staging, producción,
Turso Cloud, R2, Vercel ni el repositorio de la web pública.

La prueba focal recorre:

`pedido → pago → Hecho → Entregado → recibo`

También comprueba el preview de cotización, los snapshots visibles, los estados
offline con reintento, el foco del diálogo de recordatorio y la ausencia de
controles para guardar PDFs en documentos.

## Comprobaciones

- El detalle del pedido conserva la tabla semántica y sus `data-label` para la
  presentación en tarjetas móviles; la carga incluye cliente, dirección,
  condiciones, producto y resumen.
- En móvil se registra el pago completo desde el modal, el saldo queda en
  `$0.00`, el aviso previo a `Hecho` permanece explícito y `Enviar ahora` sigue
  bloqueado mientras el envío transaccional no está configurado.
- La transición continúa a `Entregado` y abre el recibo desde el snapshot,
  mostrando descarga, impresión/PDF y compartir manual por WhatsApp.
- El preview de cotización mantiene descarga bajo demanda, impresión/PDF,
  correo y WhatsApp en ambos viewports; no muestra `Guardar en documentos` ni
  `Documentos guardados`.
- Una carga offline del pedido muestra alerta accionable y `Reintentar`; el
  segundo intento reconstruye el detalle sin perder el estado de la pantalla.
- Los contratos CSS cubren cards de pedidos, tablas etiquetadas, controles
  táctiles de 44 px, quiebres de 900/700/520 px y tablas de documentos
  contenidas con `overflow-x: auto`; no se agrega overflow horizontal al
  documento.
- La prueba no invoca proveedores de correo, APIs remotas, R2 ni generación
  persistente de PDF; las descargas y el compartir siguen siendo acciones
  bajo demanda del usuario.

## Verificación reproducible

```text
pnpm --filter @publiex/admin-ui exec vitest run src/features/orders/commercial-responsive-gate.test.tsx
```

Resultado focal: 1 archivo y 5 pruebas aprobados.

La suite completa de `@publiex/admin-ui` quedó en 355 pruebas aprobadas. El
`pnpm check` del workspace se ejecutó después de este corte; su conteo final y
el warning conocido de `EROFS` de Wrangler quedan registrados en `ROADMAP.md`.

## Límite y rollback

Este subcorte añade cobertura de verificación local y su evidencia; no cambia
contratos, migraciones, rutas, reglas de negocio, proveedores, secretos ni
datos remotos. Revertir el commit retira la prueba y el documento sin afectar
la operación ni los datos.

La aprobación estética final del PDF continúa como `TODO/DECISION`; este gate
solo verifica su disponibilidad bajo demanda, snapshot y comportamiento
responsive.
