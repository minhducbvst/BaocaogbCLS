import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { UploadCloud, DownloadCloud, RefreshCw, ExternalLink } from 'lucide-react';
import { resolveSpreadsheetUrlForYear, extractSpreadsheetId } from '../../services/googleSheetsService';

interface SyncMessage {
  type: 'success' | 'error';
  text: string;
  syncType?: string;
  overwrite?: boolean;
  details?: any;
}

interface GoogleSheetsSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: any;
  systemSettings: any;
  syncSelectedDate: string;
  setSyncSelectedDate: (date: string) => void;
  googleAccessToken: string;
  isGoogleConnected: boolean;
  hasAutoRefresh: boolean;
  hasApiKey?: boolean;
  hasAppsScriptWebhook?: boolean;
  isSyncingSheets: boolean;
  isPullingSheets: boolean;
  sheetsSyncMessage: SyncMessage | null;
  setSheetsSyncMessage: (msg: SyncMessage | null) => void;
  handleOAuthConnect: () => void;
  handleSyncToSheets: (timeRange: 'day' | 'week' | 'month' | 'year', overwrite: boolean) => void;
  handlePullFromSheets: (timeRange: 'day' | 'week' | 'month' | 'year', overwrite: boolean) => void;
  syncProgress?: string;
  syncPercent?: number;
  syncJobStatus?: 'queued' | 'processing' | 'completed' | 'failed' | null;
  setActiveDate?: (date: string) => void;
}

export const GoogleSheetsSyncModal: React.FC<GoogleSheetsSyncModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  systemSettings,
  syncSelectedDate,
  setSyncSelectedDate,
  googleAccessToken,
  isGoogleConnected,
  hasAutoRefresh,
  hasApiKey = false,
  hasAppsScriptWebhook = false,
  isSyncingSheets,
  isPullingSheets,
  sheetsSyncMessage,
  setSheetsSyncMessage,
  handleOAuthConnect,
  handleSyncToSheets,
  handlePullFromSheets,
  syncProgress = '',
  syncPercent = 0,
  syncJobStatus = null,
  setActiveDate,
}) => {
  const [syncDirection, setSyncDirection] = useState<'push' | 'pull'>('push');
  const [syncTimeRange, setSyncTimeRange] = useState<'day' | 'week' | 'month' | 'year'>('day');
  const [syncOverwrite, setSyncOverwrite] = useState<boolean>(true);

  if (!isOpen || currentUser.role !== 'admin') return null;

  const selectedYear = (() => {
    const parsed = parseInt(String(syncSelectedDate || '').split('-')[0], 10);
    return !isNaN(parsed) ? parsed : new Date().getFullYear();
  })();
  const resolvedSheetInfo = resolveSpreadsheetUrlForYear(selectedYear, systemSettings);
  const resolvedSheetId = extractSpreadsheetId(resolvedSheetInfo.url);
  const availableYears = Array.from(
    new Set([
      2023,
      2024,
      2025,
      2026,
      2027,
      2028,
      2029,
      2030,
      selectedYear,
      ...Object.keys(systemSettings?.googleSpreadsheetUrlsByYear || {})
        .map((y) => parseInt(y, 10))
        .filter((y) => !isNaN(y))
    ])
  ).sort((a, b) => a - b);

  return createPortal(
    <div 
      onClick={() => {
        if (!isSyncingSheets && !isPullingSheets) onClose();
      }}
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 z-[9999] animate-fade-in text-slate-800 dark:text-slate-100"
    >
      <div 
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-205 dark:border-slate-800 w-full max-w-3xl max-h-[90vh] overflow-y-auto flex flex-col animate-scale-up p-3.5 sm:p-5"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3 mb-4 shrink-0">
          <div className="flex items-center gap-2">
            <svg className="w-5 h-5 text-indigo-600 dark:text-indigo-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 10v6m0 0l-3-3m3 3l3-3M3 17V7a2 2 0 012-2h6l2 2h6a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
            </svg>
            <div>
              <h3 className="font-extrabold text-slate-900 dark:text-white text-sm uppercase tracking-wider flex items-center gap-2">
                Đồng bộ Google Sheets 📊
                {isGoogleConnected ? (
                  <span className="inline-flex items-center gap-1 text-[10px] text-emerald-600 bg-emerald-50 dark:bg-emerald-950 dark:text-emerald-400 px-2 py-0.5 rounded-full font-black font-sans">
                    ● Đã kết nối {hasAppsScriptWebhook ? "(Webhook không cần đăng nhập)" : (!googleAccessToken && hasAutoRefresh) ? "(Tự động)" : (!googleAccessToken && hasApiKey) ? "(API Key công khai)" : ""}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[10px] text-amber-600 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-400 px-2 py-0.5 rounded-full font-bold">
                    ○ Chưa kết nối
                  </span>
                )}
              </h3>
              <p className="text-[10px] text-slate-450 dark:text-slate-500 font-semibold uppercase tracking-wider">
                Xử lý gửi/tải dữ liệu Clinis hai chiều trực tiếp
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!isSyncingSheets && !isPullingSheets) onClose();
            }}
            className="text-slate-450 hover:text-slate-700 dark:hover:text-slate-200 font-bold transition text-lg px-2.5 py-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded select-none cursor-pointer"
          >
            ✕
          </button>
        </div>

        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2.5 text-left">
              <span className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3M3 17V7a2 2 0 012-2h6l2 2h6a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
                </svg>
              </span>
              <div>
                <h3 className="font-extrabold text-slate-850 dark:text-white text-xs md:text-sm tracking-tight flex items-center gap-2">
                  Tích hợp Google Sheets nâng cao 📊
                  {isGoogleConnected ? (
                    <span className="inline-flex items-center gap-1 text-[10px] text-emerald-600 bg-emerald-50 dark:bg-emerald-950 dark:text-emerald-400 px-2 py-0.5 rounded-full font-black font-sans">
                      ● Đã kết nối {hasAppsScriptWebhook ? "(Webhook)" : (!googleAccessToken && hasAutoRefresh) ? "(Tự động)" : (!googleAccessToken && hasApiKey) ? "(API Key)" : ""}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[10px] text-amber-600 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-400 px-2 py-0.5 rounded-full font-bold">
                      ○ Chưa kết nối
                    </span>
                  )}
                </h3>
                <p className="text-[10px] text-slate-450 dark:text-slate-500 font-semibold uppercase tracking-wider">
                  Đồng bộ hai chiều dữ liệu Clinis (BH & ND) giữa ứng dụng và Google Sheets
                </p>
              </div>
            </div>
          </div>

          {!isGoogleConnected && (
            <div className="p-3 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900 rounded-lg space-y-1.5 text-left">
              <span className="text-[11px] font-black text-amber-800 dark:text-amber-400 block flex items-center gap-1.5 font-sans">
                ⚠️ CHƯA CẤU HÌNH KẾT NỐI GOOGLE SHEETS:
              </span>
              <p className="text-[10.5px] text-slate-650 dark:text-slate-400 font-semibold leading-relaxed">
                Bạn có thể vào mục <strong className="text-amber-800 dark:text-amber-300">Quản trị hệ thống &gt; Đồng bộ Google Sheets</strong> để cấu hình <strong>Google Apps Script Webhook</strong> (đồng bộ 2 chiều không cần đăng nhập Google), nhập <strong>Google API Key</strong> (tải xuống từ Sheet công khai), hoặc bấm nút <strong>Kết nối Google Account</strong> bên dưới.
              </p>
            </div>
          )}

          {isGoogleConnected && !googleAccessToken && !hasAutoRefresh && hasApiKey && !hasAppsScriptWebhook && syncDirection === 'push' && (
            <div className="p-3 bg-sky-50 dark:bg-sky-950/20 border border-sky-200 dark:border-sky-900 rounded-lg space-y-1 text-left">
              <span className="text-[11px] font-black text-sky-800 dark:text-sky-300 block">
                ℹ️ API Key chỉ hỗ trợ Tải dữ liệu xuống (Đọc):
              </span>
              <p className="text-[10.5px] text-slate-650 dark:text-slate-400 font-semibold leading-relaxed">
                Để <strong>Đẩy dữ liệu lên Google Sheets</strong> mà không cần đăng nhập Google, hãy dán <strong>Google Apps Script Webhook URL</strong> trong mục <strong>Quản trị hệ thống &gt; Đồng bộ Google Sheets</strong> (hoặc bấm <strong>Kết nối Google Account</strong> bên dưới).
              </p>
            </div>
          )}

          {/* Main Action Type Selection: Push vs Pull */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
            <button
              type="button"
              onClick={() => setSyncDirection('push')}
              className={`p-4 rounded-xl border text-left transition duration-200 cursor-pointer ${
                syncDirection === 'push'
                  ? 'bg-indigo-50/50 dark:bg-indigo-950/10 border-indigo-500/70 dark:border-indigo-500 ring-2 ring-indigo-500/10 shadow-sm'
                  : 'bg-white dark:bg-slate-950/45 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-900/40'
              }`}
            >
              <div className="flex items-start gap-3">
                <span className={`p-2 rounded-lg shrink-0 ${
                  syncDirection === 'push'
                    ? 'bg-indigo-100 dark:bg-indigo-900/50 text-indigo-600 dark:text-indigo-400'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                }`}>
                  <UploadCloud className="w-5 h-5" />
                </span>
                <div className="space-y-0.5">
                  <span className="text-xs font-black text-slate-850 dark:text-slate-200 block font-sans">ĐỒNG BỘ LÊN GOOGLE SHEETS 📤</span>
                  <span className="text-[10.5px] text-slate-500 dark:text-slate-450 font-semibold block leading-normal">Đẩy dữ liệu từ Clinis lên file Google Sheets</span>
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setSyncDirection('pull')}
              className={`p-4 rounded-xl border text-left transition duration-200 cursor-pointer ${
                syncDirection === 'pull'
                  ? 'bg-emerald-50/50 dark:bg-emerald-950/10 border-emerald-500/70 dark:border-emerald-500 ring-2 ring-emerald-500/10 shadow-sm'
                  : 'bg-white dark:bg-slate-950/45 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-900/40'
              }`}
            >
              <div className="flex items-start gap-3">
                <span className={`p-2 rounded-lg shrink-0 ${
                  syncDirection === 'pull'
                    ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-600 dark:text-emerald-400'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                }`}>
                  <DownloadCloud className="w-5 h-5" />
                </span>
                <div className="space-y-0.5">
                  <span className="text-xs font-black text-slate-850 dark:text-slate-200 block font-sans">TẢI DỮ LIỆU XUỐNG CLINIS 📥</span>
                  <span className="text-[10.5px] text-slate-500 dark:text-slate-450 font-semibold block leading-normal">Tải số liệu từ Google Sheets về lưu trữ ở Clinis</span>
                </div>
              </div>
            </button>
          </div>

          {/* Configuration sub-options */}
          <div className="p-4 bg-white dark:bg-slate-950/30 border border-slate-200 dark:border-slate-800/80 rounded-xl space-y-4 shadow-4xs">
            {/* 1. Time selection */}
            <div className="space-y-2">
              <span className="text-[11px] font-black text-slate-700 dark:text-slate-300 flex items-center gap-1.5 font-sans">
                📅 LỰA CHỌN PHẠM VI THỜI GIAN:
              </span>
              <div className="flex flex-col sm:flex-row gap-3">
                {/* Left side: Range Selector Dropdown */}
                <div className="w-full sm:w-1/3 flex flex-col gap-1.5">
                  <label className="text-[10px] uppercase tracking-wider font-extrabold text-slate-400 dark:text-slate-500">Đơn vị thời gian</label>
                  <div className="relative">
                    <select
                      value={syncTimeRange}
                      onChange={(e) => setSyncTimeRange(e.target.value as any)}
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-200 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition cursor-pointer appearance-none"
                    >
                      <option value="day">📅 Theo Ngày</option>
                      <option value="week">🗓️ Theo Tuần</option>
                      <option value="month">📊 Theo Tháng</option>
                      <option value="year">⭐ Theo Năm</option>
                    </select>
                    <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3.5 text-slate-500">
                      <svg className="fill-current h-4 w-4" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20">
                        <path d="M9.293 12.95l.707.707L15.657 8l-1.414-1.414L10 10.828 5.757 6.586 4.343 8z"/>
                      </svg>
                    </div>
                  </div>
                </div>

                {/* Right side: Dependent Adjustor */}
                <div className="w-full sm:w-2/3 flex flex-col gap-1.5">
                  <label className="text-[10px] uppercase tracking-wider font-extrabold text-slate-400 dark:text-slate-500">Chi tiết thời gian lựa chọn</label>
                  
                  {syncTimeRange === 'day' && (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg border border-indigo-500/30 bg-indigo-50/15 dark:bg-indigo-950/10 text-indigo-700 dark:text-indigo-400 font-bold text-xs min-h-[42px]">
                      <span className="text-slate-600 dark:text-slate-400">Chọn ngày:</span>
                      <input 
                        type="date"
                        value={syncSelectedDate}
                        onChange={(e) => {
                          if (e.target.value) {
                            setSyncSelectedDate(e.target.value);
                          }
                        }}
                        className="w-full sm:w-auto px-2.5 py-2 sm:py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-400 font-bold text-xs outline-none focus:ring-2 focus:ring-indigo-500/20 cursor-pointer"
                      />
                    </div>
                  )}

                  {syncTimeRange === 'week' && (
                    <div className="flex flex-col gap-2 px-3.5 py-2.5 rounded-lg border border-indigo-500/30 bg-indigo-50/15 dark:bg-indigo-950/10 text-indigo-700 dark:text-indigo-400 font-bold text-xs">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <span className="text-slate-600 dark:text-slate-400">Chọn ngày thuộc tuần đó:</span>
                        <input 
                          type="date"
                          value={syncSelectedDate}
                          onChange={(e) => {
                            if (e.target.value) {
                              setSyncSelectedDate(e.target.value);
                            }
                          }}
                          className="w-full sm:w-auto px-2.5 py-2 sm:py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-400 font-bold text-xs outline-none focus:ring-2 focus:ring-indigo-500/20 cursor-pointer"
                        />
                      </div>
                      <div className="flex items-center justify-between pt-1 border-t border-indigo-550/10 text-[10px] text-indigo-600/90 dark:text-indigo-400/90">
                        <span>Phạm vi tuần:</span>
                        {(() => {
                          try {
                            const d = new Date(syncSelectedDate);
                            const dayOfWeek = d.getDay();
                            const distanceToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
                            const monday = new Date(d);
                            monday.setDate(d.getDate() + distanceToMonday);
                            const sunday = new Date(monday);
                            sunday.setDate(monday.getDate() + 6);
                            const weekStr = `${monday.getDate().toString().padStart(2, '0')}/${(monday.getMonth()+1).toString().padStart(2, '0')} - ${sunday.getDate().toString().padStart(2, '0')}/${(sunday.getMonth()+1).toString().padStart(2, '0')}`;
                            return (
                              <span className="font-extrabold bg-indigo-100/50 dark:bg-indigo-950/40 px-2 py-0.5 rounded">
                                {weekStr}
                              </span>
                            );
                          } catch (e) {
                            return <span>Tính tuần...</span>;
                          }
                        })()}
                      </div>
                    </div>
                  )}

                  {syncTimeRange === 'month' && (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg border border-indigo-500/30 bg-indigo-50/15 dark:bg-indigo-950/10 text-indigo-700 dark:text-indigo-400 font-bold text-xs min-h-[42px]">
                      <span className="text-slate-600 dark:text-slate-400">Chọn tháng:</span>
                      <input 
                        type="month"
                        value={`${new Date(syncSelectedDate).getFullYear()}-${String(new Date(syncSelectedDate).getMonth() + 1).padStart(2, '0')}`}
                        onChange={(e) => {
                          if (e.target.value) {
                            const [yr, mn] = e.target.value.split('-');
                            const oldDay = new Date(syncSelectedDate).getDate();
                            setSyncSelectedDate(`${yr}-${mn}-${String(oldDay).padStart(2, '0')}`);
                          }
                        }}
                        className="w-full sm:w-auto px-2.5 py-2 sm:py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-400 font-bold text-xs outline-none focus:ring-2 focus:ring-indigo-500/20 cursor-pointer"
                      />
                    </div>
                  )}

                  {syncTimeRange === 'year' && (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg border border-indigo-500/30 bg-indigo-50/15 dark:bg-indigo-950/10 text-indigo-700 dark:text-indigo-400 font-bold text-xs min-h-[42px]">
                      <span className="text-slate-600 dark:text-slate-400">Chọn năm:</span>
                      <select
                        value={new Date(syncSelectedDate).getFullYear()}
                        onChange={(e) => {
                          const yr = e.target.value;
                          const d = new Date(syncSelectedDate);
                          const currentM = String(d.getMonth() + 1).padStart(2, '0');
                          const currentD = String(d.getDate()).padStart(2, '0');
                          setSyncSelectedDate(`${yr}-${currentM}-${currentD}`);
                        }}
                        className="w-full sm:w-auto px-2.5 py-2 sm:py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-400 font-bold text-xs outline-none focus:ring-2 focus:ring-indigo-500/20 cursor-pointer"
                      >
                        {availableYears.map(yr => (
                          <option key={yr} value={yr} className="bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200">{yr}</option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              </div>

              {/* Active target Google Sheet indicator for the selected year */}
              <div className={`mt-1 px-3 py-2 rounded-lg border text-[11px] flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                resolvedSheetInfo.isYearSpecific
                  ? 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/70 text-emerald-800 dark:text-emerald-300'
                  : 'bg-slate-50 dark:bg-slate-950/50 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
              }`}>
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <span className="font-extrabold shrink-0">
                    {resolvedSheetInfo.isYearSpecific
                      ? `✅ File Google Sheet riêng cho Năm ${selectedYear}:`
                      : `📄 File Google Sheet mặc định (Năm ${selectedYear} chưa cấu hình riêng):`}
                  </span>
                  {resolvedSheetId ? (
                    <code className="text-[10px] font-mono bg-white/80 dark:bg-slate-900 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 truncate max-w-[230px]">
                      ID: {resolvedSheetId}
                    </code>
                  ) : (
                    <span className="text-amber-600 font-bold">Chưa có đường dẫn hợp lệ</span>
                  )}
                </div>
                {resolvedSheetInfo.url && /^https?:\/\//i.test(resolvedSheetInfo.url) && (
                  <a
                    href={resolvedSheetInfo.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[10.5px] font-extrabold text-sky-700 dark:text-sky-400 hover:underline shrink-0"
                  >
                    Mở file Sheet <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>

            {/* 2. Overwrite selection */}
            <div className="space-y-2 pt-1">
              <span className="text-[11px] font-black text-slate-700 dark:text-slate-300 flex items-center gap-1.5 font-sans">
                🔄 PHƯƠNG THỨC XỬ LÝ DỮ LIỆU CŨ:
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSyncOverwrite(true)}
                  className={`p-3 rounded-lg border text-left transition duration-150 cursor-pointer flex items-start gap-2.5 ${
                    syncOverwrite === true
                      ? 'bg-rose-50/35 dark:bg-rose-950/10 border-rose-450/60 dark:border-rose-500/40 ring-1 ring-rose-500/10'
                      : 'bg-slate-50/50 dark:bg-slate-900/30 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-100/50 dark:hover:bg-slate-900/55'
                  }`}
                >
                  <span className={`p-1.5 rounded shrink-0 ${syncOverwrite === true ? 'bg-rose-100 text-rose-600' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}`}>
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </span>
                  <div>
                    <span className="text-[11.5px] font-black text-rose-950 dark:text-rose-400 block">Có ghi đè dữ liệu trùng lặp</span>
                    <span className="text-[9.5px] font-sans text-slate-500 dark:text-slate-450 block font-semibold mt-0.5 leading-relaxed">Hệ thống sẽ thay thế và cập nhật đè số liệu cũ bằng dữ liệu mới nhất.</span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setSyncOverwrite(false)}
                  className={`p-3 rounded-lg border text-left transition duration-150 cursor-pointer flex items-start gap-2.5 ${
                    syncOverwrite === false
                      ? 'bg-emerald-50/30 dark:bg-emerald-950/10 border-emerald-450/60 dark:border-emerald-500/40 ring-1 ring-emerald-500/10'
                      : 'bg-slate-50/50 dark:bg-slate-900/30 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-100/50 dark:hover:bg-slate-900/55'
                  }`}
                >
                  <span className={`p-1.5 rounded shrink-0 ${syncOverwrite === false ? 'bg-emerald-100 text-emerald-600' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}`}>
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                    </svg>
                  </span>
                  <div>
                    <span className="text-[11.5px] font-black text-emerald-950 dark:text-emerald-400 block">Không ghi đè (An toàn)</span>
                    <span className="text-[9.5px] font-sans text-slate-500 dark:text-slate-450 block font-semibold mt-0.5 leading-relaxed">Chỉ nạp thêm dòng mới, giữ nguyên bảo mật các báo cáo đang có trên hệ thống Clinis.</span>
                  </div>
                </button>
              </div>
            </div>

            {/* 3. Global Trigger Exec Button */}
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3 w-full">
              <button
                type="button"
                onClick={handleOAuthConnect}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-850 text-slate-800 dark:text-slate-100 font-extrabold text-xs shadow-3xs transition duration-150 cursor-pointer select-none border border-slate-200 dark:border-slate-800 min-h-[44px]"
              >
                <div className="w-3.5 h-3.5 bg-white rounded-full flex items-center justify-center p-0.5 shrink-0 border border-slate-200/50 dark:border-transparent">
                  <svg viewBox="0 0 48 48" className="w-full h-full">
                    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
                    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
                    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
                    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
                  </svg>
                </div>
                Kết nối Google Account ➔
              </button>

              <button
                type="button"
                disabled={isSyncingSheets || isPullingSheets}
                onClick={() => {
                  if (syncDirection === 'push') {
                    handleSyncToSheets(syncTimeRange, syncOverwrite);
                  } else {
                    handlePullFromSheets(syncTimeRange, syncOverwrite);
                  }
                }}
                className={`w-full px-4 py-2.5 rounded-lg text-xs font-extrabold shadow-3xs cursor-pointer select-none transition flex items-center justify-center gap-2 hover:brightness-105 disabled:opacity-50 text-white min-h-[44px] ${
                  syncDirection === 'push'
                    ? 'bg-indigo-600 dark:bg-indigo-700 hover:bg-indigo-700'
                    : 'bg-emerald-600 dark:bg-emerald-700 hover:bg-emerald-700'
                }`}
              >
                {isSyncingSheets || isPullingSheets ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    Đang kết nối API Google Sheets...
                  </>
                ) : (
                  <>
                    {syncDirection === 'push' ? (
                      <>
                        <UploadCloud className="w-4 h-4 text-indigo-150" />
                        Bắt đồng bộ lên Google Sheets 📤
                      </>
                    ) : (
                      <>
                        <DownloadCloud className="w-4 h-4 text-emerald-150" />
                        Bắt đầu tải dữ liệu xuống Clinis 📥
                      </>
                    )}
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Real-time background sync progress */}
          {isSyncingSheets && syncProgress && (
            <div className="p-3.5 bg-indigo-50/50 dark:bg-indigo-950/10 border border-indigo-150/40 dark:border-indigo-900/30 rounded-lg space-y-2 shadow-3xs animate-slide-in">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black text-indigo-800 dark:text-indigo-400 uppercase tracking-wider font-sans flex items-center gap-1.5">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-indigo-600 dark:text-indigo-400" />
                  Tiến trình đồng bộ ngầm (Background Sync)
                </span>
                <span className="text-[11px] font-black text-indigo-700 dark:text-indigo-400 font-mono">
                  {syncPercent}%
                </span>
              </div>
              
              <div className="w-full bg-slate-200 dark:bg-slate-850 rounded-full h-1.5 overflow-hidden">
                <div 
                  className="bg-indigo-650 dark:bg-indigo-500 h-full rounded-full transition-all duration-300 ease-out" 
                  style={{ width: `${syncPercent}%` }}
                />
              </div>

              <div className="flex items-start gap-1.5">
                <span className="text-[11px]">⏳</span>
                <p className="text-[11px] text-indigo-900 dark:text-indigo-300 font-bold leading-relaxed font-sans">
                  {syncProgress}
                </p>
              </div>
            </div>
          )}

          {/* Sync message callback feedback */}
          {sheetsSyncMessage && (
            <div className="space-y-2">
              <div className={`p-3 rounded-lg text-xs font-bold leading-relaxed shadow-3xs border flex items-center justify-between gap-2 transition duration-200 ${
                sheetsSyncMessage.type === 'success' 
                  ? 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-250/50 text-emerald-800 dark:text-emerald-400' 
                  : 'bg-rose-50 dark:bg-rose-950/20 border-rose-250/50 text-rose-800 dark:text-rose-450'
              }`}>
                <span>
                  {sheetsSyncMessage.type === 'success' ? '➔ ✅' : '➔ ⚠️'} {sheetsSyncMessage.text}
                </span>
                <button 
                  type="button" 
                  onClick={() => setSheetsSyncMessage(null)}
                  className="text-[10px] opacity-70 hover:opacity-100 select-none px-1 py-0.5 hover:bg-slate-205/50 rounded cursor-pointer"
                >
                  ✕
                </button>
              </div>

              {/* Detailed Sync Statistics Panel */}
              {sheetsSyncMessage.type === 'success' && sheetsSyncMessage.details && (
                <div className="p-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs space-y-3 shadow-3xs animate-slide-in">
                  <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-1.5">
                    <span className="font-bold text-[11px] text-slate-800 dark:text-slate-200 block uppercase font-sans">
                      📊 Chi tiết kết quả đồng bộ (Chế độ: {sheetsSyncMessage.overwrite ? "Ghi đè" : "Không ghi đè"})
                    </span>
                    <span className="text-[10px] text-slate-500 font-mono">
                      Loại: {sheetsSyncMessage.syncType === 'day' ? 'Hàng ngày' : sheetsSyncMessage.syncType === 'week' ? 'Hàng tuần' : sheetsSyncMessage.syncType === 'month' ? 'Hàng tháng' : sheetsSyncMessage.syncType === 'year' ? 'Cả năm' : 'Toàn bộ'}
                    </span>
                  </div>

                  {/* 1. Single Day Details */}
                  {sheetsSyncMessage.syncType === 'day' && sheetsSyncMessage.details.dayDetails && (
                    <div className="space-y-2">
                      <p className="text-[10.5px] text-slate-650 dark:text-slate-400 font-semibold leading-relaxed">
                        Danh sách dịch vụ kỹ thuật đã được rà soát và đồng bộ ngày này:
                      </p>
                      <div className="max-h-60 overflow-y-auto border border-slate-150 dark:border-slate-800/85 rounded divide-y divide-slate-100 dark:divide-slate-850">
                        {sheetsSyncMessage.details.dayDetails.filter((item: any) => item.status !== 'trong').length === 0 ? (
                          <div className="p-3 text-center text-slate-500">
                            Không có dịch vụ nào có dữ liệu phát sinh để cập nhật.
                          </div>
                        ) : (
                          sheetsSyncMessage.details.dayDetails
                            .filter((item: any) => item.status !== 'trong')
                            .map((item: any, index: number) => (
                              <div key={item.id || index} className="p-2.5 flex flex-col sm:flex-row sm:items-start justify-between gap-2 bg-white dark:bg-slate-950">
                                <div className="space-y-0.5 min-w-0">
                                  <span className="font-bold text-slate-800 dark:text-slate-300 block text-[11px]">{item.name}</span>
                                  <div className="flex flex-wrap gap-x-2 gap-y-0.5 text-[10px] text-slate-500 font-mono">
                                    <span>Clinis App: (BH: {item.appBh}, ND: {item.appNd})</span>
                                    <span className="hidden sm:inline">•</span>
                                    <span>Google Sheet cũ: (BH: {item.sheetBh}, ND: {item.sheetNd})</span>
                                  </div>
                                </div>
                                <div className="flex flex-row sm:flex-col items-center sm:items-end justify-between sm:justify-start gap-1.5 shrink-0">
                                  {item.status === 'dong_bo_moi' && (
                                    <span className="px-1.5 py-0.5 rounded text-[9.5px] bg-emerald-100 dark:bg-emerald-950/50 text-emerald-850 dark:text-emerald-400 font-black font-sans uppercase">
                                      🟢 ĐỒNG BỘ MỚI
                                    </span>
                                  )}
                                  {item.status === 'giu_nguyen' && (
                                    <span className="px-1.5 py-0.5 rounded text-[9.5px] bg-sky-100 dark:bg-sky-950/50 text-sky-850 dark:text-sky-400 font-black font-sans uppercase">
                                      🔵 GIỮ NGUYÊN
                                    </span>
                                  )}
                                  {item.status === 'ghi_de' && (
                                    <span className="px-1.5 py-0.5 rounded text-[9.5px] bg-amber-100 dark:bg-amber-950/50 text-amber-850 dark:text-amber-400 font-black font-sans uppercase">
                                      🟠 ĐH ĐÃ GHI ĐÈ
                                    </span>
                                  )}
                                  <span className="text-[10px] font-bold text-slate-700 dark:text-slate-300 font-mono bg-slate-100 dark:bg-slate-800 px-1 rounded">
                                    Kết quả Sheet: (BH: {item.resolvedBh}, ND: {item.resolvedNd})
                                  </span>
                                </div>
                              </div>
                            ))
                        )}
                      </div>
                    </div>
                  )}

                  {/* 2. Multi-day (Week/Month) Details */}
                  {(sheetsSyncMessage.syncType === 'week' || sheetsSyncMessage.syncType === 'month') && (
                    <div className="space-y-2">
                      <div className="grid grid-cols-2 gap-2 text-center">
                        <div className="p-2 bg-emerald-50 dark:bg-emerald-950/10 border border-emerald-100 dark:border-emerald-950/50 rounded">
                          <span className="text-emerald-800 dark:text-emerald-400 font-black block text-sm">{sheetsSyncMessage.details.syncedDays?.length || 0}</span>
                          <span className="text-[10px] text-slate-500 font-bold">Ngày đã đồng bộ</span>
                        </div>
                        <div className="p-2 bg-amber-50 dark:bg-amber-950/10 border border-amber-100 dark:border-amber-950/50 rounded">
                          <span className="text-amber-800 dark:text-amber-400 font-black block text-sm">{sheetsSyncMessage.details.unsyncedDays?.length || 0}</span>
                          <span className="text-[10px] text-slate-500 font-bold">Ngày bỏ qua/chưa duyệt</span>
                        </div>
                      </div>

                      <div className="max-h-52 overflow-y-auto border border-slate-150 dark:border-slate-800/85 rounded divide-y divide-slate-100 dark:divide-slate-850 text-[11px] bg-white dark:bg-slate-950">
                        {sheetsSyncMessage.details.syncedDays?.map((day: any) => (
                          <div key={day} className="p-2 flex items-center justify-between gap-1.5">
                            <span className="font-bold text-slate-700 dark:text-slate-300 font-mono">{day}</span>
                            <span className="px-1.5 py-0.5 rounded text-[9.5px] bg-emerald-50 text-emerald-750 dark:bg-emerald-950/30 dark:text-emerald-400 font-bold">
                              ✓ Đã đồng bộ thành công
                            </span>
                          </div>
                        ))}
                        {sheetsSyncMessage.details.unsyncedDays?.map((item: any) => (
                          <div key={item.date} className="p-2 flex items-start justify-between gap-1.5">
                            <span className="font-bold text-slate-500 font-mono">{item.date}</span>
                            <span className="text-amber-700 dark:text-amber-450 text-[10px] text-right font-medium">
                              ⚠️ Bỏ qua ({item.reason})
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* 3. Large Sync Details (Year/All) */}
                  {(sheetsSyncMessage.syncType === 'year' || sheetsSyncMessage.syncType === 'all') && sheetsSyncMessage.details.largeSync && (
                    <div className="space-y-2">
                      <div className="grid grid-cols-2 gap-2 text-center">
                        <div className="p-2 bg-emerald-50 dark:bg-emerald-950/10 border border-emerald-100 dark:border-emerald-950/50 rounded">
                          <span className="text-emerald-800 dark:text-emerald-400 font-black block text-sm">{sheetsSyncMessage.details.largeSync.syncedCount}</span>
                          <span className="text-[10px] text-slate-500 font-bold">Số ngày đã đồng bộ</span>
                        </div>
                        <div className="p-2 bg-rose-50 dark:bg-rose-950/10 border border-rose-100 dark:border-rose-950/50 rounded">
                          <span className="text-rose-800 dark:text-rose-450 font-black block text-sm">{sheetsSyncMessage.details.largeSync.unsyncedCount}</span>
                          <span className="text-[10px] text-slate-500 font-bold">Số ngày chưa đồng bộ</span>
                        </div>
                      </div>

                      <div className="p-2 bg-slate-100 dark:bg-slate-850 rounded text-[10.5px] text-slate-650 dark:text-slate-400 space-y-1">
                        <p className="font-bold text-slate-700 dark:text-slate-300">Lý do số ngày chưa đồng bộ:</p>
                        {sheetsSyncMessage.details.largeSync.reasons.map((r: any, i: number) => (
                          <div key={i} className="flex justify-between">
                            <span>• {r.reason}:</span>
                            <span className="font-bold font-mono">{r.count} ngày</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* 4. Pulled Dates Details (Pull mode) */}
                  {sheetsSyncMessage.details && sheetsSyncMessage.details.pulledDates && sheetsSyncMessage.details.pulledDates.length > 0 && (
                    <div className="space-y-2 border-t border-slate-150 dark:border-slate-800 pt-2 text-left">
                      <p className="text-[11px] text-slate-650 dark:text-slate-400 font-bold leading-relaxed flex items-center gap-1.5">
                        <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                        Các ngày có số liệu đã tải về (Bấm chọn ngày để xem chi tiết):
                      </p>
                      <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto p-1.5 bg-white dark:bg-slate-950 border border-slate-150 dark:border-slate-800/85 rounded-lg shadow-inner">
                        {sheetsSyncMessage.details.pulledDates.map((dateStr: string) => {
                          const formattedDate = dateStr.split('-').reverse().join('/');
                          const isCurrentlySelected = syncSelectedDate === dateStr;
                          return (
                            <button
                              key={dateStr}
                              type="button"
                              onClick={() => {
                                if (setActiveDate) {
                                  setActiveDate(dateStr);
                                }
                                setSyncSelectedDate(dateStr);
                              }}
                              className={`px-2.5 py-1 text-[11px] font-mono font-bold rounded-md border transition cursor-pointer select-none ${
                                isCurrentlySelected
                                  ? "bg-emerald-600 border-emerald-600 text-white shadow-3xs"
                                  : "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-100 dark:border-emerald-900/30 hover:bg-emerald-100 dark:hover:bg-emerald-900/50"
                              }`}
                            >
                              {formattedDate} {isCurrentlySelected && "👁️"}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
