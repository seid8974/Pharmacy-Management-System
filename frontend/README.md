# Pharmacy Management Suite

Frontend foundation for a multi-organization, multi-branch pharmacy system.

## Run locally

```sh
npm install
Copy-Item .env.example .env.local
npm run dev
```

Set `VITE_API_BASE_URL` to the existing backend origin. Both API and Better Auth clients use cookie credentials. Backend configuration currently uses one `BASE_URL` for Express CORS origin, Better Auth `baseURL`, and Better Auth `trustedOrigins`. A split frontend/API deployment needs a frontend origin allowed by CORS and an auth API origin for Better Auth; this shared backend setting is a configuration constraint to verify, and this frontend does not alter it.

## Organization and branch context

- Better Auth session state protects application routes. Email sign-in and sign-out use the existing Better Auth client API. Authentication has not been end-to-end verified against a running backend account in this milestone.
- Organization choices come from Better Auth's authenticated `useListOrganizations()` API. The active organization is changed with `organization.setActive()` using an ID from that list; the server validates membership.
- Branch options come from the existing credentialed `GET /api/branches` endpoint, which derives organization scope from the active session. The backend currently permits HQ Administrators and Branch Managers to call it; Managers receive only their assigned branch. For other roles, the frontend reads the active membership's `branchId` and displays generic assigned-branch context because the branch-list endpoint is denied to them.
- “All branches” is offered only when the server returns more than one accessible branch. This matches the backend report behavior, where only HQ Administrators can aggregate across multiple branches. Backend authorization remains authoritative.
- Branch selection is in-memory UI context. Feature modules should pass the selected `branchId` only to verified endpoints that accept it. The current dashboard remains static demo content; organization and branch selection do not filter its values.

## Known integration limits

- The backend has no branch-name read capability for Pharmacists or Cashiers: `/api/branches` returns 403 for them. Better Auth's active-member response includes the configured membership `branchId`, so the UI can identify an assigned branch but cannot resolve its display name.
- The dashboard report endpoint accepts an optional `branchId` and the backend scopes/validates it, but the dashboard is not connected to that report API in this milestone.
- The backend uses `BASE_URL` for both CORS origin and Better Auth base URL. Confirm that deployment configuration permits the frontend origin and resolves the auth endpoint correctly; this frontend cannot correct that backend configuration constraint.

## Other frontend structure

- `src/components/`: responsive application shell, organization-context provider, theme provider, and reusable UI primitives.
- `src/lib/auth-client.ts`: Better Auth React and organization-plugin client.
- `src/lib/api-client.ts`: typed credentialed fetch helper and normalized API error.
- `src/pages/`: labeled demo dashboard and prepared module landing pages.
- `components.json`: shadcn/ui configuration; Tailwind CSS v4 is wired through the Vite plugin.

Theme preference is stored in local storage; authentication tokens and session data are not. The pharmacy module routes remain placeholders.

## Checks

```sh
npm run lint
npm run build
npm audit
```
