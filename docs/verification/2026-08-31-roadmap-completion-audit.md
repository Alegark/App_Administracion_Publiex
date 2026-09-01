# Auditoría de cierre del roadmap — 2026-08-31

## Propósito

Esta nota contrasta el estado vigente de `ROADMAP.md` con la arquitectura de
`AGENTS.md` y `SPECS.md`. No redefine el siguiente corte: `ROADMAP.md` sigue
siendo la única fuente de estado. La auditoría evita confundir código local
verificado con operación en staging o producción.

## Capacidades verificadas localmente

- Shell, sesión/Access, búsqueda global, conectividad y bloqueo de mutaciones
  sin conexión.
- Clientes: CRUD, archivo, contacto normalizado, WhatsApp/correo y ficha
  comercial con pedidos, cotizaciones, pagos e insights.
- Productos y categorías: CRUD, variantes, descuentos, disponibilidad,
  publicación independiente, cuadrícula responsive y media privada local.
- Cotizaciones, pedidos, pagos y recibos: snapshots, revisión optimista,
  conversión, estados, saldos multimoneda y PDF local desde snapshot.
- Dashboard e informes: consultas server-side, eje semanal de siete días,
  métricas, CSV/XLSX y salida de impresión.
- Marketing: audiencia, segmentos, snapshots, consentimiento, outbox local,
  plantillas y resultados sin envío real.
- Configuración: empresa/documentos, secuencias, IVA, recordatorios, métodos
  de pago y preferencias de exportación.
- Catálogo público transitorio `/catalog`: lectura allowlisted, búsqueda,
  carrito, moneda, banners y responsive sin incluir credenciales.
- UX/UI transversal: acciones y columnas alineadas en desktop/tablet/móvil;
  banners y plantillas usan zonas de acción estables y targets de 44 px.

## Evidencia de la comprobación local

El último `pnpm.cmd check` ejecutado el 2026-08-31 pasó:

- 675 pruebas del workspace y 2 del manifest (677 comprobaciones);
- estructura, ESLint, Prettier, TypeScript y builds;
- Wrangler dry-run y escaneo de marcadores de secretos.

El smoke de navegador local comprobó el shell sin autenticación en 393×852 y
1280×720: el ancho de documento coincidió con el viewport y no hubo errores ni
avisos de consola. Esa sesión no prueba listas con datos reales.

## Preflight remoto de solo lectura

- Wrangler está autenticado y el bucket `publiex-admin-staging-private` existe.
- El Worker remoto continúa protegido por Cloudflare Access: una petición
  anónima a `/api/v1/health` responde `302` hacia el login de Access.
- Revalidación HTTPS de solo lectura del 2026-08-31: los encabezados de
  `/api/v1/health` conservaron `302 Found`, `Www-Authenticate:
  Cloudflare-Access` y `Server: cloudflare`; no se siguió la redirección ni se
  enviaron credenciales o mutaciones.
- El despliegue activo consultado inicialmente era una versión anterior que
  contenía el smoke remoto de lectura privada de media ya documentado. El
  diagnóstico posterior de `/products` encontró que el bundle publicado sigue
  siendo anterior al cambio local; no se da por acreditada una promoción de
  este corte.
- Un primer intento con el `.env` raíz fue rechazado antes de conectar porque
  apunta a la base histórica `publiex-admin-staging-alegark`. Usando las
  variables de `apps/api-worker/.dev.vars`, que sí apuntan a
  `publiex-admin-staging-v2`, el plan de migración en modo lectura confirmó que
  `0001`–`0026` están aplicadas y solo queda pendiente `0027` (artefactos PDF).
  No se usó `--apply` y la base remota no fue modificada.
- Los conteos agregados de integridad en `staging-v2` muestran un objeto de
  media `ready` y uno `pending_delete`, sin media huérfana ni enlaces de
  producto huérfanos. El objeto pendiente se conserva para el smoke y la
  limpieza controlada de F4-A2; no se ejecutó ningún borrado.
- La navegación autenticada de solo lectura en una versión remota previa
  confirmó que el detalle de un producto puede devolver la preview privada con
  `naturalWidth=920`, `naturalHeight=704` y `complete=true`, sin exponer
  `r2_key` ni registrar errores o avisos de consola. El cambio local del eje
  del dashboard mantiene las marcas `1/7/14/21/28/31`; falta revalidarlo en el
  bundle remoto actual.
- La sesión remota actual de `Página web → Banners` sigue sirviendo el copy de
  la versión anterior. No se crearon registros ni se subió media durante esta
  lectura.

La discrepancia del `.env` raíz debe resolverse antes de usar ese archivo para
operaciones de staging (sin copiar secretos entre entornos). La plantilla
versionada `.env.example` quedó alineada a `staging-v2`; el archivo `.env` real
continúa siendo responsabilidad local y no se versiona. El esquema de
`staging-v2` está listo, pero el gate F4-A2 aún requiere el smoke de datos y
media contra los servicios remotos.

## Revalidación remota del control de archivo (2026-08-31)

- La sesión autenticada se recuperó en el panel de staging y el producto
  sintético `F4A2 Smoke Product 20260831` quedó identificado como
  `d01fa910-ab6c-42c3-ab54-43b0369b8049`.
- El producto sintético existente `Smoke R2 Product` conserva una preview real
  desde la ruta privada: `920 × 704`, `complete=true`, `loading=lazy`, sin
  `r2_key` en el DOM y sin errores o avisos de consola.
- El selector de archivos del navegador integrado no expuso un `filechooser`
  utilizable. Una interacción alternativa se detuvo antes de enviar el archivo;
  no se transfirió ninguna imagen local, no se creó ningún objeto R2 nuevo y no
  se guardó un cambio accidental en el formulario.
- La consulta posterior a `staging-v2` confirmó que el fixture sintético no
  tiene enlaces ni objetos de media (`product_media=0`, `media_objects=0` para
  su prefijo). No se ejecutaron borrados ni se tocaron registros ajenos.

El upload multipart de un archivo local requiere una autorización operativa
explícita para el archivo y el bucket concretos. Hasta contar con ella y con un
control de archivo utilizable, el ciclo de mutación de F4-A2 permanece abierto;
la lectura privada ya comprobada no se debe presentar como prueba de carga.

El verificador `pnpm.cmd verify:structure` incorpora una aserción sobre la
plantilla para detectar de inmediato si vuelve a apuntar a la base histórica;
no inspecciona valores del `.env` real.

## Pendientes que requieren frontera externa

1. **F4-A2/R2 staging:** desplegar el release actual, ejecutar el ciclo ficticio
   de producto y banner (carga, preview privado, reemplazo, retirada,
   eliminación e idempotencia), comprobar estados de limpieza, auditoría,
   conteos/bytes/SHA-256 y repetir smoke autenticado móvil/escritorio.
2. **Reconciliación y lote Supabase → R2/Turso:** ejecutar primero un lote
   pequeño con el manifest, comparar excepciones y conservar rollback. No usar
   `import-snapshot-to-sqlite.py`; ese script es histórico.
3. **MKT-A4d:** configurar proveedor real, secretos/bindings por entorno,
   rate-limit, reintentos, rebotes, observabilidad y envío controlado en
   staging. El outbox local no envía correo.
4. **Presupuesto/documentos online:** persistir artefactos y habilitar selección
   de imágenes R2 solo mediante Worker aprobado; la generación actual es local
   y no escribe servicios.
5. **Web pública separada:** extraer/adaptar `/catalog` al repositorio
   `Alegark/CatalogoPubliex`, integrar la política pública de R2 y desplegar un
   Worker/pipeline independiente. El sitio vigente no se toca hasta el cutover.
6. **Producción empresarial:** crear recursos y secretos en la cuenta
   empresarial, configurar dominios/Access, migrar datos con scripts
   repetibles y ejecutar smoke, restauración y período de rollback.

Cada punto anterior conserva su aprobación operativa, credenciales y rollback;
ninguno se considera realizado por la presencia de archivos locales o por un
build verde.

## Revalidación completa local (2026-08-31)

Se ejecutó `pnpm.cmd check` desde la raíz sin modificar servicios externos:

- `pnpm verify:structure`: 21 rutas requeridas presentes.
- `pnpm lint`, `pnpm format:check` y `pnpm typecheck`: correctos.
- Pruebas: 13 archivos/64 pruebas de `api-contract`, 1/10 de `domain`, 2/19
  de `ui`, 58/327 de `admin-ui`, 29/255 de `api-worker` y 2 pruebas del
  manifest de inventario: 677 comprobaciones en total.
- Build: 1.813 módulos Vite transformados; `wrangler deploy --dry-run` leyó
  35 archivos y confirmó los bindings `MEDIA_BUCKET`, `ASSETS` y
  `MEDIA_BUCKET_SCOPE` sin publicar cambios.
- `scan:bundle`: tres archivos del bundle sin marcadores de secretos.

Esta ejecución demuestra la salud local del corte; no sustituye el smoke remoto
de mutaciones R2/Turso, la migración ni los gates de correo, web pública y
producción descritos arriba.

## Siguiente acción segura

El código local queda listo para el gate F4-A2. Antes de escribir datos,
desplegar o cambiar recursos, debe existir una autorización operativa explícita
para ese corte y un registro de los IDs/secretos solo en el entorno local. Hasta
entonces, no se deben marcar F4-A2, MKT-A4d ni la migración/cutover como
completados.

