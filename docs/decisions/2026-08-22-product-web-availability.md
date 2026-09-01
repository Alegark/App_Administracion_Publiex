# Decisión: disponibilidad web y filtro "Por encargo" de productos

## Contexto

El catálogo comunica disponibilidad pública simple (`web_available_quantity`) sin
inventario real. SPECS conserva la señal legacy `stockQuantity`, donde `0`
significa "Por encargo". El corte F3-B.2c (T2) introduce un filtro de lista
"Por encargo" y una presentación legible de esa señal; la tarea solo definía el
caso `null` ("Por encargo") y `> 0` ("N disponibles"), dejando `0` sin regla
explícita.

## Decisión

- `web_available_quantity` admite `null` y enteros `>= 0`; `null` y `0`
  significan lo mismo en la lectura pública: "Por encargo". Un valor positivo
  se presenta como "N disponibles" (singular "1 disponible").
- El filtro "Por encargo" es server-side y se expresa con un nuevo campo del
  contrato: `ProductListQuery.web_availability`, tipo `"available" |
  "made_to_order"`. No se filtra en el cliente.
  - `made_to_order` → `web_available_quantity IS NULL OR = 0`.
  - `available` → `web_available_quantity > 0`.
- `parseProductListQuery` rechaza valores ajenos al enum y mantiene el resto de
  la validación estricta de parámetros de listado.
- La presentación por tarjeta/fila deriva de `web_available_quantity`; no se
  añade un campo derivado al contrato.

## Alcance y rollback

Aplica solo al administrativo V1 (lista y publicación de productos). No altera
la web pública, Supabase, R2, staging ni la migración de datos. El rollback del
corte consiste en no integrar los cambios de contrato, repositorio y cliente de
este subcorte; no se requiere borrar datos ni ejecutar migraciones destructivas.

## Nota pendiente

El switch independiente `is_active` (estado interno) queda fuera de este
subcorte y se resolverá antes de cerrar F3-B.2c por completo.
