import React, { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  CheckCircle,
  ChevronLeft,
  ChevronRight,
  Download,
  FilePenLine,
  Lock,
  Minus,
  MoreHorizontal,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { CategoryKey, DailyReport, ReportItem, User } from '../../types';
import { CATEGORIES } from '../../data';
import { formatDateToDDMMYYYY, shiftDateString } from '../../utils/date';
import { normalizeHexColor } from '../../utils/color';

interface MobileDailyReporterProps {
  reports: DailyReport[];
  currentReport: DailyReport;
  activeDate: string;
  setActiveDate: (date: string) => void;
  currentUser: User;
  userCategory: CategoryKey | null;
  selectedCategory: CategoryKey | 'all';
  setSelectedCategory: (cat: CategoryKey | 'all') => void;
  isEditing: boolean;
  setIsEditing: (editing: boolean) => void;
  hasUnsavedEdits?: boolean;
  onDiscardEdits?: () => void;
  isSaving: boolean;
  onInputChange: (itemId: string, type: 'bh' | 'nd', val: string) => void;
  onSave: () => Promise<void>;
  onSaveDraft: () => Promise<void>;
  onApprove: () => Promise<void>;
  hasPermissionForCategory: (category: CategoryKey) => boolean;
  calculateCategoryTotals: (category: CategoryKey) => { bh: number; nd: number; total: number };
  grandTotals: { bh: number; nd: number; total: number };
  onOpenExportModal: () => void;
  onOpenExcelImportModal: () => void;
  onOpenGoogleSyncModal: () => void;
  onOpenDeleteConfirm: () => void;
  isGoogleConnected: boolean;
  systemSettings?: any;
}

function getTodayDateString(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getShortDayInfo(dateStr: string): { weekday: string; dayNum: string; fullWeekday: string } {
  const parts = dateStr.split('-');
  if (parts.length !== 3) return { weekday: '', dayNum: dateStr, fullWeekday: '' };
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  const day = d.getDay();
  const shortMap = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  const fullMap = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
  return {
    weekday: shortMap[day] || '',
    dayNum: parts[2],
    fullWeekday: fullMap[day] || '',
  };
}

export const MobileDailyReporter: React.FC<MobileDailyReporterProps> = ({
  reports,
  currentReport,
  activeDate,
  setActiveDate,
  currentUser,
  userCategory,
  selectedCategory,
  setSelectedCategory,
  isEditing,
  setIsEditing,
  hasUnsavedEdits = false,
  onDiscardEdits,
  isSaving,
  onInputChange,
  onSave,
  onSaveDraft,
  onApprove,
  hasPermissionForCategory,
  calculateCategoryTotals,
  grandTotals,
  onOpenExportModal,
  onOpenExcelImportModal,
  onOpenGoogleSyncModal,
  onOpenDeleteConfirm,
  isGoogleConnected,
  systemSettings,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyNonZero, setOnlyNonZero] = useState(false);
  const [isActionsSheetOpen, setIsActionsSheetOpen] = useState(false);
  const [draftFeedback, setDraftFeedback] = useState<string | null>(null);
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const accentColor = normalizeHexColor(systemSettings?.themeColor, '#0284c7');
  const todayStr = getTodayDateString();
  const isAdminOrHead = currentUser.role === 'admin' || currentUser.role === 'truongKhoa';
  const canEditCurrentReport = currentReport.status !== 'approved' || currentUser.role === 'admin';
  const hasReportOnActiveDate = reports.some(r => r.date === activeDate);
  const isDirectInlineRoomMode =
    selectedCategory !== 'all' &&
    hasPermissionForCategory(selectedCategory) &&
    currentReport.status !== 'approved';
  const activeCategoryInfo = selectedCategory !== 'all' ? CATEGORIES.find(c => c.key === selectedCategory) : null;
  const userCategoryInfo = userCategory ? CATEGORIES.find(c => c.key === userCategory) : null;

  // Build 5-day quick selector centered neatly near activeDate (never far in future unless already viewing it)
  const quickDates = useMemo(() => {
    const offsets = [-2, -1, 0, 1, 2];
    return offsets.map(offset => shiftDateString(activeDate, offset));
  }, [activeDate]);

  const dateReportMap = useMemo(() => {
    const map = new Map<string, { status: string; total: number }>();
    reports.forEach(r => {
      const total = r.items.reduce((sum, it) => sum + (Number(it.bh) || 0) + (Number(it.nd) || 0), 0);
      map.set(r.date, { status: r.status, total });
    });
    return map;
  }, [reports]);

  const visibleCategories = useMemo(() => {
    if (selectedCategory === 'all') return CATEGORIES;
    return CATEGORIES.filter(c => c.key === selectedCategory);
  }, [selectedCategory]);

  // Flat list of currently displayed editable input keys for smooth keyboard "Next" jumping
  const orderedInputKeys = useMemo(() => {
    const keys: string[] = [];
    const normalizedQuery = searchQuery.trim().toLowerCase();
    visibleCategories.forEach(cat => {
      if (!hasPermissionForCategory(cat.key)) return;
      const items = currentReport.items.filter(item => {
        if (item.category !== cat.key) return false;
        if (normalizedQuery && !item.name.toLowerCase().includes(normalizedQuery)) return false;
        if (onlyNonZero && (Number(item.bh) || 0) + (Number(item.nd) || 0) === 0) return false;
        return true;
      });
      items.forEach(item => {
        keys.push(`${item.id}:bh`);
        keys.push(`${item.id}:nd`);
      });
    });
    return keys;
  }, [visibleCategories, currentReport.items, searchQuery, onlyNonZero, hasPermissionForCategory]);

  const visibleTotals = useMemo(() => {
    if (selectedCategory === 'all') return grandTotals;
    return calculateCategoryTotals(selectedCategory);
  }, [selectedCategory, grandTotals, calculateCategoryTotals]);

  const activeDateInfo = getShortDayInfo(activeDate);

  const statusMeta = useMemo(() => {
    if (currentReport.status === 'approved') {
      return {
        label: 'Đã duyệt',
        detail: currentReport.approvedBy ? `Duyệt bởi ${currentReport.approvedBy}` : 'Đã phê duyệt chính thức',
        colorClass: 'text-emerald-700',
      };
    }
    if (currentReport.status === 'submitted') {
      return {
        label: 'Chờ duyệt',
        detail: currentReport.submittedBy ? `Gửi bởi ${currentReport.submittedBy}` : 'Đang chờ Trưởng khoa duyệt',
        colorClass: 'text-sky-700',
      };
    }
    return {
      label: 'Bản nháp',
      detail: 'Chưa gửi báo cáo',
      colorClass: 'text-amber-700',
    };
  }, [currentReport]);

  const focusInputByKey = (key: string) => {
    setTimeout(() => {
      const el = inputRefs.current[key];
      if (el) {
        el.focus();
        el.select();
      }
    }, 30);
  };

  const handleRowQuickTap = (item: ReportItem, canEditCat: boolean) => {
    if (!canEditCurrentReport || !canEditCat) return;
    if (!isEditing) {
      setIsEditing(true);
      focusInputByKey(`${item.id}:bh`);
    }
  };

  const handleStep = (item: ReportItem, field: 'bh' | 'nd', delta: number) => {
    const currentVal = Number(item[field]) || 0;
    const nextVal = Math.max(0, currentVal + delta);
    onInputChange(item.id, field, String(nextVal));
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, key: string) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const idx = orderedInputKeys.indexOf(key);
      if (idx >= 0 && idx < orderedInputKeys.length - 1) {
        focusInputByKey(orderedInputKeys[idx + 1]);
      } else {
        e.currentTarget.blur();
      }
    }
  };

  const handleDraftClick = async () => {
    await onSaveDraft();
    setDraftFeedback('Đã lưu nháp');
    setTimeout(() => setDraftFeedback(null), 2200);
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();

  return (
    <div className={`space-y-3 ${isEditing ? 'pb-24' : 'pb-2'}`}>
      {/* Active Room Header Banner on Mobile */}
      {activeCategoryInfo && (
        <div className="bg-white rounded-2xl border border-slate-200 px-3.5 py-2.5 flex items-center justify-between gap-2 shadow-2xs">
          <div className="min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block leading-none">
              Mục nhập số liệu hàng ngày
            </span>
            <h2 className="text-sm font-extrabold text-slate-900 truncate mt-1">
              {activeCategoryInfo.name}
            </h2>
          </div>
          <div className="text-right shrink-0 max-w-[45%]">
            <span className="text-[11px] font-bold text-slate-700 block truncate">
              {currentUser.name}
            </span>
            <span className="text-[10px] text-slate-500 block truncate">
              {isDirectInlineRoomMode ? 'Nhập số liệu trực tiếp' : currentReport.status === 'approved' ? 'Đã duyệt' : 'Chỉ xem'}
            </span>
          </div>
        </div>
      )}

      {/* 1. Date & Status Control Card */}
      <section className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-3 shadow-2xs">
        {/* Main Date Picker Row */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveDate(shiftDateString(activeDate, -1))}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 active:bg-slate-100 text-slate-700 transition cursor-pointer shrink-0"
            aria-label="Ngày trước"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <label className="relative flex-1 min-h-[44px] flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 cursor-pointer active:bg-slate-100 transition">
            <span className="text-[10px] font-medium text-slate-500 leading-none">
              {activeDate === todayStr ? 'Hôm nay' : activeDateInfo.fullWeekday}
            </span>
            <span className="text-sm font-bold text-slate-900 tabular-nums mt-0.5 leading-tight">
              {formatDateToDDMMYYYY(activeDate)}
            </span>
            <input
              type="date"
              value={activeDate}
              onChange={(e) => {
                if (e.target.value) setActiveDate(e.target.value);
              }}
              className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
              aria-label="Chọn ngày báo cáo"
            />
          </label>

          <button
            type="button"
            onClick={() => setActiveDate(shiftDateString(activeDate, 1))}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 active:bg-slate-100 text-slate-700 transition cursor-pointer shrink-0"
            aria-label="Ngày sau"
          >
            <ChevronRight className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setIsActionsSheetOpen(true)}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 bg-white active:bg-slate-100 text-slate-700 transition cursor-pointer shrink-0"
            aria-label="Tùy chọn khác"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>
        </div>

        {/* 5-Day Quick Tap Strip */}
        <div className="grid grid-cols-5 gap-1.5">
          {quickDates.map(d => {
            const info = getShortDayInfo(d);
            const isSelected = d === activeDate;
            const meta = dateReportMap.get(d);
            const hasData = (meta?.total || 0) > 0;
            return (
              <button
                key={d}
                type="button"
                onClick={() => setActiveDate(d)}
                className={`min-h-[48px] rounded-xl flex flex-col items-center justify-center px-1 py-1.5 transition active:scale-95 cursor-pointer border ${
                  isSelected
                    ? 'text-white border-transparent shadow-xs'
                    : 'bg-slate-50/70 border-slate-200/80 text-slate-700 active:bg-slate-100'
                }`}
                style={isSelected ? { backgroundColor: accentColor } : {}}
              >
                <span className={`text-[10px] font-medium leading-none ${isSelected ? 'text-white/85' : 'text-slate-500'}`}>
                  {d === todayStr ? 'Nay' : info.weekday}
                </span>
                <span className="text-sm font-bold tabular-nums leading-tight mt-0.5">
                  {info.dayNum}
                </span>
                <span className={`text-[9px] leading-none mt-0.5 ${isSelected ? 'text-white/80' : hasData ? 'text-emerald-600 font-semibold' : 'text-slate-300'}`}>
                  {hasData ? 'Có số' : '—'}
                </span>
              </button>
            );
          })}
        </div>

        {/* Clean Unboxed Status & Summary Line */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
          <div className="flex items-center gap-1.5 min-w-0 truncate">
            <span className={`font-bold shrink-0 ${statusMeta.colorClass}`}>{statusMeta.label}</span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="text-slate-500 truncate">{statusMeta.detail}</span>
          </div>
          {activeDate !== todayStr && (
            <button
              type="button"
              onClick={() => setActiveDate(todayStr)}
              className="shrink-0 font-bold text-xs cursor-pointer px-1.5 py-0.5 rounded hover:bg-slate-100"
              style={{ color: accentColor }}
            >
              Về hôm nay
            </button>
          )}
        </div>

        {/* Compact 3-Metric Summary Strip */}
        <div className="grid grid-cols-3 gap-2 pt-1">
          <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-2.5 py-2 text-center">
            <span className="text-[11px] font-medium text-slate-500 block">Bảo hiểm (BH)</span>
            <span className="text-base font-bold font-mono tabular-nums text-sky-700">
              {visibleTotals.bh.toLocaleString('vi-VN')}
            </span>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-2.5 py-2 text-center">
            <span className="text-[11px] font-medium text-slate-500 block">Ngoài DV (ND)</span>
            <span className="text-base font-bold font-mono tabular-nums text-emerald-700">
              {visibleTotals.nd.toLocaleString('vi-VN')}
            </span>
          </div>
          <div className="rounded-xl bg-slate-900 px-2.5 py-2 text-center">
            <span className="text-[11px] font-medium text-slate-300 block">Tổng ca</span>
            <span className="text-base font-bold font-mono tabular-nums text-white">
              {visibleTotals.total.toLocaleString('vi-VN')}
            </span>
          </div>
        </div>

        {/* Contextual Primary CTA (Enter / Edit / Approve) */}
        {!isEditing && (
          <div className="space-y-2 pt-0.5">
            {canEditCurrentReport && !isDirectInlineRoomMode && (
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="w-full min-h-[46px] rounded-xl text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition cursor-pointer"
                style={{ backgroundColor: accentColor }}
              >
                <FilePenLine className="w-4 h-4 shrink-0" />
                {currentReport.status === 'approved'
                  ? 'Sửa lại số liệu đã duyệt'
                  : 'Nhập số liệu ngày này'}
              </button>
            )}

            {isAdminOrHead && currentReport.status === 'submitted' && !hasUnsavedEdits && (
              <button
                type="button"
                onClick={onApprove}
                disabled={isSaving}
                className="w-full min-h-[46px] rounded-xl bg-emerald-600 active:bg-emerald-700 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle className="w-4 h-4 shrink-0" />
                {isSaving ? 'Đang phê duyệt...' : 'Duyệt báo cáo ngày này'}
              </button>
            )}
          </div>
        )}
      </section>

      {/* 2. Department Filter & Quick Search */}
      <section className="space-y-2">
        {isAdminOrHead ? (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`shrink-0 whitespace-nowrap min-h-[40px] px-3.5 rounded-xl text-xs font-semibold border transition cursor-pointer flex items-center gap-1.5 ${
                selectedCategory === 'all'
                  ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                  : 'bg-white text-slate-700 border-slate-200 active:bg-slate-50'
              }`}
            >
              <span>Tất cả</span>
              <span className={`font-mono tabular-nums text-[11px] ${selectedCategory === 'all' ? 'text-slate-300' : 'text-slate-400'}`}>
                {grandTotals.total}
              </span>
            </button>
            {CATEGORIES.map(cat => {
              const isSelected = selectedCategory === cat.key;
              const sum = calculateCategoryTotals(cat.key).total;
              return (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => setSelectedCategory(cat.key)}
                  className={`shrink-0 whitespace-nowrap min-h-[40px] px-3.5 rounded-xl text-xs font-semibold border transition cursor-pointer flex items-center gap-1.5 ${
                    isSelected
                      ? 'text-white border-transparent shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 active:bg-slate-50'
                  }`}
                  style={isSelected ? { backgroundColor: accentColor } : {}}
                >
                  <span>{cat.name}</span>
                  <span className={`font-mono tabular-nums text-[11px] ${isSelected ? 'text-white/80' : 'text-slate-400'}`}>
                    {sum}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          userCategory && (
            <div className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl p-1">
              <button
                type="button"
                onClick={() => setSelectedCategory(userCategory)}
                className={`flex-1 min-h-[38px] rounded-lg text-xs font-semibold transition cursor-pointer ${
                  selectedCategory === userCategory
                    ? 'text-white shadow-xs'
                    : 'text-slate-600'
                }`}
                style={selectedCategory === userCategory ? { backgroundColor: accentColor } : {}}
              >
                Phòng của tôi ({userCategoryInfo?.name || currentUser.departmentName})
              </button>
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className={`flex-1 min-h-[38px] rounded-lg text-xs font-semibold transition cursor-pointer ${
                  selectedCategory === 'all'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                Xem toàn khoa
              </button>
            </div>
          )
        )}

        {/* Quick Search & Non-Zero Toggle */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm nhanh chỉ tiêu kỹ thuật..."
              className="w-full min-h-[42px] pl-9 pr-8 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                aria-label="Xóa tìm kiếm"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setOnlyNonZero(prev => !prev)}
            className={`min-h-[42px] px-3 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer ${
              onlyNonZero
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 active:bg-slate-50'
            }`}
          >
            Đã có số
          </button>
        </div>
      </section>

      {/* 3. Department Grouped Procedure List */}
      <section className="space-y-3">
        {visibleCategories.map(category => {
          const catTotals = calculateCategoryTotals(category.key);
          const hasCatPermission = hasPermissionForCategory(category.key);
          const catItems = currentReport.items.filter(item => {
            if (item.category !== category.key) return false;
            if (normalizedQuery && !item.name.toLowerCase().includes(normalizedQuery)) return false;
            if (onlyNonZero && (Number(item.bh) || 0) + (Number(item.nd) || 0) === 0) return false;
            return true;
          });

          if (catItems.length === 0) return null;

          const editableCategory = (isEditing || isDirectInlineRoomMode) && canEditCurrentReport && hasCatPermission;

          return (
            <div
              key={category.key}
              className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs"
            >
              {/* Clean Category Header */}
              <div className="px-3.5 py-2.5 bg-slate-50/90 border-b border-slate-200/80 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800 truncate">
                    {category.name}
                  </h3>
                  {!hasCatPermission && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 shrink-0">
                      <Lock className="w-3 h-3" />
                      Chỉ xem
                    </span>
                  )}
                </div>

                {!editableCategory ? (
                  <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-500 shrink-0 tabular-nums font-mono">
                    <span className="w-10 text-right text-sky-700">BH</span>
                    <span className="w-10 text-right text-emerald-700">ND</span>
                    <span className="w-11 text-right text-slate-800">Tổng</span>
                  </div>
                ) : (
                  <span className="text-xs font-mono font-bold tabular-nums text-slate-700 shrink-0">
                    Tổng: {catTotals.total}
                  </span>
                )}
              </div>

              {/* Procedure Rows */}
              <div className="divide-y divide-slate-100">
                {catItems.map(item => {
                  const bhVal = Number(item.bh) || 0;
                  const ndVal = Number(item.nd) || 0;
                  const itemSum = bhVal + ndVal;

                  if (!editableCategory) {
                    const tappable = canEditCurrentReport && hasCatPermission;
                    return (
                      <div
                        key={item.id}
                        onClick={() => handleRowQuickTap(item, hasCatPermission)}
                        className={`px-3.5 py-3 flex items-center justify-between gap-2 ${
                          tappable ? 'active:bg-slate-50 cursor-pointer' : ''
                        }`}
                      >
                        <span className="text-[13.5px] font-medium text-slate-800 leading-snug min-w-0 flex-1">
                          {item.name}
                        </span>
                        <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums text-[13px]">
                          <span className={`w-10 text-right font-semibold ${bhVal > 0 ? 'text-sky-700' : 'text-slate-300'}`}>
                            {bhVal > 0 ? bhVal : '—'}
                          </span>
                          <span className={`w-10 text-right font-semibold ${ndVal > 0 ? 'text-emerald-700' : 'text-slate-300'}`}>
                            {ndVal > 0 ? ndVal : '—'}
                          </span>
                          <span className={`w-11 text-right font-bold ${itemSum > 0 ? 'text-slate-900' : 'text-slate-300'}`}>
                            {itemSum > 0 ? itemSum : '—'}
                          </span>
                        </div>
                      </div>
                    );
                  }

                  // Edit Mode: Fast Stepper + Direct Keypad Entry
                  const bhKey = `${item.id}:bh`;
                  const ndKey = `${item.id}:nd`;

                  return (
                    <div key={item.id} className="p-3.5 space-y-2.5 bg-white">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-[13.5px] font-semibold text-slate-900 leading-snug">
                          {item.name}
                        </span>
                        <span className="text-xs font-mono font-bold tabular-nums text-slate-500 shrink-0">
                          Tổng <strong className="text-slate-900">{itemSum}</strong>
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        {/* BH Control */}
                        <div className="space-y-1">
                          <label htmlFor={`mobile-bh-${item.id}`} className="text-[11px] font-semibold text-sky-700 block">
                            Bảo hiểm (BH)
                          </label>
                          <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 focus-within:bg-white focus-within:border-sky-500 focus-within:ring-2 focus-within:ring-sky-500/15 overflow-hidden">
                            <button
                              type="button"
                              onClick={() => handleStep(item, 'bh', -1)}
                              disabled={bhVal <= 0}
                              className="min-w-[38px] min-h-[44px] flex items-center justify-center text-slate-600 active:bg-slate-200/70 disabled:opacity-30 cursor-pointer"
                              aria-label={`Giảm BH ${item.name}`}
                            >
                              <Minus className="w-4 h-4" />
                            </button>
                            <input
                              id={`mobile-bh-${item.id}`}
                              ref={(el) => {
                                inputRefs.current[bhKey] = el;
                              }}
                              type="text"
                              inputMode="numeric"
                              pattern="[0-9]*"
                              enterKeyHint="next"
                              value={bhVal === 0 ? '' : String(bhVal)}
                              placeholder="0"
                              onFocus={(e) => e.currentTarget.select()}
                              onKeyDown={(e) => handleInputKeyDown(e, bhKey)}
                              onChange={(e) => {
                                const digits = e.target.value.replace(/[^0-9]/g, '');
                                onInputChange(item.id, 'bh', digits);
                              }}
                              className="w-full min-w-0 min-h-[44px] bg-transparent text-center font-mono tabular-nums text-base font-bold text-slate-900 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => handleStep(item, 'bh', 1)}
                              className="min-w-[38px] min-h-[44px] flex items-center justify-center text-sky-700 active:bg-sky-100 cursor-pointer"
                              aria-label={`Tăng BH ${item.name}`}
                            >
                              <Plus className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {/* ND Control */}
                        <div className="space-y-1">
                          <label htmlFor={`mobile-nd-${item.id}`} className="text-[11px] font-semibold text-emerald-700 block">
                            Ngoài DV (ND)
                          </label>
                          <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 focus-within:bg-white focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/15 overflow-hidden">
                            <button
                              type="button"
                              onClick={() => handleStep(item, 'nd', -1)}
                              disabled={ndVal <= 0}
                              className="min-w-[38px] min-h-[44px] flex items-center justify-center text-slate-600 active:bg-slate-200/70 disabled:opacity-30 cursor-pointer"
                              aria-label={`Giảm ND ${item.name}`}
                            >
                              <Minus className="w-4 h-4" />
                            </button>
                            <input
                              id={`mobile-nd-${item.id}`}
                              ref={(el) => {
                                inputRefs.current[ndKey] = el;
                              }}
                              type="text"
                              inputMode="numeric"
                              pattern="[0-9]*"
                              enterKeyHint="next"
                              value={ndVal === 0 ? '' : String(ndVal)}
                              placeholder="0"
                              onFocus={(e) => e.currentTarget.select()}
                              onKeyDown={(e) => handleInputKeyDown(e, ndKey)}
                              onChange={(e) => {
                                const digits = e.target.value.replace(/[^0-9]/g, '');
                                onInputChange(item.id, 'nd', digits);
                              }}
                              className="w-full min-w-0 min-h-[44px] bg-transparent text-center font-mono tabular-nums text-base font-bold text-slate-900 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => handleStep(item, 'nd', 1)}
                              className="min-w-[38px] min-h-[44px] flex items-center justify-center text-emerald-700 active:bg-emerald-100 cursor-pointer"
                              aria-label={`Tăng ND ${item.name}`}
                            >
                              <Plus className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Subtotal Footer */}
              <div className="px-3.5 py-2.5 bg-slate-50/80 border-t border-slate-200/80 flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-slate-700">Tổng {category.name}</span>
                <div className="flex items-center gap-2 font-mono tabular-nums font-bold">
                  <span className="w-10 text-right text-sky-700">{catTotals.bh}</span>
                  <span className="w-10 text-right text-emerald-700">{catTotals.nd}</span>
                  <span className="w-11 text-right text-slate-900">{catTotals.total}</span>
                </div>
              </div>

              {/* Inline Direct Save Actions for Single-Room Mobile Reporting */}
              {isDirectInlineRoomMode && !isEditing && editableCategory && (
                <div className="px-3.5 py-3 bg-slate-50 border-t border-slate-200 space-y-2">
                  {(hasUnsavedEdits || draftFeedback) && (
                    <div className="flex items-center justify-between text-[11px] px-0.5">
                      {draftFeedback ? (
                        <span className="font-semibold text-emerald-600 inline-flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" /> {draftFeedback}
                        </span>
                      ) : (
                        <span className="font-semibold text-amber-700">Có số liệu thay đổi chưa lưu</span>
                      )}
                      {hasUnsavedEdits && onDiscardEdits && (
                        <button
                          type="button"
                          onClick={onDiscardEdits}
                          className="text-slate-500 hover:text-slate-800 font-semibold underline cursor-pointer"
                        >
                          Hoàn tác
                        </button>
                      )}
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleDraftClick}
                      disabled={isSaving}
                      className="min-h-[44px] px-3.5 rounded-xl border border-amber-300 bg-amber-50 text-amber-800 font-semibold text-xs active:bg-amber-100 transition disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      Lưu nháp
                    </button>
                    <button
                      type="button"
                      onClick={onSave}
                      disabled={isSaving}
                      className="flex-1 min-h-[44px] px-4 rounded-xl text-white font-bold text-sm flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.98] transition disabled:opacity-50 cursor-pointer"
                      style={{ backgroundColor: accentColor }}
                    >
                      {isSaving ? (
                        <RefreshCw className="w-4 h-4 animate-spin" />
                      ) : (
                        <Save className="w-4 h-4" />
                      )}
                      <span>{isSaving ? 'Đang lưu...' : isAdminOrHead ? 'Lưu & Duyệt' : 'Gửi báo cáo'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {/* Empty Search / Filter State */}
        {visibleCategories.every(cat => {
          const items = currentReport.items.filter(item => {
            if (item.category !== cat.key) return false;
            if (normalizedQuery && !item.name.toLowerCase().includes(normalizedQuery)) return false;
            if (onlyNonZero && (Number(item.bh) || 0) + (Number(item.nd) || 0) === 0) return false;
            return true;
          });
          return items.length === 0;
        }) && (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-700">Không có chỉ tiêu phù hợp</p>
            <p className="text-xs text-slate-500">
              {onlyNonZero ? 'Chưa có số liệu nào lớn hơn 0 trong mục đang xem.' : 'Thử tìm bằng từ khóa khác.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setOnlyNonZero(false);
              }}
              className="mt-1 px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
            >
              Xóa bộ lọc
            </button>
          </div>
        )}
      </section>

      {/* 4. Sticky Bottom CTA Bar while Editing (replaces bottom nav cleanly) */}
      {isEditing && createPortal(
        <div className="md:hidden fixed bottom-0 inset-x-0 z-50 bg-white/95 backdrop-blur-md border-t border-slate-200 px-3 pt-2 pb-[calc(0.625rem+env(safe-area-inset-bottom,0px))] shadow-[0_-6px_24px_rgba(15,23,42,0.1)] space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-slate-500 px-0.5">
            <span>
              Ngày {formatDateToDDMMYYYY(activeDate)}
              {draftFeedback && (
                <strong className="ml-2 text-emerald-600 inline-flex items-center gap-0.5">
                  <Check className="w-3 h-3" /> {draftFeedback}
                </strong>
              )}
            </span>
            <span className="font-mono tabular-nums font-bold text-slate-800">
              Tổng: {visibleTotals.total.toLocaleString('vi-VN')} ca
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              disabled={isSaving}
              className="min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-white text-slate-700 font-semibold text-xs active:bg-slate-50 transition cursor-pointer shrink-0"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={handleDraftClick}
              disabled={isSaving}
              className="min-h-[44px] px-3.5 rounded-xl border border-amber-300 bg-amber-50 text-amber-800 font-semibold text-xs active:bg-amber-100 transition cursor-pointer shrink-0"
            >
              Lưu nháp
            </button>
            <button
              type="button"
              onClick={onSave}
              disabled={isSaving}
              className="flex-1 min-h-[44px] px-4 rounded-xl text-white font-bold text-sm flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.98] transition disabled:opacity-50 cursor-pointer"
              style={{ backgroundColor: accentColor }}
            >
              {isSaving ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>{isSaving ? 'Đang gửi...' : isAdminOrHead ? 'Lưu & Duyệt' : 'Gửi báo cáo'}</span>
            </button>
          </div>
        </div>,
        document.body
      )}

      {/* 5. Mobile Actions Bottom Sheet */}
      {isActionsSheetOpen && createPortal(
        <div
          onClick={() => setIsActionsSheetOpen(false)}
          className="md:hidden fixed inset-0 z-[100] bg-slate-900/50 backdrop-blur-xs flex items-end justify-center animate-fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full bg-white rounded-t-3xl px-4 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] space-y-2 shadow-2xl"
          >
            <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto mb-2" />
            <div className="px-1 pb-1">
              <h4 className="text-sm font-bold text-slate-900">Tác vụ báo cáo ngày {formatDateToDDMMYYYY(activeDate)}</h4>
              <p className="text-xs text-slate-500">Chọn thao tác bổ sung cho báo cáo hiện tại</p>
            </div>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden bg-white">
              <button
                type="button"
                onClick={() => {
                  setIsActionsSheetOpen(false);
                  onOpenExportModal();
                }}
                className="w-full min-h-[50px] px-4 flex items-center justify-between text-left active:bg-slate-50 cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <span className="w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center text-slate-700">
                    <Printer className="w-4 h-4" />
                  </span>
                  <div>
                    <span className="text-sm font-semibold text-slate-900 block">Tổng hợp, Xuất Excel / PDF</span>
                    <span className="text-[11px] text-slate-500 block">Xem và in báo cáo theo khoảng ngày</span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </button>

              {currentUser.role === 'admin' && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setIsActionsSheetOpen(false);
                      onOpenGoogleSyncModal();
                    }}
                    className="w-full min-h-[50px] px-4 flex items-center justify-between text-left active:bg-slate-50 cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-9 h-9 rounded-full bg-indigo-50 flex items-center justify-center text-indigo-600">
                        <Download className="w-4 h-4" />
                      </span>
                      <div>
                        <span className="text-sm font-semibold text-slate-900 block">
                          Đồng bộ Google Sheets
                        </span>
                        <span className="text-[11px] text-slate-500 block">
                          {isGoogleConnected ? 'Đã kết nối tài khoản Google' : 'Chưa kết nối tài khoản Google'}
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsActionsSheetOpen(false);
                      onOpenExcelImportModal();
                    }}
                    className="w-full min-h-[50px] px-4 flex items-center justify-between text-left active:bg-slate-50 cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-9 h-9 rounded-full bg-emerald-50 flex items-center justify-center text-emerald-600">
                        <UploadCloud className="w-4 h-4" />
                      </span>
                      <div>
                        <span className="text-sm font-semibold text-slate-900 block">Nhập file Excel hàng loạt</span>
                        <span className="text-[11px] text-slate-500 block">Nạp số liệu cả tháng từ tệp .xlsx</span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </button>

                  <button
                    type="button"
                    disabled={!hasReportOnActiveDate}
                    onClick={() => {
                      setIsActionsSheetOpen(false);
                      onOpenDeleteConfirm();
                    }}
                    className="w-full min-h-[50px] px-4 flex items-center justify-between text-left active:bg-rose-50 disabled:opacity-40 cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-9 h-9 rounded-full bg-rose-50 flex items-center justify-center text-rose-600">
                        <Trash2 className="w-4 h-4" />
                      </span>
                      <div>
                        <span className="text-sm font-semibold text-rose-700 block">Xóa số liệu ngày này</span>
                        <span className="text-[11px] text-slate-500 block">Xóa toàn bộ dữ liệu ngày {formatDateToDDMMYYYY(activeDate)}</span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </button>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setIsActionsSheetOpen(false)}
              className="w-full min-h-[46px] rounded-xl bg-slate-100 text-slate-800 font-semibold text-sm active:bg-slate-200 transition cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
