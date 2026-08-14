# Reporte de drift: XLSX de referencia vs. snapshot Supabase

> Fecha: 2026-08-13
> Tipo: comparacion de solo lectura entre `Exportacion_Datos/export-productos-publiex-2026-08-10.xlsx`
> (referencia) y `migration-staging/snapshot-2026-08-13/products.json` (Supabase actual).
> No se modifico ningun sistema, base, bucket ni archivo operativo.

## Conteos

| Entidad | XLSX (10/08) | Supabase (13/08) | Delta |
| --- | ---: | ---: | ---: |
| Productos | 36 | 36 | 0 |
| Categorias | 7 | 7 | 0 |
| Variantes | 99 | 98 | -1 |
| Imagenes | 59 | 77 | +18 |
| Palabras clave | 76 | 155 | +79 |
| Descuentos por cantidad | 8 | 8 | 0 |
| Banners | 1 | 1 | 0 |
| Tasa | 1 | 1 | 0 |

Las diferencias provienen de ediciones posteriores al export del XLSX: Supabase contiene
el catalogo actualizado hasta el 12 de agosto. El snapshot actual se conserva como fuente
primaria; el XLSX sigue siendo control cruzado, no fuente de verdad.

## Imagenes: +20 agregadas, -2 retiradas (neto +18)

Concentradas en 11 productos:

- `porta-folletos`, `porta-nombre`: +3 cada uno;
- `identificador-escritorio`, `juego-de-bases`, `vitrina-exhibicion-3-niveles`,
  `vitrina-exhibicion-4-niveles`: +2 o +3 cada uno;
- `biombo-giratorio`, `hablador-pared`, `identificador-pared`, `porta-precios`: +1 cada uno;
- `porta-retratos` y `vitrina-exhibicion-3-niveles`: una imagen retirada cada uno.

Ningun producto quedo sin imagen de portada (`sort_order = 1`).

## Variantes: revisiones de precio, renombres y 2 cambios netos

Cambios de precio sobre los mismos nombres (Supabase mas bajo que XLSX):

- `carteleras-12`: los 10 niveles bajaron de precio;
- `carteleras-14`: `24 Bolsillos` 145 -> 150 y se agrego `21 Bolsillos` 145 (neto +1);
- `carteleras-carta`: `2 Bolsillos` 90 -> 85.

Renombres hacia un valor generico `Estandar`:

- `identificador-escritorio` e `identificador-pared`: `5x15cm` -> `Estandar`;
- `vitrina-exhibicion-3-niveles`, `vitrina-exhibicion-4-niveles`,
  `vitrina-postre-2-niveles`, `vitrina-postre-3-niveles`: la variante con medidas -> `Estandar`.

Cambios de cantidad:

- `porta-precios`: se retiro la variante `Plano` (3 -> 2);
- `porta-retratos`: se retiraron `Horizontal` y `Vertical`, se agrego `Postal` (2 -> 1).

## Palabras clave: +79 (de 76 a 155)

Once productos que tenian 0 palabras clave en el XLSX ahora tienen entre 4 y 12, y
`carteleras-12` gano `Pizarra`. La mayoria son terminos de busqueda/SEO ya normalizados
(mayusculas y acentos conservados por producto).

## Recomendacion

1. Confirmar con el dueno que las revisiones de precio de `carteleras-*` y los renombres
   a `Estandar` son el estado vigente que se desea mantener (no una excepcion editorial).
2. Revisar si `Estandar` es un nombre suficientemente descriptivo como variante publica,
   o si conviene conservar las medidas originales como `measurements_text`.
3. Validar que las 20 imagenes nuevas tengan objeto real en Storage y ALT text futuro.

Estos puntos no bloquean el esquema SQLite ya importado (que usa el snapshot actual), pero
si conviene cerrarlos antes del corte 4 (publicacion Turso) para no publicar datos dudosos.
