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

- el selector de base de días ya no usa `<select>` nativo: ahora es un
  combobox/listbox Publiex con opciones propias, estados de foco/selección,
  cierre por clic fuera o Escape y navegación con flechas, Home/End y
  Enter/Space. Conserva `value`, `defaultValue`, `onChange`, `children`,
  `options`, `placeholder`, `name`, `required` y `disabled`; el campo oculto
  mantiene la compatibilidad de formulario sin enviar opciones del navegador;
- `Eliminar oferta` ahora muestra icono y texto visible en un control secundario
  con color semántico de eliminación, alineado al extremo de su celda de
  acciones. Ya no se presenta como un rectángulo estrecho sin contexto.

La comprobación en el servidor local se repitió en 393×852 y 1440×900: no
quedan elementos `<select>`, las dos instancias del editor exponen
`role="combobox"`, el menú expone `role="listbox"` y sus tres opciones, la
selección cambia y el menú se cierra; Home/Enter y el clic fuera también fueron
verificados. Los controles miden 44 px en móvil y 40 px en escritorio. La
acción se probó en el navegador local sin cambiar datos remotos.

Para este ajuste puntual también pasaron `pnpm.cmd verify:structure`,
`pnpm.cmd lint` (solo conserva el warning previo de Fast Refresh),
`pnpm.cmd typecheck`, las 180 pruebas de todos los workspaces,
`pnpm.cmd format:check`, build completo con Wrangler dry-run, `git diff
--check` y el detector mecánico de Impeccable (sin hallazgos).

## Pendientes y límites

El siguiente trabajo de catálogo es Fase 4/PRO-03: imágenes y banners con R2,
metadatos en Turso y reordenamiento/portada. También falta el smoke autenticado
en staging, que requiere una aprobación y secretos del entorno correspondiente.
La web pública, Supabase y los recursos de producción permanecen intactos.
