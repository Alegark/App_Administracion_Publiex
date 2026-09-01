# Verificación F4-A1 — metadatos de imágenes de producto

Fecha: 2026-08-22

## Alcance verificado

- Migración aditiva `0011_product_media.sql` para `media_objects` y
  `product_media`.
- Contratos y validadores de metadatos.
- Repositorio transaccional para adjuntar, listar, reordenar, elegir portada y
  marcar borrado lógico.
- Clave R2 única, checksum SHA-256 hexadecimal minúsculo, MIME, dimensiones,
  bytes, ALT de hasta 1000 caracteres, orden y una portada activa por producto.
- Coherencia entre estado del objeto y `deleted_at`.
- Errores de dominio ante colisiones de clave u orden y rollback si falla la
  auditoría.

## Revisión

Luna Max detectó cinco hallazgos en la primera revisión: constraint incompleto
de checksum, límite ALT incompleto, estados incoherentes con borrado, conflictos
concurrentes sin traducción de dominio y rollback insuficientemente probado. El
mismo implementador Luna High corrigió los cinco y Luna Max aprobó la
revalidación sin hallazgos altos o medios.

## Evidencia local

Comando integrado:

```text
pnpm.cmd check
```

Resultado:

- estructura: 21 rutas requeridas;
- lint: 0 errores y 1 warning preexistente de Fast Refresh;
- formato: aprobado;
- typecheck: aprobado en 5 paquetes;
- tests: 248 aprobados;
- build: aprobado;
- Wrangler: dry-run aprobado;
- bundle: sin marcadores de secretos.

Desglose de pruebas:

- API contract: 18;
- domain: 4;
- UI package: 17;
- admin UI: 132;
- API Worker: 77.

## Límites

Este cierre es local y server-side. No crea bucket ni binding R2, no sube
binarios, no usa Base64, no aplica la migración en staging o producción y no
demuestra carga remota. F4-A2 requiere aprobación separada.
