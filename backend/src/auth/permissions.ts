import { createAccessControl } from "better-auth/plugins/access";
import { defaultStatements } from "better-auth/plugins/organization/access";

// Built-in Better Auth permissions + pharmacy permissions
const statement = {
  ...defaultStatements,

  medicine: ["create", "read", "update", "delete"],
  inventory: ["read", "update", "adjust"],
  purchase: ["create", "read", "update", "receive"],
  sale: ["create", "read", "update", "cancel"],
  prescription: ["create", "read", "update", "approve"],
  supplier: ["create", "read", "update", "delete"],
  branch: ["create", "read", "update", "delete"],
  report: ["read"],
  user: ["create", "read", "update", "delete"],
  role: ["create", "read", "update", "delete"],
} as const;

export const ac = createAccessControl(statement);

export const pharmacyRoles = {
  HQ_ADMIN: ac.newRole({
    // Organization management
    organization: ["update"],
    member: ["create", "update", "delete"],
    invitation: ["create", "cancel"],

    // Pharmacy management
    medicine: ["create", "read", "update", "delete"],
    inventory: ["read", "update", "adjust"],
    purchase: ["create", "read", "update", "receive"],
    sale: ["create", "read", "update", "cancel"],
    prescription: ["create", "read", "update", "approve"],
    supplier: ["create", "read", "update", "delete"],
    branch: ["create", "read", "update", "delete"],
    report: ["read"],
    user: ["create", "read", "update", "delete"],
    role: ["create", "read", "update", "delete"],
  }),

  BRANCH_MANAGER: ac.newRole({
    medicine: ["read"],
    inventory: ["read", "update", "adjust"],
    purchase: ["create", "read", "update", "receive"],
    sale: ["read"],
    prescription: ["read"],
    supplier: ["read"],
    branch: ["read", "update"],
    report: ["read"],
    user: ["read"],
    role: ["read"],
  }),

  PHARMACIST: ac.newRole({
    medicine: ["read"],
    inventory: ["read"],
    sale: ["create", "read"],
    prescription: ["create", "read", "update", "approve"],
    supplier: ["read"],
  }),

  CASHIER: ac.newRole({
    medicine: ["read"],
    inventory: ["read"],
    sale: ["create", "read"],
  }),

  INVENTORY_MANAGER: ac.newRole({
    medicine: ["read"],
    inventory: ["read", "update", "adjust"],
    purchase: ["create", "read", "update", "receive"],
    supplier: ["create", "read", "update"],
  }),
};

// import { createAccessControl } from "better-auth/plugins/access";

// const statement = {
//   medicine: ["create", "read", "update", "delete"],
//   inventory: ["read", "update", "adjust"],
//   purchase: ["create", "read", "update", "receive"],
//   sale: ["create", "read", "update", "cancel"],
//   prescription: ["create", "read", "update", "approve"],
//   supplier: ["create", "read", "update", "delete"],
//   branch: ["create", "read", "update", "delete"],
//   report: ["read"],
//   user: ["create", "read", "update", "delete"],
//   role: ["create", "read", "update", "delete"],
// } as const;

// export const ac = createAccessControl(statement);

// export const pharmacyRoles = {
//   HQ_ADMIN: ac.newRole({
//     medicine: ["create", "read", "update", "delete"],
//     inventory: ["read", "update", "adjust"],
//     purchase: ["create", "read", "update", "receive"],
//     sale: ["create", "read", "update", "cancel"],
//     prescription: ["create", "read", "update", "approve"],
//     supplier: ["create", "read", "update", "delete"],
//     branch: ["create", "read", "update", "delete"],
//     report: ["read"],
//     user: ["create", "read", "update", "delete"],
//     role: ["create", "read", "update", "delete"],
//   }),

//   BRANCH_MANAGER: ac.newRole({
//     medicine: ["read"],
//     inventory: ["read", "update", "adjust"],
//     purchase: ["create", "read", "update", "receive"],
//     sale: ["read"],
//     prescription: ["read"],
//     supplier: ["read"],
//     branch: ["read", "update"],
//     report: ["read"],
//     user: ["read"],
//     role: ["read"],
//   }),

//   PHARMACIST: ac.newRole({
//     medicine: ["read"],
//     inventory: ["read"],
//     sale: ["create", "read"],
//     prescription: ["create", "read", "update", "approve"],
//     supplier: ["read"],
//   }),

//   CASHIER: ac.newRole({
//     medicine: ["read"],
//     inventory: ["read"],
//     sale: ["create", "read"],
//   }),

//   INVENTORY_MANAGER: ac.newRole({
//     medicine: ["read"],
//     inventory: ["read", "update", "adjust"],
//     purchase: ["create", "read", "update", "receive"],
//     supplier: ["create", "read", "update"],
//   }),
// };
