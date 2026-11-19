import { Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import prisma from "../config/prisma";

import type {
  CreateCashRegisterInput,
  UpdateCashRegisterInput,
  OpenCashSessionInput,
  CashMovementInput,
  CloseCashSessionInput,
} from "../schemas/cash-register.schema";

type BranchScope = string | undefined;

const registerWhere = (corporationId: string, branchId?: string) => ({
  branch: {
    corporationId,
    ...(branchId ? { id: branchId } : {}),
  },
});

// Validate register belongs to this organization and permitted branch.
const findAccessibleRegister = async (
  registerId: string,
  corporationId: string,
  branchId?: string,
) => {
  const register = await prisma.cashRegister.findFirst({
    where: {
      id: registerId,
      ...registerWhere(corporationId, branchId),
    },
    include: { branch: true },
  });

  if (!register) throw new Error("Cash register not found.");

  return register;
};

const findAccessibleSession = async (
  tx: Prisma.TransactionClient,
  sessionId: string,
  corporationId: string,
  branchId?: string,
) => {
  const session = await tx.cashSession.findFirst({
    where: {
      id: sessionId,
      register: registerWhere(corporationId, branchId),
    },
    include: {
      register: { include: { branch: true } },
      movements: true,
    },
  });

  if (!session) throw new Error("Cash session not found.");

  return session;
};

// ---------------------------------------------------------------------
// CASH REGISTERS
// ---------------------------------------------------------------------

export const createCashRegister = async (
  data: CreateCashRegisterInput,
  corporationId: string,
  branchId: string,
) => {
  const branch = await prisma.branch.findFirst({
    where: {
      id: branchId,
      corporationId,
      isActive: true,
    },
  });

  if (!branch) throw new Error("Branch not found or inactive.");

  return prisma.cashRegister.create({
    data: {
      name: data.name,
      code: data.code,
      branchId,
    },
    include: { branch: true },
  });
};

export const getCashRegisters = async (
  corporationId: string,
  branchId?: BranchScope,
) => {
  return prisma.cashRegister.findMany({
    where: registerWhere(corporationId, branchId),
    include: { branch: true },
    orderBy: { createdAt: "desc" },
  });
};

export const getCashRegisterById = async (
  registerId: string,
  corporationId: string,
  branchId?: string,
) => {
  return findAccessibleRegister(registerId, corporationId, branchId);
};

export const updateCashRegister = async (
  registerId: string,
  data: UpdateCashRegisterInput,
  corporationId: string,
  branchId?: string,
) => {
  const register = await findAccessibleRegister(
    registerId,
    corporationId,
    branchId,
  );

  if (data.isActive === false) {
    const openSession = await prisma.cashSession.findFirst({
      where: {
        registerId,
        status: "OPEN",
      },
    });

    if (openSession) {
      throw new Error(
        "Close the active cash session before deactivating this register.",
      );
    }
  }

  return prisma.cashRegister.update({
    where: { id: register.id },
    data: {
      ...(data.name !== undefined && { name: data.name }),
      ...(data.code !== undefined && { code: data.code }),
      ...(data.isActive !== undefined && { isActive: data.isActive }),
    },
    include: { branch: true },
  });
};

// ---------------------------------------------------------------------
// CASH SESSIONS
// ---------------------------------------------------------------------

export const openCashSession = async (
  registerId: string,
  data: OpenCashSessionInput,
  corporationId: string,
  userId: string,
  branchId?: string,
) => {
  return prisma.$transaction(
    async (tx) => {
      const register = await tx.cashRegister.findFirst({
        where: {
          id: registerId,
          isActive: true,
          ...registerWhere(corporationId, branchId),
        },
      });

      if (!register) {
        throw new Error("Cash register not found or inactive.");
      }

      const existingSession = await tx.cashSession.findFirst({
        where: {
          registerId,
          status: "OPEN",
        },
      });

      if (existingSession) {
        throw new Error("This cash register already has an open session.");
      }

      return tx.cashSession.create({
        data: {
          sessionNumber: `CS-${Date.now()}-${randomUUID()
            .slice(0, 8)
            .toUpperCase()}`,
          openingBalance: new Prisma.Decimal(String(data.openingBalance)),
          notes: data.notes ?? null,
          registerId,
          openedById: userId,
        },
        include: {
          register: { include: { branch: true } },
          openedBy: {
            select: { id: true, name: true, email: true },
          },
        },
      });
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    },
  );
};

export const getCashSessions = async (
  corporationId: string,
  branchId?: string,
  registerId?: string,
) => {
  return prisma.cashSession.findMany({
    where: {
      ...(registerId ? { registerId } : {}),
      register: registerWhere(corporationId, branchId),
    },
    include: {
      register: { include: { branch: true } },
      openedBy: {
        select: { id: true, name: true, email: true },
      },
      closedBy: {
        select: { id: true, name: true, email: true },
      },
    },
    orderBy: { openedAt: "desc" },
  });
};

export const getCashSessionById = async (
  sessionId: string,
  corporationId: string,
  branchId?: string,
) => {
  const session = await prisma.cashSession.findFirst({
    where: {
      id: sessionId,
      register: registerWhere(corporationId, branchId),
    },
    include: {
      register: { include: { branch: true } },
      openedBy: {
        select: { id: true, name: true, email: true },
      },
      closedBy: {
        select: { id: true, name: true, email: true },
      },
      movements: {
        orderBy: { createdAt: "desc" },
      },
      payments: {
        include: {
          sale: {
            select: {
              id: true,
              saleNumber: true,
              totalAmount: true,
            },
          },
        },
        orderBy: { paidAt: "desc" },
      },
    },
  });

  if (!session) throw new Error("Cash session not found.");

  return session;
};

// ---------------------------------------------------------------------
// CASH MOVEMENTS
// ---------------------------------------------------------------------

export const createCashMovement = async (
  sessionId: string,
  data: CashMovementInput,
  corporationId: string,
  branchId?: string,
) => {
  if (
    (data.type === "CASH_IN" || data.type === "CASH_OUT") &&
    data.amount <= 0
  ) {
    throw new Error("Cash in and cash out amounts must be positive.");
  }

  return prisma.$transaction(async (tx) => {
    const session = await findAccessibleSession(
      tx,
      sessionId,
      corporationId,
      branchId,
    );

    if (session.status !== "OPEN") {
      throw new Error("Cannot add movements to a closed cash session.");
    }

    return tx.cashMovement.create({
      data: {
        type: data.type,
        amount: new Prisma.Decimal(String(data.amount)),
        description: data.description ?? null,
        reference: data.reference ?? null,
        sessionId,
      },
    });
  });
};

// ---------------------------------------------------------------------
// CASH SESSION CLOSING AND RECONCILIATION
// ---------------------------------------------------------------------

export const closeCashSession = async (
  sessionId: string,
  data: CloseCashSessionInput,
  corporationId: string,
  userId: string,
  branchId?: string,
) => {
  return prisma.$transaction(
    async (tx) => {
      const session = await findAccessibleSession(
        tx,
        sessionId,
        corporationId,
        branchId,
      );

      if (session.status !== "OPEN") {
        throw new Error("This cash session is already closed.");
      }

      // Opening balance is the starting cash amount.
      let expected = new Prisma.Decimal(session.openingBalance.toString());

      // Include both manual movements and cash payments from sales.
      for (const movement of session.movements) {
        const amount = new Prisma.Decimal(movement.amount.toString());

        switch (movement.type) {
          case "CASH_IN":
          case "SALE":
            expected = expected.add(amount);
            break;

          case "CASH_OUT":
          case "REFUND":
            expected = expected.sub(amount);
            break;

          case "ADJUSTMENT":
            // Positive adjustment adds cash; negative adjustment removes it.
            expected = expected.add(amount);
            break;
        }
      }

      const actual = new Prisma.Decimal(String(data.actualClosing));

      const difference = actual.sub(expected);

      return tx.cashSession.update({
        where: { id: sessionId },
        data: {
          status: "CLOSED",
          expectedClosing: expected,
          actualClosing: actual,
          difference,
          closedAt: new Date(),
          closedById: userId,
          ...(data.notes !== undefined ? { notes: data.notes } : {}),
        },
        include: {
          register: { include: { branch: true } },
          openedBy: {
            select: { id: true, name: true, email: true },
          },
          closedBy: {
            select: { id: true, name: true, email: true },
          },
        },
      });
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    },
  );
};
