# F6-A — Control independiente de consultas del Dashboard

Fecha: 2026-09-02

## Alcance

Se añadió una regresión de integración para `DashboardRepository` usando
`DatabaseSync` en memoria y el conjunto completo de migraciones Turso. El
fixture de la prueba contiene pedidos del mes y anteriores, estados distintos,
saldos, artículos, clientes activos/inactivos y una cotización abierta antigua.

La prueba compara las métricas del Dashboard con consultas independientes de
ventas del período, saldo agregado, pedidos pendientes y pedidos hechos.
También verifica la serie diaria, el pedido pendiente y las cuatro clases de
atención calculadas por fecha/estado.

## Resultado

```text
pnpm --filter @publiex/api-worker exec vitest run src/dashboard-repository.test.ts
3 tests passed
```

Valores controlados:

- ventas de agosto: `3000` centésimos;
- por cobrar: `950` centésimos;
- pedidos pendientes: `1`;
- pedidos hechos: `1`;
- ventas en días 1 y 26, sin filas fabricadas para los demás días;
- alertas: hecho sin entregar, saldo pendiente, cotización antigua y cliente
  inactivo.

No se modificaron contratos, migraciones, API, datos remotos, secretos,
staging, producción ni la web pública.

## Rollback

Retirar la prueba y sus helpers de SQLite. No hay datos ni servicios externos
que revertir.
