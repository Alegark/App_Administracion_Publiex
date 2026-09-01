# Verificación F4-A1b — API y gestor local de metadatos de imágenes

Fecha: 2026-08-28

## Alcance verificado

- Rutas privadas del Worker para listar imágenes activas de un producto,
  reordenar el conjunto completo, cambiar portada, actualizar texto alternativo
  y marcar una imagen como eliminada.
- Todas las mutaciones exigen una clave `Idempotency-Key` UUID y devuelven la
  lista vigente; los reintentos con la misma clave son seguros.
- Errores de validación, producto/imagen inexistente, conflicto de revisión y
  servicio no disponible se traducen al contrato de errores del API.
- Cliente TypeScript con rutas codificadas, validación de ALT y manejo de
  respuestas inválidas.
- Gestor integrado en el editor de Productos con estados de carga, vacío y
  error, información técnica, edición de ALT, portada, orden y borrado lógico.
  Los controles tienen etiquetas accesibles y se apilan en viewport móvil.

## Verificación automática

Comandos focales:

```text
pnpm.cmd --filter @publiex/api-contract test
pnpm.cmd --filter @publiex/api-worker test -- product-media-repository.test.ts index.test.ts
pnpm.cmd --filter @publiex/admin-ui test -- product-media-api.test.ts ProductEditor.test.ts
```

Resultado focal:

- contrato: 51 pruebas aprobadas;
- Worker: 201 pruebas aprobadas;
- admin-ui: 255 pruebas aprobadas.

Pipeline integrado:

```text
pnpm.cmd check
```

Resultado:

- estructura: 21 rutas requeridas presentes;
- lint: 0 errores y 1 warning preexistente de Fast Refresh en
  `CustomerDetailPage.tsx`;
- formato y typecheck: aprobados;
- pruebas: 51 contrato + 10 dominio + 17 UI + 255 admin-ui + 201 Worker =
  534 aprobadas;
- Vite y Wrangler `--dry-run`: aprobados;
- escaneo del bundle: sin marcadores de secretos.

Comprobación DOM local: el shell y la pantalla de Productos cargaron en
`http://127.0.0.1:5173/` a 1280×720 sin overflow horizontal. El navegador local
no tenía una sesión autenticada ni datos de producto, por lo que no se forzó
una falsa prueba de carga de imágenes; el layout móvil queda cubierto por las
reglas responsive y las pruebas de UI.

## Límites y siguiente corte

Este cierre es local. No crea bucket ni binding R2, no carga binarios, no usa
Base64, no genera URLs firmadas y no aplica migraciones en staging o producción.
El gestor muestra metadatos existentes y deja explícito que la selección de
archivos se habilitará en F4-A2 después de aprobar la infraestructura R2.

No se modificó la web pública ni se hizo commit, push o despliegue.
