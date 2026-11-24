import { useState, useEffect } from 'react';
import { resolveSpreadsheetUrlForYear } from '../services/googleSheetsService';

export interface SyncMessage {
  type: 'success' | 'error';
  text: string;
  syncType?: string;
  overwrite?: boolean;
  details?: any;
}

export interface ConfirmSync {
  timeRange: 'day' | 'week' | 'month' | 'year';
  overwrite: boolean;
}

export function useGoogleSheetsSync(
  systemSettings: any,
  currentUser: any,
  activeDate: string,
  onRefreshData?: () => Promise<void> | void
) {
  const [googleAccessToken, setGoogleAccessToken] = useState(() => localStorage.getItem('google_access_token') || '');
  const [googleSpreadsheetUrl, setGoogleSpreadsheetUrl] = useState(() => localStorage.getItem('google_spreadsheet_url') || '');
  const [isGoogleSyncModalOpen, setIsGoogleSyncModalOpen] = useState(false);
  const [sheetsSyncMessage, setSheetsSyncMessage] = useState<SyncMessage | null>(null);
  const [isSyncingSheets, setIsSyncingSheets] = useState(false);
  const [isPullingSheets, setIsPullingSheets] = useState(false);
  const [syncSelectedDate, setSyncSelectedDate] = useState(activeDate);

  const [confirmSheetSync, setConfirmSheetSync] = useState<ConfirmSync | null>(null);
  const [confirmSheetPull, setConfirmSheetPull] = useState<ConfirmSync | null>(null);

  // Background Job States
  const [syncProgress, setSyncProgress] = useState<string>('');
  const [syncPercent, setSyncPercent] = useState<number>(0);
  const [syncJobId, setSyncJobId] = useState<string | null>(null);
  const [syncJobStatus, setSyncJobStatus] = useState<'queued' | 'processing' | 'completed' | 'failed' | null>(null);

  useEffect(() => {
    setSyncSelectedDate(activeDate);
  }, [activeDate]);

  useEffect(() => {
    if (systemSettings) {
      if (systemSettings.googleAccessToken !== undefined && systemSettings.googleAccessToken !== googleAccessToken) {
        setGoogleAccessToken(systemSettings.googleAccessToken);
      }
      if (systemSettings.googleSpreadsheetUrl !== undefined && systemSettings.googleSpreadsheetUrl !== googleSpreadsheetUrl) {
        setGoogleSpreadsheetUrl(systemSettings.googleSpreadsheetUrl);
      }
    }
  }, [systemSettings, googleAccessToken, googleSpreadsheetUrl]);

  const hasAutoRefresh = !!(systemSettings?.googleRefreshToken && systemSettings?.googleClientId && systemSettings?.googleClientSecret);
  const hasApiKey = !!systemSettings?.googleApiKey?.trim();
  const hasAppsScriptWebhook = !!systemSettings?.googleAppsScriptUrl?.trim();
  const isGoogleConnected = !!googleAccessToken || hasAutoRefresh || hasApiKey || hasAppsScriptWebhook;
  const canPushToSheets = !!(googleAccessToken?.trim() || systemSettings?.googleAccessToken?.trim() || hasAutoRefresh || hasAppsScriptWebhook);

  const handleOAuthConnect = (clientId?: any) => {
    const passedClientId = typeof clientId === 'string' ? clientId : '';
    const freshClientId = passedClientId || systemSettings?.googleClientId || '';
    if (typeof freshClientId !== 'string' || !freshClientId.trim()) {
      alert('Vui lòng cấu hình Google Client ID trước trong mục Quản trị hệ thống.');
      return;
    }
    // Save current state to restore after redirect
    localStorage.setItem('oauth_restore_tab', 'report');
    localStorage.setItem('oauth_open_sheets_modal', 'true');

    const redirectUri = window.location.href.split('#')[0]; // Current page minus hash
    const scope = 'https://www.googleapis.com/auth/spreadsheets';
    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${freshClientId.trim()}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=token&scope=${encodeURIComponent(scope)}`;
    
    window.location.href = authUrl;
  };

  const getResolvedSpreadsheetUrlForDate = (targetDateStr: string) => {
    const parsedYear = String(targetDateStr || '').split('-')[0] || String(new Date().getFullYear());
    let localByYear: Record<string, string> = {};
    try {
      const raw = localStorage.getItem('google_spreadsheet_urls_by_year');
      if (raw) localByYear = JSON.parse(raw);
    } catch {}
    const mergedByYear = {
      ...localByYear,
      ...(systemSettings?.googleSpreadsheetUrlsByYear || {})
    };
    const defaultFallback = localStorage.getItem('google_spreadsheet_url') || googleSpreadsheetUrl || systemSettings?.googleSpreadsheetUrl || '';
    return resolveSpreadsheetUrlForYear(parsedYear, {
      googleSpreadsheetUrl: defaultFallback,
      googleSpreadsheetUrlsByYear: mergedByYear
    }, defaultFallback);
  };

  const handleSyncToSheets = (timeRange: 'day' | 'week' | 'month' | 'year', overwrite: boolean) => {
    const freshToken = localStorage.getItem('google_access_token') || '';
    const freshUrl = localStorage.getItem('google_spreadsheet_url') || systemSettings?.googleSpreadsheetUrl || '';
    const resolvedForSelected = getResolvedSpreadsheetUrlForDate(syncSelectedDate || activeDate);

    setGoogleAccessToken(freshToken);
    setGoogleSpreadsheetUrl(freshUrl);

    if (!resolvedForSelected.url.trim() && !freshUrl.trim() && !systemSettings?.googleSpreadsheetUrl && !hasAppsScriptWebhook) {
      setSheetsSyncMessage({ type: 'error', text: 'Vui lòng thiết lập đường dẫn liên kết Google Sheets hoặc Google Apps Script Webhook trong mục Quản trị hệ thống > Đồng bộ Google Sheets.' });
      return;
    }
    if (!freshToken.trim() && !hasAutoRefresh && !systemSettings?.googleAccessToken && !hasAppsScriptWebhook) {
      setSheetsSyncMessage({
        type: 'error',
        text: 'Để đẩy dữ liệu lên Google Sheets mà không cần đăng nhập Google, vui lòng dán Google Apps Script Webhook URL trong mục Quản trị hệ thống > Đồng bộ Google Sheets (hoặc bấm Kết nối Google Account).'
      });
      return;
    }

    setConfirmSheetSync({ timeRange, overwrite });
  };

  const proceedSyncToSheets = async (
    timeRange: 'day' | 'week' | 'month' | 'year',
    overwrite: boolean,
    dateOverride?: string
  ): Promise<boolean> => {
    const targetDate = dateOverride || syncSelectedDate || activeDate;
    setIsSyncingSheets(true);
    setSheetsSyncMessage(null);
    setSyncProgress('Đang gửi yêu cầu đồng bộ...');
    setSyncPercent(5);
    setSyncJobStatus('queued');

    const freshToken = localStorage.getItem('google_access_token') || googleAccessToken || systemSettings?.googleAccessToken || '';
    const resolvedForTarget = getResolvedSpreadsheetUrlForDate(targetDate);
    const freshUrl = resolvedForTarget.url || localStorage.getItem('google_spreadsheet_url') || googleSpreadsheetUrl || systemSettings?.googleSpreadsheetUrl || '';

    try {
      const d = new Date(targetDate);
      const month = d.getMonth() + 1; // 1-12
      const year = d.getFullYear();

      const response = await fetch('/api/sheets/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          month,
          year,
          accessToken: freshToken,
          spreadsheetUrl: freshUrl,
          appsScriptUrl: systemSettings?.googleAppsScriptUrl || '',
          syncAllMonth: timeRange === 'month',
          syncType: timeRange,
          overwrite,
          date: targetDate,
          activeUser: currentUser?.name || currentUser?.departmentName
        })
      });

      const data = await response.json();

      if (response.ok && data.queued && data.jobId) {
        const jobId = data.jobId;
        setSyncJobId(jobId);
        
        let isDone = false;
        let attempts = 0;
        const maxAttempts = 300; // 5 minutes max

        while (!isDone && attempts < maxAttempts) {
          attempts++;
          await new Promise((resolve) => setTimeout(resolve, 1000));

          try {
            const statusRes = await fetch(`/api/sheets/sync-status?jobId=${jobId}`);
            if (statusRes.ok) {
              const jobData = await statusRes.json();
              setSyncProgress(jobData.progress || 'Đang xử lý...');
              setSyncPercent(jobData.percent || 0);
              setSyncJobStatus(jobData.status);

              if (jobData.status === 'completed') {
                isDone = true;
                setSheetsSyncMessage({
                  type: 'success',
                  text: jobData.message || 'Đồng bộ Google Sheets thành công!',
                  syncType: jobData.syncType || timeRange,
                  overwrite: jobData.overwrite !== undefined ? jobData.overwrite : overwrite,
                  details: jobData.details
                });
                return true;
              } else if (jobData.status === 'failed') {
                isDone = true;
                setSheetsSyncMessage({
                  type: 'error',
                  text: jobData.error || 'Lỗi đồng bộ Google Sheets.'
                });
                return false;
              }
            }
          } catch (pollErr) {
            console.error('Error polling sync job status:', pollErr);
          }
        }

        if (attempts >= maxAttempts) {
          setSyncJobStatus('failed');
          setSheetsSyncMessage({
            type: 'error',
            text: 'Tiến trình đồng bộ chạy ngầm quá thời gian phản hồi cho phép.'
          });
          return false;
        }
        return false;
      } else if (response.ok) {
        setSyncJobStatus('completed');
        setSyncPercent(100);
        setSyncProgress('Đồng bộ thành công.');
        setSheetsSyncMessage({
          type: 'success',
          text: data.message || 'Đồng bộ Google Sheets thành công!',
          syncType: data.syncType || timeRange,
          overwrite: data.overwrite !== undefined ? data.overwrite : overwrite,
          details: data.details
        });
        return true;
      } else {
        setSyncJobStatus('failed');
        if (response.status === 401 || data.reauthRequired || (data.error && (data.error.includes("401") || data.error.includes("UNAUTHENTICATED") || data.error.includes("credentials")))) {
          setSheetsSyncMessage({
            type: 'error',
            text: 'Mã Access Token kết nối Google Sheets đã hết hạn hoặc không hợp lệ. Vui lòng vào Quản trị hệ thống > Đồng bộ Google Sheets để kết nối và cấp quyền lại tài khoản Google của bạn.'
          });
        } else {
          setSheetsSyncMessage({
            type: 'error',
            text: data.error || 'Lỗi đồng bộ Google Sheets.'
          });
        }
        return false;
      }
    } catch (err: any) {
      setSyncJobStatus('failed');
      setSheetsSyncMessage({
        type: 'error',
        text: 'Lỗi kết nối mạng: Không thể liên lạc được với máy chủ.'
      });
      return false;
    } finally {
      setIsSyncingSheets(false);
    }
  };

  const handlePullFromSheets = (timeRange: 'day' | 'week' | 'month' | 'year', overwrite: boolean) => {
    const freshToken = localStorage.getItem('google_access_token') || '';
    const freshUrl = localStorage.getItem('google_spreadsheet_url') || '';
    const resolvedForSelected = getResolvedSpreadsheetUrlForDate(syncSelectedDate || activeDate);

    setGoogleAccessToken(freshToken);
    setGoogleSpreadsheetUrl(freshUrl);

    if (!resolvedForSelected.url.trim() && !freshUrl.trim() && !systemSettings?.googleSpreadsheetUrl && !hasAppsScriptWebhook) {
      setSheetsSyncMessage({ type: 'error', text: 'Vui lòng thiết lập đường dẫn liên kết Google Sheets trong mục Quản trị hệ thống > Đồng bộ Google Sheets.' });
      return;
    }
    if (!freshToken.trim() && !hasAutoRefresh && !systemSettings?.googleAccessToken && !hasApiKey && !hasAppsScriptWebhook) {
      setSheetsSyncMessage({
        type: 'error',
        text: 'Vui lòng nhập Google API Key (cho bảng tính công khai), Google Apps Script Webhook, hoặc kết nối tài khoản Google trong mục Quản trị hệ thống > Đồng bộ Google Sheets.'
      });
      return;
    }

    setConfirmSheetPull({ timeRange, overwrite });
  };

  const proceedPullFromSheets = async (timeRange: 'day' | 'week' | 'month' | 'year', overwrite: boolean) => {
    setIsPullingSheets(true);
    setSheetsSyncMessage(null);

    const freshToken = localStorage.getItem('google_access_token') || googleAccessToken;
    const resolvedForSelected = getResolvedSpreadsheetUrlForDate(syncSelectedDate || activeDate);
    const freshUrl = resolvedForSelected.url || localStorage.getItem('google_spreadsheet_url') || googleSpreadsheetUrl;

    try {
      const d = new Date(syncSelectedDate);
      const month = d.getMonth() + 1; // 1-12
      const year = d.getFullYear();

      const response = await fetch('/api/sheets/pull', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          month,
          year,
          accessToken: freshToken,
          spreadsheetUrl: freshUrl,
          apiKey: systemSettings?.googleApiKey || '',
          appsScriptUrl: systemSettings?.googleAppsScriptUrl || '',
          pullAllMonth: timeRange === 'month',
          syncType: timeRange,
          overwrite,
          date: syncSelectedDate,
          activeUser: currentUser?.name
        })
      });

      const data = await response.json();

      if (response.ok) {
        setSheetsSyncMessage({
          type: 'success',
          text: data.message || 'Tải dữ liệu từ Google Sheets thành công!',
          syncType: timeRange,
          details: {
            pulledDates: data.pulledDates || [],
            countUpdated: data.countUpdated,
            countCreated: data.countCreated,
            countSkipped: data.countSkipped
          }
        });
        if (onRefreshData) {
          await onRefreshData();
        }
      } else {
        if (response.status === 401 || data.reauthRequired || (data.error && (data.error.includes("401") || data.error.includes("UNAUTHENTICATED") || data.error.includes("credentials")))) {
          setSheetsSyncMessage({
            type: 'error',
            text: 'Mã Access Token kết nối Google Sheets đã hết hạn hoặc không hợp lệ. Vui lòng vào Quản trị hệ thống > Đồng bộ Google Sheets để kết nối và cấp quyền lại tài khoản Google của bạn.'
          });
        } else {
          setSheetsSyncMessage({
            type: 'error',
            text: data.error || 'Lỗi tải dữ liệu từ Google Sheets.'
          });
        }
      }
    } catch (err: any) {
      setSheetsSyncMessage({
        type: 'error',
        text: 'Lỗi kết nối mạng: Không thể liên lạc được với máy chủ.'
      });
    } finally {
      setIsPullingSheets(false);
    }
  };

  return {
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
    // Background polling states
    syncProgress,
    syncPercent,
    syncJobId,
    syncJobStatus,
    setSyncProgress,
    setSyncPercent,
    setSyncJobStatus
  };
}
