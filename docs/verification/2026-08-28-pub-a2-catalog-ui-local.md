# Verificación local PUB-A2 — catálogo público UI

Fecha: 2026-08-28  
Entorno: local, rama de integración  
Alcance: vista pública aislada en `/catalog` dentro del bundle actual.

## Resultado

PUB-A2 queda verificado localmente. La nueva vista consume exclusivamente las
rutas públicas de PUB-A1 y no altera la pantalla administrativa existente en
`/`. La experiencia incluye:

- encabezado de marca, búsqueda y selector USD/BsF;
- navegación por categorías y paginación con `Mostrar más`;
- cuadrícula responsive de productos, detalle por `slug`, variantes, ofertas
  por cantidad, disponibilidad y tiempos de entrega;
- carrito persistente en `localStorage`, cantidades 1–99, eliminación y total
  calculado con enteros en centavos;
- consulta por WhatsApp con teléfono configurado por variable pública o
  selector genérico sin inventar un número;
- estados de carga, vacío, error, desconexión, producto inexistente y reintento;
- foco visible, nombres accesibles, cierre del carrito con Escape y respeto de
  `prefers-reduced-motion`.

La UI usa `cover_image_url`/`images[].url` cuando el contrato entregue una URL;
con el estado actual `null` se muestra el placeholder `Imagen pendiente`. No se
suben binarios, no se crean bindings o buckets R2 y no se guardan credenciales en
el navegador.

## Evidencia automática

- Pruebas focales de API, estado y render: **9/9**.
- `pnpm.cmd check`: **609 pruebas** (60 contrato, 10 dominio, 17 UI,
  289 Admin UI y 233 Worker), estructura, lint, formato, typecheck, build,
  Wrangler dry-run y escaneo de bundle aprobados.
- Lint conserva únicamente el warning preexistente de Fast Refresh en
  `CustomerDetailPage.tsx`.
- El build conserva el warning informativo de un chunk JavaScript mayor de
  500 kB; no bloquea la salida.

## Responsive y límites

El CSS define cuadrícula de cuatro columnas en escritorio, tres en anchos
intermedios, dos en tablet y una en móvil; el encabezado, categorías, detalle y
carrito pasan a disposición vertical en pantallas estrechas. La prueba
automática no sustituye una inspección manual autenticada en staging.

Quedan fuera de este corte: entrega binaria y URLs públicas R2, publicación o
cutover de la web actual, persistencia de carrito en Turso, checkout/pago,
proveedor de correo, despliegue y migración de datos.

## Rollback

El corte es aislado: retirar la selección de `PublicCatalogApp` en
`apps/admin-ui/src/app/App.tsx` y sus archivos de `features/public-catalog/`
devuelve el bundle a la ruta administrativa original. No se modificaron datos
remotos ni recursos externos.
