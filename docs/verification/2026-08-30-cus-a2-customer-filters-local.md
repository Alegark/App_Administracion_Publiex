# Verificación local CUS-A2 — Filtros avanzados de Clientes

Fecha: 2026-08-30
Entorno: repositorio local, datos sintéticos en SQLite en memoria para las
pruebas del repositorio.
Alcance: contrato, API client, repositorio y panel responsive de filtros de la
lista privada de Clientes.

## Resultado

CUS-A2 queda implementado localmente. La consulta de Clientes acepta filtros
server-side combinables para saldo pendiente, inactividad, gasto histórico y
cantidad de pedidos. El Worker valida y normaliza los parámetros antes de
consultar las métricas agregadas de `orders`; los archivados siguen excluidos.

La interfaz agrega un panel desplegable con chips accesibles para los umbrales
de inactividad, fecha personalizada, gasto mínimo y pedidos mínimos. Los
controles se apilan en móvil y el estado vacío explica cuándo los filtros no
devuelven coincidencias. No se añadió un `<select>` nativo ni se persisten las
preferencias.

## Evidencia focal

- `@publiex/api-contract`: `src/index.test.ts` — 25 pruebas aprobadas; cubre
  filtros válidos, fechas, claves desconocidas/duplicadas, conflicto entre
  `inactive_months` e `inactive_before` y límites numéricos.
- `@publiex/api-worker`: `src/customer-repository.test.ts` — 12 pruebas
  aprobadas; cubre saldo, inactividad por reloj UTC, fecha personalizada,
  gasto mínimo, pedidos mínimos y combinación con métricas reales.
- `@publiex/admin-ui`: cuatro archivos focales — 65 pruebas aprobadas; cubre
  normalización del borrador, cliente API, controlador de búsqueda, render de
  la página y ausencia de `<select>` nativo en el disparador inicial.
- TypeScript de `api-contract`, `api-worker` y `admin-ui`: aprobado.

## Pipeline integrado

`pnpm.cmd check` completó correctamente el 2026-08-30: estructura (21 rutas),
lint, formato, typecheck, 626 pruebas, builds de los paquetes, Wrangler
`--dry-run` y escaneo del bundle sin marcadores de secretos. El lint mantiene
únicamente el warning preexistente de Fast Refresh en
`CustomerDetailPage.tsx`; el build conserva el warning informativo de un chunk
principal mayor de 500 kB.

## Límites y no verificado

- La conexión autenticada a staging, el despliegue y la web pública no se
  tocaron.
- No se creó migración, base local operativa, bucket R2 ni secreto.
- El conector de navegador no estaba disponible durante este corte; por eso la
  comprobación visual se limita al render estático y a los estilos responsive,
  sin afirmar un smoke visual interactivo.
- La paginación continúa con el límite existente de la lista y queda separada
  de este corte.

## Rollback

Revertir el commit de CUS-A2 restaura el contrato, repositorio, cliente y UI
anteriores. No hay cambios remotos ni datos que revertir.
