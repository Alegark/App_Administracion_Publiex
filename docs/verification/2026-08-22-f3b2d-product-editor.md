# Verificación local — F3-B.2d editor de producto

Fecha: 2026-08-22
Entorno: árbol local de `App_Administracion_Publiex`
Estado: aprobado localmente; persistencia autenticada y despliegue pendientes de
aprobación separada.

## Alcance comprobado

- `ProductEditor` en modos alta, edición y detalle, abierto desde la página de
  Productos y desde el menú global `Nuevo -> Nuevo producto`.
- Nombre, slug, categoría, descripción, precio base exacto, cero gratuito,
  tiempos y base de entrega, nota, disponibilidad, `is_active` e
  `is_web_visible`.
- Variantes, medidas, grosor, color y ofertas fijas por unidad con validación de
  cantidades mínimas duplicadas.
- Escrituras mediante el cliente API existente con `Idempotency-Key`, `If-Match`
  y recuperación explícita de `REVISION_CONFLICT`: recarga el producto, repone
  el formulario y usa la revisión nueva en el siguiente intento.
- Lista responsive que colapsa a tarjetas y conserva nombres accesibles en los
  switches. El encabezado móvil muestra un solo indicador de sesión visible.
- No incluye imágenes/R2. `keywords` no se persiste porque el contrato vigente
  no lo admite; requiere un corte de contrato, Worker y migración.

## Revisión y correcciones

Un implementador Luna `max` conservó el contexto durante todo el corte. El único
revisor Luna `max` detectó y devolvió cinco correcciones al mismo implementador:

1. transportar la intención global `create-product` hasta `ProductsPage`;
2. compactar visualmente los switches móviles sin perder `aria-label`;
3. recuperar conflictos recargando producto, formulario y revisión;
4. validar ofertas con cantidades mínimas duplicadas;
5. ampliar las pruebas de modos, navegación, conflicto e intentos con `If-Match`.

La revalidación del revisor no encontró bloqueantes funcionales. Conserva como
mejora no bloqueante una prueba DOM completa que monte `App` y simule el click;
el mismo flujo fue comprobado manualmente en navegador.

## Evidencia

| Comando o comprobación | Resultado |
|---|---|
| `pnpm.cmd --filter @publiex/admin-ui test` | 16 archivos, 125/125 tests OK |
| `pnpm.cmd check` | 228 tests; estructura, lint, formato, typecheck, builds, Wrangler dry-run y escaneo del bundle OK |
| Navegador 1440x900 | Menú global abre `Nuevo producto`; sin overlay ni overflow; un indicador de sesión visible |
| Navegador 393x852 | Modal dentro del viewport; `scrollWidth === clientWidth`; un indicador de sesión visible |
| Worker local `/api/v1/health` | 200 OK |
| Rutas privadas sin sesión | 401 esperado; no se introdujo bypass de autenticación |

Lint conserva el warning preexistente de Fast Refresh en
`CustomerDetailPage.tsx`; no pertenece a este corte.

## Riesgos y pendientes

- La sesión local no autenticada impide probar una escritura real contra Turso.
- El flujo autenticado y la recarga persistida deben repetirse en staging con
  datos ficticios después de un despliegue aprobado.
- `keywords` requiere aprobación y cambio server-side; no debe resolverse solo
  en React.

## Rollback

El corte no tiene commit ni despliegue. Para revertirlo antes de integrar,
retirar `ProductEditor`, la intención `create-product`, las conexiones de
Nuevo/Editar/Ver, el switch activo, los ajustes responsive y sus pruebas. No
retirar el contrato, repositorio, migración `0010_products` ni la lista de
F3-B.2a/2b/2c. No ejecutar rollback remoto sin aprobación separada.
