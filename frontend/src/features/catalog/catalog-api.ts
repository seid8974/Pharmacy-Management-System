import { ApiError, apiRequest } from '../../lib/api-client'

export type MedicineCategory = {
  id: string
  name: string
  description: string | null
  createdAt: string
  updatedAt: string
  _count?: { medicines: number }
  medicines?: Array<{ id: string; genericName: string; brandName: string; strength: string; sku: string }>
}

export type Medicine = {
  id: string
  sku: string
  barcode: string | null
  genericName: string
  brandName: string
  strength: string
  dosageForm: string
  manufacturer: string | null
  description: string | null
  price: number | string
  costPrice: number | string | null
  packSize: string | null
  storageConditions: string | null
  prescriptionRequired: boolean
  isActive: boolean
  createdAt: string
  updatedAt: string
  categoryId: string
  category: MedicineCategory
}

type CategoryListResponse = { message: string; data: MedicineCategory[] }
type CategoryResponse = { message: string; data: MedicineCategory }
type MedicineListResponse = { message: string; medicines: Medicine[] }
type MedicineResponse = { message: string; medicine: Medicine }
type CreateMedicineResponse = { message: string; data: Medicine }
type UpdateMedicineResponse = { message: string; updatedMedicine: Medicine }

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

export async function listCategories() {
  const response = await apiRequest<CategoryListResponse>('/api/medicine-categories')
  if (!isRecord(response) || !Array.isArray(response.data)) throw new Error('The medicine category response had an unexpected format.')
  return response.data as MedicineCategory[]
}

export async function getCategory(id: string) {
  const response = await apiRequest<CategoryResponse>(`/api/medicine-categories/${encodeURIComponent(id)}`)
  if (!isRecord(response) || !isRecord(response.data)) throw new Error('The medicine category response had an unexpected format.')
  return response.data as unknown as MedicineCategory
}

export type CategoryInput = { name: string; description?: string }

export async function createCategory(input: CategoryInput) {
  return apiRequest<CategoryResponse>('/api/medicine-categories', { method: 'POST', body: JSON.stringify(input) })
}

export async function updateCategory(id: string, input: CategoryInput) {
  return apiRequest<CategoryResponse>(`/api/medicine-categories/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(input) })
}

export async function deleteCategory(id: string) {
  return apiRequest<{ message: string }>(`/api/medicine-categories/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export async function listMedicines() {
  const response = await apiRequest<MedicineListResponse>('/api/medicines')
  if (!isRecord(response) || !Array.isArray(response.medicines)) throw new Error('The medicine response had an unexpected format.')
  return response.medicines as Medicine[]
}

export async function getMedicine(id: string) {
  const response = await apiRequest<MedicineResponse>(`/api/medicines/${encodeURIComponent(id)}`)
  if (!isRecord(response) || !isRecord(response.medicine)) throw new Error('The medicine response had an unexpected format.')
  return response.medicine as unknown as Medicine
}

export type MedicineInput = {
  sku: string
  barcode?: string | null
  genericName: string
  brandName: string
  strength: string
  dosageForm: string
  manufacturer?: string
  description?: string
  price: number
  costPrice?: number | null
  packSize?: string
  storageConditions?: string
  prescriptionRequired: boolean
  isActive: boolean
  categoryId: string
}

export async function createMedicine(input: MedicineInput) {
  return apiRequest<CreateMedicineResponse>('/api/medicines', { method: 'POST', body: JSON.stringify(input) })
}

export async function updateMedicine(id: string, input: MedicineInput) {
  return apiRequest<UpdateMedicineResponse>(`/api/medicines/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(input) })
}

export async function deactivateMedicine(id: string) {
  return apiRequest<{ message: string; deletedMedicine: Medicine }>(`/api/medicines/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export function getCatalogError(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 401) return 'Your session has expired. Sign in again to continue.'
    if (error.status === 403) return 'You do not have permission to access this catalog action.'
    if (error.status === 400 && isRecord(error.details) && Array.isArray(error.details.errors)) {
      return error.details.errors
        .map((issue) => isRecord(issue) && typeof issue.message === 'string' ? issue.message : '')
        .filter(Boolean)
        .join(' ')
        || error.message
    }
    return error.message
  }
  return error instanceof Error ? error.message : 'The request could not be completed. Check your connection and try again.'
}
