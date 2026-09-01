# F3-A — smoke autenticado de escritura de Clientes

Fecha: 2026-08-22

## Entorno y alcance

- Staging protegido por Cloudflare Access con sesión activa.
- Turso staging con datos ficticios.
- Sin cambios en producción, Supabase, R2 ni web pública.
- Registro utilizado: `SMOKE F3-A CLIENTE 20260822`.

## Flujo comprobado

1. Alta con teléfono/WhatsApp venezolano, correo y dirección opcional.
2. Recarga y regreso al módulo: el registro persistió.
3. Detalle: nombre, teléfono, disponibilidad de WhatsApp, correo y dirección
   coincidieron con el alta.
4. Edición de dirección y recarga: el cambio persistió.
5. Búsqueda por correo: devolvió únicamente el registro ficticio.
6. Acción WhatsApp: abrió el destino con el número normalizado
   `584125550199`; no se envió ningún mensaje.
7. Archivo: la UI confirmó `Cliente archivado.`.
8. Tras recargar, la lista activa quedó en cero y la búsqueda por nombre no
   devolvió el registro archivado.

## Estado final

El cliente ficticio permanece archivado en Turso staging para conservar la
trazabilidad del smoke y sus relaciones históricas. No se modificaron archivos,
código, secretos, infraestructura ni despliegues durante esta comprobación.

Los tabs y métricas que dependen de pedidos, cotizaciones y pagos continúan
fuera de este corte y se cerrarán con sus módulos correspondientes.
