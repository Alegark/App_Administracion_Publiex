# Auditoría de brechas del roadmap — 2026-08-30

Esta nota distingue código local comprobado, superficies parciales y trabajo
que necesita recursos o aprobación externa. No sustituye a `ROADMAP.md` ni
modifica la web pública, staging, producción, Supabase, Turso o R2.

## Estado por área

| Área | Evidencia actual | Brecha que permanece |
|---|---|---|
| Shell, Access y diagnósticos | UI, errores uniformes, búsqueda profunda y guardia offline verificados localmente; Access protege staging | Smoke autenticado fresco en staging, retención/alertas de Workers Logs y hardening final |
| Clientes, categorías y productos | CRUD, variantes, ofertas, publicación independiente y estados responsive comprobados; productos usan cuadrícula; CUS-A1/A2/A3 añade métricas, filtros e insights de ficha localmente | Smoke de los últimos cortes en staging y migración de datos reales |
| Imágenes y banners | Metadatos, ALT, orden, portada, borrado lógico, política multipart y checksum local; CRUD de banners local | Binding/bucket R2, carga binaria, URLs controladas, reconciliación del drift de `0011_product_media.sql` |
| Cotizaciones, pedidos y recibos | Flujos y snapshots verificados en staging; PDF local desde snapshot | Persistencia/selección de imagen y PDF en R2, smoke del cierre online |
| Pagos | API, saldo, USD/VES, tasa histórica, recibo y listado global verificados localmente | Despliegue y smoke autenticado en staging |
| Marketing | Segmentos, snapshots, consentimiento, outbox, plantillas y resultados locales | Proveedor real, envío, recuperación de `sending`, rebotes, atribución y staging |
| Página web administrativa | Tasa, publicación preferida y CRUD/reordenamiento de banners locales; Analíticas conserva estado explicativo sin datos inventados | Analítica real, publicación, imágenes R2 y smoke remoto |
| Catálogo público | PUB-A1 y PUB-A2 verificados localmente: categorías, productos, detalle, búsqueda, carrito, moneda, WhatsApp y responsive en `/catalog` | Imágenes/banners desde R2, smoke remoto y cutover; la web actual sigue intacta |
| Migración | Snapshot histórico íntegro, sin fallos estructurales | Backup/manifest fresco, reconciliar diferencias y ensayo hacia Turso/R2 staging |
| Producción y entrega | Configuración versionada y rollback documentado | Cuenta empresarial, secretos recreados, dominio, DNS/SSL, backups/restauración y retiro aprobado de la plataforma anterior |

## Bloqueadores reales

1. **Promoción de staging:** la estrategia blue/green ya está elegida, el
   runner local quedó endurecido/verificado y `publiex-admin-staging-v2` fue
   creada vacía. Falta aplicar `0001`–`0026`, verificar el esquema y cambiar el
   Worker solo después de un smoke aprobado. La base anterior se conserva como
   rollback.
2. **R2:** F4-A2 y la selección de imágenes de documentos necesitan un bucket y
   binding separados por entorno. No se deben simular como producción ni crear
   desde este corte local.
3. **Correo:** MKT-A4d necesita elegir proveedor, secreto/binding, límites y
   smoke controlado. El adaptador `test` no envía mensajes.
4. **Migración/cutover:** el snapshot histórico tiene advertencias de drift
   frente al XLSX (98/99 variantes, 77/59 imágenes y 155/76 keywords). Antes de
   importar se requiere fuente actual, manifest y reporte de excepciones.
5. **Web pública:** la UI nueva ya está aislada en `/catalog`; conectar la web
   actual o retirar Supabase/Vercel requiere un corte de UI/cutover con rollback
   aprobado.

## Revalidación — 2026-08-30

La consulta remota de solo lectura del staging anterior no detectó cambios:
siguen registradas `0001`–`0014`, el checksum divergente de 0011 y los conteos
`media_objects=1`, `product_media=0`, `products=3`. La base v2 nueva se verificó
vacía y el plan devolvió 26 migraciones pendientes sin escrituras. No se
realizaron migraciones, despliegues ni operaciones de R2, Supabase o producción.

El corte local CUS-A3 quedó incorporado en `4ddb5c6` y el pipeline integrado
posterior pasó con 632 pruebas. La consulta `wrangler r2 bucket list` se repitió
con la cuenta autenticada y Cloudflare respondió `10042` solicitando habilitar
R2 desde el Dashboard. No se creó ni modificó ningún bucket, binding, secreto u
objeto; F4-A2 permanece bloqueado por ese gate de cuenta.

## Próximo trabajo válido

Con recursos externos aún sin aprobar, no queda un módulo de negocio local
independiente que pueda marcarse operativo sin duplicar contratos. El siguiente
corte obligatorio es el gate remoto de STG-A1: aplicar y validar las
migraciones en staging v2. El migrador local ya está disponible en modo plan
por defecto. Después de cerrar staging v2 y habilitar R2, el roadmap continúa
con:

- F4-A2 con R2 staging y un lote pequeño;
- aprobar e implementar MKT-A4d con un proveedor de correo de prueba; o
- mantener `/catalog` aislado y preparar el cutover solo cuando exista una
  aprobación explícita de la superficie pública, manteniendo la web actual como
  rollback.

Cada vía conserva la secuencia `implementar → verificar → revisar → corregir →
comprobar → documentar` y no autoriza por sí sola producción, migración masiva,
commit, push o deploy.
