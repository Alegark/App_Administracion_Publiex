# Verificación local — F6-C exportación XLSX de Informes

**Fecha:** 2026-08-27  
**Entorno:** rama de integración, monorepo local  
**Alcance:** exportación XLSX de los cuatro informes existentes, sin tocar la
web pública, staging, Turso, R2 ni Supabase.

## Cambios verificados

- `fflate@0.8.2` genera un paquete OOXML XLSX mínimo y compatible con Excel.
- Ventas, productos, clientes y pagos reutilizan las mismas filas que CSV para
  evitar divergencias entre exportaciones.
- El libro contiene metadatos, encabezados, KPIs, detalle, monedas y estilos
  básicos de Publiex.
- Los textos se escapan para XML y los prefijos que Excel interpreta como
  fórmulas se neutralizan.
- `Exportar Excel` está habilitado en la vista de Informes y descarga un
  archivo con nombre `informe-{tipo}-{desde}-{hasta}.xlsx`.
- No se incluyen `request_id`, credenciales ni datos fuera del informe visible.

## Evidencia automática

- Prueba focalizada XLSX: **3/3** tests.
- Frontend `@publiex/admin-ui`: **41** archivos, **223** tests.
- Pipeline `pnpm.cmd check`: **exitoso**.
  - estructura: 21 rutas requeridas;
  - lint: 0 errores (permanece únicamente el warning preexistente de Fast
    Refresh en `CustomerDetailPage.tsx`);
  - formato y typecheck: exitosos;
  - tests del monorepo: **440** (32 contrato, 10 dominio, 17 UI, 223 admin-ui,
    158 Worker);
  - build Vite y Wrangler dry-run: exitosos;
  - escaneo de bundle: 3 archivos sin marcadores de secretos.

## Límites y siguiente gate

Esta evidencia demuestra el corte local. No demuestra despliegue, sesión
autenticada ni smoke visual en staging. La publicación remota y la integración
de infraestructura siguen requiriendo aprobación separada.

## Rollback

Eliminar la dependencia `fflate`, los módulos `reports-xlsx*`, retirar la acción
`Exportar Excel` y conservar CSV/impresión. El corte no crea ni modifica datos.
