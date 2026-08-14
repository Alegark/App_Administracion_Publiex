# `@publiex/api-worker`

Puerta HTTP del administrativo online. En este primer corte solo expone
`GET /api/v1/health` y sirve el build de `admin-ui` mediante Workers Static
Assets. No contiene bindings, cuentas, rutas remotas ni secretos reales.

Comandos locales:

```text
pnpm --filter @publiex/api-worker types
pnpm --filter @publiex/api-worker dev
```

No ejecutar `wrangler deploy` sin aprobación separada del dueño.
