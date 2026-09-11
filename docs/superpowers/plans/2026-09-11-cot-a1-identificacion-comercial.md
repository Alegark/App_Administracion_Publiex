# COT-A1 — Cuatro opciones de cliente en cotizaciones y pedidos

## Encargo a Luna max

Luna realiza toda la ejecución: inspección técnica de arranque, implementación, migraciones locales de prueba, pruebas, revisión de código y navegador, correcciones, documentación de resultados y cierre Git. No delegar ni crear agentes auxiliares. El autor del plan no ejecutó pruebas ni cambió código.

Objetivo: ambos editores ofrecen cliente existente, alta de cliente en contexto, contacto temporal y sin cliente/contacto. Cotización sigue siendo una entidad real numerada con estados open/closed/converted. Dependencia del corte posterior COT-A2; no implementar la captura pública en esta rama.

## Autoridad, autorización y preflight

El dueño confirmó las cuatro opciones, cotizaciones reales sin cliente y contactos Google aplazados. Este documento concreta el cambio para revisión conforme AGENTS.md; no interpreta la orden de escribir planes como autorización de migraciones remotas o despliegues. Antes de modificar código, Luna presenta el alcance exacto de este plan y obtiene la aprobación del corte si aún no existe en su sesión. No volver a consultar decisiones funcionales ya confirmadas.

Leer AGENTS.md, sección Estado vigente de ROADMAP, SPECS §§9/11 y snapshots, STYLE sobre formularios/edición contextual y ADR 0013. Inspeccionar estado de ambos árboles y no incluir cambios ajenos. Rama nueva desde main `codex/cot-a1-identificacion-comercial`. Los planes de esta conversación son documentación encargada por el dueño, no cambios de código previamente verificados.

La prioridad funcional solicitada es este trabajo; actualizar ROADMAP documentalmente para conservar el gate Auth0 como pendiente y distinguir desarrollo local de activación remota. No resolverlo ni marcarlo aprobado por inferencia.

## Comportamiento cerrado

| Opción | Persistencia y validación | Interacción |
| --- | --- | --- |
| Cliente existente | customer_id válido y activo; snapshot de sus datos disponibles. No exigir teléfono/email si esa ficha carece de ellos | Buscar, seleccionar y mostrar resumen; cambiar sin perder productos |
| Crear cliente | Reutilizar validación del alta CRM existente; persistir una sola ficha y seleccionarla por el ID devuelto | Modal dentro del editor; al guardar volver a la misma cotización/pedido; cancelar no altera selección ni líneas |
| Contacto temporal | customer_id null; nombre no vacío; teléfono/email opcionales, pero válidos cuando se proporcionan. Guardar snapshot, no ficha CRM | Campos visibles dentro del editor; explicar que no se agrega a Clientes |
| Sin cliente | customer_id y snapshots de identidad/contacto nulos | No exigir datos; mostrar Sin cliente asignado como texto de UI, nunca como persona ficticia |

El selector tiene tres modos de datos: existente, temporal, ninguno. Crear cliente es una acción que termina en existente, no un cuarto estado persistido. No agregar un enum de dominio solo para reflejar cuatro botones.

Cambiar a ninguno excluye de la solicitud todos los datos de identidad previos; no enviar contactos ocultos. Si hay cambios manuales de identidad que se perderían, conservarlos solo en el borrador de UI o avisar antes de descartarlos; nunca borrar líneas, precios, notas comerciales ni condiciones. Al reabrir un registro, derivar modo de customer_id y snapshots. No mantener estado duplicado contradictorio.

Contacto temporal exige únicamente nombre. Sin cliente admite ausencia completa. Cualquier teléfono/correo suministrado se valida con reglas existentes. La creación de un cliente CRM conserva sus reglas actuales; este corte no redefine tipos de cliente ni clasificación.

Asignar/cambiar cliente modifica la misma cotización y revisión, sin renumerar. Cerrar conserva histórico. Convertir sin cliente genera un solo pedido, con snapshots y dinero preservados. No cambiar estados comerciales ni cierre sugerido, ni crear solicitudes/borradores separados.

## Archivos permitidos y responsabilidades

- `apps/api-worker/src/quote-repository.ts`, `order-repository.ts` y tests: resolución opcional de identidad, persistencia y conversión.
- `packages/api-contract/src/index.ts` y validadores/tests de cotizaciones/pedidos encontrados desde sus exports: nulabilidad y rechazo de combinaciones inválidas.
- `apps/api-worker/turso/migrations/`: una migración nueva de compatibilidad; no editar 0013 ni 0014 ya aplicadas. Numeración según main al iniciar.
- `apps/api-worker/src/index.ts` y tests de rutas afectadas: mantener autenticación, idempotencia y revisiones.
- `apps/admin-ui/src/features/quotes/{QuoteEditorPage.tsx,quote-state.ts,QuoteDetailPage.tsx,QuotesPage.tsx,QuotePreview.tsx,quote-pdf.ts}` y sus tests/CSS afectados.
- `apps/admin-ui/src/features/orders/{NewOrderPage.tsx,OrderDetailPage.tsx,ReceiptPreview.tsx,receipt-pdf.ts}` y tests/CSS afectados.
- Nuevo componente de identificación comercial en la ubicación compartida que corresponda a los patrones actuales. Reutilizar `features/customers/CustomerFormModal.tsx`: onSaved ya devuelve Customer. `CustomerQuickCreate.tsx` pierde ese resultado en su callback; usar el modal directamente o adaptar el wrapper y sus consumidores con compatibilidad explícita.
- Consultas de dashboard, informes, ficha comercial y documentos: solo consumidores de identidad afectados, sin refactor general.
- SPECS, ROADMAP, nota de verificación fechada y ADR si se requiere explicar compatibilidad de esquema.

## Pasos de implementación

- [ ] Inventariar todas las restricciones y usos de customer_name_snapshot/contacto: esquema vigente completo, tipos, validadores, consultas, conversiones, PDFs y migraciones posteriores. Evidencia inspeccionada: 0013 exige nombre no vacío y teléfono o email; 0014 también exige nombre en pedidos. No declarar nullable únicamente en TypeScript.
- [ ] Definir en el contrato `customer_name_snapshot: string | null` y contactos opcionales. Existente resuelve snapshot desde servidor; temporal requiere nombre; ninguno admite null. Normalizar blanco a null. Rechazar ID inválido y datos de contacto inválidos sin excepciones silenciosas.
- [ ] Crear migración versionada que retire las restricciones incompatibles conservando IDs, secuencias, líneas, eventos, índices, revisiones y enlaces cotización/pedido. Si requiere reconstruir tablas, ensayarla con todas las FK entrantes y migraciones actuales; no asumir que ALTER COLUMN está disponible. Verificar recuentos, importes, FK e integridad antes/después. No ejecutar remotamente.
- [ ] Adaptar repositorios, lecturas y conversión. No convertir null en la cadena "null" mediante String(). Mantener dinero y snapshots históricos; un cambio en Clientes no reescribe documentos previos.
- [ ] Integrar identificación en ambos editores y modal de alta. Reutilizar idempotencia del alta para reintentos; seleccionar el Customer devuelto, sin buscar por nombre. Si alta CRM funciona y falla guardar documento, conservar el ID creado para no duplicar cliente. Cancelar/modal/error mantiene el formulario.
- [ ] Adaptar presentación/PDF/listados/informes a ausencia de cliente: etiqueta legible, campos vacíos omitidos, sin ficha ficticia. Los joins no deben excluir operaciones sin customer_id. Métricas por cliente conservan su semántica; totales globales incluyen operaciones sin cliente.
- [ ] Verificar con pruebas focales y navegador; revisar diff; corregir y repetir solo gates afectados; ejecutar pipeline completo al cierre. Después actualizar documentación y evidencia.

## Casos concretos de aceptación

1. Crear cotización sin identidad: null en base, número real, open, líneas y total; recargar, editar y cerrar sin error.
2. Convertirla dos veces con reintento: un pedido, un enlace, misma secuencia consumida una vez; sin nombre ficticio.
3. Elegir ficha sin teléfono/email: funciona. ID inexistente/archivado se rechaza.
4. Temporal "Ana", sin teléfono: persiste solo snapshot; número de clientes no aumenta. Teléfono/email inválidos se rechazan. Nombre vacío en temporal se rechaza; ninguno funciona.
5. Crear cliente desde cotización y desde pedido: modal devuelve ID, selección inmediata, productos intactos. Cancelación, error y doble clic no duplican ni cierran el editor.
6. Pasar existente → ninguno: ningún dato privado residual en request/base; pedido y PDF muestran ausencia correctamente.
7. Registros históricos con cliente y contacto conservan datos, totales, estados, índices y referencias tras migración; foreign_key_check e integrity_check correctos.
8. Concurrencia de dos operadores produce conflicto de revisión y no sobrescribe el cliente elegido silenciosamente.
9. Dashboard, informes y listados siguen incluyendo registros sin cliente; PDF y recibo no imprimen null/undefined.

## Verificación y entrega de Luna

Ejecutar `pnpm check` en administrativo. UI por navegador y visión en 1280×720 y 393×852: cuatro opciones, alta modal, errores, recarga, temporal, sin cliente, cierre y conversión; foco restaurado, teclado, sin overflow. Fixtures ficticios y base efímera de test únicamente. No inventar evidencia remota.

Registrar comandos/resultados, revisión visual, archivos y limitaciones en docs/verification; actualizar ROADMAP sin confundir local/staging. Commit convencional, push, PR, checks y merge sin squash según ADR 0013 cuando el corte esté aprobado y gates completos. Si conflictos, cambios ajenos o checks fallan, detener entrega sin forzar. Luna también hace este cierre por instrucción expresa del dueño.

## Riesgos, alternativas y rollback

No usar una ficha genérica ni cadenas placeholder para evitar migración: contaminan CRM y snapshots. No reducir cambio a UI: base y API seguirían rechazándolo. La nulabilidad permite representar la ausencia real y exige revisar consumidores.

Rollback seguro: versión compatible con identidad nula; conservar datos. No restaurar código anterior que exige nombre/contacto sobre datos nuevos. Migración inversa destructiva o rellenado ficticio no autorizados. Si la reconstrucción de tablas requiere una decisión de esquema no cubierta, devolver un cambio exacto para aprobación, sin improvisar sobre producción.
