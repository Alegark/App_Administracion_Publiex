# Verificación local — acciones de banners y plantillas

Fecha: 2026-08-31  
Entorno: workspace local, sin despliegue ni escrituras remotas  
Alcance: completar la alineación visual de las dos superficies de tarjetas que
quedaban fuera del corte transversal de listados.

## Cambios comprobados

- Banners conserva tres zonas estables en escritorio: media, contenido y
  acciones. Las acciones usan una cuadrícula de ancho controlado, con
  `Eliminar` ocupando una fila completa para no dejar botones flotando ni
  empujar el contenido.
- En tablet las acciones de banners pasan a una fila propia de cuatro pistas;
  en móvil se distribuyen en dos columnas con targets de 44 px y sin scroll
  horizontal.
- Plantillas conserva contenido y acciones en dos pistas previsibles en
  escritorio. Sus cuatro acciones comparten una cuadrícula 2 × 2 y un ancho
  coherente; en tablet/móvil las acciones ocupan el ancho disponible con los
  mismos targets táctiles.
- No se modificaron contratos, datos, permisos, R2, textos de negocio ni
  comportamiento de las acciones.

## Archivos de estilo

- `apps/admin-ui/src/features/web/web.css`
- `apps/admin-ui/src/features/marketing/marketing.css`

## Verificación ejecutada

```text
pnpm.cmd format:check                                          PASS
pnpm.cmd check                                                  PASS
  api-contract: 13 archivos / 61 pruebas
  domain: 1 archivo / 10 pruebas
  ui: 1 archivo / 17 pruebas
  admin-ui: 58 archivos / 314 pruebas
  api-worker: 29 archivos / 246 pruebas
  manifest: 2 pruebas
  lint, typecheck, builds, Wrangler dry-run y bundle scan: PASS
```

El build conserva únicamente el aviso conocido del chunk principal de
administración (~629 kB sin comprimir); no cambia el resultado del pipeline.

## Límites

La sesión local utilizada para el smoke de shell no está autenticada, por lo
que este registro demuestra la consistencia del CSS y del pipeline, pero no
sustituye una revisión con datos reales en staging. No se hizo commit, push,
deploy ni cambio de infraestructura.
