# Arquitectura objetivo

La arquitectura V1 aprobada está definida por
[`ADR-0002`](../decisions/0002-online-cloudflare-turso-r2.md).

```text
Navegador/PWA React
        |
Workers Static Assets + Worker/API en el mismo origen
        |
Cloudflare Worker API + auth + autorización
        |                         |
Turso Cloud                  Cloudflare R2
datos operativos             imágenes/documentos
```

## Reglas

- La UI consume contratos validados; no accede directamente a Turso o R2.
- Las reglas de dinero, estados e históricos no dependen del framework.
- El Worker posee los secretos y aplica allowlists para datos públicos.
- Turso es la única base operativa; R2 almacena binarios y Turso sus referencias.
- Staging personal y producción empresarial son entornos/cuentas separados.
- No existe SQLite operativo, servidor LAN, Tauri, outbox o escritura offline V1.

## Estado del scaffold

Los directorios `crates/` y `apps/admin-ui/src-tauri/` son evidencia del enfoque
anterior. Permanecen congelados hasta aprobar un corte de limpieza; no deben usarse
como arquitectura de referencia ni borrarse sin autorización.

La estructura final de deployment se decide en el spike de Fase 0/1 y se registra
en una ADR antes de crear o mover código.
