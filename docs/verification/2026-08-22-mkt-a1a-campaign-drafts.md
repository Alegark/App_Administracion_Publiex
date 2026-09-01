# Verificación MKT-A1a — campañas en borrador

Fecha: 2026-08-22

## Alcance verificado

- Contratos y validadores para campañas `draft` por correo.
- Selección de destinatarios `all` o `manual`.
- Migración aditiva `0012_marketing_campaigns.sql`.
- Repositorio transaccional de alta, edición, lista y detalle.
- Destinatarios concretos con snapshots de nombre y correo.
- Solo clientes activos con correo sintácticamente válido.
- Selección manual única y completa; un destinatario no elegible revierte toda
  la operación.
- Revisión optimista, auditoría sin PII y rollback de alta/edición.

## Revisión

Luna Max revisó contratos, límites, selección, snapshots, constraints, SQL
parametrizado, transacciones, aislamiento y auditoría. Aprobó el corte sin
hallazgos críticos, altos o medios. No modificó archivos ni estado externo.

## Evidencia local

Comando:

```text
pnpm.cmd check
```

Resultado:

- estructura: 21 rutas requeridas;
- lint: 0 errores y 1 warning preexistente de Fast Refresh;
- formato y typecheck: aprobados;
- tests: 257 aprobados;
- build y Wrangler dry-run: aprobados;
- bundle: sin marcadores de secretos.

Desglose:

- API contract: 19;
- domain: 4;
- UI package: 17;
- admin UI: 132;
- API Worker: 85.

## Límites

Este cierre es local y server-side. No añade rutas HTTP, cliente frontend,
editor visual, proveedor de correo, outbox, envío, métricas, atribución,
segmentos basados en pedidos ni despliegue remoto.
