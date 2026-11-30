import React, { useState, useEffect, useMemo, useRef } from 'react';
import axios from 'axios';
import {
  FileUp,
  Search,
  Layers,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Plus,
  Edit3,
  X,
  RefreshCw,
  FolderTree,
  Sparkles,
  Tag
} from 'lucide-react';
import { API_BASE_URL } from '../apiConfig';
import {
  rankCatalogTests,
  getCategoryIcon,
  type LabCatalogTest,
  type CategorySummaryItem
} from '../utils/testSearch';

interface PdfUploadSummary {
  filename: string;
  totalExtracted: number;
  inserted: number;
  updated: number;
  categoriesCount: number;
  subCategoriesCount: number;
  breakdownByCategory: CategorySummaryItem[];
}

export default function TestCatalogManager() {
  const [tests, setTests] = useState<LabCatalogTest[]>([]);
  const [categories, setCategories] = useState<CategorySummaryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  // Filters & Smart Search
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('All');
  const [activeSubCategory, setActiveSubCategory] = useState('All');

  // PDF Upload State (Admin Only)
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isUploadingPdf, setIsUploadingPdf] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [uploadResult, setUploadResult] = useState<PdfUploadSummary | null>(null);

  // Add / Edit Test Modal
  const [showTestModal, setShowTestModal] = useState(false);
  const [editingTest, setEditingTest] = useState<LabCatalogTest | null>(null);
  const [formCode, setFormCode] = useState('');
  const [formName, setFormName] = useState('');
  const [formCategory, setFormCategory] = useState('');
  const [formSubCategory, setFormSubCategory] = useState('');
  const [formAliases, setFormAliases] = useState('');
  const [formPrice, setFormPrice] = useState('250');
  const [formVial, setFormVial] = useState('Yellow (SST)');
  const [savingTest, setSavingTest] = useState(false);

  const fetchCatalog = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await axios.get(`${API_BASE_URL}/api/tests`);
      if (res.data) {
        setTests(res.data.tests || []);
        setCategories(res.data.categories || []);
      }
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.error || 'Failed to load test catalog from Cloud Database.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCatalog();
  }, []);

  const currentSubCategories = useMemo(() => {
    if (activeCategory === 'All') return [];
    const found = categories.find((c) => c.name === activeCategory);
    return found ? found.subCategories : [];
  }, [activeCategory, categories]);

  const displayedTests = useMemo(() => {
    return rankCatalogTests(tests, searchQuery, activeCategory, activeSubCategory);
  }, [tests, searchQuery, activeCategory, activeSubCategory]);

  const handleSelectPdfFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadError('');
    setUploadResult(null);

    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      setUploadError('Please select a valid .pdf file.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setUploadError('PDF size must be 8 MB or smaller.');
      return;
    }

    setIsUploadingPdf(true);
    try {
      const pdfBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Could not read the selected PDF file.'));
        reader.readAsDataURL(file);
      });

      const res = await axios.post(`${API_BASE_URL}/api/tests/upload-pdf`, {
        filename: file.name,
        pdfBase64
      });

      setUploadResult(res.data);
      await fetchCatalog();
    } catch (err: any) {
      setUploadError(err?.response?.data?.error || err?.message || 'Failed to parse uploaded PDF.');
    } finally {
      setIsUploadingPdf(false);
    }
  };

  const openAddModal = () => {
    setEditingTest(null);
    setFormCode('');
    setFormName('');
    setFormCategory('');
    setFormSubCategory('');
    setFormAliases('');
    setFormPrice('250');
    setFormVial('Yellow (SST)');
    setShowTestModal(true);
  };

  const openEditModal = (t: LabCatalogTest) => {
    setEditingTest(t);
    setFormCode(t.code);
    setFormName(t.name);
    setFormCategory(t.category);
    setFormSubCategory(t.subCategory);
    setFormAliases(t.aliases);
    setFormPrice(String(t.price));
    setFormVial(t.vial);
    setShowTestModal(true);
  };

  const handleSaveTestForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingTest) return;
    if (!formCode.trim() || !formName.trim()) {
      alert('Test Code and Test Name are required.');
      return;
    }

    setSavingTest(true);
    try {
      if (editingTest) {
        await axios.put(`${API_BASE_URL}/api/tests/${editingTest.id}`, {
          name: formName.trim(),
          category: formCategory.trim() || undefined,
          subCategory: formSubCategory.trim() || undefined,
          aliases: formAliases.trim(),
          price: Number(formPrice) || 250,
          vial: formVial.trim() || 'Yellow (SST)'
        });
      } else {
        await axios.post(`${API_BASE_URL}/api/tests`, {
          code: formCode.trim().toUpperCase(),
          name: formName.trim(),
          category: formCategory.trim() || undefined,
          subCategory: formSubCategory.trim() || undefined,
          aliases: formAliases.trim(),
          price: Number(formPrice) || 250,
          vial: formVial.trim() || 'Yellow (SST)'
        });
      }
      setShowTestModal(false);
      await fetchCatalog();
    } catch (err: any) {
      alert(err?.response?.data?.error || 'Failed to save test into catalog.');
    } finally {
      setSavingTest(false);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6 w-full min-w-0 max-w-full overflow-x-hidden">
      {/* 1. ADMIN PDF UPLOAD & AUTO-CATEGORIZATION HERO */}
      <div className="bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 rounded-2xl p-4 sm:p-6 text-white shadow-lg border border-slate-800 space-y-4 w-full min-w-0 overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-4 min-w-0">
          <div className="space-y-1 max-w-2xl min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-blue-500/20 text-blue-300 border border-blue-400/30">
                Admin Access Only
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                {tests.length} Active Tests Synced
              </span>
            </div>
            <h3 className="text-base sm:text-xl font-bold tracking-tight pt-1">
              Upload Lab Test List PDF (Auto Category &amp; Subcategory Split)
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Upload any pathology rate/test PDF. The system automatically divides every test into{' '}
              <strong>Category → Subcategory</strong> and builds instant short-form search shortcuts (e.g. type{' '}
              <code className="bg-white/10 px-1.5 py-0.5 rounded text-blue-200 font-mono">hb</code> for Haemoglobin,{' '}
              <code className="bg-white/10 px-1.5 py-0.5 rounded text-blue-200 font-mono">lft</code>,{' '}
              <code className="bg-white/10 px-1.5 py-0.5 rounded text-blue-200 font-mono">kft</code>,{' '}
              <code className="bg-white/10 px-1.5 py-0.5 rounded text-blue-200 font-mono">sugar</code>).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto min-w-0">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,application/pdf"
              onChange={handleSelectPdfFile}
              className="hidden"
            />
            <button
              type="button"
              disabled={isUploadingPdf}
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 sm:flex-initial flex items-center justify-center space-x-2 px-3.5 sm:px-4 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white rounded-xl text-xs sm:text-sm font-bold shadow-md shadow-blue-500/30 transition cursor-pointer"
            >
              {isUploadingPdf ? <Loader2 className="h-4 w-4 animate-spin shrink-0" /> : <FileUp className="h-4 w-4 shrink-0" />}
              <span className="truncate">{isUploadingPdf ? 'Parsing & Categorizing PDF...' : 'Upload Test List PDF'}</span>
            </button>
            <button
              type="button"
              onClick={openAddModal}
              className="flex-1 sm:flex-initial flex items-center justify-center space-x-1.5 px-3.5 py-2.5 bg-white/10 hover:bg-white/20 text-white border border-white/20 rounded-xl text-xs font-bold transition cursor-pointer"
            >
              <Plus className="h-4 w-4 shrink-0" />
              <span className="whitespace-nowrap">Add Custom Test</span>
            </button>
          </div>
        </div>

        {uploadError && (
          <div className="bg-rose-500/20 border border-rose-400/40 text-rose-100 px-4 py-3 rounded-xl text-xs flex items-center space-x-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-300" />
            <span>{uploadError}</span>
          </div>
        )}

        {uploadResult && (
          <div className="bg-emerald-500/15 border border-emerald-400/40 rounded-xl p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-200 font-bold">
              <div className="flex items-center space-x-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-300 shrink-0" />
                <span>
                  Imported "{uploadResult.filename}": {uploadResult.totalExtracted} tests auto-organized into{' '}
                  {uploadResult.categoriesCount} Categories &amp; {uploadResult.subCategoriesCount} Subcategories (
                  {uploadResult.inserted} new, {uploadResult.updated} updated)
                </span>
              </div>
              <button
                type="button"
                onClick={() => setUploadResult(null)}
                className="text-emerald-200 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {uploadResult.breakdownByCategory.map((cat) => (
                <span
                  key={cat.name}
                  className="text-[11px] bg-white/10 border border-white/15 px-2.5 py-1 rounded-lg text-white"
                >
                  {getCategoryIcon(cat.name)} <strong>{cat.name}</strong> ({cat.count} tests • {cat.subCategories.length} sub)
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 px-4 py-3 rounded-xl text-xs flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button onClick={fetchCatalog} className="px-3 py-1 bg-rose-100 rounded-lg font-bold cursor-pointer">
            Retry
          </button>
        </div>
      )}

      {/* 2. SMART SHORT-FORM SEARCH + CATEGORY & SUBCATEGORY BROWSER */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3.5 sm:p-5 space-y-4 w-full min-w-0 overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h4 className="font-bold text-slate-800 text-sm flex items-center space-x-2">
              <FolderTree className="h-4 w-4 text-blue-600" />
              <span>Master Lab Tests Directory ({displayedTests.length} shown of {tests.length})</span>
            </h4>
            <p className="text-xs text-slate-400">Filter by Category, Subcategory, or type any test short code</p>
          </div>

          <div className="flex items-center space-x-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-80">
              <Search className="h-4 w-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Type short form: hb, cbc, lft, kft, tsh, widal..."
                className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 bg-slate-50"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 text-xs font-bold cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={fetchCatalog}
              className="p-2 border border-slate-200 rounded-xl hover:bg-slate-50 text-slate-600 cursor-pointer shrink-0"
              title="Refresh Catalog"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin text-blue-600' : ''}`} />
            </button>
          </div>
        </div>

        {/* Category Pills */}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => {
              setActiveCategory('All');
              setActiveSubCategory('All');
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
              activeCategory === 'All'
                ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            All Categories ({tests.length})
          </button>
          {categories.map((cat) => (
            <button
              key={cat.name}
              type="button"
              onClick={() => {
                setActiveCategory(cat.name);
                setActiveSubCategory('All');
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer flex items-center space-x-1.5 ${
                activeCategory === cat.name
                  ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <span>{getCategoryIcon(cat.name)}</span>
              <span>{cat.name}</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                activeCategory === cat.name ? 'bg-blue-500 text-white' : 'bg-slate-200 text-slate-700'
              }`}>
                {cat.count}
              </span>
            </button>
          ))}
        </div>

        {/* Subcategory Pills */}
        {currentSubCategories.length > 0 && (
          <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200/80 flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mr-1 flex items-center space-x-1">
              <Layers className="h-3 w-3 text-purple-600" />
              <span>Subcategory:</span>
            </span>
            <button
              type="button"
              onClick={() => setActiveSubCategory('All')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                activeSubCategory === 'All'
                  ? 'bg-purple-600 text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-purple-50'
              }`}
            >
              All ({categories.find((c) => c.name === activeCategory)?.count || 0})
            </button>
            {currentSubCategories.map((sub) => (
              <button
                key={sub.name}
                type="button"
                onClick={() => setActiveSubCategory(sub.name)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                  activeSubCategory === sub.name
                    ? 'bg-purple-600 text-white'
                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-purple-50'
                }`}
              >
                {sub.name} ({sub.count})
              </button>
            ))}
          </div>
        )}

        {/* Table */}
        <div className="border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto max-h-[520px]">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-slate-50 text-[11px] uppercase font-semibold text-slate-500 border-b border-slate-200 sticky top-0 z-10">
                <tr>
                  <th className="py-3 px-4">Short Code</th>
                  <th className="py-3 px-4">Test Name &amp; Shortcuts</th>
                  <th className="py-3 px-4">Category → Subcategory</th>
                  <th className="py-3 px-4">Sample Vial</th>
                  <th className="py-3 px-4 text-right">Fee (₹)</th>
                  <th className="py-3 px-4 text-right">Edit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading && tests.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-xs text-slate-400">
                      Loading diagnostic test catalog from Cloud Database...
                    </td>
                  </tr>
                ) : displayedTests.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-xs text-slate-400">
                      No tests match "{searchQuery}". Try short codes like hb, cbc, tsh, sugar, lft, or kft.
                    </td>
                  </tr>
                ) : (
                  displayedTests.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50/80 transition">
                      <td className="py-2.5 px-4 font-mono font-bold text-xs text-blue-700 whitespace-nowrap">
                        <span className="bg-blue-50 border border-blue-200 px-2 py-0.5 rounded">
                          {t.code}
                        </span>
                      </td>
                      <td className="py-2.5 px-4">
                        <p className="font-bold text-slate-800 text-xs sm:text-sm">{t.name}</p>
                        {t.aliases && (
                          <p className="text-[10px] text-slate-400 mt-0.5 flex items-center space-x-1">
                            <Tag className="h-2.5 w-2.5 shrink-0" />
                            <span className="truncate max-w-xs">{t.aliases.split(',').slice(0, 6).join(', ')}</span>
                          </p>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-xs">
                        <span className="font-semibold text-slate-700">{t.category}</span>
                        <span className="block text-[11px] text-purple-600 font-medium">{t.subCategory}</span>
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-600 whitespace-nowrap">{t.vial}</td>
                      <td className="py-2.5 px-4 text-right font-bold text-emerald-700 whitespace-nowrap">
                        ₹{t.price}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => openEditModal(t)}
                          className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition cursor-pointer"
                          title="Edit Test Name, Price, or Subcategory"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* 3. ADD / EDIT SINGLE TEST MODAL */}
      {showTestModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <h4 className="font-bold text-slate-900 text-base flex items-center space-x-2">
                <Sparkles className="h-4 w-4 text-blue-600" />
                <span>{editingTest ? `Edit Test: ${editingTest.code}` : 'Add New Diagnostic Test'}</span>
              </h4>
              <button onClick={() => setShowTestModal(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveTestForm} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Short Code *</label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingTest)}
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value.toUpperCase())}
                    placeholder="e.g. HB"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono font-bold uppercase disabled:bg-slate-100"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Full Test Name *</label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="e.g. HAEMOGLOBIN (Hb)"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Category (Optional — Auto if blank)</label>
                  <input
                    type="text"
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    placeholder="e.g. Hematology"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Subcategory (Optional — Auto if blank)</label>
                  <input
                    type="text"
                    value={formSubCategory}
                    onChange={(e) => setFormSubCategory(e.target.value)}
                    placeholder="e.g. Complete Blood & Counts"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Price (₹) *</label>
                  <input
                    type="number"
                    min="10"
                    required
                    value={formPrice}
                    onChange={(e) => setFormPrice(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Sample Vial</label>
                  <input
                    type="text"
                    value={formVial}
                    onChange={(e) => setFormVial(e.target.value)}
                    placeholder="e.g. Purple (EDTA)"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Short Search Keywords (comma separated)</label>
                <input
                  type="text"
                  value={formAliases}
                  onChange={(e) => setFormAliases(e.target.value)}
                  placeholder="e.g. hb,hemoglobin,haemoglobin"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowTestModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingTest}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold cursor-pointer"
                >
                  {savingTest ? 'Saving...' : 'Save Test'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
