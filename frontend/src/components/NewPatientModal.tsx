import React, { useState, useEffect, useMemo, useRef } from 'react';
import axios from 'axios';
import { API_BASE_URL } from '../apiConfig';
import { validatePhoneClient } from '../utils/security';
import {
  rankCatalogTests,
  getCategoryIcon,
  type LabCatalogTest,
  type CategorySummaryItem
} from '../utils/testSearch';
import { 
  X, 
  User, 
  CheckSquare, 
  Square, 
  QrCode, 
  Printer, 
  Loader2, 
  PackageCheck,
  Search,
  FlaskConical,
  Activity,
  Layers,
  Sparkles,
  Clock,
  ShieldCheck,
  Check
} from 'lucide-react';

export type TestOption = LabCatalogTest;

const POPULAR_TEST_CODES = ['CBC', 'HB', 'LFT', 'KFT', 'TF', 'BSF', 'HBA1C', 'URM', 'DENGU', 'WIDAL'];

type PatientSalutation = 'Mr.' | 'Mrs.' | 'Miss' | 'Baby' | 'Baby of' | '';
const SALUTATION_PREFIX_REGEX = /^(mr\.?|mrs\.?|miss|ms\.?|baby\s+of|baby|master|dr\.?)\s+/i;

function getAutoSalutation(ageValue: string, genderValue: string): PatientSalutation {
  const trimmed = String(ageValue ?? '').trim();
  const parsedAge = trimmed === '' ? NaN : parseFloat(trimmed);

  if (!isNaN(parsedAge) && parsedAge >= 0) {
    if (parsedAge < 1) {
      return 'Baby of';
    }
    if (parsedAge <= 12) {
      return 'Baby';
    }
    if (genderValue === 'FEMALE') {
      return parsedAge <= 21 ? 'Miss' : 'Mrs.';
    }
    return 'Mr.';
  }

  if (genderValue === 'FEMALE') return 'Mrs.';
  return 'Mr.';
}

function buildDisplayPatientName(salutation: PatientSalutation, rawName: string): string {
  const trimmed = rawName.trim().replace(/\s+/g, ' ');
  if (!trimmed) return '';
  if (!salutation || SALUTATION_PREFIX_REGEX.test(trimmed)) {
    return trimmed;
  }
  return `${salutation} ${trimmed}`;
}

interface NewPatientModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPatientRegistered: (patientData: any) => void;
  onPrintReceipt?: (orderData: any) => void;
  enableDoctorCommission?: boolean;
}

export default function NewPatientModal({
  isOpen,
  onClose,
  onPatientRegistered,
  onPrintReceipt,
  enableDoctorCommission = true
}: NewPatientModalProps) {
  const [salutation, setSalutation] = useState<PatientSalutation>('Mr.');
  const [isSalutationManual, setIsSalutationManual] = useState(false);
  const [fullName, setFullName] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState('MALE');
  const [phone, setPhone] = useState('');
  const [doctorMode, setDoctorMode] = useState<'list' | 'manual'>('list');
  const [doctor, setDoctor] = useState('Self / Walk-in');
  const [manualDoctorName, setManualDoctorName] = useState('');
  const [doctorList, setDoctorList] = useState<any[]>([]);
  const [doctorsError, setDoctorsError] = useState('');
  const [catalogTests, setCatalogTests] = useState<TestOption[]>([]);
  const [catalogCategories, setCatalogCategories] = useState<CategorySummaryItem[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState('');
  const [selectedTests, setSelectedTests] = useState<TestOption[]>([]);
  const [discount, setDiscount] = useState<number>(0);
  const [showBarcodePreview, setShowBarcodePreview] = useState(false);
  const [newOrderData, setNewOrderData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [savingStatusText, setSavingStatusText] = useState('Saving Patient Order...');
  const [formError, setFormError] = useState('');
  const formScrollRef = useRef<HTMLFormElement>(null);

  // Category, Subcategory & Short-Form Search Filters
  const [activeCategory, setActiveCategory] = useState('All');
  const [activeSubCategory, setActiveSubCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  const resetForm = () => {
    setSalutation('Mr.');
    setIsSalutationManual(false);
    setFullName('');
    setAge('');
    setGender('MALE');
    setPhone('');
    setDoctorMode('list');
    setDoctor('Self / Walk-in');
    setManualDoctorName('');
    setSelectedTests([]);
    setDiscount(0);
    setShowBarcodePreview(false);
    setNewOrderData(null);
    setSearchQuery('');
    setActiveCategory('All');
    setActiveSubCategory('All');
    setDoctorsError('');
    setCatalogError('');
    setFormError('');
  };

  const handleAgeChange = (nextAge: string) => {
    setAge(nextAge);
    if (!isSalutationManual) {
      setSalutation(getAutoSalutation(nextAge, gender));
    }
  };

  const handleGenderChange = (nextGender: string) => {
    setGender(nextGender);
    if (!isSalutationManual) {
      setSalutation(getAutoSalutation(age, nextGender));
    }
  };

  const handleFullNameChange = (nextName: string) => {
    setFullName(nextName);
    if (!isSalutationManual && nextName.trim()) {
      setSalutation(getAutoSalutation(age, gender));
    }
  };

  const handleCloseModal = () => {
    resetForm();
    onClose();
  };

  const loadCatalogAndDoctors = () => {
    setDoctorsError('');
    setCatalogError('');
    setCatalogLoading(true);

    // Warm up Render/Neon backend immediately while loading doctors & tests
    fetch(`${API_BASE_URL}/api/health`).catch(() => {});

    axios.get(`${API_BASE_URL}/api/doctors`)
      .then(res => {
        if (Array.isArray(res.data)) {
          setDoctorList(res.data);
          setDoctorsError('');
        }
      })
      .catch(e => {
        console.error('Doctor fetch error:', e);
        setDoctorsError('Could not load referring doctors list from Cloud Database.');
      });

    axios.get(`${API_BASE_URL}/api/tests`)
      .then(res => {
        if (res.data && Array.isArray(res.data.tests)) {
          setCatalogTests(res.data.tests);
          setCatalogCategories(res.data.categories || []);
          setCatalogError('');
        }
      })
      .catch(e => {
        console.error('Catalog fetch error:', e);
        setCatalogError('Could not load lab test catalog from Cloud Database.');
      })
      .finally(() => setCatalogLoading(false));
  };

  useEffect(() => {
    if (isOpen) {
      loadCatalogAndDoctors();
    } else {
      resetForm();
    }
  }, [isOpen]);

  const activeSubCategories = useMemo(() => {
    if (activeCategory === 'All') return [];
    const found = catalogCategories.find(c => c.name === activeCategory);
    return found ? found.subCategories : [];
  }, [activeCategory, catalogCategories]);

  // Smart Short-Form Ranked Search + Category/Subcategory Filter
  const filteredTests = useMemo(() => {
    return rankCatalogTests(catalogTests, searchQuery, activeCategory, activeSubCategory);
  }, [catalogTests, searchQuery, activeCategory, activeSubCategory]);

  // Group filtered tests by Category > Subcategory when browsing (flat ranked list when typing search query)
  const groupedSections = useMemo(() => {
    const groups: { key: string; category: string; subCategory: string; tests: TestOption[] }[] = [];
    const map = new Map<string, { key: string; category: string; subCategory: string; tests: TestOption[] }>();

    for (const test of filteredTests) {
      const groupKey = `${test.category} > ${test.subCategory}`;
      if (!map.has(groupKey)) {
        const entry = {
          key: groupKey,
          category: test.category,
          subCategory: test.subCategory,
          tests: [] as TestOption[]
        };
        map.set(groupKey, entry);
        groups.push(entry);
      }
      map.get(groupKey)!.tests.push(test);
    }
    return groups;
  }, [filteredTests]);

  if (!isOpen) return null;

  const toggleTest = (test: TestOption) => {
    setSelectedTests(prev =>
      prev.some(t => t.id === test.id)
        ? prev.filter(t => t.id !== test.id)
        : [...prev, test]
    );
  };

  const removeSelectedTest = (testId: string) => {
    setSelectedTests(prev => prev.filter(t => t.id !== testId));
  };

  const subtotal = selectedTests.reduce((sum, t) => sum + t.price, 0);
  const finalAmount = Math.max(0, subtotal - discount);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    setFormError('');

    const trimmedRawName = fullName.trim();
    const formattedFullName = buildDisplayPatientName(salutation, trimmedRawName);

    if (!formattedFullName || trimmedRawName.length < 2) {
      setFormError('Please enter Patient Full Name (at least 2 characters).');
      formScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (!validatePhoneClient(phone)) {
      setFormError('Please enter a valid 10-13 digit Mobile Phone number.');
      formScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (age.trim() !== '') {
      const parsedAge = Number(age);
      if (isNaN(parsedAge) || parsedAge < 0 || parsedAge > 130) {
        setFormError('Patient Age must be between 0 and 130 years.');
        formScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
    }
    if (selectedTests.length === 0) {
      setFormError('Please select at least one diagnostic test before creating the bill.');
      formScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const trimmedManualDoctor = manualDoctorName.trim();
    const effectiveDoctor =
      doctorMode === 'manual'
        ? trimmedManualDoctor || 'Self / Walk-in'
        : doctor;
    const isManualDoctor = doctorMode === 'manual' && trimmedManualDoctor.length > 0;

    setIsLoading(true);
    setSavingStatusText('Saving Patient Order...');
    const clientRequestId = `REQ-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const payload = {
      fullName: formattedFullName,
      age,
      gender,
      phone,
      doctor: effectiveDoctor,
      isManualDoctor,
      testsList: selectedTests.map((t) => ({ id: t.id, code: t.code, name: t.name })),
      discount,
      clientRequestId
    };

    try {
      let response: any = null;
      let lastError: any = null;

      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          if (attempt > 0) {
            setSavingStatusText(`Waking Cloud Server (Retry ${attempt}/2)...`);
            await fetch(`${API_BASE_URL}/api/health`).catch(() => {});
            await new Promise((r) => setTimeout(r, 2000));
            setSavingStatusText('Saving Patient Order...');
          }
          response = await axios.post(`${API_BASE_URL}/api/orders`, payload);
          break;
        } catch (err: any) {
          lastError = err;
          const st = err?.response?.status;
          const canRetryCold = !err?.response || st === 502 || st === 503 || st === 504;
          if (!canRetryCold || attempt === 2 || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
            throw err;
          }
        }
      }

      const savedOrder = response?.data;
      if (!savedOrder) throw lastError || new Error('Empty response from server');
      setNewOrderData(savedOrder);
      onPatientRegistered(savedOrder);
      setShowBarcodePreview(true);

    } catch (error: any) {
      console.error('Error saving to cloud database:', error);
      const serverMsg = error?.response?.data?.error;
      const errStatus = error?.response?.status;
      if (serverMsg) {
        setFormError(serverMsg);
      } else if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setFormError('Internet connection appears offline. Reconnect WiFi/data and click Confirm Order again.');
      } else if (!errStatus || errStatus === 502 || errStatus === 503 || errStatus === 504) {
        setFormError('Cloud server was waking up from idle sleep (or temporary connection drop). Server is awake now — please click Confirm Order once more.');
      } else {
        setFormError(`Failed to save patient order (HTTP ${errStatus}). Please try again.`);
      }
      formScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setIsLoading(false);
      setSavingStatusText('Saving Patient Order...');
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center z-50 p-2 sm:p-4">
      {/* EXPANDED CONTAINER: max-w-4xl for comfortable category grid */}
      <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full overflow-hidden border border-slate-200 flex flex-col h-[92vh]">
        
        {/* 1. Modal Header */}
        <div className="p-4 sm:p-5 border-b-2 border-slate-200 flex items-center justify-between bg-slate-50 shrink-0">
          <div className="flex items-center space-x-3">
            <div className="bg-blue-600 p-2.5 rounded-xl text-white shadow-md shadow-blue-500/20">
              <User className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-slate-950 text-base">New Patient Registration &amp; Bill</h3>
              <p className="text-xs font-semibold text-slate-700">Enter patient info, pick tests, and generate bill &amp; sample barcode in 1 step</p>
            </div>
          </div>
          <button 
            onClick={handleCloseModal} 
            className="p-1.5 text-slate-600 hover:text-slate-950 rounded-lg hover:bg-slate-200 transition cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 2. Modal Body (Scrollable Form) */}
        {!showBarcodePreview ? (
          <form ref={formScrollRef} noValidate onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
            {formError && (
              <div role="alert" className="bg-rose-50 border-2 border-rose-300 text-rose-800 px-3.5 py-2.5 rounded-xl text-xs font-bold">
                {formError}
              </div>
            )}
            
            {/* SECTION A: PATIENT DEMOGRAPHICS */}
            <div className="bg-slate-50 p-4 rounded-xl border-2 border-slate-300 shadow-2xs space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 flex items-center space-x-1.5">
                  <User className="h-3.5 w-3.5 text-blue-700" />
                  <span>1. Patient Details</span>
                </h4>
                {fullName.trim() && (
                  <span className="text-[11px] font-bold text-blue-800 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-full">
                    Print Name: {buildDisplayPatientName(salutation, fullName)}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-6">
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-slate-900">Title &amp; Full Name *</label>
                    {isSalutationManual ? (
                      <button
                        type="button"
                        onClick={() => {
                          setIsSalutationManual(false);
                          setSalutation(getAutoSalutation(age, gender));
                        }}
                        className="text-[10px] font-bold text-blue-700 hover:underline cursor-pointer"
                      >
                        ↺ Auto by Age
                      </button>
                    ) : (
                      <span className="text-[10px] font-bold text-slate-600">Auto by Age/Gender</span>
                    )}
                  </div>
                  <div className="flex rounded-lg border-[1.5px] border-slate-400 bg-white overflow-hidden focus-within:ring-2 focus-within:ring-blue-600 focus-within:border-blue-600">
                    <select
                      aria-label="Patient Title"
                      value={salutation}
                      onChange={(e) => {
                        setSalutation(e.target.value as PatientSalutation);
                        setIsSalutationManual(true);
                      }}
                      className="bg-slate-100 border-r-[1.5px] border-slate-300 px-2.5 py-2 text-sm font-extrabold text-slate-950 focus:outline-none cursor-pointer shrink-0"
                    >
                      <option value="Mr.">Mr.</option>
                      <option value="Mrs.">Mrs.</option>
                      <option value="Miss">Miss</option>
                      <option value="Baby">Baby</option>
                      <option value="Baby of">Baby of</option>
                      <option value="">No Title</option>
                    </select>
                    <input 
                      type="text" 
                      placeholder={salutation === 'Baby of' ? 'e.g. Sunita Devi' : 'e.g. Ramesh Kumar'}
                      value={fullName}
                      onChange={(e) => handleFullNameChange(e.target.value)}
                      className="flex-1 min-w-0 px-3 py-2 text-sm text-slate-950 font-bold placeholder:text-slate-500 placeholder:font-semibold focus:outline-none bg-white"
                      required
                    />
                  </div>
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-xs font-bold text-slate-900 mb-1">Mobile Phone *</label>
                  <input 
                    type="tel" 
                    placeholder="9876543210"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-2 text-sm border-[1.5px] border-slate-400 rounded-lg focus:ring-2 focus:ring-blue-600 focus:border-blue-600 focus:outline-none bg-white font-mono font-bold text-slate-950 placeholder:text-slate-500 placeholder:font-semibold"
                    required
                  />
                </div>

                <div className="sm:col-span-3 grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-bold text-slate-900 mb-1">Age (Yrs)</label>
                    <input 
                      type="number" 
                      min={0}
                      max={130}
                      placeholder="35"
                      value={age}
                      onChange={(e) => handleAgeChange(e.target.value)}
                      className="w-full px-2 py-2 text-sm border-[1.5px] border-slate-400 rounded-lg focus:ring-2 focus:ring-blue-600 focus:border-blue-600 focus:outline-none bg-white text-center font-extrabold text-slate-950 placeholder:text-slate-500 placeholder:font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-900 mb-1">Gender</label>
                    <select 
                      value={gender} 
                      onChange={(e) => handleGenderChange(e.target.value)}
                      className="w-full px-1.5 py-2 text-sm border-[1.5px] border-slate-400 rounded-lg focus:ring-2 focus:ring-blue-600 focus:border-blue-600 focus:outline-none bg-white font-bold text-slate-950 cursor-pointer"
                    >
                      <option value="MALE">Male</option>
                      <option value="FEMALE">Female</option>
                      <option value="OTHER">Other</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Referring Doctor: Saved Directory OR Quick Manual Name */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <div className="flex items-center space-x-2">
                    <label className="block text-xs font-bold text-slate-900">
                      {enableDoctorCommission ? 'Referring Doctor / Consultant' : 'Referring Doctor (Optional — Independent Lab)'}
                    </label>
                    {!enableDoctorCommission && (
                      <span className="text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300 px-2 py-0.5 rounded-full">
                        No Dr. Commission
                      </span>
                    )}
                  </div>

                  <div className="inline-flex rounded-lg bg-slate-200 p-0.5 border border-slate-300">
                    <button
                      type="button"
                      onClick={() => setDoctorMode('list')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                        doctorMode === 'list'
                          ? 'bg-white text-slate-950 shadow-2xs'
                          : 'text-slate-700 hover:text-slate-950'
                      }`}
                    >
                      Saved List
                    </button>
                    <button
                      type="button"
                      onClick={() => setDoctorMode('manual')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                        doctorMode === 'manual'
                          ? 'bg-blue-600 text-white shadow-2xs'
                          : 'text-slate-700 hover:text-slate-950'
                      }`}
                    >
                      ✍️ Manual Name
                    </button>
                  </div>
                </div>

                {doctorsError && doctorMode === 'list' && (
                  <p className="text-[11px] font-semibold text-amber-900 bg-amber-50 border border-amber-300 px-2.5 py-1 rounded mb-1.5">
                    {doctorsError} Using Walk-in default until connection is restored.
                  </p>
                )}

                {doctorMode === 'list' ? (
                  <select 
                    value={doctor} 
                    onChange={(e) => {
                      if (e.target.value === '__MANUAL__') {
                        setDoctorMode('manual');
                      } else {
                        setDoctor(e.target.value);
                      }
                    }}
                    className="w-full px-3 py-2 text-sm border-[1.5px] border-slate-400 rounded-lg focus:ring-2 focus:ring-blue-600 focus:border-blue-600 focus:outline-none bg-white font-bold text-slate-950 cursor-pointer"
                  >
                    <option value="Self / Walk-in">
                      {enableDoctorCommission ? 'Self / Walk-in (0% Incentive)' : 'Self / Walk-in (Direct Patient)'}
                    </option>
                    {doctorList.filter(d => d.fullName !== 'Self / Walk-in').map(d => (
                      <option key={d.id} value={d.fullName}>
                        {enableDoctorCommission
                          ? `${d.fullName} (${d.degree || 'MD'} - ${d.commissionPct}% Referral Incentive)`
                          : `${d.fullName} (${d.degree || 'MD'})`}
                      </option>
                    ))}
                    <option value="__MANUAL__">
                      ✍️ Enter Doctor Name Manually (Report Ref. Only — Not Added to Commission List)...
                    </option>
                  </select>
                ) : (
                  <div className="space-y-1">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        autoFocus
                        placeholder="Type doctor name manually (e.g. Dr. Ankit Sharma)"
                        value={manualDoctorName}
                        onChange={(e) => setManualDoctorName(e.target.value)}
                        className="flex-1 px-3 py-2 text-sm border-[1.5px] border-blue-600 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none bg-white font-bold text-slate-950 placeholder:text-slate-500 placeholder:font-semibold"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setDoctorMode('list');
                          setManualDoctorName('');
                        }}
                        className="px-3 py-2 text-xs font-bold text-slate-800 bg-white border-[1.5px] border-slate-400 hover:bg-slate-100 rounded-lg transition cursor-pointer shrink-0"
                      >
                        Use Saved List
                      </button>
                    </div>
                    <p className="text-[11px] font-semibold text-slate-700">
                      Prints on Bill &amp; Report as Referring Doctor — does not add the doctor to Commission Directory.
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* SECTION B: CATEGORIZED TEST SELECTION */}
            <div className="space-y-4">
              
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b-2 border-slate-200 pb-2.5">
                <div>
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 flex items-center space-x-1.5">
                    <FlaskConical className="h-3.5 w-3.5 text-purple-700" />
                    <span>
                      2. Select Prescribed Tests * ({catalogLoading && catalogTests.length === 0 ? 'Loading catalog...' : `${catalogTests.length} available`})
                    </span>
                  </h4>
                  <p className="text-xs font-semibold text-slate-700 mt-0.5">Type short form (like hb, cbc, lft, kft, tsh) or browse Category &amp; Subcategory</p>
                </div>

                {/* Instant Short-Form Search Bar */}
                <div className="relative w-full sm:w-80">
                  <Search className="h-4 w-4 absolute left-3 top-2.5 text-slate-600" />
                  <input 
                    type="text" 
                    placeholder="Type short code: hb, cbc, tsh, sugar, kft..." 
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-7 py-2 text-xs rounded-lg border-[1.5px] border-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 bg-white font-bold text-slate-950 placeholder:text-slate-500 placeholder:font-semibold"
                  />
                  {searchQuery && (
                    <button 
                      type="button" 
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2.5 top-2 text-slate-600 hover:text-slate-950 text-xs font-extrabold cursor-pointer"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>

              {catalogError && (
                <div className="bg-rose-50 border border-rose-300 text-rose-800 px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-between">
                  <span>{catalogError}</span>
                  <button type="button" onClick={loadCatalogAndDoctors} className="font-extrabold underline cursor-pointer">
                    Retry
                  </button>
                </div>
              )}

              {/* 1-CLICK MOST COMMON DAILY TESTS */}
              {catalogTests.length > 0 && (
                <div className="bg-amber-50 border-2 border-amber-300 rounded-xl p-3 space-y-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-950 block">
                    ⭐ Most Common Daily Tests (1-Click Select)
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {catalogTests
                      .filter(t => POPULAR_TEST_CODES.includes(t.code.toUpperCase()))
                      .sort((a, b) => POPULAR_TEST_CODES.indexOf(a.code.toUpperCase()) - POPULAR_TEST_CODES.indexOf(b.code.toUpperCase()))
                      .map(test => {
                      const isChecked = selectedTests.some(s => s.id === test.id);
                      return (
                        <button
                          key={test.id}
                          type="button"
                          onClick={() => toggleTest(test)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border-[1.5px] transition cursor-pointer flex items-center space-x-1.5 ${
                            isChecked
                              ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                              : 'bg-white text-slate-900 border-slate-400 hover:border-blue-500 hover:text-blue-800'
                          }`}
                          title={test.name}
                        >
                          <span>{isChecked ? '✓' : '+'} {test.code}</span>
                          <span className={isChecked ? 'text-blue-100' : 'text-emerald-800'}>₹{test.price}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* CATEGORY TABS PILLS */}
              <div className="flex space-x-1.5 overflow-x-auto pb-1 text-xs scrollbar-thin">
                <button
                  type="button"
                  onClick={() => {
                    setActiveCategory('All');
                    setActiveSubCategory('All');
                  }}
                  className={`px-3 py-1.5 rounded-lg font-bold shrink-0 transition flex items-center space-x-1.5 cursor-pointer border ${
                    activeCategory === 'All'
                      ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300'
                  }`}
                >
                  <span>📋</span>
                  <span>All Tests</span>
                  <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono font-bold ${
                    activeCategory === 'All' ? 'bg-blue-500 text-white' : 'bg-slate-200 text-slate-900'
                  }`}>
                    {catalogTests.length}
                  </span>
                </button>
                {catalogCategories.map((cat) => {
                  const isActive = activeCategory === cat.name;
                  return (
                    <button
                      key={cat.name}
                      type="button"
                      onClick={() => {
                        setActiveCategory(cat.name);
                        setActiveSubCategory('All');
                      }}
                      className={`px-3 py-1.5 rounded-lg font-bold shrink-0 transition flex items-center space-x-1.5 cursor-pointer border ${
                        isActive 
                          ? 'bg-blue-600 text-white border-blue-600 shadow-sm' 
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300'
                      }`}
                    >
                      <span>{getCategoryIcon(cat.name)}</span>
                      <span>{cat.name}</span>
                      <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono font-bold ${
                        isActive ? 'bg-blue-500 text-white' : 'bg-slate-200 text-slate-900'
                      }`}>
                        {cat.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* SUBCATEGORY FILTER CHIPS (When a Category is selected) */}
              {activeSubCategories.length > 0 && (
                <div className="bg-purple-50 border border-purple-300 rounded-xl p-2 flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-purple-900 px-1">Subcategory:</span>
                  <button
                    type="button"
                    onClick={() => setActiveSubCategory('All')}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition cursor-pointer ${
                      activeSubCategory === 'All'
                        ? 'bg-purple-600 text-white'
                        : 'bg-white text-slate-800 border border-slate-300 hover:bg-purple-100'
                    }`}
                  >
                    All
                  </button>
                  {activeSubCategories.map((sub) => (
                    <button
                      key={sub.name}
                      type="button"
                      onClick={() => setActiveSubCategory(sub.name)}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition cursor-pointer ${
                        activeSubCategory === sub.name
                          ? 'bg-purple-600 text-white'
                          : 'bg-white text-slate-800 border border-slate-300 hover:bg-purple-100'
                      }`}
                    >
                      {sub.name} ({sub.count})
                    </button>
                  ))}
                </div>
              )}

              {/* TESTS LIST: RANKED WHEN SEARCHING OR GROUPED BY CATEGORY > SUBCATEGORY */}
              <div className="space-y-5 max-h-[340px] overflow-y-auto pr-1">
                {catalogLoading && catalogTests.length === 0 ? (
                  <div className="text-center py-8 text-slate-700 font-semibold text-xs flex flex-col items-center space-y-2">
                    <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
                    <span>Loading tests catalog from Cloud Database...</span>
                  </div>
                ) : filteredTests.length === 0 ? (
                  <div className="text-center py-8 text-slate-700">
                    <p className="text-xs font-bold">No tests match "{searchQuery}"</p>
                    <button 
                      type="button" 
                      onClick={() => { setSearchQuery(''); setActiveCategory('All'); setActiveSubCategory('All'); }}
                      className="text-xs font-bold text-blue-700 hover:underline mt-1 cursor-pointer"
                    >
                      Reset filters
                    </button>
                  </div>
                ) : searchQuery.trim() !== '' ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between bg-blue-50 px-3 py-1.5 rounded-lg border border-blue-300">
                      <span className="font-extrabold text-xs text-blue-900">
                        Best Matches for "{searchQuery.trim()}" ({filteredTests.length})
                      </span>
                      <span className="text-[10px] font-bold text-blue-800">Sorted by exact code &amp; short-form match</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {filteredTests.slice(0, 80).map((test) => {
                        const isChecked = selectedTests.some(t => t.id === test.id);
                        return (
                          <div 
                            key={test.id}
                            onClick={() => toggleTest(test)}
                            className={`p-3 rounded-xl border-[1.5px] cursor-pointer flex items-center justify-between transition-all ${
                              isChecked 
                                ? 'border-blue-600 bg-blue-50 shadow-sm ring-1 ring-blue-500/20' 
                                : 'border-slate-300 hover:border-blue-400 bg-white hover:bg-slate-50'
                            }`}
                          >
                            <div className="flex items-start space-x-2.5 min-w-0">
                              <div className="mt-0.5">
                                {isChecked ? (
                                  <CheckSquare className="h-4 w-4 text-blue-600 shrink-0" />
                                ) : (
                                  <Square className="h-4 w-4 text-slate-500 shrink-0" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center space-x-1.5 flex-wrap">
                                  <span className="font-mono text-[10px] bg-blue-100 text-blue-900 px-1.5 py-0.2 rounded font-extrabold shrink-0">
                                    {test.code}
                                  </span>
                                  <p className="font-extrabold text-slate-950 text-xs leading-snug break-words">
                                    {test.name}
                                  </p>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                  <span className="text-[10px] text-slate-700 font-semibold">
                                    {test.category} &rsaquo; {test.subCategory}
                                  </span>
                                  <span className="text-[10px] text-purple-800 font-bold">
                                    • {test.vial}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="text-right shrink-0 ml-2">
                              <span className={`text-xs font-extrabold px-2.5 py-1 rounded-lg ${
                                isChecked 
                                  ? 'bg-blue-600 text-white' 
                                  : 'bg-emerald-50 text-emerald-800 border border-emerald-300'
                              }`}>
                                ₹{test.price}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  groupedSections.map((group) => (
                    <div key={group.key} className="space-y-2">
                      
                      {/* Category > Subcategory Header Label */}
                      <div className="flex items-center justify-between bg-slate-100 px-3 py-1.5 rounded-lg border-[1.5px] border-slate-300">
                        <div className="flex items-center space-x-2 min-w-0">
                          <Layers className="h-3.5 w-3.5 text-blue-700 shrink-0" />
                          <span className="font-extrabold text-xs text-slate-900 truncate">
                            {group.category} <span className="text-purple-800">&rsaquo; {group.subCategory}</span>
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-700 font-bold font-mono shrink-0 ml-2">
                          ({group.tests.length} tests)
                        </span>
                      </div>

                      {/* Test Grid for this Subcategory */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {group.tests.map((test) => {
                          const isChecked = selectedTests.some(t => t.id === test.id);
                          return (
                            <div 
                              key={test.id}
                              onClick={() => toggleTest(test)}
                              className={`p-3 rounded-xl border-[1.5px] cursor-pointer flex items-center justify-between transition-all ${
                                isChecked 
                                  ? 'border-blue-600 bg-blue-50 shadow-sm ring-1 ring-blue-500/20' 
                                  : 'border-slate-300 hover:border-blue-400 bg-white hover:bg-slate-50'
                              }`}
                            >
                              <div className="flex items-start space-x-2.5 min-w-0">
                                <div className="mt-0.5">
                                  {isChecked ? (
                                    <CheckSquare className="h-4 w-4 text-blue-600 shrink-0" />
                                  ) : (
                                    <Square className="h-4 w-4 text-slate-500 shrink-0" />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <p className="font-extrabold text-slate-950 text-xs leading-snug break-words">
                                    {test.name}
                                  </p>
                                  <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                    <span className="font-mono text-[10px] bg-slate-200 text-slate-900 px-1.5 py-0.2 rounded font-extrabold">
                                      {test.code}
                                    </span>
                                    <span className="text-[10px] text-purple-800 font-bold">
                                      {test.vial}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div className="text-right shrink-0 ml-2">
                                <span className={`text-xs font-extrabold px-2.5 py-1 rounded-lg ${
                                  isChecked 
                                    ? 'bg-blue-600 text-white' 
                                    : 'bg-emerald-50 text-emerald-800 border border-emerald-300'
                                }`}>
                                  ₹{test.price}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                    </div>
                  ))
                )}
              </div>

            </div>

            {/* SECTION C: SELECTED TESTS SUMMARY CHIPS */}
            {selectedTests.length > 0 && (
              <div className="bg-blue-50 border-2 border-blue-300 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-extrabold text-blue-950 flex items-center space-x-1">
                    <Check className="h-3.5 w-3.5 text-blue-700" />
                    <span>Selected Tests ({selectedTests.length}):</span>
                  </span>
                  <button 
                    type="button" 
                    onClick={() => setSelectedTests([])}
                    className="text-[11px] text-rose-700 hover:underline font-bold cursor-pointer"
                  >
                    Clear All
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {selectedTests.map((t) => (
                    <span 
                      key={t.id}
                      className="inline-flex items-center space-x-1 bg-white border-[1.5px] border-blue-400 text-blue-950 px-2 py-0.5 rounded-md text-[11px] font-bold shadow-2xs"
                    >
                      <span>{t.name} (₹{t.price})</span>
                      <button 
                        type="button"
                        onClick={() => removeSelectedTest(t.id)}
                        className="text-slate-600 hover:text-rose-700 ml-1 font-extrabold cursor-pointer"
                      >
                        ✕
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* SECTION D: BILLING & PAYMENT SUMMARY */}
            <div className="bg-slate-50 p-4 rounded-xl border-2 border-slate-300 space-y-2">
              <div className="flex justify-between text-xs font-bold text-slate-800">
                <span>Subtotal ({selectedTests.length} tests prescribed):</span>
                <span className="font-extrabold text-slate-950">₹{subtotal}</span>
              </div>
              <div className="flex justify-between items-center text-xs font-bold text-slate-800">
                <span>Discount / Concession (₹):</span>
                <input 
                  type="number" 
                  min={0}
                  max={subtotal}
                  value={discount} 
                  onChange={(e) => setDiscount(Math.max(0, Math.min(subtotal, Number(e.target.value) || 0)))}
                  className="w-24 px-2 py-1 text-right text-xs border-[1.5px] border-slate-400 rounded bg-white font-extrabold text-slate-950 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  placeholder="0"
                />
              </div>
              <div className="border-t-2 border-slate-300 pt-2 flex justify-between font-extrabold text-sm text-slate-950">
                <span>Net Total Payable:</span>
                <span className="text-blue-700 text-lg">₹{finalAmount}</span>
              </div>
            </div>

            {formError && (
              <div className="bg-rose-50 border border-rose-300 text-rose-800 px-3 py-2 rounded-xl text-xs font-bold">
                {formError}
              </div>
            )}

            {/* Submit Action Buttons */}
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 sm:gap-3 pt-1">
              <button 
                type="button" 
                onClick={handleCloseModal}
                className="w-full sm:w-auto px-5 py-2 text-sm font-bold text-slate-800 border-[1.5px] border-slate-300 hover:bg-slate-100 rounded-lg transition cursor-pointer"
              >
                Cancel
              </button>
              <button 
                type="submit"
                disabled={isLoading}
                className="w-full sm:w-auto px-6 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-extrabold hover:bg-blue-700 shadow-md shadow-blue-500/20 transition flex items-center justify-center space-x-2 disabled:bg-blue-300 cursor-pointer"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>{savingStatusText}</span>
                  </>
                ) : (
                  <>
                    <QrCode className="h-4 w-4" />
                    <span>Confirm Order & Generate Barcodes (₹{finalAmount})</span>
                  </>
                )}
              </button>
            </div>

          </form>
        ) : (
          /* BARCODE THERMAL STICKER PRINT PREVIEW */
          <div className="p-8 text-center space-y-6 flex-1 overflow-y-auto">
            <div className="inline-flex p-3 bg-emerald-100 text-emerald-600 rounded-full">
              <QrCode className="h-8 w-8" />
            </div>
            <div>
              <h4 className="text-lg font-bold text-slate-800">Patient Order Registered Successfully!</h4>
              <p className="text-xs text-slate-500 mt-1">Barcode label generated for sample collection vials.</p>
            </div>

            {/* Thermal Barcode Sticker Simulation */}
            <div className="mx-auto max-w-sm bg-white p-4 border-2 border-dashed border-slate-400 rounded-lg shadow-inner text-left font-mono">
              <div className="border-b pb-2 mb-2 flex justify-between items-center text-xs">
                <span className="font-bold text-slate-900">CITY PATH LAB</span>
                <span className="text-[10px] text-slate-500">{newOrderData?.id}</span>
              </div>
              <p className="text-sm font-bold text-slate-900">{newOrderData?.patient}</p>
              <p className="text-[11px] text-slate-600">UHID: {newOrderData?.uhid}</p>
              <p className="text-[10px] text-slate-500 mt-1">Tests: {newOrderData?.tests}</p>
              
              <div className="my-3 py-2 bg-slate-100 flex flex-col items-center justify-center rounded">
                <div className="flex items-center space-x-1 h-10">
                  {[4,2,6,1,3,5,2,4,6,1,2,5,3,4,2,6,1,3].map((w, idx) => (
                    <div key={idx} className="bg-black h-full" style={{ width: `${w}px` }}></div>
                  ))}
                </div>
                <span className="text-xs tracking-widest font-bold mt-1 text-slate-800">{newOrderData?.barcode}</span>
              </div>

              <div className="flex justify-between items-center text-[10px] text-slate-500 pt-1 border-t">
                <span>Vials: Blood (Purple EDTA)</span>
                <span className="text-purple-600 font-bold">Collect Sample</span>
              </div>
            </div>

            {/* Inventory Auto-Deduction Notice */}
            {newOrderData?.inventoryDeducted && newOrderData.inventoryDeducted.length > 0 && (
              <div className="mx-auto max-w-sm bg-emerald-50 border border-emerald-200 rounded-lg p-2.5 text-xs text-emerald-800 flex items-center space-x-2 text-left">
                <PackageCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                <span><strong>Stock Deducted:</strong> {newOrderData.inventoryDeducted.join(' & ')}</span>
              </div>
            )}

            <div className="flex flex-wrap justify-center gap-3">
              {onPrintReceipt && newOrderData && (
                <button
                  type="button"
                  onClick={() => {
                    const saved = newOrderData;
                    handleCloseModal();
                    onPrintReceipt(saved);
                  }}
                  className="flex items-center space-x-2 bg-blue-600 text-white px-5 py-2.5 rounded-lg text-sm font-semibold hover:bg-blue-700 cursor-pointer"
                >
                  <Printer className="h-4 w-4" />
                  <span>Print Patient Bill</span>
                </button>
              )}
              <button 
                onClick={() => {
                  alert('Direct Thermal Printer ZPL Command Sent!');
                  handleCloseModal();
                }}
                className="flex items-center space-x-2 bg-slate-900 text-white px-5 py-2.5 rounded-lg text-sm font-semibold hover:bg-slate-800 cursor-pointer"
              >
                <QrCode className="h-4 w-4" />
                <span>Print Barcode Sticker</span>
              </button>
              <button 
                onClick={handleCloseModal}
                className="px-5 py-2.5 bg-slate-100 text-slate-700 rounded-lg text-sm font-semibold hover:bg-slate-200 cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
