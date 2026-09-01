# PUB-A3 — paridad visual del catálogo público (local)

Fecha: 2026-08-29
Entorno: local (`apps/admin-ui`, Vite; sin despliegue ni escrituras remotas)
Referencia visual: `CatalogoPubliex`, rama `agent/publish-catalog-updates`,
commit `9f8f229` (consultado en modo solo lectura).

## Objetivo

Alinear la ruta pública aislada `/catalog` con la experiencia visual de la web
pública existente, retirando patrones propios del panel administrativo sin
modificar la ruta `/`, la web pública publicada, Supabase ni los contratos del
Worker.

## Cambios verificados

- Cabecera pública con marca Publiex/Maracaibo, selector USD/BsF y navegación
  sticky; la búsqueda y las categorías se agrupan en la barra del catálogo.
- Banner/carrusel responsive con fallback de marca, controles de teclado y
  táctiles, puntos de navegación, pausa al enfocar y respeto de movimiento
  reducido. Cuando existen portadas públicas, pueden alimentar las diapositivas;
  no se añadió un endpoint de banners ni se inventó contenido administrable.
- Cuadrícula de productos, estados de carga/vacío/error/reintento y filtros
  conservan la lectura pública existente.
- Detalle con galería, miniaturas, imagen ampliada, variantes, descuentos,
  cantidad y consulta por WhatsApp.
- Carrito persistente con botón flotante, contador, vaciado explícito y panel
  accesible; pie de página y aviso de cookies siguen el lenguaje visual público.
- Responsive revisado en escritorio y móvil de 393 px: el documento queda sin
  overflow horizontal (`scrollWidth === clientWidth` en el viewport móvil).

## Verificación técnica

- `pnpm.cmd check`: correcto.
  - estructura: 21 rutas requeridas presentes;
  - typecheck de los 5 paquetes: correcto;
  - tests: 613 en total (60 contrato, 10 dominio, 17 UI, 290 admin-ui,
    236 api-worker);
  - build de todos los paquetes y `wrangler deploy --dry-run`: correcto;
  - escaneo del bundle: 3 archivos sin marcadores de secretos.
- `pnpm.cmd format:check`: correcto.
- Lint: 0 errores; permanece únicamente el warning preexistente de Fast Refresh
  en `apps/admin-ui/src/features/customers/CustomerDetailPage.tsx:72`.
- Detector visual Impeccable sobre `PublicCatalogApp.tsx`: sin hallazgos.
- Smoke visual local: la UI se cargó en escritorio y 393 × 852 px. El servidor
  Vite de UI se ejecutó sin el Worker/Turso local, por lo que se comprobó
  intencionalmente el estado accionable de error de API; no se interpretó como
  fallo de los contratos remotos.

## Alcance y pendientes

Este corte no crea buckets R2, no migra imágenes, no modifica Turso, no cambia
Access/DNS, no despliega y no hace cutover. Las imágenes administrables de
banners y la carga/entrega real desde R2 requieren el corte de infraestructura
correspondiente; hasta entonces el carrusel usa fallback de marca o portadas
que ya entregue el contrato público.

## Rollback

El cambio es reversible eliminando únicamente las modificaciones de
`apps/admin-ui/src/features/public-catalog/PublicCatalogApp.tsx` y
`apps/admin-ui/src/features/public-catalog/public-catalog.css`. No hubo cambios
de esquema, datos, secretos ni servicios externos.
