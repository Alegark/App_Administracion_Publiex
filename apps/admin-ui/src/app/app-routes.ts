const ADMIN_MODULE_PATHS: Readonly<Record<string, string>> = {
  Dashboard: "/",
  "Nuevo pedido": "/orders/new",
  "Nueva cotizacion": "/quotes/new",
  Pedidos: "/orders",
  Cotizaciones: "/quotes",
  Clientes: "/customers",
  Productos: "/products",
  Pagos: "/payments",
  Marketing: "/marketing",
  "Página web": "/web",
  Informes: "/reports",
  Configuración: "/settings",
};

const ADMIN_PATH_MODULES: ReadonlyArray<readonly [string, string]> = Object.entries(
  ADMIN_MODULE_PATHS,
).sort(([, firstPath], [, secondPath]) => secondPath.length - firstPath.length);

export function adminModuleFromPath(pathname: string): string {
  const normalized = pathname.trim().replace(/\/+$/, "") || "/";
  const exact = ADMIN_PATH_MODULES.find(([, path]) => path === normalized);
  if (exact) return exact[0];
  const nested = ADMIN_PATH_MODULES.find(
    ([, path]) => path !== "/" && normalized.startsWith(`${path}/`),
  );
  return nested?.[0] ?? "Dashboard";
}

export function adminPathForModule(module: string): string {
  return ADMIN_MODULE_PATHS[module] ?? "/";
}

export function isPublicCatalogPath(pathname: string): boolean {
  return (
    pathname === "/catalog" ||
    pathname.startsWith("/catalog/") ||
    pathname.startsWith("/producto/") ||
    pathname.startsWith("/product/")
  );
}
