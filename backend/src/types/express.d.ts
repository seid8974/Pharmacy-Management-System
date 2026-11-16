import type { auth } from "../lib/auth";

declare global {
  namespace Express {
    interface Request {
      authSession?: typeof auth.$Infer.Session;
      organizationId?: string;
      memberBranchId?: string | null;
    }
  }
}

export {};
