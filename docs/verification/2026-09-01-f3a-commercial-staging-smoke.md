# Verificación de staging — F3-A Comercial de Clientes

**Fecha de revisión:** 2026-09-01 (hora local; smoke ejecutado el 2026-09-02
UTC)
**Entorno:** `https://publiex-admin.publiex.workers.dev` con sesión Cloudflare
Access autenticada
**Commit desplegado:** `431ba718e4dacee3a87c80fc275bafe87a504e45`
**Versión Wrangler:** `be2c24d9-be05-43f0-8066-bc8fe9a05691`

## Resultado

El listado de Clientes cargó autenticado con estado vacío esperado. Se creó el
fixture sintético `F3-A Smoke Client 20260902` para cubrir la ficha comercial y
se archivó al finalizar, por lo que la lista volvió a `0 clientes` y el staging
quedó sin datos de prueba activos.

La ficha cargó el contacto, las métricas iniciales y las acciones de contacto.
Se recorrieron todas las pestañas sin errores:

- `Resumen`: actividad vacía y métricas en cero.
- `Pedidos`: estado vacío, 0 registros.
- `Cotizaciones`: estado vacío, 0 registros.
- `Pagos`: estado vacío, 0 registros.
- `Datos`: nombre, tipo, teléfono, WhatsApp, dirección y correo del fixture.
- `Notas`: estado vacío y acción `Agregar nota`.

También se abrió el formulario `Editar cliente` y se comprobó la presentación
de sus campos editables sin guardar cambios. La acción `Archivar cliente` mostró
su confirmación, devolvió `Cliente archivado.` y retiró el fixture del listado.

## Responsive y consola

Con viewport explícito de 393×852, el listado conservó el encabezado y la
acción `Nuevo cliente`, con `scrollWidth === clientWidth` (sin overflow). La
consola del navegador terminó sin errores ni advertencias.

## Límites

No se crearon pedidos, cotizaciones, pagos ni notas asociados al fixture. Por
eso las pestañas comerciales se verifican en sus estados vacíos; los cálculos
con historial de `CUS-A1`/`CUS-A3` y los filtros avanzados de `CUS-A2` siguen
cubiertos por sus evidencias locales y requieren un corte remoto separado.
