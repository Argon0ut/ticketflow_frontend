import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router'

import './index.css'
import { AuthProvider } from './auth/AuthProvider'
import { Layout } from './components/Layout'
import { RequireAuth } from './components/RequireAuth'
import { RequireAdmin, RequireOrganizer } from './components/RequireRole'
import { I18nProvider } from './i18n/I18nProvider'
import {
  AdminCampaignsPage,
  AdminEventsPage,
  AdminLayout,
  AdminOrdersPage,
  AdminOverviewPage,
  AdminReportsPage,
  AdminUsersPage,
} from './pages/admin/AdminPages'
import { AdminPaidSalesPage, AdminPaymentsPage, AdminRefundsPage, AdminSettingsPage } from './pages/admin/AdminPaymentPages'
import { NotificationsPage } from './pages/NotificationsPage'
import { AnalyticsTab } from './pages/organizer/AnalyticsTab'
import { AttendeesTab, OrdersTab } from './pages/organizer/AttendeesTab'
import { CampaignsTab } from './pages/organizer/CampaignsTab'
import { EventManageLayout, NewEventPage } from './pages/organizer/EventManageLayout'
import { EventSupportTab } from './pages/organizer/EventSupportTab'
import { HistoryTab } from './pages/organizer/HistoryTab'
import { OrganizerHomePage } from './pages/organizer/OrganizerHomePage'
import { OverviewTab } from './pages/organizer/OverviewTab'
import { PaidSalesTab } from './pages/organizer/PaidSalesTab'
import { OrganizerProfilePage } from './pages/organizer/ProfilePage'
import { StaffTab } from './pages/organizer/StaffTab'
import { TicketsTab } from './pages/organizer/TicketsTab'
import { CasePage, NewCasePage, SupportListPage } from './pages/support/SupportPages'
import {
  ForgotPasswordPage,
  LoginPage,
  RegisterPage,
  ResetPasswordPage,
  VerifyEmailPage,
} from './pages/AuthPages'
import { EventPage } from './pages/EventPage'
import { EventsPage } from './pages/EventsPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { OrderPage } from './pages/OrderPage'
import { OrdersPage } from './pages/OrdersPage'

// Paths match the links the backend puts in emails (WEB_BASE_URL + path):
// /verify-email, /reset-password, /orders/:id and /events/:id?c=<campaign>.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<EventsPage />} />
              <Route path="events/:eventId" element={<EventPage />} />
              <Route path="login" element={<LoginPage />} />
              <Route path="register" element={<RegisterPage />} />
              <Route path="verify-email" element={<VerifyEmailPage />} />
              <Route path="forgot-password" element={<ForgotPasswordPage />} />
              <Route path="reset-password" element={<ResetPasswordPage />} />
              <Route element={<RequireAuth />}>
                <Route path="orders" element={<OrdersPage />} />
                <Route path="orders/:orderId" element={<OrderPage />} />
                <Route path="notifications" element={<NotificationsPage />} />
                <Route path="support" element={<SupportListPage />} />
                <Route path="support/new" element={<NewCasePage />} />
                <Route path="support/:caseId" element={<CasePage />} />

                <Route path="organizer" element={<RequireOrganizer />}>
                  <Route index element={<OrganizerHomePage />} />
                  <Route path="profile" element={<OrganizerProfilePage />} />
                  <Route path="events/new" element={<NewEventPage />} />
                  <Route path="events/:eventId" element={<EventManageLayout />}>
                    <Route index element={<OverviewTab />} />
                    <Route path="tickets" element={<TicketsTab />} />
                    <Route path="paid-sales" element={<PaidSalesTab />} />
                    <Route path="attendees" element={<AttendeesTab />} />
                    <Route path="orders" element={<OrdersTab />} />
                    <Route path="staff" element={<StaffTab />} />
                    <Route path="campaigns" element={<CampaignsTab />} />
                    <Route path="analytics" element={<AnalyticsTab />} />
                    <Route path="history" element={<HistoryTab />} />
                    <Route path="support" element={<EventSupportTab />} />
                  </Route>
                </Route>

                <Route path="admin" element={<RequireAdmin />}>
                  <Route element={<AdminLayout />}>
                    <Route index element={<AdminOverviewPage />} />
                    <Route path="users" element={<AdminUsersPage />} />
                    <Route path="events" element={<AdminEventsPage />} />
                    <Route path="reports" element={<AdminReportsPage />} />
                    <Route path="orders" element={<AdminOrdersPage />} />
                    <Route path="payments" element={<AdminPaymentsPage />} />
                    <Route path="paid-sales" element={<AdminPaidSalesPage />} />
                    <Route path="refunds" element={<AdminRefundsPage />} />
                    <Route path="campaigns" element={<AdminCampaignsPage />} />
                    <Route path="settings" element={<AdminSettingsPage />} />
                  </Route>
                </Route>
              </Route>
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </I18nProvider>
  </StrictMode>,
)
