# F8-A3 — Accesibilidad operativa de primitives compartidos

Fecha: 2026-09-02  
Alcance: verificación local del repositorio administrativo; no se hicieron
escrituras remotas ni cambios en `Alegark/CatalogoPubliex`, Vercel o producción.

## Qué se cubrió

- `Modal` y `Drawer`: foco inicial al abrir (incluido `autoFocus`), ciclo de
  foco con `Tab`/`Shift+Tab`, cierre con `Escape`, bloqueo temporal del scroll y
  restauración del foco al disparador.
- `Select`: las opciones del listbox permanecen fuera del orden de tabulación;
  la navegación por teclado conserva el control del foco en el disparador.
- `Input`, `Textarea` y `Select`: hints y errores tienen IDs estables y se
  asocian mediante `aria-describedby`, conservando descripciones externas;
  `aria-invalid` no se pierde cuando lo proporciona el consumidor.
- Alta rápida de clientes: el nombre recibe el foco al abrir y el foco vuelve
  al botón que abrió el modal al cancelar con `Escape`.
- Regresiones de consumidores existentes: pagos, marketing y detalle de
  cotización conservan sus cierres, listboxes y foco de éxito.

## Verificación ejecutada

```text
pnpm --filter @publiex/ui test
pnpm exec vitest run apps/admin-ui/src/features/customers/CustomerFormModal.accessibility.test.tsx \
  apps/admin-ui/src/features/payments/OrderPaymentModal.test.tsx \
  apps/admin-ui/src/features/marketing/MarketingPage.test.tsx \
  apps/admin-ui/src/features/quotes/QuoteDetailPage.test.tsx
pnpm check
```

Resultado del `pnpm check` completo: estructura, lint, formato, typecheck,
**752 pruebas del workspace + 1 del manifest (753 comprobaciones)**, builds,
Wrangler dry-run y escaneo del bundle aprobados. El dry-run solo mostró el
`EROFS` preexistente del log local de Wrangler; no realizó escrituras remotas.
Las pruebas usan `happy-dom`, fixtures y SQLite efímera cuando corresponde.

## Límites del corte

Esta evidencia automatizada no sustituye un smoke manual con lector de pantalla,
teclado físico y dispositivos móviles reales. Rate limiting, HSTS, alertas,
rotación de secretos y los demás gates externos de F8 siguen pendientes. No se
modificaron contratos, Worker, datos, autenticación, infraestructura ni lógica
de negocio.
