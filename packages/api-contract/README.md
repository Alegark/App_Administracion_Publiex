# API contract

Este paquete contiene únicamente la forma TypeScript del contrato local consumido por React.

El contrato incluye el corte mínimo de la API HTTP online: salud pública,
sesión/control privados y error uniforme. Los contratos grandes deberán generarse
desde OpenAPI o una fuente equivalente en vez de duplicarse a mano.

No añadir cálculos, permisos ni validaciones de dominio en este paquete.
