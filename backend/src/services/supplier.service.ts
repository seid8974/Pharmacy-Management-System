import prisma from "../config/prisma";
import {
  CreateSupplierInput,
  UpdateSupplierInput,
} from "../schemas/supplier.schema";

// CREATE SUPPLIER
export const createSupplier = async (
  data: CreateSupplierInput,
  corporationId: string,
) => {
  return await prisma.supplier.create({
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
) => {
  const existingSupplier = await prisma.supplier.findFirst({
    where: {
      id,
      corporationId,
    },
  });

  if (!existingSupplier) {
    return null;
  }

  return await prisma.supplier.update({
    where: {
      id,
      corporationId,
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
};

//  update supplier(sofft delete)
export const deleteSupplier = async (id: string, corporationId: string) => {
  const existingSupplier = await prisma.supplier.findFirst({
    where: {
      id,
      corporationId,
    },
  });

  if (!existingSupplier) {
    return null;
  }

  return await prisma.supplier.update({
    where: {
      id,
    },
    data: {
      isActive: false,
    },
  });
};
