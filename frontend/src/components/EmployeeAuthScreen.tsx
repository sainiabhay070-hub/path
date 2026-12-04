import React, { useState } from 'react';
import axios from 'axios';
import {
  Lock,
  Mail,
  Eye,
  EyeOff,
  UserCheck,
  UserPlus,
  FlaskConical,
  Stethoscope,
  Users,
  Syringe,
  AlertCircle,
  CheckCircle2,
  Loader2,
  KeyRound,
  Phone,
  Clock,
  Briefcase
} from 'lucide-react';
import { API_BASE_URL } from '../apiConfig';
import {
  mapEmployeeToUser,
  setAuthSession,
  type StaffUser
} from '../utils/auth';
import { validatePasswordClient, validateEmailClient, validatePhoneClient } from '../utils/security';

interface EmployeeAuthScreenProps {
  onAuthenticated: (user: StaffUser) => void;
  sessionNotice?: string;
}

export default function EmployeeAuthScreen({
  onAuthenticated,
  sessionNotice
}: EmployeeAuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');

  // Login State
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState(sessionNotice || '');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Registration State
  const [regName, setRegName] = useState('');
  const [regRole, setRegRole] = useState<'PATHOLOGIST' | 'TECHNICIAN' | 'RECEPTIONIST' | 'PHLEBOTOMIST'>('TECHNICIAN');
  const [regDesignation, setRegDesignation] = useState('Senior Lab Analyst (DMLT)');
  const [regDepartment, setRegDepartment] = useState('Hematology & Biochemistry Lab');
  const [regPhone, setRegPhone] = useState('');
  const [regShift, setRegShift] = useState('Morning (08:00 AM - 04:00 PM)');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regSignature, setRegSignature] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [regError, setRegError] = useState('');
  const [regSuccess, setRegSuccess] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);

  const performLogin = async (loginEmail: string, loginPass: string) => {
    setLoginError('');
    setIsLoggingIn(true);
    try {
      const res = await axios.post(`${API_BASE_URL}/api/auth/login`, {
        email: loginEmail.trim(),
        password: loginPass
      });

      const data = res.data;
      if (!data.success || !data.token || !data.user) {
        setLoginError(data.error || 'Authentication failed.');
        return;
      }

      const mappedUser = mapEmployeeToUser(data.user);
      setAuthSession(data.token, mappedUser);
      onAuthenticated(mappedUser);
    } catch (err: any) {
      const msg = err?.response?.data?.error || 'Unable to authenticate with server. Please check credentials.';
      setLoginError(msg);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    if (!validateEmailClient(email)) {
      setLoginError('Please enter a valid Employee Email address.');
      return;
    }
    if (!password) {
      setLoginError('Please enter your Employee Password.');
      return;
    }
    await performLogin(email, password);
  };

  const handleRolePreset = (role: 'PATHOLOGIST' | 'TECHNICIAN' | 'RECEPTIONIST' | 'PHLEBOTOMIST') => {
    setRegRole(role);
    if (role === 'PATHOLOGIST') {
      setRegDesignation('MBBS, MD (Pathology)');
      setRegDepartment('Pathology & Reporting');
    } else if (role === 'TECHNICIAN') {
      setRegDesignation('Senior Lab Analyst (DMLT)');
      setRegDepartment('Hematology & Biochemistry Lab');
    } else if (role === 'RECEPTIONIST') {
      setRegDesignation('Front Desk & Billing Executive');
      setRegDepartment('Front Desk & Billing');
    } else {
      setRegDesignation('Certified Phlebotomist');
      setRegDepartment('Sample Collection & Home Visit');
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError('');
    setRegSuccess('');

    if (!regName.trim() || !regEmail.trim() || !regPassword.trim()) {
      setRegError('Please fill Full Name, Email Address, and Password.');
      return;
    }
    if (!validateEmailClient(regEmail)) {
      setRegError('Please enter a valid Email Address.');
      return;
    }
    if (regPhone.trim() && !validatePhoneClient(regPhone)) {
      setRegError('Please enter a valid 10-13 digit mobile number.');
      return;
    }

    const pwdCheck = validatePasswordClient(regPassword);
    if (!pwdCheck.valid) {
      setRegError(pwdCheck.error || 'Password does not meet security complexity requirements.');
      return;
    }

    setIsRegistering(true);
    try {
      const res = await axios.post(`${API_BASE_URL}/api/auth/register-staff`, {
        name: regName.trim(),
        email: regEmail.trim(),
        password: regPassword,
        role: regRole,
        designation: regDesignation.trim(),
        department: regDepartment.trim(),
        phone: regPhone.trim() || undefined,
        shift: regShift,
        signatureUrl:
          regRole === 'PATHOLOGIST'
            ? regSignature.trim() || `DR_${regName.trim().replace(/\s+/g, '_').toUpperCase()}`
            : undefined
      });

      const data = res.data;
      if (!data.success) {
        setRegError(data.error || 'Registration failed.');
        return;
      }

      if (data.pendingApproval || !data.token) {
        setRegSuccess(
          data.message ||
            'Account submitted! For medical security, your account awaits Lab Administrator approval before you can sign in.'
        );
        setRegPassword('');
        return;
      }

      setRegSuccess(`Employee account verified & created (${data.user.empCode})! Signing you in...`);
      const mapped = mapEmployeeToUser(data.user, regDesignation.trim());
      setAuthSession(data.token, mapped);
      setTimeout(() => {
        onAuthenticated(mapped);
      }, 700);
    } catch (err: any) {
      setRegError(err?.response?.data?.error || 'Could not register employee account.');
    } finally {
      setIsRegistering(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4 sm:p-6">
      <div className="max-w-lg w-full bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-200 p-6 sm:p-8 flex flex-col justify-center">
          <div className="flex border border-slate-200 bg-slate-50 rounded-xl p-1 mb-6 shadow-sm">
            <button
              type="button"
              onClick={() => setMode('login')}
              className={`flex-1 py-2.5 px-3 rounded-lg text-xs font-bold flex items-center justify-center space-x-2 transition cursor-pointer ${
                mode === 'login'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <KeyRound className="h-4 w-4" />
              <span>Employee Sign In</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('register')}
              className={`flex-1 py-2.5 px-3 rounded-lg text-xs font-bold flex items-center justify-center space-x-2 transition cursor-pointer ${
                mode === 'register'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <UserPlus className="h-4 w-4" />
              <span>Create Employee Account</span>
            </button>
          </div>

          {mode === 'login' ? (
            <form noValidate onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Sign In to Your Employee Workspace</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Enter your verified employee email and password to authenticate.
                </p>
              </div>

              {loginError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center space-x-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{loginError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Employee Email ID *
                </label>
                <div className="relative">
                  <Mail className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your employee email"
                    className="w-full pl-10 pr-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Password *
                </label>
                <div className="relative">
                  <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your employee password"
                    className="w-full pl-10 pr-10 py-2.5 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoggingIn}
                className="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white rounded-xl text-sm font-bold shadow-md hover:shadow-lg transition flex items-center justify-center space-x-2 cursor-pointer"
              >
                {isLoggingIn ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Authenticating Employee...</span>
                  </>
                ) : (
                  <>
                    <UserCheck className="h-4 w-4" />
                    <span>Authenticate &amp; Open Dashboard</span>
                  </>
                )}
              </button>

              <p className="text-[11px] text-center text-slate-500 pt-2">
                Note: Suspended or deactivated employee accounts are automatically blocked from logging in.
              </p>
            </form>
          ) : (
            <form noValidate onSubmit={handleRegisterSubmit} className="space-y-3.5 max-h-[75vh] overflow-y-auto pr-1">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Register New Employee Account</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Onboard a Doctor, Technician, Receptionist, or Phlebotomist with HR profile &amp; login credentials.
                </p>
              </div>

              {regError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center space-x-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{regError}</span>
                </div>
              )}

              {regSuccess && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-700 flex items-center space-x-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{regSuccess}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Select Employee Role *
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'PATHOLOGIST', label: 'Doctor (Pathologist)', icon: Stethoscope, color: 'text-emerald-600' },
                    { id: 'TECHNICIAN', label: 'Lab Technician', icon: FlaskConical, color: 'text-purple-600' },
                    { id: 'RECEPTIONIST', label: 'Receptionist', icon: Users, color: 'text-blue-600' },
                    { id: 'PHLEBOTOMIST', label: 'Phlebotomist', icon: Syringe, color: 'text-amber-600' }
                  ].map((r) => {
                    const Icon = r.icon;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => handleRolePreset(r.id as any)}
                        className={`p-2.5 rounded-xl border text-left transition flex items-center space-x-2 cursor-pointer ${
                          regRole === r.id
                            ? 'border-blue-600 bg-blue-50/40 ring-2 ring-blue-500/20'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <Icon className={`h-4 w-4 ${r.color}`} />
                        <span className="text-xs font-bold text-slate-800">{r.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="e.g. Dr. Kavita Joshi"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Designation / Qualification</label>
                  <div className="relative">
                    <Briefcase className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={regDesignation}
                      onChange={(e) => setRegDesignation(e.target.value)}
                      className="w-full pl-8 pr-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Number</label>
                  <div className="relative">
                    <Phone className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full pl-8 pr-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Work Shift</label>
                  <div className="relative">
                    <Clock className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5" />
                    <select
                      value={regShift}
                      onChange={(e) => setRegShift(e.target.value)}
                      className="w-full pl-8 pr-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    >
                      <option>Morning (08:00 AM - 04:00 PM)</option>
                      <option>Evening (02:00 PM - 10:00 PM)</option>
                      <option>Night (10:00 PM - 06:00 AM)</option>
                      <option>Full Day (09:00 AM - 06:00 PM)</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address *</label>
                  <input
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="employee@citypathlab.com"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Password *</label>
                  <div className="relative">
                    <input
                      type={showRegPassword ? 'text' : 'password'}
                      required
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="Min 8 chars (letter + number/symbol)"
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white pr-8 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegPassword(!showRegPassword)}
                      className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {showRegPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>
              </div>

              {regRole === 'PATHOLOGIST' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Doctor Digital Signature Code (Optional)
                  </label>
                  <input
                    type="text"
                    value={regSignature}
                    onChange={(e) => setRegSignature(e.target.value)}
                    placeholder="e.g. DR_KAVITA_MD_REG_1122"
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={isRegistering}
                className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white rounded-xl text-xs font-bold shadow-md transition flex items-center justify-center space-x-2 cursor-pointer"
              >
                {isRegistering ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Creating Verified Employee Account...</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="h-4 w-4" />
                    <span>Register Employee &amp; Sign In</span>
                  </>
                )}
              </button>
            </form>
          )}
      </div>
    </div>
  );
}
