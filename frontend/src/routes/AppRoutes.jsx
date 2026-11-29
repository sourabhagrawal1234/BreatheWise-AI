import React, { Suspense, lazy } from 'react';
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

function PageSuspenseFallback() {
  return (
    <div
      className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8"
      aria-busy="true"
      aria-live="polite"
    >
      <LoadingSkeleton rows={4} />
    </div>
  );
}

/**
 * Wrap a named page export in React.lazy and Suspense while keeping the layout mounted.
 */
function lazyNamed(loader, exportName) {
  const LazyComponent = lazy(() =>
    loader().then((module) => {
      const Component = module?.[exportName];
      if (!Component) {
        throw new Error(`Lazy route module did not export "${exportName}".`);
      }
      return { default: Component };
    })
  );

  function LazyRoutePage(props) {
    return (
      <Suspense fallback={<PageSuspenseFallback />}>
        <LazyComponent {...props} />
      </Suspense>
    );
  }

  LazyRoutePage.displayName = `Lazy(${exportName})`;
  return LazyRoutePage;
}

const loadHomePage = () => import('../pages/public/HomePage.jsx');
const HomePage = lazyNamed(loadHomePage, 'HomePage');

const loadAirQualityPages = () => import('../pages/public/AirQualityPages.jsx');
const LiveAirQualityPage = lazyNamed(loadAirQualityPages, 'LiveAirQualityPage');
const CityExplorerPage = lazyNamed(loadAirQualityPages, 'CityExplorerPage');
const CityDetailsPage = lazyNamed(loadAirQualityPages, 'CityDetailsPage');
const AirQualityMapPage = lazyNamed(loadAirQualityPages, 'AirQualityMapPage');
const StationDetailsPage = lazyNamed(loadAirQualityPages, 'StationDetailsPage');

const loadGuidePages = () => import('../pages/public/GuidePages.jsx');
const PollutantGuidePage = lazyNamed(loadGuidePages, 'PollutantGuidePage');
const AqiCategoriesPage = lazyNamed(loadGuidePages, 'AqiCategoriesPage');
const IndoorAirGuidePage = lazyNamed(loadGuidePages, 'IndoorAirGuidePage');
const HealthyLivingPage = lazyNamed(loadGuidePages, 'HealthyLivingPage');
const SustainableLivingPage = lazyNamed(loadGuidePages, 'SustainableLivingPage');
const HowItWorksPage = lazyNamed(loadGuidePages, 'HowItWorksPage');
const AboutPage = lazyNamed(loadGuidePages, 'AboutPage');
const DataSourcesPage = lazyNamed(loadGuidePages, 'DataSourcesPage');
const FaqPage = lazyNamed(loadGuidePages, 'FaqPage');

const loadCommunityPages = () => import('../pages/public/CommunityPages.jsx');
const ContactPage = lazyNamed(loadCommunityPages, 'ContactPage');
const ReportIssuePage = lazyNamed(loadCommunityPages, 'ReportIssuePage');
const FeedbackPage = lazyNamed(loadCommunityPages, 'FeedbackPage');

const loadAuthPages = () => import('../pages/auth/AuthPages.jsx');
const RegisterPage = lazyNamed(loadAuthPages, 'RegisterPage');
const LoginPage = lazyNamed(loadAuthPages, 'LoginPage');
const ForgotPasswordPage = lazyNamed(loadAuthPages, 'ForgotPasswordPage');
const ResetPasswordPage = lazyNamed(loadAuthPages, 'ResetPasswordPage');
const VerifyEmailPage = lazyNamed(loadAuthPages, 'VerifyEmailPage');
const ForbiddenPage = lazyNamed(loadAuthPages, 'ForbiddenPage');
const AccountDisabledPage = lazyNamed(loadAuthPages, 'AccountDisabledPage');

const loadUserCorePages = () => import('../pages/user/UserCorePages.jsx');
const UserDashboardPage = lazyNamed(loadUserCorePages, 'UserDashboardPage');
const MyAirQualityPage = lazyNamed(loadUserCorePages, 'MyAirQualityPage');
const MyLocationsPage = lazyNamed(loadUserCorePages, 'MyLocationsPage');
const FamilyProfilePage = lazyNamed(loadUserCorePages, 'FamilyProfilePage');

const loadUserAssistantAndPlanners = () => import('../pages/user/UserAssistantAndPlanners.jsx');
const AiAssistantPage = lazyNamed(loadUserAssistantAndPlanners, 'AiAssistantPage');
const DailyRoutinePage = lazyNamed(loadUserAssistantAndPlanners, 'DailyRoutinePage');
const IndoorAssistantPage = lazyNamed(loadUserAssistantAndPlanners, 'IndoorAssistantPage');
const TravelPlannerPage = lazyNamed(loadUserAssistantAndPlanners, 'TravelPlannerPage');
const ImpactCalculatorPage = lazyNamed(loadUserAssistantAndPlanners, 'ImpactCalculatorPage');

const loadUserAnalyticsAndAccount = () => import('../pages/user/UserAnalyticsAndAccount.jsx');
const RecommendationsPage = lazyNamed(loadUserAnalyticsAndAccount, 'RecommendationsPage');
const HistoricalAnalyticsPage = lazyNamed(loadUserAnalyticsAndAccount, 'HistoricalAnalyticsPage');
const SavedReportsPage = lazyNamed(loadUserAnalyticsAndAccount, 'SavedReportsPage');
const NotificationsPage = lazyNamed(loadUserAnalyticsAndAccount, 'NotificationsPage');
const NotificationSettingsPage = lazyNamed(loadUserAnalyticsAndAccount, 'NotificationSettingsPage');
const ProfilePage = lazyNamed(loadUserAnalyticsAndAccount, 'ProfilePage');
const SecuritySettingsPage = lazyNamed(loadUserAnalyticsAndAccount, 'SecuritySettingsPage');
const PrivacySettingsPage = lazyNamed(loadUserAnalyticsAndAccount, 'PrivacySettingsPage');
const SupportPage = lazyNamed(loadUserAnalyticsAndAccount, 'SupportPage');

const loadPricingAndCheckoutPages = () => import('../pages/payment/PricingAndCheckoutPages.jsx');
const PricingPage = lazyNamed(loadPricingAndCheckoutPages, 'PricingPage');
const CheckoutPage = lazyNamed(loadPricingAndCheckoutPages, 'CheckoutPage');
const PaymentProcessingPage = lazyNamed(loadPricingAndCheckoutPages, 'PaymentProcessingPage');
const PaymentSuccessPage = lazyNamed(loadPricingAndCheckoutPages, 'PaymentSuccessPage');
const PaymentFailedPage = lazyNamed(loadPricingAndCheckoutPages, 'PaymentFailedPage');
const PaymentPendingPage = lazyNamed(loadPricingAndCheckoutPages, 'PaymentPendingPage');
const PaymentSupportPage = lazyNamed(loadPricingAndCheckoutPages, 'PaymentSupportPage');

const loadBillingManagementPages = () => import('../pages/payment/BillingManagementPages.jsx');
const PaymentHistoryPage = lazyNamed(loadBillingManagementPages, 'PaymentHistoryPage');
const SubscriptionManagementPage = lazyNamed(loadBillingManagementPages, 'SubscriptionManagementPage');
const InvoiceDetailsPage = lazyNamed(loadBillingManagementPages, 'InvoiceDetailsPage');
const RefundRequestPage = lazyNamed(loadBillingManagementPages, 'RefundRequestPage');
const RefundStatusPage = lazyNamed(loadBillingManagementPages, 'RefundStatusPage');
const CancelSubscriptionPage = lazyNamed(loadBillingManagementPages, 'CancelSubscriptionPage');

const loadStaffPages = () => import('../pages/staff/StaffPages.jsx');
const StaffDashboardPage = lazyNamed(loadStaffPages, 'StaffDashboardPage');
const StaffProvidersPage = lazyNamed(loadStaffPages, 'StaffProvidersPage');
const StaffStationIssuesPage = lazyNamed(loadStaffPages, 'StaffStationIssuesPage');
const StaffAdvisoriesPage = lazyNamed(loadStaffPages, 'StaffAdvisoriesPage');
const StaffFeedbackPage = lazyNamed(loadStaffPages, 'StaffFeedbackPage');
const StaffContentPage = lazyNamed(loadStaffPages, 'StaffContentPage');
const StaffProfilePage = lazyNamed(loadStaffPages, 'StaffProfilePage');
const StaffActivityPage = lazyNamed(loadStaffPages, 'StaffActivityPage');

const loadAdminCorePages = () => import('../pages/admin/AdminCorePages.jsx');
const AdminDashboardPage = lazyNamed(loadAdminCorePages, 'AdminDashboardPage');
const AdminUsersPage = lazyNamed(loadAdminCorePages, 'AdminUsersPage');
const AdminUserDetailsPage = lazyNamed(loadAdminCorePages, 'AdminUserDetailsPage');
const AdminStaffPage = lazyNamed(loadAdminCorePages, 'AdminStaffPage');
const AdminRolesPage = lazyNamed(loadAdminCorePages, 'AdminRolesPage');
const AdminSubscriptionsPage = lazyNamed(loadAdminCorePages, 'AdminSubscriptionsPage');
const AdminPlansPage = lazyNamed(loadAdminCorePages, 'AdminPlansPage');
const AdminPaymentsPage = lazyNamed(loadAdminCorePages, 'AdminPaymentsPage');
const AdminRefundsPage = lazyNamed(loadAdminCorePages, 'AdminRefundsPage');
const AdminInvoicesPage = lazyNamed(loadAdminCorePages, 'AdminInvoicesPage');

const loadAdminPlatformPages = () => import('../pages/admin/AdminPlatformPages.jsx');
const AdminCouponsPage = lazyNamed(loadAdminPlatformPages, 'AdminCouponsPage');
const AdminProvidersPage = lazyNamed(loadAdminPlatformPages, 'AdminProvidersPage');
const AdminStationsPage = lazyNamed(loadAdminPlatformPages, 'AdminStationsPage');
const AdminAdvisoriesPage = lazyNamed(loadAdminPlatformPages, 'AdminAdvisoriesPage');
const AdminFeedbackPage = lazyNamed(loadAdminPlatformPages, 'AdminFeedbackPage');
const AdminReportsPage = lazyNamed(loadAdminPlatformPages, 'AdminReportsPage');
const AdminAuditLogsPage = lazyNamed(loadAdminPlatformPages, 'AdminAuditLogsPage');
const AdminSettingsPage = lazyNamed(loadAdminPlatformPages, 'AdminSettingsPage');
const AdminProfilePage = lazyNamed(loadAdminPlatformPages, 'AdminProfilePage');
const AdminMaintenancePage = lazyNamed(loadAdminPlatformPages, 'AdminMaintenancePage');

const loadUtilityAndLegalPages = () => import('../pages/legal/UtilityAndLegalPages.jsx');
const SearchPage = lazyNamed(loadUtilityAndLegalPages, 'SearchPage');
const PublicNotificationsPage = lazyNamed(loadUtilityAndLegalPages, 'PublicNotificationsPage');
const PrivacyPolicyPage = lazyNamed(loadUtilityAndLegalPages, 'PrivacyPolicyPage');
const TermsPage = lazyNamed(loadUtilityAndLegalPages, 'TermsPage');
const RefundPolicyPage = lazyNamed(loadUtilityAndLegalPages, 'RefundPolicyPage');
const CookiePolicyPage = lazyNamed(loadUtilityAndLegalPages, 'CookiePolicyPage');
const DisclaimerPage = lazyNamed(loadUtilityAndLegalPages, 'DisclaimerPage');
const AccessibilityPage = lazyNamed(loadUtilityAndLegalPages, 'AccessibilityPage');
const NotFoundPage = lazyNamed(loadUtilityAndLegalPages, 'NotFoundPage');
const ServerErrorPage = lazyNamed(loadUtilityAndLegalPages, 'ServerErrorPage');
const MaintenancePage = lazyNamed(loadUtilityAndLegalPages, 'MaintenancePage');
const OfflinePage = lazyNamed(loadUtilityAndLegalPages, 'OfflinePage');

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
