# F3-A Customer Search, Archive and Notes Implementation Plan

> **Estado 2026-08-20:** Tasks 1–3 están implementadas localmente. No volver a
> implementarlas. La corrección final de notas pasó 17/17 tests enfocados,
> typecheck y revisión del diff. Continúa únicamente Task 4: pipeline completo,
> smoke por navegador en 1440x900 y 393x852 y, con aprobación independiente,
> despliegue/smoke autenticado de staging. Ver
> `docs/verification/2026-08-20-f3a-search-archive-notes-local.md`.

> **For agentic workers:** `AGENTS.md` governs execution. Use one implementer
> for the whole approved lot and one reviewer after implementation; the same
> implementer applies corrections. Do not create fresh agents per task or
> recovery/review agents in parallel. Steps use checkbox (`- [ ]`) syntax for
> tracking. Commits, pushes, deploys and remote migrations are not authorized.

**Goal:** Complete the remaining local F3-A customer UI for server-backed
search, reversible archive and customer notes without changing the existing
schema or public website.

**Architecture:** Reuse the existing Worker routes and repositories. Extend
`@publiex/api-contract` only with endpoint helpers and response guards already
implied by the current wire format. The admin UI owns presentation and async
state; the Worker remains authoritative for validation, optimistic revisions,
idempotency and archive semantics.

**Tech Stack:** React 19, TypeScript, Vitest, `@publiex/ui`, Worker fetch API,
Turso/libSQL contracts already present in the repository.

## Global Constraints

- Do not modify the public website, Supabase, R2, staging or production.
- Do not add a new migration or change `0007`/`0008`.
- Archive is `DELETE` with `If-Match` and an idempotency UUID; it is not hard
  delete and requires explicit confirmation.
- Notes support list, create and edit only; there is no delete-note endpoint.
- Note text is required, trimmed and limited by `CUSTOMER_NOTE_TEXT_LIMIT`.
- Important notes use a visible star/treatment, never a red alert.
- Search is server-backed through `GET /api/v1/customers?q=...`; do not filter
  private full records in the browser.
- Preserve latest-request-wins and unmount protection for all async state.
- Mobile target is 393 px without horizontal document overflow; interactive
  targets are at least 44 px.
- Do not claim staging or authenticated persistence without separate evidence.

---

### Task 1: Typed Customer Search, Archive and Notes HTTP Client

**Files:**

- Modify: `packages/api-contract/src/index.ts`
- Modify: `packages/api-contract/src/index.test.ts`
- Modify: `apps/admin-ui/src/features/customers/customers-api.ts`
- Modify: `apps/admin-ui/src/features/customers/customers-api.test.ts`

**Interfaces:**

- Produces: `customerNotesEndpoint(customerId)`,
  `customerNoteEndpoint(customerId, noteId)`, `CustomerNotesResponse`,
  `CustomerNoteResponse`, `isCustomerNotesResponse`, `isCustomerNoteResponse`.
- Produces UI functions:

```ts
listCustomers(query?: { q?: string }): Promise<CustomerSummary[]>
archiveCustomer(id: string, revision: number): Promise<void>
listCustomerNotes(customerId: string): Promise<CustomerNote[]>
createCustomerNote(customerId: string, input: CreateCustomerNoteRequest): Promise<CustomerNote>
updateCustomerNote(
  customerId: string,
  noteId: string,
  revision: number,
  patch: PatchCustomerNoteRequest,
): Promise<CustomerNote>
```

- [ ] **Step 1: Add failing contract tests**

Assert encoded IDs, exact note paths, strict response keys, boolean
`is_important`, integer revision and rejection of malformed note arrays.

```ts
expect(customerNotesEndpoint("customer / 1")).toBe(
  "/api/v1/customers/customer%20%2F%201/notes",
);
expect(isCustomerNotesResponse({ notes: [note], request_id: "req-1" })).toBe(true);
expect(isCustomerNoteResponse({ note, request_id: "req-1", extra: true })).toBe(false);
```

- [ ] **Step 2: Run the contract RED test**

Run:

```powershell
pnpm.cmd --filter @publiex/api-contract test
```

Expected: FAIL because the helpers/guards do not exist.

- [ ] **Step 3: Implement exact helpers and guards**

Use `encodeURIComponent` for both IDs and `hasOnlyKeys` for the response and
note shapes. Do not broaden `ApiErrorBody` in this task.

- [ ] **Step 4: Add failing HTTP-client tests**

Cover query encoding, headers, idempotency, `If-Match`, 204 archive, note
responses and safe user-facing errors.

```ts
expect(fetchMock).toHaveBeenCalledWith(
  "/api/v1/customers?q=Ana%20Torres&limit=50&offset=0",
  expect.objectContaining({ headers: { accept: "application/json" } }),
);
expect(request.headers["If-Match"]).toBe('"3"');
expect(request.headers["Idempotency-Key"]).toMatch(UUID_PATTERN);
```

- [ ] **Step 5: Implement the HTTP client**

Keep `readJson` private. An archive succeeds only on status 204. Note create
and patch consume the strict guards from the contract package. Preserve the
existing generic safe errors until the documented field-error decision is
closed.

- [ ] **Step 6: Run Task 1 verification**

```powershell
pnpm.cmd --filter @publiex/api-contract test
pnpm.cmd --filter @publiex/admin-ui test -- customers-api.test.ts
pnpm.cmd --filter @publiex/admin-ui typecheck
```

Expected: PASS.

---

### Task 2: Server-backed Customer Search and Archive Flow

**Files:**

- Modify: `apps/admin-ui/src/features/customers/useCustomers.ts`
- Modify: `apps/admin-ui/src/features/customers/useCustomers.test.ts`
- Modify: `apps/admin-ui/src/features/customers/CustomersPage.tsx`
- Modify: `apps/admin-ui/src/features/customers/CustomersPage.test.ts`
- Modify: `apps/admin-ui/src/features/customers/CustomerDetailPage.tsx`
- Modify: `apps/admin-ui/src/features/customers/customer-contact.ts`
- Modify: `apps/admin-ui/src/features/customers/customer-contact.test.ts`
- Modify: `apps/admin-ui/src/features/customers/customers.css`
- Modify: `apps/admin-ui/src/features/customers/customer-detail.css`

**Interfaces:**

- Consumes: `listCustomers({ q })` and `archiveCustomer(id, revision)` from
  Task 1.
- Produces: query-aware reload state where only the latest query publishes.
- Produces: archive confirmation state with idle, saving and error behavior.

- [ ] **Step 1: Write deferred search-state tests**

Cover `"Ana" -> "María"` resolving in reverse order, stale rejection,
StrictMode setup-cleanup-setup and clearing the search.

```ts
const ana = coordinator.reload({ q: "Ana" });
const maria = coordinator.reload({ q: "María" });
mariaDeferred.resolve([summary("maria")]);
anaDeferred.resolve([summary("ana")]);
expect(states.at(-1)?.customers).toEqual([summary("maria")]);
```

- [ ] **Step 2: Implement query-aware latest-request-wins**

Change the loader/coordinator signatures rather than adding a second fetch
path. Keep `activate()`/`invalidate()` semantics. Publish loading for the
current query while retaining the previous list only if the existing design
already does so; never show stale query results as current.

- [ ] **Step 3: Add the search UI tests**

Render/inspect the page contract and assert:

- input label/placeholder identifies name, phone, document and email;
- typing is debounced by 300 ms;
- clear returns to the unfiltered request;
- loading, empty-search and error/retry copies are distinct;
- no fake local filtering is introduced.

- [ ] **Step 4: Implement the search control**

Place one full-width search field above the list. Keep query state in
`CustomersPage`; debounce only the network call, not the visible input.
Maximum query length is 100. Do not wire the existing balance/inactivity tabs
to fabricated data in this task.

- [ ] **Step 5: Write the archive action tests**

Cover cancel, confirm, double-submit prevention, revision header forwarding,
success (`toast -> back -> reload`) and conflict/error retention.

```ts
await confirmArchive();
expect(archiveCustomer).toHaveBeenCalledWith(customer.id, customer.revision);
expect(back).toHaveBeenCalledOnce();
expect(reload).toHaveBeenCalledOnce();
```

- [ ] **Step 6: Implement archive confirmation**

Add a secondary/destructive-looking `Archivar cliente` action in the detail
page. Use the existing `Modal`; copy must explain that the customer disappears
from active lists but historical relations remain. Disable close/confirm while
saving. On error, keep the modal and customer detail visible.

- [ ] **Step 7: Apply responsive styles**

At 393 px, search, retry and modal footer actions are full width or form a
stable two-column layout with 44 px targets. Desktop search has a bounded
readable width and list columns remain aligned.

- [ ] **Step 8: Run Task 2 verification**

```powershell
pnpm.cmd --filter @publiex/admin-ui test
pnpm.cmd --filter @publiex/admin-ui typecheck
```

Expected: PASS with stale search and archive cases included.

---

### Task 3: Customer Notes Tab

**Files:**

- Create: `apps/admin-ui/src/features/customers/customer-notes.ts`
- Create: `apps/admin-ui/src/features/customers/customer-notes.test.ts`
- Create: `apps/admin-ui/src/features/customers/CustomerNoteModal.tsx`
- Create: `apps/admin-ui/src/features/customers/CustomerNoteModal.test.tsx`
- Modify: `apps/admin-ui/src/features/customers/CustomerDetailPage.tsx`
- Modify: `apps/admin-ui/src/features/customers/customer-detail.css`

**Interfaces:**

- Consumes Task 1 note functions.
- Produces a per-customer coordinator with:

```ts
load(customerId: string): Promise<void>
create(customerId: string, input: CreateCustomerNoteRequest): Promise<CustomerNote>
update(customerId: string, note: CustomerNote, patch: PatchCustomerNoteRequest): Promise<CustomerNote>
invalidate(): void
```

- [ ] **Step 1: Write coordinator RED tests**

Cover on-demand load, latest-customer-wins, unmount, create prepending the
newest note, update replacement by ID, stale save rejection and retry after
error.

- [ ] **Step 2: Implement the minimal notes coordinator**

Keep complete `CustomerNote` objects only inside the selected detail view.
Invalidate whenever the selected customer changes or detail unmounts.

- [ ] **Step 3: Write modal RED tests**

Assert create/edit initialization, required trimmed text, 4000-character
limit, important switch, values retained after API failure and submit disabled
while saving.

```tsx
<Textarea
  label="Nota"
  maxLength={CUSTOMER_NOTE_TEXT_LIMIT}
  value={text}
  onChange={(event) => setText(event.target.value)}
/>
<Switch
  label="Marcar como importante"
  checked={important}
  onCheckedChange={setImportant}
/>
```

- [ ] **Step 4: Implement `CustomerNoteModal`**

Use the shared `Modal`, `Textarea`, `Switch` and `Button`. Create sends both
fields. Edit sends only values that changed. No delete action.

- [ ] **Step 5: Integrate the Notes tab**

Load only when `tab === "notas"`. Render explicit loading, error/retry and
empty states. Notes are newest first. Each card shows text, updated/created
timestamp, an `Importante` star treatment when applicable and an Edit action.

- [ ] **Step 6: Apply desktop/mobile layout**

Use a single readable notes column, consistent card spacing and wrapping text.
Do not place note metadata in distant table columns. At 393 px, actions remain
inside the card and no horizontal scrollbar appears.

- [ ] **Step 7: Run Task 3 verification**

```powershell
pnpm.cmd --filter @publiex/admin-ui test
pnpm.cmd --filter @publiex/admin-ui typecheck
```

Expected: PASS.

---

### Task 4: Integrated Local Verification and Governing Documentation

**Files:**

- Modify: `ROADMAP.md`
- Modify: `docs/verification/2026-08-17-f3a-customer-contact-local.md`
- Create: `docs/verification/2026-08-17-f3a-search-archive-notes-local.md`

**Interfaces:** None; evidence only.

- [ ] **Step 1: Run the complete pipeline**

```powershell
pnpm.cmd check
```

Expected: structure, lint, format, typecheck, tests, builds, Wrangler dry-run
and bundle scan PASS. If sandbox returns `spawn EPERM`, rerun outside the
sandbox only after the normal approval path.

- [ ] **Step 2: Browser DOM verification**

Verify at 1440x900 and 393x852:

- search input, debounce, clear, loading, empty result and retry;
- archive confirmation cancel/error/success layout using sanitized local data;
- notes loading, create, important treatment, edit and API failure retention;
- `document.scrollWidth === viewport width` on mobile;
- modal controls and action targets are at least 44 px.

Do not claim remote persistence if the local session remains unauthenticated.

- [ ] **Step 3: Record exact evidence**

Separate `PASS`, `NOT VERIFIED`, `BLOCKED` and `Changes external`. Update
ROADMAP counts from the fresh pipeline only. State explicitly whether staging,
deploy, migration, commit and push were untouched.

- [ ] **Step 4: Final review gate**

Choose one reviewer for the complete gate: DeepSeek V4 Pro for a non-visual
API/Turso cut or native Luna `max` when responsive/security/vision is required.
The reviewer validates the implemented module through the browser when visual,
returns one consolidated report, and the same implementer applies corrections.
The reviewer then checks the correction once. Do not add a second reviewer.
