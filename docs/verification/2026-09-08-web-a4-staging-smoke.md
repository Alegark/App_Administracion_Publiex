# WEB-A4 — smoke de staging con Cloudflare Web Analytics

Fecha: 2026-09-08 (UTC)

## Alcance

Se cerró el gate remoto del adaptador de tráfico técnico en la cuenta personal
de staging. La web pública y el administrativo permanecen como Workers,
orígenes y despliegues separados; no se tocaron producción, Vercel, DNS ni la
web pública vigente.

## Turso staging v2

- El plan reproducible confirmó `0001`–`0028` aplicadas y `0029` como única
  pendiente.
- Se verificó que el esquema remoto de `payments`/`payment_methods` coincide
  con `0015`; el registro conservaba el checksum histórico documentado
  `2d09f849b9fc6638d113c7952bd6ef323e50732c34fd02565291a954ce6a76de`. Se
  normalizó únicamente esa metadata, condicionada al valor exacto, al checksum
  vigente `4bb922b11a2c0822769988b1dc60880654a137ebe7057147a0dd28ab8c33109e`;
  no se modificaron filas de negocio.
- `0029_analytics_events.sql` se aplicó con checksum
  `fecfdd6e811eab3022697976494d906f49c4d2908388c5c424ea0d9684b5c3cf`.
  El plan posterior registra `0001`–`0029` y `pending: []`.
- La tabla tiene las 11 columnas esperadas y los índices
  `idx_analytics_events_occurred_type`, `idx_analytics_events_product_occurred`
  y `idx_analytics_events_source_occurred`; `PRAGMA foreign_key_check` devolvió
  cero violaciones.

La credencial de migración fue un token Turso read/write de un día, usado solo
en el proceso local, nunca guardado en el repositorio ni configurado en un
Worker. Expira automáticamente; no se invalidaron todos los tokens de la base
porque esa acción también revocaría las credenciales permanentes de staging.

## Worker administrativo

El Worker `publiex-admin` (versión `f0c5b110-31d9-4d62-9f63-edb2cc31bb77`)
conserva Access y los secretos de Analytics server-side. Un tail autenticado
del panel registró `200` para `/api/v1/web`, `/api/v1/web/analytics?days=7`,
`/api/v1/web/rate`, `/api/v1/web/publication` y `/api/v1/web/banners`, sin
exponer headers, credenciales ni PII en esta evidencia.

La revisión visual autenticada mostró la pestaña Analíticas con tráfico
confirmado: 2 visitas y 2 vistas de página en el periodo de 7 días, ambas
provenientes de Cloudflare Web Analytics. Los eventos comerciales permanecen
separados y el estado sin productos/fuentes se presenta explícitamente, sin
inventar ceros de negocio.

El token Cloudflare temporal usado para validar GraphQL fue revocado después
del diagnóstico; el token permanente de lectura del Worker quedó activo.

## Worker público separado

El smoke HTTP de solo lectura a
`https://publiex-web-staging.publiex.workers.dev` devolvió `200` en:

- `/api/v1/catalog/products?limit=24&offset=0`;
- `/api/v1/catalog/categories`;
- `/api/v1/catalog/banners`;
- `/api/v1/catalog/exchange-rate`.

La UI pública carga promociones, búsqueda, selector de moneda y el estado vacío
sanitizado (`No se encontraron productos`). Staging no contiene fixtures
públicos activos; no se insertaron datos para fabricar resultados.

## Responsive, rollback y límites

La revisión de escritorio del panel mostró controles, tarjetas, leyenda y
gráfico en una sola fila. La revisión móvil del adaptador continúa respaldada
por el smoke responsive local de WEB-A4 (`390×844`), que ya verificó ausencia de
overflow del documento y desplazamiento confinado al gráfico. Este gate no
introduce cambios de UI.

El rollback operativo es volver al Worker anterior y conservar la tabla
aditiva; retirar la configuración de Analytics deja `traffic` en
`not_configured`/`unavailable` sin afectar los eventos comerciales. No se
requiere borrar datos ni tablas para desactivar el adaptador.
