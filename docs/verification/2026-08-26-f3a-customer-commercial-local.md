# F3-A Comercial — ficha de cliente local

Fecha: 2026-08-26

## Alcance aplicado

- La ficha de Clientes conecta las pestañas `Resumen`, `Pedidos`,
  `Cotizaciones` y `Pagos` con consultas del Worker filtradas por
  `customer_id`; no usa fixtures para estos datos.
- El contrato valida el alcance por cliente en las consultas de pedidos,
  cotizaciones y pagos. El Worker y los repositorios aplican el filtro antes
  de devolver resultados y conservan la allowlist de parámetros.
- La pestaña Resumen calcula compras, cantidad de pedidos, saldo y última
  compra a partir de los pedidos del cliente. Los importes conservan enteros
  de unidad menor y el formato monetario existente.
- Cada pestaña tiene estados explícitos de carga, error con reintento y vacío.
  Los listados muestran etiquetas de columna en escritorio y pares
  etiqueta/valor compactos en móvil.
- Se añadió la migración aditiva `0018_customer_commercial_indexes.sql` para
  los accesos por cliente y fecha, sin modificar datos existentes.

## Verificación local

- `pnpm.cmd check` pasó completo el 2026-08-26: estructura, lint, formato,
  TypeScript, build, Wrangler dry-run y escaneo del bundle.
- Pruebas aprobadas: 25 de contrato, 10 de dominio, 17 de UI, 198 de
  Admin UI y 144 del Worker (394 en total).
- El único aviso de lint sigue siendo el warning preexistente de Fast Refresh
  en `CustomerDetailPage.tsx`; no fue introducido por este corte.
- El servidor local respondió HTTP 200 en `http://127.0.0.1:5173/`. La sesión
  de navegador automatizada no estuvo disponible en esta ejecución, por lo
  que no se afirma smoke visual autenticado ni una medición programática de
  viewport. La revisión estática confirma las reglas responsive del panel
  para escritorio y móvil en `customer-detail.css`.

## Límites, seguridad y rollback

- El corte es local. No se desplegó a staging, no se tocaron producción, la
  web pública, Supabase, R2, secretos ni datos remotos.
- El navegador continúa consumiendo contratos; nunca recibe credenciales de
  Turso ni accede directamente a la base.
- El rollback consiste en revertir el diff de contrato, repositorios, ruta,
  cliente API, ficha de cliente, estilos, pruebas y la migración aditiva
  `0018_customer_commercial_indexes.sql`.

## Resultado

F3-A Comercial queda cerrado localmente. El despliegue y el smoke autenticado
en staging requieren una aprobación separada y datos ficticios aislados.
