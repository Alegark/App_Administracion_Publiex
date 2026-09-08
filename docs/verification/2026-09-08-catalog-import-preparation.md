# Preparación local de importación del catálogo — 2026-09-08

## Alcance

Se preparó el corte `MIG-STG-CAT-A1` sin escribir en Supabase, Turso ni R2.
Supabase y la web pública siguen intactos como rollback. El destino declarado
por los artefactos es `publiex-admin-staging-v2` y el scope de archivos es
`staging-private` bajo `migration-20260908/`.

## Conversión de datos

- 7 categorías, 37 productos y 99 variantes.
- 285 keywords de origen; 284 asociaciones operativas después de una única
  colisión normalizada del producto legacy 24. Se conserva la primera aparición
  y el detalle queda en `catalog-import.json`.
- 8 descuentos, 133 enlaces producto-media, 1 banner con 1 imagen y 134
  objetos de media.
- 24.819.038 bytes de media; cada binario local coincide en tamaño y SHA-256
  con el manifest de Storage.
- El stock simple se conserva como `web_available_quantity`; no se inventa un
  sistema de inventario.
- `acrylicThicknessCm = 0.27` se convierte a `acrylic_thickness_micrometers =
  2700`, equivalente exacto a 2,7 mm. La columna histórica en mm queda nula
  para no redondear; la UI y el contrato aceptan hasta tres decimales. Las
  migraciones `0030` y `0031` están separadas porque el runner aplica una
  sentencia SQL por archivo.

## Comandos y resultado

```text
node scripts/export-inventory/prepare-catalog-import.mjs ...
  134 binarios verificados; catalog-import.json y media-mapping.json generados
node scripts/export-inventory/create-batch-plan.mjs ... --limit 25
  134 candidatos; 25 operaciones; 109 restantes; plan-only
node scripts/export-inventory/upload-r2-staging.mjs ... --batch 25
  6 lotes; 134 operaciones; writes_remote=false
```

El reporte R2 actual es deliberadamente plan-only y no es válido para aplicar
Turso. La copia remota requiere credenciales de staging en el entorno local y
se ejecutará primero con preflight, después de verificar los lotes, y finalmente
con el importador transaccional.

## Verificación local del corte

Pasaron las pruebas focales del contrato, editor, repositorio y convertidor;
los tres paquetes afectados pasaron `typecheck` y `pnpm lint`. El pipeline
completo debe repetirse antes del cierre Git del corte.

## Rollback

No hay rollback remoto porque todavía no hubo escrituras. Si se autoriza la
aplicación y falla después de subir R2, se elimina únicamente el prefijo
`migration-20260908/` y las filas con los IDs deterministas del catálogo; no se
tocan los cinco fixtures sintéticos, Supabase ni producción.
