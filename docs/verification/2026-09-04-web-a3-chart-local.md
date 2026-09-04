# WEB-A3 — revisión local del gráfico y rangos

Fecha: 2026-09-04 00:00 UTC
Alcance: `apps/admin-ui` y documentación de la presentación de Analíticas web.
Entorno: Vite local en `127.0.0.1:5187` con un mock sintético temporal del
contrato Web API. No se escribieron Turso, R2, staging ni producción.

## Cambios comprobados

- El selector muestra `Hoy`, `3 días`, `7 días`, `30 días`, `Mes actual` y
  `Personalizado`; `7 días` permanece seleccionado por defecto.
- El gráfico `Actividad diaria` usa una sola fila CSS para todos los puntos y
  expone `data-chart-days` para hacer verificable que el número de columnas
  coincide con el rango solicitado.
- El eje horizontal identifica cada día y el eje vertical muestra máximo, mitad
  y cero de los eventos comerciales. Cada barra expone un resumen accesible con
  fecha, total, clics en Agregar e intentos por WhatsApp.
- La presentación del eje ahora explicita la magnitud vertical (`Eventos` o
  `Visitas`) y la dimensión horizontal (`Día`), con guías alineadas para máximo,
  mitad y cero; el lienzo sigue siendo una sola fila desplazable únicamente en
  rangos largos.
- Las visitas y vistas de página continúan como `No disponible` cuando el estado
  de Cloudflare Web Analytics es `not_configured`; el gráfico no presenta esos
  datos como si fueran visitas.

## Gates

| Comprobación | Resultado |
|---|---|
| `AnalyticsPanel.test.tsx` y suite admin-ui | 365 tests OK |
| Detector Impeccable sobre `AnalyticsPanel.tsx` y `web.css` | `[]` |
| `pnpm check` | OK: estructura, lint, formato, tipos, 779 tests, build, Wrangler dry-run y escaneo de bundle |
| Escritorio (DOM, viewport predeterminado 1280 px) | 7 barras, `gridTemplateRows: 166px`, una fila, sin overflow de documento |
| Móvil (DOM, viewport 393×852) | 7 barras, `gridTemplateRows: 158px`, `bodyScrollWidth: 384`, sin overflow de documento |
| Móvil con 30 días (DOM, viewport 393×852) | 30 barras, `gridTemplateRows: 158px`, ancho desplazable solo dentro del gráfico, `bodyScrollWidth: 384` |
| Consola del navegador | Sin errores de aplicación; solo mensajes informativos de Vite/React DevTools |

La revisión responsive fue de DOM y geometría, sin capturas. La comprobación se
realizó con datos sintéticos y se eliminó el mock temporal al terminar.

## Límite y siguiente paso

Este corte no conecta Cloudflare Web Analytics ni cambia el contrato de tráfico.
La serie diaria seguirá siendo comercial hasta que exista una fuente técnica
confirmada para visitas y vistas de página. La integración remota requiere su
propio corte y autorización de infraestructura.
