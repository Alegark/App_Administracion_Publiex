# Verificación local — F6-B Informes

Fecha: 2026-08-26  
Entorno: árbol de trabajo local, Worker en `127.0.0.1:8787` y Admin UI en
`127.0.0.1:5173`  
Alcance: contrato, consultas server-side, ruta privada y preview de informes.

## Resultado

F6-B queda verificado localmente como corte vertical parcial-operativo para la
consulta y visualización de informes. Se incorporaron Ventas, Productos,
Clientes y Pagos con filtros de período, validación estricta, agregaciones
server-side y formato monetario en enteros de centavos. La exportación PDF,
XLSX y CSV permanece explícitamente deshabilitada y forma parte del siguiente
corte; ningún botón de exportación simula una descarga.

## Cobertura

- `packages/api-contract/src/report-validators.ts` define `ReportQuery`, las
  cuatro respuestas discriminadas, límites de filas y `isReportResponse`.
- `parseReportQuery` rechaza claves desconocidas o duplicadas, fechas inválidas,
  rangos mayores de 366 días, categorías inválidas y más de tres meses de
  comparación.
- `apps/api-worker/src/reports-repository.ts` ejecuta consultas de solo lectura
  contra el esquema vigente: ventas diarias y comparaciones, ranking de
  productos, métricas de clientes y pagos separados por USD/VES.
- La consulta de Clientes agrega totales por pedido antes de unir líneas; así
  un pedido con varias líneas no duplica gasto ni saldo.
- `GET /api/v1/reports` es privado, exige la sesión Access y responde errores
  seguros (`401`, `400` o `503`) sin exponer SQL ni credenciales.
- `apps/admin-ui/src/features/reports/ReportsPage.tsx` consume el cliente API
  tipado, conserva estados de carga/error/reintento y muestra preview responsive
  con KPIs, tablas y gráfico de ventas.

## Verificación automática

Comando ejecutado fuera del sandbox para permitir los workers de Vitest:

```text
pnpm.cmd check
```

Resultado: aprobado.

- estructura: 21 rutas requeridas;
- ESLint: 0 errores; permanece únicamente el warning preexistente de Fast
  Refresh en `CustomerDetailPage.tsx`;
- Prettier: todos los archivos conformes;
- TypeScript: todos los paquetes conformes;
- tests: 4 archivos / 31 tests de contrato, 1 / 10 de dominio, 1 / 17 de UI,
  37 / 206 de Admin UI y 18 / 158 del Worker (422 tests en total);
- build Vite y `wrangler deploy --dry-run`: aprobados;
- escaneo de bundle: 3 archivos sin marcadores de secretos.

La prueba del repositorio usa el esquema de migraciones vigente y verifica que
las cuatro consultas SQL sean válidas. Incluye un caso de cliente con dos líneas
en un mismo pedido para proteger las métricas contra duplicación.

## Smoke HTTP local

- `GET http://127.0.0.1:5173/` → `200`, título `Publiex Administrativo`.
- `GET http://127.0.0.1:8787/api/v1/health` → `200`.
- `GET /api/v1/reports?report=sales&from=2026-08-01&to=2026-08-31` sin sesión →
  `401`, confirmando deny-by-default.

No se afirma lectura autenticada contra Turso ni despliegue en staging: no se
crearon recursos ni se modificó la web pública, Supabase, R2 o secretos.

## Límite de evidencia visual

El build y los tests de render pasan. En esta sesión no hubo un runtime de
navegador automatizable disponible para recorrer los cuatro informes en
1440×900 y 393×852; por tanto, la revisión visual autenticada queda pendiente
del smoke de navegador del siguiente entorno disponible. En escritorio las
tablas conservan columnas alineadas; en móvil cada fila se recompone como una
tarjeta con etiquetas, sin depender de una tabla ancha. La CSS también respeta
`prefers-reduced-motion`, pero esto no sustituye la inspección manual.

## Rollback

El corte es reversible eliminando las adiciones de F6-B y revirtiendo las
exportaciones/ruta de informes; no requiere migración ni cambios de datos.
