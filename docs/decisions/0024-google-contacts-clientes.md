# ADR 0024 — Google Contacts para Clientes

Fecha: 2026-09-15
Estado: aprobado para implementación local/documental; staging y producción
requieren gates separados.

## Decisión

- La V1 usa una sola cuenta Google comercial por entorno cuando sea posible.
  Si la agenda contiene contactos personales, el origen debe limitarse a un
  grupo comercial dedicado identificado por `resourceName`; el valor queda en
  configuración por entorno y no se fija en código.
- El flujo es estrictamente unidireccional, Google Contacts → Publiex. People
  API no informa que un número haya sido usado en WhatsApp; por eso
  `whatsapp_available` permanece `false` salvo selección explícita del operador
  durante la confirmación de una propuesta.
- La conexión, desconexión y confirmación inicial son owner-only. El Worker
  exige `owner_admin` y `customers.contacts.manage` desde el directorio interno
  de Access. El flujo Auth0 vigente no expone todavía esa frontera de permisos;
  las rutas de Google Contacts fallan cerrado mientras no exista una decisión
  aprobada para transportar o consultar el permiso. No se autoriza inferirlo
  desde correo, sesión o rol vacío.
- El refresh token se conserva únicamente cifrado server-side con AES-GCM en
  Turso. `GOOGLE_CONTACTS_TOKEN_ENCRYPTION_KEY` es un secret del Worker,
  versionado solo como nombre de configuración; nunca se crea `.env`,
  `.dev.vars`, fixture con secretos ni se devuelve el token al navegador.
- La lectura automática reutiliza el cron existente y solo puede ejecutarse
  cuando `next_eligible_at` lo permite. Tras una ejecución exitosa se fija una
  nueva elegibilidad aproximada a doce horas; el sync no escribe Clientes sin
  preview y confirmación explícita.

## Consecuencias y límites

La migración `0044_google_contacts.sql` es aditiva y conserva Clientes,
vínculos y auditoría al desconectar. No se crean proyectos OAuth reales,
secretos, migraciones remotas, despliegues ni datos reales en este corte.
People API se consulta con `contacts.readonly`; no se pide escritura, no se
integra WhatsApp API y no se guardan respuestas crudas, fotos ni PII en logs.

Antes del gate de staging se debe probar con una cuenta y contacto ficticios
que el origen aprobado aparece en Google Contacts/People API y resolver la
frontera Auth0 si staging usa Auth0. Esa verificación no se simula como
evidencia de operación remota.
