import {
  CATEGORIES_ENDPOINT,
  categoryEndpoint,
  isCategoryListResponse,
  isCategoryResponse,
} from "@publiex/api-contract";
import type { Category, CreateCategoryRequest, PatchCategoryRequest } from "@publiex/api-contract";
import { fetchMutation } from "../../app/mutation-guard";

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

export async function listCategories(): Promise<Category[]> {
  const response = await fetchMutation(CATEGORIES_ENDPOINT, {
    headers: { accept: "application/json" },
  });
  const body = await readJson(response);
  if (!response.ok || !isCategoryListResponse(body)) {
    throw new Error("No se pudieron cargar las categorias.");
  }
  return [...body.categories];
}

export async function createCategory(input: CreateCategoryRequest): Promise<Category> {
  const response = await fetchMutation(CATEGORIES_ENDPOINT, {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "Idempotency-Key": crypto.randomUUID(),
    },
    body: JSON.stringify(input),
  });
  const body = await readJson(response);
  if (!response.ok || !isCategoryResponse(body)) {
    throw new Error("No se pudo guardar la categoria.");
  }
  return body.category;
}

export async function updateCategory(
  id: string,
  revision: number,
  patch: PatchCategoryRequest,
): Promise<Category> {
  const response = await fetchMutation(categoryEndpoint(id), {
    method: "PATCH",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "Idempotency-Key": crypto.randomUUID(),
      "If-Match": `"${revision}"`,
    },
    body: JSON.stringify(patch),
  });
  const body = await readJson(response);
  if (!response.ok || !isCategoryResponse(body)) {
    throw new Error("No se pudo actualizar la categoria.");
  }
  return body.category;
}
