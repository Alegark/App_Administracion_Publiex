import { useState } from "react";

import { Badge, Button, Switch, Tabs } from "@publiex/ui";
import { Boxes, Plus } from "lucide-react";

import { products } from "./products-data";
import { CategoriesPanel } from "./CategoriesPanel";
import { MoneyText } from "../../app/currency";
import "./products.css";

type ProductFilter = "todos" | "web" | "interno" | "encargo";
type CatalogSection = "products" | "categories";

const CATALOG_SECTIONS = [
  { id: "products", label: "Productos" },
  { id: "categories", label: "Categorías" },
] as const;

const FILTERS = [
  { id: "todos", label: "Todos" },
  { id: "web", label: "En web" },
  { id: "interno", label: "Solo interno" },
  { id: "encargo", label: "Por encargo" },
] as const;

export function ProductsPage() {
  const [section, setSection] = useState<CatalogSection>("products");
  const [filter, setFilter] = useState<ProductFilter>("todos");
  const [webVisible, setWebVisible] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(products.map((product) => [product.id, product.webVisible])),
  );

  const visible = products.filter((product) => {
    if (filter === "todos") {
      return true;
    }
    if (filter === "web") {
      return webVisible[product.id];
    }
    if (filter === "interno") {
      return !webVisible[product.id];
    }
    return product.availability === "Por encargo";
  });

  const visibleCount = products.filter((product) => webVisible[product.id]).length;

  return (
    <div className="page">
      <Tabs
        tabs={CATALOG_SECTIONS}
        value={section}
        onChange={(id) => setSection(id as CatalogSection)}
        aria-label="Sección de catálogo"
      />

      {section === "categories" ? (
        <CategoriesPanel />
      ) : (
        <>
          <header className="page__header">
            <div className="page__heading">
              <h1>Productos</h1>
              <p>
                {products.length} productos · {visibleCount} visibles en web
              </p>
            </div>
            <div className="page__actions">
              <Button>
                <Plus size={16} strokeWidth={2.4} aria-hidden="true" />
                Nuevo producto
              </Button>
            </div>
          </header>

          <Tabs
            tabs={FILTERS}
            value={filter}
            onChange={(id) => setFilter(id as ProductFilter)}
            aria-label="Filtrar productos"
          />

          <div className="product-grid">
            {visible.map((product) => (
              <article key={product.id} className="product-card">
                <div className="product-card__media" aria-hidden="true">
                  <Boxes size={28} strokeWidth={1.6} />
                </div>
                <div className="product-card__body">
                  <div className="product-card__badges">
                    <Badge tone={webVisible[product.id] ? "success" : "neutral"}>
                      {webVisible[product.id] ? "En web" : "Solo interno"}
                    </Badge>
                    <Badge tone={product.availability === "Por encargo" ? "info" : "brand"}>
                      {product.availability}
                    </Badge>
                  </div>
                  <h2>{product.name}</h2>
                  <p>{product.category}</p>
                  <div className="product-card__web">
                    <Switch
                      label="Mostrar en web"
                      checked={webVisible[product.id] ?? false}
                      onCheckedChange={(checked) =>
                        setWebVisible((current) => ({ ...current, [product.id]: checked }))
                      }
                    />
                  </div>
                  <div className="product-card__footer">
                    <strong className={product.price === "Gratis" ? "product-card__free" : ""}>
                      <MoneyText value={product.price} variant="price" />
                    </strong>
                    <span>
                      {product.variants === 0
                        ? "Precio base"
                        : `${product.variants} ${product.variants === 1 ? "variante" : "variantes"}`}
                    </span>
                  </div>
                  <div className="product-card__actions">
                    <Button size="sm" variant="secondary" className="product-card__button">
                      Editar
                    </Button>
                    <Button size="sm" variant="secondary" className="product-card__button">
                      Ver
                    </Button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
