import { BrowserRouter, Navigate, Route, Routes, Link } from 'react-router-dom';
import { AuthProvider } from './auth/AuthContext';
import ProtectedRoute from './auth/ProtectedRoute';
import SiteLayout from './layouts/SiteLayout';
import DashboardLayout from './layouts/DashboardLayout';
import HomePage from './pages/HomePage';
import ListingsPage from './pages/ListingsPage';
import ListingDetailPage from './pages/ListingDetailPage';
import { LoginPage, RegisterPage } from './pages/AuthPages';
import DashboardHome from './dashboard/DashboardHome';
import AdminDashboard from './dashboard/AdminDashboard';
import NewPropertyPage from './dashboard/PropertyManagementPages';
import { FavoritesPage, MessagesPage, NotificationsPage, ResourcePage, SavedSearchesPage } from './dashboard/DataPages';
import { AgenciesPageComplete, AgencyDashboardPage } from './dashboard/AgencyPages';
import { AdminAgenciesPage, AdminListingsPage, AdminVerificationsPage, AdminUsersPage, AdminAuditPage } from './dashboard/OperationsPages';
import { BuyerInquiriesPage, BuyerViewingsPage, BuyerOffersPage, BuyerDealsPage } from './dashboard/BuyerPages';
import './index.css';

function NotFoundPage() {
  return <div className="container not-found"><span className="eyebrow eyebrow-dark">404 · PAGE NOT FOUND</span><h1>This page isn't on the map.</h1><p>The page may have moved, or the address may be incorrect.</p><Link className="button button-primary" to="/">Return home</Link></div>;
}

function AppRoutes() {
  return <Routes>
    <Route element={<SiteLayout />}>
      <Route index element={<HomePage />} />
      <Route path="listings" element={<ListingsPage />} />
      <Route path="listings/:listingId" element={<ListingDetailPage />} />
      <Route path="login" element={<LoginPage />} />
      <Route path="register" element={<RegisterPage />} />

      <Route element={<ProtectedRoute />}>
        <Route path="dashboard" element={<DashboardLayout />}>
          <Route index element={<DashboardHome />} />
          <Route path="agencies" element={<AgenciesPageComplete />} />
          <Route path="agencies/:agencyId" element={<AgencyDashboardPage />} />
          <Route path="messages" element={<MessagesPage />} />
          <Route path="notifications" element={<NotificationsPage />} />

          <Route element={<ProtectedRoute roles={['buyer']} />}>
            <Route path="favorites" element={<FavoritesPage />} />
            <Route path="saved-searches" element={<SavedSearchesPage />} />
            <Route path="inquiries" element={<BuyerInquiriesPage />} />
            <Route path="viewings" element={<BuyerViewingsPage />} />
            <Route path="offers" element={<BuyerOffersPage />} />
            <Route path="deals" element={<BuyerDealsPage />} />
          </Route>

          <Route element={<ProtectedRoute roles={['seller']} />}>
            <Route path="properties" element={<ResourcePage kind="properties" />} />
            <Route path="listings" element={<ResourcePage kind="listings" />} />
            <Route path="new-property" element={<NewPropertyPage />} />
            <Route path="offers-received" element={<ResourcePage kind="offersReceived" />} />
          </Route>

          <Route element={<ProtectedRoute admin />}>
            <Route path="admin" element={<AdminDashboard />} />
            <Route path="admin/agencies" element={<AdminAgenciesPage />} />
            <Route path="admin/listings" element={<AdminListingsPage />} />
            <Route path="admin/verifications" element={<AdminVerificationsPage />} />
            <Route path="admin/users" element={<AdminUsersPage />} />
            <Route path="admin/audit-logs" element={<AdminAuditPage />} />
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Route>
  </Routes>;
}

export default function App() {
  return <BrowserRouter><AuthProvider><AppRoutes /></AuthProvider></BrowserRouter>;
}
