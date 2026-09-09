# 0011 — Web pública y administrativo en despliegues separados

- Estado: aprobada
- Fecha: 2026-08-30
- Relacionado con: `SPECS.md` secciones 3, 4.3, 10, 26 y 38

> La separación de aplicaciones sigue vigente. La columna de acceso y los
> pasos que mencionan Access quedan sustituidos para el login normal por el
> BFF Auth0 de `docs/decisions/0020-auth0-bff-login.md`; Access solo es rollback
> durante el cutover.

## Contexto

Publiex tiene dos superficies con actores y límites de confianza distintos:

- la web pública atiende clientes anónimos, muestra el catálogo y prepara la
  consulta por WhatsApp;
- el administrativo gestiona clientes, catálogo, ventas, pagos, marketing,
  documentos y configuración privada.

La web vigente vive en `Alegark/CatalogoPubliex`. El nuevo administrativo vive
en `App_Administracion_Publiex`. Este último incluye temporalmente `/catalog`
para validar contratos, responsive y compatibilidad antes del cutover, pero esa
ruta no define la topología final de producción.

## Decisión

V1 se entrega como **dos aplicaciones, dos Workers, dos orígenes y dos pipelines
de despliegue independientes**:

| Superficie | Repositorio | Worker lógico | Producción | Acceso |
|---|---|---|---|---|
| Web pública | `Alegark/CatalogoPubliex` | `publiex-web-production` | `https://www.publiexmaracaibo.com` | anónimo, solo lectura pública allowlisted |
| Administrativo | `App_Administracion_Publiex` | `publiex-admin-production` | `https://admin.publiexmaracaibo.com` | Auth0 BFF; Access solo rollback durante el cutover |

El mismo criterio se replica en staging mediante Workers distintos y URLs
temporales independientes: `publiex-web-staging` y `publiex-admin-staging`.
Los nombres son lógicos y se recrean en la cuenta empresarial; no autorizan
crear o renombrar recursos existentes por sí solos.

"Frontend y Worker/API en el mismo origen" se aplica **dentro de cada
aplicación**, no significa que la web pública y el administrativo compartan
origen o bundle:

- el Worker público sirve los assets públicos y únicamente la superficie
  anónima `GET /api/v1/catalog/*`;
- el Worker administrativo sirve el panel y las rutas privadas autenticadas;
- el Worker público no expone rutas de escritura ni módulos administrativos;
- El login Auth0 del Worker protege las rutas administrativas y no se coloca
  delante del catálogo público; Access no se combina con esa sesión y solo
  queda como rollback durante el cutover.

Ambos Workers coordinan el mismo Turso autoritativo y los recursos R2 aprobados
de su entorno, pero usan configuración, credenciales y bindings propios. El
Worker continúa siendo la única parte que accede a Turso/R2. Las respuestas
públicas mantienen una allowlist estricta y nunca incluyen datos privados,
revisiones, auditoría, snapshots internos o credenciales.

El código y diseño público desarrollado temporalmente en `/catalog` debe
extraerse o adaptarse al repositorio `CatalogoPubliex`. El panel `/admin` legacy
de ese repositorio se retira solo después de que el nuevo administrativo pase
sus gates. La producción administrativa final no publica `/catalog`, y la web
pública final no incluye shell, rutas o componentes administrativos.

## Plan de despliegue

1. Mantener la web/Supabase actuales intactos como rollback.
2. Cerrar contratos públicos y privados; ninguna ruta cambia de superficie sin
   pruebas de autorización y allowlist.
3. Desplegar y validar primero `publiex-admin-staging` con el BFF Auth0, Turso
   staging y datos ficticios; mantener Access apagado como rollback.
4. Preparar `publiex-web-staging` desde `CatalogoPubliex`, consumir únicamente
   `GET /api/v1/catalog/*` y comprobar catálogo, carrito, moneda, WhatsApp,
   banners, imágenes y responsive.
5. Integrar R2 en staging con el lote pequeño aprobado y verificar conteos,
   bytes y SHA-256 antes de copiar el catálogo completo.
6. Crear en la cuenta empresarial los dos Workers de producción, sus secretos,
   bindings y pipelines Git de forma independiente. El administrativo recibe
   el BFF Auth0 antes de cualquier dato real; Access solo se reactivaría para
   rollback.
7. Publicar ambos Workers primero en hostnames temporales, ejecutar smoke,
   seguridad, accesibilidad, móvil/escritorio, backup y restauración.
8. Ejecutar backup final e importación incremental; cambiar
   `admin.publiexmaracaibo.com` y después `www.publiexmaracaibo.com` únicamente
   cuando sus gates independientes estén aprobados.
9. Mantener Vercel/Supabase y versiones Worker anteriores durante el período de
   observación. El rollback de una aplicación no obliga a revertir la otra.
10. Retirar `/admin` legacy, `/catalog` transitorio y la plataforma anterior
    solo mediante aprobaciones destructivas separadas.

Commit, push, creación de Workers, secretos, bindings, Access, R2, DNS, deploy y
cutover conservan aprobaciones operativas separadas. Esta ADR solo fija la
arquitectura y el orden.

## Consecuencias

- Una falla o despliegue del catálogo no publica cambios del administrativo, y
  viceversa.
- El catálogo permanece accesible sin exponer el origen protegido por Access.
- Hay dos pipelines y dos configuraciones que mantener y verificar.
- Los contratos públicos deben permanecer compatibles durante el cutover.
- La telemetría técnica se separa por Worker; los eventos comerciales se
  correlacionan en Turso sin PII innecesaria.

## Rollback

- Web pública: restaurar DNS al deployment vigente de Vercel/Supabase o a la
  versión Worker pública anterior.
- Administrativo: restaurar la versión Worker administrativa y la pareja de
  secretos Turso anterior; no modificar DNS público.
- Datos: no revertir migraciones destructivamente. Restaurar siempre en recursos
  aislados y cambiar bindings solo después de verificar integridad.

## Alternativas descartadas

- Un único bundle/origen para público y administrativo: acopla despliegues,
  amplía la superficie protegida y puede bloquear el catálogo con Access.
- Mantener el panel `/admin` legacy como administración final: duplica reglas y
  conserva el backend que se está reemplazando.
- Exponer Turso o R2 directamente al navegador público: filtra credenciales y
  evita aplicar allowlists, validación y auditoría server-side.
