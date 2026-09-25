import { isPublicCatalogPath } from "./app/app-routes";

const pathname = window.location.pathname;

if (isPublicCatalogPath(pathname)) {
  void import("./catalog-main").then((module) => module.mountCatalogApp());
} else {
  void import("./admin-main").then((module) => module.mountAdminApp());
}
