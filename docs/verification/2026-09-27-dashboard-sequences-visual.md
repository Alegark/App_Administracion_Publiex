# Verificación — dashboard sin atajos y secuencias apiladas

- Fecha: 2026-09-27
- Rama: `fix/admin-dashboard-sequences`
- Commit visual: `dd6268b`
- Staging: Worker `publiex-admin`, versión `1630197d-75e9-493e-b34e-4798a3c02d6f`
- URL: https://publiex-admin.publiex.workers.dev
- Sin migraciones ni secretos.

## Cambio

El resumen del dashboard ya no muestra «Nuevo pedido» ni «Nueva cotización».
Esas altas siguen en el menú «Nuevo» de la cabecera.

En Configuración → Documentos → Secuencias, cada tarjeta (Pedido, Cotización,
Recibo) apila prefijo, próximo número y relleno en una sola columna. El
despliegue anterior (`573c48c3`) dejaba dos columnas y el número seguía
saliéndose.

## Prueba

- `Dashboard.test.tsx`: 5 pruebas, sin esos dos botones.
- Bundle publicado: `admin-main-Dh6SaM_3.css` no contiene `dashboard__quick` y
  `.settings-sequence-card .settings-grid--three` usa `minmax(0, 1fr)`.
- `GET /api/v1/health` respondió 200. El HTML apunta a `index-C7C953dg.js`.
