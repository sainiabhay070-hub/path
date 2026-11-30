import React, { useState, useRef, useEffect } from 'react';
import axios from 'axios';
import { API_BASE_URL } from '../apiConfig';
import { getParametersForOrder, type TestParameterDef } from '../utils/testParameters';
import { 
  FlaskConical, 
  ArrowRight, 
  ShieldCheck, 
  Sparkles, 
  BrainCircuit, 
  Loader2,
  Wand2,
  RotateCcw,
  Zap
} from 'lucide-react';

interface Parameter {
  id: string;
  name: string;
  unit: string;
  normalLow: number;
  normalHigh: number;
  criticalLow: number;
  criticalHigh: number;
  value: string;
  category?: string;
}

interface TechnicianEntryProps {
  order: any;
  onBack: () => void;
  onSubmitResults: (orderId: string, results: any[], notes?: string) => Promise<void> | void;
}

export default function TechnicianEntry({ order, onBack, onSubmitResults }: TechnicianEntryProps) {
  // Dynamically load parameters matching the order's prescribed test(s)
  const dynamicDefs: TestParameterDef[] = getParametersForOrder(order);

  // If order already has saved test results from DB, prefill them!
  const initialParams: Parameter[] = (order.testResults && Array.isArray(order.testResults) && order.testResults.length > 0)
    ? dynamicDefs.map(dp => {
        const found = order.testResults.find((r: any) => r.name === dp.name);
        return {
          id: dp.id,
          name: dp.name,
          unit: dp.unit,
          normalLow: dp.normalLow,
          normalHigh: dp.normalHigh,
          criticalLow: dp.criticalLow,
          criticalHigh: dp.criticalHigh,
          value: found ? String(found.value || '') : '',
          category: dp.category
        };
      })
    : dynamicDefs.map(dp => ({
        id: dp.id,
        name: dp.name,
        unit: dp.unit,
        normalLow: dp.normalLow,
        normalHigh: dp.normalHigh,
        criticalLow: dp.criticalLow,
        criticalHigh: dp.criticalHigh,
        value: '',
        category: dp.category
      }));

  const [parameters, setParameters] = useState<Parameter[]>(initialParams);
  const [technicianNotes, setTechnicianNotes] = useState(order.notes || '');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<any>(null);
  const [autoAdvance, setAutoAdvance] = useState<boolean>(() => {
    try {
      return localStorage.getItem('plms_auto_advance') !== 'false';
    } catch {
      return true;
    }
  });
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [pendingJumpIndex, setPendingJumpIndex] = useState<number | null>(null);

  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const notesRef = useRef<HTMLTextAreaElement | null>(null);
  const autoJumpTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearJumpTimer = () => {
    if (autoJumpTimerRef.current) {
      clearTimeout(autoJumpTimerRef.current);
      autoJumpTimerRef.current = null;
    }
    setPendingJumpIndex(null);
  };

  useEffect(() => {
    const firstEmptyIdx = initialParams.findIndex(p => !p.value.trim());
    const targetIdx = firstEmptyIdx >= 0 ? firstEmptyIdx : 0;
    const t = setTimeout(() => {
      const el = inputRefs.current[targetIdx];
      if (el) {
        el.focus();
        setActiveIndex(targetIdx);
      }
    }, 80);
    return () => {
      clearTimeout(t);
      clearJumpTimer();
    };
  }, [order.id]);

  const focusField = (targetIdx: number) => {
    clearJumpTimer();
    if (targetIdx < 0) return;
    if (targetIdx < parameters.length) {
      const el = inputRefs.current[targetIdx];
      if (el) {
        el.focus();
        el.select();
        el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        setActiveIndex(targetIdx);
      }
    } else {
      notesRef.current?.focus();
      notesRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      setActiveIndex(null);
    }
  };

  const toggleAutoAdvance = () => {
    clearJumpTimer();
    setAutoAdvance(prev => {
      const next = !prev;
      try {
        localStorage.setItem('plms_auto_advance', String(next));
      } catch {}
      return next;
    });
  };

  // Auto-flagging logic supporting numeric, text, and qualitative tests
  const getFlag = (valStr: string, low: number, high: number, cLow: number, cHigh: number) => {
    if (!valStr || !valStr.trim()) {
      return { label: 'PENDING', badge: 'bg-slate-100 text-slate-500 border-slate-200' };
    }

    const lower = valStr.toLowerCase().trim();

    // Qualitative flags (Urine, Serology, Dengue)
    if (lower.includes('neg') || lower.includes('nil') || lower.includes('clear') || lower.includes('normal')) {
      return { label: 'NORMAL', badge: 'bg-emerald-100 text-emerald-800 border-emerald-300' };
    }
    if (lower.includes('pos') || lower.includes('reactive') || lower.includes('present') || lower.includes('hazy')) {
      return { label: 'CRITICAL HIGH', badge: 'bg-rose-500 text-white font-bold animate-pulse' };
    }

    // Quantitative numerical flags
    const val = parseFloat(valStr);
    if (isNaN(val)) {
      return { label: 'RECORDED', badge: 'bg-blue-100 text-blue-800 border-blue-300' };
    }

    if (cLow > 0 && val <= cLow) return { label: 'CRITICAL LOW', badge: 'bg-red-500 text-white font-bold animate-pulse' };
    if (cHigh > 0 && val >= cHigh) return { label: 'CRITICAL HIGH', badge: 'bg-red-500 text-white font-bold animate-pulse' };
    if (low > 0 && val < low) return { label: 'LOW', badge: 'bg-amber-100 text-amber-800 border-amber-300 font-semibold' };
    if (high > 0 && val > high) return { label: 'HIGH', badge: 'bg-rose-100 text-rose-800 border-rose-300 font-semibold' };
    
    return { label: 'NORMAL', badge: 'bg-emerald-100 text-emerald-800 border-emerald-300' };
  };

  const handleValueChange = (id: string, newVal: string, idx: number) => {
    clearJumpTimer();
    setParameters(prev => prev.map(p => p.id === id ? { ...p, value: newVal } : p));

    if (!autoAdvance) return;
    const trimmed = newVal.trim();
    // Auto-advance once operator finishes typing a value (ignore empty or incomplete decimal/minus)
    if (trimmed.length > 0 && !trimmed.endsWith('.') && trimmed !== '-' && !trimmed.endsWith('-')) {
      setPendingJumpIndex(idx);
      autoJumpTimerRef.current = setTimeout(() => {
        focusField(idx + 1);
      }, 900);
    }
  };

  const handleQuickFillValue = (id: string, val: string, idx: number) => {
    clearJumpTimer();
    setParameters(prev => prev.map(p => p.id === id ? { ...p, value: val } : p));
    if (autoAdvance) {
      setTimeout(() => focusField(idx + 1), 80);
    }
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, idx: number) => {
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      focusField(idx + 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      focusField(idx - 1);
    }
  };

  const getQuickChips = (param: Parameter): string[] => {
    if (param.unit === 'Visual') return ['Pale Yellow / Clear', 'Yellow / Turbid'];
    if (param.unit === 'Titre') return ['1:40 (Negative)', '1:80', '1:160 (Positive)'];
    if (param.normalLow === 0 && param.normalHigh === 0) return ['Negative', 'Positive', 'Nil'];
    return [];
  };

  // ⚡ FAST-FILL: Pre-fill all parameters with standard normal values in 1 click
  const handleAutoFillNormal = () => {
    clearJumpTimer();
    const filled = parameters.map(p => {
      const def = dynamicDefs.find(d => d.id === p.id);
      return { ...p, value: def ? def.normalDefault : 'Normal' };
    });
    setParameters(filled);
  };

  const handleClearValues = () => {
    clearJumpTimer();
    setParameters(parameters.map(p => ({ ...p, value: '' })));
    setTimeout(() => focusField(0), 50);
  };

  // AI Diagnostic Analysis (Gemini Clinical Engine)
  const handleGenerateAiSummary = async () => {
    const filledParams = parameters.filter(p => p.value !== '');
    if (filledParams.length === 0) {
      alert('Please enter or auto-fill at least one parameter reading before requesting AI clinical impression!');
      return;
    }

    setAiLoading(true);
    try {
      const res = await axios.post(`${API_BASE_URL}/api/ai/clinical-summary`, {
        parameters: filledParams,
        patientInfo: order.patient,
        testName: order.tests
      });

      if (res.data && res.data.clinicalDraftNote) {
        setAiResult(res.data);
        setTechnicianNotes(res.data.clinicalDraftNote);
      }
    } catch (err) {
      alert('Could not generate AI note. Is backend running?');
    } finally {
      setAiLoading(false);
    }
  };

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const handleSubmit = async (e?: React.SyntheticEvent) => {
    if (e) e.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    setSubmitError('');
    try {
      await onSubmitResults(order.id, parameters, technicianNotes);
      alert('Results saved permanently to Cloud Database! Sent to Pathologist Queue for Verification.');
      onBack();
    } catch (err: any) {
      const msg = err?.response?.data?.error || 'Failed to save results to Cloud Database. Please check connection and retry.';
      setSubmitError(msg);
      alert(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between bg-white p-5 rounded-xl border border-slate-200 shadow-sm gap-4">
        <div className="flex items-center space-x-4">
          <div className="bg-purple-600 p-3 rounded-xl text-white shadow-md shadow-purple-500/20 shrink-0">
            <FlaskConical className="h-6 w-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-bold text-slate-900 text-lg">Enter Test Readings</h3>
              <span className="font-mono text-xs bg-slate-100 text-slate-700 px-2 py-0.5 rounded border">
                {order.barcode}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Order: <span className="font-semibold text-slate-700">{order.id}</span> | Patient: <span className="font-semibold text-slate-700">{order.patient}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
          <button
            type="button"
            onClick={toggleAutoAdvance}
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
              autoAdvance
                ? 'bg-purple-50 text-purple-700 border-purple-300 shadow-2xs'
                : 'bg-slate-100 text-slate-500 border-slate-200'
            }`}
            title="Automatically jump to next test value box after typing (no Enter key needed)"
          >
            <Zap className={`h-3.5 w-3.5 ${autoAdvance ? 'text-purple-600' : 'text-slate-400'}`} />
            <span>Auto-Next Row: {autoAdvance ? 'ON' : 'OFF'}</span>
          </button>
          <button 
            type="button"
            onClick={handleAutoFillNormal}
            className="flex items-center space-x-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-semibold transition cursor-pointer"
            title="Fill standard normal reference values in one click"
          >
            <Wand2 className="h-3.5 w-3.5" />
            <span>Fill Normal Values</span>
          </button>
          <button 
            type="button"
            onClick={handleClearValues}
            className="px-2.5 py-1.5 text-xs text-slate-500 hover:bg-slate-100 rounded-lg transition border border-slate-200 cursor-pointer"
            title="Clear all entered readings"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button 
            type="button"
            onClick={onBack}
            className="px-4 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition border border-slate-200 cursor-pointer"
          >
            ← Back
          </button>
        </div>
      </div>

      {/* Main Parameters Container (form never submits accidentally on Enter inside parameter inputs) */}
      <form
        onSubmit={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.target as HTMLElement)?.tagName === 'INPUT') {
            e.preventDefault();
          }
        }}
        className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden"
      >
        {(() => {
          const filledCount = parameters.filter(p => p.value.trim() !== '').length;
          const progressPct = parameters.length > 0 ? Math.round((filledCount / parameters.length) * 100) : 0;
          return (
            <div className="p-4 border-b border-slate-100 bg-slate-50/50 space-y-2.5">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                <div>
                  <h4 className="font-bold text-sm text-slate-800">{order.tests || 'Complete Blood Count (CBC)'}</h4>
                  <p className="text-xs text-slate-500">
                    {autoAdvance
                      ? 'Auto-Next ON: Type value and cursor automatically jumps to the next test row (or press Enter).'
                      : 'Press Enter or Down Arrow to move to the next test box.'}
                  </p>
                </div>
                <div className="flex items-center space-x-2 shrink-0">
                  <span className="text-xs font-bold text-purple-700 bg-purple-50 px-2.5 py-1 rounded-full border border-purple-200">
                    {filledCount} / {parameters.length} Filled
                  </span>
                  <span className="hidden sm:inline-flex text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200 items-center space-x-1">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>Auto High/Low Alert</span>
                  </span>
                </div>
              </div>
              <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-purple-600 transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          );
        })()}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-[11px] uppercase font-semibold text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-3 px-3 lg:px-4">Test Name</th>
                <th className="py-3 px-2 lg:px-3 text-center">Enter Value</th>
                <th className="py-3 px-2 lg:px-3 text-center">Unit</th>
                <th className="py-3 px-2 lg:px-3 text-center">Normal Range</th>
                <th className="py-3 px-3 lg:px-4 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {parameters.map((param, idx) => {
                const flag = getFlag(param.value, param.normalLow, param.normalHigh, param.criticalLow, param.criticalHigh);
                const isActive = activeIndex === idx;
                const isJumpQueued = pendingJumpIndex === idx;
                const quickChips = getQuickChips(param);
                return (
                  <tr
                    key={param.id}
                    className={`transition ${isActive ? 'bg-purple-50/70' : 'hover:bg-slate-50/80'}`}
                  >
                    <td className="py-3 px-3 lg:px-4 font-medium text-slate-800">
                      <div className="flex items-center space-x-2">
                        <span className={`w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 ${
                          param.value.trim()
                            ? 'bg-emerald-100 text-emerald-700'
                            : isActive
                            ? 'bg-purple-600 text-white'
                            : 'bg-slate-100 text-slate-500'
                        }`}>
                          {idx + 1}
                        </span>
                        <span className="text-xs sm:text-sm">{param.name}</span>
                      </div>
                    </td>
                    <td className="py-3 px-2 lg:px-3 text-center">
                      <div className="flex flex-col items-center space-y-1.5">
                        <input 
                          ref={(el) => { inputRefs.current[idx] = el; }}
                          type="text" 
                          placeholder={param.normalLow === 0 && param.normalHigh === 0 ? 'Negative / Nil' : 'Type reading...'}
                          value={param.value}
                          onFocus={() => setActiveIndex(idx)}
                          onKeyDown={(e) => handleInputKeyDown(e, idx)}
                          onChange={(e) => handleValueChange(param.id, e.target.value, idx)}
                          className={`w-28 sm:w-32 px-2.5 py-1.5 border rounded-lg text-center font-bold text-slate-900 focus:outline-none focus:ring-2 bg-white transition ${
                            isActive ? 'border-purple-500 ring-2 ring-purple-400/50' : 'border-slate-300 focus:ring-purple-500'
                          }`}
                        />
                        {isJumpQueued && (
                          <span className="text-[10px] font-semibold text-purple-600 animate-pulse">
                            Moving to next box...
                          </span>
                        )}
                        {quickChips.length > 0 && (
                          <div className="flex flex-wrap justify-center gap-1">
                            {quickChips.map(chip => (
                              <button
                                key={chip}
                                type="button"
                                onClick={() => handleQuickFillValue(param.id, chip, idx)}
                                className="px-2 py-0.5 text-[10px] font-semibold rounded bg-slate-100 hover:bg-purple-100 text-slate-700 hover:text-purple-800 border border-slate-200 cursor-pointer"
                              >
                                {chip}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-2 lg:px-3 text-center font-mono text-xs text-slate-500 whitespace-nowrap">
                      {param.unit}
                    </td>
                    <td className="py-3 px-2 lg:px-3 text-center text-xs whitespace-nowrap">
                      {param.normalLow === 0 && param.normalHigh === 0 ? (
                        <span className="font-semibold text-slate-700">Negative / Nil</span>
                      ) : (
                        <span className="font-semibold text-slate-800">{param.normalLow} - {param.normalHigh}</span>
                      )}
                      {(param.criticalLow > 0 || param.criticalHigh > 0) && (
                        <span className="block text-[10px] text-slate-400">Critical: &lt;{param.criticalLow} or &gt;{param.criticalHigh}</span>
                      )}
                    </td>
                    <td className="py-3 px-3 lg:px-4 text-center whitespace-nowrap">
                      <span className={`inline-block px-2.5 py-1 rounded-full text-xs border ${flag.badge}`}>
                        {flag.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* AI CLINICAL INSIGHTS & REMARKS SECTION */}
        <div className="p-5 bg-slate-50/80 border-t border-slate-200 space-y-4">
          
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center space-x-2">
              <BrainCircuit className="h-4 w-4 text-purple-600" />
              <span className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                Lab Notes / Doctor Remarks (Optional)
              </span>
            </div>
            
            <button 
              type="button"
              onClick={handleGenerateAiSummary}
              disabled={aiLoading}
              className="flex items-center space-x-1.5 px-3.5 py-1.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white rounded-lg text-xs font-bold shadow-sm transition cursor-pointer"
            >
              {aiLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 text-amber-300" />}
              <span>{aiLoading ? 'Writing Note...' : '✨ Auto-Write Lab Note (AI)'}</span>
            </button>
          </div>

          {/* AI Impression Chips if generated */}
          {aiResult && aiResult.impressions && aiResult.impressions.length > 0 && (
            <div className="bg-purple-50/70 border border-purple-200 p-3 rounded-xl space-y-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-purple-700 block">
                Detected Findings (AI Assistant):
              </span>
              <ul className="text-xs text-purple-900 space-y-1">
                {aiResult.impressions.map((imp: string, idx: number) => (
                  <li key={idx} className="flex items-start space-x-1.5">
                    <span className="text-purple-600 font-bold">•</span>
                    <span>{imp}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <textarea 
              ref={notesRef}
              rows={3}
              placeholder="Optional: Write smear findings or remarks for the printed report..."
              value={technicianNotes}
              onChange={(e) => setTechnicianNotes(e.target.value)}
              className="w-full px-3.5 py-2.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-purple-500 leading-relaxed text-slate-800"
            />
          </div>

          {submitError && (
            <div className="bg-rose-50 border border-rose-200 text-rose-700 px-3.5 py-2.5 rounded-lg text-xs font-medium">
              {submitError}
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-3 pt-2">
            <button 
              type="button" 
              onClick={onBack}
              disabled={isSubmitting}
              className="px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-200 rounded-lg transition cursor-pointer"
            >
              Cancel
            </button>
            <button 
              type="button"
              onClick={handleSubmit}
              disabled={isSubmitting}
              className="px-6 py-2.5 bg-purple-600 text-white rounded-lg text-sm font-semibold hover:bg-purple-700 disabled:opacity-60 shadow-md shadow-purple-500/20 transition flex items-center space-x-2 cursor-pointer"
            >
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{isSubmitting ? 'Saving to Database...' : 'Submit to Pathologist'}</span>
              {!isSubmitting && <ArrowRight className="h-4 w-4" />}
            </button>
          </div>

        </div>

      </form>
    </div>
  );
}
