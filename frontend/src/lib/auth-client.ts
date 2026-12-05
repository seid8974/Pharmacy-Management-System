import { createAuthClient } from 'better-auth/react'
import { organizationClient } from 'better-auth/client/plugins'

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:5000'

export const authClient = createAuthClient({
  baseURL: apiBaseUrl,
  fetchOptions: { credentials: 'include' },
  plugins: [
    organizationClient({
      schema: {
        member: {
          additionalFields: {
            branchId: { type: 'string', required: false, input: false },
          },
        },
      },
      dynamicAccessControl: { enabled: true },
    }),
  ],
})
