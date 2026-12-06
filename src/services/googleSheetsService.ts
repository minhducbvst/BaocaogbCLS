export interface GoogleSettings {
  googleAccessToken?: string;
  googleRefreshToken?: string;
  googleClientId?: string;
  googleClientSecret?: string;
  googleTokenRefreshedAt?: number;
  googleSpreadsheetUrl?: string;
  googleSpreadsheetUrlsByYear?: Record<string, string>;
  googleApiKey?: string;
  googleAppsScriptUrl?: string;
}

export function extractSpreadsheetId(rawUrlOrId?: string): string {
  const clean = String(rawUrlOrId || '').trim();
  if (!clean) return '';
  const match = clean.match(/\/d\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) {
    return match[1];
  }
  return /^[a-zA-Z0-9-_]+$/.test(clean) ? clean : '';
}

export function resolveSpreadsheetUrlForYear(
  year: number | string | undefined,
  settings?: {
    googleSpreadsheetUrl?: string;
    googleSpreadsheetUrlsByYear?: Record<string, string>;
  } | null,
  fallbackUrl?: string
): { url: string; isYearSpecific: boolean; matchedYear?: string } {
  const yearKey = year !== undefined && year !== null ? String(year).trim() : '';
  const map = settings?.googleSpreadsheetUrlsByYear;
  if (yearKey && map && typeof map === 'object') {
    const yearUrl = String(map[yearKey] || '').trim();
    if (yearUrl) {
      return { url: yearUrl, isYearSpecific: true, matchedYear: yearKey };
    }
  }
  const general = String(fallbackUrl || settings?.googleSpreadsheetUrl || '').trim();
  return { url: general, isYearSpecific: false };
}

function formatFetchError(err: any): string {
  const baseMsg = err?.message || String(err);
  const causeMsg = err?.cause?.message || err?.cause?.code || "";
  if (causeMsg && !baseMsg.includes(String(causeMsg))) {
    return `${baseMsg} (${causeMsg})`;
  }
  return baseMsg;
}

export async function fetchWithRetry(
  url: string,
  options: RequestInit = {},
  maxRetries = 3,
  timeoutMs = 15000
): Promise<Response> {
  let lastError: any = null;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const requestOptions: RequestInit = { ...options };
      if (!requestOptions.signal && typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
        requestOptions.signal = AbortSignal.timeout(timeoutMs);
      }
      return await fetch(url, requestOptions);
    } catch (err: any) {
      lastError = err;
      const detail = formatFetchError(err);
      if (attempt < maxRetries) {
        const delayMs = 800 * attempt;
        console.warn(`[fetchWithRetry] Attempt ${attempt}/${maxRetries} failed (${detail}). Retrying in ${delayMs}ms...`);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      } else {
        const enriched = new Error(detail);
        (enriched as any).cause = err;
        throw enriched;
      }
    }
  }

  throw lastError;
}

export async function getFreshAccessToken(
  clientId: string,
  clientSecret: string,
  refreshToken: string
): Promise<string> {
  const url = "https://oauth2.googleapis.com/token";
  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: "refresh_token"
  });

  const response = await fetchWithRetry(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: body.toString()
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Refresh token request failed with status ${response.status}: ${errText}`);
  }

  const data = await response.json() as any;
  return data.access_token;
}

export async function googleFetch(
  url: string,
  options: RequestInit = {},
  settings: GoogleSettings,
  saveSettingsCallback?: (updatedSettings: Partial<GoogleSettings>) => Promise<void> | void
): Promise<Response> {
  const token = settings.googleAccessToken || "";
  
  // Convert any options.headers format into a clean, plain JS Record object
  const headersObj: Record<string, string> = {};
  if (options.headers) {
    if (options.headers instanceof Headers) {
      options.headers.forEach((value, key) => {
        headersObj[key] = value;
      });
    } else if (Array.isArray(options.headers)) {
      options.headers.forEach(([key, value]) => {
        headersObj[key] = value;
      });
    } else {
      Object.assign(headersObj, options.headers);
    }
  }

  if (token && !headersObj["Authorization"]) {
    headersObj["Authorization"] = `Bearer ${token}`;
  }
  
  // Inject Referer and Origin to bypass Google Cloud restricted API key restrictions
  let referer = typeof process !== "undefined" && process.env ? (process.env.APP_URL || process.env.RENDER_EXTERNAL_URL) : undefined;
  if (!referer) {
    referer = "https://baocaogbcls.onrender.com/";
  }
  if (referer && !referer.endsWith("/")) {
    referer += "/";
  }

  if (referer) {
    delete headersObj["referer"];
    delete headersObj["origin"];
    headersObj["Referer"] = referer;
    try {
      const parsedUrl = new URL(referer);
      headersObj["Origin"] = parsedUrl.origin;
    } catch {
      headersObj["Origin"] = "https://baocaogbcls.onrender.com";
    }
  }
  
  const currentOptions = { ...options, headers: headersObj };
  let response = await fetchWithRetry(url, currentOptions);
  
  const envClientId = typeof process !== "undefined" && process.env ? process.env.GOOGLE_CLIENT_ID : undefined;
  const envClientSecret = typeof process !== "undefined" && process.env ? process.env.GOOGLE_CLIENT_SECRET : undefined;

  const clientId = envClientId || settings.googleClientId || "";
  const clientSecret = envClientSecret || settings.googleClientSecret || "";
  const refreshToken = settings.googleRefreshToken || "";

  if (
    response.status === 401 &&
    refreshToken &&
    clientId &&
    clientSecret
  ) {
    try {
      console.log("[googleFetch] Got 401 Unauthorized from Google API. Attempting automatic token refresh...");
      const freshToken = await getFreshAccessToken(
        clientId,
        clientSecret,
        refreshToken
      );
      if (freshToken) {
        settings.googleAccessToken = freshToken;
        settings.googleTokenRefreshedAt = Date.now();
        if (saveSettingsCallback) {
          await saveSettingsCallback({
            googleAccessToken: freshToken,
            googleTokenRefreshedAt: settings.googleTokenRefreshedAt
          });
        }
        console.log("[googleFetch] Token refreshed successfully. Retrying Google Sheets request...");
        
        const retryHeadersObj: Record<string, string> = { ...headersObj };
        retryHeadersObj["Authorization"] = `Bearer ${freshToken}`;
        if (referer) {
          delete retryHeadersObj["referer"];
          delete retryHeadersObj["origin"];
          retryHeadersObj["Referer"] = referer;
          try {
            const parsedUrl = new URL(referer);
            retryHeadersObj["Origin"] = parsedUrl.origin;
          } catch {
            retryHeadersObj["Origin"] = "https://baocaogbcls.onrender.com";
          }
        }
        response = await fetchWithRetry(url, { ...options, headers: retryHeadersObj });
      }
    } catch (refreshErr: any) {
      console.error("[googleFetch] Failed to auto-refresh token during retry:", refreshErr?.message || refreshErr);
    }
  }

  // RETRY WITH API KEY IF STILL 401 AND API KEY IS AVAILABLE
  if (response.status === 401 && settings.googleApiKey) {
    try {
      console.log("[googleFetch] Attempting fallback with Google API Key...");
      let apiKeyUrl = url;
      if (apiKeyUrl.includes("?")) {
        if (!apiKeyUrl.includes("key=")) {
          apiKeyUrl += `&key=${settings.googleApiKey}`;
        }
      } else {
        apiKeyUrl += `?key=${settings.googleApiKey}`;
      }
      const apiKeyHeadersObj: Record<string, string> = { ...headersObj };
      delete apiKeyHeadersObj["Authorization"]; // Remove expired/invalid Authorization token
      delete apiKeyHeadersObj["authorization"];
      
      if (referer) {
        delete apiKeyHeadersObj["referer"];
        delete apiKeyHeadersObj["origin"];
        apiKeyHeadersObj["Referer"] = referer;
        try {
          const parsedUrl = new URL(referer);
          apiKeyHeadersObj["Origin"] = parsedUrl.origin;
        } catch {
          apiKeyHeadersObj["Origin"] = "https://baocaogbcls.onrender.com";
        }
      }
      const apiKeyResponse = await fetchWithRetry(apiKeyUrl, { ...options, headers: apiKeyHeadersObj });
      if (apiKeyResponse.ok) {
        response = apiKeyResponse;
        // Since fallback with Google API Key succeeded, clear stale access token
        if (settings.googleAccessToken) {
          settings.googleAccessToken = "";
          if (saveSettingsCallback) {
            await saveSettingsCallback({ googleAccessToken: "" });
          }
        }
      } else {
        response = apiKeyResponse;
      }
    } catch (apiKeyErr: any) {
      console.error("[googleFetch] Failed to retry with Google API Key:", apiKeyErr?.message || apiKeyErr);
    }
  }
  
  return response;
}

let activeTokenRefreshPromise: Promise<void> | null = null;
let lastTokenRefreshFailureAt = 0;
const TOKEN_REFRESH_FAILURE_COOLDOWN_MS = 10 * 60 * 1000;

export async function autoRefreshGoogleTokenIfNeeded(
  settings: GoogleSettings,
  saveSettingsCallback?: (updatedSettings: Partial<GoogleSettings>) => Promise<void> | void
): Promise<void> {
  if (
    settings.googleRefreshToken &&
    settings.googleClientId &&
    settings.googleClientSecret
  ) {
    const tokenIsFalsy = !settings.googleAccessToken;
    const refreshedAt = settings.googleTokenRefreshedAt || 0;
    const timeElapsed = Date.now() - refreshedAt;
    const shouldRefresh = tokenIsFalsy || timeElapsed > 50 * 60 * 1000;

    if (!shouldRefresh) return;
    if (Date.now() - lastTokenRefreshFailureAt < TOKEN_REFRESH_FAILURE_COOLDOWN_MS) {
      return;
    }

    if (activeTokenRefreshPromise) {
      return activeTokenRefreshPromise;
    }

    activeTokenRefreshPromise = (async () => {
      try {
        console.log("[Auto-Connect] Checking and refreshing Google Access Token (expired or missing)...");
        const freshToken = await getFreshAccessToken(
          settings.googleClientId!,
          settings.googleClientSecret!,
          settings.googleRefreshToken!
        );
        if (freshToken) {
          lastTokenRefreshFailureAt = 0;
          settings.googleAccessToken = freshToken;
          settings.googleTokenRefreshedAt = Date.now();
          if (saveSettingsCallback) {
            await saveSettingsCallback({
              googleAccessToken: freshToken,
              googleTokenRefreshedAt: settings.googleTokenRefreshedAt
            });
          }
          console.log("[Auto-Connect] Successfully refreshed and saved Google Access Token.");
        }
      } catch (err: any) {
        lastTokenRefreshFailureAt = Date.now();
        console.error("[Auto-Connect] Failed to auto-refresh Google token (cooling down 10m):", err?.message || err);
      } finally {
        activeTokenRefreshPromise = null;
      }
    })();

    return activeTokenRefreshPromise;
  }
}

export const rowMetadata = [
  { row: 7, id: 'sieuAm_tim', group: 'sieuAm' },
  { row: 8, id: 'sieuAm_mach', group: 'sieuAm' },
  { row: 9, id: 'sieuAm_thai4d', group: 'sieuAm' },
  { row: 10, id: 'sieuAm_tongquat', group: 'sieuAm' },
  { row: 11, id: 'sieuAm_danHoi', group: 'sieuAm' },
  { row: 12, id: 'sieuAm_canThiep', group: 'sieuAm' },
  { row: 13, id: null, type: 'sum', group: 'sieuAm' },
  { row: 14, id: 'noiSoi_daDay', group: 'noiSoi' },
  { row: 15, id: 'noiSoi_daiTrucTrang', group: 'noiSoi' },
  { row: 16, id: 'noiSoi_trucTrang', group: 'noiSoi' },
  { row: 17, id: 'noiSoi_sigma', group: 'noiSoi' },
  { row: 18, id: 'noiSoi_thutThao', group: 'noiSoi' },
  { row: 19, id: 'noiSoi_catPolyp', group: 'noiSoi' },
  { row: 20, id: 'noiSoi_clotest', group: 'noiSoi' },
  { row: 21, id: 'noiSoi_gayMeDaDayDaiTrang', group: 'noiSoi' },
  { row: 22, id: 'noiSoi_gayMeDon', group: 'noiSoi' },
  { row: 23, id: null, type: 'sum', group: 'noiSoi' },
  { row: 24, id: 'xQuang_thuong', group: 'xQuang' },
  { row: 25, id: 'xQuang_dacBiet', group: 'xQuang' },
  { row: 26, id: 'xQuang_clvt', group: 'xQuang' },
  { row: 27, id: null, type: 'sum', group: 'xQuang' },
  { row: 28, id: 'dienTim_thuong', group: 'dienTim' },
  { row: 29, id: 'dienTim_luuHuyetNao', group: 'dienTim' },
  { row: 30, id: 'xetNghiem_sinhHoa', group: 'xetNghiem' },
  { row: 31, id: 'xetNghiem_huyetHoc', group: 'xetNghiem' },
  { row: 32, id: 'xetNghiem_nuocTieu', group: 'xetNghiem' },
  { row: 33, id: 'xetNghiem_viSinh', group: 'xetNghiem' },
  { row: 34, id: 'xetNghiem_mienDich', group: 'xetNghiem' },
  { row: 35, id: 'xetNghiem_melatec', group: 'xetNghiem' },
  { row: 36, id: 'xetNghiem_hopeHpv', group: 'xetNghiem' },
  { row: 37, id: 'xetNghiem_hopePap', group: 'xetNghiem' },
  { row: 38, id: 'xetNghiem_teBao', group: 'xetNghiem' },
  { row: 39, id: 'xetNghiem_thinPrep', group: 'xetNghiem' },
  { row: 40, id: null, type: 'sum', group: 'xetNghiem' },
  { row: 41, id: null, type: 'grand_total' }
];

export function getColLetter(idx: number): string {
  let letter = "";
  let temp = idx;
  while (temp >= 0) {
    letter = String.fromCharCode((temp % 26) + 65) + letter;
    temp = Math.floor(temp / 26) - 1;
  }
  return letter;
}

export function formatCellVal(val: any): any {
  if (val === 0 || val === "0" || val === null || val === undefined) {
    return "";
  }
  return Number(val);
}
