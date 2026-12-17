import React, { useState, useEffect, Suspense, lazy } from "react";
import {
  BrowserRouter as Router,
  Routes,
  Route,
  useLocation,
  Navigate,
} from "react-router-dom";

import Login from "./components/Login";
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Register = lazy(() => import("./components/Register"));
const ProfileSection = lazy(() => import("./components/ProfileSection"));
const ForgotPassword = lazy(() => import("./components/ForgotPassword"));
const ResetPasswordConfirm = lazy(() => import("./components/ResetPasswordConfirm"));
const Sidebar = lazy(() => import("./components/Sidebar"));
const Accounts = lazy(() => import("./pages/Accounts"));
const Technicians = lazy(() => import("./pages/Technicians"));
const Customer = lazy(() => import("./pages/Customer"));
const Inventory = lazy(() => import("./pages/Inventory"));
const Lead = lazy(() => import("./pages/Lead"));
const Quotation = lazy(() => import("./pages/Quotation"));
const Project = lazy(() => import("./pages/Project"));
const AMC = lazy(() => import("./pages/AMC"));
const AMCServices = lazy(() => import("./pages/AMCServices"));
const TechnicianDashboard = lazy(() => import("./pages/technician/TechnicianDashboard"));
const WorkDesk = lazy(() => import("./pages/technician/WorkDesk"));
const FieldMap = lazy(() => import("./pages/technician/FieldMap"));

const ProductList = lazy(() => import('./components/products/ProductList'));
const ProductForm = lazy(() => import('./components/products/ProductForm'));
const CategoryList = lazy(() => import('./components/products/CategoryList'));
const FollowUp = lazy(() => import("./components/lead/FollowUp"));
const TermsCategoriesList = lazy(() => import("./components/terms_conditions/TermsCategoriesList"));
const TermsCategoryForm = lazy(() => import("./components/terms_conditions/TermsCategoryForm"));
const TermsForm = lazy(() => import("./components/terms_conditions/TermsForm"));

const RolesPage = lazy(() => import("./pages/RolesPage"));
const NotificationsPage = lazy(() => import("./pages/NotificationsPage"));
const TemplatesPage = lazy(() => import("./pages/TemplatesPage"));
const TallyIntegrationPage = lazy(() => import("./pages/TallyIntegrationPage"));
const BillingDetailsList = lazy(() => import("./components/billing/BillingDetailsList"));
const BillingDetailsForm = lazy(() => import("./components/billing/BillingDetailsForm"));
const InvoiceManagement = lazy(() => import("./pages/InvoiceManagement"));
const InvoiceFormView = lazy(() => import("./components/invoice/InvoiceFormView"));
const BillOfSupplyManagement = lazy(() => import("./pages/BillOfSupplyManagement"));
const DeliveryChallanManagement = lazy(() => import("./pages/DeliveryChallanManagement"));
const AdvancePaymentReceiptManagement = lazy(() => import("./pages/AdvancePaymentReceiptManagement"));
const AuditManagement = lazy(() => import("./pages/AuditManagement"));
const DirectSalePage = lazy(() => import("./components/direct_purchase/DirectSalePage"));

function PageLoader() {
  return (
    <div className="flex items-center justify-center min-h-[240px] w-full text-slate-500 font-sans text-sm">
      Loading...
    </div>
  );
}
import { useUserRole } from "./hooks/useAuth";
import { useTechnicianLocationTracker } from "./hooks/useTechnicianLocationTracker";
import { getBaseApiUrl } from "./utils/apiConfig";
import {
  getValidAccessToken,
  isUserLoggedIn,
  isPublicAuthPath,
  verifyBackendSession,
  installBackendAuthGuard,
} from "./utils/authUtils";

installBackendAuthGuard(getBaseApiUrl());

function ProtectedRoute({ children }) {
  const token = getValidAccessToken();
  if (!token) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

function ModuleProtectedRoute({ module, action = "view", children }) {
  const token = getValidAccessToken();
  const baseApi = getBaseApiUrl();
  const { userRole, userInfo, isLoading, hasPermission } = useUserRole(baseApi);

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  if (isLoading && !userInfo) {
    return (
      <div className="flex items-center justify-center min-h-[400px] text-slate-500 font-sans text-sm">
        Verifying permissions...
      </div>
    );
  }

  const roleName = (userRole?.name || userInfo?.role_name || userInfo?.role?.name || "").toLowerCase();
  const isTechnician = roleName === "technician" || roleName.includes("technician") || Boolean(userInfo?.is_technician);

  if (isTechnician) {
    if (module === "projects") {
      return children;
    }
    return <Navigate to="/technician/work-desk" replace />;
  }

  if (!hasPermission(module, action)) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}

function DirectSellRoute({ children }) {
  const token = getValidAccessToken();
  const baseApi = getBaseApiUrl();
  const { userRole, userInfo, isLoading, hasPermission } = useUserRole(baseApi);

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  if (isLoading && !userInfo) {
    return (
      <div className="flex items-center justify-center min-h-[400px] text-slate-500 font-sans text-sm">
        Verifying permissions...
      </div>
    );
  }

  const roleName = (userRole?.name || userInfo?.role_name || userInfo?.role?.name || "").toLowerCase();
  const isTechnician = roleName === "technician" || roleName.includes("technician") || Boolean(userInfo?.is_technician);
  if (isTechnician) {
    return <Navigate to="/technician/work-desk" replace />;
  }

  const allowed =
    hasPermission("leads", "view") ||
    hasPermission("inventory", "view") ||
    hasPermission("customers", "view");
  if (!allowed) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}

function AppRoutes() {
  const location = useLocation();
  const [, setAuthTick] = useState(0);

  // Background GPS tracker runs automatically when a technician logs in / has tab open
  useTechnicianLocationTracker();

  useEffect(() => {
    const handleAuthChange = () => setAuthTick((t) => t + 1);
    window.addEventListener("authChange", handleAuthChange);
    return () => window.removeEventListener("authChange", handleAuthChange);
  }, []);

  useEffect(() => {
    const baseApi = getBaseApiUrl();
    const checkConnectivity = () => {
      if (isUserLoggedIn() && !isPublicAuthPath(location.pathname)) {
        verifyBackendSession(baseApi);
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        checkConnectivity();
      }
    };
    window.addEventListener("focus", checkConnectivity);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.removeEventListener("focus", checkConnectivity);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [location.pathname]);

  const isLoggedIn = isUserLoggedIn();

  const hideLayout =
    !isLoggedIn ||
    isPublicAuthPath(location.pathname);

  const renderRoutes = () => (
    <Routes>
      <Route
        path="/"
        element={isLoggedIn ? <Navigate to="/dashboard" replace /> : <Navigate to="/login" replace />}
      />
      <Route
        path="/login"
        element={<Login />}
      />
      <Route path="/register" element={<Register />} />
      <Route
        path="/dashboard"
        element={
          <ProtectedRoute>
            <Dashboard />
          </ProtectedRoute>
        }
      />
      <Route
        path="/profile"
        element={
          <ProtectedRoute>
            <ProfileSection />
          </ProtectedRoute>
        }
      />
      <Route
        path="/notifications"
        element={
          <ProtectedRoute>
            <NotificationsPage />
          </ProtectedRoute>
        }
      />
      {/* Dedicated Technician Field Routes - Single Unified Work Desk */}
      <Route
        path="/technician/dashboard"
        element={
          <ProtectedRoute>
            <TechnicianDashboard />
          </ProtectedRoute>
        }
      />
      <Route
        path="/technician/work-desk"
        element={
          <ProtectedRoute>
            <WorkDesk />
          </ProtectedRoute>
        }
      />
      <Route
        path="/technician/field-map"
        element={
          <ProtectedRoute>
            <FieldMap />
          </ProtectedRoute>
        }
      />
      <Route
        path="/technicians/map"
        element={<Navigate to="/technician/field-map" replace />}
      />
      <Route
        path="/technician/todays-work"
        element={<Navigate to="/technician/work-desk?filter=today" replace />}
      />
      <Route
        path="/technician/completed-work"
        element={<Navigate to="/technician/work-desk?filter=completed" replace />}
      />

      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/password-reset-confirm/:uid/:token" element={<ResetPasswordConfirm />} />

      {/* Dynamic Role-Protected Routes */}
      <Route
        path="/accounts"
        element={
          <ModuleProtectedRoute module="accounts">
            <Accounts />
          </ModuleProtectedRoute>
        }
      />
      <Route
        path="/technicians"
        element={
          <ProtectedRoute>
            <Technicians />
          </ProtectedRoute>
        }
      />
      <Route
        path="/roles"
        element={
          <ModuleProtectedRoute module="roles">
            <RolesPage />
          </ModuleProtectedRoute>
        }
      />
      <Route
        path="/audit"
        element={
          <ModuleProtectedRoute module="audit">
            <AuditManagement />
          </ModuleProtectedRoute>
        }
      />
      <Route
        path="/customer"
        element={
          <ModuleProtectedRoute module="customers">
            <Customer />
          </ModuleProtectedRoute>
        }
      />
      <Route
        path="/inventory"
        element={
          <ModuleProtectedRoute module="inventory">
            <Inventory />
          </ModuleProtectedRoute>
        }
      />
      <Route
        path="/projects"
        element={
          <ModuleProtectedRoute module="projects">
            <Project />
          </ModuleProtectedRoute>
        }
      />
      <Route
        path="/amc"
        element={
          <ModuleProtectedRoute module="amc">
            <AMC />
          </ModuleProtectedRoute>
        }
      />
      <Route
        path="/amc-services"
        element={
          <ModuleProtectedRoute module="amc">
            <AMCServices />
          </ModuleProtectedRoute>
        }
      />
      <Route
        path="/services"
        element={<Navigate to="/amc-services" replace />}
      />
      <Route
        path="/leads"
        element={
          <ModuleProtectedRoute module="leads">
            <Lead />
          </ModuleProtectedRoute>
        }
      />
      <Route
        path="/quotations"
        element={
          <ModuleProtectedRoute module="quotations">
            <Quotation />
          </ModuleProtectedRoute>
        }
      />
      <Route path="/quotation" element={<Navigate to="/quotations" replace />} />
      <Route
        path="/direct-sell"
        element={
          <DirectSellRoute>
            <DirectSalePage />
          </DirectSellRoute>
        }
      />
      <Route path="/direct-purchase" element={<Navigate to="/direct-sell" replace />} />

      {/* Advance Payment Receipt Routes */}
      <Route
        path="/advance-receipts"
        element={
          <ModuleProtectedRoute module="invoices">
            <AdvancePaymentReceiptManagement />
          </ModuleProtectedRoute>
        }
      />

      {/* Invoice & Billing Routes */}
      <Route
        path="/invoices"
        element={
          <ModuleProtectedRoute module="invoices">
            <InvoiceManagement />
          </ModuleProtectedRoute>
        }
      />
      <Route
        path="/invoices/create"
        element={
          <ModuleProtectedRoute module="invoices" action="create">
            <InvoiceFormView />
          </ModuleProtectedRoute>
        }
      />
      <Route
        path="/invoices/:id/edit"
        element={
          <ModuleProtectedRoute module="invoices" action="edit">
            <InvoiceFormView />
          </ModuleProtectedRoute>
        }
      />
      <Route path="/invoice" element={<Navigate to="/invoices" replace />} />

      {/* Bill of Supply (AMC) Routes */}
      <Route
        path="/bill-of-supply"
        element={
          <ModuleProtectedRoute module="invoices">
            <BillOfSupplyManagement />
          </ModuleProtectedRoute>
        }
      />

      {/* Delivery Challan Routes */}
      <Route
        path="/delivery-challan"
        element={
          <ModuleProtectedRoute module="invoices">
            <DeliveryChallanManagement />
          </ModuleProtectedRoute>
        }
      />

      {/* Product Routes */}
      <Route
        path="/products"
        element={
          <ModuleProtectedRoute module="products">
            <ProductList />
          </ModuleProtectedRoute>
        }
      />
      <Route
        path="/products/add"
        element={
          <ModuleProtectedRoute module="products" action="create">
            <ProductForm />
          </ModuleProtectedRoute>
        }
      />
      <Route
        path="/products/edit/:id"
        element={
          <ModuleProtectedRoute module="products" action="edit">
            <ProductForm />
          </ModuleProtectedRoute>
        }
      />

      {/* Category Routes */}
      <Route
        path="/categories"
        element={
          <ModuleProtectedRoute module="products">
            <CategoryList />
          </ModuleProtectedRoute>
        }
      />
      <Route
        path="/categories/add"
        element={
          <ModuleProtectedRoute module="products" action="create">
            <CategoryList />
          </ModuleProtectedRoute>
        }
      />
      <Route
        path="/categories/edit/:id"
        element={
          <ModuleProtectedRoute module="products" action="edit">
            <CategoryList />
          </ModuleProtectedRoute>
        }
      />

      {/* Follow-up Routes */}
      <Route
        path="/follow-up"
        element={
          <ModuleProtectedRoute module="followups">
            <FollowUp />
          </ModuleProtectedRoute>
        }
      />

      {/* Terms Routes */}
      <Route
        path="/terms"
        element={
          <ModuleProtectedRoute module="terms">
            <TermsCategoriesList />
          </ModuleProtectedRoute>
        }
      />
      <Route
        path="/terms/add-category"
        element={
          <ModuleProtectedRoute module="terms" action="create">
            <TermsCategoryForm />
          </ModuleProtectedRoute>
        }
      />
      <Route
        path="/terms/edit-category/:id"
        element={
          <ModuleProtectedRoute module="terms" action="edit">
            <TermsCategoryForm />
          </ModuleProtectedRoute>
        }
      />
      <Route
        path="/terms/add-term"
        element={
          <ModuleProtectedRoute module="terms" action="create">
            <TermsForm />
          </ModuleProtectedRoute>
        }
      />
      <Route
        path="/terms/edit-term/:id"
        element={
          <ModuleProtectedRoute module="terms" action="edit">
            <TermsForm />
          </ModuleProtectedRoute>
        }
      />

      {/* Message Templates Routes */}
      <Route
        path="/message-templates"
        element={
          <ModuleProtectedRoute module="templates">
            <TemplatesPage />
          </ModuleProtectedRoute>
        }
      />
      <Route path="/templates" element={<Navigate to="/message-templates" replace />} />

      {/* Tally Integration Route */}
      <Route
        path="/tally-integration"
        element={
          <ModuleProtectedRoute module="tally">
            <TallyIntegrationPage />
          </ModuleProtectedRoute>
        }
      />
      <Route
        path="/tally"
        element={<Navigate to="/tally-integration" replace />}
      />

      {/* Billing Details Master Routes */}
      <Route
        path="/billing-details"
        element={
          <ModuleProtectedRoute module="billing">
            <BillingDetailsList />
          </ModuleProtectedRoute>
        }
      />
      <Route
        path="/billing-details/add"
        element={
          <ModuleProtectedRoute module="billing" action="create">
            <BillingDetailsForm />
          </ModuleProtectedRoute>
        }
      />
      <Route
        path="/billing-details/edit/:id"
        element={
          <ModuleProtectedRoute module="billing" action="edit">
            <BillingDetailsForm />
          </ModuleProtectedRoute>
        }
      />

      <Route
        path="*"
        element={isLoggedIn ? <Navigate to="/dashboard" replace /> : <Navigate to="/login" replace />}
      />
    </Routes>
  );

  if (hideLayout) {
    return (
      <div className="min-h-screen w-full font-sans antialiased">
        <Suspense fallback={<PageLoader />}>{renderRoutes()}</Suspense>
      </div>
    );
  }

  return (
    <Suspense fallback={<PageLoader />}>
      <Sidebar>
        <Suspense fallback={<PageLoader />}>{renderRoutes()}</Suspense>
      </Sidebar>
    </Suspense>
  );
}

export default function App() {
  return (
    <Router>
      <AppRoutes />
    </Router>
  );
}