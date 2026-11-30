import React, { useEffect, useState } from 'react';
import axios from 'axios';
import {
  Wallet,
  Crown,
  CreditCard,
  CheckCircle2,
  Clock,
  AlertCircle,
  Loader2,
  ArrowUpRight,
  ArrowDownLeft,
  Sparkles,
  RefreshCw
} from 'lucide-react';
import { API_BASE_URL } from '../apiConfig';

interface LabWalletPlansViewProps {
  onTenantUpdated?: (tenant: any) => void;
}

declare global {
  interface Window {
    Razorpay?: any;
  }
}

export default function LabWalletPlansView({ onTenantUpdated }: LabWalletPlansViewProps) {
  const [loading, setLoading] = useState(true);
  const [tenant, setTenant] = useState<any>(null);
  const [plans, setPlans] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [subscriptions, setSubscriptions] = useState<any[]>([]);
  const [razorpayEnabled, setRazorpayEnabled] = useState(false);
  const [upiReceiverHint, setUpiReceiverHint] = useState('plms.saas@upi');

  const [rechargeAmount, setRechargeAmount] = useState('1299');
  const [utrNumber, setUtrNumber] = useState('');
  const [processing, setProcessing] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const fetchWalletData = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await axios.get(`${API_BASE_URL}/api/saas/wallet`);
      if (res.data?.tenant) {
        setTenant(res.data.tenant);
        onTenantUpdated?.(res.data.tenant);
      }
      setPlans(res.data?.plans || []);
      setTransactions(res.data?.transactions || []);
      setSubscriptions(res.data?.subscriptions || []);
      setRazorpayEnabled(Boolean(res.data?.razorpayEnabled));
      if (res.data?.upiReceiverHint) setUpiReceiverHint(res.data.upiReceiverHint);
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.error || 'Failed to load Lab Wallet & Subscriptions.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWalletData();
  }, []);

  const loadRazorpayScript = (): Promise<boolean> => {
    return new Promise((resolve) => {
      if (window.Razorpay) return resolve(true);
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  };

  const handleRazorpayCheckout = async (opts: { amount?: number; planCode?: string; description: string }) => {
    setErrorMsg('');
    setStatusMsg('');
    setProcessing(true);
    try {
      const orderRes = await axios.post(`${API_BASE_URL}/api/wallet/razorpay/create-order`, {
        amount: opts.amount,
        planCode: opts.planCode
      });
      const { orderId, amountPaise, keyId, amountRupees } = orderRes.data;

      const scriptOk = await loadRazorpayScript();
      if (!scriptOk || !window.Razorpay) {
        setErrorMsg('Could not load Razorpay Checkout SDK. Check internet access or use UPI / UTR submission.');
        setProcessing(false);
        return;
      }

      const rzp = new window.Razorpay({
        key: keyId,
        amount: amountPaise,
        currency: 'INR',
        name: 'PLMS Pathology SaaS',
        description: opts.description,
        order_id: orderId,
        prefill: {
          name: tenant?.labName || 'Pathology Lab',
          email: tenant?.email || '',
          contact: tenant?.phone || ''
        },
        handler: async (response: any) => {
          try {
            const verifyRes = await axios.post(`${API_BASE_URL}/api/wallet/razorpay/verify`, {
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              amount: amountRupees,
              planCode: opts.planCode
            });
            setStatusMsg(verifyRes.data?.message || 'Payment verified & credited!');
            await fetchWalletData();
          } catch (vErr: any) {
            setErrorMsg(vErr?.response?.data?.error || 'Payment signature verification failed.');
          } finally {
            setProcessing(false);
          }
        },
        modal: {
          ondismiss: () => setProcessing(false)
        }
      });
      rzp.open();
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.error || 'Failed to initiate Razorpay payment.');
      setProcessing(false);
    }
  };

  const handleManualUpiSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (processing) return;
    setErrorMsg('');
    setStatusMsg('');
    setProcessing(true);
    try {
      const res = await axios.post(`${API_BASE_URL}/api/wallet/manual-recharge`, {
        amount: Number(rechargeAmount) || 0,
        utrNumber
      });
      setStatusMsg(res.data?.message || 'UPI Recharge submitted for Super Admin approval!');
      setUtrNumber('');
      await fetchWalletData();
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.error || 'Failed to submit manual recharge.');
    } finally {
      setProcessing(false);
    }
  };

  const handleBuyPlanFromWallet = async (planCode: string, planName: string, price: number) => {
    if (processing) return;
    setErrorMsg('');
    setStatusMsg('');
    if ((tenant?.walletBalance || 0) < price) {
      setErrorMsg(`Wallet balance (₹${tenant?.walletBalance || 0}) is less than ₹${price} for ${planName}. Please recharge your Wallet first!`);
      return;
    }
    setProcessing(true);
    try {
      const res = await axios.post(`${API_BASE_URL}/api/saas/subscribe`, { planCode });
      setStatusMsg(res.data?.message || `${planName} activated!`);
      await fetchWalletData();
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.error || 'Failed to activate plan from wallet.');
    } finally {
      setProcessing(false);
    }
  };

  const paidPlans = plans.filter((p) => p.price > 0);

  if (loading && !tenant) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-10 flex flex-col items-center justify-center space-y-3 text-slate-500">
        <Loader2 className="h-7 w-7 animate-spin text-blue-600" />
        <p className="text-xs font-bold">Loading Lab Wallet &amp; SaaS Subscription Plans...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 w-full min-w-0">
      {/* WALLET & SUBSCRIPTION HERO */}
      <div className="bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 rounded-2xl p-5 sm:p-6 text-white shadow-lg flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-blue-500/25 text-blue-200 border border-blue-400/30">
              {tenant?.labCode || 'LAB01'} • {tenant?.labName || 'Pathology Lab'}
            </span>
            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
              tenant?.isPlanActive
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30'
                : 'bg-rose-500/30 text-rose-200 border-rose-400/40'
            }`}>
              {tenant?.subscriptionStatus || 'ACTIVE'} • {tenant?.subscriptionPlan || 'TRIAL'} ({tenant?.daysRemaining ?? 0} Days Left)
            </span>
          </div>
          <h3 className="text-lg sm:text-xl font-bold tracking-tight pt-1">
            Lab Wallet &amp; SaaS Premium Subscriptions
          </h3>
          <p className="text-xs text-slate-300">
            Recharge your Lab Wallet via Razorpay or UPI and activate 3M (₹1,299), 6M (₹2,199), or 12M (₹4,199) plans anytime.
          </p>
        </div>

        <div className="bg-white/10 border border-white/15 rounded-2xl px-5 py-3.5 flex items-center space-x-3 shrink-0">
          <div className="bg-emerald-500/20 p-2.5 rounded-xl">
            <Wallet className="h-6 w-6 text-emerald-300" />
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-wider text-slate-300 font-semibold">Available Wallet Balance</p>
            <h4 className="text-2xl font-extrabold text-white">₹{(tenant?.walletBalance || 0).toLocaleString('en-IN')}</h4>
          </div>
          <button onClick={fetchWalletData} className="p-1.5 hover:bg-white/10 rounded-lg cursor-pointer" title="Refresh Wallet">
            <RefreshCw className={`h-4 w-4 text-slate-300 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl text-xs font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center space-x-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>{statusMsg}</span>
          </div>
          <button onClick={() => setStatusMsg('')} className="font-bold cursor-pointer">✕</button>
        </div>
      )}

      {errorMsg && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 px-4 py-3 rounded-xl text-xs font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center space-x-2">
            <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button onClick={() => setErrorMsg('')} className="font-bold cursor-pointer">✕</button>
        </div>
      )}

      {/* PREMIUM SUBSCRIPTION TIERS (₹1,299 | ₹2,199 | ₹4,199) */}
      <div>
        <h4 className="font-bold text-slate-800 text-sm mb-3 flex items-center space-x-2">
          <Crown className="h-4 w-4 text-amber-500" />
          <span>Choose SaaS Premium Plan (Extend Validity Instantly)</span>
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {paidPlans.map((plan) => {
            const isCurrent = tenant?.subscriptionPlan === plan.code && tenant?.isPlanActive;
            const isPopular = plan.code === '6_MONTH';
            return (
              <div
                key={plan.code}
                className={`rounded-2xl p-5 border flex flex-col justify-between space-y-4 shadow-sm transition ${
                  isPopular
                    ? 'bg-gradient-to-b from-blue-50/80 to-white border-blue-400 ring-1 ring-blue-500/20'
                    : 'bg-white border-slate-200'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                      isPopular ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700'
                    }`}>
                      {plan.badge}
                    </span>
                    {isCurrent && (
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                        Current Plan
                      </span>
                    )}
                  </div>
                  <h5 className="text-base font-bold text-slate-800">{plan.name}</h5>
                  <div className="flex items-baseline space-x-1">
                    <span className="text-3xl font-extrabold text-slate-900">₹{plan.price.toLocaleString('en-IN')}</span>
                    <span className="text-xs text-slate-500">/ {plan.durationDays} days</span>
                  </div>
                  <p className="text-xs text-slate-500 flex items-center space-x-1">
                    <Sparkles className="h-3.5 w-3.5 text-blue-500 shrink-0" />
                    <span>{plan.savingsNote}</span>
                  </p>
                </div>

                <div className="space-y-2 pt-2">
                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => handleBuyPlanFromWallet(plan.code, plan.name, plan.price)}
                    className="w-full py-2.5 px-3 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5 cursor-pointer"
                  >
                    <Wallet className="h-3.5 w-3.5" />
                    <span>Activate with Wallet (₹{plan.price})</span>
                  </button>
                  {razorpayEnabled && (
                    <button
                      type="button"
                      disabled={processing}
                      onClick={() => handleRazorpayCheckout({ planCode: plan.code, description: `PLMS ${plan.name}` })}
                      className="w-full py-2 px-3 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5 cursor-pointer"
                    >
                      <CreditCard className="h-3.5 w-3.5" />
                      <span>Pay Direct via Razorpay</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* RECHARGE WALLET SECTION */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-sm">
          <div className="flex items-center justify-between border-b pb-3">
            <h4 className="font-bold text-slate-800 text-sm">Recharge Lab Wallet</h4>
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
              razorpayEnabled ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-800 border-amber-200'
            }`}>
              {razorpayEnabled ? 'Razorpay Live' : 'UPI / Super Admin Verification Ready'}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {['500', '1299', '2199', '4199'].map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => setRechargeAmount(amt)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                  rechargeAmount === amt ? 'bg-blue-600 text-white border-blue-600' : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                + ₹{amt}
              </button>
            ))}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Recharge Amount (₹) *</label>
            <input
              type="number"
              min="100"
              value={rechargeAmount}
              onChange={(e) => setRechargeAmount(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm font-bold"
            />
          </div>

          {razorpayEnabled ? (
            <button
              type="button"
              disabled={processing}
              onClick={() =>
                handleRazorpayCheckout({
                  amount: Number(rechargeAmount) || 1299,
                  description: `Wallet Recharge for ${tenant?.labName || 'Lab'}`
                })
              }
              className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center justify-center space-x-2 cursor-pointer"
            >
              {processing ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />}
              <span>Instant Pay ₹{rechargeAmount} via Razorpay</span>
            </button>
          ) : (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-[11px] text-slate-600">
              To enable instant 1-click Razorpay Checkout, set <code className="font-mono text-blue-700">RAZORPAY_KEY_ID</code> &amp;{' '}
              <code className="font-mono text-blue-700">RAZORPAY_KEY_SECRET</code> on the backend server. Meanwhile, submit UPI UTR below or ask Super Admin to credit!
            </div>
          )}

          {/* Manual UPI / UTR Submission */}
          <form onSubmit={handleManualUpiSubmit} className="pt-2 border-t space-y-2.5">
            <p className="text-xs font-bold text-slate-700">
              Manual UPI Payment? Pay to <span className="font-mono text-blue-700">{upiReceiverHint}</span> &amp; enter UTR:
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                required
                value={utrNumber}
                onChange={(e) => setUtrNumber(e.target.value)}
                placeholder="Enter 12-digit UPI UTR / Ref No."
                className="flex-1 px-3 py-2 border border-slate-300 rounded-xl text-xs font-mono"
              />
              <button
                type="submit"
                disabled={processing}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold cursor-pointer shrink-0"
              >
                Submit UTR for Approval
              </button>
            </div>
          </form>
        </div>

        {/* WALLET PASSBOOK LEDGER */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-sm">
          <h4 className="font-bold text-slate-800 text-sm border-b pb-3">Wallet Passbook &amp; Subscription Ledger</h4>
          {transactions.length === 0 && subscriptions.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">No wallet or subscription transactions yet.</p>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {transactions.map((tx) => {
                const isCredit = tx.type.startsWith('CREDIT');
                return (
                  <div key={tx.id} className="p-3 rounded-xl border border-slate-100 bg-slate-50/60 flex items-center justify-between gap-3">
                    <div className="flex items-start space-x-2.5 min-w-0">
                      <div className={`p-1.5 rounded-lg shrink-0 ${isCredit ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                        {isCredit ? <ArrowDownLeft className="h-3.5 w-3.5" /> : <ArrowUpRight className="h-3.5 w-3.5" />}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-800 truncate">{tx.description}</p>
                        <p className="text-[10px] text-slate-400">
                          {new Date(tx.createdAt).toLocaleString()} • {tx.paymentMethod || 'WALLET'} •{' '}
                          <span className={tx.status === 'PENDING' ? 'text-amber-600 font-bold' : tx.status === 'REJECTED' ? 'text-rose-600 font-bold' : 'text-emerald-600 font-bold'}>
                            {tx.status}
                          </span>
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className={`text-xs font-extrabold ${isCredit ? 'text-emerald-600' : 'text-rose-600'}`}>
                        {isCredit ? '+' : '-'}₹{tx.amount}
                      </p>
                      <p className="text-[10px] text-slate-400 flex items-center justify-end space-x-0.5">
                        <Clock className="h-2.5 w-2.5" />
                        <span>Bal: ₹{tx.balanceAfter}</span>
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
