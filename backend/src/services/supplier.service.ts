import prisma from "../config/prisma";
import {
  CreateSupplierInput,
  UpdateSupplierInput,
} from "../schemas/supplier.schema";
import {
  enqueueAuditOutbox,
  type AuditOutboxEvent,
} from "./audit-outbox.service";

// CREATE SUPPLIER
export const createSupplier = async (
  data: CreateSupplierInput,
  corporationId: string,
  auditEvent: AuditOutboxEvent,
) => {
  return prisma.$transaction(async (tx) => {
    const supplier = await tx.supplier.create({
      data: {
        name: data.name,
        corporationId,

        ...(data.contactPerson !== undefined && {
          contactPerson: data.contactPerson,
        }),
        ...(data.email !== undefined && { email: data.email }),
        ...(data.phone !== undefined && { phone: data.phone }),
        ...(data.address !== undefined && { address: data.address }),
        ...(data.taxNumber !== undefined && { taxNumber: data.taxNumber }),
        ...(data.licenseNumber !== undefined && {
          licenseNumber: data.licenseNumber,
        }),
        ...(data.paymentTerms !== undefined && {
          paymentTerms: data.paymentTerms,
        }),
        ...(data.notes !== undefined && { notes: data.notes }),
        ...(data.isActive !== undefined && { isActive: data.isActive }),
      },
      include: {
        _count: {
          select: {
            purchases: true,
          },
        },
      },
    });

    await enqueueAuditOutbox(auditEvent, tx, supplier.id);

    return supplier;
  });
};

// GET ALL SUPPLIERS
export const getAllSuppliers = async (corporationId: string) => {
  return await prisma.supplier.findMany({
    where: {
      corporationId,
    },
    include: {
      _count: {
        select: {
          purchases: true,
        },
      },
    },
    orderBy: {
      name: "desc",
    },
  });
};

// GET SUPPLIER BY ID
export const getSupplierById = async (id: string, corporationId: string) => {
  return await prisma.supplier.findFirst({
    where: {
      id,
      corporationId,
    },
    include: {
      _count: {
        select: {
          purchases: true,
        },
      },
    },
  });
};

// UPDATE SUPPLIER
export const updateSupplier = async (
  id: string,
  data: UpdateSupplierInput,
  corporationId: string,
  auditEvent: AuditOutboxEvent,
) => {
  return prisma.$transaction(async (tx) => {
    const existingSupplier = await tx.supplier.findFirst({
      where: {
        id,
        corporationId,
      },
    });

    if (!existingSupplier) {
      return null;
    }

    const updatedSupplier = await tx.supplier.update({
      where: {
        id_corporationId: {
          id,
          corporationId,
        },
      },
      data: {
        ...(data.name !== undefined && { name: data.name }),
        ...(data.contactPerson !== undefined && {
          contactPerson: data.contactPerson,
        }),
        ...(data.email !== undefined && { email: data.email }),
        ...(data.phone !== undefined && { phone: data.phone }),
        ...(data.address !== undefined && { address: data.address }),
        ...(data.taxNumber !== undefined && { taxNumber: data.taxNumber }),
        ...(data.licenseNumber !== undefined && {
          licenseNumber: data.licenseNumber,
        }),
        ...(data.paymentTerms !== undefined && {
          paymentTerms: data.paymentTerms,
        }),
        ...(data.notes !== undefined && { notes: data.notes }),
        ...(data.isActive !== undefined && { isActive: data.isActive }),
      },
      include: {
        _count: {
          select: {
            purchases: true,
          },
        },
      },
    });

    await enqueueAuditOutbox(auditEvent, tx, updatedSupplier.id);

    return updatedSupplier;
  });
};

//  update supplier(sofft delete)
export const deleteSupplier = async (
  id: string,
  corporationId: string,
  auditEvent: AuditOutboxEvent,
) => {
  return prisma.$transaction(async (tx) => {
    const existingSupplier = await tx.supplier.findFirst({
      where: {
        id,
        corporationId,
      },
    });

    if (!existingSupplier) {
      return null;
    }

    const deactivatedSupplier = await tx.supplier.update({
      where: {
        id_corporationId: {
          id,
          corporationId,
        },
      },
      data: {
        isActive: false,
      },
    });

    await enqueueAuditOutbox(auditEvent, tx, deactivatedSupplier.id);

    return deactivatedSupplier;
  });
};
