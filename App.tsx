import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { 
  Sun, Moon, Pencil, Save, 
  Calculator, Check, X, 
  Download, ChevronLeft, User, Trash2,
  Trophy, Target, Calendar, Award
} from 'lucide-react';
import html2canvas from 'html2canvas';
import { AppState, DayData, INITIAL_DAY_DATA, CircleKey, RectKey } from './types';

const STORAGE_KEY = 'pro_tracker_offline_v2';
const SELECTION_TIMEOUT = 10000;

const CIRCLE_COLS: CircleKey[] = ['F', 'Z', 'A', 'M', 'E', 'T1', 'T2'];
const RECT_COLS: RectKey[] = ['QURAN', 'HADITH', 'SADKA', 'DUROOD', 'ISTIGFAAR', 'DUA'];

const App: React.FC = () => {
  const [state, setState] = useState<AppState>(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return JSON.parse(saved);
    return {
      theme: 'dark',
      appTitle: 'Productivity Tracker',
      userName: 'User Name',
      userImage: 'https://images.unsplash.com/photo-1633332755192-727a05c4013d?w=200&h=200&fit=crop',
      selectedDay: 0,
      removedT2: false,
      data: {}
    };
  });

  const [longPressActive, setLongPressActive] = useState<{ type: string; progress: number } | null>(null);
  const [editingRect, setEditingRect] = useState<{ day: number; key: RectKey } | null>(null);
  const [editValue, setEditValue] = useState('');
  const [activeMenu, setActiveMenu] = useState<{ day: number; key: CircleKey; x: number; y: number } | null>(null);
  const [notepad, setNotepad] = useState<{ day: number; key: RectKey } | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [isRenamingTitle, setIsRenamingTitle] = useState(false);
  const [isEditingName, setIsEditingName] = useState(false);
  const [showRemoveT2Confirm, setShowRemoveT2Confirm] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const selectionTimerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state]);

  const resetSelectionTimer = useCallback(() => {
    if (selectionTimerRef.current) window.clearTimeout(selectionTimerRef.current);
    selectionTimerRef.current = window.setTimeout(() => {
      setState(prev => ({ ...prev, selectedDay: 0 }));
    }, SELECTION_TIMEOUT);
  }, []);

  useEffect(() => {
    if (state.selectedDay !== 0) resetSelectionTimer();
    return () => { if (selectionTimerRef.current) window.clearTimeout(selectionTimerRef.current); };
  }, [state.selectedDay, resetSelectionTimer]);

  const calculateDayStats = useCallback((day: number) => {
    const dayData = state.data[day];
    if (!dayData) return 0;
    
    const activeCircles = CIRCLE_COLS.filter(c => !state.removedT2 || c !== 'T2');
    const checkedCircles = activeCircles.filter(c => dayData.circles[c]).length;
    const filledRects = RECT_COLS.filter(r => (dayData.rects[r] as string)?.trim()?.length > 0).length;
    
    if (checkedCircles === 0 && filledRects === 0) return 0;
    
    const totalPossible = activeCircles.length + RECT_COLS.length;
    return Math.round(((checkedCircles + filledRects) / totalPossible) * 100);
  }, [state.data, state.removedT2]);

  const trackedDays = useMemo(() => {
    return Object.keys(state.data)
      .map(Number)
      .filter(day => calculateDayStats(day) > 0);
  }, [state.data, calculateDayStats]);

  const overallEfficiency = useMemo(() => {
    if (trackedDays.length === 0) return 0;
    const total = trackedDays.reduce((sum, day) => sum + calculateDayStats(day), 0);
    return Math.round(total / trackedDays.length);
  }, [trackedDays, calculateDayStats]);

  const startLongPress = (type: string, duration: number, callback: () => void) => {
    if (longPressTimerRef.current) clearInterval(longPressTimerRef.current);
    const startTime = Date.now();
    setLongPressActive({ type, progress: 0 });
    longPressTimerRef.current = window.setInterval(() => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(elapsed / duration, 1);
      setLongPressActive({ type, progress });
      if (elapsed >= duration) {
        if (longPressTimerRef.current) clearInterval(longPressTimerRef.current);
        longPressTimerRef.current = null;
        setLongPressActive(null);
        callback();
      }
    }, 50);
  };

  const cancelLongPress = () => {
    if (longPressTimerRef.current) clearInterval(longPressTimerRef.current);
    longPressTimerRef.current = null;
    setLongPressActive(null);
  };

  const updateCircle = (day: number, key: CircleKey, val: boolean) => {
    setState(prev => {
      const dayData = prev.data[day] || { ...INITIAL_DAY_DATA, circles: {}, rects: {}, notes: {} };
      const updatedCircles = { ...dayData.circles, [key]: val };
      
      // Fix: Cast v as string to avoid unknown type error on trim()
      const hasContent = Object.values(updatedCircles).some(v => v === true) || 
                         Object.values(dayData.rects).some(v => (v as string)?.trim()?.length > 0);

      const newData = { ...prev.data };
      if (!hasContent) {
        delete newData[day];
      } else {
        newData[day] = { ...dayData, circles: updatedCircles };
      }
      return { ...prev, data: newData };
    });
    setActiveMenu(null);
  };

  const saveRectValue = () => {
    if (!editingRect) return;
    setState(prev => {
      const dayData = prev.data[editingRect.day] || { ...INITIAL_DAY_DATA, circles: {}, rects: {}, notes: {} };
      const updatedRects = { ...dayData.rects, [editingRect.key]: editValue };
      
      // Fix: Cast v as string to avoid unknown type error on trim()
      const hasContent = Object.values(dayData.circles).some(v => v === true) || 
                         Object.values(updatedRects).some(v => (v as string)?.trim()?.length > 0);

      const newData = { ...prev.data };
      if (!hasContent) {
        delete newData[editingRect.day];
      } else {
        newData[editingRect.day] = { ...dayData, rects: updatedRects };
      }
      return { ...prev, data: newData };
    });
    setEditingRect(null);
  };

  const exportAsImage = async (ref: React.RefObject<HTMLDivElement | null>, name: string) => {
    if (!ref.current || isExporting) return;
    setIsExporting(true);
    try {
      const canvas = await html2canvas(ref.current, {
        backgroundColor: state.theme === 'dark' ? '#0f172a' : '#ffffff',
        scale: 3,
        useCORS: true
      });
      const link = document.createElement('a');
      link.download = `${name}.png`;
      link.href = canvas.toDataURL();
      link.click();
    } finally {
      setIsExporting(false);
    }
  };

  const isDark = state.theme === 'dark';
  const themeClasses = {
    bg: isDark ? 'bg-slate-900' : 'bg-white',
    text: isDark ? 'text-slate-100' : 'text-slate-900',
    card: isDark ? 'bg-slate-800' : 'bg-slate-100',
    border: isDark ? 'border-slate-700' : 'border-slate-200',
    accent: 'emerald-500'
  };

  const gridCols = state.removedT2 
    ? "grid grid-cols-[32px_repeat(6,24px)_repeat(6,1fr)]" 
    : "grid grid-cols-[32px_repeat(7,24px)_repeat(6,1fr)]";

  return (
    <div className={`fixed inset-0 flex flex-col ${themeClasses.bg} ${themeClasses.text} overflow-hidden select-none`}>
      <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={(e) => {
        const file = e.target.files?.[0];
        if (file) {
          const reader = new FileReader();
          reader.onloadend = () => setState(p => ({ ...p, userImage: reader.result as string }));
          reader.readAsDataURL(file);
        }
      }} />

      {/* Top Header */}
      <header className={`h-16 border-b ${themeClasses.border} flex items-center justify-between px-4 shrink-0 z-50`}>
        <div className="w-10"></div>
        <div className="flex-1 text-center font-black tracking-tight text-xl">
          {isRenamingTitle ? (
            <input 
              autoFocus 
              className="bg-transparent border-b-2 border-emerald-500 outline-none text-center w-full max-w-[200px]"
              value={state.appTitle}
              onChange={e => setState(p => ({ ...p, appTitle: e.target.value }))}
              onBlur={() => setIsRenamingTitle(false)}
              onKeyDown={e => e.key === 'Enter' && setIsRenamingTitle(false)}
            />
          ) : (
            <span onDoubleClick={() => setIsRenamingTitle(true)}>{state.appTitle}</span>
          )}
        </div>
        <button onClick={() => setState(p => ({ ...p, theme: p.theme === 'dark' ? 'white' : 'dark' }))} className="p-2">
          {isDark ? <Sun size={20} /> : <Moon size={20} />}
        </button>
      </header>

      {/* Grid Header */}
      <div className={`h-10 border-b ${themeClasses.border} ${gridCols} items-center gap-1 px-2 text-[10px] font-black uppercase opacity-40 shrink-0`}>
        <div className="text-center">Day</div>
        {CIRCLE_COLS.filter(c => !state.removedT2 || c !== 'T2').map(c => (
          <div key={c} className="text-center">{c.startsWith('T') ? 'T' : c}</div>
        ))}
        {RECT_COLS.map(r => (
          <div key={r} className="text-center truncate">{r}</div>
        ))}
      </div>

      {/* Main List */}
      <main className="flex-1 overflow-y-auto p-2 space-y-1" ref={containerRef}>
        {Array.from({ length: 30 }, (_, i) => i + 1).map(day => {
          const isActive = state.selectedDay === day;
          const dayData = state.data[day] || { circles: {}, rects: {}, notes: {} };
          
          return (
            <div 
              key={day}
              onClick={() => setState(p => ({ ...p, selectedDay: day }))}
              className={`h-9 ${gridCols} items-stretch gap-1 rounded-md transition-all duration-200 border
                ${isActive ? 'bg-emerald-500/10 border-emerald-500/40 shadow-sm' : 'border-transparent'}
              `}
            >
              <div className={`flex items-center justify-center font-bold text-xs rounded-l-md
                ${isActive ? 'bg-emerald-500 text-white' : 'opacity-40'}
              `}>
                {day}
              </div>

              {CIRCLE_COLS.filter(c => !state.removedT2 || c !== 'T2').map(c => (
                <div 
                  key={c}
                  className={`flex items-center justify-center border ${themeClasses.border} rounded-full m-1 transition-all
                    ${dayData.circles[c] ? 'bg-emerald-500 border-emerald-500 scale-90' : themeClasses.card}
                    ${!isActive ? 'opacity-40' : 'cursor-pointer'}
                  `}
                  onClick={(e) => {
                    if (isActive) {
                      e.stopPropagation();
                      updateCircle(day, c, !dayData.circles[c]);
                    }
                  }}
                >
                  {dayData.circles[c] && <Check size={12} className="text-white" strokeWidth={4} />}
                </div>
              ))}

              {RECT_COLS.map(r => (
                <div 
                  key={r}
                  className={`flex items-center px-1 text-[8px] font-black border ${themeClasses.border} rounded-sm overflow-hidden
                    ${!isActive ? 'opacity-40' : 'cursor-pointer'}
                    ${themeClasses.card}
                  `}
                  onClick={(e) => {
                    if (isActive) {
                      e.stopPropagation();
                      setEditingRect({ day, key: r });
                      setEditValue((dayData.rects[r] as string) || '');
                    }
                  }}
                >
                  <span className="truncate">{(dayData.rects[r] as string) || ''}</span>
                </div>
              ))}
            </div>
          );
        })}
      </main>

      {/* Footer */}
      <footer className={`h-24 border-t ${themeClasses.border} px-6 flex items-center gap-4 shrink-0 bg-inherit z-50`}>
        <div className="relative" onClick={() => fileInputRef.current?.click()}>
          <img src={state.userImage} className="w-14 h-14 rounded-full border-2 border-emerald-500 object-cover shadow-lg" alt="User" />
          <div className="absolute -bottom-1 -right-1 bg-emerald-500 p-1 rounded-full text-white shadow-md">
            <Check size={12} strokeWidth={4} />
          </div>
        </div>
        
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <h2 className="font-black text-lg tracking-tight truncate max-w-[120px]" onClick={() => setIsEditingName(true)}>
              {state.userName}
            </h2>
            <button onClick={() => setProfileOpen(true)} className="text-emerald-500 ml-auto p-2 bg-emerald-500/10 rounded-full">
              <Calculator size={20} />
            </button>
          </div>
          <div className="text-[10px] font-bold uppercase opacity-40 tracking-widest mt-0.5">
            Active Progress: {state.selectedDay > 0 ? calculateDayStats(state.selectedDay) : '--'}%
          </div>
        </div>

        <button 
          onClick={() => exportAsImage(containerRef, 'daily_tracker')}
          className="bg-emerald-600 text-white p-3 rounded-2xl shadow-xl hover:scale-105 active:scale-95 transition-all"
        >
          <Download size={24} />
        </button>
      </footer>

      {/* Editing Dialog */}
      {editingRect && (
        <div className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-md flex items-center justify-center p-6 animate-in fade-in zoom-in duration-200">
          <div className={`${themeClasses.bg} w-full max-w-sm rounded-3xl p-8 border ${themeClasses.border} shadow-2xl`}>
            <div className="text-[10px] font-black uppercase tracking-[0.3em] opacity-40 mb-6 flex items-center gap-2">
              <Pencil size={12} /> Editing {editingRect.key}
            </div>
            <input 
              autoFocus 
              className={`w-full ${themeClasses.card} border-2 ${themeClasses.border} rounded-2xl p-4 text-xl font-black outline-none focus:border-emerald-500 transition-colors`}
              value={editValue}
              onChange={e => setEditValue(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && saveRectValue()}
            />
            <div className="flex justify-end gap-4 mt-8">
              <button onClick={() => setEditingRect(null)} className="px-6 py-3 font-bold opacity-60">Cancel</button>
              <button onClick={saveRectValue} className="bg-emerald-600 text-white px-8 py-3 rounded-full font-black shadow-lg">Save</button>
            </div>
          </div>
        </div>
      )}

      {/* Insights Panel */}
      {profileOpen && (
        <div ref={profileRef} className={`fixed inset-0 z-[200] ${themeClasses.bg} flex flex-col animate-in slide-in-from-bottom duration-300`}>
          <header className={`h-16 border-b ${themeClasses.border} flex items-center px-4 gap-4`}>
            <button onClick={() => setProfileOpen(false)} className="p-2"><ChevronLeft size={24} /></button>
            <span className="font-black uppercase tracking-widest text-xs flex-1">Analytics Dashboard</span>
          </header>

          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center gap-8">
            <div className="relative group">
              <img src={state.userImage} className="w-44 h-44 rounded-full border-4 border-emerald-500 object-cover shadow-2xl transition-transform group-hover:scale-105" alt="Profile" />
              <div className="absolute inset-0 rounded-full bg-emerald-500/20 blur-2xl -z-10"></div>
            </div>

            <div className="space-y-1">
              <h3 className="text-4xl font-black tracking-tighter">{state.userName}</h3>
              <p className="text-emerald-500 font-black uppercase text-xs tracking-[0.2em] opacity-80 flex items-center justify-center gap-2">
                <Award size={14} /> Master Contributor
              </p>
            </div>

            <div className="w-full max-w-sm grid grid-cols-1 gap-4">
              <div className="bg-emerald-500/10 border-2 border-emerald-500/20 p-8 rounded-[40px] shadow-inner">
                <div className="text-8xl font-black text-emerald-500 tracking-tighter tabular-nums">
                  {overallEfficiency}<span className="text-2xl opacity-60">%</span>
                </div>
                <div className="text-[10px] font-black uppercase tracking-[0.3em] opacity-40 mt-2">Overall Performance</div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className={`${themeClasses.card} p-6 rounded-[32px] border ${themeClasses.border}`}>
                  <div className="flex items-center justify-center gap-2 text-emerald-500 mb-1">
                    <Calendar size={16} />
                    <span className="text-2xl font-black">{trackedDays.length}</span>
                  </div>
                  <div className="text-[8px] font-black uppercase tracking-widest opacity-40">Tracked Days</div>
                </div>
                <div className={`${themeClasses.card} p-6 rounded-[32px] border ${themeClasses.border}`}>
                  <div className="flex items-center justify-center gap-2 text-emerald-500 mb-1">
                    <Target size={16} />
                    <span className="text-2xl font-black">{state.selectedDay > 0 ? calculateDayStats(state.selectedDay) : 0}%</span>
                  </div>
                  <div className="text-[8px] font-black uppercase tracking-widest opacity-40">Selected Day</div>
                </div>
              </div>
            </div>

            <button 
              onClick={() => exportAsImage(profileRef, 'analytics_summary')}
              className="mt-4 bg-emerald-600 text-white flex items-center gap-3 px-10 py-5 rounded-full font-black shadow-2xl hover:scale-105 transition-all"
            >
              <Download size={20} /> Generate Report
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;