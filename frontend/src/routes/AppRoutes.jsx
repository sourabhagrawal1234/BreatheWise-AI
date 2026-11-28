import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import {
  PublicLayout,
  AuthLayout,
  UserLayout,
  StaffLayout,
  AdminLayout,
  CheckoutLayout,
} from '../layouts/Layouts.jsx';
import { LoadingSkeleton } from '../components/common/UI.jsx';

import { HomePage } from '../pages/public/HomePage.jsx';
import {
  LiveAirQualityPage,
  CityExplorerPage,
  CityDetailsPage,
  AirQualityMapPage,
  StationDetailsPage,
} from '../pages/public/AirQualityPages.jsx';
import {
  PollutantGuidePage,
  AqiCategoriesPage,
  IndoorAirGuidePage,
  HealthyLivingPage,
  SustainableLivingPage,
  HowItWorksPage,
  AboutPage,
  DataSourcesPage,
  FaqPage,
} from '../pages/public/GuidePages.jsx';
import {
  ContactPage,
  ReportIssuePage,
  FeedbackPage,
} from '../pages/public/CommunityPages.jsx';
import {
  RegisterPage,
  LoginPage,
  ForgotPasswordPage,
  ResetPasswordPage,
  VerifyEmailPage,
  ForbiddenPage,
  AccountDisabledPage,
} from '../pages/auth/AuthPages.jsx';
import {
  UserDashboardPage,
  MyAirQualityPage,
  MyLocationsPage,
  FamilyProfilePage,
} from '../pages/user/UserCorePages.jsx';
import {
  AiAssistantPage,
  DailyRoutinePage,
  IndoorAssistantPage,
  TravelPlannerPage,
  ImpactCalculatorPage,
} from '../pages/user/UserAssistantAndPlanners.jsx';
import {
  RecommendationsPage,
  HistoricalAnalyticsPage,
  SavedReportsPage,
  NotificationsPage,
  NotificationSettingsPage,
  ProfilePage,
  SecuritySettingsPage,
  PrivacySettingsPage,
  SupportPage,
} from '../pages/user/UserAnalyticsAndAccount.jsx';
import {
  PricingPage,
  CheckoutPage,
  PaymentProcessingPage,
  PaymentSuccessPage,
  PaymentFailedPage,
  PaymentPendingPage,
  PaymentSupportPage,
} from '../pages/payment/PricingAndCheckoutPages.jsx';
import {
  PaymentHistoryPage,
  SubscriptionManagementPage,
  InvoiceDetailsPage,
  RefundRequestPage,
  RefundStatusPage,
  CancelSubscriptionPage,
} from '../pages/payment/BillingManagementPages.jsx';
import {
  StaffDashboardPage,
  StaffProvidersPage,
  StaffStationIssuesPage,
  StaffAdvisoriesPage,
  StaffFeedbackPage,
  StaffContentPage,
  StaffProfilePage,
  StaffActivityPage,
} from '../pages/staff/StaffPages.jsx';
import {
  AdminDashboardPage,
  AdminUsersPage,
  AdminUserDetailsPage,
  AdminStaffPage,
  AdminRolesPage,
  AdminSubscriptionsPage,
  AdminPlansPage,
  AdminPaymentsPage,
  AdminRefundsPage,
  AdminInvoicesPage,
} from '../pages/admin/AdminCorePages.jsx';
import {
  AdminCouponsPage,
  AdminProvidersPage,
  AdminStationsPage,
  AdminAdvisoriesPage,
  AdminFeedbackPage,
  AdminReportsPage,
  AdminAuditLogsPage,
  AdminSettingsPage,
  AdminProfilePage,
  AdminMaintenancePage,
} from '../pages/admin/AdminPlatformPages.jsx';
import {
  SearchPage,
  PublicNotificationsPage,
  PrivacyPolicyPage,
  TermsPage,
  RefundPolicyPage,
  CookiePolicyPage,
  DisclaimerPage,
  AccessibilityPage,
  NotFoundPage,
  ServerErrorPage,
  MaintenancePage,
  OfflinePage,
} from '../pages/legal/UtilityAndLegalPages.jsx';

function RequireAuth({ roles, children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="p-8 max-w-4xl mx-auto">
        <LoadingSkeleton rows={3} />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/403" replace />;
  return children;
}

export function AppRoutes() {
  return (
    <Routes>
      {/* A. Public Website & Utility/Legal Pages */}
      <Route element={<PublicLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/air-quality" element={<LiveAirQualityPage />} />
        <Route path="/explore-cities" element={<CityExplorerPage />} />
        <Route path="/cities/:citySlug" element={<CityDetailsPage />} />
        <Route path="/map" element={<AirQualityMapPage />} />
        <Route path="/stations/:stationId" element={<StationDetailsPage />} />
        <Route path="/pollutant-guide" element={<PollutantGuidePage />} />
        <Route path="/aqi-guide" element={<AqiCategoriesPage />} />
        <Route path="/indoor-air" element={<IndoorAirGuidePage />} />
        <Route path="/healthy-living" element={<HealthyLivingPage />} />
        <Route path="/sustainable-living" element={<SustainableLivingPage />} />
        <Route path="/how-it-works" element={<HowItWorksPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/data-sources" element={<DataSourcesPage />} />
        <Route path="/faq" element={<FaqPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/report-issue" element={<ReportIssuePage />} />
        <Route path="/feedback" element={<FeedbackPage />} />
        <Route path="/pricing" element={<PricingPage />} />
        <Route path="/payment-support" element={<PaymentSupportPage />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="/notifications" element={<PublicNotificationsPage />} />
        <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/refund-policy" element={<RefundPolicyPage />} />
        <Route path="/cookie-policy" element={<CookiePolicyPage />} />
        <Route path="/disclaimer" element={<DisclaimerPage />} />
        <Route path="/accessibility" element={<AccessibilityPage />} />
        <Route path="/403" element={<ForbiddenPage />} />
        <Route path="/account-disabled" element={<AccountDisabledPage />} />
        <Route path="/404" element={<NotFoundPage />} />
        <Route path="/500" element={<ServerErrorPage />} />
        <Route path="/maintenance" element={<MaintenancePage />} />
        <Route path="/offline" element={<OfflinePage />} />
      </Route>

      {/* B. Authentication Pages */}
      <Route element={<AuthLayout />}>
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password/:token" element={<ResetPasswordPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
      </Route>

      {/* Checkout & Gateway Result Pages */}
      <Route
        element={
          <RequireAuth roles={['user', 'staff', 'admin']}>
            <CheckoutLayout />
          </RequireAuth>
        }
      >
        <Route path="/checkout" element={<CheckoutPage />} />
        <Route path="/payment-processing" element={<PaymentProcessingPage />} />
        <Route path="/payment-success" element={<PaymentSuccessPage />} />
        <Route path="/payment-failed" element={<PaymentFailedPage />} />
        <Route path="/payment-pending" element={<PaymentPendingPage />} />
      </Route>

      {/* C. Registered User Portal */}
      <Route
        path="/dashboard"
        element={
          <RequireAuth roles={['user', 'staff', 'admin']}>
            <UserLayout />
          </RequireAuth>
        }
      >
        <Route index element={<UserDashboardPage />} />
        <Route path="air-quality" element={<MyAirQualityPage />} />
        <Route path="locations" element={<MyLocationsPage />} />
        <Route path="family" element={<FamilyProfilePage />} />
        <Route path="assistant" element={<AiAssistantPage />} />
        <Route path="daily-routine" element={<DailyRoutinePage />} />
        <Route path="indoor-air" element={<IndoorAssistantPage />} />
        <Route path="travel" element={<TravelPlannerPage />} />
        <Route path="impact" element={<ImpactCalculatorPage />} />
        <Route path="recommendations" element={<RecommendationsPage />} />
        <Route path="history" element={<HistoricalAnalyticsPage />} />
        <Route path="reports" element={<SavedReportsPage />} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route path="notification-settings" element={<NotificationSettingsPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="security" element={<SecuritySettingsPage />} />
        <Route path="privacy" element={<PrivacySettingsPage />} />
        <Route path="support" element={<SupportPage />} />
        <Route path="payments" element={<PaymentHistoryPage />} />
        <Route path="subscription" element={<SubscriptionManagementPage />} />
        <Route path="invoices/:id" element={<InvoiceDetailsPage />} />
        <Route path="refunds" element={<RefundRequestPage />} />
        <Route path="refunds/:id" element={<RefundStatusPage />} />
        <Route path="cancel-subscription" element={<CancelSubscriptionPage />} />
      </Route>

      {/* Staff Portal */}
      <Route
        path="/staff"
        element={
          <RequireAuth roles={['staff', 'admin']}>
            <StaffLayout />
          </RequireAuth>
        }
      >
        <Route index element={<Navigate to="/staff/dashboard" replace />} />
        <Route path="dashboard" element={<StaffDashboardPage />} />
        <Route path="providers" element={<StaffProvidersPage />} />
        <Route path="station-issues" element={<StaffStationIssuesPage />} />
        <Route path="advisories" element={<StaffAdvisoriesPage />} />
        <Route path="feedback" element={<StaffFeedbackPage />} />
        <Route path="content" element={<StaffContentPage />} />
        <Route path="profile" element={<StaffProfilePage />} />
        <Route path="activity" element={<StaffActivityPage />} />
      </Route>

      {/* Admin Portal */}
      <Route
        path="/admin"
        element={
          <RequireAuth roles={['admin']}>
            <AdminLayout />
          </RequireAuth>
        }
      >
        <Route index element={<Navigate to="/admin/dashboard" replace />} />
        <Route path="dashboard" element={<AdminDashboardPage />} />
        <Route path="users" element={<AdminUsersPage />} />
        <Route path="users/:id" element={<AdminUserDetailsPage />} />
        <Route path="staff" element={<AdminStaffPage />} />
        <Route path="roles" element={<AdminRolesPage />} />
        <Route path="subscriptions" element={<AdminSubscriptionsPage />} />
        <Route path="plans" element={<AdminPlansPage />} />
        <Route path="payments" element={<AdminPaymentsPage />} />
        <Route path="refunds" element={<AdminRefundsPage />} />
        <Route path="invoices" element={<AdminInvoicesPage />} />
        <Route path="coupons" element={<AdminCouponsPage />} />
        <Route path="providers" element={<AdminProvidersPage />} />
        <Route path="stations" element={<AdminStationsPage />} />
        <Route path="advisories" element={<AdminAdvisoriesPage />} />
        <Route path="feedback" element={<AdminFeedbackPage />} />
        <Route path="reports" element={<AdminReportsPage />} />
        <Route path="audit-logs" element={<AdminAuditLogsPage />} />
        <Route path="settings" element={<AdminSettingsPage />} />
        <Route path="profile" element={<AdminProfilePage />} />
        <Route path="maintenance" element={<AdminMaintenancePage />} />
      </Route>

      <Route path="*" element={<PublicLayout><NotFoundPage /></PublicLayout>} />
    </Routes>
  );
}
