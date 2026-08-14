# ADR-0001 — Contratos operativos y snapshots históricos

- Estado: parcialmente reemplazada por ADR-0002
- Fecha: 2026-08-13
- Relacionado con: `SPECS.md` §§7–17, 22, 25, 30–33 y 41–42

## Contexto

El catálogo ya dispone de una primera migración SQLite compatible con Turso,
pero clientes, cotizaciones, pedidos, pagos y módulos de infraestructura aún
eran conceptos sugeridos. La UI demo usa textos, nombres y números de punto
flotante, por lo que no puede convertirse directamente en persistencia ni API.

> Nota 2026-08-13: ADR-0002 reemplaza únicamente las decisiones de
> infraestructura local de este ADR. Continúan vigentes los contratos de dinero,
> secuencias, snapshots, auditoría, pagos y estados.

## Decisión

Adoptar `docs/architecture/operational-data-contracts.md` como baseline para los
cortes operativos V1:

- UUIDv7 internos y secuencias humanas transaccionales separadas;
- dinero entero, USD documental y pagos multimoneda con tasa histórica;
- snapshots completos de contacto, items, precios, descuentos e impuestos;
- revisión optimista y auditoría append-only;
- corrección de pagos por anulación/reemplazo;
- estados mediante comandos explícitos;
- datos privados protegidos por API y autorización;
- exposición pública limitada por allowlist;
- secretos fuera de la base y del navegador.

## Consecuencias

- Cambios posteriores de catálogo/tasa/configuración no alteran históricos.
- React deja de ser autoridad para cálculos y estados.
- Los esquemas son más explícitos, pero permiten informes verificables.
- La implementación puede dividirse en migraciones pequeñas y reversibles.
- Los detalles de proveedores externos permanecen bloqueados por sus spikes.

## Alternativas descartadas

- Guardar importes como `number/REAL`: pierde exactitud y contradice SPECS.
- Guardar documentos como un único JSON: debilita constraints, consultas e
  integridad referencial.
- Recalcular históricos desde catálogo/tasa actual: altera documentos emitidos.
- Exponer Turso directamente al navegador: expondría datos privados y secretos.
- Usar nombres/textos de UI como identidad: impide ediciones y deduplicación.
