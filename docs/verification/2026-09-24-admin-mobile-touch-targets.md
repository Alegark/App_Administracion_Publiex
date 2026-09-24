# Verificación — touch targets móvil administrativo

- Fecha: 2026-09-24
- Alcance: CSS en `apps/admin-ui` y `packages/ui`; prueba de regresión
  `admin-mobile-touch-targets-gate.test.tsx`. Sin despliegues, migraciones,
  `wrangler`, secretos ni cambios remotos.

## Cambios

1. **Scroll bajo nav móvil.** En `@media (max-width: 900px)`, `App.css` define
   `--mobile-nav-scroll-inset` (56px + 8px + safe-area), aplica
   `scroll-padding-bottom` en `html` y `.main-content`, y ajusta
   `padding-bottom` del contenido principal. `.product-card__actions` y
   `.marketing-list__actions` reciben `scroll-margin-bottom` equivalente.
   Scrollport comprobado: `HTML`.
2. **Moneda USD/BsF.** `.topbar__currency-btn` → `min-width`/`min-height` 44px
   en ≤900px.
3. **Botones `sm`.** `button.css`: `.publiex-button.publiex-button--sm` con
   `min-height: 44px` en ≤800px.
4. **Resumen y pagos del pedido.** `order-detail.css` ya fijaba 44px en
   `.order-detail__summary-actions` (≤900px); se añadió 44px en
   `.order-payments__header-actions .publiex-button` (≤900px) para que
   «Registrar pago» no quede en 36px por especificidad.
5. **Pestañas Google Contacts.** `.google-contacts-import__tabs` con
   `flex-wrap: wrap` y sin overflow horizontal del documento en ≤900px;
   pestañas conservan `min-height: 44px`.

## Medidas (393×852, mock `%TEMP%\publiex-visual-review-mock` + Vite `:5173`)

| Comprobación | Resultado |
|---|---|
| Último «Editar» (Productos), scroll al final | `bottom` ≈ 745.7 < `navTop` ≈ 795.3 |
| «Ver resultados» (Marketing) | sin solape con nav; botón `sm` ≈ 44px alto |
| `.topbar__currency-btn` (USD) | ≈ 44×46px |
| «Registrar pago» (`OrderPaymentsSection`) | `min-height`/`height` 44px |
| Pestañas importación GC | `flex-wrap: wrap`, `document.scrollWidth` = 393 |
| Scrollport | `HTML`; `scroll-padding-bottom` 64px; `main` padding-bottom 96px |

## Medidas (1440×900)

| Comprobación | Resultado |
|---|---|
| `.mobile-nav` | `display: none` |
| `.publiex-button--sm` en tarjeta producto | 32px |
| `.topbar__currency-btn` | 28px alto (sin regla móvil) |
| `.main-content` padding-bottom | 32px (`--space-8`) |

## Verificación

- `admin-mobile-touch-targets-gate.test.tsx` (contratos CSS).
- Revisión visual local descrita arriba; sin staging/producción.
- Pipeline `pnpm check` (ver salida del corte).

## Rollback

Revertir el commit de este corte restaura estilos previos. Sin datos ni
recursos remotos.
