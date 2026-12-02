import type { Prisma } from "@prisma/client";
import prisma from "../config/prisma";
import {
  CreateMedicineInput,
  UpdateMedicineInput,
} from "../schemas/medicine.schema";
import {
  enqueueAuditOutbox,
  type AuditOutboxEvent,
} from "./audit-outbox.service";

// Helper: verify category belongs to the corporation
const validateCategory = async (
  db: Pick<Prisma.TransactionClient, "medicineCategory">,
  categoryId: string,
  corporationId: string,
) => {
  const category = await db.medicineCategory.findFirst({
    where: {
      id: categoryId,
      corporationId,
    },
  });

  if (!category) {
    throw new Error("Medicine category not found in your corporation");
  }
};

// Helper: verify tax rate belongs to the corporation
const validateTaxRate = async (
  db: Pick<Prisma.TransactionClient, "taxRate">,
  taxRateId: string,
  corporationId: string,
) => {
  const taxRate = await db.taxRate.findFirst({
    where: {
      id: taxRateId,
      corporationId,
    },
  });

  if (!taxRate) {
    throw new Error("Tax rate not found in your corporation");
  }
};

// CREATE MEDICINE
export const createMedicine = async (
  data: CreateMedicineInput,
  corporationId: string,
  auditEvent: AuditOutboxEvent,
) => {
  return prisma.$transaction(async (tx) => {
    await validateCategory(tx, data.categoryId, corporationId);

    if (data.taxRateId) {
      await validateTaxRate(tx, data.taxRateId, corporationId);
    }

    const medicine = await tx.medicine.create({
      data: {
        sku: data.sku,
        genericName: data.genericName,
        brandName: data.brandName,
        strength: data.strength,
        dosageForm: data.dosageForm,
        price: data.price,

        corporationId,
        categoryId: data.categoryId,

        ...(data.barcode !== undefined && {
          barcode: data.barcode,
        }),

        ...(data.manufacturer !== undefined && {
          manufacturer: data.manufacturer,
        }),
        ...(data.description !== undefined && {
          description: data.description,
        }),
        ...(data.costPrice !== undefined && {
          costPrice: data.costPrice,
        }),
        ...(data.packSize !== undefined && {
          packSize: data.packSize,
        }),
        ...(data.storageConditions !== undefined && {
          storageConditions: data.storageConditions,
        }),
        ...(data.prescriptionRequired !== undefined && {
          prescriptionRequired: data.prescriptionRequired,
        }),
        ...(data.isActive !== undefined && {
          isActive: data.isActive,
        }),
        ...(data.taxRateId !== undefined && {
          taxRateId: data.taxRateId,
        }),
      },
      include: {
        category: true,
        taxRate: true,
      },
    });

    await enqueueAuditOutbox(auditEvent, tx, medicine.id);

    return medicine;
  });
};

// GET ALL MEDICINES
export const getAllMedicines = async (corporationId: string) => {
  return await prisma.medicine.findMany({
    where: {
      corporationId,
    },
    include: {
      category: true,
      taxRate: true,
    },
    orderBy: {
      createdAt: "desc",
    },
  });
};

// GET MEDICINE BY ID
export const getMedicineById = async (id: string, corporationId: string) => {
  return await prisma.medicine.findFirst({
    where: {
      id,
      corporationId,
    },
    include: {
      category: true,
      taxRate: true,
    },
  });
};

// UPDATE MEDICINE
export const updateMedicine = async (
  id: string,
  data: UpdateMedicineInput,
  corporationId: string,
  auditEvent: AuditOutboxEvent,
) => {
  return prisma.$transaction(async (tx) => {
    const existingMedicine = await tx.medicine.findFirst({
      where: {
        id,
        corporationId,
      },
    });

    if (!existingMedicine) {
      throw new Error("Medicine not found in your corporation");
    }

    if (data.categoryId !== undefined) {
      await validateCategory(tx, data.categoryId, corporationId);
    }

    if (data.taxRateId) {
      await validateTaxRate(tx, data.taxRateId, corporationId);
    }

    const result = await tx.medicine.updateMany({
      where: {
        id,
        corporationId,
      },
      data: {
        ...(data.sku !== undefined && {
          sku: data.sku,
        }),
        ...(data.barcode !== undefined && {
          barcode: data.barcode,
        }),
        ...(data.genericName !== undefined && {
          genericName: data.genericName,
        }),
        ...(data.brandName !== undefined && {
          brandName: data.brandName,
        }),
        ...(data.strength !== undefined && {
          strength: data.strength,
        }),
        ...(data.dosageForm !== undefined && {
          dosageForm: data.dosageForm,
        }),
        ...(data.manufacturer !== undefined && {
          manufacturer: data.manufacturer,
        }),
        ...(data.description !== undefined && {
          description: data.description,
        }),
        ...(data.price !== undefined && {
          price: data.price,
        }),
        ...(data.costPrice !== undefined && {
          costPrice: data.costPrice,
        }),
        ...(data.packSize !== undefined && {
          packSize: data.packSize,
        }),
        ...(data.storageConditions !== undefined && {
          storageConditions: data.storageConditions,
        }),
        ...(data.prescriptionRequired !== undefined && {
          prescriptionRequired: data.prescriptionRequired,
        }),
        ...(data.isActive !== undefined && {
          isActive: data.isActive,
        }),
        ...(data.categoryId !== undefined && {
          categoryId: data.categoryId,
        }),
        ...(data.taxRateId !== undefined && {
          taxRateId: data.taxRateId,
        }),
      },
    });

    if (result.count === 0) {
      throw new Error("Medicine not found in your corporation");
    }

    const updatedMedicine = await tx.medicine.findFirstOrThrow({
      where: { id, corporationId },
      include: {
        category: true,
        taxRate: true,
      },
    });

    await enqueueAuditOutbox(auditEvent, tx, updatedMedicine.id);

    return updatedMedicine;
  });
};

// DELETE MEDICINE
export const deleteMedicine = async (
  id: string,
  corporationId: string,
  auditEvent: AuditOutboxEvent,
) => {
  return prisma.$transaction(async (tx) => {
    const result = await tx.medicine.updateMany({
      where: {
        id,
        corporationId,
      },
      data: {
        isActive: false,
      },
    });

    if (result.count === 0) {
      throw new Error("Medicine not found in your corporation");
    }

    const deletedMedicine = await tx.medicine.findFirstOrThrow({
      where: {
        id,
        corporationId,
      },
    });

    await enqueueAuditOutbox(auditEvent, tx, deletedMedicine.id);

    return deletedMedicine;
  });
};
