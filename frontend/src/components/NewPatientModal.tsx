import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { API_BASE_URL } from '../apiConfig';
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
  const [fullName, setFullName] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState('MALE');
  const [phone, setPhone] = useState('');
  const [doctor, setDoctor] = useState('Self / Walk-in');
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

  // Category, Subcategory & Short-Form Search Filters
  const [activeCategory, setActiveCategory] = useState('All');
  const [activeSubCategory, setActiveSubCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  const resetForm = () => {
    setFullName('');
    setAge('');
    setGender('MALE');
    setPhone('');
    setDoctor('Self / Walk-in');
    setSelectedTests([]);
    setDiscount(0);
    setShowBarcodePreview(false);
    setNewOrderData(null);
    setSearchQuery('');
    setActiveCategory('All');
    setActiveSubCategory('All');
    setDoctorsError('');
    setCatalogError('');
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
    if (!fullName || !phone || selectedTests.length === 0) {
      alert('Please fill Patient Name, Phone and select at least one Test!');
      return;
    }

    setIsLoading(true);
    setSavingStatusText('Saving Patient Order...');
    const clientRequestId = `REQ-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const payload = {
      fullName,
      age,
      gender,
      phone,
      doctor,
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
        alert(serverMsg);
      } else if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        alert('Internet connection appears offline. Reconnect WiFi/data and click Confirm Order again.');
      } else if (!errStatus || errStatus === 502 || errStatus === 503 || errStatus === 504) {
        alert('Cloud server was waking up from idle sleep (or temporary connection drop). Server is awake now — please click Confirm Order once more.');
      } else {
        alert(`Failed to save patient order (HTTP ${errStatus}). Please try again.`);
      }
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
        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50 shrink-0">
          <div className="flex items-center space-x-3">
            <div className="bg-blue-600 p-2.5 rounded-xl text-white shadow-md shadow-blue-500/20">
              <User className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base">New Patient Registration &amp; Bill</h3>
              <p className="text-xs text-slate-500">Enter patient info, pick tests, and generate bill &amp; sample barcode in 1 step</p>
            </div>
          </div>
          <button 
            onClick={handleCloseModal} 
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200/60 transition cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 2. Modal Body (Scrollable Form) */}
        {!showBarcodePreview ? (
          <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
            
            {/* SECTION A: PATIENT DEMOGRAPHICS */}
            <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center space-x-1.5">
                <User className="h-3.5 w-3.5 text-blue-600" />
                <span>1. Patient Details</span>
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
                  <input 
                    type="text" 
                    placeholder="e.g. Ramesh Kumar"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white font-medium"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Mobile Phone *</label>
                  <input 
                    type="tel" 
                    placeholder="9876543210"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white font-mono"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Age (Yrs)</label>
                    <input 
                      type="number" 
                      placeholder="35"
                      value={age}
                      onChange={(e) => setAge(e.target.value)}
                      className="w-full px-2 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white text-center font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Gender</label>
                    <select 
                      value={gender} 
                      onChange={(e) => setGender(e.target.value)}
                      className="w-full px-1.5 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white font-medium"
                    >
                      <option value="MALE">Male</option>
                      <option value="FEMALE">Female</option>
                      <option value="OTHER">Other</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Referring Doctor Dropdown */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    {enableDoctorCommission ? 'Referring Doctor / Consultant' : 'Referring Doctor (Optional — Independent Lab)'}
                  </label>
                  {!enableDoctorCommission && (
                    <span className="text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-full">
                      No Dr. Commission
                    </span>
                  )}
                </div>
                {doctorsError && (
                  <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded mb-1.5">
                    {doctorsError} Using Walk-in default until connection is restored.
                  </p>
                )}
                <select 
                  value={doctor} 
                  onChange={(e) => setDoctor(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white font-medium text-slate-800"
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
                </select>
              </div>
            </div>

            {/* SECTION B: CATEGORIZED TEST SELECTION */}
            <div className="space-y-4">
              
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b pb-2">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center space-x-1.5">
                    <FlaskConical className="h-3.5 w-3.5 text-purple-600" />
                    <span>
                      2. Select Prescribed Tests * ({catalogLoading && catalogTests.length === 0 ? 'Loading catalog...' : `${catalogTests.length} available`})
                    </span>
                  </h4>
                  <p className="text-[11px] text-slate-400">Type short form (like hb, cbc, lft, kft, tsh) or browse Category &amp; Subcategory</p>
                </div>

                {/* Instant Short-Form Search Bar */}
                <div className="relative w-full sm:w-80">
                  <Search className="h-3.5 w-3.5 absolute left-3 top-2.5 text-slate-400" />
                  <input 
                    type="text" 
                    placeholder="Type short code: hb, cbc, tsh, sugar, kft..." 
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-8 pr-7 py-1.5 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white font-medium"
                  />
                  {searchQuery && (
                    <button 
                      type="button" 
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2 top-2 text-slate-400 hover:text-slate-600 text-xs font-bold cursor-pointer"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>

              {catalogError && (
                <div className="bg-rose-50 border border-rose-200 text-rose-700 px-3 py-2 rounded-lg text-xs flex items-center justify-between">
                  <span>{catalogError}</span>
                  <button type="button" onClick={loadCatalogAndDoctors} className="font-bold underline cursor-pointer">
                    Retry
                  </button>
                </div>
              )}

              {/* 1-CLICK MOST COMMON DAILY TESTS */}
              {catalogTests.length > 0 && (
                <div className="bg-amber-50/60 border border-amber-200/80 rounded-xl p-2.5 space-y-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 block">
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
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer flex items-center space-x-1.5 ${
                            isChecked
                              ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                              : 'bg-white text-slate-700 border-slate-300 hover:border-blue-400 hover:text-blue-700'
                          }`}
                          title={test.name}
                        >
                          <span>{isChecked ? '✓' : '+'} {test.code}</span>
                          <span className={isChecked ? 'text-blue-100' : 'text-emerald-700'}>₹{test.price}</span>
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
                  className={`px-3 py-1.5 rounded-lg font-semibold shrink-0 transition flex items-center space-x-1.5 cursor-pointer ${
                    activeCategory === 'All'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                  }`}
                >
                  <span>📋</span>
                  <span>All Tests</span>
                  <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                    activeCategory === 'All' ? 'bg-blue-500 text-white' : 'bg-slate-200 text-slate-700'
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
                      className={`px-3 py-1.5 rounded-lg font-semibold shrink-0 transition flex items-center space-x-1.5 cursor-pointer ${
                        isActive 
                          ? 'bg-blue-600 text-white shadow-sm' 
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                      }`}
                    >
                      <span>{getCategoryIcon(cat.name)}</span>
                      <span>{cat.name}</span>
                      <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                        isActive ? 'bg-blue-500 text-white' : 'bg-slate-200 text-slate-700'
                      }`}>
                        {cat.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* SUBCATEGORY FILTER CHIPS (When a Category is selected) */}
              {activeSubCategories.length > 0 && (
                <div className="bg-purple-50/50 border border-purple-200/80 rounded-xl p-2 flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-purple-700 px-1">Subcategory:</span>
                  <button
                    type="button"
                    onClick={() => setActiveSubCategory('All')}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition cursor-pointer ${
                      activeSubCategory === 'All'
                        ? 'bg-purple-600 text-white'
                        : 'bg-white text-slate-700 border border-slate-200 hover:bg-purple-100'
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
                          : 'bg-white text-slate-700 border border-slate-200 hover:bg-purple-100'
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
                  <div className="text-center py-8 text-slate-400 text-xs flex flex-col items-center space-y-2">
                    <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
                    <span>Loading tests catalog from Cloud Database...</span>
                  </div>
                ) : filteredTests.length === 0 ? (
                  <div className="text-center py-8 text-slate-400">
                    <p className="text-xs font-semibold">No tests match "{searchQuery}"</p>
                    <button 
                      type="button" 
                      onClick={() => { setSearchQuery(''); setActiveCategory('All'); setActiveSubCategory('All'); }}
                      className="text-xs text-blue-600 hover:underline mt-1 cursor-pointer"
                    >
                      Reset filters
                    </button>
                  </div>
                ) : searchQuery.trim() !== '' ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between bg-blue-50/70 px-3 py-1.5 rounded-lg border border-blue-200">
                      <span className="font-bold text-xs text-blue-800">
                        Best Matches for "{searchQuery.trim()}" ({filteredTests.length})
                      </span>
                      <span className="text-[10px] text-blue-600">Sorted by exact code &amp; short-form match</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {filteredTests.slice(0, 80).map((test) => {
                        const isChecked = selectedTests.some(t => t.id === test.id);
                        return (
                          <div 
                            key={test.id}
                            onClick={() => toggleTest(test)}
                            className={`p-3 rounded-xl border cursor-pointer flex items-center justify-between transition-all ${
                              isChecked 
                                ? 'border-blue-600 bg-blue-50/70 shadow-sm ring-1 ring-blue-500/20' 
                                : 'border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50/50'
                            }`}
                          >
                            <div className="flex items-start space-x-2.5 min-w-0">
                              <div className="mt-0.5">
                                {isChecked ? (
                                  <CheckSquare className="h-4 w-4 text-blue-600 shrink-0" />
                                ) : (
                                  <Square className="h-4 w-4 text-slate-300 shrink-0" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center space-x-1.5 flex-wrap">
                                  <span className="font-mono text-[10px] bg-blue-100 text-blue-800 px-1.5 py-0.2 rounded font-bold shrink-0">
                                    {test.code}
                                  </span>
                                  <p className="font-bold text-slate-900 text-xs leading-snug break-words">
                                    {test.name}
                                  </p>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                  <span className="text-[10px] text-slate-500 font-medium">
                                    {test.category} &rsaquo; {test.subCategory}
                                  </span>
                                  <span className="text-[10px] text-purple-600 font-medium">
                                    • {test.vial}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="text-right shrink-0 ml-2">
                              <span className={`text-xs font-bold px-2.5 py-1 rounded-lg ${
                                isChecked 
                                  ? 'bg-blue-600 text-white' 
                                  : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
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
                      <div className="flex items-center justify-between bg-slate-100/80 px-3 py-1.5 rounded-lg border border-slate-200">
                        <div className="flex items-center space-x-2 min-w-0">
                          <Layers className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                          <span className="font-bold text-xs text-slate-800 truncate">
                            {group.category} <span className="text-purple-700">&rsaquo; {group.subCategory}</span>
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-500 font-mono shrink-0 ml-2">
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
                              className={`p-3 rounded-xl border cursor-pointer flex items-center justify-between transition-all ${
                                isChecked 
                                  ? 'border-blue-600 bg-blue-50/70 shadow-sm ring-1 ring-blue-500/20' 
                                  : 'border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50/50'
                              }`}
                            >
                              <div className="flex items-start space-x-2.5 min-w-0">
                                <div className="mt-0.5">
                                  {isChecked ? (
                                    <CheckSquare className="h-4 w-4 text-blue-600 shrink-0" />
                                  ) : (
                                    <Square className="h-4 w-4 text-slate-300 shrink-0" />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <p className="font-bold text-slate-900 text-xs leading-snug break-words">
                                    {test.name}
                                  </p>
                                  <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                    <span className="font-mono text-[10px] bg-slate-100 text-slate-700 px-1.5 py-0.2 rounded font-bold">
                                      {test.code}
                                    </span>
                                    <span className="text-[10px] text-purple-600 font-medium">
                                      {test.vial}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div className="text-right shrink-0 ml-2">
                                <span className={`text-xs font-bold px-2.5 py-1 rounded-lg ${
                                  isChecked 
                                    ? 'bg-blue-600 text-white' 
                                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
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
              <div className="bg-blue-50/50 border border-blue-200 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-blue-900 flex items-center space-x-1">
                    <Check className="h-3.5 w-3.5 text-blue-600" />
                    <span>Selected Tests ({selectedTests.length}):</span>
                  </span>
                  <button 
                    type="button" 
                    onClick={() => setSelectedTests([])}
                    className="text-[11px] text-rose-600 hover:underline font-semibold cursor-pointer"
                  >
                    Clear All
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {selectedTests.map((t) => (
                    <span 
                      key={t.id}
                      className="inline-flex items-center space-x-1 bg-white border border-blue-300 text-blue-900 px-2 py-0.5 rounded-md text-[11px] font-medium shadow-2xs"
                    >
                      <span>{t.name} (₹{t.price})</span>
                      <button 
                        type="button"
                        onClick={() => removeSelectedTest(t.id)}
                        className="text-slate-400 hover:text-rose-600 ml-1 font-bold cursor-pointer"
                      >
                        ✕
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* SECTION D: BILLING & PAYMENT SUMMARY */}
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
              <div className="flex justify-between text-xs text-slate-600">
                <span>Subtotal ({selectedTests.length} tests prescribed):</span>
                <span className="font-bold text-slate-800">₹{subtotal}</span>
              </div>
              <div className="flex justify-between items-center text-xs text-slate-600">
                <span>Discount / Concession (₹):</span>
                <input 
                  type="number" 
                  value={discount} 
                  onChange={(e) => setDiscount(Number(e.target.value))}
                  className="w-24 px-2 py-1 text-right text-xs border border-slate-300 rounded bg-white font-bold"
                  placeholder="0"
                />
              </div>
              <div className="border-t border-slate-200 pt-2 flex justify-between font-bold text-sm text-slate-900">
                <span>Net Total Payable:</span>
                <span className="text-blue-600 text-lg">₹{finalAmount}</span>
              </div>
            </div>

            {/* Submit Action Buttons */}
            <div className="flex justify-end space-x-3 pt-1">
              <button 
                type="button" 
                onClick={handleCloseModal}
                className="px-5 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition"
              >
                Cancel
              </button>
              <button 
                type="submit"
                disabled={isLoading || selectedTests.length === 0}
                className="px-6 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-bold hover:bg-blue-700 shadow-md shadow-blue-500/20 transition flex items-center space-x-2 disabled:bg-blue-300 cursor-pointer"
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
