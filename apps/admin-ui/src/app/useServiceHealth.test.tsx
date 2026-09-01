// @vitest-environment happy-dom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useServiceHealth } from "./useServiceHealth";

function Probe({ onStatus }: { onStatus: (status: string) => void }) {
  onStatus(useServiceHealth());
  return null;
}

function healthResponse(): Response {
  return new Response(
    JSON.stringify({
      service: "publiex-admin",
      status: "ok",
      version: "test",
      request_id: "test-request",
    }),
    {
      status: 200,
      headers: { "content-type": "application/json" },
    },
  );
}

describe("useServiceHealth", () => {
  let root: Root | undefined;
  let container: HTMLDivElement | undefined;
  const reactGlobal = globalThis as typeof globalThis & {
    IS_REACT_ACT_ENVIRONMENT?: boolean;
  };

  beforeEach(() => {
    Object.defineProperty(window.navigator, "onLine", {
      configurable: true,
      value: true,
    });
    reactGlobal.IS_REACT_ACT_ENVIRONMENT = true;
  });

  afterEach(() => {
    root?.unmount();
    root = undefined;
    container?.remove();
    container = undefined;
    vi.restoreAllMocks();
    delete reactGlobal.IS_REACT_ACT_ENVIRONMENT;
  });

  it("marks the service offline when the browser emits offline", async () => {
    const statuses: string[] = [];
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async () => healthResponse());
    vi.stubGlobal("fetch", fetchMock);
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);

    await act(async () => {
      root?.render(<Probe onStatus={(status) => statuses.push(status)} />);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    await act(async () => {
      Object.defineProperty(window.navigator, "onLine", {
        configurable: true,
        value: false,
      });
      window.dispatchEvent(new Event("offline"));
    });

    expect(statuses.at(-1)).toBe("offline");
  });

  it("rechecks the health endpoint after the browser emits online", async () => {
    const statuses: string[] = [];
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async () => healthResponse());
    vi.stubGlobal("fetch", fetchMock);
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);

    await act(async () => {
      root?.render(<Probe onStatus={(status) => statuses.push(status)} />);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const initialCalls = fetchMock.mock.calls.length;

    await act(async () => {
      window.dispatchEvent(new Event("online"));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(fetchMock.mock.calls.length).toBeGreaterThan(initialCalls);
    expect(statuses.at(-1)).toBe("available");
  });

  it("ignora una respuesta obsoleta tras iniciar una comprobación nueva", async () => {
    const statuses: string[] = [];
    const pending: Array<(response: Response) => void> = [];
    const fetchMock = vi.fn<typeof fetch>(
      () => new Promise<Response>((resolve) => pending.push(resolve)),
    );
    vi.stubGlobal("fetch", fetchMock);
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);

    await act(async () => {
      root?.render(<Probe onStatus={(status) => statuses.push(status)} />);
      await Promise.resolve();
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      window.dispatchEvent(new Event("online"));
      await Promise.resolve();
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    await act(async () => {
      pending[0]?.(healthResponse());
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(statuses.at(-1)).toBe("checking");

    await act(async () => {
      pending[1]?.(healthResponse());
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(statuses.at(-1)).toBe("available");
  });
});
