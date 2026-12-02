# ADR-0004 — Control privado de Página web y tasa manual

- Estado: aceptada para el corte WEB-A1 local; el alcance de Banners fue
  ampliado posteriormente por WEB-A2a
- Fecha: 2026-08-27
- Relacionado con: `AGENTS.md`, `SPECS.md` §24, `docs/STYLE.md` §36 y `ROADMAP.md`

## Contexto

La pantalla de Página web todavía dependía de datos mock y no tenía un contrato
privado para leer el estado del catálogo, conservar la tasa ni guardar la
preferencia de publicación automática. La arquitectura V1 exige que el
navegador consuma el Worker y que Turso sea la fuente operativa; la publicación
real, las analíticas y los binarios de R2 requieren cortes independientes. El
CRUD local de metadatos de Banners se añadió después en WEB-A2a, sin cambiar
esta decisión de acceso al Worker ni habilitar R2.

## Decisión

- WEB-A1 introduce `website_settings` (una fila `default`) para estado,
  métricas derivadas, errores, revisión y `automatic_publish`.
- WEB-A1 introduce `exchange_rates` con una única tasa vigente, historial
  inmutable, fuente, fecha y revisión optimista. La tasa se guarda en
  centésimas de BsF por USD (`10050` representa `100.50 BsF`).
- El Worker expone únicamente a usuarios autenticados:
  - `GET /api/v1/web` para el resumen;
  - `GET|PUT /api/v1/web/rate` para historial y actualización manual;
  - `GET|PUT /api/v1/web/publication` para consultar y cambiar la preferencia
    automática.
- Cada escritura valida el cuerpo, exige la revisión esperada, audita actor y
  `request_id`, y responde `409` ante concurrencia obsoleta.
- En WEB-A1 la UI deja visibles las pestañas de Analíticas y Banners como
  estados explicativos. WEB-A2a reemplaza únicamente el estado de Banners por
  un CRUD local de metadatos y reordenamiento; no promete instrumentación de
  visitas, publicación real, subida de archivos ni integración R2.
- El encabezado solo ofrece acciones verificadas (`Actualizar`); el acceso al
  sitio público se añadirá cuando exista una URL y flujo de apertura definidos.

## Consecuencias

- La pantalla deja de perder la tasa y la preferencia al recargar cuando el
  Worker está conectado a Turso.
- Los documentos históricos no se recalculan al cambiar la tasa.
- Las métricas de productos e imágenes se derivan en el servidor y no se
  editan desde React.
- El corte es local y no cambia staging, producción, la web pública, R2 ni
  Supabase.

## Alternativas descartadas

- Mantener `web-data.ts` como fuente de la pantalla: ocultaría fallos de
  conexión y perdería cambios al recargar.
- Guardar la tasa en una clave genérica de `app_settings`: no conserva un
  historial auditable ni separa la revisión de cada valor.
- Hacer que el navegador consulte Turso o R2 directamente: expondría
  credenciales y rompería la frontera del Worker/API.
