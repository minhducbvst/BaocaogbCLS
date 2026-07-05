export interface GoogleSettings {
  googleAccessToken?: string;
  googleRefreshToken?: string;
  googleClientId?: string;
  googleClientSecret?: string;
  googleTokenRefreshedAt?: number;
  googleSpreadsheetUrl?: string;
  googleApiKey?: string;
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

  const response = await fetch(url, {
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
  const headers = new Headers(options.headers || {});
  
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  
  const currentOptions = { ...options, headers };
  let response = await fetch(url, currentOptions);
  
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
        
        const retryHeaders = new Headers(options.headers || {});
        retryHeaders.set("Authorization", `Bearer ${freshToken}`);
        response = await fetch(url, { ...options, headers: retryHeaders });
      }
    } catch (refreshErr: any) {
      console.error("[googleFetch] Failed to auto-refresh token during retry:", refreshErr?.message || refreshErr);
    }
  }

  // RETRY WITH API KEY IF STILL 401 AND API KEY IS AVAILABLE
  if (response.status === 401 && settings.googleApiKey) {
    try {
      console.log("[googleFetch] Got 401 Unauthorized and cannot refresh/refresh failed. Retrying with Google API Key...");
      let apiKeyUrl = url;
      if (apiKeyUrl.includes("?")) {
        if (!apiKeyUrl.includes("key=")) {
          apiKeyUrl += `&key=${settings.googleApiKey}`;
        }
      } else {
        apiKeyUrl += `?key=${settings.googleApiKey}`;
      }
      const retryHeaders = new Headers(options.headers || {});
      retryHeaders.delete("Authorization"); // Remove expired/invalid Authorization token
      response = await fetch(apiKeyUrl, { ...options, headers: retryHeaders });
    } catch (apiKeyErr: any) {
      console.error("[googleFetch] Failed to retry with Google API Key:", apiKeyErr?.message || apiKeyErr);
    }
  }
  
  return response;
}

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

    if (shouldRefresh) {
      try {
        console.log("[Auto-Connect] Checking and refreshing Google Access Token (expired or missing)...");
        const freshToken = await getFreshAccessToken(
          settings.googleClientId,
          settings.googleClientSecret,
          settings.googleRefreshToken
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
          console.log("[Auto-Connect] Successfully refreshed and saved Google Access Token.");
        }
      } catch (err: any) {
        console.error("[Auto-Connect] Failed to auto-refresh Google token:", err?.message || err);
      }
    }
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
