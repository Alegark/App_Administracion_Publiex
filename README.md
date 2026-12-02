# Publiex Administrativo

Aplicación web administrativa de Publiex: frontend responsive, Worker/API
privado y contratos compartidos para operar clientes, cotizaciones, pedidos,
pagos, catálogo, documentos y marketing.

## Fuentes de verdad

- [`AGENTS.md`](AGENTS.md): reglas de colaboración, límites y autoridad documental.
- [`SPECS.md`](SPECS.md): alcance, arquitectura, datos y reglas de negocio.
- [`docs/STYLE.md`](docs/STYLE.md): UX/UI, responsive y presentación visual.
- [`ROADMAP.md`](ROADMAP.md): estado comprobado, dependencias y siguiente corte.
- [`docs/README.md`](docs/README.md): mapa de documentación activa e histórica.

El README orienta el arranque; no duplica el estado mutable de `ROADMAP.md` ni
crea decisiones paralelas.

## Arquitectura V1

Publiex mantiene dos aplicaciones web separadas y dependientes de Internet:

```text
Clientes                                Equipo Publiex
   |                                         |
   v                                         v
Web pública + Worker público          Administrativo + Worker privado
www.publiexmaracaibo.com              admin.publiexmaracaibo.com
   |                                         |
   +------------------+----------------------+
                      |
               Turso Cloud + R2
```

- Cada aplicación tiene frontend, Worker/API, origen, dominio y pipeline
  independientes; solo comparte origen con su propio Worker.
- El Worker administrativo aplica autenticación, permisos, validación, límites,
  auditoría y acceso a Turso/R2.
- Turso Cloud es la única base operativa V1. R2 almacena binarios; Turso guarda
  claves, metadatos, orden, portada y checksums.
- El navegador no recibe credenciales de Turso ni de R2.
- La PWA puede cachear el shell, pero las lecturas y escrituras operativas
  requieren Internet. No hay SQLite operativo, sync local, servidor LAN ni
  pairing en V1.

El scaffold histórico Tauri/Rust/SQLite se conserva como evidencia congelada y
rollback técnico; no es la arquitectura de producción V1.

## Entornos y datos

- `staging` usa cuenta, base, bucket y secretos separados, con datos ficticios
  o sanitizados.
- `production` usa la cuenta empresarial, recursos recreados desde configuración
  versionada y datos reales; ningún secreto entra al repositorio.
- El navegador envía archivos al Worker o a una URL firmada; R2 guarda los
  binarios y Turso conserva claves, metadatos, orden, portada y checksum. No se
  usa Base64 como almacenamiento definitivo.
- El modelo de catálogo está en
  [`docs/data/PRODUCT_CATALOG_MODEL.md`](docs/data/PRODUCT_CATALOG_MODEL.md).
  Las auditorías de la web pública y de Supabase están en
  [`docs/spikes/current-publiex-audit.md`](docs/spikes/current-publiex-audit.md)
  y [`docs/spikes/current-supabase-inventory.md`](docs/spikes/current-supabase-inventory.md).

## Alcance funcional

El administrativo centraliza clientes, cotizaciones, pedidos, pagos, productos,
categorías, variantes, descuentos, disponibilidad pública, documentos,
informes, banners, imágenes y campañas. No es POS, ERP, contabilidad ni
inventario completo. `0` es un precio válido y se presenta como `Gratis`;
`stockQuantity` expresa disponibilidad pública simple.

La aplicación pública vive en `Alegark/CatalogoPubliex`. La ruta `/catalog` de
este repositorio es transitoria y debe extraerse o adaptarse antes del cutover;
la decisión de despliegues separados está en
[`docs/decisions/0011-separated-public-admin-deployments.md`](docs/decisions/0011-separated-public-admin-deployments.md).

## Arranque y verificación

Desde la raíz del repositorio:

```powershell
corepack pnpm install --frozen-lockfile
corepack pnpm check
```

También están disponibles los scripts individuales definidos en
`package.json` (`verify:structure`, `lint`, `format:check`, `typecheck`,
`test` y `build`). Los detalles verificables y la diferencia entre local,
staging y producción viven en `ROADMAP.md` y `docs/verification/`.

## Contribución

Lee [`AGENTS.md`](AGENTS.md) y la sección **Estado vigente y siguiente corte**
de [`ROADMAP.md`](ROADMAP.md) antes de trabajar. Cada corte parte de `main` en
una rama corta descriptiva, pasa los gates, y sigue el cierre Git de
[`docs/decisions/0013-git-delivery-workflow.md`](docs/decisions/0013-git-delivery-workflow.md).
Un push o merge no autoriza despliegues ni cambios en servicios externos.
