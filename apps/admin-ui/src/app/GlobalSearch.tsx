import { useEffect, useRef, useState } from "react";
import { SearchInput } from "@publiex/ui";

import { listCustomers } from "../features/customers/customers-api";
import { listOrders } from "../features/orders/orders-api";
import { listProducts } from "../features/products/products-api";
import { listQuotes } from "../features/quotes/quotes-api";
import {
  buildSearchGroups,
  EMPTY_SEARCH_STATE,
  type SearchModule,
  type SearchResult,
  type SearchState,
} from "./global-search-state";
import "./GlobalSearch.css";

export interface GlobalSearchProps {
  readonly enabled: boolean;
  readonly onNavigate: (module: SearchModule, id: string) => void;
}

export function GlobalSearch({ enabled, onNavigate }: GlobalSearchProps) {
  const [query, setQuery] = useState("");
  const [state, setState] = useState<SearchState>(EMPTY_SEARCH_STATE);
  const requestSequence = useRef(0);

  useEffect(() => {
    const normalized = query.trim();
    if (!enabled || normalized.length < 2) {
      setState(EMPTY_SEARCH_STATE);
      return;
    }

    const sequence = ++requestSequence.current;
    let cancelled = false;
    setState((current) => ({ status: "loading", groups: current.groups }));
    const timeout = window.setTimeout(() => {
      void Promise.allSettled([
        listCustomers({ q: normalized }),
        listProducts({ q: normalized, limit: 8, offset: 0 }),
        listOrders({ q: normalized }),
        listQuotes({ q: normalized }),
      ]).then((settled) => {
        if (cancelled || sequence !== requestSequence.current) return;

        const batch = buildSearchGroups(settled);
        if (batch.groups.length === 0 && batch.allFailed) {
          setState({ status: "error", groups: [] });
          return;
        }
        setState({ status: "ready", groups: batch.groups, partial: batch.failures > 0 });
      });
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
  }, [enabled, query]);

  const normalized = query.trim();
  const open = enabled && normalized.length >= 2 && state.status !== "idle";
  const resultCount = state.groups.reduce((total, group) => total + group.results.length, 0);

  function clear() {
    setQuery("");
    setState(EMPTY_SEARCH_STATE);
  }

  function select(result: SearchResult) {
    clear();
    onNavigate(result.module, result.id);
  }

  return (
    <div className="global-search">
      <SearchInput
        className="global-search__input"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onClear={clear}
        placeholder="Buscar cliente, pedido, teléfono, RIF..."
        aria-label="Búsqueda global"
        aria-expanded={open}
        aria-controls="global-search-results"
        autoComplete="off"
      />
      {open ? (
        <div
          id="global-search-results"
          className="global-search__panel"
          role="region"
          aria-label="Resultados de búsqueda"
        >
          {state.status === "loading" ? (
            <p className="global-search__message" role="status" aria-live="polite">
              Buscando…
            </p>
          ) : state.status === "error" ? (
            <p className="global-search__message" role="status" aria-live="polite">
              No se pudo completar la búsqueda. Intenta de nuevo.
            </p>
          ) : resultCount === 0 ? (
            <p className="global-search__message" role="status" aria-live="polite">
              No encontramos resultados para “{normalized}”.
            </p>
          ) : (
            <>
              {state.status === "ready" && state.partial ? (
                <p className="global-search__hint" role="status" aria-live="polite">
                  Algunos apartados no están disponibles ahora.
                </p>
              ) : null}
              {state.groups.map((group) => {
                const Icon = group.icon;
                return (
                  <section
                    key={group.label}
                    className="global-search__group"
                    aria-labelledby={`global-search-${group.label}`}
                  >
                    <h2 id={`global-search-${group.label}`} className="global-search__group-title">
                      <Icon size={15} strokeWidth={2} aria-hidden={true} />
                      {group.label}
                    </h2>
                    <div className="global-search__results">
                      {group.results.map((result) => (
                        <button
                          key={`${result.module}-${result.id}`}
                          type="button"
                          className="global-search__result"
                          onClick={() => select(result)}
                        >
                          <span className="global-search__result-copy">
                            <strong>{result.title}</strong>
                            <span>{result.context}</span>
                          </span>
                          <span className="global-search__result-action" aria-hidden="true">
                            Ver
                          </span>
                        </button>
                      ))}
                    </div>
                  </section>
                );
              })}
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
