# T-001A — Planificar la migración Supabase → SQLite → Turso

> **Estado: completada y superada arquitectónicamente.** Se conserva como registro
> histórico de la investigación. ADR-0002 eliminó SQLite operativo y la sync local;
> no usar este archivo para implementar. El plan vigente está en `ROADMAP.md`.

> Estado: entregada; decisiones del dueño incorporadas (2026-08-11). El dueño mantiene la migración en pausa: no extraer datos de la página hasta tener todo montado y aprobado. Sin cambios en ningún sistema.  
> Tipo: análisis de solo lectura y documentación.  
> Autoridad: esta tarea no autoriza implementar, instalar, migrar, desplegar ni modificar servicios.

## Objetivo

Producir un mapa de migración revisable que explique cómo pasar del Supabase actual a SQLite local como fuente operativa y publicar únicamente el subconjunto permitido hacia Turso para la web, incluyendo validación, cutover y rollback.

## Regla de aprobación obligatoria

Antes de modificar código, dependencias, esquema, datos, configuración, infraestructura, Supabase, Turso, Vercel o GitHub, el agente debe presentar al dueño:

- cambio exacto propuesto;
- archivos o servicios afectados;
- razón y alternativas;
- riesgos, coste y rollback;
- verificación prevista.

Debe esperar aprobación explícita. Una aprobación se limita al cambio consultado y no autoriza trabajos adyacentes.

## Contexto obligatorio

- `SPECS.md`: alcance de datos, local-first, sync y límites V1.
- `docs/data/PRODUCT_CATALOG_MODEL.md`.
- `docs/spikes/current-publiex-audit.md`.
- `docs/spikes/current-supabase-inventory.md`.
- `docs/tasks/T-001-audit-current-publiex.md`.
- Repositorio web en modo lectura: `D:\Programacion y Proyectos\Programacion IA\CatalogoPubliex\PrototipoCatalogo`.
- Rama baseline: `agent/publish-catalog-updates`.

## Trabajo autorizado

- [x] Contrastar las ocho tablas Supabase y los dos buckets con el modelo objetivo de `SPECS.md`.
- [x] Crear una matriz campo origen → transformación → entidad/campo SQLite → payload público Turso.
- [x] Definir el orden de exportación/importación respetando foreign keys.
- [x] Especificar la conversión de `products.sizes` JSON a `product_variants`.
- [x] Especificar la conversión de arrays `images` y `keywords` a las estructuras objetivo.
- [x] Preservar precio exacto cero como `0`/`Gratis` y diferenciarlo de precio ausente.
- [x] Preservar `stock_quantity` solo como señal de disponibilidad, no como inventario.
- [x] Definir estrategia de IDs legacy, slugs, timestamps, precisión monetaria y duplicados; registrar como `TODO/DECISION` lo que requiera elección del dueño.
- [x] Definir qué datos pueden publicarse en Turso y demostrar que clientes, pedidos, pagos, sesiones, usuarios, notas y auditoría quedan fuera.
- [x] Planificar migración de imágenes, validación de URLs, checksums, conteos y objetos faltantes.
- [x] Proponer pasos de ensayo, cutover, período de convivencia y rollback a Supabase.
- [x] Dividir la implementación futura en cortes pequeños que el dueño pueda aprobar por separado.

## Acceptance criteria

- [x] Cada tabla y bucket actual tiene destino, transformación o descarte justificado.
- [x] El plan diferencia SQLite autoritativa de la réplica/subconjunto público en Turso.
- [x] Se documentan conteos esperados, integridad referencial y validaciones antes/después.
- [x] Se documentan manejo de `sizes`, imágenes, keywords, tasa, variantes, `Gratis` y disponibilidad.
- [x] Existe rollback operativo que mantiene Supabase intacto hasta aprobación del cutover.
- [x] Las decisiones no resueltas están enumeradas como preguntas concretas para el dueño.
- [x] Existe una propuesta de primer corte de implementación, pero no se ha ejecutado.
- [x] No hay cambios en código, bases, buckets, dependencias, despliegues ni repositorios externos.

## Archivos permitidos

- `docs/spikes/supabase-sqlite-turso-migration-map.md`.
- Actualización de estado de esta tarea y enlaces mínimos en `ROADMAP.md`/`README.md`, solo si no cambia requisitos.

## Fuera de alcance

- Implementar SQLite, Turso, outbox o adaptadores.
- Crear o aplicar migraciones.
- Cambiar RLS, policies, privilegios, índices o datos de Supabase.
- Crear proyectos o ramas con coste.
- Modificar la web, el administrativo o sus dependencias.
- Hacer commit, push, PR, merge o deploy.
- Elegir SDK o proveedor sin consulta y aprobación del dueño.

## Entrega al dueño

- Mapa completo y verificable de migración: `docs/spikes/supabase-sqlite-turso-migration-map.md`.
- Preguntas/decisiones que requieren aprobación: §9 del mapa.
- Propuesta del primer corte de implementación con impacto y rollback: §10 del mapa.
- Confirmación explícita de que no se modificó ningún sistema ni código.
