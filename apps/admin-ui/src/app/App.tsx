import { lazy, Suspense, useCallback, useEffect, useState } from "react";

import {
  BarChart3,
  Boxes,
  CreditCard,
  FileText,
  Globe,
  Home,
  LayoutDashboard,
  Megaphone,
  MoreHorizontal,
  Package,
  Settings,
  Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Drawer, ServiceStatusIndicator } from "@publiex/ui";

import { Dashboard } from "../features/dashboard/Dashboard";
import { CustomersPage } from "../features/customers/CustomersPage";
import {
  resolveCustomerNavigation,
  type CustomerNavigationIntent,
} from "../features/customers/customer-navigation";
import { MarketingPage } from "../features/marketing/MarketingPage";
import { NewOrderPage } from "../features/orders/NewOrderPage";
import { OrdersPage } from "../features/orders/OrdersPage";
import { PaymentsPage } from "../features/payments/PaymentsPage";
import { ProductsPage } from "../features/products/ProductsPage";
import {
  resolveProductNavigation,
  type ProductNavigationIntent,
} from "../features/products/product-navigation";
import { QuotesPage } from "../features/quotes/QuotesPage";
import { QuoteEditorPage } from "../features/quotes/QuoteEditorPage";
import { ReportsPage } from "../features/reports/ReportsPage";
import { SettingsPage } from "../features/settings/SettingsPage";
import { WebPage } from "../features/web/WebPage";
import { ModulePlaceholder } from "./ModulePlaceholder";
import { SessionGate } from "./SessionGate";
import { QuickMenu } from "./QuickMenu";
import { GlobalSearch } from "./GlobalSearch";
import type { SearchModule } from "./global-search-state";
import { useCurrency } from "./currency-utils";
import { useSession, type SessionStatus } from "./useSession";
import { useServiceHealth } from "./useServiceHealth";
import { adminModuleFromPath, adminPathForModule, isPublicCatalogPath } from "./app-routes";
import "./App.css";
import "../features/page.css";

const PublicCatalogApp = lazy(async () => {
  const module = await import("../features/public-catalog/PublicCatalogApp");
  return { default: module.PublicCatalogApp };
});

const SESSION_STATUS_LABELS: Record<SessionStatus, string> = {
  checking: "Verificando sesión",
  authorized: "Sesión activa",
  unauthorized: "Sesión no validada",
};

function SessionStatusIndicator({ status }: { status: SessionStatus }) {
  return (
    <span
      className={`session-status session-status--${status}`.trim()}
      role="status"
      aria-live="polite"
    >
      <span className="session-status__dot" aria-hidden="true" />
      <span>{SESSION_STATUS_LABELS[status]}</span>
    </span>
  );
}

const NAV_GROUPS = [
  { label: "Operación", items: ["Pedidos", "Cotizaciones", "Clientes"] },
  { label: "Catálogo", items: ["Productos"] },
  { label: "Comercial", items: ["Pagos", "Marketing"] },
  { label: "Web", items: ["Página web"] },
  { label: "Sistema", items: ["Informes", "Configuración"] },
] as const;

const NAV_ICONS: Record<string, LucideIcon> = {
  Dashboard: LayoutDashboard,
  Pedidos: Package,
  Cotizaciones: FileText,
  Clientes: Users,
  Productos: Boxes,
  Pagos: CreditCard,
  Marketing: Megaphone,
  "Página web": Globe,
  Informes: BarChart3,
  Configuración: Settings,
};

const MOBILE_PRIMARY = [
  { id: "Dashboard", label: "Inicio", icon: Home },
  { id: "Pedidos", label: "Pedidos", icon: Package },
  { id: "Cotizaciones", label: "Cotizaciones", icon: FileText },
  { id: "Clientes", label: "Clientes", icon: Users },
] as const;

type RecordNavigationIntent = { readonly module: SearchModule; readonly id: string };

function isSearchModule(module: string): module is SearchModule {
  return (
    module === "Clientes" ||
    module === "Pedidos" ||
    module === "Cotizaciones" ||
    module === "Productos"
  );
}

function AdminApp() {
  const [active, setActive] = useState(() =>
    typeof window === "undefined" ? "Dashboard" : adminModuleFromPath(window.location.pathname),
  );
  const [productIntent, setProductIntent] = useState<ProductNavigationIntent | null>(null);
  const [customerIntent, setCustomerIntent] = useState<CustomerNavigationIntent | null>(null);
  const [recordIntent, setRecordIntent] = useState<RecordNavigationIntent | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const { currency, setCurrency } = useCurrency();
  const session = useSession();
  const serviceStatus = useServiceHealth();

  useEffect(() => {
    const handlePopState = () => {
      const next = adminModuleFromPath(window.location.pathname);
      setActive(next);
      setProductIntent(null);
      setCustomerIntent(null);
      setRecordIntent(null);
      setMoreOpen(false);
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const updatePath = (module: string) => {
    if (typeof window === "undefined") return;
    const nextPath = adminPathForModule(module);
    if (window.location.pathname === nextPath) return;
    window.history.pushState({ publiexModule: module }, "", nextPath);
  };

  const navigate = (module: string) => {
    const target = resolveProductNavigation(module);
    const customerTarget = resolveCustomerNavigation(target.module);
    updatePath(customerTarget.module);
    setActive(customerTarget.module);
    setProductIntent(target.intent);
    setCustomerIntent(customerTarget.intent);
    setRecordIntent(null);
    setMoreOpen(false);
  };

  const navigateToRecord = (module: SearchModule, id: string) => {
    const target = resolveProductNavigation(module);
    updatePath(target.module);
    setActive(target.module);
    setProductIntent(target.intent);
    setCustomerIntent(null);
    setRecordIntent(isSearchModule(target.module) ? { module: target.module, id } : null);
    setMoreOpen(false);
  };

  const consumeProductIntent = useCallback(() => setProductIntent(null), []);
  const consumeCustomerIntent = useCallback(() => setCustomerIntent(null), []);

  const goHome = (event: React.MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    navigate("Dashboard");
  };

  if (session.status !== "authorized") return <SessionGate status={session.status} />;

  return (
    <div className="app-shell">
      <aside className="sidebar" aria-label="Navegación principal">
        <a className="brand" href="#inicio" onClick={goHome}>
          Publiex
        </a>
        <nav className="nav-groups">
          <button
            type="button"
            className={`nav-item ${active === "Dashboard" ? "nav-item--active" : ""}`.trim()}
            aria-current={active === "Dashboard" ? "page" : undefined}
            onClick={() => navigate("Dashboard")}
          >
            <LayoutDashboard size={17} strokeWidth={2} aria-hidden="true" />
            <span>Dashboard</span>
          </button>
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="nav-group">
              <span className="nav-group__label">{group.label}</span>
              {group.items.map((item) => {
                const Icon = NAV_ICONS[item];
                return (
                  <button
                    key={item}
                    type="button"
                    className={`nav-item ${active === item ? "nav-item--active" : ""}`.trim()}
                    aria-current={active === item ? "page" : undefined}
                    onClick={() => navigate(item)}
                  >
                    {Icon ? <Icon size={17} strokeWidth={2} aria-hidden="true" /> : null}
                    <span>{item}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
      </aside>

      <main className="main-content" id="inicio">
        <header className="topbar">
          <div className="topbar__mobile-brand">
            <a className="brand" href="#inicio" onClick={goHome}>
              Publiex
            </a>
            <div className="topbar__mobile-status">
              <ServiceStatusIndicator status={serviceStatus} />
              <SessionStatusIndicator status={session.status} />
            </div>
          </div>
          <GlobalSearch enabled={session.status === "authorized"} onNavigate={navigateToRecord} />
          <div className="topbar__actions">
            <ServiceStatusIndicator status={serviceStatus} className="topbar__sync-desktop" />
            <SessionStatusIndicator status={session.status} />
            <div className="topbar__currency" role="group" aria-label="Cambiar moneda">
              <button
                type="button"
                className={`topbar__currency-btn ${currency === "USD" ? "topbar__currency-btn--active" : ""}`.trim()}
                aria-pressed={currency === "USD"}
                onClick={() => setCurrency("USD")}
              >
                USD
              </button>
              <button
                type="button"
                className={`topbar__currency-btn ${currency === "VES" ? "topbar__currency-btn--active" : ""}`.trim()}
                aria-pressed={currency === "VES"}
                onClick={() => setCurrency("VES")}
              >
                BsF
              </button>
            </div>
            <QuickMenu onNavigate={navigate} />
          </div>
        </header>

        <div className="content">
          {active === "Dashboard" ? (
            <Dashboard onNavigate={navigate} />
          ) : active === "Nuevo pedido" ? (
            <NewOrderPage
              mode="pedido"
              onBack={() => navigate("Pedidos")}
              onSaved={() => navigate("Pedidos")}
            />
          ) : active === "Nueva cotizacion" ? (
            <QuoteEditorPage
              mode="create"
              onBack={() => navigate("Cotizaciones")}
              onSaved={() => navigate("Cotizaciones")}
            />
          ) : active === "Pedidos" ? (
            <OrdersPage
              onNavigate={navigate}
              initialOrderId={recordIntent?.module === "Pedidos" ? recordIntent.id : null}
            />
          ) : active === "Cotizaciones" ? (
            <QuotesPage
              onNavigate={navigate}
              initialQuoteId={recordIntent?.module === "Cotizaciones" ? recordIntent.id : null}
            />
          ) : active === "Clientes" ? (
            <CustomersPage
              onNavigate={navigate}
              initialIntent={customerIntent}
              initialCustomerId={recordIntent?.module === "Clientes" ? recordIntent.id : null}
              onIntentConsumed={consumeCustomerIntent}
            />
          ) : active === "Productos" ? (
            <ProductsPage
              initialIntent={productIntent}
              initialProductId={recordIntent?.module === "Productos" ? recordIntent.id : null}
              onIntentConsumed={consumeProductIntent}
            />
          ) : active === "Pagos" ? (
            <PaymentsPage onNavigate={navigate} />
          ) : active === "Marketing" ? (
            <MarketingPage />
          ) : active === "Página web" ? (
            <WebPage />
          ) : active === "Informes" ? (
            <ReportsPage />
          ) : active === "Configuración" ? (
            <SettingsPage session={session} />
          ) : (
            <ModulePlaceholder module={active} onBack={() => navigate("Dashboard")} />
          )}
        </div>
      </main>

      <nav className="mobile-nav" aria-label="Navegación móvil">
        {MOBILE_PRIMARY.map((item) => {
          const isActive = active === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.label}
              type="button"
              className={`mobile-nav__item ${isActive ? "mobile-nav__item--active" : ""}`.trim()}
              aria-current={isActive ? "page" : undefined}
              onClick={() => navigate(item.id)}
            >
              <Icon size={20} strokeWidth={isActive ? 2.4 : 2} aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          className="mobile-nav__item"
          aria-expanded={moreOpen}
          onClick={() => setMoreOpen(true)}
        >
          <MoreHorizontal size={20} aria-hidden="true" />
          <span>Más</span>
        </button>
      </nav>

      <Drawer open={moreOpen} onClose={() => setMoreOpen(false)} title="Más">
        <div className="more-grid">
          {Object.entries(NAV_ICONS)
            .filter(([name]) => !MOBILE_PRIMARY.some((item) => item.id === name))
            .map(([name, Icon]) => (
              <button
                key={name}
                type="button"
                className={`more-grid__item ${active === name ? "more-grid__item--active" : ""}`.trim()}
                onClick={() => navigate(name)}
              >
                <Icon size={18} aria-hidden="true" />
                <span>{name}</span>
              </button>
            ))}
        </div>
      </Drawer>
    </div>
  );
}

export function App() {
  const pathname = typeof window === "undefined" ? "" : window.location.pathname;
  if (isPublicCatalogPath(pathname)) {
    return (
      <Suspense
        fallback={
          <div className="app-shell" role="status" aria-live="polite">
            Cargando catálogo…
          </div>
        }
      >
        <PublicCatalogApp />
      </Suspense>
    );
  }
  return <AdminApp />;
}
