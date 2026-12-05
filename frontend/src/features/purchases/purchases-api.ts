import { ApiError, apiRequest } from '../../lib/api-client'
import type { Medicine } from '../catalog/catalog-api'

export type Supplier = {
  id: string
  name: string
  contactPerson: string | null
  email: string | null
  phone: string | null
  address: string | null
  taxNumber: string | null
  licenseNumber: string | null
  paymentTerms: string | null
  notes: string | null
  isActive: boolean
  createdAt: string
  updatedAt: string
  _count?: { purchases: number }
}

export type PurchaseStatus = 'DRAFT' | 'ORDERED' | 'PARTIALLY_RECEIVED' | 'RECEIVED' | 'CANCELLED'
export type PurchasePaymentMethod = 'CASH' | 'BANK_TRANSFER' | 'CARD' | 'MOBILE_MONEY' | 'OTHER'
export type PurchasePayment = {
  id: string
  amount: number | string
  method: PurchasePaymentMethod
  reference: string | null
  notes: string | null
  paidAt: string
  createdAt: string
}
export type PurchaseItem = {
  id: string
  batchNumber: string
  expiryDate: string
  quantity: number
  receivedQuantity: number
  unitCost: number | string
  sellingPrice: number | string | null
  medicineId: string
  medicine: Pick<Medicine, 'id' | 'sku' | 'genericName' | 'brandName' | 'strength' | 'isActive'>
}
export type Purchase = {
  id: string
  purchaseNumber: string
  invoiceNumber: string | null
  purchaseDate: string
  status: PurchaseStatus
  subtotal: number | string
  taxAmount: number | string
  discount: number | string
  totalAmount: number | string
  notes: string | null
  createdAt: string
  updatedAt: string
  branchId: string
  branch: { id: string; name: string; code: string }
  supplierId: string
  supplier: Supplier
  items: PurchaseItem[]
  // The create endpoint omits payment relations; list/detail include them.
  payments?: PurchasePayment[]
}

export type SupplierInput = {
  name: string
  contactPerson?: string | null
  email?: string | null
  phone?: string | null
  address?: string | null
  taxNumber?: string | null
  licenseNumber?: string | null
  paymentTerms?: string | null
  notes?: string | null
  isActive?: boolean
}
export type PurchaseItemInput = {
  medicineId: string
  batchNumber: string
  expiryDate: string
  quantity: number
  unitCost: number
  sellingPrice?: number | null
}
export type PurchaseInput = {
  branchId: string
  supplierId: string
  invoiceNumber?: string | null
  purchaseDate?: string
  taxAmount?: number
  discount: number | null
  notes?: string | null
  items: PurchaseItemInput[]
}
export type PurchaseUpdateInput = {
  invoiceNumber?: string | null
  purchaseDate?: string
  taxAmount?: number
  discount?: number
  notes?: string | null
}

type UnknownRecord = Record<string, unknown>
const isRecord = (value: unknown): value is UnknownRecord => typeof value === 'object' && value !== null && !Array.isArray(value)
function readArray<T>(value: unknown, key: string, message: string): T[] {
  if (!isRecord(value) || !Array.isArray(value[key])) throw new Error(message)
  return value[key] as T[]
}
function readItem<T>(value: unknown, key: string, message: string): T {
  if (!isRecord(value) || !isRecord(value[key])) throw new Error(message)
  return value[key] as T
}

export async function listSuppliers() { return readArray<Supplier>(await apiRequest<unknown>('/api/suppliers'), 'suppliers', 'The supplier response had an unexpected format.') }
export async function getSupplier(id: string) { return readItem<Supplier>(await apiRequest<unknown>(`/api/suppliers/${encodeURIComponent(id)}`), 'supplier', 'The supplier detail response had an unexpected format.') }
export async function createSupplier(input: SupplierInput) { return readItem<Supplier>(await apiRequest<unknown>('/api/suppliers', { method: 'POST', body: JSON.stringify(input) }), 'supplier', 'The supplier create response had an unexpected format.') }
export async function updateSupplier(id: string, input: SupplierInput) { return readItem<Supplier>(await apiRequest<unknown>(`/api/suppliers/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(input) }), 'updatedSupplier', 'The supplier update response had an unexpected format.') }
export async function deactivateSupplier(id: string) { return readItem<Supplier>(await apiRequest<unknown>(`/api/suppliers/${encodeURIComponent(id)}`, { method: 'DELETE' }), 'supplier', 'The supplier deactivation response had an unexpected format.') }

export async function listPurchases() { return readArray<Purchase>(await apiRequest<unknown>('/api/purchases'), 'purchases', 'The purchase response had an unexpected format.') }
export async function getPurchase(id: string) { return readItem<Purchase>(await apiRequest<unknown>(`/api/purchases/${encodeURIComponent(id)}`), 'purchase', 'The purchase detail response had an unexpected format.') }
export async function createPurchase(input: PurchaseInput) { return readItem<Purchase>(await apiRequest<unknown>('/api/purchases', { method: 'POST', body: JSON.stringify(input) }), 'purchase', 'The purchase create response had an unexpected format.') }
export async function updatePurchase(id: string, input: PurchaseUpdateInput) { return readItem<Purchase>(await apiRequest<unknown>(`/api/purchases/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(input) }), 'purchase', 'The purchase update response had an unexpected format.') }
export async function orderPurchase(id: string) { return readItem<Purchase>(await apiRequest<unknown>(`/api/purchases/${encodeURIComponent(id)}/order`, { method: 'PATCH' }), 'purchase', 'The order response had an unexpected format.') }
export async function receivePurchase(id: string, items: Array<{ purchaseItemId: string; quantityToReceive: number }>) { return readItem<Purchase>(await apiRequest<unknown>(`/api/purchases/${encodeURIComponent(id)}/receive`, { method: 'PATCH', body: JSON.stringify({ items }) }), 'purchase', 'The receiving response had an unexpected format.') }
export async function recordPurchasePayment(id: string, input: { amount: number; method: PurchasePaymentMethod; reference?: string | null; notes?: string | null }) { return readItem<PurchasePayment>(await apiRequest<unknown>(`/api/purchases/${encodeURIComponent(id)}/payments`, { method: 'POST', body: JSON.stringify(input) }), 'payment', 'The payment response had an unexpected format.') }
export async function cancelPurchase(id: string) { return readItem<Purchase>(await apiRequest<unknown>(`/api/purchases/${encodeURIComponent(id)}/cancel`, { method: 'PATCH' }), 'purchase', 'The cancellation response had an unexpected format.') }

export function getPurchaseError(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 401) return 'Your session has expired. Sign in again to continue.'
    if (error.status === 403) {
      const missingPermissions = isRecord(error.details) && Array.isArray(error.details.missingPermissions)
        ? error.details.missingPermissions.filter((permission): permission is string => typeof permission === 'string')
        : []
      if (missingPermissions.length) return `Your organization role is missing ${missingPermissions.join(', ')} for this purchase operation.`
      return 'You do not have permission to access this purchase operation.'
    }
    if (error.status === 400 && isRecord(error.details) && Array.isArray(error.details.errors)) {
      return error.details.errors.map((item) => isRecord(item) && typeof item.message === 'string' ? item.message : '').filter(Boolean).join(' ') || error.message
    }
    return error.message
  }
  return error instanceof Error ? error.message : 'The request could not be completed. Check your connection and try again.'
}
