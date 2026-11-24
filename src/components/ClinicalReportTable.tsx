import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { DailyReport, ReportItem, User, CategoryKey } from '../types';
import { CATEGORIES, USERS } from '../data';
import { Save, CheckCircle, FilePenLine, Lock, ShieldAlert, Calendar, Eye, Database, Printer, FileDown, UploadCloud, DownloadCloud, RefreshCw, Settings, ChevronLeft, ChevronRight, ChevronDown, Trash2 } from 'lucide-react';
import { formatDateToDDMMYYYY, shiftDateString } from '../utils/date';
import { getUserDepartmentCategory, resolveDepartmentHeadByCategory } from '../utils/department';
import * as XLSX from 'xlsx';
import { useGoogleSheetsSync } from '../hooks/useGoogleSheetsSync';
import { GoogleSheetsSyncModal } from './clinical-report/GoogleSheetsSyncModal';

interface ClinicalReportTableProps {
  reports: DailyReport[];
  activeDate: string;
  setActiveDate: (date: string) => void;
  currentUser: User;
  initialDepartmentCategory?: CategoryKey | 'all';
  onSaveReport: (report: DailyReport) => Promise<void>;
  onApproveReport: (date: string) => Promise<void>;
  onBulkSaveReports?: (imported: DailyReport[]) => Promise<void>;
  procedures: Omit<ReportItem, 'bh' | 'nd'>[];
  onRefreshData?: () => Promise<void>;
  onDeleteReport?: (date: string) => Promise<void>;
  systemSettings?: any;
  onEditingChange?: (isEditing: boolean) => void;
  departments?: any[];
  users?: User[];
}

export default function ClinicalReportTable({
  reports,
  activeDate,
  setActiveDate,
  currentUser,
  initialDepartmentCategory,
  onSaveReport,
  onApproveReport,
  onBulkSaveReports,
  procedures,
  onRefreshData,
  onDeleteReport,
  systemSettings,
  onEditingChange,
  departments = [],
  users = USERS
}: ClinicalReportTableProps) {
  // Find or initialize report for the active date
  const [currentReport, setCurrentReport] = useState<DailyReport | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [hasUnsavedEdits, setHasUnsavedEdits] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [prevActiveDate, setPrevActiveDate] = useState(activeDate);
  const actorDisplayName = currentUser.name?.trim() || currentUser.departmentName;

  useEffect(() => {
    onEditingChange?.(isEditing);
  }, [isEditing, onEditingChange]);

  useEffect(() => {
    return () => onEditingChange?.(false);
  }, [onEditingChange]);

  // Google Sheets integration state and logic via custom hook
  const sheetsSync = useGoogleSheetsSync(systemSettings, currentUser, activeDate, onRefreshData);
  const {
    googleAccessToken,
    setGoogleAccessToken,
    googleSpreadsheetUrl,
    setGoogleSpreadsheetUrl,
    isGoogleSyncModalOpen,
    setIsGoogleSyncModalOpen,
    sheetsSyncMessage,
    setSheetsSyncMessage,
    isSyncingSheets,
    isPullingSheets,
    syncSelectedDate,
    setSyncSelectedDate,
    confirmSheetSync,
    setConfirmSheetSync,
    confirmSheetPull,
    setConfirmSheetPull,
    isGoogleConnected,
    canPushToSheets,
    hasAutoRefresh,
    hasApiKey,
    hasAppsScriptWebhook,
    handleOAuthConnect,
    handleSyncToSheets,
    proceedSyncToSheets,
    handlePullFromSheets,
    proceedPullFromSheets,
    syncProgress,
    syncPercent,
    syncJobStatus
  } = sheetsSync;

  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [isDeletingReport, setIsDeletingReport] = useState(false);
  const [isSaveConfirmOpen, setIsSaveConfirmOpen] = useState(false);
  const [syncWithGoogleOnSave, setSyncWithGoogleOnSave] = useState(true);
  const [showSyncResultToast, setShowSyncResultToast] = useState(false);

  useEffect(() => {
    if (isGoogleSyncModalOpen) {
      setShowSyncResultToast(false);
    }
  }, [isGoogleSyncModalOpen]);

  useEffect(() => {
    if (!showSyncResultToast || !sheetsSyncMessage || sheetsSyncMessage.type !== 'success') return;
    const timer = window.setTimeout(() => {
      setShowSyncResultToast(false);
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [showSyncResultToast, sheetsSyncMessage]);

  useEffect(() => {
    // Check if we have been instructed to open sheets modal
    const shouldOpen = localStorage.getItem('oauth_open_sheets_modal') === 'true';
    if (shouldOpen) {
      localStorage.removeItem('oauth_open_sheets_modal');
      setIsGoogleSyncModalOpen(true);
      
      const reportSuccess = localStorage.getItem('oauth_report_success') === 'true';
      if (reportSuccess) {
        localStorage.removeItem('oauth_report_success');
        setSheetsSyncMessage({ type: 'success', text: 'Kết nối tài khoản Google thành công! Bạn có thể thực hiện đồng bộ ngay.' });
      }
    }
  }, [setIsGoogleSyncModalOpen, setSheetsSyncMessage]);

  const [draftSavedCheckpoint, setDraftSavedCheckpoint] = useState<ReportItem[] | null>(null);
  const [isDraftSavingActive, setIsDraftSavingActive] = useState(false);

  const handleDraftCheckpointClick = async () => {
    if (!currentReport || isSaving) return;
    
    setIsSaving(true);
    try {
      if (!isDraftSavingActive) {
        // 1. Save checkpoint and auto-save current edited items
        const checkpointItems = JSON.parse(JSON.stringify(currentReport.items));
        setDraftSavedCheckpoint(checkpointItems);
        
        const reportToSave = {
          ...currentReport,
          submittedBy: actorDisplayName,
          status: 'draft' as any,
        };
        await onSaveReport(reportToSave);
        setIsDraftSavingActive(true);
        setHasUnsavedEdits(false);
      } else {
        // 2. Revert to checkpoint, save reverted data, and clear checkpoint
        if (draftSavedCheckpoint) {
          const revertedItems = JSON.parse(JSON.stringify(draftSavedCheckpoint));
          const revertedReport = {
            ...currentReport,
            items: revertedItems,
            submittedBy: actorDisplayName,
            status: 'draft' as any,
          };
          
          // First update local state
          setCurrentReport(revertedReport);
          
          // Save reverted data to backend
          await onSaveReport(revertedReport);
        }
        setIsDraftSavingActive(false);
        setDraftSavedCheckpoint(null);
        setHasUnsavedEdits(false);
      }
    } catch (err) {
      console.error("Lỗi xử lý nháp:", err);
    } finally {
      setIsSaving(false);
    }
  };

  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isExcelImportModalOpen, setIsExcelImportModalOpen] = useState(false);
  const [importMonth, setImportMonth] = useState(() => activeDate.substring(0, 7));
  
  // Excel import helper states
  const [importLogs, setImportLogs] = useState<string[]>([]);
  const [importError, setImportError] = useState<string | null>(null);
  const [parsedReports, setParsedReports] = useState<DailyReport[]>([]);
  const [isImportingProgress, setIsImportingProgress] = useState(false);
  const [overwriteWarningDates, setOverwriteWarningDates] = useState<string[] | null>(null);
  const [exportStartDate, setExportStartDate] = useState(() => {
    const d = new Date(activeDate);
    if (isNaN(d.getTime())) return '2026-03-01';
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    return `${yyyy}-${mm}-01`;
  });
  const [exportEndDate, setExportEndDate] = useState(activeDate);

  const previewItems = (() => {
    const filtered = reports.filter(r => r.date >= exportStartDate && r.date <= exportEndDate);
    const sums: { [id: string]: { bh: number; nd: number } } = {};
    procedures.forEach(t => {
      sums[t.id] = { bh: 0, nd: 0 };
    });
    filtered.forEach(r => {
      r.items.forEach(item => {
        if (sums[item.id]) {
          sums[item.id].bh += (item.bh || 0);
          sums[item.id].nd += (item.nd || 0);
        }
      });
    });
    return procedures.map(it => ({
      ...it,
      bh: sums[it.id]?.bh || 0,
      nd: sums[it.id]?.nd || 0,
    }));
  })();

  const handleExportCSV = () => {
    let csvContent = '\uFEFF'; 
    csvContent += 'BÁO CÁO TỔNG HỢP CHỈ TIÊU KỸ THUẬT Y KHOA\n';
    csvContent += `Khoa Cận Lâm Sàng - Bệnh Viện Đa Khoa Executive\n`;
    csvContent += `Khoảng thời gian: ${formatDateToDDMMYYYY(exportStartDate)} đến ${formatDateToDDMMYYYY(exportEndDate)}\n\n`;
    csvContent += 'PHÒNG BAN/CHUYÊN KHOA,CHỈ TIÊU KỸ THUẬT,BẢO HIỂM (BH),NGOÀI DỊCH VỤ (ND),TỔNG CỘNG\n';
    let grandBh = 0;
    let grandNd = 0;
    
    CATEGORIES.forEach(category => {
      const catItems = previewItems.filter(it => it.category === category.key);
      let catBh = 0;
      let catNd = 0;
      catItems.forEach(it => {
        const total = it.bh + it.nd;
        catBh += it.bh;
        catNd += it.nd;
        const escapedName = it.name.replace(/"/g, '""');
        csvContent += `"${category.name}","${escapedName}",${it.bh},${it.nd},${total}\n`;
      });
      grandBh += catBh;
      grandNd += catNd;
      csvContent += `"${category.name} (TỔNG)","TỔNG PHÒNG BAN",${catBh},${catNd},${catBh + catNd}\n`;
    });
    csvContent += `"TỔNG CỘNG TOÀN KHOA","TỔNG CỘNG",${grandBh},${grandNd},${grandBh + grandNd}\n`;
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Bao_cao_giao_ban_tong_hop_${exportStartDate}_den_${exportEndDate}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const getUserCategory = (user: typeof currentUser): CategoryKey | null => {
    return getUserDepartmentCategory(user);
  };

  const [selectedCategory, setSelectedCategory] = useState<CategoryKey | 'all'>(() => {
    if (initialDepartmentCategory) {
      return initialDepartmentCategory;
    }
    const userCat = getUserCategory(currentUser);
    if (userCat) {
      return userCat;
    }
    return 'all';
  });

  // Keep selected tab in sync if user or logged-in department changes
  useEffect(() => {
    if (initialDepartmentCategory) {
      setSelectedCategory(initialDepartmentCategory);
      return;
    }
    const userCat = getUserCategory(currentUser);
    if (userCat) {
      setSelectedCategory(userCat);
    } else {
      setSelectedCategory('all');
    }
  }, [currentUser.id, currentUser.role, currentUser.departmentName, initialDepartmentCategory]);

  useEffect(() => {
    const dateSwitched = activeDate !== prevActiveDate;
    if (dateSwitched) {
      setPrevActiveDate(activeDate);
      setIsEditing(false);
      setHasUnsavedEdits(false);
      setIsSaveConfirmOpen(false);
      setIsDraftSavingActive(false);
      setDraftSavedCheckpoint(null);
    }

    if ((!isEditing && !hasUnsavedEdits) || dateSwitched) {
      const existingReport = reports.find(r => r.date === activeDate);
      if (existingReport) {
        // Create a deep copy and merge with active procedures to reflect additions/deletions seamlessly
        const mergedItems = procedures.map(p => {
          const found = existingReport.items.find(item => item.id === p.id);
          return {
            ...p,
            bh: found ? found.bh || 0 : 0,
            nd: found ? found.nd || 0 : 0,
          };
        });
        setCurrentReport({
          ...existingReport,
          items: mergedItems
        });
      } else {
        // Create empty report template
        setCurrentReport({
          date: activeDate,
          status: 'draft',
          submittedBy: actorDisplayName,
          submittedAt: '',
          items: procedures.map(p => ({ ...p, bh: 0, nd: 0 }))
        });
      }
    }
  }, [activeDate, reports, currentUser, isEditing, hasUnsavedEdits, prevActiveDate, procedures]);

  const savedReportForActiveDate = useMemo(
    () => reports.find(r => r.date === activeDate),
    [reports, activeDate]
  );

  const hasSavedDataForCategory = (category: CategoryKey): boolean => {
    if (!savedReportForActiveDate) return false;
    return savedReportForActiveDate.items.some(
      it => it.category === category && ((Number(it.bh) || 0) + (Number(it.nd) || 0) > 0)
    );
  };

  const hasExistingDataForDate = useMemo(() => {
    if (!savedReportForActiveDate) return false;
    return (
      savedReportForActiveDate.status === 'approved' ||
      savedReportForActiveDate.status === 'submitted' ||
      savedReportForActiveDate.items.some(it => (Number(it.bh) || 0) + (Number(it.nd) || 0) > 0)
    );
  }, [savedReportForActiveDate]);

  const canUserEditReport =
    currentUser.role === 'admin' ||
    currentUser.role === 'truongKhoa' ||
    getUserCategory(currentUser) !== null;

  const filteredCategories = selectedCategory === 'all'
    ? CATEGORIES
    : CATEGORIES.filter(c => c.key === selectedCategory);

  const changedReportItems = useMemo(() => {
    if (!currentReport || !savedReportForActiveDate) return [];
    return currentReport.items
      .map(item => {
        const oldItem = savedReportForActiveDate.items.find(it => it.id === item.id);
        const oldBh = Number(oldItem?.bh) || 0;
        const oldNd = Number(oldItem?.nd) || 0;
        const newBh = Number(item.bh) || 0;
        const newNd = Number(item.nd) || 0;
        if (oldBh === newBh && oldNd === newNd) return null;
        return {
          id: item.id,
          name: item.name,
          category: item.category,
          oldBh,
          oldNd,
          newBh,
          newNd,
        };
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
  }, [currentReport, savedReportForActiveDate]);

  if (!currentReport) return null;

  // Key stats calculations
  const calculateCategoryTotals = (category: CategoryKey) => {
    let bhSum = 0;
    let ndSum = 0;
    currentReport.items.forEach(item => {
      if (item.category === category) {
        bhSum += Number(item.bh) || 0;
        ndSum += Number(item.nd) || 0;
      }
    });
    return { bh: bhSum, nd: ndSum, total: bhSum + ndSum };
  };

  const calculateGrandTotals = () => {
    let bhSum = 0;
    let ndSum = 0;
    currentReport.items.forEach(item => {
      bhSum += Number(item.bh) || 0;
      ndSum += Number(item.nd) || 0;
    });
    return { bh: bhSum, nd: ndSum, total: bhSum + ndSum };
  };

  // Check if current user has edit permission for a category
  const hasPermissionForCategory = (category: CategoryKey) => {
    if (currentUser.role === 'admin' || currentUser.role === 'truongKhoa') return true;
    const userCat = getUserCategory(currentUser);
    return userCat === category;
  };

  const hasDirectlyEditableVisibleCategory = filteredCategories.some(
    c => hasPermissionForCategory(c.key) && !hasSavedDataForCategory(c.key)
  );
  const hasSavedVisibleCategory = filteredCategories.some(
    c => hasPermissionForCategory(c.key) && hasSavedDataForCategory(c.key)
  );

  const handleDiscardEdits = () => {
    setIsEditing(false);
    setHasUnsavedEdits(false);
    setIsSaveConfirmOpen(false);
    setIsDraftSavingActive(false);
    setDraftSavedCheckpoint(null);
  };

  // Handles input revisions
  const handleInputChange = (itemId: string, type: 'bh' | 'nd', val: string) => {
    if (!currentReport) return;
    const numericValue = val === '' ? 0 : Math.max(0, parseInt(val, 10));
    
    const updatedItems = currentReport.items.map(item => {
      if (item.id === itemId) {
        return {
          ...item,
          [type]: numericValue
        };
      }
      return item;
    });

    setHasUnsavedEdits(true);
    setCurrentReport({
      ...currentReport,
      items: updatedItems
    });
  };

  // Allows pressing Enter to move down to the input directly below in the same column (Shift+Enter moves up)
  const handleInputEnterNavigation = (
    e: React.KeyboardEvent<HTMLInputElement>,
    view: 'mobile' | 'desktop',
    col: 'bh' | 'nd'
  ) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const currentInput = e.currentTarget;
    const inputs = Array.from(
      document.querySelectorAll<HTMLInputElement>(
        `input[data-grid-view="${view}"][data-grid-col="${col}"]`
      )
    ).filter((el) => !el.disabled && el.offsetParent !== null);

    const currentIndex = inputs.indexOf(currentInput);
    if (currentIndex === -1) return;

    const targetIndex = e.shiftKey ? currentIndex - 1 : currentIndex + 1;
    if (targetIndex >= 0 && targetIndex < inputs.length) {
      const targetInput = inputs[targetIndex];
      targetInput.focus();
      targetInput.select();
    } else if (!e.shiftKey) {
      currentInput.blur();
    }
  };

  // Triggers save (and optionally syncs that day's data to Google Sheets)
  const handleSave = async (shouldSyncToGoogle?: boolean) => {
    if (!currentReport) return;
    setIsSaving(true);
    try {
      const reportToSave = {
        ...currentReport,
        submittedBy: actorDisplayName,
        status: (currentUser.role === 'admin' || currentUser.role === 'truongKhoa') ? 'approved' : 'submitted' as any,
        approvedBy: (currentUser.role === 'admin' || currentUser.role === 'truongKhoa') ? actorDisplayName : undefined
      };
      await onSaveReport(reportToSave);
      setIsSaveConfirmOpen(false);
      setIsEditing(false);
      setHasUnsavedEdits(false);

      const willSyncToGoogle = shouldSyncToGoogle ?? (canPushToSheets && syncWithGoogleOnSave);
      if (willSyncToGoogle && canPushToSheets) {
        setShowSyncResultToast(false);
        void proceedSyncToSheets('day', true, reportToSave.date).finally(() => {
          setShowSyncResultToast(true);
        });
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleRequestSave = () => {
    if (!currentReport) return;
    const modifiedSavedCategory = changedReportItems.some(it => hasSavedDataForCategory(it.category));
    if (modifiedSavedCategory || (isEditing && hasSavedVisibleCategory)) {
      setIsSaveConfirmOpen(true);
    } else {
      void handleSave(canPushToSheets && syncWithGoogleOnSave);
    }
  };

  const handleApprove = async () => {
    setIsSaving(true);
    try {
      await onApproveReport(currentReport.date);
    } catch (err) {
      console.error(err);
    } finally {
      setIsSaving(false);
    }
  };

  // Handle Excel Import File and parsing
  const handleExcelImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImportError(null);
    setImportLogs([]);
    setParsedReports([]);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstream = evt.target?.result;
        const wb = XLSX.read(bstream, { type: 'binary', cellDates: true });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const data = XLSX.utils.sheet_to_json<any>(ws, { header: 1 });

        if (data.length < 2) {
          throw new Error('File excel trống hoặc không chứa tiêu đề và dữ liệu hợp lệ.');
        }

        const logs: string[] = [];
        const [importYear, importMonthNum] = importMonth.split('-').map(Number);
        
        // Let's analyze if this is the Grid template or the Row-by-row template
        // Search for a row containing multiple "BH", "ND" column pairs
        let subHeaderRowIdx = -1;
        let firstBhColIdx = -1;

        for (let r = 0; r < Math.min(10, data.length); r++) {
          const row = data[r];
          if (!row) continue;
          
          let pairs = 0;
          let firstIdx = -1;
          for (let c = 0; c < row.length - 1; c++) {
            const val1 = String(row[c] || '').trim().toLowerCase();
            const val2 = String(row[c+1] || '').trim().toLowerCase();
            if (val1 === 'bh' && val2 === 'nd') {
              pairs++;
              if (firstIdx === -1) {
                firstIdx = c;
              }
            }
          }
          if (pairs >= 1 && firstIdx !== -1) {
            const hasGridKeywords = row.some((cell, idx) => {
              if (idx >= firstIdx) return false;
              const s = String(cell || '').trim().toLowerCase();
              return s.includes('phân loại') || s.includes('chỉ tiêu') || s.includes('kỹ thuật');
            });
            
            if (pairs > 1 || hasGridKeywords) {
              subHeaderRowIdx = r;
              firstBhColIdx = firstIdx;
              break;
            }
          }
        }

        const reportsByDate: { [date: string]: { [itemId: string]: { bh: number; nd: number } } } = {};

        if (subHeaderRowIdx !== -1 && firstBhColIdx !== -1) {
          // --- GRID TEMPLATE MODE ---
          logs.push(`📊 Phát hiện biểu mẫu Excel dạng lưới tháng ${importMonthNum}/${importYear} giống ảnh mẫu:`);
          logs.push(`- Dòng tiêu đề phụ (BH/ND): Dòng ${subHeaderRowIdx + 1}`);
          logs.push(`- Cột bắt đầu dữ liệu ngày: Cột ${firstBhColIdx + 1}`);

          const nameColIdx = Math.max(0, firstBhColIdx - 1);
          logs.push(`- Cột Tên kỹ thuật: Cột ${nameColIdx + 1}`);

          // Step 1: Detect which days are explicitly specified in the column headers
          const daysInColumns: { [col: number]: number } = {};
          const dayHeaderRow = subHeaderRowIdx > 0 ? data[subHeaderRowIdx - 1] : null;
          const rowLength = data[subHeaderRowIdx].length;

          for (let col = firstBhColIdx; col < rowLength - 1; col += 2) {
            let dayNum = -1;
            if (dayHeaderRow) {
              let rawDayVal = dayHeaderRow[col];
              if (rawDayVal === undefined || rawDayVal === null || String(rawDayVal).trim() === '') {
                rawDayVal = dayHeaderRow[col + 1];
              }

              if (rawDayVal !== undefined && rawDayVal !== null && rawDayVal !== '') {
                const parsedDay = parseInt(String(rawDayVal).replace(/[^\d]/g, ''), 10);
                if (!isNaN(parsedDay) && parsedDay >= 1 && parsedDay <= 31) {
                  dayNum = parsedDay;
                }
              }
            }

            if (dayNum !== -1) {
              daysInColumns[col] = dayNum;
            }
          }

          // Fallback if no day headers are found (unlikely, but safe)
          if (Object.keys(daysInColumns).length === 0) {
            for (let col = firstBhColIdx; col < rowLength - 1; col += 2) {
              const colPairIndex = (col - firstBhColIdx) / 2;
              daysInColumns[col] = colPairIndex + 1;
            }
          }

          const detectedDaysList = Object.values(daysInColumns).sort((a, b) => a - b);
          logs.push(`- Nhận diện được ${detectedDaysList.length} ngày cần nhập dữ liệu: ${detectedDaysList.join(', ')}`);

          // Step 2: Pre-initialize reportsByDate for all identified days in columns (to 0 for all procedures)
          // This ensures that the days listed in Excel are fully updated, and other days are untouched.
          Object.values(daysInColumns).forEach(dayNum => {
            const dateStr = `${importYear}-${String(importMonthNum).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
            reportsByDate[dateStr] = {};
            procedures.forEach(p => {
              reportsByDate[dateStr][p.id] = { bh: 0, nd: 0 };
            });
          });

          // Step 3: Populate values from each row
          for (let rowIdx = subHeaderRowIdx + 1; rowIdx < data.length; rowIdx++) {
            const row = data[rowIdx];
            if (!row || row.length === 0) continue;

            const rawItem = String(row[nameColIdx] || '').trim();
            if (!rawItem) continue;

            // Skip total rows to avoid double counting or warnings!
            const rawItemLower = rawItem.toLowerCase();
            if (rawItemLower.includes('tổng số') || rawItemLower.includes('tổng cộng') || rawItemLower.includes('subtotal') || rawItemLower.includes('total')) {
              continue; // Ignore summary/total rows
            }

            // Fuzzy search technical procedure
            const matchedItem = procedures.find(t => 
              t.id.toLowerCase() === rawItemLower || 
              t.name.toLowerCase() === rawItemLower ||
              t.name.toLowerCase().includes(rawItemLower) ||
              rawItemLower.includes(t.name.toLowerCase())
            );

            if (!matchedItem) {
              logs.push(`⚠️ Dòng ${rowIdx + 1}: Diễn giải "${rawItem}" không tìm được danh mục kỹ thuật khớp. Bỏ qua.`);
              continue;
            }

            // Loop through day columns
            for (let col = firstBhColIdx; col < row.length - 1; col += 2) {
              const dayNum = daysInColumns[col];
              if (!dayNum) continue; // Skip column if no valid day detected

              const maxDays = new Date(importYear, importMonthNum, 0).getDate();
              if (dayNum < 1 || dayNum > maxDays) continue;

              const dateStr = `${importYear}-${String(importMonthNum).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;

              const rawBh = parseInt(String(row[col] || '0').replace(/[^\d\-]/g, ''), 10);
              const rawNd = parseInt(String(row[col + 1] || '0').replace(/[^\d\-]/g, ''), 10);
              const bh = isNaN(rawBh) ? 0 : Math.max(0, rawBh);
              const nd = isNaN(rawNd) ? 0 : Math.max(0, rawNd);

              if (reportsByDate[dateStr] && reportsByDate[dateStr][matchedItem.id]) {
                reportsByDate[dateStr][matchedItem.id] = { bh, nd };
              }
            }
          }
        } else {
          // --- ROW BY ROW TEMPLATE MODE ---
          logs.push(`📝 Phát hiện biểu mẫu Excel dạng dòng kê khai (Ngày, Kỹ thuật, BH, ND):`);
          
          // Identify headers
          const headers = data[0].map((h: any) => String(h || '').trim().toLowerCase());
          
          let dateColIdx = headers.findIndex((h: string) => {
            const clean = h.toLowerCase().trim();
            return clean === 'ngày' || clean === 'ngay' || clean === 'date' || clean === 'ngày báo cáo' || clean === 'ngay bao cao';
          });
          let itemColIdx = headers.findIndex((h: string) => {
            const clean = h.toLowerCase().trim();
            return clean === 'chỉ tiêu' || clean === 'chi tieu' || clean === 'tên kỹ thuật' || clean === 'ten ky thuat' || clean === 'tên' || clean === 'ten' || clean === 'mã' || clean === 'ma' || clean === 'procedure' || clean === 'name' || clean === 'id';
          });
          let bhColIdx = headers.findIndex((h: string) => h === 'bh' || h.includes('bảo hiểm') || h.includes('bao hiem'));
          let ndColIdx = headers.findIndex((h: string) => h === 'nd' || h.includes('dịch vụ') || h.includes('dich vu') || h.includes('ngoài dịch vụ') || h.includes('nhân dân') || h.includes('ngoai dich vu'));

          if (dateColIdx === -1) dateColIdx = 0;
          if (itemColIdx === -1) itemColIdx = 1;
          if (bhColIdx === -1) bhColIdx = 2;
          if (ndColIdx === -1) ndColIdx = 3;

          logs.push(`- Cột Ngày: Cột ${dateColIdx + 1} ("${data[0][dateColIdx] || 'N/A'}")`);
          logs.push(`- Cột Kỹ thuật: Cột ${itemColIdx + 1} ("${data[0][itemColIdx] || 'N/A'}")`);
          logs.push(`- Cột BH: Cột ${bhColIdx + 1} ("${data[0][bhColIdx] || 'N/A'}")`);
          logs.push(`- Cột ND: Cột ${ndColIdx + 1} ("${data[0][ndColIdx] || 'N/A'}")`);

          for (let rowIdx = 1; rowIdx < data.length; rowIdx++) {
            const row = data[rowIdx];
            if (!row || row.length === 0) continue;

            let rawDate = row[dateColIdx];
            if (rawDate === undefined || rawDate === null || rawDate === '') continue;

            let dateStr = '';
            if (rawDate instanceof Date) {
              const yyyy = rawDate.getFullYear();
              const mm = String(rawDate.getMonth() + 1).padStart(2, '0');
              const dd = String(rawDate.getDate()).padStart(2, '0');
              dateStr = `${yyyy}-${mm}-${dd}`;
            } else {
              const rawStr = String(rawDate).trim();
              if (!rawStr) continue;

              if (/^\d{4}-\d{2}-\d{2}/.test(rawStr)) {
                dateStr = rawStr.split(' ')[0];
              } else if (/^\d{1,2}[\/\-]\d{1,2}[\/\-]\d{4}/.test(rawStr)) {
                const parts = rawStr.split(/[\/\-]/);
                const dd = parts[0].padStart(2, '0');
                const mm = parts[1].padStart(2, '0');
                const yyyy = parts[2].substring(0, 4);
                dateStr = `${yyyy}-${mm}-${dd}`;
              } else {
                const dParsed = new Date(rawStr);
                if (!isNaN(dParsed.getTime())) {
                  const yyyy = dParsed.getFullYear();
                  const mm = String(dParsed.getMonth() + 1).padStart(2, '0');
                  const dd = String(dParsed.getDate()).padStart(2, '0');
                  dateStr = `${yyyy}-${mm}-${dd}`;
                } else {
                  logs.push(`⚠️ Không xử lý được định dạng ngày tại dòng ${rowIdx + 1}: "${rawStr}". Bỏ qua.`);
                  continue;
                }
              }
            }

            const rawItem = String(row[itemColIdx] || '').trim();
            if (!rawItem) continue;

            const matchedItem = procedures.find(t => 
              t.id.toLowerCase() === rawItem.toLowerCase() || 
              t.name.toLowerCase() === rawItem.toLowerCase() ||
              t.name.toLowerCase().includes(rawItem.toLowerCase()) ||
              rawItem.toLowerCase().includes(t.name.toLowerCase())
            );

            if (!matchedItem) {
              logs.push(`⚠️ Dòng ${rowIdx + 1}: Diễn giải "${rawItem}" không tìm được danh mục kỹ thuật khớp.`);
              continue;
            }

            const rawBh = parseInt(String(row[bhColIdx] || '0').replace(/[^\d\-]/g, ''), 10);
            const rawNd = parseInt(String(row[ndColIdx] || '0').replace(/[^\d\-]/g, ''), 10);
            const bh = isNaN(rawBh) ? 0 : Math.max(0, rawBh);
            const nd = isNaN(rawNd) ? 0 : Math.max(0, rawNd);

            if (!reportsByDate[dateStr]) {
              reportsByDate[dateStr] = {};
            }

            if (!reportsByDate[dateStr][matchedItem.id]) {
              reportsByDate[dateStr][matchedItem.id] = { bh: 0, nd: 0 };
            }

            reportsByDate[dateStr][matchedItem.id].bh += bh;
            reportsByDate[dateStr][matchedItem.id].nd += nd;
          }
        }

        const finalReports: DailyReport[] = Object.keys(reportsByDate).map(d => {
          const itemValues = reportsByDate[d];
          const itemsList: ReportItem[] = procedures.map(t => {
            const vals = itemValues[t.id] || { bh: 0, nd: 0 };
            return {
              id: t.id,
              name: t.name,
              category: t.category as any,
              bh: vals.bh,
              nd: vals.nd
            };
          });

          return {
            date: d,
            status: 'approved',
            submittedBy: actorDisplayName,
            submittedAt: new Date().toISOString(),
            approvedBy: actorDisplayName,
            items: itemsList
          };
        });

        if (finalReports.length === 0) {
          throw new Error('Không phân tích được bất kỳ dòng dữ liệu hợp lệ nào.');
        }

        logs.push(`✅ Phân tích thành công! Phát hiện số liệu của ${finalReports.length} ngày giao ban:`);
        finalReports.sort((a,b) => a.date.localeCompare(b.date)).forEach(r => {
          const totalBh = r.items.reduce((s,i) => s + i.bh, 0);
          const totalNd = r.items.reduce((s,i) => s + i.nd, 0);
          logs.push(`  • Ngày ${formatDateToDDMMYYYY(r.date)}: ${totalBh} BH, ${totalNd} ND (Tổng cộng ${totalBh + totalNd} ca)`);
        });

        setParsedReports(finalReports);
        setImportLogs(logs);
      } catch (err: any) {
        setImportError(err.message || 'Lỗi đọc tệp tin.');
        setImportLogs(prev => [...prev, `❌ Thất bại: ${err.message || 'Định dạng tệp hỏng'}`]);
      }
    };

    reader.readAsBinaryString(file);
  };

  const handleDownloadExcelTemplate = () => {
    const categoryNames: { [key: string]: string } = {
      sieuAm: "Siêu Âm",
      noiSoi: "Nội Soi",
      xQuang: "X quang",
      dienTimLHN: "Điện tim & LHN",
      xetNghiem: "Xét nghiệm"
    };

    const wsData: any[][] = [];
    
    // Row 0: Info row
    wsData.push([
      "Tháng báo cáo (YYYY-MM):", 
      importMonth, 
      "Lưu ý: Không đổi cấu trúc cột. Nhập số lượng ca Bảo hiểm (BH) & Dịch vụ (ND) cho từng ngày từ 1 đến 31."
    ]);

    // Row 1: Day Headers
    const r2: any[] = ["Phân loại", "Chỉ tiêu kỹ thuật / Ngày"];
    // Row 2: Sub-headers (BH/ND)
    const r3: any[] = ["", ""];

    for (let d = 1; d <= 31; d++) {
      r2.push(d, "");
      r3.push("BH", "ND");
    }

    wsData.push(r2);
    wsData.push(r3);

    // Group procedures by category
    const categories = Array.from(new Set(procedures.map(p => p.category)));
    
    categories.forEach(cat => {
      const catProcs = procedures.filter(p => p.category === cat);
      const catName = categoryNames[cat] || cat;
      
      catProcs.forEach((proc, idx) => {
        const row: any[] = [idx === 0 ? catName : "", proc.name];
        // 31 days * 2 columns = 62 value cells
        for (let col = 0; col < 62; col++) {
          row.push(0); // Default to 0
        }
        wsData.push(row);
      });

      // Subtotal "Tổng số" row for this category
      const totalRow = ["", `Tổng số ${catName}`];
      for (let col = 0; col < 62; col++) {
        totalRow.push("");
      }
      wsData.push(totalRow);
    });

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(wsData);

    // Merging cells
    const merges = [
      // Merge Row 1 & Row 2 for "Phân loại" (Column A)
      { s: { r: 1, c: 0 }, e: { r: 2, c: 0 } },
      // Merge Row 1 & Row 2 for "Chỉ tiêu kỹ thuật / Ngày" (Column B)
      { s: { r: 1, c: 1 }, e: { r: 2, c: 1 } },
    ];

    // Merge day headers horizontally
    for (let d = 1; d <= 31; d++) {
      const col = 2 * d;
      merges.push({ s: { r: 1, c: col }, e: { r: 1, c: col + 1 } });
    }

    ws['!merges'] = merges;

    // Define column widths
    const wscols = [
      { wch: 18 }, // Phân loại
      { wch: 32 }, // Chỉ tiêu kỹ thuật
    ];
    for (let col = 0; col < 62; col++) {
      wscols.push({ wch: 5 }); // Keep days columns narrow and neat
    }
    ws['!cols'] = wscols;

    XLSX.utils.book_append_sheet(wb, ws, `Bao_cao_thang_${importMonth.substring(5)}`);
    XLSX.writeFile(wb, `Bieu_mau_nhap_lieu_thang_${importMonth.replace('-', '_')}.xlsx`);
  };

  const handleExecuteImport = async () => {
    if (parsedReports.length === 0 || !onBulkSaveReports) return;

    // Check if any of the parsed dates already have data in the application
    const existing = parsedReports
      .map(r => r.date)
      .filter(d => reports.some(existingRep => existingRep.date === d));

    if (existing.length > 0) {
      setOverwriteWarningDates(existing);
      return;
    }

    setIsImportingProgress(true);
    try {
      await onBulkSaveReports(parsedReports);
      setIsExcelImportModalOpen(false);
      setParsedReports([]);
      setImportLogs([]);
    } catch (err: any) {
      setImportError(err.message || 'Đã xảy ra lỗi khi lưu vào cơ sở dữ liệu.');
    } finally {
      setIsImportingProgress(false);
    }
  };

  const exportConsolidatedReport = (start: string, end: string, items: ReportItem[], format: 'pdf' | 'print') => {
    const isRange = start !== end;
    const dateFormatted = isRange 
      ? `Từ ngày ${formatDateToDDMMYYYY(start)} đến ngày ${formatDateToDDMMYYYY(end)}`
      : `Ngày giao ban: ${formatDateToDDMMYYYY(start)}`;

    const calculateCategoryTotalsForItems = (catKey: CategoryKey) => {
      const catItems = items.filter(it => it.category === catKey);
      const bh = catItems.reduce((sum, it) => sum + (it.bh || 0), 0);
      const nd = catItems.reduce((sum, it) => sum + (it.nd || 0), 0);
      return { bh, nd, total: bh + nd };
    };

    const calculateGrandTotalsForItems = () => {
      const bh = items.reduce((sum, it) => sum + (it.bh || 0), 0);
      const nd = items.reduce((sum, it) => sum + (it.nd || 0), 0);
      return { bh, nd, total: bh + nd };
    };

    const grandTotalsVal = calculateGrandTotalsForItems();

    let rowsHtml = '';
    CATEGORIES.forEach(category => {
      const catTotals = calculateCategoryTotalsForItems(category.key);
      const catItems = items.filter(item => item.category === category.key);
      const designatedHead = resolveDepartmentHeadByCategory(category.key, departments, users);

      rowsHtml += `
        <tr class="category-row">
          <td style="text-align: left; background-color: #f8fafc; font-weight: bold; padding: 8px 10px; border: 1px solid #000000;">◆ ${category.name}</td>
          <td colspan="3" style="text-align: left; background-color: #f8fafc; font-style: italic; color: #475569; padding: 8px 10px; border: 1px solid #000000;">
            ${designatedHead ? `Phụ trách: ${designatedHead}` : ''}
          </td>
        </tr>
      `;

      catItems.forEach(item => {
        const itemTotal = (item.bh || 0) + (item.nd || 0);
        rowsHtml += `
          <tr>
            <td style="padding-left: 20px; border: 1px solid #000000;">${item.name}</td>
            <td class="center font-mono" style="text-align: center; border: 1px solid #000000;">${item.bh || '-'}</td>
            <td class="center font-mono" style="text-align: center; border: 1px solid #000000;">${item.nd || '-'}</td>
            <td class="center font-mono" style="text-align: center; font-weight: bold; border: 1px solid #000000;">${itemTotal || '-'}</td>
          </tr>
        `;
      });

      rowsHtml += `
        <tr class="total-row" style="background-color: #fafafa; font-weight: bold;">
          <td style="text-align: right; padding-right: 15px; font-size: 10pt; color: #475569; text-transform: uppercase; border: 1px solid #000000;">TỔNG (${category.name})</td>
          <td class="center font-mono" style="text-align: center; color: #1d4ed8; font-weight: bold; border: 1px solid #000000;">${catTotals.bh || '0'}</td>
          <td class="center font-mono" style="text-align: center; color: #047857; font-weight: bold; border: 1px solid #000000;">${catTotals.nd || '0'}</td>
          <td class="center font-mono" style="text-align: center; font-weight: bold; background-color: #f1f5f9; border: 1px solid #000000;">${catTotals.total || '0'}</td>
        </tr>
      `;
    });

    rowsHtml += `
      <tr class="total-row" style="background-color: #e2e8f0; font-size: 11pt; font-weight: bold;">
        <td style="text-align: left; padding-left: 10px; font-weight: bold; text-transform: uppercase; border: 1px solid #000000;">TỔNG CỘNG TOÀN KHOA CẬN LÂM SÀNG</td>
        <td class="center font-mono" style="text-align: center; color: #1d4ed8; font-weight: bold; border: 1px solid #000000;">${grandTotalsVal.bh || '0'}</td>
        <td class="center font-mono" style="text-align: center; color: #047857; font-weight: bold; border: 1px solid #000000;">${grandTotalsVal.nd || '0'}</td>
        <td class="center font-mono" style="text-align: center; font-weight: bold; background-color: #cbd5e1; color: #0f172a; border: 1px solid #000000;">${grandTotalsVal.total || '0'}</td>
      </tr>
    `;

    let stampTrungKhoa = '';
    let stampGiamDoc = '';

    const representsReport = currentReport && (!isRange && currentReport.date === start);
    const statusText = representsReport ? currentReport.status : 'draft';

    if (statusText === 'submitted' || statusText === 'approved') {
      stampTrungKhoa = `
        <div class="clinical-stamp-box" style="margin: 10px 0;">
          <div class="red-stamp">
            KHOA CẬN LÂM SÀNG<br>
            <span style="font-size: 8pt; font-weight: normal;">BỆNH VIỆN EXECUTIVE</span><br>
            <span style="font-size: 9pt; font-weight: bold;">★ ĐÃ XÁC NHẬN ★</span>
          </div>
        </div>
      `;
    }

    if (statusText === 'approved') {
      stampGiamDoc = `
        <div class="clinical-stamp-box" style="margin: 10px 0;">
          <span style="color: #e11d48; font-size: 9pt; font-weight: bold; display: block; margin-bottom: 2px;">DUYỆT Y CHÍNH THỨC</span>
          <div class="red-stamp" style="border: 3px double #e11d48; border-radius: 50%; width: 90px; height: 90px; display: inline-flex; flex-direction: column; align-items: center; justify-content: center; font-size: 7pt; line-height: 1.2; padding: 2px;">
            <span style="font-size: 6pt;">BỆNH VIỆN ĐA KHOA</span>
            <span style="font-weight: bold; font-size: 8pt;">EXECUTIVE</span>
            <span style="color: #e11d48; font-size: 6pt;">* BAN GIÁM ĐỐC *</span>
          </div>
        </div>
      `;
    }

    const htmlContent = `
<!DOCTYPE html>
<html lang="vi">
<head>
    <meta charset="UTF-8">
    <title>Báo cáo giao ban cận lâm sảng (${isRange ? `${start}_den_${end}` : start})</title>
    <style>
        body {
            font-family: "Times New Roman", Times, serif;
            font-size: 13pt;
            line-height: 1.4;
            color: #000000;
            padding: 2cm;
            margin: 0 auto;
            background-color: #ffffff;
        }
        @page {
            size: A4;
            margin: 1.5cm;
        }
        @media print {
            body {
                padding: 0;
                margin: 0;
            }
            .no-print {
                display: none !important;
            }
        }
        .header-table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 25px;
        }
        .header-table td {
            border: none !important;
            padding: 2px !important;
            vertical-align: top;
            text-align: center;
        }
        .left-header {
            width: 45%;
            font-size: 11pt;
            text-transform: uppercase;
        }
        .left-header .hospital-name {
            font-weight: bold;
        }
        .left-header .department-name {
            font-weight: bold;
            text-decoration: underline;
        }
        .right-header {
            width: 55%;
            font-size: 11pt;
        }
        .right-header .national-title {
            font-weight: bold;
            text-transform: uppercase;
            font-size: 11pt;
        }
        .right-header .national-subtitle {
            font-weight: bold;
            font-size: 12pt;
        }
        .right-header .divider {
            margin-top: 2px;
            letter-spacing: -1px;
            font-weight: bold;
        }
        .report-title-container {
            text-align: center;
            margin-top: 30px;
            margin-bottom: 25px;
        }
        .report-title {
            font-size: 16pt;
            font-weight: bold;
            text-transform: uppercase;
            margin: 0;
            line-height: 1.3;
        }
        .report-subtitle {
            font-size: 12pt;
            font-style: italic;
            margin-top: 5px;
            margin-bottom: 0;
        }
        .meta-info {
            font-size: 11pt;
            margin-bottom: 20px;
            text-align: left;
            padding-left: 10px;
        }
        .data-table {
            width: 100%;
            border-collapse: collapse;
            font-size: 11pt;
            margin-bottom: 40px;
        }
        .data-table th, .data-table td {
            border: 1px solid #000000;
            padding: 6px 8px;
            text-align: left;
        }
        .data-table th {
            font-weight: bold;
            text-align: center;
            background-color: #f2f2f2 !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
        }
        .data-table td.center {
            text-align: center;
        }
        .data-table td.right {
            text-align: right;
        }
        .font-mono {
            font-family: SFMono-Regular, Consolas, "Liberation Mono", Menlo, monospace;
        }
        .data-table tr.category-row {
            font-weight: bold;
            background-color: #fcfcfc !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
        }
        .data-table tr.total-row {
            font-weight: bold;
            background-color: #eaeaea !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
        }
        .signature-table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 30px;
        }
        .signature-table td {
            border: none !important;
            width: 33.33%;
            text-align: center;
            vertical-align: top;
            padding: 5px !important;
            font-size: 11pt;
        }
        .signature-title {
            font-weight: bold;
            text-transform: uppercase;
            margin-bottom: 8px;
        }
        .signature-name {
            font-weight: bold;
            margin-top: 15px;
        }
        .clinical-stamp-box {
            position: relative;
            display: inline-block;
        }
        .red-stamp {
            border: 3px double #e11d48;
            color: #d90429;
            background: rgba(253, 244, 245, 0.5);
            border-radius: 6px;
            padding: 8px 15px;
            font-weight: bold;
            font-size: 10pt;
            text-transform: uppercase;
            transform: rotate(-4deg);
            display: inline-block;
            margin-top: 10px;
            letter-spacing: 0.5px;
            font-family: inherit;
        }
        .print-btn-bar {
            background-color: #f8fafc;
            border: 1px solid #e2e8f0;
            padding: 12px;
            border-radius: 8px;
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 20px;
            font-family: sans-serif;
            font-size: 14px;
        }
        .print-btn-bar button {
            background-color: #4f46e5;
            color: #ffffff;
            border: none;
            padding: 8px 16px;
            border-radius: 6px;
            font-weight: bold;
            cursor: pointer;
            display: flex;
            align-items: center;
            gap: 6px;
        }
        .print-btn-bar button:hover {
            background-color: #4338ca;
        }
    </style>
</head>
<body>
    <div class="print-btn-bar no-print">
        <span>📄 Bác sĩ có thể bấm <strong>In báo cáo</strong> để lưu trực tiếp dưới dạng tệp <strong>PDF</strong> hoặc in ra giấy.</span>
        <button onclick="window.print()">
            In báo cáo / Lưu PDF
        </button>
    </div>

    <!-- Hospital Standard Header -->
    <table class="header-table">
        <tr>
            <td class="left-header" style="text-align: center;">
                <div class="hospital-name">SỞ Y TẾ THÀNH PHỐ HÀ NỘI</div>
                <div class="hospital-name" style="font-weight: bold;">BV ĐA KHOA CHẤT LƯỢNG CAO EXECUTIVE</div>
                <div class="department-name" style="font-weight: bold; text-decoration: underline;">KHOA CẬN LÂM SÀNG</div>
            </td>
            <td class="right-header" style="text-align: center;">
                <div class="national-title" style="font-weight: bold;">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
                <div class="national-subtitle" style="font-weight: bold;">Độc lập - Tự do - Hạnh phúc</div>
                <div class="divider">---------------</div>
                <div style="font-size: 11pt; margin-top: 10px; font-style: italic;">
                    Hà Nội, ngày ${new Date().getDate()} tháng ${new Date().getMonth() + 1} năm ${new Date().getFullYear()}
                </div>
            </td>
        </tr>
    </table>

    <!-- Centralized Report Title -->
    <div class="report-title-container">
        <h1 class="report-title">${isRange ? 'BÁO CÁO TỔNG HỢP CHỈ TIÊU KỸ THUẬT Y KHOA' : 'BÁO CÁO GIAO BAN CHỈ TIÊU KỸ THUẬT Y KHOA'}</h1>
        <p class="report-title" style="font-size: 13pt; margin-top: 3px;">KHOA CẬN LÂM SÀNG</p>
        <p class="report-subtitle">${dateFormatted}</p>
    </div>

    <!-- Administrative metadata -->
    <div class="meta-info">
        <p style="margin: 3px 0;"><strong>Yêu cầu bởi:</strong> ${actorDisplayName}</p>
        <p style="margin: 3px 0;"><strong>Hình thức báo cáo:</strong> Báo cáo số liệu giao ban ${isRange ? 'tổng hợp định kỳ' : 'chuyển ca trực hằng ngày'}</p>
        <p style="margin: 3px 0;"><strong>Trạng thái phê chuẩn:</strong> Chữ ký điện tử nội bộ bệnh viện</p>
    </div>

    <!-- Main Table data -->
    <table class="data-table">
        <thead>
            <tr>
                <th style="width: 50%;">CHỈ TIÊU KỸ THUẬT Y KHOA KHAI BÁO</th>
                <th style="width: 15%;">BẢO HIỂM (BH)</th>
                <th style="width: 15%;">NGOÀI DỊCH VỤ (ND)</th>
                <th style="width: 20%;">TỔNG CỘNG</th>
            </tr>
        </thead>
        <tbody>
            ${rowsHtml}
        </tbody>
    </table>

    <!-- Legal Signature Block -->
    <table class="signature-table">
        <tr>
            <td>
                <div class="signature-title">NGƯỜI LẬP BIỂU</div>
                <div style="font-size: 9pt; font-style: italic; color: #555555; margin-top: -5px; margin-bottom: 25px;">(Ký và ghi rõ họ tên)</div>
                <div class="signature-name" style="margin-top: 60px;">${currentUser.name || ''}</div>
            </td>
            <td>
                <div class="signature-title">TRƯỞNG KHOA CẬN LÂM SÀNG</div>
                <div style="font-size: 9pt; font-style: italic; color: #555555; margin-top: -5px; margin-bottom: 25px;">(Ký, ghi rõ họ tên & đóng dấu)</div>
                <div>
                    ${stampTrungKhoa || `
                      <div class="clinical-stamp-box" style="margin: 10px 0;">
                        <div class="red-stamp">
                          KHOA CẬN LÂM SÀNG<br>
                          <span style="font-size: 8pt; font-weight: normal;">BỆNH VIỆN EXECUTIVE</span><br>
                          <span style="font-size: 9pt; font-weight: bold;">★ BÁO CÁO TỔNG HỢP ★</span>
                        </div>
                      </div>
                    `}
                </div>
                <div class="signature-name" style="margin-top: 15px;">TS. BS. Nguyễn Văn Trực</div>
            </td>
            <td>
                <div class="signature-title">BAN GIÁM ĐỐC BỆNH VIỆN</div>
                <div style="font-size: 9pt; font-style: italic; color: #555555; margin-top: -5px; margin-bottom: 25px;">(Phê duyệt, ký tên & đóng dấu)</div>
                <div>
                    ${stampGiamDoc || `
                      <div class="clinical-stamp-box" style="margin: 10px 0;">
                        <span style="color: #e11d48; font-size: 9pt; font-weight: bold; display: block; margin-bottom: 2px;">ỦY QUYỀN ĐIỆN TỬ</span>
                        <div class="red-stamp" style="border: 3px double #e11d48; border-radius: 50%; width: 90px; height: 90px; display: inline-flex; flex-direction: column; align-items: center; justify-content: center; font-size: 7pt; line-height: 1.2; padding: 2px;">
                          <span style="font-size: 6pt;">BỆNH VIỆN ĐA KHOA</span>
                          <span style="font-weight: bold; font-size: 8pt;">EXECUTIVE</span>
                          <span style="color: #e11d48; font-size: 6pt;">* BAN GIÁM ĐỐC *</span>
                        </div>
                      </div>
                    `}
                </div>
                <div class="signature-name" style="margin-top: 15px;">GS. TS. Lê Hoàng Quân</div>
            </td>
        </tr>
    </table>

    <script>
        ${format === 'print' ? `
        window.onload = function() {
            setTimeout(function() {
                window.print();
            }, 300);
        };
        ` : ''}
    </script>
</body>
</html>
    `;

    const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    if (format === 'pdf') {
      link.download = `Bao_cao_giao_ban_tong_hop_${start}_den_${end}.html`;
    } else {
      link.download = `In_Bao_cao_giao_ban_tong_hop_${start}_den_${end}.html`;
    }
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const exportReportToPDF = () => {
    if (!currentReport) return;
    exportConsolidatedReport(currentReport.date, currentReport.date, currentReport.items, 'print');
  };

  const grandTotals = calculateGrandTotals();

  // Status Badge Class Selector
  const getStatusBadge = () => {
    switch (currentReport.status) {
      case 'approved':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 border border-emerald-200 text-emerald-700">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            Đã Phê Duyệt Chính Thức
          </span>
        );
      case 'submitted':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-sky-50 border border-sky-200 text-sky-700">
            <span className="w-2 h-2 rounded-full bg-sky-500" />
            Chờ Trưởng Khoa Phê Duyệt
          </span>
        );
      default:
        if (isEditing) {
          if (isDraftSavingActive) {
            return (
              <button
                type="button"
                onClick={handleDraftCheckpointClick}
                disabled={isSaving}
                className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-xs active:scale-95 transition-all cursor-pointer border border-rose-700"
                title="Dữ liệu đang được lưu nháp. Nhấn để hủy!"
              >
                <RefreshCw className="w-3.5 h-3.5 text-white animate-spin" />
                Đang lưu
              </button>
            );
          } else {
            return (
              <button
                type="button"
                onClick={handleDraftCheckpointClick}
                disabled={isSaving}
                className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white shadow-xs active:scale-95 transition-all cursor-pointer border border-amber-600"
                title="Nhấp để tự động lưu nháp dữ liệu hiện tại!"
              >
                <span className="w-2 h-2 rounded-full bg-white" />
                Bản Nháp
              </button>
            );
          }
        }

        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 border border-amber-200 text-amber-800">
            <span className="w-2 h-2 rounded-full bg-amber-500" />
            Bản Nháp
          </span>
        );
    }
  };

  return (
    <div className="bg-white rounded-xl border-[1.5px] border-slate-300 shadow-sm overflow-hidden space-y-4 p-3 sm:p-5 transition-all">
      {/* Department Selector Dropdown - Render only if admin or truongKhoa */}
      {(currentUser.role === 'admin' || currentUser.role === 'truongKhoa') && (
        <div className="bg-slate-50 border-[1.5px] border-slate-300 rounded-xl p-3 sm:p-4 space-y-2 shadow-xs">
          <label
            htmlFor="select-dept-category"
            className="text-[10px] font-black uppercase text-slate-500 tracking-wider block"
            id="label-dept-selector"
          >
            Chọn Phòng ban / Chuyên khoa kê khai số liệu:
          </label>
          <div className="relative sm:max-w-sm">
            <span
              className={`pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full ${
                selectedCategory === 'sieuAm'
                  ? 'bg-amber-400'
                  : selectedCategory === 'noiSoi'
                    ? 'bg-emerald-400'
                    : selectedCategory === 'xQuang'
                      ? 'bg-indigo-500'
                      : selectedCategory === 'dienTimLHN'
                        ? 'bg-purple-500'
                        : selectedCategory === 'xetNghiem'
                          ? 'bg-cyan-500'
                          : 'bg-slate-800'
              }`}
            />
            <select
              id="select-dept-category"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value as CategoryKey | 'all')}
              className="w-full appearance-none rounded-xl border-[1.5px] border-slate-300 bg-white pl-8 pr-10 py-2.5 min-h-[44px] text-xs sm:text-sm font-bold text-slate-800 shadow-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-600 transition cursor-pointer"
            >
              {CATEGORIES.map((category) => (
                <option key={category.key} value={category.key}>
                  {category.name}
                </option>
              ))}
              <option value="all">Tất cả phòng ban</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          </div>
        </div>
      )}

      {/* Date, status, and Excel import bar on the same line */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b-[1.5px] border-slate-300">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <Calendar className="w-4 h-4 text-indigo-605" />
            <span className="text-xs font-extrabold text-slate-800">Chọn ngày giao ban:</span>
          </div>
          <div className="flex items-center gap-1.5 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setActiveDate(shiftDateString(activeDate, -1))}
              className="inline-flex items-center justify-center p-1.5 rounded-md border-[1.5px] border-slate-300 bg-white hover:bg-slate-50 active:bg-slate-100 text-slate-700 hover:text-indigo-600 transition shadow-xs cursor-pointer select-none h-10 w-10 sm:h-7 sm:w-7 shrink-0"
              title="Quay lại ngày trước"
              id="btn-prev-day"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <input
              type="date"
              value={activeDate}
              onChange={(e) => setActiveDate(e.target.value)}
              className="flex-1 sm:flex-initial border-[1.5px] border-slate-300 rounded-md px-2.5 py-1 h-10 sm:h-7 text-xs text-slate-800 font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-600 cursor-pointer bg-white hover:bg-slate-50 transition"
              id="input-active-date"
            />
            <button
              type="button"
              onClick={() => setActiveDate(shiftDateString(activeDate, 1))}
              className="inline-flex items-center justify-center p-1.5 rounded-md border-[1.5px] border-slate-300 bg-white hover:bg-slate-50 active:bg-slate-100 text-slate-700 hover:text-indigo-600 transition shadow-xs cursor-pointer select-none h-10 w-10 sm:h-7 sm:w-7 shrink-0"
              title="Chuyển sang ngày kế tiếp"
              id="btn-next-day"
            >
              <ChevronRight className="w-4 h-4 text-center" />
            </button>
          </div>
        </div>

        {/* Report state "Bản nháp", compact "Về hôm nay", "Nhập Excel" and "Đồng bộ Google" */}
        <div className="flex flex-wrap items-center gap-2 md:self-end">
          <div className="flex items-center justify-between sm:justify-start gap-2 w-full sm:w-auto">
            {getStatusBadge()}
            {(() => {
              const now = new Date();
              const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
              const isToday = activeDate === todayStr;
              return (
                <button
                  type="button"
                  onClick={() => setActiveDate(todayStr)}
                  disabled={isToday}
                  id="btn-jump-today"
                  title={isToday ? `Đang xem hôm nay (${formatDateToDDMMYYYY(todayStr)})` : `Chuyển đến hôm nay (${formatDateToDDMMYYYY(todayStr)})`}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border transition select-none whitespace-nowrap shrink-0 ${
                    isToday
                      ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-default'
                      : 'bg-sky-50 hover:bg-sky-100 active:scale-95 border-sky-200 text-sky-700 cursor-pointer shadow-2xs'
                  }`}
                >
                  <Calendar className="w-3 h-3 shrink-0" />
                  {isToday ? 'Hôm nay' : 'Về hôm nay'}
                </button>
              );
            })()}
          </div>
          
          {currentUser.role === 'admin' && (
            <>
              <button
                type="button"
                onClick={() => {
                  setImportLogs([]);
                  setImportError(null);
                  setParsedReports([]);
                  setIsExcelImportModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 sm:py-1.5 min-h-[38px] sm:min-h-0 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs transition duration-150 shadow-xs cursor-pointer select-none"
              >
                <UploadCloud className="w-3.5 h-3.5" />
                Nhập Excel 📂
              </button>

              <button
                type="button"
                onClick={() => {
                  setSheetsSyncMessage(null);
                  setIsGoogleSyncModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 sm:py-1.5 min-h-[38px] sm:min-h-0 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs transition duration-150 shadow-xs cursor-pointer select-none"
              >
                <svg className="w-3.5 h-3.5 text-sky-100" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 10v6m0 0l-3-3m3 3l3-3M3 17V7a2 2 0 012-2h6l2 2h6a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
                </svg>
                Đồng bộ Google
                {isGoogleConnected && (
                  <span className="w-1.5 h-1.5 bg-emerald-300 rounded-full shrink-0" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setIsDeleteConfirmOpen(true)}
                disabled={!reports.some(r => r.date === activeDate)}
                className="inline-flex items-center gap-1.5 px-3 py-2 sm:py-1.5 min-h-[38px] sm:min-h-0 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 disabled:opacity-40 disabled:cursor-not-allowed text-rose-700 font-bold text-xs transition duration-150 cursor-pointer select-none"
                id="btn-delete-report"
                title="Xóa dữ liệu báo cáo của ngày này"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Xóa dữ liệu
              </button>
            </>
          )}
        </div>
      </div>

      {/* 5. Google Sheets Integration Panel */}
      <GoogleSheetsSyncModal
        isOpen={isGoogleSyncModalOpen}
        onClose={() => setIsGoogleSyncModalOpen(false)}
        currentUser={currentUser}
        systemSettings={systemSettings}
        syncSelectedDate={syncSelectedDate}
        setSyncSelectedDate={setSyncSelectedDate}
        googleAccessToken={googleAccessToken}
        isGoogleConnected={isGoogleConnected}
        hasAutoRefresh={hasAutoRefresh}
        hasApiKey={hasApiKey}
        hasAppsScriptWebhook={hasAppsScriptWebhook}
        isSyncingSheets={isSyncingSheets}
        isPullingSheets={isPullingSheets}
        sheetsSyncMessage={sheetsSyncMessage}
        setSheetsSyncMessage={setSheetsSyncMessage}
        handleOAuthConnect={handleOAuthConnect}
        handleSyncToSheets={handleSyncToSheets}
        handlePullFromSheets={handlePullFromSheets}
        syncProgress={syncProgress}
        syncPercent={syncPercent}
        syncJobStatus={syncJobStatus}
        setActiveDate={setActiveDate}
      />

      {/* Primary Data Input / Edit Actions placed on a line below */}
      {canUserEditReport && (
        <div
          className={`flex flex-col sm:flex-row sm:items-center gap-2.5 pt-1 w-full pb-1 ${
            isEditing || hasDirectlyEditableVisibleCategory ? 'justify-end' : 'md:justify-end justify-center'
          }`}
        >
          {!isEditing ? (
            <>
              {hasSavedVisibleCategory && (
                <button
                  type="button"
                  onClick={() => {
                    setIsSaveConfirmOpen(false);
                    setIsEditing(true);
                  }}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] md:min-h-[38px] rounded-xl md:rounded-lg text-white font-bold text-xs md:text-xs transition-all duration-150 active:scale-98 cursor-pointer shadow-xs w-full sm:w-auto bg-amber-600 hover:bg-amber-700"
                  id="btn-edit-or-enter-report"
                >
                  <FilePenLine className="w-4 h-4 text-white shrink-0" />
                  {`Chỉnh sửa số liệu ngày ${formatDateToDDMMYYYY(activeDate)}`}
                </button>
              )}

              {hasDirectlyEditableVisibleCategory && (
                <div className="flex items-center gap-2 flex-wrap justify-end w-full sm:w-auto">
                  {hasUnsavedEdits && (
                    <button
                      type="button"
                      onClick={handleDiscardEdits}
                      disabled={isSaving}
                      className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1 px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-[38px] rounded-lg border border-slate-300 text-slate-700 bg-white hover:bg-slate-50 text-xs font-bold transition cursor-pointer"
                    >
                      Hoàn tác
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleRequestSave}
                    disabled={isSaving || isSyncingSheets}
                    id="btn-save-direct-report"
                    className="flex-[2] sm:flex-initial inline-flex items-center justify-center gap-1.5 px-5 py-2.5 sm:py-2 min-h-[44px] sm:min-h-[38px] rounded-xl sm:rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs transition disabled:opacity-50 shadow-xs cursor-pointer"
                  >
                    {canPushToSheets ? <UploadCloud className="w-4 h-4" /> : <Save className="w-4 h-4" />}
                    {isSaving
                      ? 'Đang lưu...'
                      : canPushToSheets
                        ? 'Lưu & Đồng bộ Google Sheet'
                        : 'Gửi báo cáo số liệu'}
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="flex items-center gap-2 flex-wrap justify-end w-full sm:w-auto">
              <button
                type="button"
                onClick={handleDiscardEdits}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1 px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-[38px] rounded-lg border border-slate-300 text-slate-700 bg-white hover:bg-slate-50 text-xs font-bold transition cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleRequestSave}
                disabled={isSaving || isSyncingSheets}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-[38px] rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs transition disabled:opacity-50 shadow-xs cursor-pointer"
              >
                {canPushToSheets && !hasSavedVisibleCategory ? (
                  <UploadCloud className="w-3.5 h-3.5" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                {isSaving
                  ? 'Đang lưu...'
                  : hasSavedVisibleCategory
                    ? 'Lưu thay đổi'
                    : canPushToSheets
                      ? 'Lưu & Đồng bộ Google Sheet'
                      : 'Gửi báo cáo số liệu'}
              </button>
            </div>
          )}

          {(currentUser.role === 'admin' || currentUser.role === 'truongKhoa') && currentReport.status === 'submitted' && !isEditing && (
            <button
              type="button"
              onClick={handleApprove}
              disabled={isSaving}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-[38px] rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition duration-150 disabled:opacity-50 shadow-xs cursor-pointer w-full sm:w-auto"
            >
              <CheckCircle className="w-3.5 h-3.5" />
              Duyệt số liệu
            </button>
          )}
        </div>
      )}

      {/* Editing rules alerting banner */}
      {(isEditing || hasDirectlyEditableVisibleCategory) && currentUser.role !== 'admin' && currentUser.role !== 'truongKhoa' && (
        <div className="bg-amber-50/50 border border-amber-200/60 text-amber-900 px-3 py-2 rounded-md text-[11px] leading-relaxed flex items-center gap-2 shadow-inner">
          <ShieldAlert className="w-4 h-4 text-amber-655 flex-shrink-0" />
          <p>
            {currentUser.name?.trim() ? (
              <>Tài khoản phụ trách: <strong>{currentUser.name}</strong>. </>
            ) : null}
            Bạn được phép nhập và chỉnh sửa số liệu phòng <strong>{currentUser.departmentName}</strong>{isEditing && hasSavedVisibleCategory ? ' (sẽ yêu cầu xác nhận khi lưu)' : ''}. Khóa nhập liệu các phòng khác <Lock className="w-3 h-3 inline-block" />.
          </p>
        </div>
      )}

      {isEditing && hasSavedVisibleCategory && (currentUser.role === 'admin' || currentUser.role === 'truongKhoa' || currentReport.status === 'approved') && (
        <div className="bg-amber-50 border border-amber-200 text-amber-950 px-3.5 py-2.5 rounded-lg text-[11px] leading-relaxed flex items-center gap-2.5 shadow-xs">
          <ShieldAlert className="w-4 h-4 text-amber-600 flex-shrink-0" />
          <p>
            <strong>Chế độ chỉnh sửa số liệu ngày {formatDateToDDMMYYYY(activeDate)}:</strong> Ngày này đã có dữ liệu{currentReport.status === 'approved' ? ' (Đã phê duyệt chính thức)' : ''}. Sau khi thay đổi, vui lòng nhấn <strong>Lưu thay đổi</strong> để xem lại và xác nhận lưu.
          </p>
        </div>
      )}

      {/* Mobile Card/List Input View */}
      <div className="md:hidden space-y-4">
        {filteredCategories.map(category => {
          const catTotals = calculateCategoryTotals(category.key);
          const hasCatPermission = hasPermissionForCategory(category.key);
          const canEditCat = hasCatPermission && (isEditing || !hasSavedDataForCategory(category.key));
          const catItems = currentReport.items.filter(item => item.category === category.key);
          const doctorName = resolveDepartmentHeadByCategory(category.key, departments, users);

          return (
            <div key={`mobile-cat-${category.key}`} className="space-y-2.5">
              {/* Category Header Card */}
              <div className="bg-slate-900 text-white rounded-xl p-3 shadow-xs space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-xs font-black uppercase tracking-wider flex items-center gap-2">
                      <span className="w-1.5 h-4 rounded bg-indigo-400 shrink-0" />
                      <span className="truncate">{category.name}</span>
                    </span>
                    {doctorName && (
                      <span className="text-[10px] text-slate-300 font-semibold block mt-0.5 pl-3.5">
                        Phụ trách: {doctorName}
                      </span>
                    )}
                  </div>
                  {isEditing && !hasCatPermission && (
                    <span className="shrink-0 inline-flex items-center gap-1 text-[9px] font-bold bg-slate-800 text-slate-300 px-2 py-0.5 rounded-md border border-slate-700">
                      <Lock className="w-2.5 h-2.5" /> Chỉ xem
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-slate-800 text-center text-[10px]">
                  <div className="bg-slate-800/70 rounded-lg py-1 px-1.5">
                    <span className="text-slate-400 block text-[9px]">BH</span>
                    <span className="font-mono font-black text-sky-300 text-xs">{catTotals.bh || 0}</span>
                  </div>
                  <div className="bg-slate-800/70 rounded-lg py-1 px-1.5">
                    <span className="text-slate-400 block text-[9px]">ND</span>
                    <span className="font-mono font-black text-emerald-300 text-xs">{catTotals.nd || 0}</span>
                  </div>
                  <div className="bg-indigo-600/40 border border-indigo-400/30 rounded-lg py-1 px-1.5">
                    <span className="text-indigo-200 block text-[9px]">Tổng</span>
                    <span className="font-mono font-black text-white text-xs">{catTotals.total || 0}</span>
                  </div>
                </div>
              </div>

              {/* Procedure Cards */}
              <div className="space-y-2.5">
                {catItems.map(item => {
                  const rowCombined = (Number(item.bh) || 0) + (Number(item.nd) || 0);
                  return (
                    <div
                      key={`mobile-item-${item.id}`}
                      className="bg-white border-[1.5px] border-slate-300 rounded-xl p-3 space-y-2.5 shadow-xs"
                    >
                      <div className="text-xs font-extrabold text-slate-900 leading-snug pb-2 border-b border-slate-200">
                        {item.name}
                      </div>

                      <div className="grid grid-cols-3 gap-2 items-end">
                        <div className="space-y-1">
                          <label className="text-[9.5px] font-black uppercase text-indigo-600 block text-center">
                            BH
                          </label>
                          {canEditCat ? (
                            <input
                              type="number"
                              inputMode="numeric"
                              enterKeyHint="next"
                              pattern="[0-9]*"
                              min="0"
                              data-grid-view="mobile"
                              data-grid-col="bh"
                              value={item.bh === 0 ? '' : item.bh}
                              placeholder="0"
                              onChange={(e) => handleInputChange(item.id, 'bh', e.target.value)}
                              onKeyDown={(e) => handleInputEnterNavigation(e, 'mobile', 'bh')}
                              className="w-full min-h-[44px] bg-white text-slate-900 font-black font-mono tabular-nums text-center border-2 border-slate-300 hover:border-indigo-400 rounded-lg px-2 py-2 focus:outline-none focus:ring-3 focus:ring-indigo-500/20 focus:border-indigo-600 text-base transition [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                            />
                          ) : (
                            <div className="min-h-[38px] flex items-center justify-center rounded-lg bg-indigo-50/60 border-[1.5px] border-indigo-200 font-mono tabular-nums font-black text-sm text-indigo-700">
                              {item.bh || <span className="text-slate-400 font-normal">-</span>}
                            </div>
                          )}
                        </div>

                        <div className="space-y-1">
                          <label className="text-[9.5px] font-black uppercase text-emerald-600 block text-center">
                            ND
                          </label>
                          {canEditCat ? (
                            <input
                              type="number"
                              inputMode="numeric"
                              enterKeyHint="next"
                              pattern="[0-9]*"
                              min="0"
                              data-grid-view="mobile"
                              data-grid-col="nd"
                              value={item.nd === 0 ? '' : item.nd}
                              placeholder="0"
                              onChange={(e) => handleInputChange(item.id, 'nd', e.target.value)}
                              onKeyDown={(e) => handleInputEnterNavigation(e, 'mobile', 'nd')}
                              className="w-full min-h-[44px] bg-white text-slate-900 font-black font-mono tabular-nums text-center border-2 border-slate-300 hover:border-emerald-400 rounded-lg px-2 py-2 focus:outline-none focus:ring-3 focus:ring-emerald-500/20 focus:border-emerald-600 text-base transition [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                            />
                          ) : (
                            <div className="min-h-[38px] flex items-center justify-center rounded-lg bg-emerald-50/60 border-[1.5px] border-emerald-200 font-mono tabular-nums font-black text-sm text-emerald-700">
                              {item.nd || <span className="text-slate-400 font-normal">-</span>}
                            </div>
                          )}
                        </div>

                        <div className="space-y-1">
                          <span className="text-[9.5px] font-black uppercase text-slate-500 block text-center">
                            Tổng
                          </span>
                          <div className="min-h-[38px] sm:min-h-[44px] flex items-center justify-center rounded-lg bg-slate-100 border-[1.5px] border-slate-300 font-mono tabular-nums font-black text-sm text-slate-900">
                            {rowCombined || <span className="text-slate-400 font-normal">-</span>}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}

        {/* Mobile Bottom Save/Cancel Bar while Editing or Direct Entry */}
        {(isEditing || hasDirectlyEditableVisibleCategory) && canUserEditReport && (
          <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl p-3">
            {(isEditing || hasUnsavedEdits) && (
              <button
                type="button"
                onClick={handleDiscardEdits}
                disabled={isSaving}
                className="flex-1 min-h-[44px] rounded-xl border border-slate-300 bg-white text-slate-700 font-bold text-xs active:bg-slate-100 transition cursor-pointer"
              >
                {isEditing ? 'Hủy bỏ' : 'Hoàn tác'}
              </button>
            )}
            <button
              type="button"
              onClick={handleRequestSave}
              disabled={isSaving}
              className="flex-[2] min-h-[44px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.98] transition disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {isSaving ? 'Đang lưu...' : (isEditing && hasSavedVisibleCategory) ? 'Lưu thay đổi' : 'Gửi báo cáo'}
            </button>
          </div>
        )}

        {/* Mobile Grand Total Summary Card */}
        <div className="bg-slate-950 text-white rounded-xl p-3.5 border-t-4 border-indigo-500 shadow-md space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider">
            <Database className="w-4 h-4 text-indigo-400 shrink-0" />
            TỔNG CỘNG TOÀN KHOA CẬN LÂM SÀNG
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="bg-slate-900 border border-slate-800 rounded-lg p-2">
              <span className="text-[9.5px] text-slate-400 block font-bold">Bảo Hiểm (BH)</span>
              <span className="text-sm font-mono font-black text-sky-300">{grandTotals.bh || 0}</span>
            </div>
            <div className="bg-slate-900 border border-slate-800 rounded-lg p-2">
              <span className="text-[9.5px] text-slate-400 block font-bold">Dịch vụ (ND)</span>
              <span className="text-sm font-mono font-black text-emerald-400">{grandTotals.nd || 0}</span>
            </div>
            <div className="bg-indigo-600 rounded-lg p-2">
              <span className="text-[9.5px] text-indigo-100 block font-bold">Tổng cộng</span>
              <span className="text-sm font-mono font-black text-white">{grandTotals.total || 0}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Spreadsheets lookalike report table - Desktop/Tablet */}
      <div className="hidden md:block overflow-x-auto rounded-xl border-2 border-slate-300 dark:border-slate-700 shadow-[0_6px_20px_-4px_rgba(15,23,42,0.10),0_2px_6px_-1px_rgba(15,23,42,0.06)] bg-white dark:bg-slate-950 transition-all duration-200">
        <table className="min-w-full divide-y divide-slate-300 dark:divide-slate-700 border-collapse bg-white dark:bg-slate-950">
          {/* Header Row */}
          <thead className="bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-100 font-semibold text-xs tracking-wider border-b-2 border-slate-400/80 dark:border-slate-600">
            <tr>
              <th scope="col" rowSpan={2} className="px-5 py-3.5 text-left font-bold tracking-wide text-slate-800 dark:text-white min-w-[280px] text-xs uppercase border-r-2 border-slate-300 dark:border-slate-700">
                CHỈ TIÊU BÁO CÁO GIAO BAN KHOA
              </th>
              <th scope="col" colSpan={3} className="px-4 py-2.5 text-center border-b-[1.5px] border-slate-300 dark:border-slate-700 font-bold text-xs uppercase tracking-wider text-sky-900 dark:text-sky-200 bg-sky-100/60 dark:bg-sky-950/40">
                SỐ LIỆU NGÀY {currentReport?.date ? formatDateToDDMMYYYY(currentReport.date) : 'N/A'}
              </th>
            </tr>
            <tr className="bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300">
              <th scope="col" className="px-4 py-2.5 text-center min-w-[125px] text-[11px] uppercase font-bold text-sky-700 dark:text-sky-400 border-r-[1.5px] border-slate-300 dark:border-slate-700">Bảo Hiểm (BH)</th>
              <th scope="col" className="px-4 py-2.5 text-center min-w-[125px] text-[11px] uppercase font-bold text-teal-700 dark:text-teal-400 border-r-[1.5px] border-slate-300 dark:border-slate-700">Ngoài DV (ND)</th>
              <th scope="col" className="px-4 py-2.5 text-center min-w-[125px] text-[11px] uppercase font-bold text-slate-800 dark:text-slate-200">Tổng cộng</th>
            </tr>
          </thead>

          {/* Table Body */}
          <tbody className="divide-y divide-slate-300 dark:divide-slate-700 bg-white dark:bg-slate-950">
            {filteredCategories.map(category => {
              const catTotals = calculateCategoryTotals(category.key);
              const hasCatPermission = hasPermissionForCategory(category.key);
              const canEditCat = hasCatPermission && (isEditing || !hasSavedDataForCategory(category.key));
              
              // Filter report items in this category
              const catItems = currentReport.items.filter(item => item.category === category.key);
              const doctorName = resolveDepartmentHeadByCategory(category.key, departments, users);

              return (
                <React.Fragment key={category.key}>
                  {/* Category Title Header Row */}
                  <tr className="bg-slate-200/60 dark:bg-slate-900/80 font-bold border-y-2 border-slate-300 dark:border-slate-600">
                    <td colSpan={4} className="px-5 py-2.5 text-left">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-900 dark:text-white font-extrabold uppercase tracking-wider text-xs flex items-center gap-2">
                          <span className="w-1.5 h-4 rounded-full bg-sky-600 inline-block" />
                          {category.name}
                        </span>
                        {doctorName && (
                          <span className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold bg-white dark:bg-slate-800 border-[1.5px] border-slate-300 dark:border-slate-700 px-2.5 py-0.5 rounded-md shadow-2xs">
                            Phụ trách: <strong className="text-slate-900 dark:text-slate-100 font-bold">{doctorName}</strong>
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>

                  {/* Rows inside category - High Density */}
                  {catItems.map(item => {
                    const rowCombined = (Number(item.bh) || 0) + (Number(item.nd) || 0);

                    return (
                      <tr 
                        key={item.id} 
                        className="group hover:bg-sky-50/60 dark:hover:bg-sky-950/20 transition-colors duration-150 border-b border-slate-300 dark:border-slate-700/80 even:bg-slate-50/75 dark:even:bg-slate-900/15"
                      >
                        <td className="px-5 py-2.5 font-semibold text-slate-800 dark:text-slate-100 pr-4 leading-snug text-[13px] border-l-[3px] border-l-transparent group-hover:text-sky-800 dark:group-hover:text-sky-300 group-hover:border-l-sky-600 border-r-2 border-slate-300 dark:border-slate-700">
                          {item.name}
                        </td>
                        
                        {/* BH Input */}
                        <td className="px-4 py-2 text-center border-r-[1.5px] border-slate-300 dark:border-slate-700">
                          {canEditCat ? (
                            <input
                              type="number"
                              inputMode="numeric"
                              enterKeyHint="next"
                              min="0"
                              data-grid-view="desktop"
                              data-grid-col="bh"
                              value={item.bh === 0 ? '' : item.bh}
                              placeholder="0"
                              onChange={(e) => handleInputChange(item.id, 'bh', e.target.value)}
                              onKeyDown={(e) => handleInputEnterNavigation(e, 'desktop', 'bh')}
                              className="w-full max-w-[100px] mx-auto bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold font-mono tabular-nums text-center border-[1.5px] border-slate-300 dark:border-slate-600 hover:border-sky-500 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-sky-500/25 focus:border-sky-600 text-sm leading-none transition duration-150 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                            />
                          ) : (
                            <span className="font-mono tabular-nums text-sky-700 dark:text-sky-400 font-bold text-sm text-center block">
                              {item.bh || <span className="text-slate-300 dark:text-slate-700 font-normal">-</span>}
                            </span>
                          )}
                        </td>

                        {/* ND Input */}
                        <td className="px-4 py-2 text-center border-r-[1.5px] border-slate-300 dark:border-slate-700">
                          {canEditCat ? (
                            <input
                              type="number"
                              inputMode="numeric"
                              enterKeyHint="next"
                              min="0"
                              data-grid-view="desktop"
                              data-grid-col="nd"
                              value={item.nd === 0 ? '' : item.nd}
                              placeholder="0"
                              onChange={(e) => handleInputChange(item.id, 'nd', e.target.value)}
                              onKeyDown={(e) => handleInputEnterNavigation(e, 'desktop', 'nd')}
                              className="w-full max-w-[100px] mx-auto bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold font-mono tabular-nums text-center border-[1.5px] border-slate-300 dark:border-slate-600 hover:border-teal-500 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-teal-500/25 focus:border-teal-600 text-sm leading-none transition duration-150 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                            />
                          ) : (
                            <span className="font-mono tabular-nums text-teal-700 dark:text-teal-400 font-bold text-sm text-center block">
                              {item.nd || <span className="text-slate-300 dark:text-slate-700 font-normal">-</span>}
                            </span>
                          )}
                        </td>

                        {/* Combined Row Sum */}
                        <td className="px-4 py-2 text-center font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50 bg-slate-100/60 dark:bg-slate-900/20 text-sm">
                          {rowCombined || <span className="text-slate-300 dark:text-slate-700 font-normal">-</span>}
                        </td>
                      </tr>
                    );
                  })}

                  {/* Category Totals summary Row - High Density */}
                  <tr className="bg-sky-100/60 dark:bg-sky-950/40 font-bold border-y-2 border-sky-400/80 dark:border-sky-700 text-sky-950 dark:text-sky-200">
                    <td className="px-5 py-2.5 text-right uppercase tracking-wider text-sky-900 dark:text-sky-300 font-bold text-[11.5px] border-l-[3px] border-l-sky-600 border-r-2 border-sky-300 dark:border-sky-800">
                      TỔNG ({category.name})
                    </td>
                    <td className="px-4 py-2.5 text-center font-mono tabular-nums font-bold text-sky-700 dark:text-sky-300 text-sm border-r-[1.5px] border-sky-300 dark:border-sky-800">
                      {catTotals.bh || '-'}
                    </td>
                    <td className="px-4 py-2.5 text-center font-mono tabular-nums font-bold text-teal-700 dark:text-teal-300 text-sm border-r-[1.5px] border-sky-300 dark:border-sky-800">
                      {catTotals.nd || '-'}
                    </td>
                    <td className="px-4 py-2.5 text-center font-mono tabular-nums font-extrabold text-slate-900 dark:text-white bg-sky-200/50 dark:bg-sky-900/40 text-sm">
                      {catTotals.total || '-'}
                    </td>
                  </tr>
                </React.Fragment>
              );
            })}

            {/* GRAND TOTAL ROW */}
            <tr className="bg-slate-900 dark:bg-slate-900 text-white font-bold border-t-2 border-sky-500">
              <td className="px-5 py-3.5 uppercase tracking-wider text-left text-white font-bold text-xs border-l-4 border-l-sky-500 border-r border-slate-700">
                <div className="flex items-center gap-2.5">
                  <Database className="w-4 h-4 text-sky-400 shrink-0" />
                  TỔNG CỘNG TOÀN KHOA CẬN LÂM SÀNG
                </div>
              </td>
              <td className="px-4 py-3 text-center font-mono tabular-nums font-bold text-sky-300 text-sm border-r border-slate-700">
                {grandTotals.bh || '0'}
              </td>
              <td className="px-4 py-3 text-center font-mono tabular-nums font-bold text-teal-300 text-sm border-r border-slate-700">
                {grandTotals.nd || '0'}
              </td>
              <td className="px-4 py-3 text-center font-mono tabular-nums font-extrabold bg-slate-950 text-white text-sm">
                {grandTotals.total || '0'}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Official approval stamp representation */}
      {currentReport.status === 'approved' && (
        <div className="flex justify-end pt-2 pr-2">
          <div className="relative border-4 border-rose-500/80 text-rose-550 bg-rose-50/20 rounded-md px-4 py-1.5 font-extrabold uppercase tracking-widest text-center text-xs transform -rotate-2 border-double select-none shadow-xs flex flex-col items-center gap-0.5 leading-none">
            <span className="text-[8px] tracking-normal font-normal normal-case block">Sở Y Tế - BV Đa Khoa</span>
            <span className="text-[11px]">DUYỆT Y CHÍNH THỨC</span>
            <span className="text-[8px] font-mono tracking-normal lowercase block">
              {currentReport.approvedBy ? `${formatDateToDDMMYYYY(new Date().toISOString().split('T')[0])} bởi ${currentReport.approvedBy}` : 'hệ thống HIS'}
            </span>
          </div>
        </div>
      )}

      {/* TIME FRAME REPORT POPUP MODAL */}
      {isExportModalOpen && createPortal(
        <div 
          onClick={() => setIsExportModalOpen(false)}
          className="fixed inset-0 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center z-[100] p-2.5 sm:p-4 transition-all duration-205"
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-xl shadow-2xl border border-slate-205 w-full max-w-4xl max-h-[90vh] sm:max-h-[85vh] overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-155 text-slate-800"
          >
            {/* Modal Header */}
            <div className="bg-slate-900 text-white px-4 py-3 sm:px-5 sm:py-4 flex justify-between items-center shrink-0 gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Database className="w-5 h-5 text-indigo-400 shrink-0" />
                <div className="min-w-0">
                  <h3 className="font-extrabold text-xs sm:text-sm uppercase tracking-wider truncate">Tạo Báo Cáo Tổng Hợp Số Liệu 📊</h3>
                  <p className="text-[10px] text-slate-300 truncate">Tổng hợp danh mục kỹ thuật y sỹ chỉ định toàn khoa cận lâm sàng</p>
                </div>
              </div>
              <button 
                type="button"
                onClick={() => setIsExportModalOpen(false)}
                className="text-slate-400 hover:text-white transition font-black text-lg p-1.5 hover:bg-slate-800 rounded-md cursor-pointer select-none shrink-0"
              >
                ✕
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-3.5 sm:p-5 overflow-y-auto space-y-4 sm:space-y-5 flex-1 min-h-0 bg-slate-50/50">
              {/* Date Interval Selectors */}
              <div className="bg-white border border-slate-200 rounded-lg p-4 grid grid-cols-1 md:grid-cols-2 gap-4 shadow-3xs">
                <div className="space-y-1.5">
                  <label className="text-[10px] uppercase font-black tracking-wide text-slate-500 block">Từ ngày:</label>
                  <div className="relative">
                    <Calendar className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
                    <input 
                      type="date"
                      value={exportStartDate}
                      onChange={(e) => setExportStartDate(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 text-xs border border-slate-250 rounded-lg bg-slate-50 focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-indigo-505 focus:border-indigo-505 font-semibold"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] uppercase font-black tracking-wide text-slate-500 block">Đến ngày:</label>
                  <div className="relative">
                    <Calendar className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
                    <input 
                      type="date"
                      value={exportEndDate}
                      onChange={(e) => setExportEndDate(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 text-xs border border-slate-250 rounded-lg bg-slate-50 focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-indigo-505 focus:border-indigo-505 font-semibold"
                    />
                  </div>
                </div>
              </div>

              {/* Real-time preview list */}
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <h4 className="text-[11px] uppercase tracking-wider font-extrabold text-slate-700 flex items-center gap-1.5">
                    <Eye className="w-3.5 h-3.5 text-indigo-500" />
                    Xem trước số liệu tổng hợp trong khoảng thời gian
                  </h4>
                  <span className="text-[10px] text-slate-500 font-semibold italic bg-slate-100 px-2.5 py-1 rounded-full">
                    Từ {formatDateToDDMMYYYY(exportStartDate)} đến {formatDateToDDMMYYYY(exportEndDate)}
                  </span>
                </div>

                {/* Table Preview */}
                <div className="border-[1.5px] border-slate-300 rounded-lg overflow-auto bg-white shadow-md max-h-[350px]">
                  <table className="w-full min-w-[500px] text-left border-collapse">
                    <thead className="bg-slate-100 sticky top-0 border-b-2 border-slate-300 z-10 text-[10px] font-black uppercase text-slate-700 tracking-wider">
                      <tr className="divide-x divide-slate-300">
                        <th className="px-3 py-2.5">Chỉ tiêu kỹ thuật y khoa</th>
                        <th className="px-2 py-2.5 text-center w-24">Bảo Hiểm (BH)</th>
                        <th className="px-2 py-2.5 text-center w-24">Ngoài Dịch Vụ (ND)</th>
                        <th className="px-2 py-2.5 text-center w-28 bg-slate-200/70">Tổng số</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-300 text-xs text-slate-700">
                      {CATEGORIES.map(category => {
                        const catItems = previewItems.filter(it => it.category === category.key);
                        const catBhSum = catItems.reduce((acc, it) => acc + (it.bh || 0), 0);
                        const catNdSum = catItems.reduce((acc, it) => acc + (it.nd || 0), 0);
                        const catTotal = catBhSum + catNdSum;

                        return (
                          <React.Fragment key={category.key}>
                            {/* Department banner row */}
                            <tr className="bg-slate-100/80 font-extrabold text-[10px] text-slate-900 border-y-[1.5px] border-slate-300 divide-x divide-slate-300">
                              <td className="px-3 py-1.5 uppercase tracking-wide text-indigo-700" style={{ borderLeft: `3px solid ${category.color || '#4f46e5'}` }}>
                                {category.name}
                              </td>
                              <td className="px-2 py-1.5 text-center font-mono">{catBhSum || '-'}</td>
                              <td className="px-2 py-1.5 text-center font-mono">{catNdSum || '-'}</td>
                              <td className="px-2 py-1.5 text-center font-mono bg-slate-200/60 text-indigo-850">{catTotal || '-'}</td>
                            </tr>
                            
                            {/* Items under this category */}
                            {catItems.map(item => {
                              const total = (item.bh || 0) + (item.nd || 0);
                              return (
                                <tr key={item.id} className="hover:bg-sky-50/40 divide-x divide-slate-300 transition duration-75 text-[11px]">
                                  <td className="px-5 py-1.5 text-slate-700 font-medium font-sans">↳ {item.name}</td>
                                  <td className="px-2 py-1.5 text-center font-mono font-semibold text-sky-700">{item.bh || '-'}</td>
                                  <td className="px-2 py-1.5 text-center font-mono font-semibold text-emerald-700">{item.nd || '-'}</td>
                                  <td className="px-2 py-1.5 text-center font-mono font-bold bg-slate-50 text-slate-800">{total || '-'}</td>
                                </tr>
                              );
                            })}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Modal Actions Footer */}
            <div className="bg-slate-50 border-t border-slate-200 px-3.5 py-3 sm:px-5 sm:py-4 flex flex-col-reverse sm:flex-row justify-between gap-2.5 sm:gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setIsExportModalOpen(false)}
                className="px-4 py-2.5 sm:py-2 border border-slate-300 rounded-lg text-slate-700 bg-white hover:bg-slate-50 font-extrabold text-xs transition duration-150 cursor-pointer select-none text-center"
              >
                Hủy bỏ / Quay lại
              </button>
              
              <div className="flex flex-col sm:flex-row flex-wrap gap-2 justify-end">
                {/* EXCEL ACTION */}
                <button
                  type="button"
                  onClick={handleExportCSV}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs transition duration-150 shadow-xs cursor-pointer select-none"
                >
                  <FileDown className="w-4 h-4 text-emerald-100" />
                  Xuất file Excel (.csv) 📄
                </button>

                {/* PDF ACTION */}
                <button
                  type="button"
                  onClick={() => exportConsolidatedReport(exportStartDate, exportEndDate, previewItems, 'pdf')}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs transition duration-150 shadow-xs cursor-pointer select-none"
                >
                  <FileDown className="w-4 h-4 text-indigo-100" />
                  Xuất file PDF 📕
                </button>

                {/* PRINT ACTION */}
                <button
                  type="button"
                  onClick={() => exportConsolidatedReport(exportStartDate, exportEndDate, previewItems, 'print')}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 rounded-lg bg-slate-850 hover:bg-slate-900 text-white font-extrabold text-xs transition duration-150 shadow-xs cursor-pointer select-none"
                >
                  <Printer className="w-4 h-4 text-slate-300 animate-pulse" />
                  In biểu mẫu 🖨️
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* EXCEL IMPORT MULTI-DATE POPUP MODAL */}
      {isExcelImportModalOpen && createPortal(
        <div 
          onClick={() => {
            if (!isImportingProgress) setIsExcelImportModalOpen(false);
          }}
          className="fixed inset-0 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center z-[100] p-2.5 sm:p-4 transition-all duration-205"
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-xl shadow-2xl border border-slate-205 w-full max-w-4xl max-h-[90vh] sm:max-h-[85vh] overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-155 text-slate-800"
          >
            {/* Modal Header */}
            <div className="bg-emerald-700 text-white px-4 py-3 sm:px-5 sm:py-4 flex justify-between items-center shrink-0 gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <UploadCloud className="w-5 h-5 text-emerald-100 shrink-0" />
                <div className="min-w-0">
                  <h3 className="font-extrabold text-xs sm:text-sm uppercase tracking-wider truncate">Nhập dữ liệu báo cáo qua Excel hàng tháng 📂</h3>
                  <p className="text-[10px] text-emerald-100/90 truncate">Dành riêng cho Quản trị viên (Admin) nhập số liệu của nhiều ngày đồng thời</p>
                </div>
              </div>
              <button 
                type="button"
                onClick={() => {
                  if (!isImportingProgress) setIsExcelImportModalOpen(false);
                }}
                className="text-emerald-200 hover:text-white transition font-black text-lg p-1.5 hover:bg-emerald-800 rounded-md cursor-pointer select-none shrink-0"
                disabled={isImportingProgress}
              >
                ✕
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-3.5 sm:p-5 overflow-y-auto space-y-4 sm:space-y-5 flex-1 min-h-0 bg-slate-50/50">
              
              {/* Instructions and Download Template */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2 bg-white rounded-lg p-3.5 border border-slate-200/80 shadow-3xs space-y-2 text-xs">
                  <h4 className="font-extrabold text-[#047857] uppercase text-[10px] tracking-wider flex items-center gap-1.5 font-sans">
                    💡 Hướng dẫn cấu trúc tệp Excel biểu mẫu:
                  </h4>
                  <ul className="list-disc list-inside space-y-1 text-slate-600 pl-1 leading-relaxed">
                    <li><strong>Mẫu 1 (Biểu mẫu dạng lưới giống ảnh):</strong> Cột A chứa Phân loại, Cột B chứa Tên kỹ thuật. Các cột tiếp theo chia cặp BH/ND đại diện cho ngày 1 đến ngày 31 của tháng.</li>
                    <li><strong>Mẫu 2 (Biểu mẫu dạng dòng):</strong> Tự động nhận diện các cột <strong className="text-slate-800">Ngày</strong>, <strong className="text-slate-800">Chỉ tiêu</strong>, <strong className="text-slate-800">BH</strong>, <strong className="text-slate-800">ND</strong>.</li>
                    <li><strong>Tự động so khớp:</strong> So khớp thông minh tên kỹ thuật (ví dụ: "Siêu âm tim", "Nội soi dạ dày"...) với danh mục chuẩn.</li>
                  </ul>
                </div>

                <div className="bg-emerald-50/40 rounded-lg p-3.5 border border-emerald-150 flex flex-col justify-between space-y-2 text-center">
                  <div>
                    <h5 className="font-extrabold text-emerald-850 text-[11px] uppercase tracking-wide">Tải File Excel Mẫu</h5>
                    <p className="text-[10px] text-emerald-800 mt-1 leading-relaxed">Tải biểu mẫu dạng lưới cực kỳ trực quan đúng chuẩn báo cáo thực tế.</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadExcelTemplate}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-650 hover:bg-emerald-700 text-white font-heavy text-xs transition duration-15 shadow-2xs cursor-pointer select-none"
                  >
                    <FileDown className="w-4 h-4 text-emerald-100" />
                    Tải mẫu Excel (.xlsx) 📥
                  </button>
                </div>
              </div>

              {/* Month Selector Container */}
              <div className="bg-indigo-55/60 rounded-xl p-4 border border-indigo-100 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="text-left">
                  <h5 className="font-extrabold text-indigo-950 text-xs uppercase tracking-wide flex items-center gap-1.5">
                    📅 Chọn Tháng Nhập Số Liệu:
                  </h5>
                  <p className="text-[10px] text-indigo-700/90 mt-1">
                    Ngày 1 đến 31 trong file Excel sẽ được hệ thống nạp tương ứng vào tháng/năm này.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
                  <input 
                    type="month"
                    value={importMonth}
                    onChange={(e) => {
                      setImportMonth(e.target.value);
                      // Clear previous results to force re-parse when month changes
                      setParsedReports([]);
                      setImportLogs([]);
                      setImportError(null);
                    }}
                    className="w-full sm:w-48 bg-white border border-slate-250 rounded-lg px-3 py-1.5 text-xs font-bold text-slate-800 focus:outline-none focus:border-indigo-500 shadow-3xs"
                  />
                </div>
              </div>

              {/* Upload Field */}
              <div className="bg-white border-2 border-dashed border-slate-300 hover:border-emerald-500 rounded-xl p-8 transition duration-150 text-center relative max-w-xl mx-auto">
                <input 
                  type="file" 
                  accept=".xlsx, .xls, .csv" 
                  onChange={handleExcelImportFile}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                  disabled={isImportingProgress}
                />
                <div className="space-y-3">
                  <UploadCloud className="w-10 h-10 text-slate-400 mx-auto animate-pulse" />
                  <div>
                    <p className="text-xs font-black text-slate-800">Kéo & thả tệp Excel của bạn vào đây hoặc click để duyệt</p>
                    <p className="text-[10px] text-slate-400 mt-1">Chấp nhận tệp định dạng .xlsx, .xls, .csv</p>
                  </div>
                </div>
              </div>

              {/* Parsing status & Error notifications */}
              {importError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg text-xs font-bold leading-relaxed shadow-3xs">
                  ⚠️ {importError}
                </div>
              )}

              {/* Live import consolidation log */}
              {importLogs.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-[10px] uppercase tracking-wider font-extrabold text-slate-500 block">Nhật ký phân tích dữ liệu:</h4>
                  <div className="bg-slate-900 text-slate-200 font-mono text-[10px] p-4 rounded-lg overflow-y-auto max-h-[160px] space-y-1.5 shadow-inner">
                    {importLogs.map((log, lIdx) => (
                      <div key={lIdx} className={log.includes('✅') ? 'text-emerald-400' : log.includes('⚠️') ? 'text-amber-400' : log.includes('❌') ? 'text-rose-400 font-black' : 'text-slate-300'}>
                        {log}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Parsed daily reports preview list */}
              {parsedReports.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-[10px] uppercase tracking-wider font-extrabold text-slate-700 flex items-center gap-1">
                    📊 Xem trước dữ liệu chuẩn bị nạp vào hệ thống:
                  </h4>
                  <div className="border-[1.5px] border-slate-300 rounded-lg overflow-auto bg-white shadow-md max-h-[220px]">
                    <table className="w-full min-w-[540px] text-left border-collapse text-xs">
                      <thead className="bg-slate-100 sticky top-0 border-b-2 border-slate-300 z-10 text-[9px] font-black uppercase text-slate-700 tracking-wider">
                        <tr className="divide-x divide-slate-300">
                          <th className="px-3 py-2">Ngày kê khai</th>
                          <th className="px-3 py-2 text-center">Trạng thái phê duyệt</th>
                          <th className="px-3 py-2 text-center">Người nạp dữ liệu</th>
                          <th className="px-3 py-2 text-center">Bảo Hiểm (BH)</th>
                          <th className="px-3 py-2 text-center">Dịch Vụ (ND)</th>
                          <th className="px-3 py-2 text-center bg-slate-200">Tổng số ca</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-300 text-[11px] text-slate-700 font-medium font-sans">
                        {parsedReports.sort((a,b)=>a.date.localeCompare(b.date)).map((r) => {
                          const bh = r.items.reduce((s,i)=>s+i.bh,0);
                          const nd = r.items.reduce((s,i)=>s+i.nd,0);
                          return (
                            <tr key={r.date} className="hover:bg-sky-50/40 divide-x divide-slate-300">
                              <td className="px-3 py-1.5 font-bold text-slate-900">{formatDateToDDMMYYYY(r.date)}</td>
                              <td className="px-3 py-1.5 text-center text-[10px] text-emerald-800 font-black uppercase">DUYỆT TỰ ĐỘNG</td>
                              <td className="px-3 py-1.5 text-center text-slate-500">{actorDisplayName}</td>
                              <td className="px-3 py-1.5 text-center font-mono text-sky-700">{bh} ca</td>
                              <td className="px-3 py-1.5 text-center font-mono text-emerald-700">{nd} ca</td>
                              <td className="px-3 py-1.5 text-center font-mono font-bold bg-slate-100 text-slate-800">{bh+nd} ca</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Actions Footer */}
            <div className="bg-slate-50 border-t border-slate-200 px-3.5 py-3 sm:px-5 sm:py-4 flex flex-col-reverse sm:flex-row justify-between sm:items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setIsExcelImportModalOpen(false)}
                className="px-4 py-2.5 sm:py-2 border border-slate-300 rounded-lg text-slate-700 bg-white hover:bg-slate-50 font-extrabold text-xs transition duration-150 cursor-pointer select-none text-center"
                disabled={isImportingProgress}
              >
                Hủy bỏ / Quay lại
              </button>
              
              <button
                type="button"
                onClick={handleExecuteImport}
                disabled={parsedReports.length === 0 || isImportingProgress}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs transition duration-150 shadow-xs cursor-pointer select-none disabled:opacity-50"
              >
                {isImportingProgress ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-emerald-150" />
                    Đang lưu dữ liệu...
                  </>
                ) : (
                  <>
                    <CheckCircle className="w-3.5 h-3.5 text-emerald-100" />
                    Ghi nhận & Phát hành số liệu ({parsedReports.length} ngày) ✅
                  </>
                )}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {confirmSheetSync && createPortal(
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-[20000] animate-fade-in text-slate-800 dark:text-slate-100">
          <div className="bg-white dark:bg-slate-900 rounded-xl max-w-sm w-full p-5 shadow-xl border border-slate-205 dark:border-slate-800 space-y-4 animate-scale-up text-slate-800 dark:text-slate-200">
            <div className="flex items-center gap-3">
              <span className="p-2.5 rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 shrink-0">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </span>
              <h4 className="font-extrabold text-slate-900 dark:text-white text-sm">Xác nhận đồng bộ Google Sheets</h4>
            </div>
            <p className="text-xs text-slate-650 dark:text-slate-400 leading-relaxed font-semibold whitespace-pre-line">
              {(() => {
                const tr = confirmSheetSync.timeRange;
                const datePart = formatDateToDDMMYYYY(syncSelectedDate);
                const overwriteMsg = confirmSheetSync.overwrite
                  ? "Lưu ý: Thao tác sẽ GHI ĐÈ lên các cột số liệu cũ tương ứng trong bảng tính Google Sheets của bạn."
                  : "Lưu ý: Thao tác sẽ chỉ gửi số liệu bổ sung và không ảnh hưởng đến dữ liệu cũ.";

                switch (tr) {
                  case 'day': return `Bạn có chắc chắn muốn đồng bộ số liệu báo cáo Clinis ngày ${datePart} lên Google Sheets?\n\n${overwriteMsg}`;
                  case 'week': return `Bạn có chắc chắn muốn đồng bộ số liệu báo cáo Clinis Tuần chứa ngày ${datePart} lên Google Sheets?\n\n${overwriteMsg}`;
                  case 'month': return `Bạn có chắc chắn muốn đồng bộ số liệu báo cáo Clinis của toàn bộ Tháng ${(new Date(syncSelectedDate).getMonth()+1).toString().padStart(2, '0')}/${new Date(syncSelectedDate).getFullYear()} lên Google Sheets?\n\n${overwriteMsg}`;
                  case 'year': return `Bạn có chắc chắn muốn đồng bộ toàn bộ tất cả báo cáo Clinis của Năm ${new Date(syncSelectedDate).getFullYear()} lên Google Sheets?\n\n${overwriteMsg}`;
                }
              })()}
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setConfirmSheetSync(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 text-xs font-bold transition hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={() => {
                  const { timeRange, overwrite } = confirmSheetSync;
                  setConfirmSheetSync(null);
                  proceedSyncToSheets(timeRange, overwrite);
                }}
                className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-bold transition hover:bg-indigo-700 cursor-pointer"
              >
                Đồng ý
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
  
      {confirmSheetPull && createPortal(
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-[20000] animate-fade-in text-slate-800 dark:text-slate-100">
          <div className="bg-white dark:bg-slate-900 rounded-xl max-w-sm w-full p-5 shadow-xl border border-slate-205 dark:border-slate-800 space-y-4 animate-scale-up text-slate-800 dark:text-slate-200">
            <div className="flex items-center gap-3">
              <span className="p-2.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 shrink-0">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
              </span>
              <h4 className="font-extrabold text-slate-900 dark:text-white text-sm">Xác nhận tải số liệu Google Sheets</h4>
            </div>
            <p className="text-xs text-slate-650 dark:text-slate-400 leading-relaxed font-semibold whitespace-pre-line">
              {(() => {
                const tr = confirmSheetPull.timeRange;
                const datePart = formatDateToDDMMYYYY(syncSelectedDate);
                const overwriteMsg = confirmSheetPull.overwrite
                  ? "Lưu ý: Dữ liệu Clinis các ngày trùng lặp SẼ bị ghi đè và thay thế hoàn toàn."
                  : "Lưu ý: Dữ liệu Clinis các ngày trùng lặp sẽ được GIỮ NGUYÊN và KHÔNG bị ghi đè.";

                switch (tr) {
                  case 'day': return `Bạn có chắc chắn muốn tải số liệu tương ứng ngày ${datePart} từ Google Sheets về phần mềm Clinis?\n\n${overwriteMsg}`;
                  case 'week': return `Bạn có chắc chắn muốn tải số liệu của các ngày trong Tuần chứa ngày ${datePart} từ Google Sheets về phần mềm Clinis?\n\n${overwriteMsg}`;
                  case 'month': return `Bạn có chắc chắn muốn tải toàn bộ số liệu của Tháng ${(new Date(syncSelectedDate).getMonth()+1).toString().padStart(2, '0')}/${new Date(syncSelectedDate).getFullYear()} từ Google Sheets về phần mềm Clinis?\n\n${overwriteMsg}`;
                  case 'year': return `Bạn có chắc chắn muốn tải toàn bộ số liệu của tất cả các trang tính 'Tháng X' của Năm ${new Date(syncSelectedDate).getFullYear()} trên Google Sheets về phần mềm Clinis?\n\n${overwriteMsg}`;
                }
              })()}
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setConfirmSheetPull(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-605 dark:text-slate-300 bg-white dark:bg-slate-900 text-xs font-bold transition hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={async () => {
                  const { timeRange, overwrite } = confirmSheetPull;
                  setConfirmSheetPull(null);
                  await proceedPullFromSheets(timeRange, overwrite);
                }}
                className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold transition hover:bg-emerald-700 cursor-pointer hover:scale-[1.02] active:scale-95"
              >
                Đồng ý
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {isDeleteConfirmOpen && createPortal(
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-[20000] animate-fade-in text-slate-800 dark:text-slate-100">
          <div className="bg-white dark:bg-slate-900 rounded-xl max-w-sm w-full p-5 shadow-xl border border-rose-200 dark:border-rose-950/40 space-y-4 animate-scale-up text-slate-800 dark:text-slate-200">
            <div className="flex items-center gap-3">
              <span className="p-2.5 rounded-full bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 shrink-0">
                <Trash2 className="w-5 h-5 animate-pulse" />
              </span>
              <h4 className="font-extrabold text-slate-900 dark:text-white text-sm">Xác nhận xóa số liệu báo cáo</h4>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed font-semibold">
              Bạn có chắc chắn muốn xóa toàn bộ số liệu báo cáo chuyên môn của ngày <strong className="text-rose-600 dark:text-rose-450">{formatDateToDDMMYYYY(activeDate)}</strong>?
              <br /><br />
              <span className="text-rose-500 dark:text-rose-400 font-bold">⚠️ Lưu ý:</span> Thống kê hoạt động của ngày này sẽ bị xóa khỏi hệ thống Clinis và không thể khôi phục lại.
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setIsDeleteConfirmOpen(false)}
                disabled={isDeletingReport}
                className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-605 dark:text-slate-300 bg-white dark:bg-slate-900 text-xs font-bold transition hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                disabled={isDeletingReport}
                onClick={async () => {
                  if (onDeleteReport) {
                    setIsDeletingReport(true);
                    try {
                      await onDeleteReport(activeDate);
                      setIsDeleteConfirmOpen(false);
                    } catch (err) {
                      console.error(err);
                    } finally {
                      setIsDeletingReport(false);
                    }
                  }
                }}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition hover:bg-rose-700 cursor-pointer hover:scale-[1.02] active:scale-95 flex items-center justify-center"
              >
                {isDeletingReport ? 'Đang xóa...' : 'Xác nhận xóa'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {isSaveConfirmOpen && createPortal(
        <div
          onClick={() => !isSaving && setIsSaveConfirmOpen(false)}
          className="fixed inset-0 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-[20000] animate-fade-in text-slate-800"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl border border-amber-200 space-y-4 animate-scale-up text-left"
          >
            <div className="flex items-start gap-3">
              <span className="p-2.5 rounded-full bg-amber-50 text-amber-600 shrink-0 border border-amber-200">
                <ShieldAlert className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <h4 className="font-extrabold text-slate-900 text-sm">
                  Xác nhận lưu thay đổi số liệu
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Ngày báo cáo: <strong className="text-slate-800">{formatDateToDDMMYYYY(activeDate)}</strong> · Người sửa: <strong className="text-slate-800">{actorDisplayName}</strong>
                </p>
              </div>
            </div>

            {savedReportForActiveDate?.status === 'approved' && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11.5px] text-amber-900 font-medium leading-relaxed">
                {currentUser.role === 'admin' || currentUser.role === 'truongKhoa'
                  ? 'Báo cáo ngày này đã phê duyệt. Sau khi xác nhận, số liệu mới sẽ được cập nhật và giữ trạng thái Đã phê duyệt.'
                  : 'Báo cáo ngày này đã được phê duyệt trước đó. Sau khi xác nhận lưu, số liệu mới sẽ chuyển sang trạng thái Chờ Trưởng khoa phê duyệt lại.'}
              </div>
            )}

            <div className="space-y-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                Chi tiết số liệu thay đổi ({changedReportItems.length} chỉ tiêu)
              </span>

              {changedReportItems.length > 0 ? (
                <div className="max-h-52 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100 bg-slate-50/70">
                  {changedReportItems.map(diff => (
                    <div key={diff.id} className="px-3 py-2 text-xs space-y-1">
                      <div className="font-bold text-slate-900">{diff.name}</div>
                      <div className="flex flex-wrap items-center gap-3 font-mono text-[11px]">
                        {diff.oldBh !== diff.newBh && (
                          <span className="text-sky-700 font-semibold">
                            BH: <span className="line-through text-slate-400">{diff.oldBh}</span> → <strong>{diff.newBh}</strong>
                          </span>
                        )}
                        {diff.oldNd !== diff.newNd && (
                          <span className="text-emerald-700 font-semibold">
                            ND: <span className="line-through text-slate-400">{diff.oldNd}</span> → <strong>{diff.newNd}</strong>
                          </span>
                        )}
                        <span className="text-slate-700 font-semibold">
                          Tổng: <span className="line-through text-slate-400">{diff.oldBh + diff.oldNd}</span> → <strong>{diff.newBh + diff.newNd}</strong>
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-600 font-medium">
                  Chưa có chỉ tiêu nào thay đổi giá trị so với số liệu đang lưu.
                </div>
              )}
            </div>

            {canPushToSheets ? (
              <label className="flex items-start gap-2.5 p-3 rounded-xl border border-sky-200 bg-sky-50/70 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={syncWithGoogleOnSave}
                  onChange={(e) => setSyncWithGoogleOnSave(e.target.checked)}
                  disabled={isSaving}
                  className="mt-0.5 h-4 w-4 rounded border-sky-300 text-sky-600 focus:ring-sky-500 cursor-pointer"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                    <span>Đồng bộ lên Google Sheet sau khi lưu</span>
                    <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                      {hasAppsScriptWebhook ? 'Apps Script Webhook' : googleAccessToken ? 'Google OAuth' : 'Tự động'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                    Cập nhật trực tiếp cột số liệu ngày {formatDateToDDMMYYYY(activeDate)} lên Google Sheets.
                  </p>
                </div>
              </label>
            ) : (
              <div className="flex items-center justify-between gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50 text-[11px] text-slate-600">
                <div className="leading-relaxed">
                  <strong className="text-slate-800 block">Chưa cấu hình đồng bộ ghi Google Sheet</strong>
                  {currentUser.role === 'admin'
                    ? 'Thiết lập Apps Script Webhook hoặc kết nối Google Account để tự động đồng bộ khi lưu.'
                    : 'Số liệu sẽ được lưu nội bộ. Liên hệ quản trị viên để bật Apps Script Webhook.'}
                </div>
                {currentUser.role === 'admin' && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsSaveConfirmOpen(false);
                      setIsGoogleSyncModalOpen(true);
                    }}
                    className="shrink-0 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-sky-700 font-bold hover:bg-sky-50 cursor-pointer"
                  >
                    Cấu hình
                  </button>
                )}
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setIsSaveConfirmOpen(false)}
                disabled={isSaving}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 text-slate-700 bg-white text-xs font-bold transition hover:bg-slate-50 cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => void handleSave(canPushToSheets && syncWithGoogleOnSave)}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold transition cursor-pointer active:scale-95 flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                {canPushToSheets && syncWithGoogleOnSave ? (
                  <UploadCloud className="w-3.5 h-3.5" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                {isSaving
                  ? 'Đang lưu...'
                  : canPushToSheets && syncWithGoogleOnSave
                    ? 'Lưu & Đồng bộ Google Sheet'
                    : 'Xác nhận lưu'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {overwriteWarningDates && createPortal(
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-[20000] animate-fade-in text-slate-800">
          <div className="bg-white rounded-xl max-w-sm w-full p-5 shadow-xl border border-slate-205 space-y-4 animate-scale-up text-left">
            <div className="flex items-start gap-3">
              <span className="p-2.5 rounded-full bg-rose-50 text-rose-600 shrink-0">
                <ShieldAlert className="w-5 h-5 animate-pulse" />
              </span>
              <div>
                <h4 className="font-extrabold text-slate-900 text-sm">Cảnh báo trùng lặp số liệu</h4>
                <p className="text-[11px] text-slate-500 mt-1">
                  Hệ thống phát hiện có <strong className="text-rose-600 font-extrabold">{overwriteWarningDates.length} ngày</strong> trong file Excel đã tồn tại dữ liệu trên ứng dụng:
                </p>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-150 rounded-lg p-2.5 max-h-[100px] overflow-y-auto text-[10px] font-mono text-slate-700 grid grid-cols-2 gap-1 shadow-inner">
              {overwriteWarningDates.sort().map(d => (
                <div key={d} className="flex items-center gap-1.5">
                  <span className="text-rose-500">•</span> {formatDateToDDMMYYYY(d)}
                </div>
              ))}
            </div>

            <p className="text-[11px] text-slate-500 leading-relaxed font-semibold">
              Các ngày này sẽ bị ghi đè hoàn toàn bằng dữ liệu mới từ file Excel. <span className="text-emerald-700 font-bold">Các ngày khác không có trong file vẫn sẽ giữ nguyên vẹn.</span>
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setOverwriteWarningDates(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 text-slate-600 bg-white text-xs font-bold transition hover:bg-slate-50 cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={async () => {
                  const datesToSave = [...parsedReports];
                  setOverwriteWarningDates(null);
                  setIsImportingProgress(true);
                  try {
                    await onBulkSaveReports(datesToSave);
                    setIsExcelImportModalOpen(false);
                    setParsedReports([]);
                    setImportLogs([]);
                  } catch (err: any) {
                    setImportError(err.message || 'Đã xảy ra lỗi khi lưu vào cơ sở dữ liệu.');
                  } finally {
                    setIsImportingProgress(false);
                  }
                }}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition cursor-pointer hover:scale-[1.02] active:scale-95 flex items-center justify-center gap-1"
              >
                Đồng ý ghi đè 💥
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Floating real-time background sync progress widget */}
      {isSyncingSheets && syncProgress && createPortal(
        <div className="fixed bottom-20 md:bottom-5 left-3 right-3 sm:left-auto sm:right-5 bg-slate-900/95 dark:bg-slate-950/95 text-white p-3.5 sm:p-4.5 rounded-xl shadow-2xl border border-indigo-500/30 backdrop-blur-md max-w-sm w-auto sm:w-80 space-y-3 animate-slide-in z-[50000] text-left">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="p-1 rounded bg-indigo-950/80 text-indigo-400">
                <RefreshCw className="w-4 h-4 animate-spin text-indigo-400" />
              </span>
              <span className="text-[10px] font-black tracking-wider uppercase font-sans text-indigo-200">
                Đồng bộ Google Sheets ngầm...
              </span>
            </div>
            <span className="text-[11px] font-mono font-black text-indigo-300 bg-indigo-950 px-2 py-0.5 rounded-full">
              {syncPercent}%
            </span>
          </div>

          <p className="text-[11px] text-slate-200 font-bold leading-relaxed font-sans">
            ⏳ {syncProgress}
          </p>

          <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
            <div 
              className="bg-indigo-500 h-full rounded-full transition-all duration-300 ease-out" 
              style={{ width: `${syncPercent}%` }}
            />
          </div>

          <div className="text-[10px] text-slate-400 font-medium font-sans flex items-center justify-between pt-1 border-t border-slate-800">
            <span>Có thể thao tác tiếp trong khi đồng bộ</span>
            {currentUser.role === 'admin' && (
              <button 
                type="button" 
                onClick={() => setIsGoogleSyncModalOpen(true)}
                className="font-black text-indigo-400 hover:underline cursor-pointer"
              >
                Xem chi tiết ➔
              </button>
            )}
          </div>
        </div>,
        document.body
      )}

      {/* Floating save-triggered Google Sheets sync completion/error toast */}
      {!isSyncingSheets && !isGoogleSyncModalOpen && showSyncResultToast && sheetsSyncMessage && createPortal(
        <div
          className={`fixed bottom-20 md:bottom-5 left-3 right-3 sm:left-auto sm:right-5 p-3.5 sm:p-4 rounded-xl shadow-2xl border max-w-sm w-auto sm:w-88 space-y-2 animate-slide-in z-[50000] text-left bg-white ${
            sheetsSyncMessage.type === 'success'
              ? 'border-emerald-200 text-slate-800'
              : 'border-rose-200 text-slate-800'
          }`}
        >
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              <span
                className={`p-1.5 rounded-lg shrink-0 ${
                  sheetsSyncMessage.type === 'success'
                    ? 'bg-emerald-50 text-emerald-600'
                    : 'bg-rose-50 text-rose-600'
                }`}
              >
                {sheetsSyncMessage.type === 'success' ? (
                  <CheckCircle className="w-4 h-4" />
                ) : (
                  <ShieldAlert className="w-4 h-4" />
                )}
              </span>
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-slate-900">
                  {sheetsSyncMessage.type === 'success'
                    ? 'Lưu & Đồng bộ Google Sheets thành công'
                    : 'Đã lưu nội bộ, đồng bộ Google Sheets lỗi'}
                </p>
                <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed whitespace-pre-line">
                  {sheetsSyncMessage.text}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowSyncResultToast(false)}
              className="text-slate-400 hover:text-slate-600 text-xs font-bold px-1.5 py-0.5 rounded hover:bg-slate-100 cursor-pointer shrink-0"
              aria-label="Đóng thông báo"
            >
              ✕
            </button>
          </div>
          {currentUser.role === 'admin' && (
            <div className="flex justify-end pt-1 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setShowSyncResultToast(false);
                  setIsGoogleSyncModalOpen(true);
                }}
                className="text-[11px] font-bold text-sky-600 hover:underline cursor-pointer"
              >
                Mở bảng chi tiết đồng bộ ➔
              </button>
            </div>
          )}
        </div>,
        document.body
      )}
    </div>
  );
}
