# Smoke autenticado de lectura de módulos en staging — 2026-09-04 UTC

**Entorno:** `https://publiex-admin.publiex.workers.dev/`, cuenta personal de
staging protegida por Cloudflare Access. La sesión fue iniciada por el dueño en
Edge; no se copiaron credenciales ni tokens.

## Alcance

Se recorrieron mediante navegación real las superficies administrativas de
Productos, Clientes, Pedidos, Cotizaciones, Pagos, Marketing, Página web,
Informes y Configuración. El recorrido fue de solo lectura: no se crearon,
editaron, archivaron ni eliminaron registros.

## Resultado

| Módulo | Evidencia observada |
| --- | --- |
| Productos | Dos tarjetas sintéticas, ambas con portada privada R2 cargada desde la ruta `.../media/.../content`; las imágenes verificadas miden 920×704. |
| Clientes | Lista con `Cliente smoke Gmail` y ficha comercial; el correo se mostró en Datos de contacto. |
| Pedidos | Pestaña Todos con el pedido sintético `00001`, una línea, total USD 1.23 y estado Entregado. |
| Cotizaciones | Pestaña Abiertas con el documento `00002`, una línea, total USD 1.23 y estado Abierta. |
| Pagos | Lista con un pago sintético USD 1.23 asociado al pedido `00001`. |
| Marketing | Borrador `Smoke Gmail staging`, audiencia vacía explicada por ausencia de clientes con correo válido en esos filtros, y panel de plantillas sin datos. |
| Página web | Resumen con los conteos actuales de productos e imágenes y tasa sin configurar; no se ejecutaron acciones de publicación. |
| Informes | Informe de ventas del mes con el pedido sintético, total vendido/cobrado USD 1.23 y exportaciones visibles. |
| Configuración | Secciones de empresa, documentos, recordatorios, métodos de pago y preferencias cargadas. |

La consola no registró errores de la aplicación durante el recorrido. Los
únicos errores históricos presentes en el buffer pertenecen a la extensión de
navegador `chrome-extension://.../share-modal.js`; no apuntan al Worker ni al
bundle de Publiex.

## Límites

- La prueba acredita lectura y renderizado autenticado contra staging, no las
  mutaciones, reintentos, conflictos, envíos de correo, volumen ni backups.
- Los datos son fixtures sintéticos; no prueba la migración de los 36 productos
  reales.
- No se tocó producción, la web pública, Supabase, DNS ni secretos.

## Próximo paso

Conservar esta evidencia junto al smoke de media. El siguiente trabajo externo
continúa siendo la migración ensayada con mapping explícito y un lote pequeño;
las diez referencias `NoSuchKey` y la política pública de entrega R2 requieren
resolución antes de ampliar el lote.
