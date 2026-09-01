# F3-A — acción de correo en el detalle de clientes (local)

Fecha: 2026-08-27  
Entorno: árbol local de integración; sin cambios en staging o producción

## Alcance

- Se retiró el toast de demostración que aparecía al pulsar `Correo`.
- Cuando el cliente tiene un email válido, el detalle muestra un enlace
  accesible `mailto:` con el estilo de acción existente.
- Cuando el email está ausente o no cumple el formato mínimo del contrato, la
  acción no se renderiza; así no queda un control visible sin efecto.
- WhatsApp conserva su flujo y sus mensajes de disponibilidad independientes.

## Verificación

Pruebas focales:

```text
pnpm.cmd --filter @publiex/admin-ui test --run src/features/customers/CustomersPage.test.ts
26 tests passed
```

Comprobaciones adicionales:

```text
pnpm.cmd --filter @publiex/admin-ui typecheck
pnpm.cmd exec prettier --check apps/admin-ui/src/features/customers/customer-contact.ts apps/admin-ui/src/features/customers/CustomerDetailPage.tsx apps/admin-ui/src/features/customers/CustomersPage.test.ts
git diff --check
```

Pipeline integrado:

```text
pnpm.cmd check
```

Resultado: correcto. Estructura, lint (0 errores), formato, TypeScript, build,
Wrangler dry-run y escaneo del bundle pasan. El recuento es 43 tests de
contrato + 10 de dominio + 17 de UI + 239 de Admin UI + 173 del Worker = 482.
Lint conserva únicamente el warning preexistente de Fast Refresh en
`CustomerDetailPage.tsx`.

No hubo navegador automatizado disponible en esta ejecución; por ello esta
nota no afirma un smoke visual autenticado. El enlace usa los estilos de botón
existentes y la condición de render evita overflow adicional en móvil.

## Seguridad y rollback

- No se envían correos ni se añade un proveedor de email en este corte; el
  enlace delega la composición al cliente de correo del dispositivo.
- No se exponen secretos ni se realizan llamadas adicionales a servicios
  externos.
- El rollback es revertir los cambios de `customer-contact.ts`,
  `CustomerDetailPage.tsx` y `CustomersPage.test.ts`.

