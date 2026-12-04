import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { 
  Activity, 
  Users, 
  FlaskConical, 
  QrCode, 
  FileCheck, 
  CreditCard, 
  Settings, 
  PlusCircle, 
  Search, 
  Bell, 
  CheckCircle2, 
  Clock, 
  Building2, 
  Stethoscope, 
  Printer, 
  Check, 
  FileText,
  Inbox,
  AlertTriangle,
  Trash2,
  Package,
  MessageSquare,
  Shield,
  LogOut,
  UserCheck,
  Menu,
  X
} from 'lucide-react';

import NewPatientModal from './components/NewPatientModal';
import TechnicianEntry from './components/TechnicianEntry';
import ReportModal from './components/ReportModal';
import InventoryView from './components/InventoryView';
import DoctorCommissionView from './components/DoctorCommissionView';
import ThermalReceiptModal from './components/ThermalReceiptModal';
import LoginModal, { type StaffUser } from './components/LoginModal';
import WhatsAppModal from './components/WhatsAppModal';
import AiAssistantView from './components/AiAssistantView';
import EmployeeManagementView from './components/EmployeeManagementView';
import EmployeeAuthScreen from './components/EmployeeAuthScreen';
import TestCatalogManager from './components/TestCatalogManager';
import SuperAdminDashboard from './components/SuperAdminDashboard';
import LabWalletPlansView from './components/LabWalletPlansView';
import { Sparkles, ShieldCheck, UserPlus, BadgeCheck, FolderTree, Crown, Wallet, Image as ImageIcon, ShieldAlert } from 'lucide-react';
import { API_BASE_URL } from './apiConfig';
import {
  initAuthInterceptors,
  getAuthToken,
  clearAuthSession,
  getStoredAuthUser,
  mapEmployeeToUser
} from './utils/auth';
import { validateEmailClient, validatePhoneClient } from './utils/security';

// Register global Bearer token & 401 handler once
initAuthInterceptors();

type ParsedRoute =
  | { kind: 'super-admin'; tab: 'super-admin' | 'super-admin-labs'; rawPath: string }
  | { kind: 'order'; orderNumber: string; rawPath: string }
  | { kind: 'normal'; rawPath: string };

function parseAppRoute(): ParsedRoute {
  if (typeof window === 'undefined') return { kind: 'normal', rawPath: '/' };
  const path = window.location.pathname || '/';
  const search = window.location.search || '';
  const hash = window.location.hash || '';
  const params = new URLSearchParams(search);
  const rawPath = `${path}${search}${hash}`;

  const queryTab = (params.get('tab') || params.get('page') || '').toLowerCase();
  if (
    /^\/(super-admin|superadmin|platform-admin)(\/|$)/i.test(path) ||
    queryTab === 'super-admin' ||
    queryTab === 'super-admin-labs' ||
    /^#\/?(super-admin|superadmin|platform-admin)/i.test(hash)
  ) {
    const isLabs = /\/labs(\/|$)/i.test(path) || queryTab === 'super-admin-labs' || /labs/i.test(hash);
    return {
      kind: 'super-admin',
      tab: isLabs ? 'super-admin-labs' : 'super-admin',
      rawPath
    };
  }

  const orderPathMatch = path.match(/^\/(?:orders?|reports?)\/([^/?#]+)/i);
  const queryOrder = params.get('order') || params.get('report');
  const orderNumber = (orderPathMatch?.[1] || queryOrder || '').trim();
  if (orderNumber) {
    return {
      kind: 'order',
      orderNumber: decodeURIComponent(orderNumber),
      rawPath
    };
  }

  return { kind: 'normal', rawPath };
}

export default function App() {
  const [currentUser, setCurrentUser] = useState<StaffUser | null>(null);
  const [isVerifyingAuth, setIsVerifyingAuth] = useState(true);
  const [authNotice, setAuthNotice] = useState('');
  const [employeeRefreshCount, setEmployeeRefreshCount] = useState(0);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [loginModalInitialTab, setLoginModalInitialTab] = useState<'switch' | 'login' | 'register' | 'profile'>('switch');
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [resetAdminPassword, setResetAdminPassword] = useState('');
  const [resetError, setResetError] = useState('');
  const [isResettingDb, setIsResettingDb] = useState(false);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedOrderForEntry, setSelectedOrderForEntry] = useState<any>(null);
  const [selectedOrderForReport, setSelectedOrderForReport] = useState<any>(null);
  const [selectedOrderForReceipt, setSelectedOrderForReceipt] = useState<any>(null);
  const [selectedOrderForWhatsApp, setSelectedOrderForWhatsApp] = useState<any>(null);
  const [routeAccessError, setRouteAccessError] = useState<{
    code: number;
    title: string;
    message: string;
    attemptedPath: string;
  } | null>(null);
  const [settingsError, setSettingsError] = useState('');

  // 100% Clean Empty Orders State (Real-time data from Cloud Database or Registration)
  const [orders, setOrders] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [techQueueFilter, setTechQueueFilter] = useState<'pending' | 'all'>('pending');
  const [doctorQueueFilter, setDoctorQueueFilter] = useState<'pending' | 'all'>('pending');

  const getFriendlyStatus = (status: string) => {
    if (status === 'APPROVED' || status === 'COMPLETED') return 'Verified & Ready';
    if (status === 'IN_LAB' || status === 'PENDING_APPROVAL') return 'Ready for Doctor';
    return 'Waiting Readings';
  };

  // Real Lab Settings & SaaS Subscription State loaded from Neon PostgreSQL Tenant Table
  const defaultLabSettings = {
    labCode: 'LAB01',
    labName: 'City Care Pathology & Diagnostics',
    licenseNo: 'NABL-2026-908',
    phone: '9876543210',
    email: 'central@citypathlab.com',
    address: 'Sector 14, Main Diagnostic Hub, Delhi - 110001',
    logoUrl: '' as string,
    enableDoctorCommission: true,
    allowTechReportApproval: false,
    allowTechPatientRegistration: true,
    allowTechCatalogEdit: false,
    allInOneLabMode: false,
    subscriptionPlan: 'TRIAL',
    subscriptionStatus: 'ACTIVE',
    daysRemaining: 365,
    isPlanActive: true,
    walletBalance: 0
  };
  const [labSettings, setLabSettings] = useState(defaultLabSettings);
  const [settingsForm, setSettingsForm] = useState(defaultLabSettings);
  const [isSavingSettings, setIsSavingSettings] = useState(false);

  const applyTenantToSettings = (t: any) => {
    if (!t || !t.labName) return;
    const next = {
      labCode: t.labCode || 'LAB01',
      labName: t.labName,
      licenseNo: t.licenseNo || '',
      phone: t.phone || '',
      email: t.email || '',
      address: t.address || '',
      logoUrl: t.logoUrl || '',
      enableDoctorCommission: t.enableDoctorCommission !== false,
      allowTechReportApproval: Boolean(t.allowTechReportApproval),
      allowTechPatientRegistration: t.allowTechPatientRegistration !== false,
      allowTechCatalogEdit: Boolean(t.allowTechCatalogEdit),
      allInOneLabMode: Boolean(t.allInOneLabMode),
      subscriptionPlan: t.subscriptionPlan || 'TRIAL',
      subscriptionStatus: t.subscriptionStatus || 'ACTIVE',
      daysRemaining: typeof t.daysRemaining === 'number' ? t.daysRemaining : 365,
      isPlanActive: t.isPlanActive !== false,
      walletBalance: typeof t.walletBalance === 'number' ? t.walletBalance : 0
    };
    setLabSettings(next);
    setSettingsForm(next);
  };

  const effectiveAllowedTabs = useMemo(() => {
    if (!currentUser) return [];
    let tabs = [...(currentUser.allowedTabs || [])];

    if (currentUser.role !== 'SUPER_ADMIN' && currentUser.role !== 'LAB_ADMIN') {
      if (labSettings.allInOneLabMode) {
        tabs = [
          'dashboard',
          'patients',
          'samples',
          'technician',
          'pathologist',
          'catalog',
          'inventory',
          'doctors',
          'billing',
          'ai-assistant'
        ];
      } else if (currentUser.role === 'TECHNICIAN') {
        if (labSettings.allowTechPatientRegistration) {
          if (!tabs.includes('patients')) tabs.push('patients');
          if (!tabs.includes('billing')) tabs.push('billing');
        }
        if (labSettings.allowTechReportApproval && !tabs.includes('pathologist')) {
          tabs.push('pathologist');
        }
        if (labSettings.allowTechCatalogEdit && !tabs.includes('catalog')) {
          tabs.push('catalog');
        }
      }
    }

    if (!labSettings.enableDoctorCommission) {
      tabs = tabs.filter((id) => id !== 'doctors');
    }
    return tabs;
  }, [
    currentUser,
    labSettings.enableDoctorCommission,
    labSettings.allowTechReportApproval,
    labSettings.allowTechPatientRegistration,
    labSettings.allowTechCatalogEdit,
    labSettings.allInOneLabMode
  ]);

  const canAddPatient = useMemo(() => {
    if (!currentUser) return false;
    return (
      ['LAB_ADMIN', 'SUPER_ADMIN', 'RECEPTIONIST', 'PHLEBOTOMIST'].includes(currentUser.role) ||
      labSettings.allInOneLabMode ||
      (currentUser.role === 'TECHNICIAN' && labSettings.allowTechPatientRegistration)
    );
  }, [currentUser, labSettings.allInOneLabMode, labSettings.allowTechPatientRegistration]);

  const displayedOrders = useMemo(() => {
    if (!searchQuery.trim()) return orders;
    const q = searchQuery.toLowerCase().trim();
    return orders.filter(o => 
      o.uhid?.toLowerCase().includes(q) ||
      o.patient?.toLowerCase().includes(q) ||
      o.phone?.toLowerCase().includes(q) ||
      o.barcode?.toLowerCase().includes(q) ||
      o.id?.toLowerCase().includes(q) ||
      o.doctor?.toLowerCase().includes(q) ||
      o.tests?.toLowerCase().includes(q)
    );
  }, [orders, searchQuery]);

  // Fetch real orders & lab settings from Cloud DB when authenticated
  const fetchOrders = async () => {
    if (!getAuthToken()) return;
    try {
      const res = await axios.get(`${API_BASE_URL}/api/orders`);
      if (Array.isArray(res.data)) {
        setOrders(res.data);
      }
    } catch (e) {
      console.error('Could not load orders:', e);
    }
  };

  const fetchSettings = async () => {
    if (!getAuthToken()) return;
    try {
      const res = await axios.get(`${API_BASE_URL}/api/settings`);
      if (res.data && res.data.labName) {
        applyTenantToSettings(res.data);
      }
    } catch (e) {
      console.error('Could not load lab settings:', e);
    }
  };

  const applyRouteGuardForUser = async (user: StaffUser) => {
    const route = parseAppRoute();
    if (route.kind === 'super-admin') {
      if (user.role === 'SUPER_ADMIN') {
        setRouteAccessError(null);
        setActiveTab(route.tab);
      } else {
        setRouteAccessError({
          code: 403,
          title: 'Access Denied — Super Admin Console Restricted',
          message: `Role '${user.role}' does not have permission to open Platform Super Admin pages (${route.rawPath}).`,
          attemptedPath: route.rawPath
        });
      }
      return;
    }

    if (route.kind === 'order') {
      if (user.role === 'SUPER_ADMIN') {
        setRouteAccessError({
          code: 403,
          title: 'Access Restricted',
          message: 'Super Admin platform account cannot open private patient clinical reports directly.',
          attemptedPath: route.rawPath
        });
        return;
      }
      try {
        const res = await axios.get(`${API_BASE_URL}/api/orders/${encodeURIComponent(route.orderNumber)}`);
        setRouteAccessError(null);
        if (res.data?.id) {
          setSelectedOrderForReport(res.data);
        }
      } catch (err: any) {
        setSelectedOrderForReport(null);
        setRouteAccessError({
          code: err?.response?.status || 404,
          title: 'Access Denied — Patient / Report Outside Your Laboratory',
          message:
            err?.response?.data?.error ||
            `Patient order or report "${route.orderNumber}" belongs to another laboratory or does not exist.`,
          attemptedPath: route.rawPath
        });
      }
      return;
    }

    setRouteAccessError(null);
  };

  // Verify live employee session on startup & listen for session expiry
  useEffect(() => {
    const verifySession = async () => {
      const token = getAuthToken();
      if (!token) {
        setIsVerifyingAuth(false);
        return;
      }
      try {
        const res = await axios.get(`${API_BASE_URL}/api/auth/me`);
        if (res.data?.success && res.data?.user) {
          const verified = mapEmployeeToUser(res.data.user);
          localStorage.setItem('plms_current_user', JSON.stringify(verified));
          setCurrentUser(verified);
          if (verified.tenant) applyTenantToSettings(verified.tenant);
          if (verified.role === 'SUPER_ADMIN') {
            const route = parseAppRoute();
            setActiveTab(route.kind === 'super-admin' ? route.tab : 'super-admin');
          } else if (!verified.allowedTabs.includes('dashboard')) {
            setActiveTab(verified.allowedTabs[0] || 'dashboard');
          }
          await applyRouteGuardForUser(verified);
        } else {
          clearAuthSession();
        }
      } catch (err: any) {
        const errStatus = err?.response?.status;
        if (errStatus === 401 || errStatus === 403) {
          clearAuthSession();
          if (err?.response?.data?.error) {
            setAuthNotice(err.response.data.error);
          }
        } else {
          // Keep cached user when backend was momentarily waking up / offline
          const cached = getStoredAuthUser();
          if (cached) {
            setCurrentUser(cached);
          }
        }
      } finally {
        setIsVerifyingAuth(false);
      }
    };

    verifySession();

    const handleExpired = (ev: any) => {
      setCurrentUser(null);
      setOrders([]);
      setRouteAccessError(null);
      setAuthNotice(ev?.detail || 'Your employee session expired. Please authenticate again.');
    };
    const handlePopState = () => {
      const stored = getStoredAuthUser();
      if (stored) {
        applyRouteGuardForUser(stored);
      }
    };
    window.addEventListener('plms:auth-expired', handleExpired);
    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('plms:auth-expired', handleExpired);
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  // Keep Render/Neon backend warm while operator tab is open so idle pauses don't fail requests
  useEffect(() => {
    if (!currentUser) return;
    let lastPingAt = Date.now();
    const pingHealth = () => {
      lastPingAt = Date.now();
      fetch(`${API_BASE_URL}/api/health`).catch(() => {});
    };

    const intervalId = window.setInterval(pingHealth, 8 * 60 * 1000);
    const onVisibleOrFocus = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastPingAt > 3 * 60 * 1000) {
        pingHealth();
      }
    };
    window.addEventListener('focus', onVisibleOrFocus);
    document.addEventListener('visibilitychange', onVisibleOrFocus);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', onVisibleOrFocus);
      document.removeEventListener('visibilitychange', onVisibleOrFocus);
    };
  }, [currentUser?.id]);

  useEffect(() => {
    if (currentUser) {
      if (currentUser.tenant) applyTenantToSettings(currentUser.tenant);
      if (currentUser.role !== 'SUPER_ADMIN') {
        fetchOrders();
        fetchSettings();
      }
    }
  }, [currentUser?.id]);

  const handlePatientRegistered = async (newOrder: any) => {
    // Deduplicate optimistic item, then fetch canonical Cloud DB state
    setOrders(prev => [newOrder, ...prev.filter(o => o.id !== newOrder.id)]);
    await fetchOrders();
  };

  const handleResultsSubmitted = async (orderId: string, results: any[], notes?: string) => {
    await axios.put(`${API_BASE_URL}/api/orders/${orderId}/results`, { results, notes });
    await fetchOrders();
    setSelectedOrderForEntry(null);
  };

  const navigateToTab = (tabId: string) => {
    setRouteAccessError(null);
    setActiveTab(tabId);
    setSelectedOrderForEntry(null);
    setIsMobileSidebarOpen(false);
    if (typeof window !== 'undefined') {
      if (tabId === 'super-admin') {
        window.history.pushState(null, '', '/super-admin');
      } else if (tabId === 'super-admin-labs') {
        window.history.pushState(null, '', '/super-admin/labs');
      } else if (window.location.pathname !== '/' || window.location.search || window.location.hash) {
        window.history.pushState(null, '', '/');
      }
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingSettings) return;
    setSettingsError('');
    if (!settingsForm.labName || settingsForm.labName.trim().length < 3) {
      setSettingsError('Laboratory Legal Name must be at least 3 characters.');
      return;
    }
    if (!validatePhoneClient(settingsForm.phone)) {
      setSettingsError('Please enter a valid 10-13 digit Central Phone number.');
      return;
    }
    if (settingsForm.email?.trim() && !validateEmailClient(settingsForm.email)) {
      setSettingsError('Please enter a valid Lab Contact Email address.');
      return;
    }
    setIsSavingSettings(true);
    try {
      const res = await axios.put(`${API_BASE_URL}/api/settings`, settingsForm);
      if (res.data?.settings) {
        applyTenantToSettings(res.data.settings);
      }
      alert(res.data?.message || 'Laboratory settings saved permanently to Cloud PostgreSQL!');
    } catch (err: any) {
      setSettingsError(err?.response?.data?.error || 'Failed to save laboratory settings.');
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleResetDatabase = () => {
    setResetAdminPassword('');
    setResetError('');
    setIsResetModalOpen(true);
  };

  const confirmResetDatabase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetAdminPassword) {
      setResetError('Enter your Administrator password to confirm database wipe.');
      return;
    }
    setIsResettingDb(true);
    setResetError('');
    try {
      await axios.delete(`${API_BASE_URL}/api/orders/clean-all`, {
        data: { adminPassword: resetAdminPassword }
      });
      setOrders([]);
      setIsResetModalOpen(false);
      setResetAdminPassword('');
      alert('✅ All records successfully cleaned and inventory reset under verified Admin password!');
      await fetchOrders();
    } catch (err: any) {
      const msg = err.response?.data?.error || err.message || 'Failed to wipe database';
      setResetError(msg);
    } finally {
      setIsResettingDb(false);
    }
  };

  const handleApproveReport = async (orderId: string) => {
    try {
      await axios.put(`${API_BASE_URL}/api/orders/${orderId}/approve`);
      await fetchOrders();
      alert('Report APPROVED & Digitally Signed by Pathologist!');
    } catch (err: any) {
      const msg = err.response?.data?.error || err.message;
      alert(`Approval error: ${msg}`);
    }
  };

  const handleLogout = async () => {
    try {
      await axios.post(`${API_BASE_URL}/api/auth/logout`);
    } catch {}
    clearAuthSession();
    setCurrentUser(null);
    setOrders([]);
    setLabSettings(defaultLabSettings);
    setSettingsForm(defaultLabSettings);
    setSelectedOrderForEntry(null);
    setSelectedOrderForReport(null);
    setRouteAccessError(null);
    setIsMobileSidebarOpen(false);
    setActiveTab('dashboard');
    setAuthNotice('');
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', '/');
    }
  };

  if (isVerifyingAuth) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-white space-y-3">
        <div className="p-3 bg-blue-600 rounded-2xl animate-pulse">
          <FlaskConical className="h-8 w-8 text-white" />
        </div>
        <p className="text-sm font-bold tracking-wide">Verifying Employee Authentication Session...</p>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <EmployeeAuthScreen
        sessionNotice={authNotice}
        onAuthenticated={(user) => {
          setAuthNotice('');
          setCurrentUser(user);
          if (user.tenant) applyTenantToSettings(user.tenant);
          if (user.role === 'SUPER_ADMIN') {
            const route = parseAppRoute();
            const targetTab = route.kind === 'super-admin' ? route.tab : 'super-admin';
            setActiveTab(targetTab);
            if (typeof window !== 'undefined' && route.kind !== 'super-admin') {
              window.history.replaceState(null, '', '/super-admin');
            }
          } else if (!user.allowedTabs.includes('dashboard')) {
            setActiveTab(user.allowedTabs[0] || 'dashboard');
          } else {
            setActiveTab('dashboard');
          }
          applyRouteGuardForUser(user);
        }}
      />
    );
  }

  return (
    <div className="flex h-screen w-full overflow-hidden bg-slate-50 font-sans text-slate-800 relative">
      
      {/* MOBILE DRAWER BACKDROP */}
      {isMobileSidebarOpen && (
        <div
          onClick={() => setIsMobileSidebarOpen(false)}
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px] z-30 md:hidden"
        />
      )}

      {/* 1. SIDEBAR (Responsive Drawer on Mobile, Fixed Column on Desktop) */}
      <aside className={`fixed inset-y-0 left-0 z-40 w-64 md:static md:w-60 bg-slate-900 text-slate-100 flex flex-col justify-between shadow-xl shrink-0 transform transition-transform duration-200 ease-in-out ${isMobileSidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}`}>
        <div className="flex-1 flex flex-col min-h-0">
          <div className="p-5 border-b border-slate-800 flex items-center justify-between space-x-2 shrink-0">
            <div className="flex items-center space-x-3 min-w-0">
              {currentUser.role !== 'SUPER_ADMIN' && labSettings.logoUrl ? (
                <img
                  src={labSettings.logoUrl}
                  alt={labSettings.labName}
                  className="h-10 w-10 rounded-xl bg-white object-contain p-0.5 shadow-lg shrink-0"
                />
              ) : (
                <div className="bg-blue-600 p-2.5 rounded-xl shadow-lg shadow-blue-500/30 shrink-0">
                  {currentUser.role === 'SUPER_ADMIN' ? <Crown className="h-6 w-6 text-amber-300" /> : <FlaskConical className="h-6 w-6 text-white" />}
                </div>
              )}
              <div className="min-w-0">
                <h1 className="font-bold text-base tracking-wide text-white truncate">
                  {currentUser.role === 'SUPER_ADMIN' ? 'PathoCare' : labSettings.labName}
                </h1>
                <p className="text-[11px] text-blue-400 font-medium truncate">
                  {currentUser.role === 'SUPER_ADMIN' ? 'Super Admin Platform' : `${labSettings.labCode} • Cloud LIMS`}
                </p>
              </div>
            </div>
            <button
              onClick={() => setIsMobileSidebarOpen(false)}
              className="md:hidden p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 cursor-pointer"
              aria-label="Close Navigation"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav className="p-3 space-y-1.5 flex-1 overflow-y-auto">
            {[
              { id: 'super-admin', label: 'Super Admin', icon: Crown },
              { id: 'super-admin-labs', label: 'Labs', icon: Building2 },
              { id: 'dashboard', label: "Today's Desk", icon: Activity },
              { id: 'patients', label: 'Patients List', icon: Users },
              { id: 'samples', label: 'Sample Barcodes', icon: QrCode },
              { id: 'technician', label: 'Enter Test Values', icon: FlaskConical },
              { id: 'pathologist', label: labSettings.allowTechReportApproval ? 'Verify & Print PDF' : 'Doctor Sign & PDF', icon: FileCheck },
              { id: 'ai-assistant', label: 'AI Report Helper', icon: Sparkles },
              { id: 'catalog', label: 'Tests & PDF Upload', icon: FolderTree },
              { id: 'inventory', label: 'Lab Stock / Vials', icon: Package },
              { id: 'doctors', label: 'Doctor Commission', icon: Stethoscope },
              { id: 'billing', label: 'Bills & Receipts', icon: CreditCard },
              { id: 'staff', label: 'Staff & Payroll', icon: ShieldCheck },
              { id: 'wallet', label: 'Wallet & Plans', icon: Wallet },
              { id: 'settings', label: 'Lab Name & Setup', icon: Settings },
            ]
              .filter(item => effectiveAllowedTabs.includes(item.id))
              .map((item) => {
              const Icon = item.icon;
              const isActive = (activeTab === item.id) && !selectedOrderForEntry;
              return (
                <button
                  key={item.id}
                  onClick={() => navigateToTab(item.id)}
                  className={`w-full flex items-center space-x-3 px-4 py-3 rounded-lg text-sm font-medium transition-all cursor-pointer ${
                    isActive 
                      ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30' 
                      : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                  }`}
                >
                  <Icon className="h-5 w-5 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-800 bg-slate-950/50 shrink-0">
          <div className="flex items-center space-x-3">
            <Building2 className="h-8 w-8 text-slate-400 shrink-0" />
            <div className="overflow-hidden min-w-0">
              <p className="text-xs font-semibold text-white truncate">
                {currentUser.role === 'SUPER_ADMIN' ? 'Multi-Lab Platform' : (labSettings.labName || 'Pathology Lab')}
              </p>
              <p className="text-[10px] text-emerald-400 font-medium truncate">
                {currentUser.role === 'SUPER_ADMIN'
                  ? '● Super Admin Active'
                  : `● ${labSettings.subscriptionPlan} • ${labSettings.daysRemaining}d left`}
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* 2. MAIN CONTENT AREA */}
      <main className="flex-1 min-w-0 flex flex-col overflow-hidden">
        
        {/* Top Header */}
        <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-3 sm:px-6 z-10 shrink-0 gap-2 sm:gap-3">
          <div className="flex items-center space-x-2.5 sm:space-x-3 flex-1 min-w-0 overflow-hidden">
            <button
              onClick={() => setIsMobileSidebarOpen(true)}
              className="md:hidden p-2 -ml-1 text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer shrink-0"
              aria-label="Open Navigation Menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h2 className="text-sm sm:text-base lg:text-lg font-bold text-slate-800 capitalize truncate">
              {selectedOrderForEntry ? 'Enter Test Values' : (
                activeTab === 'super-admin' ? 'Super Admin Console' :
                activeTab === 'super-admin-labs' ? 'Labs, Subscriptions & Revenue' :
                activeTab === 'dashboard' ? "Today's Lab Desk" :
                activeTab === 'patients' ? 'Registered Patients' :
                activeTab === 'samples' ? 'Sample & Barcodes' :
                activeTab === 'technician' ? 'Enter Test Values' :
                activeTab === 'pathologist' ? (labSettings.allowTechReportApproval ? 'Verify & Print PDF' : 'Doctor Sign & PDF') :
                activeTab === 'ai-assistant' ? 'AI Report Helper' :
                activeTab === 'catalog' ? 'Lab Tests & PDF Upload' :
                activeTab === 'inventory' ? 'Lab Stock / Vials' :
                activeTab === 'doctors' ? 'Doctor Commissions' :
                activeTab === 'billing' ? 'Bills & Receipts' : 
                activeTab === 'staff' ? 'Staff & Payroll' :
                activeTab === 'wallet' ? 'Lab Wallet & Subscriptions' : 'Lab Name & Setup'
              )}
            </h2>
            {currentUser.role === 'LAB_ADMIN' && (
              <button
                type="button"
                onClick={() => setActiveTab('wallet')}
                className={`hidden sm:inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border shrink-0 cursor-pointer transition ${
                  labSettings.isPlanActive
                    ? 'bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-100'
                    : 'bg-rose-50 text-rose-700 border-rose-300 animate-pulse'
                }`}
                title="Open Lab Wallet & Subscription Plans"
              >
                <Wallet className="h-3 w-3" />
                <span>₹{(labSettings.walletBalance || 0).toLocaleString('en-IN')} • {labSettings.daysRemaining}d</span>
              </button>
            )}
          </div>

          <div className="flex items-center space-x-2 shrink-0">
            {currentUser.role !== 'SUPER_ADMIN' && (
              <div className="relative hidden lg:block">
                <Search className="h-4 w-4 absolute left-2.5 top-2.5 text-slate-400" />
                <input 
                  type="text" 
                  placeholder="Search UHID / Phone..." 
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-8 pr-6 py-1.5 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 w-36 lg:w-44 2xl:w-52 bg-slate-50"
                />
                {searchQuery && (
                  <button 
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2 top-2 text-slate-400 hover:text-slate-700 text-xs font-bold"
                    title="Clear search"
                  >
                    ✕
                  </button>
                )}
              </div>
            )}
            
            <button className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-full relative">
              <Bell className="h-5 w-5" />
              <span className="absolute top-1 right-1 h-2 w-2 bg-red-500 rounded-full"></span>
            </button>

            {/* Staff Role Switcher & User Profile Menu */}
            <div className="flex items-center space-x-2 shrink-0 pl-2 border-l border-slate-200">
              {currentUser.role === 'LAB_ADMIN' && (
                <button
                  onClick={() => {
                    setLoginModalInitialTab('register');
                    setIsLoginModalOpen(true);
                  }}
                  className="hidden 2xl:flex items-center space-x-1 px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-bold transition cursor-pointer"
                  title="Add New Employee (Doctor, Tech, Receptionist)"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>+ Add Employee</span>
                </button>
              )}

              <button
                onClick={() => {
                  setLoginModalInitialTab('profile');
                  setIsLoginModalOpen(true);
                }}
                className="hidden 2xl:flex items-center space-x-1 px-2 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition cursor-pointer"
                title="My Employee ID Card, Attendance & Change Password"
              >
                <BadgeCheck className="h-3.5 w-3.5 text-blue-600" />
                <span>{currentUser.empCode || 'My ID'}</span>
              </button>

              <div 
                onClick={() => {
                  setLoginModalInitialTab('switch');
                  setIsLoginModalOpen(true);
                }}
                className="flex items-center space-x-2 cursor-pointer hover:bg-slate-50 p-1 rounded-xl transition"
                title="Switch Authenticated Employee"
              >
                <div className={`h-8 w-8 rounded-full ${currentUser?.color || 'bg-slate-800'} text-white flex items-center justify-center font-bold text-xs shadow-sm`}>
                  {currentUser?.name ? currentUser.name.split(' ').map((n: string) => n[0]).join('').slice(0, 2) : 'US'}
                </div>
                <div className="hidden sm:block text-left">
                  <div className="flex items-center space-x-1">
                    <p className="text-xs font-bold text-slate-800 truncate max-w-[120px]">{currentUser?.name}</p>
                    <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold border ${currentUser?.badge || 'bg-slate-100'}`}>
                      {currentUser?.role}
                    </span>
                  </div>
                  <p className="text-[10px] text-blue-600 font-semibold flex items-center space-x-0.5">
                    <span>Switch Account</span>
                    <span>▾</span>
                  </p>
                </div>
              </div>

              <button
                onClick={handleLogout}
                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                title="Log Out of Employee Session"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Dynamic Body */}
        <div className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden p-3 sm:p-6 space-y-5 sm:space-y-6">
          
          {/* Subscription Expiry Alert Banner */}
          {currentUser.role !== 'SUPER_ADMIN' && !labSettings.isPlanActive && (
            <div className="bg-rose-50 border border-rose-300 text-rose-900 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
              <div className="flex items-center space-x-2.5">
                <AlertTriangle className="h-5 w-5 text-rose-600 shrink-0" />
                <div>
                  <p className="text-xs sm:text-sm font-bold">
                    {labSettings.subscriptionStatus === 'SUSPENDED'
                      ? 'Laboratory Workspace Suspended by Super Admin'
                      : 'Your Laboratory Premium Plan Has Expired'}
                  </p>
                  <p className="text-[11px] text-rose-700">
                    New orders and test updates are paused. Recharge Wallet &amp; activate 3M (₹1,299), 6M (₹2,199), or 12M (₹4,199).
                  </p>
                </div>
              </div>
              {currentUser.role === 'LAB_ADMIN' && (
                <button
                  type="button"
                  onClick={() => setActiveTab('wallet')}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg cursor-pointer shrink-0"
                >
                  Open Wallet &amp; Renew Plan →
                </button>
              )}
            </div>
          )}

          {/* Mobile Search Bar */}
          {!selectedOrderForEntry && currentUser.role !== 'SUPER_ADMIN' && (
            <div className="lg:hidden relative">
              <Search className="h-4 w-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search UHID, Name, Phone or Barcode..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-8 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-700 text-xs font-bold"
                  title="Clear search"
                >
                  ✕
                </button>
              )}
            </div>
          )}

          {/* UNAUTHORIZED ROUTE OR CROSS-TENANT BLOCK GUARD */}
          {routeAccessError ? (
            <div role="alert" className="bg-white border-2 border-rose-300 rounded-2xl p-6 sm:p-8 max-w-xl mx-auto shadow-lg text-center space-y-4 my-6">
              <div className="inline-flex p-3.5 rounded-2xl bg-rose-100 text-rose-700">
                <ShieldAlert className="h-8 w-8" />
              </div>
              <div className="space-y-1.5">
                <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                  HTTP {routeAccessError.code} • Access Restricted
                </span>
                <h3 className="text-lg font-extrabold text-slate-900">{routeAccessError.title}</h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{routeAccessError.message}</p>
              </div>
              <button
                type="button"
                onClick={() => navigateToTab(currentUser.role === 'SUPER_ADMIN' ? 'super-admin' : (effectiveAllowedTabs[0] || 'dashboard'))}
                className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer"
              >
                ← Go Back to Safe Workspace
              </button>
            </div>
          ) : (activeTab === 'super-admin' || activeTab === 'super-admin-labs') && currentUser.role === 'SUPER_ADMIN' ? (
            <SuperAdminDashboard
              viewMode={activeTab === 'super-admin-labs' ? 'labs' : 'overview'}
              onOpenLabsList={() => navigateToTab('super-admin-labs')}
            />
          ) : selectedOrderForEntry ? (
            <TechnicianEntry 
              order={selectedOrderForEntry}
              onBack={() => setSelectedOrderForEntry(null)}
              onSubmitResults={handleResultsSubmitted}
            />
          ) : (
            <>
              {/* TAB 1: DASHBOARD */}
              {activeTab === 'dashboard' && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-bold text-slate-800">Daily Lab Workflow</h3>
                      <p className="text-xs text-slate-500">Follow Steps 1 to 4 below — register patient, enter values, doctor signs &amp; prints PDF</p>
                    </div>
                    <div className="flex flex-wrap gap-2 sm:gap-3">
                      {orders.length > 0 && (currentUser.role === 'LAB_ADMIN' || currentUser.role === 'SUPER_ADMIN') && (
                        <button 
                          onClick={handleResetDatabase}
                          title="Reset all test records to start empty"
                          className="flex items-center space-x-1.5 bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 px-3 py-2 rounded-lg text-xs font-semibold transition cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Reset Test Data</span>
                        </button>
                      )}
                      {canAddPatient && (
                        <button 
                          onClick={() => setIsModalOpen(true)}
                          className="flex items-center space-x-2 bg-blue-600 text-white px-4 py-2 rounded-lg text-xs sm:text-sm font-bold hover:bg-blue-700 shadow-md shadow-blue-500/20 transition cursor-pointer"
                        >
                          <PlusCircle className="h-4 w-4" />
                          <span>+ New Patient &amp; Bill</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* SIMPLE 4-STEP PATHOLOGY FLOW CARDS */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                    <button
                      type="button"
                      disabled={!canAddPatient}
                      onClick={() => canAddPatient && setIsModalOpen(true)}
                      className={`bg-white p-4 rounded-xl border-2 shadow-sm flex items-center justify-between text-left transition group ${
                        canAddPatient
                          ? 'border-blue-100 hover:border-blue-400 cursor-pointer'
                          : 'border-slate-200 opacity-60 cursor-not-allowed'
                      }`}
                    >
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600">Step 1 • Reception</span>
                        <h4 className="text-sm font-bold text-slate-900 mt-0.5">Register &amp; Bill</h4>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {canAddPatient ? `${orders.length} patients today` : 'Reception / Admin only'}
                        </p>
                      </div>
                      <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600 group-hover:bg-blue-600 group-hover:text-white transition shrink-0">
                        <PlusCircle className="h-5 w-5" />
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab('samples')}
                      className="bg-white p-4 rounded-xl border border-slate-200 hover:border-purple-300 shadow-sm flex items-center justify-between text-left transition cursor-pointer group"
                    >
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600">Step 2 • Sample Vial</span>
                        <h4 className="text-sm font-bold text-slate-900 mt-0.5">Collect Sample</h4>
                        <p className="text-[11px] text-slate-500 mt-0.5">{orders.filter(o => o.status === 'SAMPLE_COLLECTED').length} waiting lab readings</p>
                      </div>
                      <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600 shrink-0">
                        <QrCode className="h-5 w-5" />
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab('technician')}
                      className="bg-white p-4 rounded-xl border border-slate-200 hover:border-purple-400 shadow-sm flex items-center justify-between text-left transition cursor-pointer group"
                    >
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-purple-600">Step 3 • Lab Tech</span>
                        <h4 className="text-sm font-bold text-slate-900 mt-0.5">Enter Test Values</h4>
                        <p className="text-[11px] text-slate-500 mt-0.5">Auto-next cursor • No Enter key</p>
                      </div>
                      <div className="p-2.5 rounded-xl bg-purple-50 text-purple-600 shrink-0">
                        <FlaskConical className="h-5 w-5" />
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab('pathologist')}
                      className="bg-white p-4 rounded-xl border border-slate-200 hover:border-emerald-400 shadow-sm flex items-center justify-between text-left transition cursor-pointer group"
                    >
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">Step 4 • Doctor</span>
                        <h4 className="text-sm font-bold text-slate-900 mt-0.5">Sign &amp; Print PDF</h4>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {orders.filter(o => o.status === 'IN_LAB' || o.status === 'PENDING_APPROVAL').length} ready to sign • {orders.filter(o => o.status === 'APPROVED' || o.status === 'COMPLETED').length} ready PDF
                        </p>
                      </div>
                      <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600 shrink-0">
                        <CheckCircle2 className="h-5 w-5" />
                      </div>
                    </button>
                  </div>

                  {/* ACTIVE ORDERS TABLE */}
                  <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                    <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="font-bold text-slate-800 text-sm">Today's Patient Queue (Click Button for Next Step)</h4>
                        <p className="text-xs text-slate-400">Each patient shows the exact next action button (Enter Values → Doctor Sign → Print PDF)</p>
                      </div>
                      <span className="text-xs font-bold text-blue-600 bg-blue-50 px-2.5 py-1 rounded-full shrink-0">
                        {orders.length} Total Orders
                      </span>
                    </div>

                    {orders.length === 0 ? (
                      <div className="py-12 text-center text-slate-400">
                        <Inbox className="h-10 w-10 mx-auto text-slate-300 mb-2" />
                        <p className="font-semibold text-slate-600 text-sm">No Patients Registered Yet</p>
                        <p className="text-xs text-slate-400 mt-0.5">Click "+ New Patient & Bill" button above to add your first patient.</p>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[740px] text-left text-sm text-slate-600">
                          <thead className="bg-slate-50 text-[11px] uppercase font-semibold text-slate-500 border-b border-slate-200">
                            <tr>
                              <th className="py-3 px-4">Order ID</th>
                              <th className="py-3 px-4">Patient Name</th>
                              <th className="py-3 px-4">Tests Ordered</th>
                              <th className="py-3 px-4">Barcode</th>
                              <th className="py-3 px-4">Current Stage</th>
                              <th className="py-3 px-4">Next Step Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {displayedOrders.map((row) => {
                              const isApproved = row.status === 'APPROVED' || row.status === 'COMPLETED';
                              const isReadyForDoc = row.status === 'IN_LAB' || row.status === 'PENDING_APPROVAL';
                              const canSign =
                                currentUser.role === 'PATHOLOGIST' ||
                                currentUser.role === 'LAB_ADMIN' ||
                                currentUser.role === 'SUPER_ADMIN' ||
                                labSettings.allInOneLabMode ||
                                (currentUser.role === 'TECHNICIAN' && labSettings.allowTechReportApproval);

                              return (
                              <tr key={row.id} className="hover:bg-slate-50/70 transition">
                                <td className="py-3 px-4 font-medium text-slate-800 whitespace-nowrap">{row.id}</td>
                                <td className="py-3 px-4 font-medium text-slate-700">{row.patient}</td>
                                <td className="py-3 px-4 text-slate-600 max-w-xs truncate">{row.tests}</td>
                                <td className="py-3 px-4 font-mono text-xs text-blue-600 font-semibold whitespace-nowrap">{row.barcode}</td>
                                <td className="py-3 px-4">
                                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium border whitespace-nowrap ${row.badge}`}>
                                    {getFriendlyStatus(row.status)}
                                  </span>
                                </td>
                                <td className="py-3 px-4">
                                  <div className="flex items-center space-x-2 whitespace-nowrap">
                                    {isApproved ? (
                                      <>
                                        <button
                                          onClick={() => setSelectedOrderForReport(row)}
                                          className="text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 rounded-md transition cursor-pointer flex items-center space-x-1 shadow-xs"
                                        >
                                          <FileText className="h-3.5 w-3.5" />
                                          <span>Print PDF</span>
                                        </button>
                                        <button
                                          onClick={() => setSelectedOrderForWhatsApp(row)}
                                          className="text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1.5 rounded-md border border-emerald-200 transition cursor-pointer"
                                          title="Send report on WhatsApp / SMS"
                                        >
                                          WhatsApp
                                        </button>
                                      </>
                                    ) : isReadyForDoc ? (
                                      <>
                                        {canSign ? (
                                          <button
                                            onClick={() => handleApproveReport(row.id)}
                                            className="text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 px-3 py-1.5 rounded-md transition cursor-pointer flex items-center space-x-1 shadow-xs"
                                          >
                                            <FileCheck className="h-3.5 w-3.5" />
                                            <span>Sign &amp; Approve</span>
                                          </button>
                                        ) : (
                                          <button
                                            onClick={() => setSelectedOrderForEntry(row)}
                                            className="text-xs font-semibold text-purple-700 bg-purple-50 hover:bg-purple-100 px-2.5 py-1.5 rounded-md transition cursor-pointer"
                                          >
                                            Edit Values
                                          </button>
                                        )}
                                        <button
                                          onClick={() => setSelectedOrderForReport(row)}
                                          className="text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 px-2.5 py-1.5 rounded-md transition cursor-pointer"
                                        >
                                          Preview
                                        </button>
                                      </>
                                    ) : (
                                      <button 
                                        onClick={() => setSelectedOrderForEntry(row)}
                                        className="text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 px-3 py-1.5 rounded-md transition cursor-pointer shadow-xs"
                                      >
                                        Enter Values →
                                      </button>
                                    )}
                                    <button
                                      onClick={() => setSelectedOrderForReceipt(row)}
                                      className="text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-2 py-1.5 rounded-md transition cursor-pointer"
                                      title="Print Patient Receipt"
                                    >
                                      Bill
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );})}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* TAB 2: PATIENTS & ORDERS */}
              {activeTab === 'patients' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap justify-between items-center gap-3">
                    <div>
                      <h3 className="text-lg font-bold text-slate-800">Registered Patients Directory</h3>
                      <p className="text-xs text-slate-500">Search patients by UHID, Name or Phone Number</p>
                    </div>
                    <button 
                      onClick={() => setIsModalOpen(true)}
                      className="flex items-center space-x-2 bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-blue-700 transition cursor-pointer shrink-0"
                    >
                      <PlusCircle className="h-4 w-4" />
                      <span>Register New Patient</span>
                    </button>
                  </div>

                  <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
                    {orders.length === 0 ? (
                      <div className="py-12 text-center text-slate-400">
                        <Inbox className="h-10 w-10 mx-auto text-slate-300 mb-2" />
                        <p className="font-semibold text-slate-600 text-sm">No Patients in Directory</p>
                        <p className="text-xs text-slate-400 mt-0.5">Register a patient to see their records here.</p>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[680px] text-left text-sm">
                          <thead className="bg-slate-50 text-[11px] uppercase font-semibold text-slate-500 border-b">
                            <tr>
                              <th className="py-3 px-4">UHID</th>
                              <th className="py-3 px-4">Patient Name</th>
                              <th className="py-3 px-4">Phone</th>
                              <th className="py-3 px-4">Latest Test Order</th>
                              <th className="py-3 px-4">Billing</th>
                              <th className="py-3 px-4">Report</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {displayedOrders.map((p) => (
                              <tr key={p.id} className="hover:bg-slate-50">
                                <td className="py-3 px-4 font-mono font-bold text-blue-600 whitespace-nowrap">{p.uhid}</td>
                                <td className="py-3 px-4 font-semibold text-slate-800">{p.patient}</td>
                                <td className="py-3 px-4 text-slate-500 whitespace-nowrap">{p.phone}</td>
                                <td className="py-3 px-4 text-slate-600 max-w-xs truncate">{p.tests}</td>
                                <td className="py-3 px-4 font-bold text-slate-700 whitespace-nowrap">₹{p.totalAmount}</td>
                                <td className="py-3 px-4">
                                  <button 
                                    onClick={() => setSelectedOrderForReport(p)}
                                    className="text-xs font-semibold text-blue-600 hover:underline flex items-center space-x-1 cursor-pointer whitespace-nowrap"
                                  >
                                    <FileText className="h-3.5 w-3.5" />
                                    <span>View Report</span>
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: SAMPLE & BARCODES */}
              {activeTab === 'samples' && (
                <div className="space-y-4">
                  <div>
                    <h3 className="text-lg font-bold text-slate-800">Sample Collection & Phlebotomy Counter</h3>
                    <p className="text-xs text-slate-500">Collect blood/urine samples and print vial barcode stickers</p>
                  </div>

                  {orders.length === 0 ? (
                    <div className="bg-white rounded-xl border border-slate-200 py-12 text-center text-slate-400">
                      <QrCode className="h-10 w-10 mx-auto text-slate-300 mb-2" />
                      <p className="font-semibold text-slate-600 text-sm">No Samples Pending</p>
                      <p className="text-xs text-slate-400 mt-0.5">Orders will appear here automatically when booked.</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {displayedOrders.map((order) => (
                        <div key={order.id} className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-wrap sm:flex-nowrap justify-between items-center gap-3">
                          <div className="space-y-1 min-w-0">
                            <span className="font-mono text-xs bg-purple-50 text-purple-700 px-2 py-0.5 rounded font-bold inline-block">
                              {order.barcode}
                            </span>
                            <h4 className="font-bold text-slate-800 text-sm mt-1 break-words">{order.patient}</h4>
                            <p className="text-xs text-slate-500 break-words">{order.tests}</p>
                            <p className="text-[11px] font-semibold text-slate-700">Vial Required: <span className="text-purple-600">{order.vial || 'Purple (EDTA)'}</span></p>
                          </div>
                          <button 
                            onClick={() => alert(`Printing Barcode Thermal Sticker for ${order.barcode}`)}
                            className="flex items-center space-x-1.5 bg-slate-900 text-white px-3.5 py-2 rounded-lg text-xs font-semibold hover:bg-slate-800 transition cursor-pointer shrink-0"
                          >
                            <Printer className="h-4 w-4" />
                            <span>Print Sticker</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: TECHNICIAN ENTRY LIST */}
              {activeTab === 'technician' && (() => {
                const pendingTech = displayedOrders.filter(o => o.status !== 'APPROVED' && o.status !== 'COMPLETED');
                const visibleTechOrders = techQueueFilter === 'pending' ? pendingTech : displayedOrders;
                return (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-bold text-slate-800">Enter Test Values Queue</h3>
                      <p className="text-xs text-slate-500">Click "Enter Readings" — cursor automatically jumps between test boxes</p>
                    </div>
                    <div className="flex items-center space-x-1.5 bg-white p-1 rounded-xl border border-slate-200 shadow-2xs">
                      <button
                        type="button"
                        onClick={() => setTechQueueFilter('pending')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                          techQueueFilter === 'pending' ? 'bg-purple-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        Pending ({pendingTech.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setTechQueueFilter('all')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                          techQueueFilter === 'all' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        All Orders ({displayedOrders.length})
                      </button>
                    </div>
                  </div>

                  <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                    {visibleTechOrders.length === 0 ? (
                      <div className="py-12 text-center text-slate-400 space-y-2">
                        <FlaskConical className="h-10 w-10 mx-auto text-slate-300 mb-1" />
                        <p className="font-semibold text-slate-600 text-sm">
                          {orders.length === 0 ? 'No Orders Awaiting Results' : 'All Pending Tests Entered!'}
                        </p>
                        <p className="text-xs text-slate-400">
                          {orders.length === 0
                            ? 'Book a patient test order first to start entering lab values.'
                            : 'Switch to "All Orders" to edit previously approved reports.'}
                        </p>
                        {orders.length > 0 && techQueueFilter === 'pending' && (
                          <button
                            type="button"
                            onClick={() => setTechQueueFilter('all')}
                            className="mt-2 px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
                          >
                            Show All Orders ({displayedOrders.length})
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[640px] text-left text-sm">
                          <thead className="bg-slate-50 text-[11px] uppercase font-semibold text-slate-500 border-b">
                            <tr>
                              <th className="py-3 px-4">Barcode</th>
                              <th className="py-3 px-4">Patient</th>
                              <th className="py-3 px-4">Test Assigned</th>
                              <th className="py-3 px-4">Stage</th>
                              <th className="py-3 px-4">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {visibleTechOrders.map((o) => {
                              const filledCount = Array.isArray(o.testResults)
                                ? o.testResults.filter((r: any) => String(r.value || '').trim() !== '').length
                                : 0;
                              return (
                              <tr key={o.id} className="hover:bg-slate-50">
                                <td className="py-3 px-4 font-mono font-bold text-purple-600 whitespace-nowrap">{o.barcode}</td>
                                <td className="py-3 px-4 font-semibold text-slate-800">{o.patient}</td>
                                <td className="py-3 px-4 text-slate-600 max-w-xs truncate">{o.tests}</td>
                                <td className="py-3 px-4">
                                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium border whitespace-nowrap ${o.badge}`}>
                                    {getFriendlyStatus(o.status)}{filledCount > 0 ? ` (${filledCount} values)` : ''}
                                  </span>
                                </td>
                                <td className="py-3 px-4">
                                  <button 
                                    onClick={() => setSelectedOrderForEntry(o)}
                                    className="bg-purple-600 text-white px-3 py-1.5 rounded-md text-xs font-semibold hover:bg-purple-700 transition cursor-pointer whitespace-nowrap"
                                  >
                                    {filledCount > 0 ? 'Review / Edit Values →' : 'Enter Readings →'}
                                  </button>
                                </td>
                              </tr>
                            );})}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              );})()}

              {/* TAB 5: PATHOLOGIST APPROVAL */}
              {activeTab === 'pathologist' && (() => {
                const pendingDoc = displayedOrders.filter(o => o.status !== 'APPROVED' && o.status !== 'COMPLETED');
                const visibleDocOrders = doctorQueueFilter === 'pending' ? pendingDoc : displayedOrders;
                return (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-bold text-slate-800">Doctor Sign-Off &amp; Final PDF</h3>
                      <p className="text-xs text-slate-500">Doctor verifies entered values, clicks "Approve &amp; Sign", and downloads/prints PDF</p>
                    </div>
                    <div className="flex items-center space-x-1.5 bg-white p-1 rounded-xl border border-slate-200 shadow-2xs">
                      <button
                        type="button"
                        onClick={() => setDoctorQueueFilter('pending')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                          doctorQueueFilter === 'pending' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        Pending Sign-Off ({pendingDoc.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setDoctorQueueFilter('all')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                          doctorQueueFilter === 'all' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        All Reports ({displayedOrders.length})
                      </button>
                    </div>
                  </div>

                  {visibleDocOrders.length === 0 ? (
                    <div className="bg-white rounded-xl border border-slate-200 py-12 text-center text-slate-400 space-y-2">
                      <FileCheck className="h-10 w-10 mx-auto text-slate-300 mb-1" />
                      <p className="font-semibold text-slate-600 text-sm">
                        {orders.length === 0 ? 'No Reports Awaiting Verification' : 'No Pending Sign-Off Reports!'}
                      </p>
                      <p className="text-xs text-slate-400">
                        {orders.length === 0
                          ? 'Approved and pending reports will appear here.'
                          : 'All pending reports are already verified. Click All Reports to download PDFs or send WhatsApp.'}
                      </p>
                      {orders.length > 0 && doctorQueueFilter === 'pending' && (
                        <button
                          type="button"
                          onClick={() => setDoctorQueueFilter('all')}
                          className="mt-2 px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
                        >
                          View Verified PDFs ({displayedOrders.length})
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-4">
                      {visibleDocOrders.map((o) => {
                        const filledCount = Array.isArray(o.testResults)
                          ? o.testResults.filter((r: any) => String(r.value || '').trim() !== '').length
                          : 0;
                        return (
                        <div key={o.id} className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-slate-800 text-sm">{o.patient}</span>
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${o.badge}`}>
                                {getFriendlyStatus(o.status)}
                              </span>
                              <span className="text-[10px] font-semibold bg-slate-100 text-slate-600 px-2 py-0.5 rounded">
                                {filledCount} Values Entered
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 mt-1 break-words">Tests: {o.tests} | Barcode: <span className="font-mono text-blue-600">{o.barcode}</span></p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {o.status === 'APPROVED' || o.status === 'COMPLETED' ? (
                              <>
                                <span className="flex items-center space-x-1 text-emerald-600 bg-emerald-50 px-3 py-1.5 rounded-lg text-xs font-bold border border-emerald-200">
                                  <Check className="h-4 w-4" />
                                  <span>Verified</span>
                                </span>
                                <button 
                                  onClick={() => setSelectedOrderForWhatsApp(o)}
                                  className="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold shadow transition cursor-pointer flex items-center space-x-1.5"
                                  title="Dispatch WhatsApp / SMS to patient"
                                >
                                  <MessageSquare className="h-3.5 w-3.5" />
                                  <span>WhatsApp / SMS</span>
                                </button>
                              </>
                            ) : (
                              <button 
                                onClick={() => handleApproveReport(o.id)}
                                className="bg-emerald-600 text-white px-4 py-2 rounded-lg text-xs font-bold hover:bg-emerald-700 shadow-md shadow-emerald-500/20 transition cursor-pointer flex items-center space-x-1.5"
                              >
                                <FileCheck className="h-4 w-4" />
                                <span>Approve &amp; Sign Report</span>
                              </button>
                            )}
                            <button 
                              onClick={() => setSelectedOrderForReport(o)}
                              className="bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-2 rounded-lg text-xs font-bold shadow-md shadow-blue-500/20 transition cursor-pointer flex items-center space-x-1.5"
                            >
                              <FileText className="h-4 w-4" />
                              <span>Print / PDF</span>
                            </button>
                          </div>
                        </div>
                      );})}
                    </div>
                  )}
                </div>
              );})()}

              {/* TAB 5.5: AI CLINICAL ASSISTANT */}
              {activeTab === 'ai-assistant' && (
                <AiAssistantView orders={orders} />
              )}

              {/* TAB 5.8: MASTER TEST CATALOG & ADMIN PDF IMPORTER */}
              {activeTab === 'catalog' && effectiveAllowedTabs.includes('catalog') && (
                <TestCatalogManager />
              )}

              {/* TAB 6: INVENTORY & REAGENTS */}
              {activeTab === 'inventory' && (
                <InventoryView />
              )}

              {/* TAB 7: DOCTOR COMMISSIONS */}
              {activeTab === 'doctors' && (
                <DoctorCommissionView />
              )}

              {/* TAB 8: BILLING & INVOICES */}
              {activeTab === 'billing' && (
                <div className="space-y-4">
                  <div>
                    <h3 className="text-lg font-bold text-slate-800">Billing Counter & Payments</h3>
                    <p className="text-xs text-slate-500">Track total revenue, collections, doctor commissions and print thermal receipts</p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                      <p className="text-xs text-slate-500 font-medium">Total Billed</p>
                      <h4 className="text-2xl font-bold text-slate-800 mt-1">₹{orders.reduce((sum, o) => sum + (o.totalAmount || 0), 0)}</h4>
                    </div>
                    <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                      <p className="text-xs text-slate-500 font-medium">Cash / UPI Collected</p>
                      <h4 className="text-2xl font-bold text-emerald-600 mt-1">₹{orders.reduce((sum, o) => sum + (o.totalAmount || 0), 0)}</h4>
                    </div>
                    <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                      <p className="text-xs text-slate-500 font-medium">Doctor Incentives Owed</p>
                      <h4 className="text-2xl font-bold text-purple-600 mt-1">₹{orders.reduce((sum, o) => sum + (o.doctorCommission || 0), 0)}</h4>
                    </div>
                    <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                      <p className="text-xs text-slate-500 font-medium">Pending Dues</p>
                      <h4 className="text-2xl font-bold text-slate-400 mt-1">₹0.00</h4>
                    </div>
                  </div>

                  <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
                    {orders.length === 0 ? (
                      <div className="py-12 text-center text-slate-400">
                        <CreditCard className="h-10 w-10 mx-auto text-slate-300 mb-2" />
                        <p className="font-semibold text-slate-600 text-sm">No Invoices Generated Yet</p>
                        <p className="text-xs text-slate-400 mt-0.5">Billing receipts will show up here as patients register.</p>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[680px] text-left text-sm">
                          <thead className="bg-slate-50 text-[11px] uppercase font-semibold text-slate-500 border-b">
                            <tr>
                              <th className="py-3 px-4">Invoice #</th>
                              <th className="py-3 px-4">Patient</th>
                              <th className="py-3 px-4">Ref Doctor</th>
                              <th className="py-3 px-4">Amount</th>
                              <th className="py-3 px-4">Mode</th>
                              <th className="py-3 px-4 text-right">Receipt</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {displayedOrders.map((o) => (
                              <tr key={o.id} className="hover:bg-slate-50">
                                <td className="py-3 px-4 font-mono font-bold text-slate-700 whitespace-nowrap">{o.id}</td>
                                <td className="py-3 px-4 font-medium text-slate-800">{o.patient}</td>
                                <td className="py-3 px-4 text-xs">
                                  <span className="font-semibold text-slate-700">{o.doctor || 'Self / Walk-in'}</span>
                                  {o.doctorCommission > 0 && (
                                    <span className="block text-[10px] text-purple-600 font-medium">Inc: ₹{o.doctorCommission}</span>
                                  )}
                                </td>
                                <td className="py-3 px-4 font-bold text-emerald-600 whitespace-nowrap">₹{o.totalAmount}</td>
                                <td className="py-3 px-4 text-xs font-semibold text-slate-500 whitespace-nowrap">UPI / Cash</td>
                                <td className="py-3 px-4 text-right">
                                  <button 
                                    onClick={() => setSelectedOrderForReceipt(o)} 
                                    className="text-xs font-bold text-blue-600 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-lg transition cursor-pointer inline-flex items-center space-x-1 whitespace-nowrap"
                                  >
                                    <Printer className="h-3.5 w-3.5" />
                                    <span>Print Slip</span>
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 8: EMPLOYEE MANAGEMENT & HR AUTH */}
              {activeTab === 'staff' && (
                <EmployeeManagementView
                  currentUser={currentUser}
                  refreshTrigger={employeeRefreshCount}
                  onOpenRegisterModal={() => {
                    setLoginModalInitialTab('register');
                    setIsLoginModalOpen(true);
                  }}
                />
              )}

              {/* TAB 8.5: LAB WALLET & PREMIUM SUBSCRIPTIONS */}
              {activeTab === 'wallet' && currentUser.role === 'LAB_ADMIN' && (
                <LabWalletPlansView onTenantUpdated={applyTenantToSettings} />
              )}

              {/* TAB 9: LAB SETTINGS */}
              {activeTab === 'settings' && (
                <div className="space-y-6 max-w-2xl">
                  <form noValidate onSubmit={handleSaveSettings} className="bg-white p-5 sm:p-6 rounded-xl border border-slate-200 shadow-sm space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
                      <h3 className="text-base font-bold text-slate-800">Laboratory Profile, Logo &amp; SaaS Mode Setup</h3>
                      <span className="text-[11px] font-semibold bg-emerald-50 text-emerald-700 px-2.5 py-0.5 rounded-full border border-emerald-200">
                        {labSettings.labCode} • Neon DB Synced
                      </span>
                    </div>
                    {settingsError && (
                      <div role="alert" className="bg-rose-50 border border-rose-300 text-rose-800 px-3.5 py-2.5 rounded-xl text-xs font-bold">
                        {settingsError}
                      </div>
                    )}
                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Laboratory Legal Name *</label>
                        <input
                          type="text"
                          required
                          value={settingsForm.labName}
                          onChange={(e) => setSettingsForm({ ...settingsForm, labName: e.target.value })}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>

                      {/* Custom White-Label Lab Logo Upload */}
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center space-x-3">
                          {settingsForm.logoUrl ? (
                            <img src={settingsForm.logoUrl} alt="Lab Logo" className="h-12 w-12 rounded-lg object-contain border border-slate-200 bg-white p-0.5" />
                          ) : (
                            <div className="h-12 w-12 rounded-lg bg-white border border-dashed border-slate-300 flex items-center justify-center text-slate-400">
                              <ImageIcon className="h-5 w-5" />
                            </div>
                          )}
                          <div>
                            <p className="text-xs font-bold text-slate-800">Custom Lab Logo (Reports &amp; Receipts)</p>
                            <p className="text-[11px] text-slate-500">PNG / JPG up to 240 KB</p>
                          </div>
                        </div>
                        <div className="flex items-center space-x-2">
                          <label className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold cursor-pointer">
                            <span>Upload Logo</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                if (file.size > 240 * 1024) {
                                  alert('Logo file must be under 240 KB.');
                                  return;
                                }
                                const r = new FileReader();
                                r.onload = () => {
                                  if (typeof r.result === 'string') {
                                    setSettingsForm((prev) => ({ ...prev, logoUrl: r.result as string }));
                                  }
                                };
                                r.readAsDataURL(file);
                              }}
                            />
                          </label>
                          {settingsForm.logoUrl && (
                            <button
                              type="button"
                              onClick={() => setSettingsForm((prev) => ({ ...prev, logoUrl: '' }))}
                              className="px-2.5 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-xs font-bold cursor-pointer"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">License / NABL Registration</label>
                          <input
                            type="text"
                            value={settingsForm.licenseNo}
                            onChange={(e) => setSettingsForm({ ...settingsForm, licenseNo: e.target.value })}
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Central Phone *</label>
                          <input
                            type="text"
                            required
                            value={settingsForm.phone}
                            onChange={(e) => setSettingsForm({ ...settingsForm, phone: e.target.value })}
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Lab Contact Email</label>
                        <input
                          type="email"
                          value={settingsForm.email}
                          onChange={(e) => setSettingsForm({ ...settingsForm, email: e.target.value })}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Report Letterhead Address</label>
                        <textarea
                          value={settingsForm.address}
                          onChange={(e) => setSettingsForm({ ...settingsForm, address: e.target.value })}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                          rows={2}
                        />
                      </div>

                      {/* INDEPENDENT LAB & ROLE PERMISSION CONTROLS (LAB OWNER ACCESS) */}
                      <div className="pt-2 space-y-2.5 border-t">
                        <label className="flex items-start space-x-3 p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl cursor-pointer">
                          <input
                            type="checkbox"
                            checked={settingsForm.allInOneLabMode}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setSettingsForm({
                                ...settingsForm,
                                allInOneLabMode: checked,
                                ...(checked
                                  ? {
                                      allowTechPatientRegistration: true,
                                      allowTechReportApproval: true,
                                      allowTechCatalogEdit: true
                                    }
                                  : {})
                              });
                            }}
                            className="mt-0.5 h-4 w-4 rounded accent-emerald-600"
                          />
                          <div>
                            <p className="text-xs font-bold text-slate-800">
                              All-in-One Small Lab / DMLT Mode (Zero Permission Popups)
                            </p>
                            <p className="text-[11px] text-slate-600">
                              Recommended for single-operator labs where one person handles Patient Registration, Test Values, Sign-Off &amp; PDF, and Catalog without role restrictions. All actions still sync to Lab Admin Audit Trail.
                            </p>
                          </div>
                        </label>

                        <label className="flex items-start space-x-3 p-3 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer">
                          <input
                            type="checkbox"
                            checked={settingsForm.allowTechPatientRegistration}
                            onChange={(e) => setSettingsForm({ ...settingsForm, allowTechPatientRegistration: e.target.checked })}
                            className="mt-0.5 h-4 w-4 rounded accent-blue-600"
                          />
                          <div>
                            <p className="text-xs font-bold text-slate-800">
                              Allow Lab Technician to Add Patients, Orders &amp; Bills
                            </p>
                            <p className="text-[11px] text-slate-600">
                              Enables Technician to register patients directly without needing Receptionist approval; patient bills sync to Lab Admin immediately.
                            </p>
                          </div>
                        </label>

                        <label className="flex items-start space-x-3 p-3 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer">
                          <input
                            type="checkbox"
                            checked={settingsForm.allowTechReportApproval}
                            onChange={(e) => setSettingsForm({ ...settingsForm, allowTechReportApproval: e.target.checked })}
                            className="mt-0.5 h-4 w-4 rounded accent-blue-600"
                          />
                          <div>
                            <p className="text-xs font-bold text-slate-800">
                              Allow Lab Technical Staff to Approve &amp; Print Final PDFs
                            </p>
                            <p className="text-[11px] text-slate-600">
                              Helpful for smaller/independent labs where the Technician or Lab Owner signs off reports without a separate MD Pathologist login.
                            </p>
                          </div>
                        </label>

                        <label className="flex items-start space-x-3 p-3 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer">
                          <input
                            type="checkbox"
                            checked={settingsForm.allowTechCatalogEdit}
                            onChange={(e) => setSettingsForm({ ...settingsForm, allowTechCatalogEdit: e.target.checked })}
                            className="mt-0.5 h-4 w-4 rounded accent-purple-600"
                          />
                          <div>
                            <p className="text-xs font-bold text-slate-800">
                              Allow Technical Staff to Manage Test Catalog &amp; Upload PDF
                            </p>
                            <p className="text-[11px] text-slate-600">
                              Gives Technician access to update diagnostic test prices, short-codes, and upload test rate list PDFs.
                            </p>
                          </div>
                        </label>

                        <label className="flex items-start space-x-3 p-3 bg-indigo-50/70 border border-indigo-200 rounded-xl cursor-pointer">
                          <input
                            type="checkbox"
                            checked={!settingsForm.enableDoctorCommission}
                            onChange={(e) => setSettingsForm({ ...settingsForm, enableDoctorCommission: !e.target.checked })}
                            className="mt-0.5 h-4 w-4 rounded accent-amber-600"
                          />
                          <div>
                            <p className="text-xs font-bold text-slate-800">
                              Independent Lab Mode (Disable Doctor Commissions)
                            </p>
                            <p className="text-[11px] text-slate-600">
                              Turn ON if your Lab runs independently and does NOT give referral commission to doctors. Hides Doctor Commission tab and payout percentages across billing.
                            </p>
                          </div>
                        </label>
                      </div>

                      <button
                        type="submit"
                        disabled={isSavingSettings}
                        className="px-5 py-2 bg-blue-600 text-white rounded-lg text-sm font-semibold hover:bg-blue-700 disabled:opacity-60 transition cursor-pointer"
                      >
                        {isSavingSettings ? 'Saving to Cloud DB...' : 'Save Changes to Database'}
                      </button>
                    </div>
                  </form>

                  {/* DANGER ZONE: RESET ALL DATA */}
                  <div className="bg-rose-50/70 p-6 rounded-xl border border-rose-200 shadow-sm space-y-3">
                    <div className="flex items-center space-x-2 text-rose-700">
                      <AlertTriangle className="h-5 w-5" />
                      <h4 className="font-bold text-sm">Danger Zone: Data Wipe & Clean State</h4>
                    </div>
                    <p className="text-xs text-rose-600 leading-relaxed">
                      Wipe all test patients, barcode samples, test results, and medical reports from Neon Cloud Database and frontend state to start 100% empty from scratch.
                    </p>
                    <button 
                      onClick={handleResetDatabase}
                      className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold transition shadow-sm cursor-pointer flex items-center space-x-2"
                    >
                      <Trash2 className="h-4 w-4" />
                      <span>Clean & Empty All Database Records</span>
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

        </div>
      </main>

      {/* NEW PATIENT MODAL POPUP */}
      <NewPatientModal 
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onPatientRegistered={handlePatientRegistered}
        onPrintReceipt={(orderData) => setSelectedOrderForReceipt(orderData)}
        enableDoctorCommission={labSettings.enableDoctorCommission}
      />

      {/* OFFICIAL MEDICAL REPORT MODAL (PDF PREVIEW & DOWNLOAD) */}
      <ReportModal 
        isOpen={!!selectedOrderForReport}
        onClose={() => setSelectedOrderForReport(null)}
        order={selectedOrderForReport}
        labSettings={labSettings}
      />

      {/* THERMAL BILLING RECEIPT MODAL (80mm SLIP) */}
      <ThermalReceiptModal 
        isOpen={!!selectedOrderForReceipt}
        onClose={() => setSelectedOrderForReceipt(null)}
        order={selectedOrderForReceipt}
        labSettings={labSettings}
      />

      {/* ROLE-BASED LOGIN & STAFF SWITCHER MODAL */}
      <LoginModal 
        isOpen={isLoginModalOpen}
        onClose={() => setIsLoginModalOpen(false)}
        currentUser={currentUser}
        initialTab={loginModalInitialTab}
        onEmployeeCreated={() => setEmployeeRefreshCount(c => c + 1)}
        onSelectUser={(staff) => {
          setCurrentUser(staff);
          if (staff.tenant) applyTenantToSettings(staff.tenant);
          if (staff.role === 'SUPER_ADMIN') {
            navigateToTab('super-admin');
          } else {
            const nextTab = staff.allowedTabs.includes(activeTab) ? activeTab : (staff.allowedTabs[0] || 'dashboard');
            navigateToTab(nextTab);
          }
          applyRouteGuardForUser(staff);
        }}
      />

      {/* WHATSAPP & SMS DISPATCH MODAL */}
      <WhatsAppModal 
        isOpen={!!selectedOrderForWhatsApp}
        onClose={() => setSelectedOrderForWhatsApp(null)}
        order={selectedOrderForWhatsApp}
        labSettings={labSettings}
      />

      {/* ADMIN PASSWORD RE-AUTH MODAL FOR DATABASE WIPE */}
      {isResetModalOpen && (
        <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-rose-200">
            <div className="p-4 bg-rose-700 text-white flex items-center space-x-2">
              <AlertTriangle className="h-5 w-5" />
              <h3 className="font-bold text-sm">Security Re-Authentication Required</h3>
            </div>
            <form onSubmit={confirmResetDatabase} className="p-5 space-y-4 text-xs">
              <p className="text-slate-600 leading-relaxed">
                Deleting all patient records, orders, and reports is a permanent destructive action. Enter your active Administrator password to confirm.
              </p>
              {resetError && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg font-medium">
                  {resetError}
                </div>
              )}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Administrator Password *</label>
                <input
                  type="password"
                  required
                  autoFocus
                  value={resetAdminPassword}
                  onChange={(e) => setResetAdminPassword(e.target.value)}
                  placeholder="Enter your Lab Admin password"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-rose-500 focus:outline-none"
                />
              </div>
              <div className="flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setIsResetModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isResettingDb}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold cursor-pointer"
                >
                  {isResettingDb ? 'Verifying & Wiping...' : 'Confirm Database Wipe'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
