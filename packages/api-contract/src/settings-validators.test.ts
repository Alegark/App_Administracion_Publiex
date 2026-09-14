import { describe, expect, it } from "vitest";

import {
  isCompanyProfileResponse,
  isDocumentSettingsResponse,
  isUpdateCompanyProfileRequest,
  isUpdateDocumentSettingsRequest,
  type CompanyProfileResponse,
  type DocumentSettingsResponse,
} from "./settings-validators";

const company: CompanyProfileResponse = {
  legal_name: "Publiex Maracaibo, C.A.",
  trade_name: "Publiex Maracaibo",
  tax_id: "J-12345678-9",
  phone: "+58 424 123 4567",
  email: "hola@publiex.test",
  address: "Av. Principal",
  city: "Maracaibo",
  bank_details: "Banco de prueba",
  payment_details: "Transferencia y pago móvil",
  logo_object_key: null,
  revision: 2,
  updated_at: "2026-08-27T12:00:00.000Z",
  request_id: "request-company",
};

const documents: DocumentSettingsResponse = {
  tax_enabled: true,
  tax_rate_basis_points: 1600,
  default_payment_method: "Transferencia bancaria",
  default_delivery_note: "Entrega estimada según producción.",
  default_terms: "Presupuesto válido por 15 días.",
  revision: 3,
  sequences: [
    {
      document_type: "quote",
      prefix: "",
      next_value: 9,
      padding: 5,
      revision: 1,
      updated_at: "2026-08-27T12:00:00.000Z",
      has_issued_documents: true,
    },
    {
      document_type: "order",
      prefix: "",
      next_value: 16,
      padding: 5,
      revision: 2,
      updated_at: "2026-08-27T12:00:00.000Z",
    },
    {
      document_type: "receipt",
      prefix: "R-",
      next_value: 4,
      padding: 5,
      revision: 1,
      updated_at: "2026-08-27T12:00:00.000Z",
    },
  ],
  request_id: "request-documents",
};

describe("settings contracts SET-A2", () => {
  it("valida el perfil de empresa y rechaza campos desconocidos", () => {
    expect(isCompanyProfileResponse(company)).toBe(true);
    expect(isCompanyProfileResponse({ ...company, unknown: true })).toBe(false);
  });

  it("valida solicitudes de perfil con revision y rechaza tipos incorrectos", () => {
    const request = {
      legal_name: company.legal_name,
      trade_name: company.trade_name,
      tax_id: company.tax_id,
      phone: company.phone,
      email: company.email,
      address: company.address,
      city: company.city,
      bank_details: company.bank_details,
      payment_details: company.payment_details,
      logo_object_key: company.logo_object_key,
      revision: company.revision,
    };
    expect(isUpdateCompanyProfileRequest(request)).toBe(true);
    expect(isUpdateCompanyProfileRequest({ ...request, revision: 0 })).toBe(false);
    expect(isUpdateCompanyProfileRequest({ ...request, email: 12 })).toBe(false);
  });

  it("valida documentos, secuencias completas y rangos de IVA", () => {
    expect(isDocumentSettingsResponse(documents)).toBe(true);
    expect(documents.sequences[0]?.has_issued_documents).toBe(true);
    const request = {
      tax_enabled: documents.tax_enabled,
      tax_rate_basis_points: documents.tax_rate_basis_points,
      default_payment_method: documents.default_payment_method,
      default_delivery_note: documents.default_delivery_note,
      default_terms: documents.default_terms,
      revision: documents.revision,
      sequences: documents.sequences.map(
        ({ document_type, prefix, next_value, padding, revision }) => ({
          document_type,
          prefix,
          next_value,
          padding,
          revision,
        }),
      ),
    };
    expect(isUpdateDocumentSettingsRequest(request)).toBe(true);
    expect(
      isDocumentSettingsResponse({
        ...documents,
        tax_rate_basis_points: 10001,
      }),
    ).toBe(false);
    expect(
      isUpdateDocumentSettingsRequest({
        ...request,
        sequences: request.sequences.slice(0, 2),
      }),
    ).toBe(false);
  });
});
