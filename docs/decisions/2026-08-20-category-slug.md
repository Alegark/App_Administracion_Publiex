# Decisión: slug de categorías

## Contexto

El catálogo necesita una clave legible y estable para URLs, filtros y futuras
relaciones con productos. El XLSX aporta nombres de categorías, pero no un slug
confiable ni un orden persistido.

## Decisión

- El API genera el slug desde `name` cuando el cliente no lo envía.
- La normalización recorta espacios, elimina acentos, convierte a minúsculas,
  reemplaza grupos no alfanuméricos por guiones y limita el resultado a 200
  caracteres.
- El slug es único en Turso y una colisión devuelve `VALIDATION_ERROR`.
- Al editar solo el nombre, el slug existente permanece estable. Para cambiarlo
  se envía explícitamente un slug válido.
- `legacy_id` queda reservado para la importación posterior y no se asigna en
  el alta manual.
- El orden manual (`sort_order`) queda fuera de F3-B.1 porque el modelo vigente
  no lo define; se resolverá antes de implementar CAT-01 completo.

## Alcance y rollback

Esta decisión solo aplica a categorías del administrativo V1. No modifica la
web pública, Supabase, R2 ni staging. El rollback del corte consiste en no
aplicar la migración `0009_categories` en el entorno remoto y retirar el consumo
de la pestaña local; no se requiere borrar datos reales.
