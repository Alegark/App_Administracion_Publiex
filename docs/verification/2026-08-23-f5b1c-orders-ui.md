# F5-B1c — interfaz responsive de Pedidos

Fecha: 2026-08-23

## Alcance aplicado

- La lista de Pedidos consume `orders-api`, filtra los estados reales
  `pending|done|delivered` y cubre carga, error, vacío, detalle, edición,
  cambios de estado y `cut_requested`.
- El editor crea y actualiza pedidos con clientes y productos reales, líneas
  enlazadas o personalizadas, importes en unidades menores, descuentos y
  revisión optimista.
- El detalle presenta snapshots, líneas, cantidades, precios, descuentos,
  totales, saldo, cliente y condiciones sin exponer pagos o recibos simulados.
- Cotizaciones abiertas pueden convertir su registro a Pedido mediante el
  endpoint persistente ya cerrado en F5-B1b.
- El precio de producto igual a cero se presenta como `Gratis`; los demás
  importes, incluido saldo cero, conservan formato monetario.
- Las cargas asíncronas invalidan respuestas obsoletas y funcionan bajo el
  ciclo setup-cleanup-setup de React Strict Mode.

## Correcciones de revisión

El único revisor Luna `max` devolvió al mismo implementador estos hallazgos:

- conservar la acción Editar en móvil;
- impedir que un fallo de hidratación convierta una edición en un alta vacía;
- invalidar respuestas tardías al navegar o desmontar;
- distinguir `Gratis` de `$0.00` y descontar la bonificación de línea;
- rechazar cantidades que no sean enteros seguros positivos;
- ofrecer recarga explícita ante conflicto de revisión;
- reactivar los guards de carga durante React Strict Mode.

Después de las correcciones, el mismo revisor aprobó el diff final.

## Verificación

- Admin UI: 28 archivos y 177 pruebas aprobadas.
- Pipeline completo: 341 pruebas aprobadas: 22 de contrato, 10 de dominio, 17
  de UI, 177 de Admin UI y 115 del Worker.
- `pnpm.cmd check` aprobó estructura, lint, formato, TypeScript, pruebas,
  builds, Wrangler dry-run y escaneo del bundle. Lint conserva únicamente el
  warning preexistente de Fast Refresh en `CustomerDetailPage.tsx`.
- El detector de patrones de Impeccable no encontró incidencias en los archivos
  visuales modificados.
- Navegador local: sin overflow horizontal a 1440x900 ni 393x852; tabs y
  acciones visibles del estado disponible conservan 44 px en móvil. Sin sesión
  local autenticada, la API muestra el error recuperable y no usa datos mock.

## Límites y rollback

- No se modificaron contratos, Worker, repositorio, migraciones, datos remotos,
  infraestructura, R2, Supabase ni la web pública.
- No se desplegó F5-B1a, F5-B1b ni F5-B1c. La verificación remota de escritura
  requiere aplicar primero `0014_orders` y desplegar el mismo commit, con
  aprobación separada.
- Pagos, recibos, PDF y adjuntos siguen fuera de este corte.
- El rollback local consiste en revertir los componentes, estilos y pruebas de
  Pedidos/Cotizaciones incluidos en el commit del corte.

## Resultado

F5-B1c queda cerrado localmente. El siguiente corte propuesto es F5-B1d:
migración y despliegue controlado de Pedidos en staging, seguido por smoke
autenticado con datos ficticios.
