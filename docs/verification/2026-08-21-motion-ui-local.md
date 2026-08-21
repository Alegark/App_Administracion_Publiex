# Verificación de movimiento UI — corte local

**Fecha:** 2026-08-21  
**Entorno:** desarrollo local (`http://127.0.0.1:5173/`)  
**Alcance:** primitives compartidos y superficies reales de Admin UI

## Alcance implementado

- Modal y Drawer mantienen el contenido montado durante `150 ms` al cerrar,
  con salida por opacidad/traslación y `aria-hidden` durante la fase de cierre.
- Menús compartidos y el menú real **Nuevo** usan fases `closed/open/closing`;
  la selección de una acción sigue navegando de inmediato.
- El selector de método de pago mantiene su listbox portalizado durante la
  salida para evitar recortes dentro del modal.
- Toasts marcan el elemento como cerrando antes de retirarlo del árbol.
- Switch, entradas y estados nuevos usan los tokens de movimiento de Publiex:
  `--motion-fast` y `--ease-out`.
- Todas las superficies nuevas incluyen una regla de
  `prefers-reduced-motion: reduce`; no se usan rebotes ni curvas elásticas.

## Verificación local

- `pnpm.cmd --filter @publiex/admin-ui typecheck`: aprobado.
- `pnpm.cmd lint`: aprobado; permanece únicamente el warning histórico de
  Fast Refresh en `CustomerDetailPage.tsx:63`.
- `pnpm.cmd format:check`: aprobado.
- `pnpm.cmd --filter @publiex/admin-ui test`: **87 pruebas aprobadas**.
- En el navegador local se comprobó:
  - dashboard y menú **Nuevo** en escritorio;
  - modal **Nuevo cliente** en `393×852`, dentro del viewport y sin overflow
    horizontal (`scrollWidth = 393`);
  - Drawer **Más** en `393×852`, ocupando el ancho disponible;
  - modal **Registrar pago**, listbox de métodos portalizado y cierre de la
    selección sin dejar el listbox montado;
  - reglas CSS de cierre presentes para modal, drawer, menú, toast y método de
    pago.

La ejecución inicial de Vitest dentro del sandbox de Windows fue bloqueada por
`spawn EPERM`; la misma suite se repitió fuera del sandbox con autorización y
terminó correctamente.

## Límites y rollback

- Este corte es únicamente local: no despliega, no cambia staging, Turso, R2,
  Supabase ni la web pública.
- El rollback consiste en revertir los archivos del corte y repetir el pipeline
  local; no hay migraciones ni datos que revertir.
