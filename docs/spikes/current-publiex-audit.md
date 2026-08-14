# Auditoría del Publiex actual

> **Nota 2026-08-13:** los hallazgos del sistema actual siguen siendo evidencia.
> Las recomendaciones de Tauri/SQLite/LAN y sync de este documento son históricas
> y fueron reemplazadas por ADR-0002. La web actual continúa intacta como rollback.

> Fecha: 2026-08-11  
> Alcance: inspección de la web, el repositorio GitHub y Supabase en modo de solo lectura.  
> Estado: auditoría estática, ejecución local, depuración, responsive y Supabase/storage completadas; siguen pendientes los flujos externos/autenticados y el mapa Supabase → SQLite → Turso con rollback.

## Fuentes verificadas

- Web publicada: <https://www.publiexmaracaibo.com/>
- Repositorio privado: <https://github.com/Alegark/CatalogoPubliex>
- Rama que coincide con la evolución reciente del producto: `agent/publish-catalog-updates`
- Pull request de trabajo: <https://github.com/Alegark/CatalogoPubliex/pull/1>
- Exportación: `Exportacion_Datos/export-productos-publiex-2026-08-10.xlsx`

La rama `main` no debe usarse como baseline funcional: el 2026-08-10 estaba 36 commits detrás de `agent/publish-catalog-updates`. El PR #1 es borrador, no tiene conflictos con `main` y su check de Vercel está bloqueado/fallando por acceso al equipo de despliegue. Esto no equivale a un fallo de build comprobado.

## Stack y estructura observados

El proyecto web actual es un monorepo pnpm/TypeScript:

```text
CatalogoPubliex/
  artifacts/
    catalogo/             # React + Vite + Tailwind
    api-server/           # Express 5 + Drizzle
  lib/
    api-client-react/     # cliente tipado para React
    api-spec/             # contrato de API
    api-zod/              # validadores generados
    db/                   # PostgreSQL/Drizzle y migraciones
  api/                    # entrada para despliegue serverless
  scripts/
```

Frontend observado:

- React, Vite y TypeScript;
- Tailwind CSS;
- TanStack Query;
- Wouter;
- Radix UI;
- Lucide React;
- Framer Motion;
- rutas públicas `/` y `/producto/:slug`, más `/admin`.

Backend observado:

- Node.js y Express 5;
- Drizzle ORM sobre PostgreSQL;
- contratos Zod generados;
- autenticación administrativa con sesión;
- rutas de productos, categorías, banners, uploads, tasa, analítica y health.

Comandos declarados y ejecutados localmente sobre `agent/publish-catalog-updates` (`9f8f229`):

```text
pnpm dev
pnpm build
pnpm typecheck
pnpm test
pnpm db:generate
pnpm db:migrate
pnpm db:push
pnpm db:seed
```

Resultados verificados el 2026-08-10:

- `pnpm.cmd typecheck`: aprobado;
- `pnpm.cmd test`: 39/39 pruebas aprobadas;
- `pnpm.cmd build`: frontend y API aprobados;
- TypeScript con `noUnusedLocals` y `noUnusedParameters`: aprobado en frontend y API;
- `pnpm.cmd audit --prod`: cero vulnerabilidades conocidas después de fijar DOMPurify `3.4.13`;
- responsive comprobado en 1440×900, 768×1024 y 390×844 sin desbordamiento horizontal ni overlay de Vite.

La copia coordinada está en `D:\Programacion y Proyectos\Programacion IA\CatalogoPubliex\PrototipoCatalogo` y conserva su propio repositorio Git.

El 2026-08-11 se actualizó `origin` y la rama local coincidía exactamente con `origin/agent/publish-catalog-updates` (`0` commits a cada lado). Los cambios locales de depuración continúan sin commit y no fueron sobrescritos. GitHub CLI fue reautenticado y verificado como `Alegark`; no se realizó push ni PR.

## Depuración local aplicada

- retirados cuatro paquetes y la configuración exclusiva de Replit, sin cambiar el despliegue de Vercel;
- eliminadas seis imágenes raíz duplicadas byte por byte; se conservaron las copias usadas en `artifacts/catalogo/public/metodos-pago/`;
- consolidado el contexto durable en `README.md` y `AGENTS.md`; retirados `PROJECT_CONTEXT.md`, `CONVERSATION_CONTEXT.md` y `replit.md`;
- eliminados dos imports TypeScript sin uso y la directiva `use client` innecesaria que provocaba el aviso de sourcemap;
- `/admin` y `/producto/:slug` ahora se cargan bajo demanda;
- dependencias compartidas separadas en chunks estables de React, consultas y movimiento;
- bundle inicial reducido de 639,05 kB a 328,09 kB, sin aviso de chunks mayores a 500 kB;
- corregida la superposición móvil entre carrito y consentimiento de cookies;
- el consejo inicial de moneda ya no bloquea el formulario administrativo.

No se modificaron datos, migraciones, buckets ni variables de entorno. Los cambios continúan locales y aún no se han publicado porque ese paso requiere autorización explícita del dueño.

## Modelo de catálogo real de la rama activa

La rama activa ya evolucionó respecto de `main` y del XLSX:

- `categories` es una tabla propia y `products.categoryId` es FK restrictiva;
- `products.keywords` se guarda como array de texto;
- `products.images` se guarda como array de URL;
- `products.sizes` se guarda como JSON de variantes;
- cada variante admite `name`, `price`, `measurements`, `acrylicThicknessCm` y `acrylicColor`;
- `price` usa validación `nonnegative`, por lo que cero es válido;
- `products.stockQuantity` alimenta el indicador de disponibilidad de la web;
- los descuentos vigentes usan `threshold` + `amountOffUsd` por unidad;
- se conservan campos porcentuales legacy solo para compatibilidad;
- existen tablas para categorías, banners, eventos analíticos, sesiones, usuarios e intentos de login.

Para la aplicación administrativa objetivo se mantiene el modelo normalizado de `docs/data/PRODUCT_CATALOG_MODEL.md`. La migración debe adaptar el JSON `sizes` a `product_variants`, los arrays a tablas hijas y conservar IDs legacy. No se debe pedir al primer agente que cambie inmediatamente la base de la web: ese cambio pertenece al cutover SQLite/Turso.

## Regla de precio gratuito confirmada

Caso probado en producción:

1. `Reparacion de Cubos` muestra precio base `$10.00`.
2. Su selector ofrece `Pega`, `Tapa 30x30cm`, `Lateral 50x30cm`, `Lateral 70x30cm` y `Lateral 90x30cm`.
3. Al elegir `Pega`, el precio cambia a `Gratis` y se habilita agregar al carrito.

La rama activa implementa la constante `FREE_PRICE_LABEL = 'Gratis'` y `formatCurrency()` devuelve esa etiqueta cuando `usdPrice === 0` tanto en USD como en Bs. Esta conducta debe conservarse en web, administrativo, carrito, cotizaciones, pedidos, WhatsApp y PDF. `null` no es gratis.

## Funciones existentes que se deben reutilizar o portar

Web pública:

- búsqueda y filtros por categoría;
- selector USD/Bs persistido en `localStorage`;
- tarjetas y detalle de producto;
- selector obligatorio de variante cuando hay varias;
- precios y descuentos por cantidad;
- estado `Por encargo` o unidades disponibles;
- carrito persistido y salida comercial;
- métodos de pago;
- banner/carrusel promocional;
- diseño responsive y accesible con etiquetas ARIA.

Administración web actual:

- login/logout;
- CRUD de productos;
- categorías y taxonomía;
- tasa de cambio;
- subida de imágenes;
- banners;
- analítica;
- especificaciones por variante;
- stock/disponibilidad;
- generación de cotización/PDF según el historial del PR.

Archivos de referencia especialmente útiles:

- `artifacts/catalogo/src/pages/Admin.tsx`
- `artifacts/catalogo/src/pages/Home.tsx`
- `artifacts/catalogo/src/pages/ProductDetail.tsx`
- `artifacts/catalogo/src/components/ProductCard.tsx`
- `artifacts/catalogo/src/components/CartDrawer.tsx`
- `artifacts/catalogo/src/components/AnalyticsAdmin.tsx`
- `artifacts/catalogo/src/components/ProductSpecifications.tsx`
- `artifacts/catalogo/src/lib/commerce.ts`
- `artifacts/api-server/src/routes/*.ts`
- `lib/db/src/schema/*.ts`

## Identidad visual observada

- tipografía real: `Plus Jakarta Sans`, fallback `sans-serif`;
- azul primario: `#240095`;
- fondo general aproximado: `#fbfaf9`;
- texto principal aproximado: `#1a1a1a`;
- header blanco de 65 px en desktop;
- botones rectangulares con radio de 6 px;
- filtros en píldora;
- cards blancas, bordes tenues, imágenes limpias y jerarquía compacta;
- logo Publiex Maracaibo y carrito flotante;
- catálogo desktop en cuatro columnas en el viewport revisado.

No se observaron errores propios de la aplicación en consola durante la carga auditada. El único error provenía de una extensión del navegador.

## Hallazgos y mejoras necesarias

1. **La rama correcta debe definirse antes de modificar.** Trabajar sobre `main` perdería 36 commits de funciones ya creadas.
2. **El PR #1 necesita saneamiento antes de integrar.** Sigue como draft y el despliegue está bloqueado por permisos de Vercel.
3. **Hay documentación duplicada en el repo web.** `SPEC.md`, `PROJECT_CONTEXT.md`, `CONVERSATION_CONTEXT.md` y `replit.md` pueden divergir. En este proyecto administrativo no se copiará esa duplicación.
4. **Las descripciones siguen incompletas.** La web muestra `Descripcion en construccion` en varios productos; el XLSX cuantifica 21 casos.
5. **`stockQuantity` no debe convertirse en inventario completo.** En la web actual, cero significa fabricación por encargo y un valor positivo comunica unidades disponibles. En V1 puede conservarse como disponibilidad pública simple, sin movimientos, kardex ni existencias de materia prima.
6. **Supabase presenta una exposición crítica durante la transición.** Las ocho tablas `public` tienen RLS desactivado, no existen policies y `anon`/`authenticated` poseen privilegios completos. Se registra como riesgo, pero no se modificará ni desviará la migración sin aprobación del dueño.
7. **Faltan flujos autenticados y externos.** El proyecto compila y sus pruebas pasan, pero todavía deben probarse con acceso controlado la tasa, administración, Storage, WhatsApp y generación PDF de extremo a extremo.

## Decisión de organización

Durante V1 se usarán repositorios coordinados:

```text
App_Administracion_Publiex   # Tauri/Rust/SQLite, fuente operativa local
CatalogoPubliex              # web pública React/Node durante migración
                │
                └── contrato y sincronización pública versionados
```

Razones:

- ambos proyectos tienen ciclos de despliegue y runtime distintos;
- el sitio actual ya es un monorepo funcional;
- moverlo ahora ampliaría el riesgo antes de resolver sync y migración;
- una API/contrato versionado permite cambiar Turso/Supabase sin acoplar los repositorios.

No se descarta un monorepo futuro, pero no es requisito de V1.

## Próximo trabajo seguro

- producir en modo lectura el mapa Supabase/PostgreSQL → SQLite local → Turso;
- verificar el generador PDF y el flujo WhatsApp de extremo a extremo;
- decidir cómo conservar `stockQuantity` como disponibilidad pública simple;
- presentar el primer corte de implementación al dueño y esperar aprobación antes de modificar código o infraestructura;
- no borrar ni mover datos productivos durante esta fase.
