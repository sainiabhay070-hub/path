import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { API_BASE_URL } from '../apiConfig';
import { 
  Stethoscope, 
  Users, 
  PlusCircle, 
  TrendingUp, 
  CheckCircle2, 
  Building2, 
  CreditCard,
  Percent,
  RefreshCw
} from 'lucide-react';

interface DoctorItem {
  id: string;
  fullName: string;
  degree: string;
  hospital: string;
  phone: string;
  commissionPct: number;
  totalOrders: number;
  totalBilled: number;
  totalCommission: number;
  paidCommission?: number;
  balanceCommission?: number;
}

export default function DoctorCommissionView() {
  const [doctors, setDoctors] = useState<DoctorItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingDoctor, setSavingDoctor] = useState(false);
  const [payingDoctorId, setPayingDoctorId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);

  // Form State
  const [fullName, setFullName] = useState('');
  const [degree, setDegree] = useState('MBBS');
  const [hospital, setHospital] = useState('');
  const [phone, setPhone] = useState('');
  const [commissionPct, setCommissionPct] = useState(15);

  const fetchDoctors = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await axios.get(`${API_BASE_URL}/api/doctors`);
      if (Array.isArray(res.data)) {
        setDoctors(res.data);
      }
    } catch (err: any) {
      console.error('Error fetching doctors:', err);
      setErrorMsg(err?.response?.data?.error || 'Failed to load referring doctors from Cloud Database.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDoctors();
  }, []);

  const handleAddDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingDoctor) return;
    if (!fullName.trim()) {
      alert('Please enter doctor name!');
      return;
    }

    const rawName = fullName.trim();
    const docName = /^dr\./i.test(rawName) ? rawName : `Dr. ${rawName}`;

    setSavingDoctor(true);
    try {
      await axios.post(`${API_BASE_URL}/api/doctors`, {
        fullName: docName,
        degree: degree || 'MBBS',
        hospital: hospital || 'Civil Hospital',
        phone: phone || '—',
        commissionPct: Number(commissionPct) || 15
      });
      alert(`${docName} saved permanently to Cloud Database (${commissionPct}% commission)!`);
      setShowAddModal(false);
      setFullName('');
      setHospital('');
      setPhone('');
      await fetchDoctors();
    } catch (err: any) {
      console.error('Backend doctor save error:', err);
      alert(err?.response?.data?.error || 'Failed to register doctor in database. Please verify connection or permissions.');
    } finally {
      setSavingDoctor(false);
    }
  };

  const handlePayPayout = async (doc: DoctorItem) => {
    const balance = doc.balanceCommission !== undefined
      ? doc.balanceCommission
      : Math.max(0, doc.totalCommission - (doc.paidCommission || 0));
    if (balance <= 0 || payingDoctorId) return;

    setPayingDoctorId(doc.id);
    try {
      const res = await axios.post(`${API_BASE_URL}/api/doctors/${doc.id}/payout`, {
        amount: balance
      });
      alert(res.data?.message || `Recorded ₹${balance} payout to ${doc.fullName}!`);
      await fetchDoctors();
    } catch (err: any) {
      alert(err?.response?.data?.error || 'Failed to record commission payout in database.');
    } finally {
      setPayingDoctorId(null);
    }
  };

  const totalPatientsReferred = doctors.reduce((sum, d) => sum + d.totalOrders, 0);
  const totalBilled = doctors.reduce((sum, d) => sum + d.totalBilled, 0);
  const totalCommissionPayable = doctors.reduce(
    (sum, d) => sum + (d.balanceCommission !== undefined ? d.balanceCommission : Math.max(0, d.totalCommission - (d.paidCommission || 0))),
    0
  );

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 px-4 py-3 rounded-xl text-xs font-medium flex items-center justify-between gap-3 flex-wrap">
          <span>{errorMsg}</span>
          <button onClick={fetchDoctors} className="px-3 py-1 bg-rose-100 hover:bg-rose-200 rounded-lg font-bold cursor-pointer">
            Retry Sync
          </button>
        </div>
      )}
      
      {/* 1. TOP HEADER & ACTION */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-slate-800">Doctor Referral & Commission Management</h3>
          <p className="text-xs text-slate-500">Track doctor incentives, patient referrals and monthly payout statements</p>
        </div>
        <div className="flex items-center space-x-3 shrink-0">
          <button 
            onClick={fetchDoctors}
            className="p-2 text-slate-600 hover:bg-slate-100 rounded-lg border border-slate-200 transition cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin text-blue-600' : ''}`} />
          </button>
          <button 
            onClick={() => setShowAddModal(true)}
            className="flex items-center space-x-1.5 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-xs font-bold shadow-md shadow-blue-500/20 transition cursor-pointer"
          >
            <PlusCircle className="h-4 w-4" />
            <span>Add Referring Doctor</span>
          </button>
        </div>
      </div>

      {/* 2. KPI STATS CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Affiliated Doctors</p>
            <h4 className="text-2xl font-bold text-slate-800 mt-1">{doctors.length}</h4>
            <p className="text-[11px] text-slate-400 mt-0.5">Active referral network</p>
          </div>
          <div className="p-3 rounded-xl bg-blue-50 text-blue-600">
            <Stethoscope className="h-6 w-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Patients Referred</p>
            <h4 className="text-2xl font-bold text-slate-800 mt-1">{totalPatientsReferred}</h4>
            <p className="text-[11px] text-slate-400 mt-0.5">Total referred footfall</p>
          </div>
          <div className="p-3 rounded-xl bg-purple-50 text-purple-600">
            <Users className="h-6 w-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Referred Revenue</p>
            <h4 className="text-2xl font-bold text-slate-800 mt-1">₹{totalBilled.toLocaleString('en-IN')}</h4>
            <p className="text-[11px] text-slate-400 mt-0.5">From doctor prescriptions</p>
          </div>
          <div className="p-3 rounded-xl bg-emerald-50 text-emerald-600">
            <TrendingUp className="h-6 w-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Commission Payable</p>
            <h4 className="text-2xl font-bold text-rose-600 mt-1">₹{totalCommissionPayable.toLocaleString('en-IN')}</h4>
            <p className="text-[11px] text-slate-400 mt-0.5">Net incentive owed</p>
          </div>
          <div className="p-3 rounded-xl bg-rose-50 text-rose-600">
            <Percent className="h-6 w-6" />
          </div>
        </div>
      </div>

      {/* 3. DOCTORS DIRECTORY TABLE */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="font-bold text-slate-800 text-sm">Doctor Commission Directory & Payout Statements</h4>
            <p className="text-xs text-slate-400">Reconciliation based on monthly test referrals</p>
          </div>
          <span className="text-xs font-semibold bg-blue-50 text-blue-700 px-3 py-1 rounded-full shrink-0">
            {doctors.length} Doctors Registered
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead className="bg-slate-50 text-[11px] uppercase font-semibold text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Doctor Name</th>
                <th className="py-3 px-4">Affiliated Clinic / Hospital</th>
                <th className="py-3 px-4">Phone</th>
                <th className="py-3 px-4">Commission %</th>
                <th className="py-3 px-4">Referred Patients</th>
                <th className="py-3 px-4">Total Billed</th>
                <th className="py-3 px-4 font-bold text-rose-700">Balance / Earned</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {doctors.length === 0 && !loading ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-xs text-slate-400">
                    No referring doctors found in database.
                  </td>
                </tr>
              ) : doctors.map((d) => {
                const paidAmt = d.paidCommission || 0;
                const balanceAmt = d.balanceCommission !== undefined
                  ? d.balanceCommission
                  : Math.max(0, d.totalCommission - paidAmt);
                return (
                <tr key={d.id} className="hover:bg-slate-50/70 transition">
                  <td className="py-3 px-4">
                    <p className="font-bold text-slate-900 text-sm">{d.fullName}</p>
                    <p className="text-[11px] text-slate-500">{d.degree}</p>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600">
                    <div className="flex items-center space-x-1">
                      <Building2 className="h-3 w-3 text-slate-400 shrink-0" />
                      <span>{d.hospital || 'Private Practice'}</span>
                    </div>
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-slate-600">
                    {d.phone || '—'}
                  </td>
                  <td className="py-3 px-4">
                    <span className="bg-purple-50 text-purple-700 font-bold px-2 py-0.5 rounded text-xs border border-purple-200">
                      {d.commissionPct}%
                    </span>
                  </td>
                  <td className="py-3 px-4 font-mono font-bold text-slate-800">
                    {d.totalOrders}
                  </td>
                  <td className="py-3 px-4 font-semibold text-slate-700">
                    ₹{d.totalBilled.toLocaleString('en-IN')}
                  </td>
                  <td className="py-3 px-4 font-mono">
                    <span className="font-bold text-rose-600 block">₹{balanceAmt.toLocaleString('en-IN')} due</span>
                    <span className="text-[10px] text-slate-400">Earned: ₹{d.totalCommission.toLocaleString('en-IN')} | Paid: ₹{paidAmt.toLocaleString('en-IN')}</span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    {balanceAmt > 0 ? (
                      <button 
                        disabled={payingDoctorId === d.id}
                        onClick={() => handlePayPayout(d)}
                        className="px-3 py-1 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 text-emerald-700 text-xs font-bold rounded-lg border border-emerald-200 transition cursor-pointer whitespace-nowrap"
                      >
                        {payingDoctorId === d.id ? 'Processing...' : `Pay ₹${balanceAmt.toLocaleString('en-IN')}`}
                      </button>
                    ) : d.totalCommission > 0 ? (
                      <span className="inline-flex items-center space-x-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                        <CheckCircle2 className="h-3 w-3" />
                        <span>Settled</span>
                      </span>
                    ) : (
                      <span className="text-[11px] text-slate-400">No balance</span>
                    )}
                  </td>
                </tr>
              );})}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. ADD DOCTOR MODAL */}
      {showAddModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b pb-3">
              <h4 className="font-bold text-slate-900 text-base">Register New Referring Doctor</h4>
              <button onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>

            <form onSubmit={handleAddDoctor} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Doctor Full Name *</label>
                <input 
                  type="text" 
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Dr. Rajesh Mishra"
                  className="w-full px-3 py-2 border rounded-lg text-sm"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Qualification / Degree</label>
                  <input 
                    type="text" 
                    value={degree}
                    onChange={(e) => setDegree(e.target.value)}
                    placeholder="e.g. MD, MBBS"
                    className="w-full px-3 py-2 border rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Commission %</label>
                  <input 
                    type="number" 
                    value={commissionPct}
                    onChange={(e) => setCommissionPct(parseFloat(e.target.value) || 0)}
                    min="0"
                    max="100"
                    className="w-full px-3 py-2 border rounded-lg text-sm font-bold text-purple-700"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Clinic / Hospital Name</label>
                <input 
                  type="text" 
                  value={hospital}
                  onChange={(e) => setHospital(e.target.value)}
                  placeholder="e.g. Mishra Nursing Home, Civil Lines"
                  className="w-full px-3 py-2 border rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Phone</label>
                <input 
                  type="text" 
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="e.g. 9811223344"
                  className="w-full px-3 py-2 border rounded-lg text-sm"
                />
              </div>

              <div className="flex space-x-2 pt-3">
                <button 
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="flex-1 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition"
                >
                  Cancel
                </button>
                <button 
                  type="submit"
                  className="flex-1 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg shadow transition cursor-pointer"
                >
                  Save Doctor
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
