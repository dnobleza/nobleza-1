# Backend Design — Project Requests (Client + Admin Dashboards)

Status: client create, list, detail and dashboard summary, admin list, detail, status change and notes, and the guided intake endpoints (script, save draft, submit) are **built** (2026-11-29). Everything else is marked **planned**.
Pairs with `dashboard-design.md` (same folder) (the UI).
Fits the existing backend: Express 5, plain JavaScript (CommonJS), layered folders, Postgres with node-pg-migrate, UUID ids, errors as `{ error }`, JWT with `sub` = user id and `role`.

---

## 1. Data model

### `requests` — one row per "Start a project" submission
| Column | Type | Rules |
|---|---|---|
| `id` | uuid PK | default `gen_random_uuid()` |
| `client_id` | uuid FK → `users.id`, not null | Always set from the token (`req.user.id`), never from the body. `ON DELETE CASCADE` for now (see "Deleting users") |
| `title` | text, not null | 3–120 chars, trimmed |
| `project_type` | text, not null + CHECK | `website`, `web_app`, `mobile_app`, `automation`, `ui_ux`, `maintenance`, `api`, `other`, `not_sure` |
| `description` | text, not null | 5–5,000 chars, trimmed |
| `budget_range` | text + CHECK, null only while `status = draft` (`draft-budget-nullable` migration) | `under_10k`, `10k_25k`, `25k_50k`, `50k_100k`, `above_100k`, `custom` (client typed an exact amount), `not_sure` (PHP). Changed by the `budget-tiers` migration: old `under_50k` rows became `not_sure`, `100k_250k` and `above_250k` became `above_100k` |
| `budget_php` | integer, nullable | On `POST`: 0 to 2,147,483,647. On `PATCH` (as `budgetAmount`): see §3 "Budget amount" |
| `target_deadline` | date, nullable | today or later (Asia/Manila) on create |
| `reference_links` | text[], not null, default `{}` | at most 5, `http` or `https` only |
| `intake_answers` | jsonb, not null, default `{}` | flat object, only keys from the intake script (§3), at most 10 KB |
| `status` | text, not null, default `submitted` + CHECK | see §2 |
| `admin_notes` | text, nullable | **admin only — never returned to clients** |
| `created_at` / `updated_at` | timestamptz, not null, default `now()` | |

Indexes: `(client_id, updated_at DESC)` for client lists; `(status, updated_at)` for admin queues.

Allowed values are repeated in the CHECK constraints (migration) and in `intake/intakeSteps.js`. Changing a list needs a new migration and a script change.

### Deleting users
- `client_id` cascades today **only because no feature deletes users**: deleting a user row removes their requests and history.
- **Before any account deletion feature**, move to soft delete or anonymize, so that requests, quotes and payments survive.
- **No user delete endpoint until then.**

### `request_status_history` — the timeline / stepper dates
| Column | Type | Rules |
|---|---|---|
| `id` | uuid PK | |
| `request_id` | uuid FK → `requests.id`, not null | `ON DELETE CASCADE` |
| `from_status` | text, nullable | null for the first row (creation) |
| `to_status` | text, not null | |
| `note` | text, nullable | **visible to the client** (max 1,000 chars) |
| `created_by` | uuid FK → `users.id`, not null | Deferred check (at COMMIT). A user who wrote history on someone else's request cannot be deleted |
| `created_at` | timestamptz, not null, default `now()` | |

Index: `(request_id, created_at)`. A history row is written on create (`null → submitted` or `null → draft`), in the same transaction as the request. Every later status change must write one too.

---

## 2. Status workflow

Statuses: `draft`, `submitted`, `in_review`, `quoted`, `in_progress`, `completed`, `cancelled`, `declined`.

- A request starts as `submitted`, or as `draft` when created with `draft: true`. Editing and submitting a draft are **built** (client only; submit writes one history row `draft → submitted`).
- Admin status changes are **built**. Client cancel is **planned**.

| From | Client may move to (**planned**) | Admin may move to (**built**) |
|---|---|---|
| `submitted` | `cancelled` | `in_review`, `declined` |
| `in_review` | `cancelled` | `quoted`, `declined` |
| `quoted` | — | `in_progress`, `declined` |
| `in_progress` | — | `completed` |
| `completed` / `cancelled` / `declined` | — | — (final) |

- Any other move, including staying in the same status → `409 { error: "Can't move a request from X to Y" }` (raw status values), and nothing is written.
- The admin table lives in one module, `utils/requestTransitions.js`. Change it there and in `tests/requestTransitions.test.js`.
- Status update and history row happen in **one database transaction**, with the row locked (`SELECT ... FOR UPDATE`) and the move checked against the locked status. So of two simultaneous changes, the second sees the new status.
- The admin change stamps `updated_at` and the history `created_at` with `clock_timestamp()`, not `now()`: `now()` is the start of the transaction, which is too early for one that waited for the lock.
- Quotes are by email for now: "Quoted" is only a status label; no amount is stored.

**`lastStep`** (in list and detail): the furthest step ever reached according to history. `submitted` 1, `in_review` 2, `quoted` 3, `in_progress` 4, `completed` 5, none (draft) 0.

---

## 3. Endpoints

All under `/api/v1`. All require a token.

### Client (built) — `requireRole('client')`, so an admin gets 403

#### `POST /requests` → `201 { request }`
Body: `{ title, projectType, description, budgetRange, budgetPhp?, targetDeadline?, referenceLinks?, intakeAnswers?, draft? }`
- Any other field → `400 Unknown field: <name>`.
- Text containing a null character or an unpaired surrogate → 400.
- `targetDeadline` is `YYYY-MM-DD`.
- `intakeAnswers` is checked against the intake script: an unknown key or value → 400.
- `budgetRange` may be left out only with `draft: true`.
- With a `project_kind` answer, the server sets `projectType` from the script, replacing the one sent.

`request`: `{ id, title, projectType, description, budgetRange, budgetPhp, targetDeadline, referenceLinks, intakeAnswers, status, createdAt, updatedAt }`

#### `GET /requests?limit=&active=` → `200 { requests }`
- Only the caller's requests, newest update first.
- `limit`: whole number 1–50, default 20, otherwise `400 limit must be a whole number from 1 to 50`.
- `active`: `true` keeps `submitted`, `in_review`, `quoted`, `in_progress`; `false` (default) keeps all.
- Other query parameters are ignored. There is no paging yet.

Each item: `{ id, title, projectType, budgetRange, budgetPhp, targetDeadline, status, createdAt, updatedAt, lastStep }`

#### `GET /requests/:id` → `200 { request }`
- The create fields plus `lastStep` and `history` (oldest first): `{ id, fromStatus, toStatus, note, createdAt }`.
- Someone else's or missing → `404 Request not found`. Not a UUID → 400.

#### `GET /dashboard/summary` → `200 { counts, recentUpdates }`
- Only the caller's data (`client_id` from the token, in the SQL).
- `counts`: `{ active, inReview, completed, total }`.
  - `active`: `submitted`, `in_review`, `quoted`, `in_progress`.
  - `inReview`: `in_review`. `completed`: `completed`.
  - `total`: every request except drafts (so `cancelled` and `declined` count).
- The four counts come from one query using `count(*) FILTER (WHERE ...)`.
- `recentUpdates`: the latest 5 history rows across the caller's requests, newest first (`created_at DESC, id DESC`). Each item: `{ id, requestId, requestTitle, toStatus, note, createdAt }`.
- Draft requests are never counted or listed. History rows with `to_status = 'draft'` are left out too.
- A client with no requests gets zeros and `[]`.
- No query parameters: any one → `400 Unknown query parameter: <name>`.
- `admin_notes` and `created_by` are never selected.

#### `GET /intake/script` → `200 { script, pricing }`
- Client only. Fixed data, no database.
- `script.steps`: the 7 chat steps in order, `{ id, title, questions }`: `build`, `about`, `details`, `features`, `look`, `budget`, `review`. `details` has `groups` instead of `questions` (`website`, `store`, `booking`, `system`, `mobile`, `api`); only one group is asked.
- A question: `id`, `type` (`single`, `multi`, `text`, `urls`, `amount`), `prompt`, `target` (`answer`, `budgetRange`, `budgetAmount`), and its rules (`options`, `maxLength`, `maxItems`, `fields`, `min`, `max`, `when`, `otherAnswer`, `optional`, `requiredInStep`, `requiredAtSubmit`).
- An option: `{ value, label }`, plus where it applies `projectType`, `details` (group to ask), `say` (what Pilandok says) or `showStarterPackage`.
- `script.messages`: `{ afterSubmit, clearDetailsWarning }`.
- `script.requestFields`: options for `projectType` and `budgetRange`, and `budgetAmount: { min, max, onlyWith }`.
- `pricing`: `{ minProjectPrice, starterPackageShowBelow, starterPackage: { price, includes, excludes, clientSupplies } }`.

#### Intake script — `src/intake/intakeSteps.js` (data) and `intakeScript.js` (checks)
The single source of truth for questions, wording, branching and limits; it also holds the project type and budget range lists. To change a question, change `intakeSteps.js` and `tests/intakeScript.test.js`.
- Answers are saved **flat** (`{ "page_count": "4_6" }`); steps only group questions for the chat.
- `project_kind` is what the client tapped. When it is `not_sure`, `project_goal` decides the detail group and `projectType`.
- A detail answer is only allowed when its group is the chosen one.
- `when` rules (`{ key, equals }`, `{ key, includes }`, `{ key, isEmpty }`): `project_goal`, `project_type_other`, `features_other`, `booking_target_other`, `system_manages_other`, `login_who`, `login_roles`, `style` (only without references).
- Text is trimmed, 1 to its max length, stored as plain text. Null characters and unpaired surrogates → 400.
- `multi`: no repeats, not empty, `not_sure` only on its own.
- `references`: at most 3 of `{ url, likes, mode }`, all three required. `url` is `http://` or `https://`, at most 300 chars. **The server never fetches it.**
- Required to submit: `project_kind`, `business_name`, `budgetRange`, the amount when it is `custom`, and both `api_systems` and `api_behavior` on the `api` detail path.
- `optional` and `requiredInStep` only guide the chat; the server demands only `requiredAtSubmit`. A detail question marked `requiredAtSubmit` is demanded only when its group is the chosen one.

#### Pricing — `src/intake/pricing.js`
`MIN_PROJECT_PRICE = 5000` (PHP), `MAX_BUDGET_AMOUNT = 100000000`, `STARTER_PACKAGE_SHOW_BELOW = 25000` and `STARTER_PACKAGE`. The server owns the numbers. There is no estimator, add-on price or payment plan.

#### `PATCH /requests/:id` → `200 { request }` (same shape as `GET /requests/:id`)
Body, at least one of: `{ projectType?, budgetRange?, budgetAmount?, intakeAnswers? }`. Any other field → 400.
- Drafts only, otherwise 409. Someone else's or missing → 404.
- `intakeAnswers` is merged into the saved answers key by key; `null` removes a key. The merged result is checked, so removing `login` from `features` needs `login_who: null` and `login_roles: null` in the same call.
- When `project_kind` or `project_goal` changes the detail group, the server removes the old group's saved answers in the same transaction. Every other rule still gives a 400, so send those keys as `null`.
- With a `project_kind` answer, `projectType` comes from the script, whatever the body says.
- The row is locked (`SELECT ... FOR UPDATE`) inside one transaction.
- `title` and `description` cannot be changed here.

##### Budget amount
- `budgetAmount`: whole number from 5,000 to 100,000,000, saved in `budget_php` and returned as `budgetPhp`.
- Only allowed when the range is `custom`. Sending `budgetRange: "custom"` requires it in the same call.
- Changing `budgetRange` to anything else clears `budget_php`.
- `budgetAmount: null` clears `budget_php` (not together with `budgetRange: "custom"`). A `custom` draft without an amount cannot be submitted.
- `budgetRange: null` → 400.

#### `POST /requests/:id/submit` → `200 { request }`
- Drafts only; a repeat → 409. Someone else's or missing → 404.
- Needs `project_kind`, `business_name` and `budgetRange` (plus `api_systems` and `api_behavior` on the `api` path); a `custom` budget needs an amount from 5,000 to 100,000,000. (`projectType` can never be empty.)
- Status change and history row in one transaction, with the row locked.

### Client (planned)
| Method | Path | Notes |
|---|---|---|
| PATCH | `/requests/:id/cancel` | Own request, only from `submitted` / `in_review`, else 409. |
| GET | `/requests?status=draft` | Explicit draft list. Waits for `fix/client-list-hide-drafts`. |

### Admin (built) — `requireRole('admin')`, so a client gets 403

No token → 401. Drafts are invisible to every admin endpoint (404). `:id` not a UUID → 400. Missing → `404 Request not found`.

#### `GET /admin/requests?status=&search=&sort=&page=&pageSize=` → `200 { items, page, pageSize, total }`
- All requests except drafts.
- `status`: one value or a comma list. `draft` or an unknown value → 400.
- `search`: matches title or client name, ignoring case. Trimmed, at most 100 chars. `%`, `_` and `\` are ordinary characters.
- `sort`: `newest` (default: `updated_at DESC, id DESC`) or `oldest` (`updated_at ASC, id ASC`). `id` breaks ties so pages never repeat or skip rows.
- `page`: 1–10,000, default 1. `pageSize`: 1–50, default 20.
- An unknown or repeated query parameter → 400.
- `total` counts all matches, also when the page is empty.

Each item: `{ id, title, projectType, budgetRange, budgetPhp, status, createdAt, updatedAt, client: { id, name, email } }`

#### `GET /admin/requests/:id` → `200 { request }`
- The client create fields (including `targetDeadline`) plus `lastStep`, `adminNotes`, `client: { id, name, email, mobileNumber }` and `history`.
- `history`, oldest first: `{ id, fromStatus, toStatus, note, createdAt, createdBy: { id, name } }`.

#### `PATCH /admin/requests/:id/status` → `200 { request }` (same shape as detail)
Body: `{ status, note? }`. See §2.
- `note`: at most 1,000 chars, trimmed, blank means none. **The client can read it.**
- A `status` that is not a status at all → 400. A real status that is not an allowed move → 409.
- The history author is the admin in the token. Any other field → `400 Unknown field: <name>`.

#### `PATCH /admin/requests/:id/notes` → `200 { request }` (same shape as detail)
Body: `{ adminNotes }`, text of at most 5,000 chars, trimmed. `""` clears the notes; `null` or a missing value → 400.
- Writes no history and leaves `status` and `updated_at` unchanged. Never returned to clients.

Text containing a null character or an unpaired surrogate (`note`, `adminNotes`, `search`) → 400.

### Admin (planned)
| Method | Path | Notes |
|---|---|---|
| GET | `/admin/dashboard/summary` | Counts by status, `newCount`, `dueThisWeek`. |
| GET | `/admin/activity?limit=` | Latest history rows across all requests. |

### Responses
- camelCase JSON.
- Client queries use column lists **without `admin_notes`** (same idea as `SAFE_COLUMNS` for passwords).
- Errors: `{ error }` with 400 (validation), 401, 403 (wrong role), 404 (not found / not yours), 409 (invalid transition), 413 (body too large).

---

## 4. Code layout

```
backend/src/
├── config/db.js                  pool, query(), withTransaction()
├── db/migrations/                1795855247441_create-requests.js (both tables)
├── intake/intakeSteps.js           questions, wording, branching
├── intake/intakeScript.js          answer checks
├── intake/pricing.js               price floor and starter package
├── controllers/intake.controller.js
├── routes/intake.routes.js         mounted at /intake in routes/index.js
├── utils/text.js                   shared text checks
├── errors/                          ForbiddenError, ConflictError, NotFoundError, ValidationError
├── utils/requestTransitions.js      statuses and the admin transition table
├── middlewares/auth.middleware.js   requireAuth, requireRole
├── validations/request.validation.js
├── repositories/request.repository.js   all SQL for both tables
├── services/request.service.js
├── controllers/request.controller.js
├── routes/request.routes.js         mounted at /requests in routes/index.js
│   admin side:
├── validations/adminRequest.validation.js
├── repositories/adminRequest.repository.js   admin SQL; the only code that touches admin_notes
├── services/adminRequest.service.js
├── controllers/adminRequest.controller.js
├── routes/adminRequest.routes.js    mounted at /admin/requests in routes/index.js
│   client dashboard:
├── validations/dashboard.validation.js
├── repositories/dashboard.repository.js      read-only report queries
├── services/dashboard.service.js
├── controllers/dashboard.controller.js
└── routes/dashboard.routes.js        mounted at /dashboard in routes/index.js
```

**Exception to "each feature owns its tables":** `dashboard.repository.js` reads `requests` and `request_status_history` directly, as `adminRequest.repository.js` already does. It is a read-only report and must stay that way: writes to these tables belong to the request repositories.

### `requireAuth` and `requireRole(role)`
- `requireAuth` sets `req.user = { id, role }` from the token.
- `requireRole` runs after it and compares the role **from the token**; it does not query the database.
- So a role change takes effect at the next login. With `JWT_EXPIRES_IN=1h`, a demoted admin keeps access for at most 1 hour.
- Tokens issued before roles were added have no role and get 403 until the user logs in again.
- Wrong or missing role → `403 { error: "Forbidden" }`. Not logged in → 401.

### `withTransaction(work)`
`BEGIN`, run `work(client)`, `COMMIT`. Any error → `ROLLBACK`. The connection is released either way. Queries inside must use the given client.

---

## 5. Security rules

- Ownership is enforced **in SQL**: `WHERE id = $1 AND client_id = $2`. Never fetch then compare in JS.
- Another client's request → **404**, not 403 (don't reveal it exists).
- `:id` validated as a UUID → 400 instead of a database error.
- All queries parameterized. Admin `search` uses `ILIKE $n` with escaped `%`, `_` and `\`. `ORDER BY` text comes from a fixed list, never from the request.
- `admin_notes` never in any client response (tested).
- Register ignores `role` in the body; every new account is a `client`.
- Planned: rate limit `POST /requests` with the `express-rate-limit` work.
- Request body size stays limited (existing `express.json()` default).

---

## 6. Tests (Jest + supertest, `codehaus_test` database)

Built:
- `requests.test.js`: create, validation, list, `lastStep`, detail, ownership, roles, no `admin_notes`.
- `requests.enums.test.js`: every project type and budget range accepted; unknown rejected.
- `request.validation.test.js`: limit, cleaned body, refused text, UUID (no database).
- `request.service.test.js`: a failed history insert saves nothing (create and submit); the connection is released; update and submit wait for a locked row.
- `intakeScript.test.js`: every key and value, limits, multi and login rules, reference urls (no database).
- `intake.test.js`: script endpoint roles, request fields, starter package.
- `requests.intake.test.js`: draft save and submit, merge, ownership, 409, budget amount, no `admin_notes`.
- `auth.middleware.test.js`, `auth.login.test.js`: role in the token and `requireRole`.
- `dashboard.test.js`: 401 / 403, unknown query parameter, counts, drafts, ownership, empty account, latest 5 with order and tie-break, no `admin_notes` or `created_by`.

- `requestTransitions.test.js`: every pair of statuses, allowed or blocked (no database).
- `adminRequest.validation.test.js`: list query, status body, notes body (no database).
- `adminRequests.test.js`: 401 / 403, list filter, search, sort, ties and paging, detail, every allowed move, blocked moves write nothing, simultaneous changes, notes, no `adminNotes` for clients.

---

## 7. Build order

1. **Done:** schema, `requireRole`, client create, list, detail.
2. **Done:** admin list, detail, status change, notes.
3. **Done:** client dashboard summary.
4. **Done:** guided intake backend (script, save draft, submit).
5. Client cancel.
6. Admin dashboard summary and admin activity.
7. Frontend (see `dashboard-design.md` §9).

## 8. Open decisions

None for the built endpoints.

## 9. Follow-ups

- **Auth validation accepts the null character and unpaired surrogates** in text fields. A null character cannot be stored by Postgres, so it should be a 400. Request validation already rejects both; fix `validations/auth.validation.js` in its own branch.
- **`dashboard-design.md` §8** asks for new requests with `limit=5`. The admin list uses `pageSize=5` (`limit` is a 400).
