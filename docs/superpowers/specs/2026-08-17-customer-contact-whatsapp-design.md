# Contacto telefónico y disponibilidad de WhatsApp

**Estado:** implemented in code locally; authenticated smoke pending.
El diseño fue aprobado verbalmente por el dueño el 2026-08-17. La implementación
local y su verificación responsive no demuestran todavía persistencia remota ni
flujo autenticado en staging.

## Objetivo

Evitar que Clientes solicite dos números que en Publiex representan el mismo
contacto. La ficha tendrá un único teléfono normalizado, una indicación explícita
de si ese número se usa en WhatsApp y una dirección opcional utilizable por los
documentos futuros.

## Alcance

Este corte modifica únicamente el dominio privado de Clientes, su API/Worker,
Turso staging/local de pruebas y `apps/admin-ui`. No cambia la web pública,
Supabase, R2, producción, DNS ni despliegues.

Incluye:

- alta y edición de clientes;
- visualización del teléfono y la dirección en la ficha;
- disponibilidad de la acción manual de WhatsApp;
- normalización y validación server-side del teléfono;
- compatibilidad de lectura con `whatsapp_phone` heredado;
- pruebas de contrato, repositorio, HTTP y UI/helper;
- responsive del formulario y de los estados de la acción.

No incluye:

- verificar mediante WhatsApp si una cuenta existe;
- WhatsApp Cloud/API, envíos automáticos o chatbot;
- migrar o borrar inmediatamente `whatsapp_phone`;
- incorporar todavía la dirección al PDF/recibo. El módulo de documentos deberá
  tomar un snapshot de la dirección cuando se implemente en Fase 5.

## Modelo funcional

### Campos visibles

- `Teléfono / WhatsApp`: opcional en la creación rápida. Si se proporciona,
  debe ser un número internacional válido después de normalizarlo.
- `Este número tiene WhatsApp`: switch activado por defecto cuando el formulario
  está creando un cliente. Sin teléfono, su valor efectivo es falso.
- `Dirección (opcional)`: texto libre con el límite server-side ya definido para
  `address`.
- `Correo`: conserva el comportamiento actual.

No se mostrará un segundo campo para introducir otro número de WhatsApp.

### Persistencia

- `phone` es el único teléfono canónico nuevo y se guarda en formato E.164.
- una columna booleana nueva, con nombre definitivo `whatsapp_available`, indica
  que el operador declaró que el teléfono se usa en WhatsApp;
- `address` conserva su campo existente;
- `whatsapp_phone` queda deprecado y solo se mantiene para compatibilidad. Las
  altas y ediciones nuevas no duplican el número allí.

La migración será aditiva y reversible: añade `whatsapp_available` sin eliminar
columnas. El backfill se ejecuta una sola vez: para registros heredados,
`whatsapp_phone` no vacío inicializa disponibilidad verdadera y copia su valor a
`phone` solo cuando `phone` es nulo o vacío. Después de migrar, las lecturas usan
únicamente `phone`; `whatsapp_phone` permanece en la respuesta por compatibilidad
y no participa en las lecturas. El valor persistido de
`whatsapp_available` gobierna la disponibilidad; apagar el switch no puede
reactivarse por conservar el dato heredado.

## Normalización del teléfono

La normalización ocurre en un módulo server-side puro y se reutiliza desde los
contratos de escritura. La UI puede anticipar el resultado, pero el navegador no
es la autoridad.

Reglas:

1. Se aceptan espacios, guiones y paréntesis como separadores de entrada.
2. Un número que comienza por `0` se interpreta como venezolano: se elimina el
   cero y se antepone `+58`.
3. Un número que comienza por `58` sin signo recibe `+`.
4. Un número que ya comienza por `+` conserva su código de país.
5. El resultado debe cumplir E.164: `+` seguido por entre 8 y 15 dígitos, sin
   separadores ni ceros de marcación nacional.
6. Letras, extensiones, signos intermedios, números incompletos o más de 15
   dígitos producen `VALIDATION_ERROR` y no se persisten.

Ejemplos:

| Entrada | Persistencia |
|---|---|
| `0414 123 45 67` | `+584141234567` |
| `584141234567` | `+584141234567` |
| `+58 (414) 123-45-67` | `+584141234567` |
| `+57 300 123 4567` | `+573001234567` |

Para `wa.me`, la aplicación elimina únicamente el `+` del valor canónico. No
realiza una consulta previa a WhatsApp ni afirma que la cuenta exista.

## Comportamiento de la acción WhatsApp

La acción manual permanece visible para que el layout sea estable, pero expresa
su estado antes de intentar navegar:

- teléfono válido y `whatsapp_available=true`: abre
  `https://wa.me/<dígitos>` en el destino apropiado;
- sin teléfono: no navega y muestra
  `Este cliente no tiene un número de contacto registrado.`;
- teléfono presente y `whatsapp_available=false`: no navega y muestra
  `Este cliente no tiene un número de WhatsApp asociado.`.

El control debe comunicar el estado con texto accesible, foco visible y mensaje
con `role="status"` o el sistema de notificaciones equivalente. No dependerá
solo del color ni usará un botón HTML deshabilitado si eso impide explicar el
motivo al usuario.

## Contratos y flujo de datos

Crear y editar aceptan:

- `phone?: string | null`;
- `whatsapp_available?: boolean` tanto en creación como en edición. En `PATCH`,
  ausencia conserva el valor y `false` desactiva WhatsApp; no se acepta `null`;
- `address?: string | null`.

En `POST`, los campos de texto vacíos se omiten y no se envían como `null`;
`null` explícito para limpiar `phone`, `address` u otro campo nullable solo
pertenece a `PATCH`. El guard de creación rechaza esos `null` explícitos.

La respuesta completa de un cliente incluye `phone`, `whatsapp_available` y
`address`. El listado conserva su proyección mínima y solo añade el booleano si
la acción WhatsApp se renderiza desde esa misma respuesta; no expondrá dirección
ni más PII para resolver la acción.

Flujo de escritura:

1. UI recoge un teléfono, disponibilidad y dirección.
2. API valida el cuerpo y exige la idempotencia vigente.
3. Worker normaliza el teléfono y fuerza disponibilidad falsa cuando no existe
   teléfono.
4. Repositorio persiste la mutación, revisión y auditoría de forma atómica.
5. UI recarga la ficha y utiliza exclusivamente la respuesta persistida.

## Compatibilidad y migración

La migración no destruye información:

- añade la columna booleana con restricción `CHECK (... IN (0,1))`;
- inicializa verdadero una sola vez cuando `whatsapp_phone` heredado contiene un
  valor no vacío;
- no copia ni sobrescribe `phone` sin una transformación validada;
- el backfill copia `whatsapp_phone` a `phone` solo si el teléfono canónico no
  existe; después el repositorio de lectura usa únicamente `phone`;
- el repositorio no vuelve a inferir disponibilidad desde `whatsapp_phone`; usa
  el booleano persistido y exige un teléfono utilizable para exponerla como
  verdadera;
- una futura eliminación de `whatsapp_phone` requerirá perfilado de staging,
  reporte de excepciones y aprobación independiente.

El archivo masivo de contactos que entregue el dueño se procesará únicamente
cuando la aplicación esté terminada, mediante un corte separado. Ese proceso
normalizará teléfonos, detectará duplicados y generará un reporte de excepciones
antes de escribir; no forma parte de esta implementación.

Rollback: revertir el código y dejar la columna aditiva sin consumidores. No se
elimina ni reescribe información anterior.

## Errores y privacidad

- La implementación actual devuelve códigos y mensajes seguros, pero todavía
  genéricos. `TODO/DECISION`: definir en un corte contractual posterior cómo
  indicar campo y regla sin romper consumidores ni incluir SQL, secretos u
  otros datos del cliente. Este pendiente no relaja la validación server-side.
- La URL de `wa.me` se construye solo en la interacción del usuario; no se
  registra el teléfono completo en logs ni eventos analíticos.
- No se intenta detectar cuentas reales mediante scraping o endpoints no
  autorizados.

## Verificación

- Tests puros de normalización para Venezuela, números internacionales,
  separadores, entradas inválidas y límites E.164.
- Tests de contrato para el booleano y la dirección opcional.
- Tests de migración y repositorio para backfill normalizado, alta,
  edición y ausencia de duplicación en `whatsapp_phone`.
- Tests HTTP para validación, idempotencia y respuesta recargada.
- Tests de la decisión de la acción: abrir URL, mensaje sin teléfono y mensaje
  sin WhatsApp.
- Smoke manual en escritorio y 393x852: Persona/Empresa, dirección extensa,
  errores, foco, mensajes y recarga.
- Pipeline final: `pnpm.cmd check`.

No se considera completo por mostrar el formulario: el valor debe conservarse
al recargar desde Turso y la acción debe utilizar los datos persistidos.

Estado de implementación: implemented in code locally; authenticated smoke
pending. La validación local cubre estructura, contratos, dominio, UI, admin-ui,
Worker, pipeline y responsive directo; la sesión local no quedó validada y la
lista API falló, por lo que creación, recarga, detalle, edición y apertura de
`wa.me` contra datos remotos permanecen pendientes.
