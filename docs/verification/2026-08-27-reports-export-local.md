# F6-C — Exportación local de Informes

Fecha: 2026-08-27  
Entorno: local, rama de integración  
Alcance: `apps/admin-ui` y pruebas del módulo de Informes

## Entregado

- CSV real para Ventas, Productos, Clientes y Pagos desde la vista previa
  conectada a la API.
- CSV delimitado por punto y coma, con BOM UTF-8 para compatibilidad con Excel,
  encabezados, período, filtro de categoría, KPIs y filas de detalle.
- Montos formateados respetando la moneda del informe; los pagos conservan su
  moneda USD o VES. Las cantidades monetarias siguen calculándose en enteros de
  centavos en el contrato y el Worker.
- Escape de comillas, delimitadores y saltos de línea; no se exporta el
  `request_id` ni ningún secreto.
- Acción de impresión del preview para que el administrador pueda elegir
  “Guardar como PDF” en el diálogo del navegador.
- Estilos `@media print` que ocultan navegación, filtros y acciones y dejan el
  informe legible en una hoja.
- XLSX binario todavía no se simula: permanece deshabilitado para un corte
  posterior con una librería y verificación específica.

## Verificación

```text
pnpm.cmd check
```

Resultado: correcto.

- estructura: 21 paths requeridos;
- lint: 0 errores, con el warning preexistente de Fast Refresh en
  `CustomerDetailPage.tsx:70`;
- formato y typecheck: correctos;
- tests: 31 contrato + 10 dominio + 17 UI + 209 Admin UI + 158 Worker = 425;
- build Vite y Wrangler dry-run: correctos;
- escaneo de bundle: 3 archivos sin marcadores de secretos.

Las pruebas unitarias cubren las cuatro formas de informe, BOM, metadatos,
montos, monedas y escape CSV. No se afirma smoke autenticado ni despliegue de
staging; este corte es exclusivamente local.

## Archivos principales

- `apps/admin-ui/src/features/reports/reports-export.ts`
- `apps/admin-ui/src/features/reports/reports-export.test.ts`
- `apps/admin-ui/src/features/reports/ReportsPage.tsx`
- `apps/admin-ui/src/features/reports/reports.css`
