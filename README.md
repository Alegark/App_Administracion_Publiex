# Publiex Administrativo — visión V1

> Última actualización: 2026-08-16.
> El dueño aprobó sustituir la arquitectura local-first por una aplicación web
> online. `SPECS.md` contiene el contrato completo y `ROADMAP.md` el orden de
> transición.

## Estado actual

- Existe un prototipo React navegable del administrativo y un scaffold
  histórico Tauri/Rust/SQLite. El prototipo sirve para validar composición y
  responsive, pero usa fixtures/estado local y no equivale a funciones
  operativas persistidas.
- El scaffold local, su SQLite de staging y los crates Rust se conservan como
  evidencia y posible rollback técnico; quedan congelados y fuera del objetivo
  V1 mientras no exista una decisión nueva.
- La web pública actual está en el repositorio `Alegark/CatalogoPubliex`. La
  baseline auditada es `agent/publish-catalog-updates`, no `main`.
- Supabase y la web publicada permanecen intactos como producción actual y
  rollback hasta que el nuevo sistema esté completo, validado y aprobado.
- El catálogo XLSX y los snapshots de Supabase ya fueron analizados. Consultar
  `docs/data/PRODUCT_CATALOG_MODEL.md` y los informes de `docs/spikes/`.
- El Worker de staging `publiex-admin` está desplegado en la cuenta personal y
  protegido por Cloudflare Access OTP. Turso staging está aprovisionado; R2
  permanece pendiente. No se han creado recursos de producción desde este repo.
- El árbol local ya contiene el primer corte parcial de clientes conectado al
  Worker/Turso. El estado exacto, sus faltantes y la diferencia local/staging se
  mantienen únicamente en `ROADMAP.md`.
- El QA manual del prototipo está en
  `docs/verification/2026-08-15-qa-walkthrough.md`; allí se registran los
  botones muertos, pantallas ausentes y problemas responsive encontrados.

## Decisión arquitectónica vigente

Publiex será una aplicación web responsive y dependiente de Internet:

```text
Navegador / PWA
      |
      v
Workers Static Assets + Worker/API
      |                    |
      v                    v
Turso Cloud             Cloudflare R2
datos operativos        imágenes, banners y documentos
```

- **Workers Static Assets:** interfaz administrativa servida en el mismo origen
  que el Worker/API.
- **Cloudflare Worker:** API, autenticación, autorización, validaciones,
  acceso a Turso y operaciones privadas de R2.
- **Turso Cloud:** única base operativa de V1, incluidos los datos privados.
- **Cloudflare R2:** binarios de productos, banners y documentos; Turso guarda
  únicamente metadatos y claves de objeto.
- **PWA responsive:** misma aplicación desde escritorio, tablet y teléfono;
  no existe servidor LAN ni aplicación móvil separada.
- **Sin SQLite operativo:** no existe sync SQLite ↔ Turso, outbox local ni
  resolución de conflictos offline en V1.

La aplicación puede almacenar el shell y recursos estáticos como PWA, pero las
operaciones de negocio requieren conexión. Si no hay Internet, debe mostrarse un
estado claro y evitar prometer que una escritura se guardó.

## Entornos y propiedad

Se usarán dos entornos estrictamente separados:

| Entorno | Propietario | Propósito | Datos |
|---|---|---|---|
| `staging` | cuenta personal del dueño/desarrollador | pruebas y validación | ficticios o copia sanitizada |
| `production` | cuenta empresarial de Publiex | operación real | reales |

Reglas:

- staging usa una URL temporal `*.workers.dev`, bucket y base
  separados;
- producción se recrea desde Git y configuración versionada, no se improvisa
  copiando opciones del dashboard;
- secretos y tokens se crean de nuevo en cada cuenta y nunca entran al repo;
- el repositorio puede desplegar staging mediante Wrangler y reservar Workers
  Builds/integración Git para producción;
- los objetos R2 se copian con herramienta S3-compatible/rclone y se validan
  mediante conteos, tamaño y SHA-256;
- DNS, dominio, certificados y analíticas se configuran nuevamente en la cuenta
  de producción; los históricos de analítica de staging no se trasladan.

## Qué será Publiex Administrativo

Centralizará:

- clientes, cotizaciones, pedidos y pagos;
- productos, categorías, variantes, descuentos y disponibilidad pública;
- tasa USD/BsF con dos decimales y precios exactos;
- presupuestos, recibos, informes y exportaciones;
- banners e imágenes de la web;
- marketing, campañas y métricas de conversión;
- administración coordinada del catálogo público;
- backups exportables y recuperación verificada.

El sistema no es POS, ERP, contabilidad ni inventario completo. Un precio exacto
de `0` es válido y se presenta como `Gratis`. `stockQuantity` conserva su
semántica pública simple: cero significa por encargo y positivo comunica
disponibilidad, sin crear kardex.

## Experiencia esperada

- Dashboard compacto con ventas, cobros, pedidos y acciones prioritarias.
- Búsqueda global de clientes, pedidos, cotizaciones, teléfonos, documentos y
  productos.
- Listas con columnas alineadas en escritorio y tarjetas compactas y etiquetadas
  en móvil.
- Cotizaciones convertibles a pedidos sin reescribir datos.
- Estados de producción separados de los estados de pago.
- Cambio USD/BsF accesible desde la cabecera.
- Gestión ordenable de imágenes de producto y banners, incluida la portada.
- Presupuesto y recibo con vista previa, logo oficial y exportación PDF.
- Acceso desde teléfono sin depender de estar en la misma red local.
- Estados loading, vacío, error y sin conexión explícitos y accesibles.

`STYLE.md` y `docs/design/` definen el sistema visual, componentes, responsive y
pantallas que deben respetarse.

## Imágenes y archivos

No guardar imágenes como Base64 ni BLOB en Turso. La carga prevista es:

```text
archivo del equipo -> API/URL firmada -> R2
                                     -> Turso: key, posición, portada,
                                        mime, dimensiones, bytes y checksum
```

Rutas lógicas propuestas:

```text
products/{product_id}/{image_id}.webp
banners/{banner_id}/{image_id}.webp
documents/{document_type}/{document_id}/{file_id}.pdf
```

Eliminar y reordenar son operaciones auditadas. Una portada es una propiedad de
metadatos; no depende del nombre físico del archivo.

## Seguridad mínima

- El navegador nunca recibe tokens administrativos de Turso ni credenciales R2.
- Toda escritura pasa por el Worker/API autenticado.
- Los roles, sesiones, límites, validación y auditoría se aplican del lado
  servidor.
- Los secretos viven en el gestor de secretos del entorno.
- Staging no usa datos reales sin sanitización explícita.
- Supabase no se modifica ni elimina antes del cutover y rollback aprobados.

## Analítica

- Cloudflare Web Analytics cubre visitas, rutas, procedencia, dispositivo,
  navegador y Core Web Vitals.
- Workers Analytics/Logs cubre API, fallos y rendimiento técnico.
- Los eventos comerciales propios viven en Turso, por ejemplo
  `product_view`, `add_to_cart`, `whatsapp_clicked`, `quote_completed` y
  `purchase_attributed`.
- No almacenar PII innecesaria en eventos.

## Repositorios

V1 mantiene repositorios coordinados:

```text
App_Administracion_Publiex  # especificación, prototipo administrativo y transición
CatalogoPubliex             # web pública actual y baseline de migración
```

La decisión de unirlos o redefinir su propiedad se toma después del spike de
arquitectura Cloudflare. Hasta entonces no mover código entre repositorios sin
propuesta y aprobación específicas.

## Verificación disponible

Para el scaffold/prototipo actual:

```powershell
pnpm install
pnpm verify:structure
pnpm lint
pnpm format:check
pnpm typecheck
pnpm test
pnpm build
pnpm check
```

El último `pnpm.cmd check` completo fue aprobado el 2026-08-15 con 37 tests,
builds y escaneo del bundle. El 2026-08-16 el árbol local aprobó estructura,
lint, formato, TypeScript y 50 tests; build y escaneo no se repitieron después
del corte de clientes. Los detalles verificables viven en `ROADMAP.md` y
`docs/verification/`.

Los comandos Rust continúan disponibles únicamente para verificar el trabajo
histórico congelado; ya no constituyen el gate de la arquitectura V1 online.

## Para contribuir

Leer primero `AGENTS.md` y el siguiente corte de `ROADMAP.md`. `AGENTS.md`
indica qué sección adicional cargar según el tipo de tarea; no es necesario
leer todos los documentos ni todo el historial. No crear `PROJECT_CONTEXT.md`,
`CONVERSATION_CONTEXT.md` ni `SPEC.md`.
