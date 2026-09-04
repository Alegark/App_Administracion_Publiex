# Auditoría local de fuentes de media faltantes — 2026-09-04

**Entorno:** máquina de trabajo; solo lectura.  
**Alcance:** comprobar si las diez referencias `NoSuchKey` del inventario
Supabase tienen una copia local o una versión recuperable en el checkout de la
web pública. No se tocaron Supabase, Turso, R2, la web publicada ni el código de
la aplicación.

## Referencias sin bytes en la fuente pública

| Producto legado | Ruta heredada | Tamaño declarado (bytes) |
| --- | --- | ---: |
| `carteleras-14` | `catalog-products/07b00765-7867-4dd6-8aa7-62d20c0072f0.webp` | 22.998 |
| `carteleras-12` | `catalog-products/16b5336a-ba3d-4438-a345-9c8ebf5d24de.webp` | 21.192 |
| `carteleras-carta` | `catalog-products/411e5c89-92df-486c-903c-68cf6478c08c.webp` | 22.840 |
| `biombo-giratorio` | `catalog-products/69b22085-6fef-40c9-85ad-a9d3f8c3bca5.jpg` | 207.957 |
| `biombo-giratorio` | `catalog-products/913c4d89-e19e-49cf-bfde-f08bb6b58ee9.png` | 204.176 |
| `buzon` | `catalog-products/99eeba97-4b59-45c8-9210-3d4ed9cd3a4f.webp` | 238.288 |
| `buzon` | `catalog-products/a1ee3057-49de-4c45-ab96-3c30b3e81121.webp` | 227.508 |
| `buzon` | `catalog-products/ab291088-dc64-4451-b7d6-8dd339df5fea.webp` | 167.096 |
| `buzon` | `catalog-products/bdcd9387-740d-45d5-bafa-09421b88a500.webp` | 145.152 |
| `porta-precios` | `catalog-products/c696499b-cf0b-4f84-bd47-259f7eb9e29e.png` | 490.118 |

Las diez entradas del `recovery-report.json` siguen devolviendo HTTP 400 con
`NoSuchKey`. La consulta de solo lectura de `storage.objects` ya había
confirmado que los nombres no existen en el proyecto fuente.

## Búsqueda local

Se buscaron los diez UUID exactos, con `rg --files`, en:

- `C:\Users\diego\Downloads\Pagina`;
- `D:\Programacion y Proyectos\Programacion IA`;
- `D:\Programacion y Proyectos\CLAUDE\CatalogoPubliex`;
- el historial y los assets del checkout local de
  `Alegark/CatalogoPubliex`.

No apareció ninguna coincidencia por UUID, nombre de objeto ni archivo con una
asociación verificable a esas diez referencias. El checkout conserva imágenes
genéricas del catálogo (por ejemplo, `Escalera`, `Porta-Tarjetas` y
`Habladores`), pero no existe evidencia de que sean las imágenes de
`carteleras`, `biombo-giratorio`, `buzon` o `porta-precios`; por seguridad no se
asignan como reemplazos.

## Resultado y siguiente insumo

No hay una copia local verificable para completar estas diez entradas. El lote
de migración no puede ejecutarse todavía: faltan un export/backup autorizado o
archivos nuevos proporcionados por el dueño, además del mapping explícito hacia
los productos Turso y el checksum SHA-256 de cada binario. No se inventan
archivos, UUID, claves R2 ni checksums.

Cuando exista el export, debe colocarse fuera de Git y acompañarse de un
`media-mapping.json` revisado por entorno. El script
`scripts/export-inventory/create-batch-plan.mjs` seguirá siendo el único paso
que prepara el lote; las escrituras R2/Turso requieren un corte operativo
separado y autorización específica.

## Verificación

- Búsqueda de UUID y archivos de imagen terminada sin coincidencias exactas.
- No hubo escrituras externas ni modificación de binarios del repositorio.
- El pipeline del workspace se mantiene aprobado en la evidencia previa
  `docs/verification/2026-09-03-supabase-media-recovery.md`.

## Rollback

No aplica: la auditoría fue de solo lectura. El documento puede revertirse sin
afectar datos ni servicios.
