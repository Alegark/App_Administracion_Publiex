# Customer Contact and WhatsApp Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace duplicate phone/WhatsApp inputs with one canonical E.164 phone, an explicit WhatsApp availability flag, and an optional address that persists through the Clientes API and UI.

**Architecture:** `@publiex/api-contract` owns the pure normalization and strict wire types; the Worker remains the authority and persists canonical values through `CustomerRepository`. Migration `0008` is additive, preserves `whatsapp_phone` for compatibility and copies only safely normalized legacy values into an empty canonical `phone`; runtime reads never use the legacy field as fallback. The admin UI consumes real detail endpoints, sends idempotent writes, and resolves WhatsApp actions through a pure tested helper.

**Tech Stack:** TypeScript 5.9, React 19, Vitest 4, Cloudflare Worker, Turso/libSQL, SQLite test executor, existing `@publiex/ui` primitives.

## Global Constraints

- Do not modify the public web, Supabase, production, R2, DNS, Access, secrets, or deployments.
- Do not delete or overwrite `whatsapp_phone`; new writes must not duplicate the phone there.
- `phone` is canonical E.164 and `whatsapp_available` is the persisted manual declaration.
- No WhatsApp API, account lookup, scraping, automatic sending, or analytics containing full phone numbers.
- Without a phone, persisted WhatsApp availability is always false.
- Use existing `Switch`, `Textarea`, `ToastProvider`, idempotency, revision, audit, and transaction patterns; add no dependency.
- Preserve the current dirty-tree work. Do not revert edits outside the files assigned to a task.
- Commits, pushes and deployments require separate owner approval and are not performed by this plan.
- Acceptance source: `docs/archive/superpowers/specs/2026-08-17-customer-contact-whatsapp-design.md` plus the governing `SPECS.md` and `docs/STYLE.md` sections.

## File Map

- `packages/api-contract/src/customer-phone.ts`: pure input normalization; no database or browser dependency.
- `packages/api-contract/src/customer-phone.test.ts`: accepted and rejected telephone formats.
- `packages/api-contract/src/index.ts`: customer wire types and strict guards.
- `packages/api-contract/src/index.test.ts`: request/response contract coverage.
- `apps/api-worker/turso/migrations/0008_customer_whatsapp_available.sql`: additive flag and legacy backfill.
- `apps/api-worker/src/customer-repository.ts`: canonical persistence without
  runtime legacy fallback.
- `apps/api-worker/src/customer-repository.test.ts`: migration and repository behavior.
- `apps/api-worker/src/index.test.ts`: authenticated HTTP behavior and persistence after reload.
- `apps/admin-ui/src/features/customers/customers-api.ts`: list/get/create/update transport with required headers.
- `apps/admin-ui/src/features/customers/customers-api.test.ts`: fetch contract tests.
- `apps/admin-ui/src/features/customers/customer-contact.ts`: pure WhatsApp action decision.
- `apps/admin-ui/src/features/customers/customer-contact.test.ts`: URL/message cases.
- `apps/admin-ui/src/features/customers/CustomerFormModal.tsx`: shared create/edit form.
- `apps/admin-ui/src/features/customers/CustomerFormModal.test.tsx`: static accessible render coverage.
- `apps/admin-ui/src/features/customers/CustomersPage.tsx`: summary selection and real detail loading.
- `apps/admin-ui/src/features/customers/CustomerDetailPage.tsx`: address, edit and real WhatsApp action.
- `apps/admin-ui/src/features/customers/useCustomers.ts`: correct summary type.
- `apps/admin-ui/src/features/customers/customers.css`: form layout and mobile rules.
- `apps/admin-ui/src/features/customers/customer-detail.css`: address/action responsive states.
- `SPECS.md`, `ROADMAP.md`, and the approved design document: authoritative rule and verified status after acceptance.

---

### Task 1: Canonical Phone and Customer Contracts

**Files:**
- Create: `packages/api-contract/src/customer-phone.ts`
- Create: `packages/api-contract/src/customer-phone.test.ts`
- Modify: `packages/api-contract/src/index.ts`
- Modify: `packages/api-contract/src/index.test.ts`

**Interfaces:**
- Produces: `normalizeCustomerPhone(value: string): string | undefined`.
- Produces: `Customer.whatsapp_available: boolean`.
- Produces: optional `whatsapp_available?: boolean` on create and patch requests.
- Removes `whatsapp_phone` from write request types and their allow-lists; response compatibility remains.

- [ ] **Step 1: Write failing normalization tests**

```ts
expect(normalizeCustomerPhone("0414 123 45 67")).toBe("+584141234567");
expect(normalizeCustomerPhone("584141234567")).toBe("+584141234567");
expect(normalizeCustomerPhone("+58 (414) 123-45-67")).toBe("+584141234567");
expect(normalizeCustomerPhone("+57 300 123 4567")).toBe("+573001234567");
expect(normalizeCustomerPhone("4141234567")).toBeUndefined();
expect(normalizeCustomerPhone("+58ABC")).toBeUndefined();
expect(normalizeCustomerPhone("+1234567")).toBeUndefined();
expect(normalizeCustomerPhone("+1234567890123456")).toBeUndefined();
```

- [ ] **Step 2: Run the focused test and observe the missing module failure**

Run: `pnpm.cmd --filter @publiex/api-contract test -- customer-phone.test.ts`

Expected: FAIL because `customer-phone.ts` does not exist.

- [ ] **Step 3: Implement the minimal pure normalizer**

```ts
const E164_V1 = /^\+[1-9]\d{7,14}$/;
const ALLOWED_INPUT = /^\+?[\d\s()-]+$/;

export function normalizeCustomerPhone(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed || !ALLOWED_INPUT.test(trimmed)) return undefined;
  const compact = trimmed.replace(/[\s()-]/g, "");
  const canonical = compact.startsWith("+")
    ? compact
    : compact.startsWith("0")
      ? `+58${compact.slice(1)}`
      : compact.startsWith("58")
        ? `+${compact}`
        : undefined;
  return canonical && E164_V1.test(canonical) ? canonical : undefined;
}
```

- [ ] **Step 4: Add strict contract tests**

Cover all of these assertions explicitly:

```ts
expect(isCreateCustomerRequest({
  type: "persona",
  name: "Ana",
  phone: "0414 123 45 67",
  whatsapp_available: true,
  address: "Av. 4, Maracaibo",
})).toBe(true);
expect(isCreateCustomerRequest({ type: "persona", name: "Ana", phone: "123" })).toBe(false);
expect(isCreateCustomerRequest({
  type: "persona",
  name: "Ana",
  whatsapp_phone: "04141234567",
})).toBe(false);
expect(isPatchCustomerRequest({ whatsapp_available: false })).toBe(true);
expect(isPatchCustomerRequest({ whatsapp_available: null })).toBe(false);
```

Update `Customer`, `isCustomer`, and complete response fixtures to require a boolean `whatsapp_available`. Keep `whatsapp_phone` only in `Customer` responses for the compatibility window. Do not add the boolean to `CustomerSummary` because list rows do not render the WhatsApp action.

- [ ] **Step 5: Run contract tests, typecheck, and review the public interface**

Run:

```powershell
pnpm.cmd --filter @publiex/api-contract test
pnpm.cmd --filter @publiex/api-contract typecheck
```

Expected: both PASS; searches for `whatsapp_phone` in `CreateCustomerRequest` and `PatchCustomerRequest` return no matches.

**Review gate:** the main agent confirms normalization does not accept ambiguous prefixless numbers and that response compatibility is preserved.

---

### Task 2: Additive Migration and Repository Persistence

**Files:**
- Create: `apps/api-worker/turso/migrations/0008_customer_whatsapp_available.sql`
- Modify: `apps/api-worker/src/customer-repository.ts`
- Modify: `apps/api-worker/src/customer-repository.test.ts`

**Interfaces:**
- Consumes: `normalizeCustomerPhone` and new contract fields from Task 1.
- Produces: canonical `phone`, boolean `whatsapp_available`, no new writes to `whatsapp_phone`.

- [ ] **Step 1: Write failing repository and migration tests**

Add cases that prove:

```ts
expect(created.phone).toBe("+584143012210");
expect(created.whatsapp_available).toBe(true);
expect(created.address).toBe("Av. 4");
```

Query the row directly and assert `whatsapp_phone === null`. Add update cases:

```ts
const disabled = await repo.update(id, { whatsapp_available: false }, 1, actor, requestId);
expect(disabled.whatsapp_available).toBe(false);

const cleared = await repo.update(id, { phone: null }, 2, actor, nextRequestId);
expect(cleared.phone).toBeNull();
expect(cleared.whatsapp_available).toBe(false);
```

For legacy compatibility, apply migrations `0001..0007`, insert a customer with only `whatsapp_phone = '0414 123 45 67'`, then apply `0008` and assert repository output has `phone === '+584141234567'` and `whatsapp_available === true` without modifying the legacy column.

- [ ] **Step 2: Run focused Worker tests and confirm schema/field failures**

Run: `pnpm.cmd --filter @publiex/api-worker test -- customer-repository.test.ts`

Expected: FAIL because migration `0008` and repository mapping do not exist.

- [ ] **Step 3: Add the reversible migration**

```sql
ALTER TABLE customers
ADD COLUMN whatsapp_available INTEGER NOT NULL DEFAULT 0
CHECK (whatsapp_available IN (0, 1));

UPDATE customers
SET whatsapp_available = 1
WHERE whatsapp_phone IS NOT NULL AND trim(whatsapp_phone) <> '';
```

- [ ] **Step 4: Update row mapping and create persistence**

In `rowToCustomer`, normalize and expose only `phone`. The migration infers
availability from the legacy field once and copies only legacy values that can
be transformed safely to E.164 into an empty canonical `phone`; invalid legacy
values remain only in `whatsapp_phone` for the later exception report. Runtime
mapping never uses `whatsapp_phone` as fallback and never reactivates
availability merely because the legacy field remains.

In `create`, insert `whatsapp_available` as `1` only when normalized phone exists and the request flag is true. Always insert `NULL` into `whatsapp_phone` for new records.

- [ ] **Step 5: Make patch normalization field-specific**

Do not pass booleans or phone strings through the generic text branch. Build assignments so that:

- a supplied phone is normalized before SQL;
- `phone: null` also writes `whatsapp_available = 0`;
- `whatsapp_available: true` becomes SQL integer `1`, but an existing null phone forces `0`;
- omitted availability preserves the stored value when phone remains present;
- address remains trimmed text or null.

- [ ] **Step 6: Run repository tests and Worker typecheck**

Run:

```powershell
pnpm.cmd --filter @publiex/api-worker test -- customer-repository.test.ts
pnpm.cmd --filter @publiex/api-worker typecheck
```

Expected: PASS, including normalized one-time legacy backfill, invalid legacy
exceptions, direct-row no-duplication, audit, rollback and optimistic revision
tests.

**Review gate:** main agent inspects SQL and confirms migration is additive, backfill is deterministic, and no data is deleted.

---

### Task 3: HTTP Validation and Reloaded Responses

**Files:**
- Modify: `apps/api-worker/src/index.test.ts`
- Modify only if required by failing tests: `apps/api-worker/src/index.ts`

**Interfaces:**
- Consumes: existing POST/PATCH routes, idempotency and repository behavior.
- Produces: HTTP evidence that writes return canonical persisted data.

- [ ] **Step 1: Add failing authenticated HTTP cases**

Create a customer using:

```json
{
  "type": "persona",
  "name": "Ana Torres",
  "phone": "0414 123 45 67",
  "whatsapp_available": true,
  "address": "Av. 4"
}
```

Assert POST returns `+584141234567`, `true`, and the address. GET the returned ID and assert the same values after reload. PATCH with `phone: null` and assert availability becomes false. POST an invalid phone and assert HTTP 400 `VALIDATION_ERROR`. POST `whatsapp_phone` and assert HTTP 400.

- [ ] **Step 2: Run the focused HTTP suite and inspect failures**

Run: `pnpm.cmd --filter @publiex/api-worker test -- index.test.ts`

Expected: new cases initially fail until Tasks 1–2 are complete; no existing Access, idempotency, revision or notes case may regress.

- [ ] **Step 3: Make only the minimal route adjustment justified by failures**

The route should continue to validate before repository access and reuse existing error copy. Do not duplicate normalization in `index.ts`; repository/contract functions remain authoritative.

- [ ] **Step 4: Run all Worker tests**

Run: `pnpm.cmd --filter @publiex/api-worker test`

Expected: PASS.

---

### Task 4: Real Admin API Client and Shared Customer Form

**Files:**
- Modify: `apps/admin-ui/src/features/customers/customers-api.ts`
- Create: `apps/admin-ui/src/features/customers/customers-api.test.ts`
- Create: `apps/admin-ui/src/features/customers/CustomerFormModal.tsx`
- Create: `apps/admin-ui/src/features/customers/CustomerFormModal.test.tsx`
- Remove after callers migrate: `apps/admin-ui/src/features/customers/CustomerQuickCreate.tsx`
- Modify: `apps/admin-ui/src/features/customers/customers.css`

**Interfaces:**
- Produces: `listCustomers(): Promise<CustomerSummary[]>`.
- Produces: `getCustomer(id: string): Promise<Customer>`.
- Produces: `createCustomer(input: CreateCustomerRequest): Promise<Customer>` with UUID `Idempotency-Key`.
- Produces: `updateCustomer(id: string, revision: number, patch: PatchCustomerRequest): Promise<Customer>` with `If-Match` and UUID `Idempotency-Key`.
- Produces: reusable `CustomerFormModal` for create and edit.

- [ ] **Step 1: Write failing fetch contract tests**

Mock `globalThis.fetch` and assert exact endpoint, method and headers. At minimum:

```ts
expect(headers.get("Idempotency-Key")).toMatch(UUID_PATTERN);
expect(headers.get("If-Match")).toBe('"3"');
expect(requestUrl).toBe("/api/v1/customers/customer-1");
```

Assert invalid response guards reject instead of casting list summaries to full customers.

- [ ] **Step 2: Run the admin UI tests and observe missing functions/headers**

Run: `pnpm.cmd --filter @publiex/admin-ui test -- customers-api.test.ts`

Expected: FAIL before the client is completed.

- [ ] **Step 3: Implement get/create/update transport**

Use `crypto.randomUUID()` per user-initiated mutation. Reuse `customerEndpoint`, `isCustomerResponse`, and strict JSON parsing. Preserve API error messages without logging response bodies containing PII.

- [ ] **Step 4: Write the shared form render test**

Using `renderToString`, prove the open create form contains:

- one `Teléfono / WhatsApp` label;
- one switch labelled `Este número tiene WhatsApp` and checked by default;
- `Dirección (opcional)`;
- `Correo`;
- no standalone input label `WhatsApp`.

Render edit mode with a real `Customer` and assert its normalized phone/address and immutable type label appear.

- [ ] **Step 5: Implement `CustomerFormModal`**

Use `Input`, `Switch`, `Textarea`, `Modal`, and `Button`. Create mode keeps Persona/Empresa selection and requires its primary name. Edit mode receives a complete `Customer`, keeps `type` immutable, initializes all fields, and sends only editable fields through `updateCustomer`.

Before submit, call `normalizeCustomerPhone` for immediate feedback. Send the user-entered value to the API only after it normalizes; send `whatsapp_available: false` when phone is blank. Show server failure in the existing alert area, retain form values on failure, and reset only after a successful response.

- [ ] **Step 6: Add responsive form CSS**

Keep one-column form flow at 393px, full-width fields, switch label wrapping, visible error copy, and footer buttons reachable without horizontal overflow. Do not add fixed modal heights.

- [ ] **Step 7: Run admin UI tests and typecheck**

Run:

```powershell
pnpm.cmd --filter @publiex/admin-ui test
pnpm.cmd --filter @publiex/admin-ui typecheck
```

Expected: PASS.

---

### Task 5: Real Detail Loading, Address, Edit and WhatsApp Action

**Files:**
- Create: `apps/admin-ui/src/features/customers/customer-contact.ts`
- Create: `apps/admin-ui/src/features/customers/customer-contact.test.ts`
- Modify: `apps/admin-ui/src/features/customers/useCustomers.ts`
- Modify: `apps/admin-ui/src/features/customers/CustomersPage.tsx`
- Modify: `apps/admin-ui/src/features/customers/CustomerDetailPage.tsx`
- Modify: `apps/admin-ui/src/features/customers/customer-detail.css`

**Interfaces:**
- Produces:

```ts
type WhatsAppAction =
  | { kind: "open"; url: string }
  | { kind: "message"; message: string };

resolveWhatsAppAction(customer: Pick<Customer, "phone" | "whatsapp_available">): WhatsAppAction;
```

- [ ] **Step 1: Write failing action-decision tests**

```ts
expect(resolveWhatsAppAction({ phone: "+584141234567", whatsapp_available: true }))
  .toEqual({ kind: "open", url: "https://wa.me/584141234567" });
expect(resolveWhatsAppAction({ phone: null, whatsapp_available: false }))
  .toEqual({ kind: "message", message: "Este cliente no tiene un número de contacto registrado." });
expect(resolveWhatsAppAction({ phone: "+584141234567", whatsapp_available: false }))
  .toEqual({ kind: "message", message: "Este cliente no tiene un número de WhatsApp asociado." });
```

- [ ] **Step 2: Run the focused test and observe the missing helper failure**

Run: `pnpm.cmd --filter @publiex/admin-ui test -- customer-contact.test.ts`

Expected: FAIL because the helper does not exist.

- [ ] **Step 3: Implement the pure resolver**

Build `wa.me` only from a canonical phone by removing its leading `+`. Do not append customer data, a default message, or analytics in this cut.

- [ ] **Step 4: Replace summary-as-detail casting with real GET loading**

Type `useCustomers` as `CustomerSummary[]`. When a summary is selected, load `getCustomer(id)` and render explicit loading/error states. Never pass a `CustomerSummary` to `CustomerDetailPage` as if it contained address or WhatsApp fields.

- [ ] **Step 5: Connect create and edit modal**

Replace `CustomerQuickCreate` with `CustomerFormModal`. After create, reload the list. In detail, add `Editar cliente`; after update, replace the current complete customer with the response and reload summaries without leaving the detail page.

- [ ] **Step 6: Replace demo WhatsApp behavior**

On click, call `resolveWhatsAppAction`. For `open`, call:

```ts
window.open(action.url, "_blank", "noopener,noreferrer");
```

For `message`, call the existing toast with the exact approved copy and `info` tone. The button remains focusable so the reason can be communicated.

- [ ] **Step 7: Present contact data without duplication**

In the Datos tab show:

- `Teléfono / WhatsApp` with canonical phone or `Sin teléfono`;
- `WhatsApp` as `Disponible` or `No asociado`, without showing a second number;
- `Dirección` with the persisted address when present;
- existing email/city fields.

- [ ] **Step 8: Verify responsive CSS and tests**

At desktop, action buttons wrap as a balanced group. At 393x852, identity, actions and data definition rows remain readable without horizontal scroll; long addresses wrap rather than widening the panel.

Run:

```powershell
pnpm.cmd --filter @publiex/admin-ui test
pnpm.cmd --filter @publiex/admin-ui typecheck
pnpm.cmd --filter @publiex/admin-ui build
```

Expected: PASS.

**Visual gate:** native Luna max or the main agent validates create/edit/detail at desktop and 393x852 using the browser; the textual implementer does not approve final appearance.

---

### Task 6: Governing Documentation and Integrated Verification

**Files:**
- Modify: `SPECS.md`
- Modify: `ROADMAP.md`
- Modify: `docs/archive/superpowers/specs/2026-08-17-customer-contact-whatsapp-design.md`
- Create: `docs/verification/2026-08-17-f3a-customer-contact-local.md`

**Interfaces:**
- Consumes: verified behavior and test output from Tasks 1–5.
- Produces: one authoritative current rule and dated evidence without claiming staging.

- [ ] **Step 1: Update the Clientes rule in `SPECS.md`**

Replace the recommended separate write fields with canonical `phone`,
`whatsapp_available`, `email`, `address`, and `city`. State that
`whatsapp_phone` is legacy read compatibility only and that V1 cannot verify a
WhatsApp account without the future provider/API.

- [ ] **Step 2: Run the complete local pipeline**

Run: `pnpm.cmd check`

Expected: structure, lint, format, typecheck, tests, build, and browser bundle scan all PASS.

- [ ] **Step 3: Perform local smoke verification**

Use fictitious data only. Verify:

1. create Persona with `0414...`, WhatsApp enabled, address and email;
2. reload and confirm canonical `+58414...` plus address;
3. open the generated `wa.me` target without sending a message;
4. edit availability off and confirm the approved toast replaces navigation;
5. clear phone and confirm the no-contact toast;
6. create Empresa and confirm immutable type on edit;
7. inspect desktop and 393x852 with no horizontal overflow.

- [ ] **Step 4: Record evidence and current state honestly**

The verification note records commands, result counts, local URLs, viewports and failures/corrections. Update `ROADMAP.md` only with verified local facts and keep staging unchecked until a separately approved deploy and authenticated smoke occur. Mark the design document `implemented locally` only after every gate passes.

- [ ] **Step 5: Stop before external mutations**

Report the local diff and verification. Request separate approval before any commit, push, migration against Turso staging, Worker deployment, or staging smoke that writes data.

## Plan Self-Review

- Every accepted design requirement maps to Tasks 1–6.
- Contract names are consistent: `phone`, `whatsapp_available`, `address`, and `normalizeCustomerPhone`.
- Legacy `whatsapp_phone` remains response/read compatibility and is absent from new write contracts.
- The plan adds no dependency and does not rely on browser-only validation.
- The UI fetches complete customer details before using PII fields.
- Migration, rollback, idempotency, revision, audit, responsive verification and privacy each have explicit gates.
