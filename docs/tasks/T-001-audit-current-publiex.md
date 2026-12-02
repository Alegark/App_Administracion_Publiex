# T-001 — Auditar el Publiex actual

> Estado 2026-08-11: en progreso. Auditoría estática, ejecución local, depuración, responsive y Supabase/storage documentados; falta producir el mapa Supabase → SQLite → Turso con rollback y consultar al dueño antes de implementar cualquier corte.

## Objetivo

Convertir el repositorio web/Supabase actual y sus artefactos en evidencia verificable para ajustar el scaffold antes de implementar dominio o migraciones profundas.

## Contexto requerido

- `SPECS.md`: secciones 10.2, 24–28, 43–46 y 48.
- `docs/STYLE.md`: secciones 1–4, 32–36, 50, 57–58.
- `docs/data/PRODUCT_CATALOG_MODEL.md`: mapping ya verificado del XLSX.
- Repositorio: `https://github.com/Alegark/CatalogoPubliex`.
- Rama baseline: `agent/publish-catalog-updates`; no usar `main` como fuente funcional actual.
- El XLSX y el inventario Supabase ya están disponibles; aún faltan `Presupuesto-00004.pdf`, assets y capturas persistidas.
- Leer `docs/spikes/current-supabase-inventory.md` antes de tocar Supabase o diseñar publicación/sync.

## Acceptance criteria

- [x] Stack, scripts declarados, rutas y dependencias actuales documentados y comandos ejecutados.
- [x] Tablas, columnas, constraints, policies, functions y storage inventariados.
- [x] Editor de productos, categorías, tasa, analíticas, carrito y PDF trazados a módulos concretos.
- [ ] Probar con acceso controlado esos flujos de extremo a extremo; los archivos del generador PDF ya están localizados.
- [x] Significado de `Stock` contrastado con la web y el mapping del XLSX.
- [x] Publicación, keywords y storage contrastados con ejecución/Supabase.
- [x] Identidad a conservar y deuda que no debe copiarse están separadas.
- [ ] Existe mapa de migración con estrategia de rollback.
- [x] Se recomiendan repositorios coordinados usando evidencia.

## Verification

- [x] Ejecutar setup/build/test del proyecto actual cuando existan.
- [ ] Probar catálogo, carrito/WhatsApp, tasa y generación PDF.
- [x] Comparar conteos agregados de tablas y objetos contra Supabase sin copiar filas sensibles.

## Riesgo registrado y siguiente corte

- Las ocho tablas `public` tienen RLS desactivado y los roles `anon`/`authenticated` poseen privilegios completos.
- No cambiar RLS o privilegios sin consulta: Supabase se conserva temporalmente como origen y rollback mientras se prepara la migración.
- Siguiente corte asignable: completar en modo de solo lectura `docs/tasks/T-001A-plan-supabase-sqlite-turso-migration.md`.
- Después de entregar el mapa, consultar al dueño qué primer corte de implementación autoriza.

## Dependencias

- Acceso al repositorio y artefactos listados.

## Archivos probables

- `docs/spikes/current-publiex-audit.md`
- `docs/spikes/current-supabase-inventory.md`
- `docs/decisions/`
- Ajustes pequeños y justificados a `README.md`, `ROADMAP.md`, `SPECS.md` o `docs/STYLE.md`.

## Fuera de alcance

- No retirar Supabase.
- No importar datos productivos.
- No elegir por anticipado SDK de sync, PDF o storage.
- No implementar módulos de negocio.
