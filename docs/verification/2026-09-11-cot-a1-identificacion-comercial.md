# COT-A1 — identificación comercial en cotizaciones y pedidos

Fecha: 2026-09-11
Rama: `codex/cot-a1-identificacion-comercial`
Ámbito: verificación local; no se aplicaron migraciones remotas ni se hicieron despliegues.

## Resultado funcional

Los editores de cotizaciones y pedidos comparten un selector con tres modos persistibles: cliente existente, contacto temporal y sin cliente. El alta de cliente desde el contexto reutiliza `CustomerFormModal` y vuelve a seleccionar el `Customer` devuelto. Un cliente existente puede carecer de teléfono y email. El contacto temporal exige nombre, valida el email cuando se proporciona y no crea una ficha CRM. El modo sin cliente envía todos los campos de identidad en `null`; los nombres no se inventan y la interfaz muestra `Sin cliente asignado`.

La cotización y el pedido conservan su número, líneas, importes, revisión y eventos. La conversión cotización → pedido conserva `null` cuando no hay identidad. Recibos, pagos, dashboard, listados, vistas previas y PDF aceptan el snapshot nulo. Cambiar temporalmente a “Sin cliente” conserva los campos en el borrador de UI para poder volver al modo temporal, pero el payload los limpia cuando se guarda en modo sin cliente.

La migración local `0035_nullable_commercial_identity.sql` reconstruye `quotes`, `orders` y `receipts` con checks compatibles con identidad nula. Una prueba aplica las migraciones 0001–0034, siembra una cotización, pedido y recibo históricos junto con sus líneas y eventos, aplica 0035 y comprueba que se conservan filas, snapshots, importes, índices, claves foráneas e integridad SQLite.

## Verificación automática

El gate integral final se ejecutó con `pnpm.cmd check` y terminó con código 0:

- estructura: 21 rutas requeridas;
- lint y formato: aprobados;
- typecheck: 5 paquetes del workspace;
- tests: `api-contract` 16 archivos/75 tests, `domain` 1/10, `ui` 4/24, `admin-ui` 77/386 y `api-worker` 43/336;
- inventario: 8 comprobaciones;
- build: 1.826 módulos transformados y `wrangler deploy --dry-run` sin escritura remota;
- escaneo del bundle: 3 archivos sin marcadores de secretos.

Pruebas focales posteriores a la última corrección: contrato de cotizaciones/pedidos 27 tests, repositorio de cotizaciones 16, repositorio de pedidos 12, migración e integridad histórica (`turso.test.ts`) 10 y editores/matriz responsive 4 archivos/22 tests. `git diff --check`, Prettier y ESLint sobre los archivos del corte pasaron.

## Gate visual local con `vercel:agent-browser-verify`

Se leyó y aplicó `C:\Users\diego\.codex\plugins\cache\openai-curated-remote\vercel\0.21.4\skills\agent-browser-verify\SKILL.md`. El CLI no estaba en PATH; `npx.cmd --yes agent-browser --help` funcionó con escalamiento de red para resolver el paquete. La sesión aislada se creó con:

```text
npx.cmd --yes agent-browser session id --scope worktree --prefix cot-a1
cot-a1-6fa043858222
```

El primer `open` produjo exactamente:

```text
✗ Chrome not found. Checked:
  - agent-browser cache: C:\Users\diego\.agent-browser\browsers
  - System Chrome installations
  - Puppeteer browser cache
  - Playwright browser cache
Run `agent-browser install` to download Chrome, or use --executable-path.
```

Se ejecutó `npx.cmd --yes agent-browser install` y terminó:

```text
✓ Chrome 153.0.8010.36 installed successfully
  Location: C:\Users\diego\.agent-browser\browsers\chrome-153.0.8010.36
```

El servidor Vite existente en `5173` devolvió HTTP 500 en `/quotes/new` porque su proxy no tenía Worker en `127.0.0.1:8787`. Se levantó un Vite aislado en `127.0.0.1:5174` y un mock API temporal en `%TEMP%` con sesión, health y fixtures sintéticos de cotización/pedido/cliente. El mock no se guardó en el repositorio, no contiene secretos ni datos reales y fue detenido al finalizar. Todas las navegaciones del gate se limitaron a `127.0.0.1`.

Comandos principales del gate:

```text
npx.cmd --yes agent-browser --session cot-a1-6fa043858222 open http://127.0.0.1:5174/quotes/new
npx.cmd --yes agent-browser --session cot-a1-6fa043858222 wait --load networkidle
npx.cmd --yes agent-browser --session cot-a1-6fa043858222 set viewport 1280 720
npx.cmd --yes agent-browser --session cot-a1-6fa043858222 screenshot --annotate C:\Users\diego\AppData\Local\Temp\cot-a1-desktop-1280-final.png
npx.cmd --yes agent-browser --session cot-a1-6fa043858222 set viewport 393 852
npx.cmd --yes agent-browser --session cot-a1-6fa043858222 screenshot --annotate C:\Users\diego\AppData\Local\Temp\cot-a1-mobile-393-final.png
npx.cmd --yes agent-browser --session cot-a1-6fa043858222 errors
npx.cmd --yes agent-browser --session cot-a1-6fa043858222 console
npx.cmd --yes agent-browser --session cot-a1-6fa043858222 snapshot -i
```

Resultados observados:

- En `1280×720`, la cotización muestra encabezado, acciones, resumen y selector de identidad sin overlay. `Cliente existente`, `Contacto temporal` y `Sin cliente` son botones interactivos.
- En `393×852`, el layout apila el formulario, conserva la navegación inferior y no tiene overflow horizontal: `innerWidth=393`, `document.documentElement.scrollWidth=393`.
- Ambos editores (`/quotes/new` y `/orders/new`) muestran las tres opciones y el texto `Sin cliente asignado. Puedes completar y guardar la cotización o el pedido sin contacto.`.
- El modo temporal muestra `Nombre identificable`, teléfono, email, documento y dirección opcionales. Un email ficticio inválido mostró `El email del contacto temporal no es válido.`; el formulario también exigió una línea antes de intentar guardar.
- El modo existente muestra búsqueda y `Crear cliente nuevo`. El modal CRM abrió en desktop y móvil, con foco en `Nombre`, botones Persona/Empresa, teléfono/WhatsApp, correo, dirección, Cancelar y Guardar. Cancelarlo cerró el modal y conservó la línea ficticia `Cartel visual` y su total de `$25.00`.
- Temporal → sin cliente eliminó los campos de identidad visibles y conservó producto/cantidad/precio. La pantalla mostró `Sin cliente asignado`.
- Una recarga de `/quotes/new` terminó en la pantalla real de nueva cotización, con sesión activa, sin overlay ni pantalla en blanco.
- La lista sintética mostró cotización `00001`, estado `Abierta`, total `$10.00` y `Sin cliente asignado`. Se abrió el menú accesible `Ver / Editar / Cerrar`; el diálogo propio `Cerrar cotización` mostró razón opcional, Cancelar y Confirmar cierre.
- El cierre local produjo `POST /api/v1/quotes/visual-quote/close` con `status: 200`; la conversión produjo `POST /api/v1/orders/from-quote/visual-quote` con `status: 201`. Ambos usaron únicamente el mock local. El detalle mostró `2026-09-11 · Sin cliente asignado`, línea personalizada y botones `Convertir en pedido`/`Cerrar`.
- `agent-browser errors` terminó vacío. La consola solo mostró `vite connecting`, `vite connected` y el aviso informativo de React DevTools. La comprobación del overlay devolvió `"NO_OVERLAY"`.

Las capturas temporales anotadas y sin anotación se guardaron fuera del repositorio en `%TEMP%`; no forman parte del diff. El CLI utiliza su propio Chrome y no dependió de Edge Browser Guard. El dueño autorizó permitir `localhost/127.0.0.1`; no apareció un diálogo de permiso adicional ni se desactivaron protecciones globales.

## Rollback y límites

La migración no se aplicó a Turso. Antes de cualquier aplicación remota, un rollback seguro consiste en revertir el corte completo junto con su migración y conservar los datos; no se debe restaurar código que vuelva a exigir nombre o contacto sobre filas nulas ni rellenar snapshots con placeholders. No se tocaron staging, producción, Supabase, R2, DNS, secretos ni datos externos.

La verificación visual local quedó aprobada con fixtures sintéticos; no representa smoke remoto, despliegue ni migración remota. El siguiente corte COT-A2 (captura pública al pulsar WhatsApp) permanece fuera de esta rama.
