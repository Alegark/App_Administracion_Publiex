# UI compartida

Primitives y patrones visuales reutilizables que siguen `docs/STYLE.md`.

- Sin reglas de negocio.
- Sin variantes duplicadas por modulo.
- Accesibles con teclado y touch.
- Tokens de marca centralizados (los define el consumidor en `:root`).
- Responsive por recomposicion, no por reduccion 1:1 de desktop.

## Componentes disponibles

Formulario y seleccion:

- `Button` con variantes `primary | secondary | yellow | danger`
- `IconButton`
- `Input`, `Select`, `Textarea` con `label`, `hint` y `error`
- `SearchInput` con limpiar por boton y tecla `Escape`
- `Checkbox` y `Switch` (`role="switch"`)

Estado y contenido:

- `Badge` con tones `brand | neutral | success | warning | danger | info`
- `Card`
- `Metric` (principal/secundaria con tone)
- `ServiceStatusIndicator` (disponibilidad real del servicio)
- `SyncIndicator` (compatibilidad temporal del scaffold historico)
- `Tabs` con navegacion por teclado
- `EmptyState`

Overlays y feedback:

- `Modal`
- `Drawer` (lateral en desktop, bottom sheet en movil)
- `ToastProvider` + `useToast`

## Contrato de tokens

Los estilos usan variables CSS con fallback. El consumidor define los tokens de
`docs/STYLE.md` en `:root`; `apps/admin-ui/src/styles/tokens.css` es la referencia.

## Pendiente de `docs/STYLE.md` seccion 55

Se incorporan cuando un corte vertical las necesite: `DataTable`, `RichList`,
`DateRangePicker`, `MoneyInput`, `QuantityInput`, `ProductPicker`,
`CustomerPicker`, `StatusBadge`, `PdfPreview` y `ReportPreview`.
`ProductPicker` y `CustomerPicker` contienen reglas de dominio, por lo que
viviran en la app, no en este paquete.
