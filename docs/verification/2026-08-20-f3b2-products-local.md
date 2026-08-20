# Verificación local — F3-B.2 Productos

**Fecha:** 2026-08-20
**Entorno:** árbol local, rama `codex/f3b2-products`
**Staging/producción:** no verificados ni modificados

## Cobertura

Se verificó el corte vertical de catálogo privado:

- contrato y guards para lista, detalle, creación, edición y filtros;
- migración `0010_products.sql` y repositorio con variantes, palabras clave y
  ofertas por cantidad;
- precio cero como valor válido (`Gratis`) y dinero en centavos;
- separación de `is_active` y `is_web_visible`;
- revisión optimista, idempotencia, auditoría y errores de conflicto;
- lista y editor responsive con estados de carga, error, vacío y solo lectura.

## Evidencia automática

El comando `pnpm.cmd check` terminó correctamente en local e incluyó:

- verificación de estructura;
- lint (permanece un warning previo de Fast Refresh en
  `CustomerDetailPage.tsx`, sin errores);
- formato, typecheck y pruebas de todos los workspaces;
- build de `@publiex/admin-ui` y `@publiex/api-worker` con Wrangler dry-run;
- escaneo del bundle sin marcadores de secretos.

El resultado de tests fue: `@publiex/api-contract` 17, `@publiex/domain` 4,
`@publiex/ui` 17, `@publiex/admin-ui` 86 y `@publiex/api-worker` 56 (180 en
total). Las pruebas nuevas cubren contratos, normalización de slug/keywords,
persistencia Turso en SQLite de prueba, filtros, creación, edición, conflicto
de revisión, autorización y render del editor/lista.

## Revisión visual local

Con el servidor local de la interfaz se recorrió Productos en escritorio
(1440x900). El editor se muestra como modal con scroll interno y secciones
separadas para información general, variantes, palabras clave, ofertas y
publicación. Las rejillas se convierten a una columna en móvil y las acciones
de las tarjetas conservan un eje común.

La instancia local no tiene una sesión/API configurada: muestra `Sesión no
validada` y el mensaje de indisponibilidad al cargar datos. Esto es una
condición del entorno local, no un bypass ni evidencia de staging. No se
rellenaron fixtures ni se modificaron datos reales para ocultarlo.

## Corrección visual posterior

Después del recorrido se ajustaron dos detalles del editor:

- el selector de base de días ahora oculta el control nativo y muestra una
  flecha/estado de foco coherente con los campos de la aplicación;
- `Eliminar oferta` ahora muestra icono y texto visible en un control secundario
  con color semántico de eliminación, alineado al extremo de su celda de
  acciones. Ya no se presenta como un rectángulo estrecho sin contexto.

La comprobación en el servidor local se repitió en el breakpoint móvil
(ancho observado de 749 px, que activa la regla de una columna) y en la vista
del modal: el selector conserva el chevron personalizado y el botón de borrar
muestra `Eliminar`, mide 100 × 44 px, conserva el foco accesible y queda
alineado a la derecha sin ocupar toda la fila. La acción se probó en el
navegador local eliminando y restaurando una oferta sin cambiar datos remotos.
El viewport exacto de 393 px se mantiene como gate del smoke autenticado
posterior; no se inventaron datos para simularlo.

Para este ajuste puntual también pasaron `pnpm.cmd --filter
@publiex/admin-ui typecheck`, las 86 pruebas del paquete, `pnpm.cmd
format:check`, `git diff --check` y el detector mecánico de Impeccable (sin
hallazgos).

## Pendientes y límites

El siguiente trabajo de catálogo es Fase 4/PRO-03: imágenes y banners con R2,
metadatos en Turso y reordenamiento/portada. También falta el smoke autenticado
en staging, que requiere una aprobación y secretos del entorno correspondiente.
La web pública, Supabase y los recursos de producción permanecen intactos.
