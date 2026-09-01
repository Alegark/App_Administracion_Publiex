# Verificación local CUS-A3 — Insights de ficha de cliente

Fecha: 2026-08-30
Alcance: rama local `codex/f3a-clientes-core`
Entorno: SQLite en memoria para tests; no se usaron datos reales, staging,
producción, R2 ni la web pública.

## Resultado

La pestaña Resumen de la ficha de cliente ahora consulta una ruta privada
allowlisted y muestra:

- unidades compradas agregadas desde `orders` y `order_items`;
- hasta cinco productos frecuentes, ordenados de forma determinista por
  unidades, pedidos y nombre;
- la nota activa marcada como importante más recientemente, o estado vacío.

El endpoint valida la existencia del cliente, exige Access, rechaza métodos o
segmentos de ruta no admitidos y devuelve un contrato cerrado con
`request_id`. No se añadió migración ni escritura.

## Pruebas focales

- `@publiex/api-contract`: 26 tests.
- `@publiex/api-worker`: 61 tests al ejecutar repositorio y rutas.
- `@publiex/admin-ui`: 17 tests de cliente API y panel comercial.

Casos cubiertos: guard de respuesta, endpoint codificado, agregación de
cantidades y pedidos, límite de productos, selección de nota importante,
cliente ausente, método no permitido, estados de carga/error/reintento y
render del bloque responsive.

## Pipeline completo

`pnpm.cmd check` pasó:

- estructura: 21 rutas requeridas;
- lint: 0 errores; permanece el warning preexistente de Fast Refresh en
  `CustomerDetailPage.tsx:72`;
- formato, TypeScript y tests;
- 632 tests totales (61 contrato, 10 dominio, 17 UI, 304 admin-ui y
  240 Worker);
- builds de paquetes, Wrangler `--dry-run` y escaneo del bundle sin secretos.

El build conserva únicamente el aviso informativo de chunk JavaScript mayor de
500 kB.

## Fuera de alcance y rollback

No se desplegó ni se hizo push. Staging, producción, R2, proveedor de correo y
la web pública permanecen intactos. El rollback es eliminar el endpoint,
repositorio, cliente, estado/UI, pruebas y esta nota, sin tocar el esquema ni
los datos existentes.
