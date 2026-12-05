import { apiRequest } from '../../lib/api-client'
import type { InventoryRecord } from '../inventory/inventory-api'

export type DashboardReport = {
  sales: { transactionCount: number; grossSales: number; netSales: number }
  purchases: { purchaseCount: number; totalAmount: number }
  profitability: { costOfGoodsSold: number; grossProfit: number; operatingExpenses: number; netProfit: number }
  inventory: { inventoryValue: number; lowStockCount: number; expiringWithin90Days: number }
}

type ReportResponse = { message: string; report: DashboardReport }
type InventoryResponse = { message: string; data: InventoryRecord[] }

function queryString(values: Record<string, string | undefined>) {
  const params = new URLSearchParams()
  Object.entries(values).forEach(([key, value]) => { if (value) params.set(key, value) })
  const query = params.toString()
  return query ? `?${query}` : ''
}

export async function getDashboardReport(branchId: string | null) {
  const endDate = new Date()
  const startDate = new Date(endDate)
  startDate.setDate(startDate.getDate() - 29)
  const toDate = (date: Date) => date.toISOString().slice(0, 10)
  const response = await apiRequest<ReportResponse>(`/api/reports/dashboard${queryString({
    startDate: toDate(startDate), endDate: toDate(endDate), branchId: branchId ?? undefined,
  })}`)
  if (!response?.report || !response.report.sales || !response.report.purchases || !response.report.profitability || !response.report.inventory) {
    throw new Error('The dashboard report response had an unexpected format.')
  }
  return response.report
}

export async function getInventoryOverview(branchId: string | null) {
  const response = await apiRequest<InventoryResponse>(`/api/inventory${queryString({ branchId: branchId ?? undefined })}`)
  if (!Array.isArray(response?.data)) throw new Error('The inventory response had an unexpected format.')
  const records = response.data
  return {
    itemCount: records.length,
    lowStockCount: records.filter((record) => record.stockQuantity <= record.minimumStock).length,
    inventoryValue: records.reduce((sum, record) => sum + record.batches.reduce((batchSum, batch) => batchSum + batch.quantity * Number(batch.purchasePrice), 0), 0),
  }
}
