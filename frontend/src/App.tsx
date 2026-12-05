import { Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/AppShell'
import { ProtectedRoute } from './auth/ProtectedRoute'
import { SignInPage } from './auth/SignInPage'
import { DashboardPage } from './pages/DashboardPage'
import { MedicineCategoriesPage } from './pages/MedicineCategoriesPage'
import { MedicinesPage } from './pages/MedicinesPage'
import { InventoryPage } from './pages/InventoryPage'
import { StockAdjustmentsPage } from './pages/StockAdjustmentsPage'
import { StockMovementsPage } from './pages/StockMovementsPage'
import { SuppliersPage } from './pages/SuppliersPage'
import { PurchasesPage } from './pages/PurchasesPage'
import { ModulePlaceholderPage } from './pages/ModulePlaceholderPage'

const preparedModules = ['branches', 'stock-transfers', 'team', 'reports']

export default function App() {
  return <Routes>
    <Route path="/sign-in" element={<SignInPage />} />
    <Route element={<ProtectedRoute />}>
      <Route element={<AppShell />}>
        <Route index element={<DashboardPage />} />
        <Route path="medicines" element={<MedicinesPage />} />
        <Route path="medicine-categories" element={<MedicineCategoriesPage />} />
        <Route path="inventory" element={<InventoryPage />} />
        <Route path="stock-adjustments" element={<StockAdjustmentsPage />} />
        <Route path="stock-movements" element={<StockMovementsPage />} />
        <Route path="suppliers" element={<SuppliersPage />} />
        <Route path="purchases" element={<PurchasesPage />} />
        {preparedModules.map((module) => <Route key={module} path={module} element={<ModulePlaceholderPage />} />)}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Route>
  </Routes>
}
