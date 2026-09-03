# F8-A6 — Matriz transversal de lecturas privadas

Fecha: 2026-09-02  
Entorno: local, SQLite efímera, sin escrituras remotas

## Objetivo

Comprobar que las lecturas administrativas requieren identidad de Cloudflare
Access, rechazan parámetros de consulta no previstos antes de consultar Turso y
mantienen respuestas con claves allowlisted, sin credenciales ni detalles
internos.

## Cobertura

- 44 rutas privadas representativas de sesión, control, configuración, web,
  documentos, categorías, clientes, productos, cotizaciones, pedidos, pagos y
  marketing rechazaron una solicitud sin identidad con `401 UNAUTHORIZED` y
  `request_id`.
- 41 variantes de esas familias con `?unknown=1` devolvieron
  `400 VALIDATION_ERROR` antes de verificar disponibilidad de la base de datos.
  Las listas conservan sus parsers de filtros, límites y paginación; las
  subrutas sin filtros rechazan cualquier parámetro.
- 18 respuestas exitosas con SQLite efímera conservaron exactamente las claves
  de sus contratos (incluidos Dashboard, Informes, web, documentos, listas
  comerciales y Marketing). La matriz no encontró `access_token`,
  `refresh_token`, `client_secret`, `password`, `authorization`, `r2_key`,
  `bucket_scope`, `stack` ni `sql` en los cuerpos serializados.
- La allowlist anónima del catálogo público no se incluyó en la matriz privada;
  sus lecturas permanecen separadas y siguen cubiertas por las pruebas de
  catálogo.

## Cambios

- Se añadió una validación común de claves de query con rechazo de duplicados y
  parámetros desconocidos.
- Los parsers de listas se ejecutan antes de comprobar el executor, de modo que
  una consulta inválida no se convierte en un `503` ni alcanza Turso.
- Las rutas privadas sin filtros declaran explícitamente una query vacía.
  No se cambiaron contratos de datos, migraciones, secretos ni reglas de
  negocio.

## Verificación

El corte focal pasó:

```text
pnpm --filter @publiex/api-worker test -- --run apps/api-worker/src/index.test.ts -t F8-A6
39 archivos de prueba, 303 pruebas aprobadas
```

La verificación completa pasó con 762 pruebas del workspace y 1 del manifest
(763 comprobaciones), estructura, lint, formato, TypeScript, builds, Wrangler
dry-run y escaneo del bundle. El dry-run solo mostró el aviso conocido de
`EROFS` al intentar escribir el log local; no hizo escrituras remotas.

## Alcance y rollback

No se tocaron CatalogoPubliex, Vercel, producción, staging, Gmail, R2 ni
secretos. El rollback es revertir el commit del corte; no hay migraciones ni
datos externos que restaurar.
