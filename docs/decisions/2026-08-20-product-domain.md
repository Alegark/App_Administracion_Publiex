# ADR — Corte F3-B.2: dominio de productos

**Fecha:** 2026-08-20
**Estado:** aceptado para implementación local
**Alcance:** catálogo privado del administrativo V1 online

## Decisión

El catálogo de productos se implementa contra Turso mediante un contrato
server-side único. Un producto contiene nombre, categoría, slug, descripción,
precio base USD en unidades menores, plazo de entrega, estado activo,
visibilidad web y disponibilidad pública. La disponibilidad puede quedar vacía
para un producto **Por encargo**.

El precio `0` es válido y se presenta como **Gratis**. Todos los importes se
transportan como enteros de centavos y la interfaz acepta como máximo dos
decimales. No se usan floats para reglas de dinero.

Las relaciones del catálogo son:

- `product_variants`: nombre, orden, precio, medidas, grosor/color acrílico y
  estado activo;
- `product_keywords`: valor original, valor normalizado y orden estable;
- `quantity_discounts`: cantidad mínima, descuento fijo por unidad en USD y
  estado activo.

La edición usa revisión optimista (`revision` + `If-Match`), idempotencia por
`Idempotency-Key`, auditoría server-side y soft-disable mediante `is_active`.
`is_web_visible` es independiente de `is_active`; ningún control crítico se
confía al navegador.

## Implementación entregada

- Migración Turso `0010_products.sql` con restricciones, claves foráneas e
  índices.
- Contratos y guards en `packages/api-contract`.
- Repositorio y rutas protegidas GET/POST/PATCH en `apps/api-worker`.
- Cliente API y lista/editor responsive en `apps/admin-ui`.
- Pruebas de contrato, repositorio, rutas y UI.

## Fuera de alcance de este corte

- Imágenes, portada, reordenamiento de archivos, checksum y R2.
- Importación o depuración masiva del XLSX.
- Banners, publicación de la web pública y cambios en Supabase/Vercel.
- Aprovisionamiento, migración o deploy de producción/staging.

Las imágenes se abordarán en Fase 4: R2 guardará los binarios y Turso solo sus
claves y metadatos; nunca se persistirá Base64 como formato definitivo.

## Consecuencias y rollback

El módulo puede probarse localmente con migraciones en memoria y no requiere
datos reales. El rollback del corte es revertir el commit de F3-B.2 y no
aplicar `0010_products.sql` en un entorno operativo; no se modifica la web
pública ni la base de producción.
