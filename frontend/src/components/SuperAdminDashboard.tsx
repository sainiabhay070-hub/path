import React, { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import {
  Building2,
  Plus,
  Wallet,
  ShieldCheck,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  Loader2,
  FileUp,
  Crown,
  Users,
  Stethoscope,
  FileCheck,
  X,
  RefreshCw,
  Image as ImageIcon,
  Search,
  Clock,
  IndianRupee,
  ArrowRight,
  CreditCard,
  KeyRound,
  Eye,
  EyeOff
} from 'lucide-react';
import { API_BASE_URL } from '../apiConfig';
import { getCategoryIcon } from '../utils/testSearch';
import { validateEmailClient, validatePasswordClient, validatePhoneClient } from '../utils/security';

interface SaasPlan {
  code: 'TRIAL' | '3_MONTH' | '6_MONTH' | '12_MONTH';
  name: string;
  price: number;
  durationDays: number;
  badge: string;
  savingsNote: string;
}

interface SuperAdminDashboardProps {
  viewMode?: 'overview' | 'labs';
  onOpenLabsList?: () => void;
}

export default function SuperAdminDashboard({ viewMode = 'overview', onOpenLabsList }: SuperAdminDashboardProps) {
  const [loading, setLoading] = useState(true);
  const [labs, setLabs] = useState<any[]>([]);
  const [pendingRecharges, setPendingRecharges] = useState<any[]>([]);
  const [plans, setPlans] = useState<SaasPlan[]>([]);
  const [masterCategories, setMasterCategories] = useState<{ name: string; count: number }[]>([]);
  const [stats, setStats] = useState({
    totalLabs: 0,
    activeLabs: 0,
    expiringSoonCount: 0,
    expiredOrSuspendedLabs: 0,
    totalWalletLiability: 0,
    totalDirectPlanRevenue: 0,
    totalWalletCredits: 0,
    totalSubscriptionRevenue: 0,
    totalCashCollected: 0,
    pendingRechargeCount: 0
  });
  const [labSearch, setLabSearch] = useState('');
  const [labFilter, setLabFilter] = useState<'ALL' | 'ACTIVE' | 'EXPIRING' | 'EXPIRED'>('ALL');
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Add New Lab Modal State
  const [showAddLabModal, setShowAddLabModal] = useState(false);
  const [isCreatingLab, setIsCreatingLab] = useState(false);
  const [addLabError, setAddLabError] = useState('');
  const [labName, setLabName] = useState('');
  const [city, setCity] = useState('');
  const [phone, setPhone] = useState('');
  const [licenseNo, setLicenseNo] = useState('');
  const [address, setAddress] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [enableDoctorCommission, setEnableDoctorCommission] = useState(true);
  const [allowTechReportApproval, setAllowTechReportApproval] = useState(false);
  const [allowTechPatientRegistration, setAllowTechPatientRegistration] = useState(true);
  const [allowTechCatalogEdit, setAllowTechCatalogEdit] = useState(false);
  const [allInOneLabMode, setAllInOneLabMode] = useState(false);
  const [initialPlan, setInitialPlan] = useState<'TRIAL' | '3_MONTH' | '6_MONTH' | '12_MONTH'>('TRIAL');
  const [openingWalletBalance, setOpeningWalletBalance] = useState('0');
  const [testCatalogMode, setTestCatalogMode] = useState<'ALL' | 'CATEGORIES' | 'CUSTOM_PDF' | 'EMPTY'>('ALL');
  const [selectedCategories, setSelectedCategories] = useState<string[]>(['Hematology', 'Biochemistry']);
  const [pdfBase64, setPdfBase64] = useState('');
  const [pdfFilename, setPdfFilename] = useState('');

  // Wallet Credit / Grant Plan Modal State
  const [walletTargetLab, setWalletTargetLab] = useState<any>(null);
  const [walletAmount, setWalletAmount] = useState('1299');
  const [walletAction, setWalletAction] = useState<'CREDIT' | 'DEBIT'>('CREDIT');
  const [walletNote, setWalletNote] = useState('Super Admin Wallet Top-Up');
  const [isAdjustingWallet, setIsAdjustingWallet] = useState(false);

  // Per-Lab PDF Upload Ref
  const [uploadingPdfLabId, setUploadingPdfLabId] = useState<string | null>(null);

  // Razorpay Gateway Configuration Modal State
  const [razorpayConfig, setRazorpayConfig] = useState<{
    enabled: boolean;
    keyId: string | null;
    maskedKeyId: string | null;
    mode: 'LIVE' | 'TEST' | null;
    source: 'DATABASE' | 'ENV' | 'NONE';
    businessName: string;
    updatedAt?: string | null;
    updatedBy?: string | null;
  }>({
    enabled: false,
    keyId: null,
    maskedKeyId: null,
    mode: null,
    source: 'NONE',
    businessName: 'PathoCare Diagnostics'
  });
  const [showRzpModal, setShowRzpModal] = useState(false);
  const [rzpKeyId, setRzpKeyId] = useState('');
  const [rzpKeySecret, setRzpKeySecret] = useState('');
  const [rzpBusinessName, setRzpBusinessName] = useState('PathoCare Diagnostics');
  const [showRzpSecret, setShowRzpSecret] = useState(false);
  const [isSavingRzp, setIsSavingRzp] = useState(false);
  const [rzpModalError, setRzpModalError] = useState('');

  const fetchOverview = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await axios.get(`${API_BASE_URL}/api/super-admin/labs`);
      setLabs(res.data?.labs || []);
      setPendingRecharges(res.data?.pendingRecharges || []);
      setPlans(res.data?.plans || []);
      setMasterCategories(res.data?.masterCategories || []);
      if (res.data?.platformStats) setStats(res.data.platformStats);
      if (res.data?.razorpayConfig) {
        setRazorpayConfig(res.data.razorpayConfig);
        setRzpBusinessName(res.data.razorpayConfig.businessName || 'PathoCare Diagnostics');
      }
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.error || 'Failed to load Super Admin console.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOverview();
  }, []);

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 240 * 1024) {
      setAddLabError('Lab Logo image must be smaller than 240 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setLogoUrl(reader.result);
        setAddLabError('');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleWizardPdfChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setAddLabError('Please upload a valid .pdf file for the Lab test catalog.');
      return;
    }
    if (file.size > 7.5 * 1024 * 1024) {
      setAddLabError('PDF file exceeds 7.5 MB limit.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPdfBase64(reader.result);
        setPdfFilename(file.name);
        setAddLabError('');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCreateLabSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCreatingLab) return;
    setAddLabError('');

    const cleanLabName = labName.trim();
    const cleanPhone = phone.trim();
    const cleanOwnerName = ownerName.trim();
    const cleanOwnerEmail = ownerEmail.trim();

    if (cleanLabName.length < 3) {
      setAddLabError('Laboratory Name is required (at least 3 characters).');
      return;
    }
    if (!validatePhoneClient(cleanPhone)) {
      setAddLabError('Please enter a valid 10-13 digit mobile number for the Lab.');
      return;
    }
    if (cleanOwnerName.length < 2) {
      setAddLabError('Owner / Lab Admin Name is required (at least 2 characters).');
      return;
    }
    if (!validateEmailClient(cleanOwnerEmail)) {
      setAddLabError('Please enter a valid Owner Email address (e.g. admin@newlab.com).');
      return;
    }
    const pwdCheck = validatePasswordClient(ownerPassword);
    if (!pwdCheck.valid) {
      setAddLabError(pwdCheck.error || 'Owner Password must be at least 8 characters with letters and numbers/symbols.');
      return;
    }

    setIsCreatingLab(true);
    try {
      const res = await axios.post(`${API_BASE_URL}/api/super-admin/labs`, {
        labName,
        city,
        phone,
        licenseNo,
        address,
        logoUrl,
        ownerName,
        ownerEmail,
        ownerPassword,
        enableDoctorCommission,
        allowTechReportApproval,
        allowTechPatientRegistration,
        allowTechCatalogEdit,
        allInOneLabMode,
        initialPlan,
        openingWalletBalance: Number(openingWalletBalance) || 0,
        testCatalogMode,
        selectedCategories,
        pdfBase64: testCatalogMode === 'CUSTOM_PDF' ? pdfBase64 : undefined,
        pdfFilename: testCatalogMode === 'CUSTOM_PDF' ? pdfFilename : undefined
      });
      setNotice(res.data?.message || 'New Lab provisioned cleanly!');
      setShowAddLabModal(false);
      setLabName('');
      setCity('');
      setPhone('');
      setLicenseNo('');
      setAddress('');
      setLogoUrl('');
      setOwnerName('');
      setOwnerEmail('');
      setOwnerPassword('');
      setPdfBase64('');
      setPdfFilename('');
      await fetchOverview();
    } catch (err: any) {
      setAddLabError(err?.response?.data?.error || 'Failed to provision new laboratory.');
    } finally {
      setIsCreatingLab(false);
    }
  };

  const handleToggleLabField = async (
    lab: any,
    field:
      | 'isActive'
      | 'enableDoctorCommission'
      | 'allowTechReportApproval'
      | 'allowTechPatientRegistration'
      | 'allowTechCatalogEdit'
      | 'allInOneLabMode'
  ) => {
    try {
      const res = await axios.put(`${API_BASE_URL}/api/super-admin/labs/${lab.id}`, {
        [field]: !lab[field]
      });
      setNotice(res.data?.message || 'Lab configuration updated!');
      await fetchOverview();
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.error || 'Failed to update Lab setting.');
    }
  };

  const handleGrantPlan = async (labId: string, planCode: string) => {
    try {
      const res = await axios.put(`${API_BASE_URL}/api/super-admin/labs/${labId}`, {
        grantPlanCode: planCode
      });
      setNotice(res.data?.message || 'Plan activated!');
      await fetchOverview();
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.error || 'Failed to activate plan.');
    }
  };

  const handleWalletAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!walletTargetLab || isAdjustingWallet) return;
    setIsAdjustingWallet(true);
    try {
      const res = await axios.post(`${API_BASE_URL}/api/super-admin/labs/${walletTargetLab.id}/wallet`, {
        amount: Number(walletAmount) || 0,
        action: walletAction,
        note: walletNote
      });
      setNotice(res.data?.message || 'Wallet updated!');
      setWalletTargetLab(null);
      await fetchOverview();
    } catch (err: any) {
      alert(err?.response?.data?.error || 'Failed to adjust wallet balance.');
    } finally {
      setIsAdjustingWallet(false);
    }
  };

  const openRazorpaySetupModal = () => {
    setRzpModalError('');
    setRzpKeyId(razorpayConfig.keyId || '');
    setRzpKeySecret('');
    setRzpBusinessName(razorpayConfig.businessName || 'PathoCare Diagnostics');
    setShowRzpModal(true);
  };

  const handleSaveRazorpayConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingRzp) return;
    setRzpModalError('');
    setIsSavingRzp(true);
    try {
      const res = await axios.post(`${API_BASE_URL}/api/super-admin/razorpay-config`, {
        keyId: rzpKeyId,
        keySecret: rzpKeySecret,
        businessName: rzpBusinessName
      });
      setNotice(res.data?.message || 'Razorpay & UPI QR verified and activated!');
      if (res.data?.config) setRazorpayConfig(res.data.config);
      setShowRzpModal(false);
      setRzpKeySecret('');
      await fetchOverview();
    } catch (err: any) {
      setRzpModalError(err?.response?.data?.error || 'Failed to verify Razorpay credentials.');
    } finally {
      setIsSavingRzp(false);
    }
  };

  const handleClearRazorpayConfig = async () => {
    if (!window.confirm('Clear saved Razorpay API keys from database?')) return;
    setIsSavingRzp(true);
    setRzpModalError('');
    try {
      const res = await axios.delete(`${API_BASE_URL}/api/super-admin/razorpay-config`);
      setNotice(res.data?.message || 'Saved Razorpay credentials cleared.');
      if (res.data?.config) setRazorpayConfig(res.data.config);
      setRzpKeyId('');
      setRzpKeySecret('');
      setShowRzpModal(false);
      await fetchOverview();
    } catch (err: any) {
      setRzpModalError(err?.response?.data?.error || 'Failed to clear Razorpay keys.');
    } finally {
      setIsSavingRzp(false);
    }
  };

  const handleResolveRecharge = async (txId: string, action: 'APPROVE' | 'REJECT') => {
    try {
      const res = await axios.post(`${API_BASE_URL}/api/super-admin/recharges/${txId}/resolve`, { action });
      setNotice(res.data?.message || 'Recharge processed!');
      await fetchOverview();
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.error || 'Failed to resolve recharge request.');
    }
  };

  const handleDirectLabPdfUpload = async (labId: string, file: File) => {
    setUploadingPdfLabId(labId);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await axios.post(`${API_BASE_URL}/api/super-admin/labs/${labId}/upload-pdf`, {
          filename: file.name,
          pdfBase64: reader.result
        });
        setNotice(res.data?.message || 'Tests imported for Lab!');
        await fetchOverview();
      } catch (err: any) {
        setErrorMsg(err?.response?.data?.error || 'Failed to upload test PDF for Lab.');
      } finally {
        setUploadingPdfLabId(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const filteredLabs = useMemo(() => {
    const q = labSearch.trim().toLowerCase();
    return labs.filter((lab) => {
      if (labFilter === 'ACTIVE' && lab.subscriptionStatus !== 'ACTIVE') return false;
      if (labFilter === 'EXPIRING' && !(lab.subscriptionStatus === 'ACTIVE' && lab.daysRemaining <= 7)) return false;
      if (labFilter === 'EXPIRED' && lab.subscriptionStatus === 'ACTIVE') return false;
      if (!q) return true;
      return (
        lab.labName?.toLowerCase().includes(q) ||
        lab.labCode?.toLowerCase().includes(q) ||
        lab.owner?.name?.toLowerCase().includes(q) ||
        lab.owner?.email?.toLowerCase().includes(q) ||
        lab.email?.toLowerCase().includes(q)
      );
    });
  }, [labs, labSearch, labFilter]);

  const formatDateShort = (iso?: string | null) => {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch {
      return '—';
    }
  };

  return (
    <div className="space-y-6 w-full min-w-0 max-w-full overflow-x-hidden">
      {/* SUPER ADMIN HERO */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-2xl p-4 sm:p-6 text-white shadow-lg border border-slate-800 flex flex-wrap items-center justify-between gap-4 w-full min-w-0">
        <div className="space-y-1 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-400/30 flex items-center space-x-1">
              <Crown className="h-3 w-3" />
              <span>Platform Super Admin</span>
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
              {viewMode === 'labs' ? 'All Labs • Plans & Revenue' : 'Multi-Lab Control Overview'}
            </span>
          </div>
          <h3 className="text-lg sm:text-xl font-bold tracking-tight pt-1">
            {viewMode === 'labs'
              ? `Provisioned Labs List (${labs.length} Labs) — Premium & Revenue Tracker`
              : 'Pathology Lab Control Center (Lab 1 → Lab N)'}
          </h3>
          <p className="text-xs text-slate-300">
            {viewMode === 'labs'
              ? 'Har Lab ka active Premium plan, expire hone mein bache din (days left), aur us Lab se mila total revenue track & manage karein.'
              : 'Add customer Labs, set custom Logo & Blood/Sample Tests, manage Subscription Plans (₹1,299 / ₹2,199 / ₹4,199), configure Wallet credits & track Revenue.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          <button
            type="button"
            onClick={openRazorpaySetupModal}
            className={`flex-1 sm:flex-initial flex items-center justify-center space-x-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
              razorpayConfig.enabled
                ? 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border-emerald-400/40'
                : 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border-amber-400/40'
            }`}
          >
            <CreditCard className="h-4 w-4" />
            <span>{razorpayConfig.enabled ? `Razorpay (${razorpayConfig.mode})` : 'Razorpay Setup'}</span>
          </button>
          {viewMode === 'overview' && onOpenLabsList && (
            <button
              type="button"
              onClick={onOpenLabsList}
              className="flex-1 sm:flex-initial flex items-center justify-center space-x-1.5 px-4 py-2.5 bg-white/10 hover:bg-white/20 text-white border border-white/20 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer"
            >
              <Building2 className="h-4 w-4" />
              <span>View Labs ({labs.length})</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setAddLabError('');
              setShowAddLabModal(true);
            }}
            className="flex-1 sm:flex-initial flex items-center justify-center space-x-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs sm:text-sm font-bold shadow-md shadow-blue-500/30 transition cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>+ Add New Lab</span>
          </button>
          <button
            type="button"
            onClick={fetchOverview}
            className="p-2.5 bg-white/10 hover:bg-white/20 rounded-xl text-white border border-white/15 cursor-pointer"
            title="Refresh Labs"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl text-xs font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center space-x-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>{notice}</span>
          </div>
          <button onClick={() => setNotice('')} className="text-emerald-600 font-bold cursor-pointer">✕</button>
        </div>
      )}

      {errorMsg && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 px-4 py-3 rounded-xl text-xs font-semibold flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg('')} className="text-rose-600 font-bold cursor-pointer">✕</button>
        </div>
      )}

      {/* KPI STRIP */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <p className="text-xs text-slate-500 font-semibold">Total Labs</p>
          <h4 className="text-2xl font-extrabold text-slate-800 mt-1">{stats.totalLabs}</h4>
          <p className="text-[11px] text-emerald-600 font-medium mt-1">
            {stats.activeLabs} Active • {stats.expiringSoonCount} Expiring (≤7d) • {stats.expiredOrSuspendedLabs} Expired
          </p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <p className="text-xs text-slate-500 font-semibold">Total Revenue Collected</p>
          <h4 className="text-2xl font-extrabold text-blue-600 mt-1">₹{(stats.totalCashCollected || 0).toLocaleString('en-IN')}</h4>
          <p className="text-[11px] text-slate-500 mt-1">
            Direct Plans: ₹{(stats.totalDirectPlanRevenue || 0).toLocaleString('en-IN')} • Wallet Top-Ups: ₹{(stats.totalWalletCredits || 0).toLocaleString('en-IN')}
          </p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <p className="text-xs text-slate-500 font-semibold">Active Lab Wallet Balances</p>
          <h4 className="text-2xl font-extrabold text-purple-600 mt-1">₹{stats.totalWalletLiability.toLocaleString('en-IN')}</h4>
          <p className="text-[11px] text-slate-400 mt-1">Unspent balance held by Labs</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between">
          {stats.pendingRechargeCount > 0 ? (
            <>
              <p className="text-xs text-slate-500 font-semibold">Pending Manual Recharges</p>
              <h4 className="text-2xl font-extrabold text-amber-600 mt-1">{stats.pendingRechargeCount}</h4>
              <p className="text-[11px] text-slate-400 mt-1">Legacy approvals waiting below</p>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-slate-500 font-semibold">Razorpay UPI QR Gateway</p>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                  razorpayConfig.enabled
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}>
                  {razorpayConfig.enabled ? razorpayConfig.mode : 'Not Set'}
                </span>
              </div>
              <p className="text-sm font-extrabold text-slate-800 mt-1 truncate">
                {razorpayConfig.enabled ? (razorpayConfig.maskedKeyId || 'Active') : 'Keys Required'}
              </p>
              <button
                type="button"
                onClick={openRazorpaySetupModal}
                className="text-[11px] font-bold text-blue-600 hover:underline text-left mt-1 cursor-pointer"
              >
                {razorpayConfig.enabled ? 'Update Razorpay Keys →' : 'Configure Razorpay Keys →'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* PENDING MANUAL UPI RECHARGE REQUESTS */}
      {pendingRecharges.length > 0 && (
        <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-4 space-y-3">
          <h4 className="text-sm font-bold text-amber-900 flex items-center space-x-2">
            <Wallet className="h-4 w-4 text-amber-600" />
            <span>Pending UPI Wallet Recharge Requests ({pendingRecharges.length})</span>
          </h4>
          <div className="space-y-2">
            {pendingRecharges.map((tx) => (
              <div key={tx.id} className="bg-white p-3 rounded-xl border border-amber-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-slate-800">
                    {tx.tenant?.labName} ({tx.tenant?.labCode}) — <span className="text-emerald-700">+₹{tx.amount}</span>
                  </p>
                  <p className="text-[11px] text-slate-500 font-mono">{tx.paymentRef} • Requested by {tx.performedBy}</p>
                </div>
                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={() => handleResolveRecharge(tx.id, 'APPROVE')}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg cursor-pointer"
                  >
                    Approve &amp; Credit ₹{tx.amount}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleResolveRecharge(tx.id, 'REJECT')}
                    className="px-3 py-1.5 bg-rose-100 hover:bg-rose-200 text-rose-700 text-xs font-bold rounded-lg cursor-pointer"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* VIEW MODE 1: OVERVIEW SNAPSHOT TABLE */}
      {viewMode === 'overview' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden w-full min-w-0">
          <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="font-bold text-slate-800 text-sm">Labs Subscription &amp; Revenue Overview</h4>
              <p className="text-xs text-slate-400">Quick snapshot of each Lab&apos;s premium status, remaining validity &amp; revenue received</p>
            </div>
            {onOpenLabsList && (
              <button
                type="button"
                onClick={onOpenLabsList}
                className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer shrink-0"
              >
                <span>Open Full Labs Page</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {loading && labs.length === 0 ? (
            <div className="p-10 text-center text-xs font-semibold text-slate-500 flex flex-col items-center space-y-2">
              <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
              <span>Loading Platform Overview...</span>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead className="bg-slate-50 text-[11px] uppercase font-bold text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Lab</th>
                    <th className="py-3 px-4">Active Premium Plan</th>
                    <th className="py-3 px-4">Days Remaining</th>
                    <th className="py-3 px-4">Revenue Received</th>
                    <th className="py-3 px-4">Wallet Balance</th>
                    <th className="py-3 px-4 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {labs.map((lab) => (
                    <tr key={lab.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <div className="flex items-center space-x-2.5">
                          <span className="font-mono text-[11px] font-bold bg-blue-50 text-blue-700 px-2 py-0.5 rounded">{lab.labCode}</span>
                          <div>
                            <p className="font-bold text-slate-800">{lab.labName}</p>
                            <p className="text-[11px] text-slate-400">{lab.owner?.email || lab.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-bold text-slate-800">{lab.planName || lab.subscriptionPlan}</p>
                        <p className="text-[11px] text-slate-400">Plan Fee: ₹{(lab.planPrice || 0).toLocaleString('en-IN')}</p>
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                          lab.subscriptionStatus !== 'ACTIVE'
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : lab.daysRemaining <= 7
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}>
                          {lab.subscriptionStatus === 'ACTIVE' ? `${lab.daysRemaining} Days Left` : lab.subscriptionStatus}
                        </span>
                        <p className="text-[10px] text-slate-400 mt-0.5">Exp: {formatDateShort(lab.planExpiresAt)}</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-extrabold text-emerald-700">₹{(lab.revenue?.totalReceived || 0).toLocaleString('en-IN')}</p>
                        <p className="text-[10px] text-slate-400">
                          Direct Plans: ₹{(lab.revenue?.directPlanRevenue || 0).toLocaleString('en-IN')} • Wallet Top-Up: ₹{(lab.revenue?.walletCredits || 0).toLocaleString('en-IN')}
                        </p>
                      </td>
                      <td className="py-3 px-4 font-bold text-purple-700">
                        ₹{(lab.walletBalance || 0).toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {onOpenLabsList && (
                          <button
                            type="button"
                            onClick={onOpenLabsList}
                            className="text-blue-600 hover:underline font-bold cursor-pointer whitespace-nowrap"
                          >
                            Manage →
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* VIEW MODE 2: FULL LABS DIRECTORY (PREMIUM, EXPIRY COUNTDOWN & PER-LAB REVENUE) */}
      {viewMode === 'labs' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden w-full min-w-0">
          <div className="p-4 sm:p-5 border-b border-slate-100 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <h4 className="font-bold text-slate-800 text-sm">All Provisioned Pathology Labs ({filteredLabs.length} of {labs.length})</h4>
                <p className="text-xs text-slate-400">Track har Lab ka Active Premium Plan, Expiry Countdown, aur Total Revenue Earned</p>
              </div>
              <div className="relative w-full sm:w-72">
                <Search className="h-4 w-4 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  value={labSearch}
                  onChange={(e) => setLabSearch(e.target.value)}
                  placeholder="Search Lab name, LAB01, owner..."
                  className="w-full pl-9 pr-8 py-2 text-xs border border-slate-300 rounded-xl bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {labSearch && (
                  <button
                    type="button"
                    onClick={() => setLabSearch('')}
                    className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-700 text-xs font-bold cursor-pointer"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>

            {/* Filter Pills */}
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'ALL', label: `All Labs (${labs.length})` },
                { id: 'ACTIVE', label: `Active (${stats.activeLabs})` },
                { id: 'EXPIRING', label: `Expiring Soon ≤7d (${stats.expiringSoonCount})` },
                { id: 'EXPIRED', label: `Expired / Suspended (${stats.expiredOrSuspendedLabs})` }
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setLabFilter(tab.id as any)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                    labFilter === tab.id
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {loading && labs.length === 0 ? (
              <div className="p-10 text-center text-xs font-semibold text-slate-500 flex flex-col items-center space-y-2">
                <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
                <span>Loading Registered Labs...</span>
              </div>
            ) : filteredLabs.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-400">
                No labs match current filter or search.
              </div>
            ) : filteredLabs.map((lab) => {
              const totalDays = Math.max(1, lab.planTotalDays || 7, lab.daysRemaining || 0);
              const pctRemaining = lab.subscriptionStatus === 'ACTIVE'
                ? Math.min(100, Math.max(4, Math.round(((lab.daysRemaining || 0) / totalDays) * 100)))
                : 0;
              const barColor = lab.subscriptionStatus !== 'ACTIVE'
                ? 'bg-rose-500'
                : lab.daysRemaining <= 7
                ? 'bg-amber-500'
                : 'bg-emerald-500';

              return (
                <div key={lab.id} className="p-4 sm:p-5 hover:bg-slate-50/70 transition space-y-3.5 min-w-0 w-full">
                  <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4 min-w-0 w-full">
                    <div className="flex items-start space-x-3 min-w-0 flex-1">
                      {lab.logoUrl ? (
                        <img src={lab.logoUrl} alt={lab.labName} className="h-12 w-12 rounded-xl object-contain border border-slate-200 bg-white p-1 shrink-0" />
                      ) : (
                        <div className="h-12 w-12 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 flex items-center justify-center font-mono font-bold text-xs shrink-0">
                          {lab.labCode}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <span className="font-mono text-[11px] font-bold bg-slate-100 text-slate-700 px-2 py-0.5 rounded shrink-0">{lab.labCode}</span>
                          <h5 className="font-bold text-slate-800 text-sm sm:text-base break-words">{lab.labName}</h5>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            lab.subscriptionStatus === 'ACTIVE'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}>
                            {lab.subscriptionStatus}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-1 break-words">
                          Owner: <strong className="text-slate-700">{lab.owner?.name || 'Admin'}</strong> ({lab.owner?.email || lab.email}) • 📞 {lab.phone}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5 flex flex-wrap gap-x-3 gap-y-1">
                          <span>🧪 {lab.counts?.tests || 0} Tests</span>
                          <span>👥 {lab.counts?.staff || 0} Staff</span>
                          <span>📋 {lab.counts?.orders || 0} Patient Orders (₹{(lab.revenue?.labPatientBilling || 0).toLocaleString('en-IN')})</span>
                        </p>
                      </div>
                    </div>

                    {/* Quick Super Admin Actions */}
                    <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto min-w-0">
                      <button
                        type="button"
                        onClick={() => {
                          setWalletTargetLab(lab);
                          setWalletAmount('1299');
                          setWalletAction('CREDIT');
                          setWalletNote('Super Admin Wallet Credit');
                        }}
                        className="px-3 py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 rounded-lg text-xs font-bold flex items-center space-x-1 cursor-pointer shrink-0"
                      >
                        <Wallet className="h-3.5 w-3.5 shrink-0" />
                        <span>+ Credit Wallet</span>
                      </button>

                      <select
                        aria-label={`Grant Plan for ${lab.labName}`}
                        value=""
                        onChange={(e) => {
                          if (e.target.value) handleGrantPlan(lab.id, e.target.value);
                        }}
                        className="px-2.5 py-1.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-lg text-xs font-bold cursor-pointer max-w-full"
                      >
                        <option value="">Grant / Extend Plan...</option>
                        {plans.map((p) => (
                          <option key={p.code} value={p.code}>
                            {p.name} (₹{p.price})
                          </option>
                        ))}
                      </select>

                      <label className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold flex items-center space-x-1 cursor-pointer shrink-0">
                        {uploadingPdfLabId === lab.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileUp className="h-3.5 w-3.5" />}
                        <span>Upload Tests PDF</span>
                        <input
                          type="file"
                          accept=".pdf,application/pdf"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleDirectLabPdfUpload(lab.id, f);
                            e.target.value = '';
                          }}
                        />
                      </label>

                      <button
                        type="button"
                        onClick={() => handleToggleLabField(lab, 'isActive')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold border flex items-center space-x-1 cursor-pointer shrink-0 ${
                          lab.isActive
                            ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200'
                            : 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600'
                        }`}
                      >
                        {lab.isActive ? <XCircle className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                        <span>{lab.isActive ? 'Suspend Lab' : 'Activate Lab'}</span>
                      </button>
                    </div>
                  </div>

                  {/* HIGHLIGHTED 3-METRIC CARD ROW: PREMIUM PLAN | DAYS LEFT | REVENUE COLLECTED */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-slate-50 border border-slate-200/80 rounded-xl p-3">
                    {/* 1. Active Premium Plan + Validity Bar */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-slate-500 uppercase tracking-wider flex items-center space-x-1">
                          <Crown className="h-3 w-3 text-amber-500" />
                          <span>Active Premium Plan</span>
                        </span>
                        <span className="font-bold text-blue-700">₹{(lab.planPrice || 0).toLocaleString('en-IN')}</span>
                      </div>
                      <p className="text-xs font-extrabold text-slate-800">{lab.planName || lab.subscriptionPlan}</p>
                      <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                        <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pctRemaining}%` }} />
                      </div>
                    </div>

                    {/* 2. Kitne Din Bache Hain (Days Remaining & Expiry Date) */}
                    <div className="space-y-1 md:border-l md:border-slate-200 md:pl-3">
                      <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center space-x-1">
                        <Clock className="h-3 w-3 text-blue-600" />
                        <span>Premium Validity Left</span>
                      </span>
                      <p className={`text-sm font-extrabold ${
                        lab.subscriptionStatus !== 'ACTIVE'
                          ? 'text-rose-600'
                          : lab.daysRemaining <= 7
                          ? 'text-amber-600'
                          : 'text-emerald-700'
                      }`}>
                        {lab.subscriptionStatus === 'ACTIVE'
                          ? `${lab.daysRemaining} Days Remaining`
                          : `${lab.subscriptionStatus} (0 Days Left)`}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Start: {formatDateShort(lab.planStartedAt)} • Exp: <strong>{formatDateShort(lab.planExpiresAt)}</strong>
                      </p>
                    </div>

                    {/* 3. Revenue Mila (Per-Lab Income + Wallet) */}
                    <div className="space-y-1 md:border-l md:border-slate-200 md:pl-3">
                      <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center space-x-1">
                        <IndianRupee className="h-3 w-3 text-emerald-600" />
                        <span>Revenue From This Lab</span>
                      </span>
                      <p className="text-sm font-extrabold text-slate-900">
                        ₹{(lab.revenue?.totalReceived || 0).toLocaleString('en-IN')}
                        <span className="text-[11px] font-semibold text-purple-700 ml-2">
                          (Wallet Bal: ₹{(lab.walletBalance || 0).toLocaleString('en-IN')})
                        </span>
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Direct Plans: ₹{(lab.revenue?.directPlanRevenue || 0).toLocaleString('en-IN')} • Wallet Top-Ups: ₹{(lab.revenue?.walletCredits || 0).toLocaleString('en-IN')}
                        {(lab.revenue?.walletPlanRevenue || 0) > 0 ? ` • Paid via Wallet: ₹${lab.revenue.walletPlanRevenue.toLocaleString('en-IN')}` : ''}
                      </p>
                    </div>
                  </div>

                  {/* Per-Lab Policy Toggles */}
                  <div className="flex flex-wrap items-center gap-2 pt-0.5 min-w-0 w-full">
                    <button
                      type="button"
                      onClick={() => handleToggleLabField(lab, 'allInOneLabMode')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border flex items-center space-x-1.5 cursor-pointer transition max-w-full ${
                        lab.allInOneLabMode
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <ShieldCheck className="h-3 w-3 shrink-0" />
                      <span className="truncate">
                        {lab.allInOneLabMode
                          ? 'All-in-One Small Lab Mode: ON'
                          : 'Role-Strict Lab Mode'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleLabField(lab, 'allowTechPatientRegistration')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border flex items-center space-x-1.5 cursor-pointer transition max-w-full ${
                        lab.allowTechPatientRegistration !== false
                          ? 'bg-blue-50 text-blue-700 border-blue-200'
                          : 'bg-slate-50 text-slate-500 border-slate-200'
                      }`}
                    >
                      <Users className="h-3 w-3 shrink-0" />
                      <span className="truncate">
                        {lab.allowTechPatientRegistration !== false
                          ? 'Tech Add Patient: ON'
                          : 'Tech Add Patient: OFF'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleLabField(lab, 'allowTechReportApproval')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border flex items-center space-x-1.5 cursor-pointer transition max-w-full ${
                        lab.allowTechReportApproval
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-slate-50 text-slate-600 border-slate-200'
                      }`}
                    >
                      <FileCheck className="h-3 w-3 shrink-0" />
                      <span className="truncate">
                        {lab.allowTechReportApproval
                          ? 'Sign-Off: Owner / Tech Enabled'
                          : 'Sign-Off: Pathologist / Owner Only'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleLabField(lab, 'allowTechCatalogEdit')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border flex items-center space-x-1.5 cursor-pointer transition max-w-full ${
                        lab.allowTechCatalogEdit
                          ? 'bg-purple-50 text-purple-700 border-purple-200'
                          : 'bg-slate-50 text-slate-500 border-slate-200'
                      }`}
                    >
                      <FileUp className="h-3 w-3 shrink-0" />
                      <span className="truncate">
                        {lab.allowTechCatalogEdit
                          ? 'Tech Edit Tests/PDF: ON'
                          : 'Tech Edit Tests/PDF: OFF'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleLabField(lab, 'enableDoctorCommission')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border flex items-center space-x-1.5 cursor-pointer transition max-w-full ${
                        lab.enableDoctorCommission
                          ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                          : 'bg-amber-50 text-amber-800 border-amber-300'
                      }`}
                    >
                      <Stethoscope className="h-3 w-3 shrink-0" />
                      <span className="truncate">
                        {lab.enableDoctorCommission
                          ? 'Mode: Doctor Commission ON'
                          : 'Mode: Independent Lab (No Dr. Commission)'}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ADD NEW LAB MODAL (SUPER ADMIN PROVISIONING WIZARD) */}
      {showAddLabModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between shrink-0">
              <div className="flex items-center space-x-2.5">
                <Building2 className="h-5 w-5 text-blue-400" />
                <div>
                  <h3 className="font-bold text-base">Create New Pathology Laboratory</h3>
                  <p className="text-[11px] text-slate-300">Setup Lab Profile, Logo, Owner Email/Password, Blood/Sample Tests, Wallet &amp; Plan</p>
                </div>
              </div>
              <button onClick={() => setShowAddLabModal(false)} className="text-slate-300 hover:text-white cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form noValidate onSubmit={handleCreateLabSubmit} className="flex-1 min-h-0 flex flex-col overflow-hidden text-xs">
              {addLabError && (
                <div role="alert" className="mx-4 sm:mx-5 mt-3 bg-rose-50 border border-rose-300 text-rose-800 px-3 py-2.5 rounded-xl font-bold flex items-center space-x-2 shrink-0">
                  <ShieldAlert className="h-4 w-4 shrink-0 text-rose-600" />
                  <span>{addLabError}</span>
                </div>
              )}
              <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1 min-h-0">

              {/* 1. Lab Name & Logo */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Laboratory Name *</label>
                  <input
                    type="text"
                    required
                    value={labName}
                    onChange={(e) => setLabName(e.target.value)}
                    placeholder="e.g. Apex Metro Diagnostics"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Phone Number *</label>
                  <input
                    type="text"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="10-digit mobile"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">City / Branch Location</label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g. Lucknow"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Lab Logo (Upload PNG/JPG or URL)</label>
                  <div className="flex items-center space-x-2">
                    <label className="px-3 py-2 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg font-semibold cursor-pointer flex items-center space-x-1 shrink-0">
                      <ImageIcon className="h-3.5 w-3.5" />
                      <span>Choose Logo</span>
                      <input type="file" accept="image/*" className="hidden" onChange={handleLogoFileChange} />
                    </label>
                    {logoUrl && <img src={logoUrl} alt="Preview" className="h-8 w-8 rounded border object-contain" />}
                  </div>
                </div>
              </div>

              {/* 2. Lab Owner Credentials */}
              <div className="bg-blue-50/60 border border-blue-200 rounded-xl p-3.5 space-y-3">
                <h4 className="font-bold text-blue-900 flex items-center space-x-1.5">
                  <Users className="h-4 w-4 text-blue-600" />
                  <span>Lab Owner Credentials (LAB_ADMIN)</span>
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Owner Name *</label>
                    <input
                      type="text"
                      required
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                      placeholder="e.g. Dr. Ramesh Kumar"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Owner Email *</label>
                    <input
                      type="email"
                      required
                      value={ownerEmail}
                      onChange={(e) => setOwnerEmail(e.target.value)}
                      placeholder="owner@newlab.com"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Owner Password *</label>
                    <input
                      type="password"
                      required
                      value={ownerPassword}
                      onChange={(e) => setOwnerPassword(e.target.value)}
                      placeholder="8+ chars (e.g. TestLab@2026)"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* 3. Blood / Sample Tests Provisioning */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
                <label className="block font-bold text-slate-800">Blood / Sample Test Catalog Provisioning</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: 'ALL', label: 'Full 577 Tests' },
                    { id: 'CATEGORIES', label: 'Pick Categories' },
                    { id: 'CUSTOM_PDF', label: 'Upload Rate PDF' },
                    { id: 'EMPTY', label: 'Start Empty' }
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setTestCatalogMode(opt.id as any)}
                      className={`py-2 px-2.5 rounded-lg border font-bold cursor-pointer ${
                        testCatalogMode === opt.id
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {testCatalogMode === 'CATEGORIES' && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {masterCategories.map((c) => {
                      const active = selectedCategories.includes(c.name);
                      return (
                        <button
                          key={c.name}
                          type="button"
                          onClick={() =>
                            setSelectedCategories((prev) =>
                              active ? prev.filter((x) => x !== c.name) : [...prev, c.name]
                            )
                          }
                          className={`px-2.5 py-1 rounded-lg border font-semibold cursor-pointer ${
                            active ? 'bg-purple-600 text-white border-purple-600' : 'bg-white text-slate-700 border-slate-300'
                          }`}
                        >
                          {getCategoryIcon(c.name)} {c.name} ({c.count})
                        </button>
                      );
                    })}
                  </div>
                )}

                {testCatalogMode === 'CUSTOM_PDF' && (
                  <div className="pt-1 flex items-center space-x-2">
                    <label className="px-3 py-2 bg-blue-600 text-white rounded-lg font-bold cursor-pointer">
                      <span>{pdfFilename ? `Selected: ${pdfFilename}` : 'Choose Lab Test PDF'}</span>
                      <input type="file" accept=".pdf,application/pdf" className="hidden" onChange={handleWizardPdfChange} />
                    </label>
                  </div>
                )}
              </div>

              {/* 4. Plan, Wallet & Independent Mode */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Initial Premium Plan</label>
                  <select
                    value={initialPlan}
                    onChange={(e) => setInitialPlan(e.target.value as any)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
                  >
                    <option value="TRIAL">7-Day Free Trial (₹0)</option>
                    <option value="3_MONTH">3 Months Premium (₹1,299)</option>
                    <option value="6_MONTH">6 Months Premium (₹2,199)</option>
                    <option value="12_MONTH">12 Months Annual (₹4,199)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Opening Wallet Balance (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={openingWalletBalance}
                    onChange={(e) => setOpeningWalletBalance(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {/* 5. Staff Workflow & Role Permissions Mode */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-slate-800">5. Lab Staff Workflow &amp; Permissions Setup</p>
                    <p className="text-[11px] text-slate-500">Choose Single-Operator / DMLT full access or Role-Separated Hospital permissions</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setAllInOneLabMode(true);
                        setAllowTechPatientRegistration(true);
                        setAllowTechReportApproval(true);
                        setAllowTechCatalogEdit(true);
                      }}
                      className={`px-2.5 py-1 rounded-lg font-bold border cursor-pointer ${
                        allInOneLabMode
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      🏥 All-in-One Small Lab / DMLT
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAllInOneLabMode(false);
                        setAllowTechPatientRegistration(true);
                        setAllowTechReportApproval(false);
                        setAllowTechCatalogEdit(false);
                      }}
                      className={`px-2.5 py-1 rounded-lg font-bold border cursor-pointer ${
                        !allInOneLabMode
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      🏢 Role-Separated / Custom
                    </button>
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  <label className="flex items-center space-x-2.5 p-2.5 bg-white border border-emerald-200 rounded-xl cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allInOneLabMode}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setAllInOneLabMode(checked);
                        if (checked) {
                          setAllowTechPatientRegistration(true);
                          setAllowTechReportApproval(true);
                          setAllowTechCatalogEdit(true);
                        }
                      }}
                      className="h-4 w-4 rounded accent-emerald-600"
                    />
                    <div>
                      <p className="font-bold text-slate-800">All-in-One Lab Workflow (Zero Permission Popups)</p>
                      <p className="text-[11px] text-slate-500">Ek hi DMLT / Staff sab kaam (Patient Add, Billing, Readings, PDF Sign &amp; Test PDF) kar sake; saara data Lab Admin ke paas sync rahega.</p>
                    </div>
                  </label>

                  <label className="flex items-center space-x-2.5 p-2.5 bg-white border border-slate-200 rounded-xl cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowTechPatientRegistration}
                      onChange={(e) => setAllowTechPatientRegistration(e.target.checked)}
                      className="h-4 w-4 rounded accent-blue-600"
                    />
                    <div>
                      <p className="font-bold text-slate-800">Allow Technician to Add Patients, Orders &amp; Bills</p>
                      <p className="text-[11px] text-slate-500">Technician bina Receptionist permission ke naya patient register &amp; bill bana sake.</p>
                    </div>
                  </label>

                  <label className="flex items-center space-x-2.5 p-2.5 bg-white border border-slate-200 rounded-xl cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowTechReportApproval}
                      onChange={(e) => setAllowTechReportApproval(e.target.checked)}
                      className="h-4 w-4 rounded accent-blue-600"
                    />
                    <div>
                      <p className="font-bold text-slate-800">Allow Technical Staff to Sign-Off &amp; Print Reports</p>
                      <p className="text-[11px] text-slate-500">Recommended for small/independent labs without a separate MD Pathologist.</p>
                    </div>
                  </label>

                  <label className="flex items-center space-x-2.5 p-2.5 bg-white border border-slate-200 rounded-xl cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowTechCatalogEdit}
                      onChange={(e) => setAllowTechCatalogEdit(e.target.checked)}
                      className="h-4 w-4 rounded accent-purple-600"
                    />
                    <div>
                      <p className="font-bold text-slate-800">Allow Technical Staff to Edit Tests &amp; Upload PDF</p>
                      <p className="text-[11px] text-slate-500">Technician test price list, short-codes, aur Rate PDF manage kar sake.</p>
                    </div>
                  </label>

                  <label className="flex items-center space-x-2.5 p-2.5 bg-white border border-slate-200 rounded-xl cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!enableDoctorCommission}
                      onChange={(e) => setEnableDoctorCommission(!e.target.checked)}
                      className="h-4 w-4 rounded accent-amber-600"
                    />
                    <div>
                      <p className="font-bold text-slate-800">Independent Lab Mode (No Doctor Commission)</p>
                      <p className="text-[11px] text-slate-500">Some labs work independently and do not give referral commission to doctors.</p>
                    </div>
                  </label>
                </div>
              </div>
              </div>

              <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end space-x-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowAddLabModal(false)}
                  className="px-4 py-2 border border-slate-300 bg-white rounded-xl font-bold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreatingLab}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold flex items-center space-x-2 cursor-pointer"
                >
                  {isCreatingLab ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                  <span>{isCreatingLab ? 'Provisioning Lab...' : 'Create Lab & Provision Workspace'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* WALLET ADJUST MODAL */}
      {walletTargetLab && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h4 className="font-bold text-slate-800 text-sm">Wallet Adjustment — {walletTargetLab.labName}</h4>
              <button onClick={() => setWalletTargetLab(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">✕</button>
            </div>
            <form onSubmit={handleWalletAdjustSubmit} className="space-y-3 text-xs">
              <div className="flex space-x-2">
                <button
                  type="button"
                  onClick={() => setWalletAction('CREDIT')}
                  className={`flex-1 py-2 rounded-lg font-bold border cursor-pointer ${
                    walletAction === 'CREDIT' ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  + Credit Funds
                </button>
                <button
                  type="button"
                  onClick={() => setWalletAction('DEBIT')}
                  className={`flex-1 py-2 rounded-lg font-bold border cursor-pointer ${
                    walletAction === 'DEBIT' ? 'bg-rose-600 text-white border-rose-600' : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  - Deduct Funds
                </button>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Amount (₹) *</label>
                <input
                  type="number"
                  required
                  min="1"
                  value={walletAmount}
                  onChange={(e) => setWalletAmount(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Note / Reference</label>
                <input
                  type="text"
                  value={walletNote}
                  onChange={(e) => setWalletNote(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end space-x-2 pt-2">
                <button type="button" onClick={() => setWalletTargetLab(null)} className="px-4 py-2 border rounded-lg font-bold cursor-pointer">Cancel</button>
                <button type="submit" disabled={isAdjustingWallet} className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg font-bold cursor-pointer">
                  {isAdjustingWallet ? 'Processing...' : 'Confirm Adjustment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RAZORPAY & UPI QR GATEWAY SETUP MODAL */}
      {showRzpModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 bg-gradient-to-r from-slate-900 to-blue-950 text-white flex items-center justify-between">
              <div className="flex items-center space-x-2.5">
                <div className="bg-blue-500/25 p-2 rounded-xl border border-blue-400/30">
                  <KeyRound className="h-4 w-4 text-blue-200" />
                </div>
                <div>
                  <h4 className="font-bold text-sm">Razorpay &amp; UPI QR Gateway Setup</h4>
                  <p className="text-[11px] text-slate-300">Instant checkout &amp; scannable UPI QR across all customer Labs</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowRzpModal(false)}
                className="p-1.5 hover:bg-white/10 rounded-lg cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveRazorpayConfig} className="p-5 space-y-4 text-xs">
              <div className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${
                razorpayConfig.enabled
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}>
                <div>
                  <p className="font-bold">
                    Status: {razorpayConfig.enabled ? `Connected (${razorpayConfig.mode} • ${razorpayConfig.source})` : 'Not Configured Yet'}
                  </p>
                  <p className="text-[11px] opacity-80">
                    {razorpayConfig.enabled
                      ? `Key: ${razorpayConfig.maskedKeyId}${razorpayConfig.updatedBy ? ` • Saved by ${razorpayConfig.updatedBy}` : ''}`
                      : 'Enter your Razorpay Key ID & Key Secret from Razorpay Dashboard → Account & Settings → API Keys.'}
                  </p>
                </div>
              </div>

              {rzpModalError && (
                <div className="bg-rose-50 border border-rose-200 text-rose-700 px-3 py-2.5 rounded-xl font-semibold">
                  {rzpModalError}
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">Business Name on UPI QR &amp; Checkout</label>
                <input
                  type="text"
                  value={rzpBusinessName}
                  onChange={(e) => setRzpBusinessName(e.target.value)}
                  placeholder="e.g. PathoCare Diagnostics"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl font-semibold"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Razorpay Key ID *</label>
                <input
                  type="text"
                  required
                  value={rzpKeyId}
                  onChange={(e) => setRzpKeyId(e.target.value)}
                  placeholder="rzp_test_xxxxxxxxxx or rzp_live_xxxxxxxxxx"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Razorpay Key Secret *</label>
                <div className="relative">
                  <input
                    type={showRzpSecret ? 'text' : 'password'}
                    required
                    value={rzpKeySecret}
                    onChange={(e) => setRzpKeySecret(e.target.value)}
                    placeholder="Paste your Razorpay Key Secret (encrypted in DB)"
                    className="w-full px-3 py-2 pr-10 border border-slate-300 rounded-xl font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowRzpSecret(!showRzpSecret)}
                    className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showRzpSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <p className="text-[10px] text-slate-400 mt-1">
                  Keys are verified directly with Razorpay API and stored with AES-256-GCM encryption in Neon Cloud DB.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t">
                {razorpayConfig.source === 'DATABASE' ? (
                  <button
                    type="button"
                    disabled={isSavingRzp}
                    onClick={handleClearRazorpayConfig}
                    className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl font-bold cursor-pointer"
                  >
                    Disconnect Keys
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={() => setShowRzpModal(false)}
                    className="px-4 py-2 border border-slate-300 rounded-xl font-bold text-slate-600 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingRzp}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-xl font-bold flex items-center space-x-1.5 cursor-pointer"
                  >
                    {isSavingRzp ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />}
                    <span>{isSavingRzp ? 'Verifying with Razorpay...' : 'Verify & Save Keys'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
