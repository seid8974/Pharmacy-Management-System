import { ApiError, apiRequest } from '../../lib/api-client'

export type InventoryBatch = {
  id: string
  batchNumber: string
  quantity: number
  purchasePrice: number | string
  sellingPrice: number | string | null
  manufacturingDate: string | null
  expiryDate: string
  createdAt: string
  updatedAt: string
}

export type InventoryRecord = {
  id: string
  stockQuantity: number
  minimumStock: number
  updatedAt: string
  corporationId: string
  branchId: string
  medicineId: string
  branch: { id: string; name: string; code: string }
  medicine: {
    id: string
    sku: string
    barcode: string | null
    genericName: string
    brandName: string
    strength: string
    dosageForm: string
    manufacturer: string | null
    isActive: boolean
    categoryId: string
  }
  batches: InventoryBatch[]
}

export type StockAdjustmentItem = {
  id: string
  systemQuantity: number
  actualQuantity: number
  difference: number
  notes: string | null
  medicineId: string
  batchId: string | null
  medicine: InventoryRecord['medicine']
  batch: InventoryBatch | null
}

export type StockAdjustment = {
  id: string
  adjustmentNumber: string
  reason: string
  notes: string | null
  createdAt: string
  corporationId: string
  branchId: string
  branch: { id: string; name: string; code: string }
  items: StockAdjustmentItem[]
}

export type StockMovementType = 'PURCHASE' | 'SALE' | 'TRANSFER_IN' | 'TRANSFER_OUT' | 'RETURN' | 'ADJUSTMENT' | 'DAMAGED' | 'EXPIRED'

export type StockMovement = {
  id: string
  type: StockMovementType
  quantity: number
  reference: string | null
  notes: string | null
  createdAt: string
  corporationId: string
  branchId: string
  branch: { id: string; name: string; code: string }
  medicineId: string
  medicine: InventoryRecord['medicine']
  batchId: string | null
  batch: InventoryBatch | null
}

export type Pagination = { page: number; limit: number; total: number; totalPages: number }
type ListResponse<T> = { message: string; data: T[]; pagination?: Pagination }
type InventoryListResponse = { message: string; data: InventoryRecord[] }
type ItemResponse<T> = { message: string; data: T }

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

function queryString(values: Record<string, string | number | undefined>) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== '') params.set(key, String(value))
  }
  const query = params.toString()
  return query ? `?${query}` : ''
}

export async function listInventory(filters: { branchId?: string; medicineId?: string } = {}) {
  const response = await apiRequest<InventoryListResponse>(`/api/inventory${queryString(filters)}`)
  if (!isRecord(response) || !Array.isArray(response.data)) throw new Error('The inventory response had an unexpected format.')
  return response.data as InventoryRecord[]
}

export async function getInventory(id: string) {
  const response = await apiRequest<ItemResponse<InventoryRecord>>(`/api/inventory/${encodeURIComponent(id)}`)
  if (!isRecord(response) || !isRecord(response.data)) throw new Error('The inventory detail response had an unexpected format.')
  return response.data as unknown as InventoryRecord
}

export async function listAdjustments(filters: { branchId?: string; page: number; limit: number }) {
  const response = await apiRequest<ListResponse<StockAdjustment>>(`/api/stock-adjustments${queryString(filters)}`)
  if (!isRecord(response) || !Array.isArray(response.data) || !isRecord(response.pagination)) throw new Error('The stock adjustment response had an unexpected format.')
  return { data: response.data as StockAdjustment[], pagination: response.pagination as unknown as Pagination }
}

export async function getAdjustment(id: string) {
  const response = await apiRequest<ItemResponse<StockAdjustment>>(`/api/stock-adjustments/${encodeURIComponent(id)}`)
  if (!isRecord(response) || !isRecord(response.data)) throw new Error('The stock adjustment detail response had an unexpected format.')
  return response.data as unknown as StockAdjustment
}

export type CreateAdjustmentInput = {
  branchId: string
  reason: string
  notes?: string
  items: Array<{ medicineId: string; batchId: string; actualQuantity: number; notes?: string }>
}

export async function createAdjustment(input: CreateAdjustmentInput) {
  return apiRequest<ItemResponse<StockAdjustment>>('/api/stock-adjustments', { method: 'POST', body: JSON.stringify(input) })
}

export async function listMovements(filters: {
  branchId?: string
  medicineId?: string
  type?: StockMovementType
  startDate?: string
  endDate?: string
  page: number
  limit: number
}) {
  const response = await apiRequest<ListResponse<StockMovement>>(`/api/stock-movements${queryString(filters)}`)
  if (!isRecord(response) || !Array.isArray(response.data) || !isRecord(response.pagination)) throw new Error('The stock movement response had an unexpected format.')
  return { data: response.data as StockMovement[], pagination: response.pagination as unknown as Pagination }
}

export async function getMovement(id: string) {
  const response = await apiRequest<ItemResponse<StockMovement>>(`/api/stock-movements/${encodeURIComponent(id)}`)
  if (!isRecord(response) || !isRecord(response.data)) throw new Error('The stock movement detail response had an unexpected format.')
  return response.data as unknown as StockMovement
}

export function getInventoryError(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 401) return 'Your session has expired. Sign in again to continue.'
    if (error.status === 403) return 'You do not have permission to access this inventory operation.'
    if (error.status === 400 && isRecord(error.details) && Array.isArray(error.details.errors)) {
      return error.details.errors.map((issue) => isRecord(issue) && typeof issue.message === 'string' ? issue.message : '').filter(Boolean).join(' ') || error.message
    }
    return error.message
  }
  return error instanceof Error ? error.message : 'The request could not be completed. Check your connection and try again.'
}

