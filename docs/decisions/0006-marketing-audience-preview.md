# ADR-0006 — Vista previa server-side de audiencia de Marketing

**Estado:** aceptada para el corte local MKT-A2  
**Fecha:** 2026-08-28

## Contexto

Marketing necesita revisar destinatarios antes de guardar o enviar una
campaña. El navegador no debe calcular métricas privadas ni recibir credenciales
de Turso. La interfaz existente ya permite borradores `all`/`manual`, pero no
tenía una consulta explicable para segmentos de inactividad, gasto y pedidos.

## Decisión

Se añade una vista previa privada y de solo lectura en
`GET /api/v1/marketing/audience`. El Worker agrega clientes y pedidos, excluye
registros archivados o correos no utilizables y aplica en servidor:

- todos los clientes con correo válido;
- última compra con cortes de 3, 6 o 12 meses calendario;
- días personalizados entre 1 y 3650;
- gasto histórico mínimo en centavos USD;
- cantidad mínima de pedidos;
- paginación y orden estable.

El corte de inactividad se calcula con la fecha UTC del reloj del servidor. Los
filtros se validan con una allowlist estricta y la respuesta incluye la consulta
normalizada, la fecha `as_of` y `request_id` para hacerla auditable.

## Fuera de alcance

MKT-A2 no persiste filtros en campañas, no crea snapshots de destinatarios, no
envía correo, no configura proveedor/outbox, no registra consentimiento o bajas
y no atribuye respuestas o compras. Esas decisiones requieren cortes posteriores
y aprobación de su proveedor y flujo de privacidad.

## Consecuencias

- La UI puede mostrar una audiencia real sin duplicar reglas críticas en React.
- La consulta puede reutilizarse cuando se diseñe la confirmación de
  destinatarios de una campaña.
- Hasta que exista esa confirmación, la vista previa no implica que una campaña
  pueda enviarse.
- El corte actual requiere Turso disponible y permanece local hasta un smoke
  autenticado y autorización de staging.
