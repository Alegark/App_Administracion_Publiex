# ADR-0003 — Sesiones administradas por Cloudflare Access

- Estado: supersedida el 2026-09-08 por `ADR-0020`; se conserva como rollback
- Fecha: 2026-08-27
- Relacionado con: `AGENTS.md`, `SPECS.md` §§8–9, `ROADMAP.md` y SET-A4

> Esta ADR documenta la frontera Access anterior. Auth0 BFF es ahora la
> autoridad del login normal; Access solo se conserva como rollback durante el
> cutover y la presente decisión no autoriza combinar ambas sesiones.

## Contexto

La especificación conceptual conserva tablas de usuarios, sesiones y
dispositivos de una alternativa local-first. La arquitectura vigente de V1 es
una aplicación web en Cloudflare Workers y el acceso ya está protegido por
Cloudflare Access. Mantener otra sesión paralela dentro de Turso duplicaría la
identidad, el cierre de sesión y la recuperación de acceso.

## Decisión

- Cloudflare Access es la autoridad de identidad, autenticación, expiración,
  revocación y recuperación de sesiones de V1.
- El Worker valida la identidad de Access y la usa para autorización y
  auditoría; no crea una tabla operativa `sessions`, no guarda contraseñas y no
  expone tokens al navegador.
- Configuración muestra la identidad actual, el estado de la sesión y un
  enlace same-origin a `/cdn-cgi/access/logout`. La administración de otros
  dispositivos y la recuperación se realizan en Access.
- La preferencia de carpeta de exportes (`export_settings`) solo guarda texto
  de configuración y revisión optimista. El navegador conserva el control de
  la ubicación real de descarga; el Worker no accede al sistema de archivos.

## Consecuencias

- Hay una sola sesión de autoridad y se evita sincronizar estados de acceso.
- El cierre de sesión funciona mediante el endpoint administrado por Access,
  sin un endpoint propio que pueda divergir.
- La vista no promete seleccionar carpetas ni administrar dispositivos desde la
  aplicación hasta que exista una decisión específica de plataforma.
- Un smoke autenticado sigue siendo necesario en staging; las pruebas locales
  solo verifican el contrato, la autorización y el enlace de la interfaz.

## Alternativas descartadas

- Crear sesiones y contraseñas propias en Turso: duplicaría la frontera de
  seguridad y contradice la arquitectura online aprobada.
- Persistir una ruta local como acceso al sistema de archivos: no es posible
  ni seguro desde un navegador y no se usará como mecanismo de descarga.
