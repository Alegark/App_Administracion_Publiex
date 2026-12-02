# MKT-A4d — Gmail gratuito con activación explícita

## Goal

Completar el primer corte funcional de envío de campañas del administrativo con
Gmail API y OAuth 2.0, manteniendo el envío desactivado por defecto y sin tocar
el repositorio público, Vercel, producción ni secretos reales.

## Architecture

- El Worker conserva `EmailProvider` como frontera y añade un adaptador Gmail
  por HTTPS (`users.messages.send`), sin SMTP ni contraseñas de aplicación.
- OAuth usa únicamente `gmail.send`; el refresh token vive como secreto del
  entorno y nunca cruza al navegador, logs, fixtures o Git.
- `email_outbox` sigue siendo la cola autoritativa. Una tabla aditiva de
  despachos guarda `armed|paused` y la razón segura; preparar una campaña no la
  arma ni envía.
- Solo un despachador programado reclama una fila elegible por ejecución,
  respeta el presupuesto de 100 intentos en 24 horas UTC y los tres intentos
  existentes (5 y 30 minutos). Filas `sending` con más de 15 minutos pasan a
  `unknown` sin reintento automático.
- El Worker revalida `subscribed` justo antes de enviar. Una aceptación de
  Gmail significa aceptado por el proveedor, no entregado ni abierto.
- La UI muestra el conteo elegible, exige confirmación antes de armar, permite
  pausar y distingue aceptados, errores temporales/permanentes y resultado
  desconocido.

## Tech Stack

- Cloudflare Worker + TypeScript + Web APIs (`fetch`, `TextEncoder`, Web Crypto).
- Turso/SQLite mediante repositorios existentes y migración SQL aditiva.
- React + `@publiex/ui` y contratos estrictos compartidos.
- Vitest con `fetch` falso, SQLite en memoria y pruebas de regresión de UI.

## Spec

### Gmail provider

- Configuración estructural: client id, client secret, refresh token, sender y
  bandera `EMAIL_DELIVERY_ENABLED`; secretos solo en staging cuando exista una
  smoke aprobada.
- Renueva el access token contra `oauth2.googleapis.com/token` y envía MIME de
  texto plano con base64url a Gmail. No almacena cuerpos ni respuestas crudas.
- HTTP 2xx => `accepted`; 429/408/5xx/red => temporal; mensaje inválido 400 =>
  permanente; 401/403 o `invalid_grant` => configuración y pausa del despacho.
- Encabezados se validan contra inyección; el pie visible indica cómo responder
  BAJA. No se implementa baja automática en este corte.

### Dispatch/outbox

- `POST .../dispatch` requiere Access, `Idempotency-Key` y confirmación del
  conteo suscrito; arma de forma idempotente y devuelve estado/capacidad segura.
- `POST .../pause` requiere Access e idempotencia; detiene futuras reclamaciones.
- Cron solo reclama campañas armadas, dentro del presupuesto y con consentimiento
  vigente. Configuración ausente o bandera falsa deja el despachador pausado.
- Eventos conservan 90 días y usan `unknown_outcome` cuando no se puede saber si
  Gmail aceptó el intento.

### Verification

- Primero pruebas fallidas para contratos/provider, después implementación.
- Unitarias del provider: token válido/renovado, MIME/base64url, 2xx, 400,
  429/5xx, `invalid_grant` y ausencia de secretos en errores.
- Repositorio/API: consentimiento, claim atómico, idempotencia, presupuesto,
  pausa, fila atascada y `unknown_outcome` sin duplicado.
- Cliente/UI: confirmación con conteo, pausa, estados aceptado/desconocido y
  accesibilidad/responsive siguiendo `docs/STYLE.md`.
- `pnpm check` completo antes de cada corte Git; no se despliega ni se ejecuta
  una smoke Gmail real en este plan.

## Global Constraints

- Trabajar únicamente en `App_Administracion_Publiex`.
- No editar, hacer push, desplegar ni migrar remotamente `CatalogoPubliex`,
  Vercel, Supabase, R2, Turso, Cloudflare o producción.
- No agregar secretos, correos reales ni tokens al repositorio.
- No cambiar la arquitectura online vigente ni crear otro backend, cola o base.
- Mantener compatibilidad con `prepare-email`: solo crea outbox local y nunca
  implica envío.
- Rollback: pausar despachos, dejar `EMAIL_DELIVERY_ENABLED=false`, retirar
  secretos de staging y revertir la migración/código del corte si los gates
  fallan.

## Tasks

1. Extender contratos internos y política para fallos de configuración, estado
   `unknown`, evento `unknown_outcome` y límites verificables; escribir tests
   rojos y verdes.
2. Añadir `GmailEmailProvider` y su encoder MIME/base64url con pruebas aisladas
   y sin red real.
3. Añadir migración `0028` y repository de despachos; adaptar claims, retries,
   presupuesto, pausa y recuperación de `sending`; cubrir SQLite en memoria.
4. Exponer rutas privadas `dispatch`/`pause`, conectar el cron con la bandera
   desactivada y registrar solo logs allowlisted.
5. Extender contratos, API client, panel de resultados y editor/lista de
   marketing para confirmación, pausa y resultados desconocidos.
6. Actualizar ADR/ROADMAP/evidencias, ejecutar todos los gates, revisar diff y
   preparar commit/PR únicamente del repositorio administrativo.
