import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";
import {
  syncCollection,
  syncSettings,
  saveDocument,
  deleteDocument
} from "./src/utils/firebaseServer";
import {
  getFreshAccessToken as gsGetFreshAccessToken,
  googleFetch as gsGoogleFetch,
  autoRefreshGoogleTokenIfNeeded as gsAutoRefreshGoogleTokenIfNeeded,
  rowMetadata,
  getColLetter,
  formatCellVal
} from "./src/services/googleSheetsService";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json({ limit: "10mb" }));

// Ensure upload directory exists
const UPLOAD_DIR = path.join(process.cwd(), "uploads");
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}
app.use("/uploads", express.static(UPLOAD_DIR));

// Initialize Gemini Client
const geminiApiKey = process.env.GEMINI_API_KEY;
let ai: GoogleGenAI | null = null;

if (geminiApiKey) {
  try {
    ai = new GoogleGenAI({
      apiKey: geminiApiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
    console.log("Gemini API Client initialized successfully.");
  } catch (err) {
    console.error("Failed to initialize Gemini Client:", err);
  }
} else {
  console.warn("GEMINI_API_KEY is not defined. AI automation will run in mock/simulation mode.");
}

// Helper function to call Gemini API with retries and model fallbacks for 503 / 429 / UNAVAILABLE errors
async function generateContentWithRetry(options: {
  model?: string;
  contents: any;
  config?: any;
}, maxRetriesPerModel = 2): Promise<any> {
  if (!ai) {
    throw new Error("Gemini API Client chưa được khởi tạo.");
  }

  const primaryModel = options.model || "gemini-2.5-flash";
  const candidateModels = [
    primaryModel,
    "gemini-2.5-flash",
    "gemini-1.5-flash",
    "gemini-3.5-flash"
  ].filter((m, idx, arr) => arr.indexOf(m) === idx);

  let lastError: any = null;

  for (const model of candidateModels) {
    for (let attempt = 1; attempt <= maxRetriesPerModel; attempt++) {
      try {
        console.log(`[Gemini Retry Helper] Thử nghiệm (lần ${attempt}) với mô hình: ${model}`);
        const response = await ai.models.generateContent({
          ...options,
          model,
        });
        return response;
      } catch (err: any) {
        lastError = err;
        const errStr = String(err?.message || err || "");
        const status = err?.status || err?.statusCode || (errStr.includes("503") ? 503 : 0);
        
        const isTransient = 
          status === 503 ||
          status === 429 ||
          errStr.includes("503") || 
          errStr.includes("429") || 
          errStr.includes("500") || 
          errStr.includes("UNAVAILABLE") || 
          errStr.includes("high demand") || 
          errStr.includes("RESOURCE_EXHAUSTED") || 
          errStr.includes("OVERLOADED");

        console.warn(`[Gemini Retry Helper] Lỗi mô hình ${model} (thử lần ${attempt}/${maxRetriesPerModel}): ${errStr}`);

        if (isTransient && attempt < maxRetriesPerModel) {
          const delayMs = attempt * 1200 + Math.floor(Math.random() * 500);
          console.log(`[Gemini Retry Helper] Tạm dừng ${delayMs}ms trước khi thử lại...`);
          await new Promise(r => setTimeout(r, delayMs));
        } else {
          if (isTransient) {
            break; // Move to next candidate model
          } else {
            throw err; // Non-transient error
          }
        }
      }
    }
  }

  throw lastError || new Error("Tất cả các mô hình AI Gemini hiện đang quá tải do lưu lượng cao.");
}

// In-Memory Database initialized with March 2026 spreadsheet data
let reports = [
  {
    date: '2026-03-01',
    status: 'approved',
    submittedBy: 'KTV. Nguyễn Văn Hùng',
    submittedAt: '2026-03-01T17:30:00Z',
    approvedBy: 'BS. Lê Minh Tâm',
    items: [
      { id: 'sieuAm_tim', name: 'Siêu âm tim', category: 'sieuAm', bh: 4, nd: 3 },
      { id: 'sieuAm_mach', name: 'Siêu âm mạch', category: 'sieuAm', bh: 4, nd: 1 },
      { id: 'sieuAm_thai4d', name: 'Siêu âm thai 4D và đầu dò AD', category: 'sieuAm', bh: 0, nd: 11 },
      { id: 'sieuAm_tongquat', name: 'Siêu âm tổng quát', category: 'sieuAm', bh: 113, nd: 43 },
      { id: 'sieuAm_danHoi', name: 'Siêu âm đàn hồi mô', category: 'sieuAm', bh: 0, nd: 0 },
      { id: 'sieuAm_canThiep', name: 'Siêu âm can thiệp', category: 'sieuAm', bh: 0, nd: 0 },
      { id: 'noiSoi_daDay', name: 'Nội soi dạ dày', category: 'noiSoi', bh: 20, nd: 1 },
      { id: 'noiSoi_daiTrucTrang', name: 'Nội soi đại trực tràng', category: 'noiSoi', bh: 11, nd: 0 },
      { id: 'noiSoi_trucTrang', name: 'Nội soi trực tràng', category: 'noiSoi', bh: 0, nd: 0 },
      { id: 'noiSoi_sigma', name: 'Nội soi đại tràng Sigma', category: 'noiSoi', bh: 0, nd: 0 },
      { id: 'noiSoi_thutThao', name: 'Thụt tháo', category: 'noiSoi', bh: 0, nd: 11 },
      { id: 'noiSoi_catPolyp', name: 'Cắt polyp', category: 'noiSoi', bh: 0, nd: 0 },
      { id: 'noiSoi_clotest', name: 'Clotest H.pylori', category: 'noiSoi', bh: 0, nd: 20 },
      { id: 'noiSoi_gayMeDaDayDaiTrang', name: 'Dịch vụ gây mê Dạ dày + Đại tràng', category: 'noiSoi', bh: 0, nd: 7 },
      { id: 'noiSoi_gayMeDon', name: 'Dịch vụ gây mê ( Đơn )', category: 'noiSoi', bh: 0, nd: 5 },
      { id: 'xQuang_thuong', name: 'X quang', category: 'xQuang', bh: 123, nd: 27 },
      { id: 'xQuang_dacBiet', name: 'Xquang đặc biệt', category: 'xQuang', bh: 0, nd: 0 },
      { id: 'xQuang_clvt', name: 'CLVT (CT-Scan)', category: 'xQuang', bh: 0, nd: 3 },
      { id: 'dienTim_thuong', name: 'Điện tim', category: 'dienTimLHN', bh: 19, nd: 0 },
      { id: 'dienTim_luuHuyetNao', name: 'Lưu huyết não', category: 'dienTimLHN', bh: 0, nd: 3 },
      { id: 'xetNghiem_sinhHoa', name: 'Sinh hóa', category: 'xetNghiem', bh: 395, nd: 268 },
      { id: 'xetNghiem_huyetHoc', name: 'Huyết học', category: 'xetNghiem', bh: 94, nd: 28 },
      { id: 'xetNghiem_nuocTieu', name: 'Nước tiểu', category: 'xetNghiem', bh: 42, nd: 22 },
      { id: 'xetNghiem_viSinh', name: 'Vi sinh', category: 'xetNghiem', bh: 12, nd: 94 },
      { id: 'xetNghiem_mienDich', name: 'Miễn dịch', category: 'xetNghiem', bh: 0, nd: 34 },
      { id: 'xetNghiem_melatec', name: 'Gửi liên kết Melatec', category: 'xetNghiem', bh: 0, nd: 13 },
      { id: 'xetNghiem_hopeHpv', name: 'Gửi liên kết trung tâm Hope (HPV)', category: 'xetNghiem', bh: 0, nd: 2 },
      { id: 'xetNghiem_hopePap', name: 'Gửi liên kết trung tâm Hope (PaP)', category: 'xetNghiem', bh: 0, nd: 0 },
      { id: 'xetNghiem_teBao', name: 'Tế bào', category: 'xetNghiem', bh: 0, nd: 2 },
      { id: 'xetNghiem_thinPrep', name: 'Thin prep', category: 'xetNghiem', bh: 0, nd: 0 },
    ]
  },
  {
    date: '2026-03-02',
    status: 'approved',
    submittedBy: 'KTV. Nguyễn Văn Hùng',
    submittedAt: '2026-03-02T17:15:00Z',
    approvedBy: 'BS. Lê Minh Tâm',
    items: [
      { id: 'sieuAm_tim', name: 'Siêu âm tim', category: 'sieuAm', bh: 17, nd: 4 },
      { id: 'sieuAm_mach', name: 'Siêu âm mạch', category: 'sieuAm', bh: 1, nd: 1 },
      { id: 'sieuAm_thai4d', name: 'Siêu âm thai 4D và đầu dò AD', category: 'sieuAm', bh: 0, nd: 12 },
      { id: 'sieuAm_tongquat', name: 'Siêu âm tổng quát', category: 'sieuAm', bh: 133, nd: 9 },
      { id: 'sieuAm_danHoi', name: 'Siêu âm đàn hồi mô', category: 'sieuAm', bh: 0, nd: 0 },
      { id: 'sieuAm_canThiep', name: 'Siêu âm can thiệp', category: 'sieuAm', bh: 0, nd: 0 },
      { id: 'noiSoi_daDay', name: 'Nội soi dạ dày', category: 'noiSoi', bh: 16, nd: 0 },
      { id: 'noiSoi_daiTrucTrang', name: 'Nội soi đại trực tràng', category: 'noiSoi', bh: 6, nd: 0 },
      { id: 'noiSoi_trucTrang', name: 'Nội soi trực tràng', category: 'noiSoi', bh: 2, nd: 0 },
      { id: 'noiSoi_sigma', name: 'Nội soi đại tràng Sigma', category: 'noiSoi', bh: 0, nd: 0 },
      { id: 'noiSoi_thutThao', name: 'Thụt tháo', category: 'noiSoi', bh: 0, nd: 8 },
      { id: 'noiSoi_catPolyp', name: 'Cắt polyp', category: 'noiSoi', bh: 0, nd: 0 },
      { id: 'noiSoi_clotest', name: 'Clotest H.pylori', category: 'noiSoi', bh: 0, nd: 16 },
      { id: 'noiSoi_gayMeDaDayDaiTrang', name: 'Dịch vụ gây mê Dạ dày + Đại tràng', category: 'noiSoi', bh: 0, nd: 5 },
      { id: 'noiSoi_gayMeDon', name: 'Dịch vụ gây mê ( Đơn )', category: 'noiSoi', bh: 0, nd: 3 },
      { id: 'xQuang_thuong', name: 'X quang', category: 'xQuang', bh: 138, nd: 29 },
      { id: 'xQuang_dacBiet', name: 'Xquang đặc biệt', category: 'xQuang', bh: 0, nd: 0 },
      { id: 'xQuang_clvt', name: 'CLVT (CT-Scan)', category: 'xQuang', bh: 0, nd: 7 },
      { id: 'dienTim_thuong', name: 'Điện tim', category: 'dienTimLHN', bh: 48, nd: 0 },
      { id: 'dienTim_luuHuyetNao', name: 'Lưu huyết não', category: 'dienTimLHN', bh: 0, nd: 7 },
      { id: 'xetNghiem_sinhHoa', name: 'Sinh hóa', category: 'xetNghiem', bh: 497, nd: 250 },
      { id: 'xetNghiem_huyetHoc', name: 'Huyết học', category: 'xetNghiem', bh: 89, nd: 31 },
      { id: 'xetNghiem_nuocTieu', name: 'Nước tiểu', category: 'xetNghiem', bh: 55, nd: 27 },
      { id: 'xetNghiem_viSinh', name: 'Vi sinh', category: 'xetNghiem', bh: 7, nd: 115 },
      { id: 'xetNghiem_mienDich', name: 'Miễn dịch', category: 'xetNghiem', bh: 0, nd: 3 },
      { id: 'xetNghiem_melatec', name: 'Gửi liên kết Melatec', category: 'xetNghiem', bh: 0, nd: 9 },
      { id: 'xetNghiem_hopeHpv', name: 'Gửi liên kết trung tâm Hope (HPV)', category: 'xetNghiem', bh: 0, nd: 3 },
      { id: 'xetNghiem_hopePap', name: 'Gửi liên kết trung tâm Hope (PaP)', category: 'xetNghiem', bh: 0, nd: 0 },
      { id: 'xetNghiem_teBao', name: 'Tế bào', category: 'xetNghiem', bh: 0, nd: 0 },
      { id: 'xetNghiem_thinPrep', name: 'Thin prep', category: 'xetNghiem', bh: 0, nd: 0 },
    ]
  },
  {
    date: '2026-03-03',
    status: 'approved',
    submittedBy: 'KTV. Nguyễn Văn Hùng',
    submittedAt: '2026-03-03T17:10:00Z',
    approvedBy: 'BS. Lê Minh Tâm',
    items: [
      { id: 'sieuAm_tim', name: 'Siêu âm tim', category: 'sieuAm', bh: 18, nd: 4 },
      { id: 'sieuAm_mach', name: 'Siêu âm mạch', category: 'sieuAm', bh: 1, nd: 1 },
      { id: 'sieuAm_thai4d', name: 'Siêu âm thai 4D và đầu dò AD', category: 'sieuAm', bh: 0, nd: 7 },
      { id: 'sieuAm_tongquat', name: 'Siêu âm tổng quát', category: 'sieuAm', bh: 93, nd: 11 },
      { id: 'sieuAm_danHoi', name: 'Siêu âm đàn hồi mô', category: 'sieuAm', bh: 0, nd: 0 },
      { id: 'sieuAm_canThiep', name: 'Siêu âm can thiệp', category: 'sieuAm', bh: 0, nd: 0 },
      { id: 'noiSoi_daDay', name: 'Nội soi dạ dày', category: 'noiSoi', bh: 6, nd: 0 },
      { id: 'noiSoi_daiTrucTrang', name: 'Nội soi đại trực tràng', category: 'noiSoi', bh: 1, nd: 0 },
      { id: 'noiSoi_trucTrang', name: 'Nội soi trực tràng', category: 'noiSoi', bh: 0, nd: 0 },
      { id: 'noiSoi_sigma', name: 'Nội soi đại tràng Sigma', category: 'noiSoi', bh: 0, nd: 0 },
      { id: 'noiSoi_thutThao', name: 'Thụt tháo', category: 'noiSoi', bh: 0, nd: 1 },
      { id: 'noiSoi_catPolyp', name: 'Cắt polyp', category: 'noiSoi', bh: 0, nd: 0 },
      { id: 'noiSoi_clotest', name: 'Clotest H.pylori', category: 'noiSoi', bh: 0, nd: 5 },
      { id: 'noiSoi_gayMeDaDayDaiTrang', name: 'Dịch vụ gây mê Dạ dày + Đại tràng', category: 'noiSoi', bh: 0, nd: 0 },
      { id: 'noiSoi_gayMeDon', name: 'Dịch vụ gây mê ( Đơn )', category: 'noiSoi', bh: 0, nd: 2 },
      { id: 'xQuang_thuong', name: 'X quang', category: 'xQuang', bh: 103, nd: 31 },
      { id: 'xQuang_dacBiet', name: 'Xquang đặc biệt', category: 'xQuang', bh: 0, nd: 0 },
      { id: 'xQuang_clvt', name: 'CLVT (CT-Scan)', category: 'xQuang', bh: 0, nd: 2 },
      { id: 'dienTim_thuong', name: 'Điện tim', category: 'dienTimLHN', bh: 45, nd: 0 },
      { id: 'dienTim_luuHuyetNao', name: 'Lưu huyết não', category: 'dienTimLHN', bh: 0, nd: 3 },
      { id: 'xetNghiem_sinhHoa', name: 'Sinh hóa', category: 'xetNghiem', bh: 428, nd: 217 },
      { id: 'xetNghiem_huyetHoc', name: 'Huyết học', category: 'xetNghiem', bh: 74, nd: 31 },
      { id: 'xetNghiem_nuocTieu', name: 'Nước tiểu', category: 'xetNghiem', bh: 50, nd: 24 },
      { id: 'xetNghiem_viSinh', name: 'Vi sinh', category: 'xetNghiem', bh: 4, nd: 84 },
      { id: 'xetNghiem_mienDich', name: 'Miễn dịch', category: 'xetNghiem', bh: 0, nd: 11 },
      { id: 'xetNghiem_melatec', name: 'Gửi liên kết Melatec', category: 'xetNghiem', bh: 0, nd: 5 },
      { id: 'xetNghiem_hopeHpv', name: 'Gửi liên kết trung tâm Hope (HPV)', category: 'xetNghiem', bh: 0, nd: 3 },
      { id: 'xetNghiem_hopePap', name: 'Gửi liên kết trung tâm Hope (PaP)', category: 'xetNghiem', bh: 0, nd: 0 },
      { id: 'xetNghiem_teBao', name: 'Tế bào', category: 'xetNghiem', bh: 0, nd: 0 },
      { id: 'xetNghiem_thinPrep', name: 'Thin prep', category: 'xetNghiem', bh: 0, nd: 0 },
    ]
  },
  {
    date: '2026-03-04',
    status: 'approved',
    submittedBy: 'KTV. Nguyễn Văn Hùng',
    submittedAt: '2026-03-04T17:22:00Z',
    approvedBy: 'BS. Lê Minh Tâm',
    items: [
      { id: 'sieuAm_tim', name: 'Siêu âm tim', category: 'sieuAm', bh: 16, nd: 4 },
      { id: 'sieuAm_mach', name: 'Siêu âm mạch', category: 'sieuAm', bh: 2, nd: 1 },
      { id: 'sieuAm_thai4d', name: 'Siêu âm thai 4D và đầu dò AD', category: 'sieuAm', bh: 0, nd: 9 },
      { id: 'sieuAm_tongquat', name: 'Siêu âm tổng quát', category: 'sieuAm', bh: 116, nd: 17 },
      { id: 'sieuAm_danHoi', name: 'Siêu âm đàn hồi mô', category: 'sieuAm', bh: 0, nd: 0 },
      { id: 'sieuAm_canThiep', name: 'Siêu âm can thiệp', category: 'sieuAm', bh: 0, nd: 0 },
      { id: 'noiSoi_daDay', name: 'Nội soi dạ dày', category: 'noiSoi', bh: 10, nd: 3 },
      { id: 'noiSoi_daiTrucTrang', name: 'Nội soi đại trực tràng', category: 'noiSoi', bh: 5, nd: 0 },
      { id: 'noiSoi_trucTrang', name: 'Nội soi trực tràng', category: 'noiSoi', bh: 0, nd: 0 },
      { id: 'noiSoi_sigma', name: 'Nội soi đại tràng Sigma', category: 'noiSoi', bh: 1, nd: 0 },
      { id: 'noiSoi_thutThao', name: 'Thụt tháo', category: 'noiSoi', bh: 0, nd: 5 },
      { id: 'noiSoi_catPolyp', name: 'Cắt polyp', category: 'noiSoi', bh: 0, nd: 1 },
      { id: 'noiSoi_clotest', name: 'Clotest H.pylori', category: 'noiSoi', bh: 0, nd: 12 },
      { id: 'noiSoi_gayMeDaDayDaiTrang', name: 'Dịch vụ gây mê Dạ dày + Đại tràng', category: 'noiSoi', bh: 0, nd: 3 },
      { id: 'noiSoi_gayMeDon', name: 'Dịch vụ gây mê ( Đơn )', category: 'noiSoi', bh: 0, nd: 4 },
      { id: 'xQuang_thuong', name: 'X quang', category: 'xQuang', bh: 124, nd: 30 },
      { id: 'xQuang_dacBiet', name: 'Xquang đặc biệt', category: 'xQuang', bh: 0, nd: 0 },
      { id: 'xQuang_clvt', name: 'CLVT (CT-Scan)', category: 'xQuang', bh: 0, nd: 6 },
      { id: 'dienTim_thuong', name: 'Điện tim', category: 'dienTimLHN', bh: 58, nd: 0 },
      { id: 'dienTim_luuHuyetNao', name: 'Lưu huyết não', category: 'dienTimLHN', bh: 0, nd: 5 },
      { id: 'xetNghiem_sinhHoa', name: 'Sinh hóa', category: 'xetNghiem', bh: 487, nd: 263 },
      { id: 'xetNghiem_huyetHoc', name: 'Huyết học', category: 'xetNghiem', bh: 108, nd: 36 },
      { id: 'xetNghiem_nuocTieu', name: 'Nước tiểu', category: 'xetNghiem', bh: 61, nd: 33 },
      { id: 'xetNghiem_viSinh', name: 'Vi sinh', category: 'xetNghiem', bh: 6, nd: 76 },
      { id: 'xetNghiem_mienDich', name: 'Miễn dịch', category: 'xetNghiem', bh: 0, nd: 12 },
      { id: 'xetNghiem_melatec', name: 'Gửi liên kết Melatec', category: 'xetNghiem', bh: 0, nd: 4 },
      { id: 'xetNghiem_hopeHpv', name: 'Gửi liên kết trung tâm Hope (HPV)', category: 'xetNghiem', bh: 0, nd: 2 },
      { id: 'xetNghiem_hopePap', name: 'Gửi liên kết trung tâm Hope (PaP)', category: 'xetNghiem', bh: 0, nd: 2 },
      { id: 'xetNghiem_teBao', name: 'Tế bào', category: 'xetNghiem', bh: 0, nd: 0 },
      { id: 'xetNghiem_thinPrep', name: 'Thin prep', category: 'xetNghiem', bh: 0, nd: 2 },
    ]
  },
  {
    date: '2026-03-15',
    status: 'approved',
    submittedBy: 'KTV. Nguyễn Văn Hùng',
    submittedAt: '2026-03-15T17:20:00Z',
    approvedBy: 'BS. Lê Minh Tâm',
    items: [
      { id: 'sieuAm_tim', name: 'Siêu âm tim', category: 'sieuAm', bh: 2, nd: 3 },
      { id: 'sieuAm_mach', name: 'Siêu âm mạch', category: 'sieuAm', bh: 0, nd: 3 },
      { id: 'sieuAm_thai4d', name: 'Siêu âm thai 4D và đầu dò AD', category: 'sieuAm', bh: 0, nd: 10 },
      { id: 'sieuAm_tongquat', name: 'Siêu âm tổng quát', category: 'sieuAm', bh: 144, nd: 35 },
      { id: 'sieuAm_danHoi', name: 'Siêu âm đàn hồi mô', category: 'sieuAm', bh: 0, nd: 3 },
      { id: 'sieuAm_canThiep', name: 'Siêu âm can thiệp', category: 'sieuAm', bh: 0, nd: 0 },
      { id: 'noiSoi_daDay', name: 'Nội soi dạ dày', category: 'noiSoi', bh: 17, nd: 3 },
      { id: 'noiSoi_daiTrucTrang', name: 'Nội soi đại trực tràng', category: 'noiSoi', bh: 12, nd: 0 },
      { id: 'noiSoi_trucTrang', name: 'Nội soi trực tràng', category: 'noiSoi', bh: 0, nd: 0 },
      { id: 'noiSoi_sigma', name: 'Nội soi đại tràng Sigma', category: 'noiSoi', bh: 0, nd: 0 },
      { id: 'noiSoi_thutThao', name: 'Thụt tháo', category: 'noiSoi', bh: 0, nd: 10 },
      { id: 'noiSoi_catPolyp', name: 'Cắt polyp', category: 'noiSoi', bh: 0, nd: 0 },
      { id: 'noiSoi_clotest', name: 'Clotest H.pylori', category: 'noiSoi', bh: 0, nd: 20 },
      { id: 'noiSoi_gayMeDaDayDaiTrang', name: 'Dịch vụ gây mê Dạ dày + Đại tràng', category: 'noiSoi', bh: 0, nd: 6 },
      { id: 'noiSoi_gayMeDon', name: 'Dịch vụ gây mê ( Đơn )', category: 'noiSoi', bh: 0, nd: 5 },
      { id: 'xQuang_thuong', name: 'X quang', category: 'xQuang', bh: 143, nd: 10 },
      { id: 'xQuang_dacBiet', name: 'Xquang đặc biệt', category: 'xQuang', bh: 0, nd: 0 },
      { id: 'xQuang_clvt', name: 'CLVT (CT-Scan)', category: 'xQuang', bh: 0, nd: 10 },
      { id: 'dienTim_thuong', name: 'Điện tim', category: 'dienTimLHN', bh: 30, nd: 0 },
      { id: 'dienTim_luuHuyetNao', name: 'Lưu huyết não', category: 'dienTimLHN', bh: 0, nd: 2 },
      { id: 'xetNghiem_sinhHoa', name: 'Sinh hóa', category: 'xetNghiem', bh: 284, nd: 103 },
      { id: 'xetNghiem_huyetHoc', name: 'Huyết học', category: 'xetNghiem', bh: 76, nd: 9 },
      { id: 'xetNghiem_nuocTieu', name: 'Nước tiểu', category: 'xetNghiem', bh: 38, nd: 7 },
      { id: 'xetNghiem_viSinh', name: 'Vi sinh', category: 'xetNghiem', bh: 23, nd: 80 },
      { id: 'xetNghiem_mienDich', name: 'Miễn dịch', category: 'xetNghiem', bh: 0, nd: 8 },
      { id: 'xetNghiem_melatec', name: 'Gửi liên kết Melatec', category: 'xetNghiem', bh: 0, nd: 14 },
      { id: 'xetNghiem_hopeHpv', name: 'Gửi liên kết trung tâm Hope (HPV)', category: 'xetNghiem', bh: 0, nd: 4 },
      { id: 'xetNghiem_hopePap', name: 'Gửi liên kết trung tâm Hope (PaP)', category: 'xetNghiem', bh: 0, nd: 0 },
      { id: 'xetNghiem_teBao', name: 'Tế bào', category: 'xetNghiem', bh: 0, nd: 1 },
      { id: 'xetNghiem_thinPrep', name: 'Thin prep', category: 'xetNghiem', bh: 0, nd: 5 },
    ]
  },
  {
    date: '2026-03-16',
    status: 'approved',
    submittedBy: 'KTV. Nguyễn Văn Hùng',
    submittedAt: '2026-03-16T17:15:00Z',
    approvedBy: 'BS. Lê Minh Tâm',
    items: [
      { id: 'sieuAm_tim', name: 'Siêu âm tim', category: 'sieuAm', bh: 22, nd: 0 },
      { id: 'sieuAm_mach', name: 'Siêu âm mạch', category: 'sieuAm', bh: 4, nd: 1 },
      { id: 'sieuAm_thai4d', name: 'Siêu âm thai 4D và đầu dò AD', category: 'sieuAm', bh: 0, nd: 10 },
      { id: 'sieuAm_tongquat', name: 'Siêu âm tổng quát', category: 'sieuAm', bh: 159, nd: 21 },
      { id: 'sieuAm_danHoi', name: 'Siêu âm đàn hồi mô', category: 'sieuAm', bh: 0, nd: 1 },
      { id: 'sieuAm_canThiep', name: 'Siêu âm can thiệp', category: 'sieuAm', bh: 0, nd: 0 },
      { id: 'noiSoi_daDay', name: 'Nội soi dạ dày', category: 'noiSoi', bh: 16, nd: 0 },
      { id: 'noiSoi_daiTrucTrang', name: 'Nội soi đại trực tràng', category: 'noiSoi', bh: 7, nd: 0 },
      { id: 'noiSoi_trucTrang', name: 'Nội soi trực tràng', category: 'noiSoi', bh: 0, nd: 0 },
      { id: 'noiSoi_sigma', name: 'Nội soi đại tràng Sigma', category: 'noiSoi', bh: 0, nd: 0 },
      { id: 'noiSoi_thutThao', name: 'Thụt tháo', category: 'noiSoi', bh: 0, nd: 6 },
      { id: 'noiSoi_catPolyp', name: 'Cắt polyp', category: 'noiSoi', bh: 0, nd: 1 },
      { id: 'noiSoi_clotest', name: 'Clotest H.pylori', category: 'noiSoi', bh: 0, nd: 15 },
      { id: 'noiSoi_gayMeDaDayDaiTrang', name: 'Dịch vụ gây mê Dạ dày + Đại tràng', category: 'noiSoi', bh: 0, nd: 4 },
      { id: 'noiSoi_gayMeDon', name: 'Dịch vụ gây mê ( Đơn )', category: 'noiSoi', bh: 0, nd: 6 },
      { id: 'xQuang_thuong', name: 'X quang', category: 'xQuang', bh: 167, nd: 32 },
      { id: 'xQuang_dacBiet', name: 'Xquang đặc biệt', category: 'xQuang', bh: 0, nd: 0 },
      { id: 'xQuang_clvt', name: 'CLVT (CT-Scan)', category: 'xQuang', bh: 1, nd: 9 },
      { id: 'dienTim_thuong', name: 'Điện tim', category: 'dienTimLHN', bh: 50, nd: 0 },
      { id: 'dienTim_luuHuyetNao', name: 'Lưu huyết não', category: 'dienTimLHN', bh: 0, nd: 3 },
      { id: 'xetNghiem_sinhHoa', name: 'Sinh hóa', category: 'xetNghiem', bh: 555, nd: 214 },
      { id: 'xetNghiem_huyetHoc', name: 'Huyết học', category: 'xetNghiem', bh: 102, nd: 26 },
      { id: 'xetNghiem_nuocTieu', name: 'Nước tiểu', category: 'xetNghiem', bh: 74, nd: 22 },
      { id: 'xetNghiem_viSinh', name: 'Vi sinh', category: 'xetNghiem', bh: 11, nd: 96 },
      { id: 'xetNghiem_mienDich', name: 'Miễn dịch', category: 'xetNghiem', bh: 0, nd: 4 },
      { id: 'xetNghiem_melatec', name: 'Gửi liên kết Melatec', category: 'xetNghiem', bh: 0, nd: 5 },
      { id: 'xetNghiem_hopeHpv', name: 'Gửi liên kết trung tâm Hope (HPV)', category: 'xetNghiem', bh: 0, nd: 3 },
      { id: 'xetNghiem_hopePap', name: 'Gửi liên kết trung tâm Hope (PaP)', category: 'xetNghiem', bh: 0, nd: 2 },
      { id: 'xetNghiem_teBao', name: 'Tế bào', category: 'xetNghiem', bh: 0, nd: 0 },
      { id: 'xetNghiem_thinPrep', name: 'Thin prep', category: 'xetNghiem', bh: 0, nd: 3 },
    ]
  },
  {
    date: '2026-03-17',
    status: 'submitted',
    submittedBy: 'KTV. Nguyễn Văn Hùng',
    submittedAt: '2026-03-17T17:05:00Z',
    items: [
      { id: 'sieuAm_tim', name: 'Siêu âm tim', category: 'sieuAm', bh: 15, nd: 2 },
      { id: 'sieuAm_mach', name: 'Siêu âm mạch', category: 'sieuAm', bh: 3, nd: 1 },
      { id: 'sieuAm_thai4d', name: 'Siêu âm thai 4D và đầu dò AD', category: 'sieuAm', bh: 0, nd: 8 },
      { id: 'sieuAm_tongquat', name: 'Siêu âm tổng quát', category: 'sieuAm', bh: 120, nd: 25 },
      { id: 'sieuAm_danHoi', name: 'Siêu âm đàn hồi mô', category: 'sieuAm', bh: 0, nd: 1 },
      { id: 'sieuAm_canThiep', name: 'Siêu âm can thiệp', category: 'sieuAm', bh: 0, nd: 0 },
      { id: 'noiSoi_daDay', name: 'Nội soi dạ dày', category: 'noiSoi', bh: 12, nd: 1 },
      { id: 'noiSoi_daiTrucTrang', name: 'Nội soi đại trực tràng', category: 'noiSoi', bh: 5, nd: 1 },
      { id: 'noiSoi_trucTrang', name: 'Nội soi trực tràng', category: 'noiSoi', bh: 1, nd: 0 },
      { id: 'noiSoi_sigma', name: 'Nội soi đại tràng Sigma', category: 'noiSoi', bh: 0, nd: 0 },
      { id: 'noiSoi_thutThao', name: 'Thụt tháo', category: 'noiSoi', bh: 0, nd: 4 },
      { id: 'noiSoi_catPolyp', name: 'Cắt polyp', category: 'noiSoi', bh: 0, nd: 0 },
      { id: 'noiSoi_clotest', name: 'Clotest H.pylori', category: 'noiSoi', bh: 0, nd: 10 },
      { id: 'noiSoi_gayMeDaDayDaiTrang', name: 'Dịch vụ gây mê Dạ dày + Đại tràng', category: 'noiSoi', bh: 0, nd: 3 },
      { id: 'noiSoi_gayMeDon', name: 'Dịch vụ gây mê ( Đơn )', category: 'noiSoi', bh: 0, nd: 4 },
      { id: 'xQuang_thuong', name: 'X quang', category: 'xQuang', bh: 130, nd: 20 },
      { id: 'xQuang_dacBiet', name: 'Xquang đặc biệt', category: 'xQuang', bh: 0, nd: 1 },
      { id: 'xQuang_clvt', name: 'CLVT (CT-Scan)', category: 'xQuang', bh: 0, nd: 5 },
      { id: 'dienTim_thuong', name: 'Điện tim', category: 'dienTimLHN', bh: 56, nd: 0 },
      { id: 'dienTim_luuHuyetNao', name: 'Lưu huyết não', category: 'dienTimLHN', bh: 0, nd: 2 },
      { id: 'xetNghiem_sinhHoa', name: 'Sinh hóa', category: 'xetNghiem', bh: 512, nd: 198 },
      { id: 'xetNghiem_huyetHoc', name: 'Huyết học', category: 'xetNghiem', bh: 95, nd: 20 },
      { id: 'xetNghiem_nuocTieu', name: 'Nước tiểu', category: 'xetNghiem', bh: 50, nd: 15 },
      { id: 'xetNghiem_viSinh', name: 'Vi sinh', category: 'xetNghiem', bh: 8, nd: 75 },
      { id: 'xetNghiem_mienDich', name: 'Miễn dịch', category: 'xetNghiem', bh: 0, nd: 5 },
      { id: 'xetNghiem_melatec', name: 'Gửi liên kết Melatec', category: 'xetNghiem', bh: 0, nd: 6 },
      { id: 'xetNghiem_hopeHpv', name: 'Gửi liên kết trung tâm Hope (HPV)', category: 'xetNghiem', bh: 0, nd: 1 },
      { id: 'xetNghiem_hopePap', name: 'Gửi liên kết trung tâm Hope (PaP)', category: 'xetNghiem', bh: 0, nd: 1 },
      { id: 'xetNghiem_teBao', name: 'Tế bào', category: 'xetNghiem', bh: 0, nd: 1 },
      { id: 'xetNghiem_thinPrep', name: 'Thin prep', category: 'xetNghiem', bh: 0, nd: 2 },
    ]
  }
];

let meetings: any[] = [
  {
    id: 'm1',
    title: 'Giao ban khoa Cận lâm sàng thường kỳ',
    dateTime: '2026-03-15T08:00',
    venue: 'Phòng hội chẩn khoa Cận lâm sàng',
    chairperson: 'BS. Lê Minh Tâm',
    secretary: 'BS. Trần Thị Mai',
    attendees: ['BS. Lê Minh Tâm', 'KTV. Nguyễn Văn Hùng', 'BS. Trần Thị Mai', 'BS. Hoàng Đức Toàn', 'KTV. Phạm Lê Vy', 'BS. Thân Trọng Kha'],
    agenda: '1. Đánh giá số liệu tuần 2 tháng 3\n2. Thảo luận các ca bệnh siêu âm khó & quy trình hội chẩn qua ảnh mạng\n3. Hướng dẫn sử dụng thiết bị nội soi thế hệ mới\n4. Triển khai kế hoạch trực tuần tới',
    notes: '- Số lượng siêu âm tổng quát tăng đột biến ngày 15/03 (144 ca/ngày). Cần bố trí thêm 1 KTV hỗ trợ xoay ca để tránh dồn ứ bệnh nhân.\n- Phòng Xét nghiệm báo cáo máy chạy Sinh hóa hoạt động liên tục, cần bảo dưỡng định kỳ vào cuối tuần này.\n- Nội soi gây mê có xu hướng tăng đột biến, cần kiểm soát kỹ danh mục trang thiết bị, vật tư tiêu hao và quy trình gây mê an toàn.\n- Đôn đốc hoàn thành biên bản giao ban trực tuyến gửi Ban Giám đốc.',
    minutes: `### BIÊN BẢN GIAO BAN KHOA CẬN LÂM SÀNG
**Thời gian**: 08:00 ngày 15/03/2026
**Địa điểm**: Phòng hội chẩn khoa Cận lâm sàng
**Chủ trì**: BS. Lê Minh Tâm (Trưởng khoa)
**Thư ký**: BS. Trần Thị Mai

#### THÀNH PHẦN THAM DỰ
Đầy đủ các Trưởng bộ phận/đại diện các phòng chức năng:
1. BS. Lê Minh Tâm - Trưởng khoa
2. KTV. Nguyễn Văn Hùng - Bộ phận Siêu Âm
3. BS. Trần Thị Mai - Bộ phận Nội Soi
4. BS. Hoàng Đức Toàn - Bộ phận X-quang
5. KTV. Phạm Lê Vy - Bộ phận Điện Tim & LHN
6. BS. Thân Trọng Kha - Bộ phận Xét Nghiệm

#### NỘI DUNG HỌP & THẢO LUẬN
1. **Báo cáo số liệu chuyên môn ngày 15/03**:
   - Khoa ghi nhận tổng cộng **388 ca Bảo hiểm y tế (BH)** và **233 ca Ngoài dịch vụ (ND)**.
   - Siêu âm vẫn giữ tỷ trọng lớn với **144 ca siêu âm tổng quát** và **10 ca siêu âm thai 4D**. Tình trạng quá tải xảy ra cục bộ vào khung giờ 09:00 - 11:00.
   - Nội soi dạ dày và đại trực tràng thực hiện ổn định với tổng cộng **29 ca BH** và **44 ca ND**. Hoạt động Nội soi gây mê tiến triển tốt, không có tai biến chuyên môn.
   - Bộ phận Xét nghiệm ghi nhận số lượng mẫu lớn (**284 ca sinh hóa**, **76 ca huyết học**). Quy trình kiểm chuẩn (QC) đầu ngày được thực hiện nghiêm ngặt.

2. **Các vướng mắc kỹ thuật & Tổ chức**:
   - Máy siêu âm phòng 3 gặp sự cố lag nhẹ khi chuyển đầu dò. Đã báo Bộ phận Vật tư trang thiết bị khắc phục nhanh.
   - Phòng nội soi đề xuất bổ sung thêm vật tư tiêu hao (Clotest) dự phòng do nhu cầu bệnh nhân tăng cao.

#### KẾT LUẬN & CHỈ ĐẠO CỦA TRƯỞNG KHOA
1. **Bộ phận Siêu Âm**: Bố trí thêm một nhân viên trực phụ trợ phân làn bệnh nhân vào khung giờ cao điểm để giảm thời gian chờ đợi dưới 45 phút.
2. **Bộ phận Xét Nghiệm**: Lên lịch bảo dưỡng định kỳ máy sinh hóa vào thứ Bảy tuần này để giữ độ chính xác.
3. **Bộ phận Nội Soi**: Đã thông qua dự trù 200 kit Clotest cho tháng này. Yêu cầu tuân thủ nghiêm ngặt quy trình chống nhiễm khuẩn ống soi mềm.
4. **Hành chính khoa**: Hoàn tất văn bản tự động gửi báo cáo ngày hôm nay lên hệ thống HIS chung của bệnh viện.`,
    status: 'completed'
  },
  {
    id: 'm2',
    title: 'Giao ban đột xuất bàn giao trực kỹ thuật',
    dateTime: '2026-06-16T07:30',
    venue: 'Văn phòng hành chính khoa',
    chairperson: 'BS. Lê Minh Tâm',
    secretary: 'KTV. Nguyễn Văn Hùng',
    attendees: ['BS. Lê Minh Tâm', 'KTV. Nguyễn Văn Hùng', 'BS. Hoàng Đức Toàn'],
    agenda: 'Bàn giao ca trực đêm 15/06 và triển khai kế hoạch tiếp nhận đoàn kiểm tra chất lượng bệnh viện.',
    status: 'scheduled'
  }
];

let notifications = [
  {
    id: 'n1',
    title: 'Biên bản giao ban AI đã hoàn thành',
    content: 'Biên bản cuộc họp "Giao ban khoa Cận lâm sàng thường kỳ" ngày 15/03 đã được tự động tổng hợp bởi AI thành công. Vui lòng phê duyệt.',
    timestamp: '2026-03-15T09:30:00Z',
    type: 'report',
    read: false
  },
  {
    id: 'n2',
    title: 'Lịch họp giao ban mới được thiết lập',
    content: 'BS. Lê Minh Tâm đã tạo lịch họp "Giao ban đột xuất bàn giao trực kỹ thuật" lúc 07:30 ngày 16/06/2026.',
    timestamp: '2026-06-15T09:10:00Z',
    type: 'meeting',
    read: false
  },
  {
    id: 'n3',
    title: 'Báo cáo ngày 16/03 đang chờ duyệt',
    content: 'KTV. Nguyễn Văn Hùng đã gửi báo cáo số liệu chuyên môn ngày 16/03/2026 lên hệ thống.',
    timestamp: '2026-03-16T17:20:00Z',
    type: 'report',
    read: true
  }
];

// 2. Personnel, Departments, and Audit Logs state in-memory database
let serverUsers = [
  { id: 'u1', name: 'BS. Lê Minh Tâm', role: 'admin', email: 'tam.leminh@hospital.gov.vn', departmentName: 'Ban giám khoa & Cận lâm sàng', title: 'Trưởng Khoa', shiftCount: 22, status: 'Đang làm việc', birthDate: '15/06/1978', gender: 'Nam', qualification: 'Bác sĩ', degree: 'Trên ĐH', phone: '0912345678', address: 'Đống Đa, Hà Nội', notes: 'Trực chỉ huy ban giám khoa.' },
  { id: 'u7', name: 'BS. CKII. Nguyễn Trọng Nhân', role: 'truongKhoa', email: 'nhan.nguyentrong@hospital.gov.vn', departmentName: 'Ban giám khoa & Cận lâm sàng', title: 'Phó Trưởng Khoa CLS', shiftCount: 30, status: 'Đang làm việc', birthDate: '20/11/1975', gender: 'Nam', qualification: 'BS. CKII', degree: 'Trên ĐH', phone: '0987654321', address: 'Hai Bà Trưng, Hà Nội', notes: 'Cố vấn chuyên môn xét nghiệm.' },
  { id: 'u2', name: 'KTV. Nguyễn Văn Hùng', role: 'phoKhoa', email: 'hung.nguyenvan@hospital.gov.vn', departmentName: 'Phòng Siêu Âm', title: 'Kỹ Thuật Viên Trưởng', shiftCount: 18, status: 'Đang làm việc', birthDate: '10/04/1985', gender: 'Nam', qualification: 'Kỹ thuật viên', degree: 'ĐH', phone: '0913579246', address: 'Cầu Giấy, Hà Nội', notes: 'Phụ trách đào tạo kỹ thuật viên siêu âm.' },
  { id: 'u3', name: 'BS. Trần Thị Mai', role: 'general', email: 'mai.tranthi@hospital.gov.vn', departmentName: 'Phòng Nội Soi', title: 'Bác Sĩ Điều Trị', shiftCount: 15, status: 'Nghỉ thai sản', birthDate: '05/09/1982', gender: 'Nữ', qualification: 'Bác sĩ', degree: 'Trên ĐH', phone: '0934123789', address: 'Ba Đình, Hà Nội', notes: 'Nghỉ thai sản từ tháng 6/2026.' },
  { id: 'u4', name: 'BS. Hoàng Đức Toàn', role: 'phoKhoa', email: 'toan.hoangduc@hospital.gov.vn', departmentName: 'Phòng X-quang', title: 'Bác Sĩ Phó Khoa', shiftCount: 17, status: 'Đang làm việc', birthDate: '18/12/1980', gender: 'Nam', qualification: 'Bác sĩ', degree: 'Trên ĐH', phone: '0904561237', address: 'Thanh Xuân, Hà Nội', notes: 'Kiểm soát chất lượng hình ảnh CLS.' },
  { id: 'u5', name: 'KTV. Phạm Lê Vy', role: 'general', email: 'vy.phamle@hospital.gov.vn', departmentName: 'Phòng Điện Tim & LHN', title: 'Kỹ Thuật Viên', shiftCount: 12, status: 'Nghỉ không lương', birthDate: '22/02/1993', gender: 'Nữ', qualification: 'Kỹ thuật viên', degree: 'ĐH', phone: '0978123456', address: 'Hoàng Mai, Hà Nội', notes: 'Nghỉ giải quyết việc riêng gia đình.' },
  { id: 'u6', name: 'BS. Thân Trọng Kha', role: 'general', email: 'kha.thantrong@hospital.gov.vn', departmentName: 'Khoa Xét Nghiệm', title: 'Bác Sĩ Xét Nghiệm', shiftCount: 20, status: 'Đang làm việc', birthDate: '30/08/1988', gender: 'Nam', qualification: 'Bác sĩ', degree: 'Trên ĐH', phone: '0965123987', address: 'Tây Hồ, Hà Nội', notes: 'Trưởng nhóm quản lý mẫu gen.' }
];

let serverDepartments = [
  { id: 'd1', name: 'Ban giám khoa & Cận lâm sàng', code: 'BGK-CLS', headId: 'u1', headName: 'BS. Lê Minh Tâm', location: 'Tầng 2, Nhà B', phone: '024-3851-1234 (Ext: 101)', description: 'Chỉ đạo chuyên môn, điều động kíp trực và hội chẩn chất lượng toàn khoa cận lâm sàng.' },
  { id: 'd2', name: 'Phòng Siêu Âm', code: 'SA', headId: 'u2', headName: 'KTV. Nguyễn Văn Hùng', location: 'Phòng 201, Nhà T', phone: '024-3851-1234 (Ext: 102)', description: 'Thực hiện chẩn đoán hình ảnh siêu âm tổng quát, siêu âm mạch, tim mạch, đàn hồi mô và sản phụ khoa.' },
  { id: 'd3', name: 'Phòng Nội Soi', code: 'NS', headId: 'u3', headName: 'BS. Trần Thị Mai', location: 'Phòng 205, Nhà T', phone: '024-3851-1234 (Ext: 103)', description: 'Thực hiện thủ thuật nội soi tiêu hóa dạ dày, trực tràng, clotest và cắt polyp ống tiêu hóa.' },
  { id: 'd4', name: 'Phòng X-quang', code: 'XQ', headId: 'u4', headName: 'BS. Hoàng Đức Toàn', location: 'Phòng 102, Nhà T', phone: '024-3851-1230', description: 'Chụp hình X-quang kỹ thuật số thông dụng và chụp cắt lớp vi tính (CT scan) đa lát cắt.' },
  { id: 'd5', name: 'Phòng Điện Tim & LHN', code: 'DT-LHN', headId: 'u5', headName: 'KTV. Phạm Lê Vy', location: 'Phòng 203, Nhà T', phone: '024-3851-1231', description: 'Ghi điện tâm đồ thường quy và đo chỉ số lưu huyết não phục vụ khám sức khỏe & lâm sàng.' },
  { id: 'd6', name: 'Khoa Xét Nghiệm', code: 'XN', headId: 'u6', headName: 'BS. Thân Trọng Kha', location: 'Tầng 1, Nhà A', phone: '024-3851-1232', description: 'Sinh hóa, Huyết học, Nước tiểu, Vi sinh, Xét nghiệm Miễn dịch tinh chuẩn cao.' }
];

let serverAuditLogs = [
  { id: 'l1', actor: 'BS. Lê Minh Tâm', action: 'Khởi tạo hệ thống', details: 'Thiết lập ban đầu kíp trực 6 phòng ban cận lâm sàng', timestamp: '2026-03-01T08:00:00Z' },
  { id: 'l2', actor: 'BS. Lê Minh Tâm', action: 'Cập nhật phân bổ trực', details: 'Tăng định mức shiftCount trực tuần cho Siêu âm và Xét nghiệm', timestamp: '2026-03-15T09:15:00Z' },
];

let serverProcedures: any[] = [
  // Siêu Âm
  { id: 'sieuAm_tim', name: 'Siêu âm tim', category: 'sieuAm' },
  { id: 'sieuAm_mach', name: 'Siêu âm mạch', category: 'sieuAm' },
  { id: 'sieuAm_thai4d', name: 'Siêu âm thai 4D và đầu dò AD', category: 'sieuAm' },
  { id: 'sieuAm_tongquat', name: 'Siêu âm tổng quát', category: 'sieuAm' },
  { id: 'sieuAm_danHoi', name: 'Siêu âm đàn hồi mô', category: 'sieuAm' },
  { id: 'sieuAm_canThiep', name: 'Siêu âm can thiệp', category: 'sieuAm' },

  // Nội Soi
  { id: 'noiSoi_daDay', name: 'Nội soi dạ dày', category: 'noiSoi' },
  { id: 'noiSoi_daiTrucTrang', name: 'Nội soi đại trực tràng', category: 'noiSoi' },
  { id: 'noiSoi_trucTrang', name: 'Nội soi trực tràng', category: 'noiSoi' },
  { id: 'noiSoi_sigma', name: 'Nội soi đại tràng Sigma', category: 'noiSoi' },
  { id: 'noiSoi_thutThao', name: 'Thụt tháo', category: 'noiSoi' },
  { id: 'noiSoi_catPolyp', name: 'Cắt polyp', category: 'noiSoi' },
  { id: 'noiSoi_clotest', name: 'Clotest H.pylori', category: 'noiSoi' },
  { id: 'noiSoi_gayMeDaDayDaiTrang', name: 'Dịch vụ gây mê Dạ dày + Đại tràng', category: 'noiSoi' },
  { id: 'noiSoi_gayMeDon', name: 'Dịch vụ gây mê ( Đơn )', category: 'noiSoi' },

  // X quang
  { id: 'xQuang_thuong', name: 'X quang', category: 'xQuang' },
  { id: 'xQuang_dacBiet', name: 'Xquang đặc biệt', category: 'xQuang' },
  { id: 'xQuang_clvt', name: 'CLVT (CT-Scan)', category: 'xQuang' },

  // Điện tim & LHN
  { id: 'dienTim_thuong', name: 'Điện tim', category: 'dienTimLHN' },
  { id: 'dienTim_luuHuyetNao', name: 'Lưu huyết não', category: 'dienTimLHN' },

  // Xét nghiệm
  { id: 'xetNghiem_sinhHoa', name: 'Sinh hóa', category: 'xetNghiem' },
  { id: 'xetNghiem_huyetHoc', name: 'Huyết học', category: 'xetNghiem' },
  { id: 'xetNghiem_nuocTieu', name: 'Nước tiểu', category: 'xetNghiem' },
  { id: 'xetNghiem_viSinh', name: 'Vi sinh', category: 'xetNghiem' },
  { id: 'xetNghiem_mienDich', name: 'Miễn dịch', category: 'xetNghiem' },
  { id: 'xetNghiem_melatec', name: 'Gửi liên kết Melatec', category: 'xetNghiem' },
  { id: 'xetNghiem_hopeHpv', name: 'Gửi liên kết trung tâm Hope (HPV)', category: 'xetNghiem' },
  { id: 'xetNghiem_hopePap', name: 'Gửi liên kết trung tâm Hope (PaP)', category: 'xetNghiem' },
  { id: 'xetNghiem_teBao', name: 'Tế bào', category: 'xetNghiem' },
  { id: 'xetNghiem_thinPrep', name: 'Thin prep', category: 'xetNghiem' },
];

let systemSettings = {
  themeColor: "#0284c7", // Sky blue làm mặc định y tế
  bannerPreset: "medical",
  bannerUrl: "",
  logoPreset: "default",
  logoUrl: "",
  bgStyle: "modern-blue",
  systemTitle: "Giao Ban Khoa Cận Lâm Sàng",
  systemSubtitle: "Hệ thống báo cáo số liệu & Tự động hóa biên bản giao ban bằng AI",
  autoSyncEnabled: false,
  autoSyncMode: "cronjob" as "cronjob" | "internal",
  autoSyncTime: "07:35",
  googleSpreadsheetUrl: "https://docs.google.com/spreadsheets/d/1n7yQQmninnDTVNtIZqCzUEiAI1jRHSj4VTr7pVs3KMM/edit?usp=sharing",
  googleSpreadsheetUrlsByYear: {} as Record<string, string>,
  googleAccessToken: "",
  googleApiKey: "",
  googleAppsScriptUrl: "",
  googleRefreshToken: "",
  googleClientId: "1067215171120-g7a7fge4vbe050m3oabm896v1k6g6m2f.apps.googleusercontent.com",
  googleClientSecret: "",
  googleTokenRefreshedAt: 0,
  telegramBotToken: "",
  telegramChatId: "",
  telegramInteractiveEnabled: true,
  bannerStyle: "cover",
  bannerPosition: "center",
  bannerOverlayOpacity: 0.7,
  bannerRepeat: "no-repeat",
  bannerEffect: "cinematic"
};

let workReports = [
  {
    id: "wr1",
    title: "Báo cáo lỗi đầu dò âm tầng máy siêu âm số 3",
    content: "Đầu dò Linear dùng cho siêu âm tuyến giáp, phần mềm nông xuất hiện một số sọc mờ mảng dọc ở giữa màn hình. Nghi ngờ do đứt chấn tử hoặc lỏng dây cáp tín hiệu. Kính báo lãnh đạo khoa cho phép liên hệ phòng Trang thiết bị kiểm tra sửa chữa hoặc hiệu chuẩn để không gián đoạn hoạt động chuyên môn.",
    category: "request",
    departmentName: "Phòng Siêu Âm",
    submittedBy: "KTV. Nguyễn Văn Hùng",
    submittedById: "u2",
    submittedAt: "2026-06-20T08:30:22.123Z",
    status: "processing",
    directive: {
      content: "Đồng ý đề xuất. Giao KTV Hùng chủ động kết nối kỹ sư hãng hoặc tổ sửa chữa phòng Vật tư Trang thiết bị vào sáng thứ Hai. Cần bàn giao máy siêu âm số 2 dự phòng trong thời gian cân chỉnh.",
      directedBy: "BS. Lê Minh Tâm",
      directedAt: "2026-06-20T10:15:00.000Z",
      actionStatus: "approve"
    },
    assignedTask: {
      description: "Tiếp nhận kỹ sư hãng kiểm tra máy siêu âm số 3 và báo cáo kết quả khắc phục nguyên trạng.",
      deadline: "2026-06-23",
      priority: "high",
      assigneeName: "KTV. Nguyễn Văn Hùng",
      assigneeId: "u2",
      progress: "in_progress",
      updatedAt: "2026-06-20T11:00:00.000Z"
    },
    comments: [
      {
        id: "c1",
        user: "BS. Lê Minh Tâm",
        userId: "u1",
        content: "Có cần mượn tạm máy siêu âm xách tay từ khoa Cấp cứu không em?",
        createdAt: "2026-06-20T10:14:10.000Z"
      },
      {
        id: "c2",
        user: "KTV. Nguyễn Văn Hùng",
        userId: "u2",
        content: "Dạ dạ hiện tại máy siêu âm số 2 và số 4 vẫn gánh được tải nhẹ trong buổi sáng, chưa cần mượn xách tay ạ. Em cảm ơn Bác Tâm nhiều ạ!",
        createdAt: "2026-06-20T10:30:00.000Z"
      }
    ]
  },
  {
    id: "wr2",
    title: "Ý kiến đóng góp quy trình phân luồng người bệnh nội soi dạ dày",
    content: "Hiện tại số lượng bệnh nhân chỉ định nội soi dạ dày gây mê tăng mạnh, dẫn đến ùn tắc tại khu vực chờ tỉnh mê. Kiến nghị khoa xem xét phân công thêm 01 nhân sự điều phối hồ sơ hành chính từ phòng đón tiếp dịch vụ để hỗ trợ dẫn bệnh, giảm áp lực cho KTV chuyên trách.",
    category: "suggestion",
    departmentName: "Phòng Nội Soi",
    submittedBy: "BS. Trần Thị Mai",
    submittedById: "u3",
    submittedAt: "2026-06-19T14:45:10.111Z",
    status: "approved",
    directive: {
      content: "Đã rà soát quy trình. Thống nhất bố trí KTV Phạm Lê Vy kiêm nhiệm điều phối thêm hồ sơ vào khung giờ cao điểm từ 08:30 - 10:30 mỗi buổi sáng.",
      directedBy: "BS. CKII. Nguyễn Trọng Nhân",
      directedAt: "2026-06-20T09:00:00.000Z",
      actionStatus: "approve"
    },
    comments: []
  },
  {
    id: "wr3",
    title: "Yêu cầu hướng dẫn quy trình bảo quản mẫu sinh thiết của phòng nội soi sang giải phẫu bệnh",
    content: "Đề nghị được cung cấp tài liệu mẫu hoặc tập huấn nhanh lại cho các nhân viên mới về quy trình dán nhãn thông tin và bảo quản dung dịch phóc-môn đối với các mẫu sinh thiết, tránh nhầm lẫn mẫu xét nghiệm.",
    category: "request",
    departmentName: "Phòng Nội Soi",
    submittedBy: "BS. Trần Thị Mai",
    submittedById: "u3",
    submittedAt: "2026-06-21T02:10:00.000Z",
    status: "pending",
    comments: []
  }
];


// API Endpoints

// Combined Bootstrap / All Data API to prevent multiple parallel HTTP requests causing 429 rate limit
app.get("/api/all-data", async (req, res) => {
  await autoRefreshGoogleTokenIfNeeded();
  
  let filteredReports = [...reports];
  const startDate = req.query.startDate as string;
  const endDate = req.query.endDate as string;
  const month = req.query.month as string;
  const year = req.query.year as string;
  const activeDate = req.query.activeDate as string;

  if (startDate || endDate) {
    if (startDate) {
      filteredReports = filteredReports.filter(r => r.date >= startDate);
    }
    if (endDate) {
      filteredReports = filteredReports.filter(r => r.date <= endDate);
    }
  } else if (month && year) {
    const prefix = `${year}-${month.padStart(2, '0')}`;
    filteredReports = filteredReports.filter(r => r.date.startsWith(prefix));
  } else {
    // Default to the last 3 months
    const threeMonthsAgo = new Date();
    threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - 3);
    const minDateStr = threeMonthsAgo.toISOString().split('T')[0];
    filteredReports = filteredReports.filter(r => r.date >= minDateStr);

    // Also include reports from the activeDate's month so that they are loaded in the frontend state
    if (activeDate) {
      const parts = activeDate.split("-");
      if (parts.length === 3) {
        const activeMonthPrefix = `${parts[0]}-${parts[1]}`;
        const monthReports = reports.filter(r => r.date.startsWith(activeMonthPrefix));
        for (const mr of monthReports) {
          if (!filteredReports.some(r => r.date === mr.date)) {
            filteredReports.push(mr);
          }
        }
      }
    }

    // Ensure we ALWAYS include the latest report that actually has data (not all zeroes),
    // so the frontend has a valid default date to initialize the dashboard with!
    let latestReportWithData = null;
    const sortedReportsDesc = [...reports].sort((a, b) => b.date.localeCompare(a.date));
    for (const rep of sortedReportsDesc) {
      const hasData = rep.items && rep.items.some((it: any) => (it.bh || 0) > 0 || (it.nd || 0) > 0);
      if (rep.status === 'approved' && hasData) {
        latestReportWithData = rep;
        break;
      }
    }
    if (!latestReportWithData) {
      for (const rep of sortedReportsDesc) {
        const hasData = rep.items && rep.items.some((it: any) => (it.bh || 0) > 0 || (it.nd || 0) > 0);
        if (hasData) {
          latestReportWithData = rep;
          break;
        }
      }
    }

    if (latestReportWithData) {
      if (!filteredReports.some(r => r.date === latestReportWithData.date)) {
        filteredReports.push(latestReportWithData);
      }
    }
  }

  // Find the latest approved report that has actual data to include explicitly in metadata
  let latestReportDateWithData = null;
  const sortedReportsDesc = [...reports].sort((a, b) => b.date.localeCompare(a.date));
  for (const rep of sortedReportsDesc) {
    const hasData = rep.items && rep.items.some((it: any) => (it.bh || 0) > 0 || (it.nd || 0) > 0);
    if (rep.status === 'approved' && hasData) {
      latestReportDateWithData = rep.date;
      break;
    }
  }
  if (!latestReportDateWithData) {
    for (const rep of sortedReportsDesc) {
      const hasData = rep.items && rep.items.some((it: any) => (it.bh || 0) > 0 || (it.nd || 0) > 0);
      if (hasData) {
        latestReportDateWithData = rep.date;
        break;
      }
    }
  }

  res.json({
    reports: filteredReports,
    latestReportDateWithData,
    meetings: meetings,
    notifications: notifications,
    users: serverUsers,
    departments: serverDepartments,
    settings: systemSettings,
    procedures: serverProcedures
  });
});

// Settings API
app.get("/api/settings", async (req, res) => {
  await autoRefreshGoogleTokenIfNeeded();
  res.json(systemSettings);
});

app.post("/api/settings", (req, res) => {
  const newSettings = req.body;
  if (!newSettings) {
    return res.status(400).json({ error: "Dữ liệu cấu hình không hợp lệ." });
  }

  // If the new settings set a different logoUrl or change logoPreset, and we had an old local uploaded logo, delete it!
  if (
    (newSettings.logoUrl !== undefined && newSettings.logoUrl !== systemSettings.logoUrl) ||
    (newSettings.logoPreset !== undefined && newSettings.logoPreset !== systemSettings.logoPreset)
  ) {
    if (systemSettings.logoUrl && systemSettings.logoUrl.startsWith("/uploads/")) {
      const willDelete = 
        (newSettings.logoPreset !== undefined && newSettings.logoPreset !== 'custom') || 
        (newSettings.logoUrl !== undefined && newSettings.logoUrl !== systemSettings.logoUrl);

      if (willDelete) {
        const oldFilename = systemSettings.logoUrl.replace("/uploads/", "");
        const oldFilePath = path.join(UPLOAD_DIR, oldFilename);
        if (fs.existsSync(oldFilePath)) {
          try {
            fs.unlinkSync(oldFilePath);
            console.log(`Deleted old uploaded logo upon settings change: ${oldFilePath}`);
          } catch (unlinkErr) {
            console.error(`Failed to delete old logo file: ${oldFilePath}`, unlinkErr);
          }
        }
      }
    }
  }

  // If the new settings set a different bannerUrl or change bannerPreset, and we had an old local uploaded banner, delete it!
  if (
    (newSettings.bannerUrl !== undefined && newSettings.bannerUrl !== systemSettings.bannerUrl) ||
    (newSettings.bannerPreset !== undefined && newSettings.bannerPreset !== systemSettings.bannerPreset)
  ) {
    if (systemSettings.bannerUrl && systemSettings.bannerUrl.startsWith("/uploads/")) {
      const willDelete = 
        (newSettings.bannerPreset !== undefined && newSettings.bannerPreset !== 'custom') || 
        (newSettings.bannerUrl !== undefined && newSettings.bannerUrl !== systemSettings.bannerUrl);

      if (willDelete) {
        const oldFilename = systemSettings.bannerUrl.replace("/uploads/", "");
        const oldFilePath = path.join(UPLOAD_DIR, oldFilename);
        if (fs.existsSync(oldFilePath)) {
          try {
            fs.unlinkSync(oldFilePath);
            console.log(`Deleted old uploaded banner upon settings change: ${oldFilePath}`);
          } catch (unlinkErr) {
            console.error(`Failed to delete old banner file: ${oldFilePath}`, unlinkErr);
          }
        }
      }
    }
  }

  const prevTelegramToken = String((systemSettings as any).telegramBotToken || "").trim();
  const prevTelegramInteractive = (systemSettings as any).telegramInteractiveEnabled !== false;

  systemSettings = {
    ...systemSettings,
    ...newSettings
  };

  if (newSettings.googleSpreadsheetUrlsByYear !== undefined) {
    const cleanedMap: Record<string, string> = {};
    if (newSettings.googleSpreadsheetUrlsByYear && typeof newSettings.googleSpreadsheetUrlsByYear === "object") {
      for (const [k, v] of Object.entries(newSettings.googleSpreadsheetUrlsByYear)) {
        const yearKey = String(k || "").trim();
        const urlVal = String(v ?? "").trim();
        if (/^\d{4}$/.test(yearKey)) {
          cleanedMap[yearKey] = urlVal;
        }
      }
    }
    systemSettings.googleSpreadsheetUrlsByYear = cleanedMap;
  } else if (!systemSettings.googleSpreadsheetUrlsByYear || typeof systemSettings.googleSpreadsheetUrlsByYear !== "object") {
    systemSettings.googleSpreadsheetUrlsByYear = {};
  }

  // Ensure essential defaults are kept if they became falsy
  if (!systemSettings.googleSpreadsheetUrl) {
    systemSettings.googleSpreadsheetUrl = "https://docs.google.com/spreadsheets/d/1n7yQQmninnDTVNtIZqCzUEiAI1jRHSj4VTr7pVs3KMM/edit?usp=sharing";
  }
  if (!systemSettings.googleClientId) {
    systemSettings.googleClientId = "1067215171120-g7a7fge4vbe050m3oabm896v1k6g6m2f.apps.googleusercontent.com";
  }

  const nextTelegramToken = String((systemSettings as any).telegramBotToken || "").trim();
  const nextTelegramInteractive = (systemSettings as any).telegramInteractiveEnabled !== false;
  if (prevTelegramToken !== nextTelegramToken || prevTelegramInteractive !== nextTelegramInteractive) {
    refreshTelegramBotPolling();
  }

  const newLog = {
    id: "log_" + Date.now(),
    actor: "BS. Lê Minh Tâm",
    action: "Cập nhật tùy biến giao diện",
    details: `Cập nhật giao diện: Màu sắc [${systemSettings.themeColor}], Hình nền [${systemSettings.bgStyle}], Tiêu đề [${systemSettings.systemTitle}]`,
    timestamp: new Date().toISOString()
  };
  serverAuditLogs.unshift(newLog);

  // Write changes to Firebase
  saveDocument("settings", "global", systemSettings);
  saveDocument("auditLogs", newLog.id, newLog);

  res.json({ success: true, settings: systemSettings });
});

app.post("/api/upload-logo", (req, res) => {
  try {
    const { filename, base64Data } = req.body;
    if (!filename || !base64Data) {
      return res.status(400).json({ error: "Thiếu tên tệp hoặc dữ liệu hình ảnh." });
    }

    // Decode base64
    const matches = base64Data.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
    if (!matches || matches.length !== 3) {
      return res.status(400).json({ error: "Định dạng dữ liệu base64 không hợp lệ." });
    }

    const fileType = matches[1];
    const buffer = Buffer.from(matches[2], 'base64');

    // Determine extension
    let ext = ".png";
    if (fileType.includes("jpeg") || fileType.includes("jpg")) {
      ext = ".jpg";
    } else if (fileType.includes("gif")) {
      ext = ".gif";
    } else if (fileType.includes("svg")) {
      ext = ".svg";
    } else if (fileType.includes("webp")) {
      ext = ".webp";
    }

    // Delete old local uploaded file if it exists
    if (systemSettings.logoUrl && systemSettings.logoUrl.startsWith("/uploads/")) {
      const oldFilename = systemSettings.logoUrl.replace("/uploads/", "");
      const oldFilePath = path.join(UPLOAD_DIR, oldFilename);
      if (fs.existsSync(oldFilePath)) {
        try {
          fs.unlinkSync(oldFilePath);
          console.log(`Successfully deleted old logo: ${oldFilePath}`);
        } catch (unlinkErr) {
          console.error(`Failed to delete old logo file ${oldFilePath}:`, unlinkErr);
        }
      }
    }

    // Save new file
    const newFilename = `logo_${Date.now()}${ext}`;
    const newFilePath = path.join(UPLOAD_DIR, newFilename);
    fs.writeFileSync(newFilePath, buffer);

    const logoUrl = `/uploads/${newFilename}`;

    // Update settings
    systemSettings = {
      ...systemSettings,
      logoPreset: 'custom',
      logoUrl: logoUrl
    };

    // Audit Log
    const newLog = {
      id: "log_" + Date.now(),
      actor: "BS. Lê Minh Tâm",
      action: "Tải lên logo tùy chỉnh",
      details: `Đã tải lên logo mới: ${newFilename}`,
      timestamp: new Date().toISOString()
    };
    serverAuditLogs.unshift(newLog);

    // Save to Firebase
    saveDocument("settings", "global", systemSettings);
    saveDocument("auditLogs", newLog.id, newLog);

    res.json({ success: true, logoUrl, settings: systemSettings });
  } catch (error: any) {
    console.error("Error in /api/upload-logo:", error);
    res.status(500).json({ error: error.message || "Lỗi máy chủ khi tải ảnh lên." });
  }
});

app.post("/api/upload-banner", (req, res) => {
  try {
    const { filename, base64Data } = req.body;
    if (!filename || !base64Data) {
      return res.status(400).json({ error: "Thiếu tên tệp hoặc dữ liệu hình ảnh." });
    }

    // Decode base64
    const matches = base64Data.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
    if (!matches || matches.length !== 3) {
      return res.status(400).json({ error: "Định dạng dữ liệu base64 không hợp lệ." });
    }

    const fileType = matches[1];
    const buffer = Buffer.from(matches[2], 'base64');

    // Determine extension
    let ext = ".png";
    if (fileType.includes("jpeg") || fileType.includes("jpg")) {
      ext = ".jpg";
    } else if (fileType.includes("gif")) {
      ext = ".gif";
    } else if (fileType.includes("svg")) {
      ext = ".svg";
    } else if (fileType.includes("webp")) {
      ext = ".webp";
    }

    // Delete old local uploaded file if it exists
    if (systemSettings.bannerUrl && systemSettings.bannerUrl.startsWith("/uploads/")) {
      const oldFilename = systemSettings.bannerUrl.replace("/uploads/", "");
      const oldFilePath = path.join(UPLOAD_DIR, oldFilename);
      if (fs.existsSync(oldFilePath)) {
        try {
          fs.unlinkSync(oldFilePath);
          console.log(`Successfully deleted old banner: ${oldFilePath}`);
        } catch (unlinkErr) {
          console.error(`Failed to delete old banner file ${oldFilePath}:`, unlinkErr);
        }
      }
    }

    // Save new file
    const newFilename = `banner_${Date.now()}${ext}`;
    const newFilePath = path.join(UPLOAD_DIR, newFilename);
    fs.writeFileSync(newFilePath, buffer);

    const bannerUrl = `/uploads/${newFilename}`;

    // Update settings
    systemSettings = {
      ...systemSettings,
      bannerPreset: 'custom',
      bannerUrl: bannerUrl
    };

    // Audit Log
    const newLog = {
      id: "log_" + Date.now(),
      actor: "BS. Lê Minh Tâm",
      action: "Tải lên banner tùy chỉnh",
      details: `Đã tải lên banner mới: ${newFilename}`,
      timestamp: new Date().toISOString()
    };
    serverAuditLogs.unshift(newLog);

    // Save to Firebase
    saveDocument("settings", "global", systemSettings);
    saveDocument("auditLogs", newLog.id, newLog);

    res.json({ success: true, bannerUrl, settings: systemSettings });
  } catch (error: any) {
    console.error("Error in /api/upload-banner:", error);
    res.status(500).json({ error: error.message || "Lỗi máy chủ khi tải ảnh lên." });
  }
});

// Procedures API
app.get("/api/procedures", (req, res) => {
  res.json(serverProcedures);
});

app.post("/api/procedures", (req, res) => {
  const { procedure, actorName } = req.body;
  if (!procedure || !procedure.name || !procedure.category) {
    return res.status(400).json({ error: "Thông tin dịch vụ kỹ thuật không hợp lệ." });
  }

  const existingIndex = serverProcedures.findIndex(p => p.id === procedure.id);
  const newLogId = "log_" + Date.now();
  if (existingIndex !== -1) {
    const prev = serverProcedures[existingIndex];
    const updatedProc = {
      ...prev,
      ...procedure
    };
    serverProcedures[existingIndex] = updatedProc;
    const newLog = {
      id: newLogId,
      actor: actorName || "BS. Lê Minh Tâm",
      action: "Cập nhật dịch vụ kỹ thuật",
      details: `Cập nhật dịch vụ kỹ thuật "${procedure.name}" thuộc phân ban [${procedure.category}]`,
      timestamp: new Date().toISOString()
    };
    serverAuditLogs.unshift(newLog);

    saveDocument("procedures", procedure.id, updatedProc);
    saveDocument("auditLogs", newLog.id, newLog);
  } else {
    const id = procedure.id || `${procedure.category}_custom_${Date.now()}`;
    const newProc = {
      id,
      name: procedure.name,
      category: procedure.category,
      order: serverProcedures.length
    };
    serverProcedures.push(newProc);
    const newLog = {
      id: newLogId,
      actor: actorName || "BS. Lê Minh Tâm",
      action: "Thêm dịch vụ kỹ thuật",
      details: `Thêm mới dịch vụ kỹ thuật "${procedure.name}" thuộc phân ban [${procedure.category}]`,
      timestamp: new Date().toISOString()
    };
    serverAuditLogs.unshift(newLog);

    saveDocument("procedures", id, newProc);
    saveDocument("auditLogs", newLog.id, newLog);
  }

  res.json({ success: true, procedures: serverProcedures });
});

app.post("/api/procedures/reorder", (req, res) => {
  const { procedureIds, actorName } = req.body;
  if (!Array.isArray(procedureIds)) {
    return res.status(400).json({ error: "Danh sách ID không hợp lệ." });
  }

  // Update order in memory
  serverProcedures.forEach(proc => {
    const idx = procedureIds.indexOf(proc.id);
    if (idx !== -1) {
      proc.order = idx;
    } else {
      proc.order = 9999; // default to end of list
    }
  });

  // Sort serverProcedures
  serverProcedures.sort((a, b) => {
    const orderA = a.order !== undefined ? a.order : 9999;
    const orderB = b.order !== undefined ? b.order : 9999;
    return orderA - orderB;
  });

  // Save all procedures to update their order property
  for (const proc of serverProcedures) {
    saveDocument("procedures", proc.id, proc);
  }

  // Add audit log
  const newLog = {
    id: "log_" + Date.now(),
    actor: actorName || "BS. Lê Minh Tâm",
    action: "Sắp xếp dịch vụ kỹ thuật",
    details: "Thay đổi thứ tự hiển thị của các dịch vụ kỹ thuật",
    timestamp: new Date().toISOString()
  };
  serverAuditLogs.unshift(newLog);
  saveDocument("auditLogs", newLog.id, newLog);

  res.json({ success: true, procedures: serverProcedures });
});

app.delete("/api/procedures/:id", (req, res) => {
  const { id } = req.params;
  const actorName = req.query.actorName as string;
  const index = serverProcedures.findIndex(p => p.id === id);
  if (index !== -1) {
    const deleted = serverProcedures[index];
    serverProcedures.splice(index, 1);
    const newLog = {
      id: "log_" + Date.now(),
      actor: actorName || "BS. Lê Minh Tâm",
      action: "Xóa dịch vụ kỹ thuật",
      details: `Xóa dịch vụ kỹ thuật "${deleted.name}" khỏi phân ban [${deleted.category}]`,
      timestamp: new Date().toISOString()
    };
    serverAuditLogs.unshift(newLog);

    deleteDocument("procedures", id);
    saveDocument("auditLogs", newLog.id, newLog);

    res.json({ success: true, procedures: serverProcedures });
  } else {
    res.status(404).json({ error: "Không tìm thấy dịch vụ kỹ thuật đề nghị." });
  }
});

// 1. Reports API
app.get("/api/reports", (req, res) => {
  let filteredReports = reports;
  const startDate = req.query.startDate as string;
  const endDate = req.query.endDate as string;
  const month = req.query.month as string;
  const year = req.query.year as string;

  if (startDate || endDate) {
    if (startDate) {
      filteredReports = filteredReports.filter(r => r.date >= startDate);
    }
    if (endDate) {
      filteredReports = filteredReports.filter(r => r.date <= endDate);
    }
  } else if (month && year) {
    const prefix = `${year}-${month.padStart(2, '0')}`;
    filteredReports = filteredReports.filter(r => r.date.startsWith(prefix));
  } else {
    // Default to the last 3 months
    const threeMonthsAgo = new Date();
    threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - 3);
    const minDateStr = threeMonthsAgo.toISOString().split('T')[0];
    filteredReports = filteredReports.filter(r => r.date >= minDateStr);

    // Ensure we ALWAYS include the latest report that actually has data (not all zeroes),
    // so the frontend has a valid default date to initialize the dashboard with!
    let latestReportWithData = null;
    const sortedReportsDesc = [...reports].sort((a, b) => b.date.localeCompare(a.date));
    for (const rep of sortedReportsDesc) {
      const hasData = rep.items && rep.items.some((it: any) => (it.bh || 0) > 0 || (it.nd || 0) > 0);
      if (rep.status === 'approved' && hasData) {
        latestReportWithData = rep;
        break;
      }
    }
    if (!latestReportWithData) {
      for (const rep of sortedReportsDesc) {
        const hasData = rep.items && rep.items.some((it: any) => (it.bh || 0) > 0 || (it.nd || 0) > 0);
        if (hasData) {
          latestReportWithData = rep;
          break;
        }
      }
    }

    if (latestReportWithData) {
      if (!filteredReports.some(r => r.date === latestReportWithData.date)) {
        filteredReports.push(latestReportWithData);
      }
    }
  }
  res.json(filteredReports);
});

// Personnel, Departments and Activity Logs APIs
app.get("/api/users", (req, res) => {
  res.json(serverUsers);
});

app.post("/api/users", (req, res) => {
  const newUser = req.body;
  if (!newUser || !newUser.name) {
    return res.status(400).json({ error: "Thông tin nhân sự không hợp lệ." });
  }

  const index = serverUsers.findIndex((u) => u.id === newUser.id);
  const newLogId = "log_" + Date.now();
  if (index !== -1) {
    const prevUser = serverUsers[index];
    const updatedUser = {
      ...prevUser,
      ...newUser,
    };
    serverUsers[index] = updatedUser;
    
    const newLog = {
      id: newLogId,
      actor: "BS. Lê Minh Tâm",
      action: "Cập nhật nhân viên",
      details: `Cập nhật thông tin nhân viên ${newUser.name} (Chức danh: ${newUser.title || "Chưa rõ"}, Vai trò: ${newUser.role})`,
      timestamp: new Date().toISOString()
    };
    serverAuditLogs.unshift(newLog);

    saveDocument("users", newUser.id, updatedUser);
    saveDocument("auditLogs", newLog.id, newLog);
  } else {
    const id = "u_" + Date.now();
    const createdUser = {
      id,
      shiftCount: 0,
      status: "Đang làm việc",
      ...newUser
    };
    serverUsers.push(createdUser);
    
    const newLog = {
      id: newLogId,
      actor: "BS. Lê Minh Tâm",
      action: "Thêm nhân viên",
      details: `Thêm nhân viên mới: ${newUser.name} vào phòng ban ${newUser.departmentName}`,
      timestamp: new Date().toISOString()
    };
    serverAuditLogs.unshift(newLog);

    saveDocument("users", id, createdUser);
    saveDocument("auditLogs", newLog.id, newLog);
  }

  res.json({ success: true, users: serverUsers });
});

app.post("/api/users/bulk", (req, res) => {
  const { users: importedUsers } = req.body;
  if (!Array.isArray(importedUsers)) {
    return res.status(400).json({ error: "Dữ liệu hàng loạt không hợp lệ." });
  }

  let countCreated = 0;
  let countUpdated = 0;
  const newLogId = "log_" + Date.now();

  importedUsers.forEach((newUser, uIdx) => {
    if (!newUser || !newUser.name) return;
    
    // We can search by email, id, or name + departmentName to find duplicates
    let index = -1;
    if (newUser.email) {
      index = serverUsers.findIndex((u) => u.email && u.email.trim().toLowerCase() === newUser.email.trim().toLowerCase());
    }
    if (index === -1 && newUser.id) {
      index = serverUsers.findIndex((u) => u.id === newUser.id);
    }
    if (index === -1) {
      index = serverUsers.findIndex((u) => u.name && u.name.trim().toLowerCase() === newUser.name.trim().toLowerCase() && u.departmentName === newUser.departmentName);
    }

    if (index !== -1) {
      const prevUser = serverUsers[index];
      const updatedUser = {
        ...prevUser,
        ...newUser,
      };
      serverUsers[index] = updatedUser;
      saveDocument("users", updatedUser.id, updatedUser);
      countUpdated++;
    } else {
      const id = newUser.id || "u_" + (Date.now() + uIdx);
      const createdUser = {
        id,
        shiftCount: 0,
        status: "Đang làm việc",
        ...newUser
      };
      serverUsers.push(createdUser);
      saveDocument("users", id, createdUser);
      countCreated++;
    }
  });

  const newLog = {
    id: newLogId,
    actor: "BS. Lê Minh Tâm",
    action: "Nhập excel nhân viên",
    details: `Nhập hàng loạt nhân viên từ file Excel. Thêm mới: ${countCreated} cán bộ, Cập nhật: ${countUpdated} cán bộ.`,
    timestamp: new Date().toISOString()
  };
  serverAuditLogs.unshift(newLog);
  saveDocument("auditLogs", newLog.id, newLog);

  res.json({ success: true, users: serverUsers, countCreated, countUpdated });
});

app.post("/api/users/change-password", (req, res) => {
  const { userId, newPassword } = req.body;
  const user = serverUsers.find(u => u.id === userId);
  if (!user) {
    return res.status(404).json({ error: "Không tìm thấy người dùng." });
  }
  
  if (newPassword) {
    (user as any).password = newPassword;
  } else {
    delete (user as any).password;
  }
  (user as any).passwordResetRequested = false;

  const newLog = {
    id: "log_" + Date.now(),
    actor: user.name,
    action: "Cấu hình mật khẩu",
    details: newPassword ? "Đã cập nhật mật khẩu đăng nhập cá nhân" : "Đã hủy bỏ mật khẩu đăng nhập cá nhân",
    timestamp: new Date().toISOString()
  };
  serverAuditLogs.unshift(newLog);

  saveDocument("users", userId, user);
  saveDocument("auditLogs", newLog.id, newLog);

  res.json({ success: true, users: serverUsers });
});

app.post("/api/users/request-reset", (req, res) => {
  const { userId } = req.body;
  const user = serverUsers.find(u => u.id === userId);
  if (!user) {
    return res.status(404).json({ error: "Không tìm thấy người dùng." });
  }

  (user as any).passwordResetRequested = true;

  const newLog = {
    id: "log_" + Date.now(),
    actor: user.name,
    action: "Yêu cầu khôi phục",
    details: `Gửi yêu cầu reset mật khẩu tới Ban Giám Đốc (Admin)`,
    timestamp: new Date().toISOString()
  };
  serverAuditLogs.unshift(newLog);

  saveDocument("users", userId, user);
  saveDocument("auditLogs", newLog.id, newLog);

  res.json({ success: true, users: serverUsers });
});

app.post("/api/users/admin-reset", (req, res) => {
  const { userId } = req.body;
  const user = serverUsers.find(u => u.id === userId);
  if (!user) {
    return res.status(404).json({ error: "Không tìm thấy người dùng." });
  }

  delete (user as any).password;
  (user as any).passwordResetRequested = false;

  const newLog = {
    id: "log_" + Date.now(),
    actor: "Admin",
    action: "Reset mật khẩu",
    details: `Đã reset và xóa cấu hình mật khẩu của nhân viên ${user.name}`,
    timestamp: new Date().toISOString()
  };
  serverAuditLogs.unshift(newLog);

  saveDocument("users", userId, user);
  saveDocument("auditLogs", newLog.id, newLog);

  res.json({ success: true, users: serverUsers });
});

app.delete("/api/users/:id", (req, res) => {
  const { id } = req.params;
  const userIndex = serverUsers.findIndex((u) => u.id === id);
  if (userIndex !== -1) {
    const deletedUser = serverUsers[userIndex];
    serverUsers.splice(userIndex, 1);
    
    const newLog = {
      id: "log_" + Date.now(),
      actor: "BS. Lê Minh Tâm",
      action: "Xóa nhân viên",
      details: `Khóa tài khoản và xóa nhân viên: ${deletedUser.name} khỏi hệ thống`,
      timestamp: new Date().toISOString()
    };
    serverAuditLogs.unshift(newLog);

    deleteDocument("users", id);
    saveDocument("auditLogs", newLog.id, newLog);
    
    res.json({ success: true, users: serverUsers });
  } else {
    res.status(404).json({ error: "Không tìm thấy nhân tài này." });
  }
});

app.get("/api/departments", (req, res) => {
  res.json(serverDepartments);
});

app.post("/api/departments", (req, res) => {
  const newDept = req.body;
  if (!newDept || !newDept.name) {
    return res.status(400).json({ error: "Thông tin phòng ban không hợp lệ." });
  }

  const index = serverDepartments.findIndex((d) => d.id === newDept.id);
  const newLogId = "log_" + Date.now();
  if (index !== -1) {
    const prevDept = serverDepartments[index];
    const updatedDept = {
      ...prevDept,
      ...newDept,
    };
    serverDepartments[index] = updatedDept;
    
    // Also update users' departmentName if the department name is changed!
    if (prevDept.name !== newDept.name) {
      serverUsers = serverUsers.map(u => {
        if (u.departmentName === prevDept.name) {
          const updatedUser = { ...u, departmentName: newDept.name };
          saveDocument("users", u.id, updatedUser);
          return updatedUser;
        }
        return u;
      });
    }
    
    const newLog = {
      id: newLogId,
      actor: "BS. Lê Minh Tâm",
      action: "Cập nhật phòng ban",
      details: `Cập nhật phòng ban ${newDept.name} (Địa điểm: ${newDept.location}, Trưởng khoa: ${newDept.headName})`,
      timestamp: new Date().toISOString()
    };
    serverAuditLogs.unshift(newLog);

    saveDocument("departments", newDept.id, updatedDept);
    saveDocument("auditLogs", newLog.id, newLog);
  } else {
    const id = "d_" + Date.now();
    const createdDept = {
      id,
      ...newDept
    };
    serverDepartments.push(createdDept);
    
    const newLog = {
      id: newLogId,
      actor: "BS. Lê Minh Tâm",
      action: "Thêm phòng ban",
      details: `Mở rộng phòng chức năng mới: ${newDept.name} (${newDept.code})`,
      timestamp: new Date().toISOString()
    };
    serverAuditLogs.unshift(newLog);

    saveDocument("departments", id, createdDept);
    saveDocument("auditLogs", newLog.id, newLog);
  }

  res.json({ success: true, departments: serverDepartments });
});

app.delete("/api/departments/:id", (req, res) => {
  const { id } = req.params;
  const index = serverDepartments.findIndex((d) => d.id === id);
  if (index !== -1) {
    const deletedDept = serverDepartments[index];
    serverDepartments.splice(index, 1);
    
    // Also remove users who belong to this department from serverUsers and Firestore!
    serverUsers.forEach(u => {
      if (u.departmentName === deletedDept.name) {
        deleteDocument("users", u.id);
      }
    });
    serverUsers = serverUsers.filter((u) => u.departmentName !== deletedDept.name);
    
    const newLog = {
      id: "log_" + Date.now(),
      actor: "BS. Lê Minh Tâm",
      action: "Xóa phòng ban",
      details: `Giải thể hoặc sáp nhập phòng ban: ${deletedDept.name}`,
      timestamp: new Date().toISOString()
    };
    serverAuditLogs.unshift(newLog);

    deleteDocument("departments", id);
    saveDocument("auditLogs", newLog.id, newLog);
    
    res.json({ success: true, departments: serverDepartments });
  } else {
    res.status(404).json({ error: "Không tìm thấy phòng ban này." });
  }
});

app.get("/api/audit-logs", (req, res) => {
  let filteredLogs = serverAuditLogs;
  const limit = parseInt(req.query.limit as string || "100", 10);
  const page = parseInt(req.query.page as string || "1", 10);
  const startDate = req.query.startDate as string;
  const endDate = req.query.endDate as string;

  if (startDate) {
    filteredLogs = filteredLogs.filter(log => log.timestamp >= startDate);
  }
  if (endDate) {
    filteredLogs = filteredLogs.filter(log => log.timestamp <= endDate);
  }

  const totalCount = filteredLogs.length;
  const startIndex = (page - 1) * limit;
  const endIndex = startIndex + limit;
  const paginatedLogs = filteredLogs.slice(startIndex, endIndex);

  res.json({
    logs: paginatedLogs,
    totalCount,
    page,
    limit,
    totalPages: Math.ceil(totalCount / limit)
  });
});

app.post("/api/reports", (req, res) => {
  const newReport = req.body;
  if (!newReport || !newReport.date) {
    return res.status(400).json({ error: "Dữ liệu báo cáo không hợp lệ." });
  }

  const index = reports.findIndex((r) => r.date === newReport.date);
  if (index !== -1) {
    const oldStatus = reports[index].status;
    const isTransitioningToSubmitted = oldStatus === 'draft' && newReport.status !== 'draft';
    const isEditingExistingData = oldStatus !== 'draft' && newReport.status !== 'draft';

    const mergedReport = {
      ...reports[index],
      ...newReport,
      submittedAt: new Date().toISOString(),
    };
    if (mergedReport.status !== 'approved') {
      delete mergedReport.approvedBy;
    }
    reports[index] = mergedReport;

    if (isTransitioningToSubmitted) {
      notifications.unshift({
        id: "n_" + Date.now(),
        title: "Báo cáo mới được gửi",
        content: `${newReport.submittedBy} đã gửi báo cáo số liệu chuyên môn ngày ${newReport.date}.`,
        timestamp: new Date().toISOString(),
        type: "report",
        read: false,
      });
    } else if (isEditingExistingData) {
      const editLog = {
        id: "log_" + Date.now(),
        actor: newReport.submittedBy || "Nhân viên",
        action: "Chỉnh sửa số liệu báo cáo",
        details: `${newReport.submittedBy || "Nhân viên"} đã cập nhật số liệu chuyên môn ngày ${newReport.date} (Trạng thái: ${mergedReport.status === 'approved' ? 'Đã duyệt' : 'Chờ duyệt'}).`,
        timestamp: new Date().toISOString()
      };
      serverAuditLogs.unshift(editLog);
      saveDocument("auditLogs", editLog.id, editLog);

      if (oldStatus === 'approved' && mergedReport.status === 'submitted') {
        notifications.unshift({
          id: "n_" + Date.now(),
          title: "Số liệu đã duyệt được chỉnh sửa",
          content: `${newReport.submittedBy} đã chỉnh sửa số liệu ngày ${newReport.date}. Vui lòng kiểm tra và phê duyệt lại.`,
          timestamp: new Date().toISOString(),
          type: "report",
          read: false,
        });
      }
    }
  } else {
    reports.push({
      ...newReport,
      status: newReport.status || "submitted",
      submittedAt: new Date().toISOString(),
    });

    // Add a notification for new report if not a draft
    if (newReport.status !== 'draft') {
      notifications.unshift({
        id: "n_" + Date.now(),
        title: "Báo cáo mới được gửi",
        content: `${newReport.submittedBy} đã gửi báo cáo số liệu chuyên môn ngày ${newReport.date}.`,
        timestamp: new Date().toISOString(),
        type: "report",
        read: false,
      });
    }
  }

  const savedRep = reports.find((r) => r.date === newReport.date);
  if (savedRep) {
    saveDocument("reports", savedRep.date, savedRep);
  }
  if (notifications[0] && notifications[0].id.startsWith("n_")) {
    saveDocument("notifications", notifications[0].id, notifications[0]);
  }

  res.json({ success: true, report: savedRep });
});

app.delete("/api/reports/:date", (req, res) => {
  const { date } = req.params;
  const index = reports.findIndex((r) => r.date === date);
  if (index !== -1) {
    const deletedReport = reports[index];
    reports.splice(index, 1);
    deleteDocument("reports", date);
    
    // Add audit log
    const newLogId = "log_" + Date.now();
    const newLog = {
      id: newLogId,
      actor: "BS. Lê Minh Tâm", // Admin
      action: "Xóa báo cáo",
      details: `Xóa toàn bộ báo cáo số liệu chuyên môn ngày ${date}`,
      timestamp: new Date().toISOString()
    };
    serverAuditLogs.unshift(newLog);
    saveDocument("auditLogs", newLog.id, newLog);

    res.json({ success: true, message: `Báo cáo ngày ${date} đã được xóa thành công.` });
  } else {
    res.status(404).json({ error: "Không tìm thấy dữ liệu báo cáo cho ngày này." });
  }
});

app.post("/api/reports/bulk", (req, res) => {
  const { reports: importedReports, approvedBy } = req.body;
  if (!Array.isArray(importedReports)) {
    return res.status(400).json({ error: "Dữ liệu hàng loạt không hợp lệ." });
  }

  let countUpdated = 0;
  let countCreated = 0;

  importedReports.forEach((imported) => {
    if (!imported.date) return;
    const existingIndex = reports.findIndex((r) => r.date === imported.date);

    if (existingIndex !== -1) {
      // Merge items
      const existingReport = reports[existingIndex];
      const mergedItems = [...existingReport.items];

      imported.items.forEach((newItem: any) => {
        const itemIndex = mergedItems.findIndex((it) => it.id === newItem.id);
        if (itemIndex !== -1) {
          mergedItems[itemIndex] = {
            ...mergedItems[itemIndex],
            bh: typeof newItem.bh === 'number' ? newItem.bh : mergedItems[itemIndex].bh,
            nd: typeof newItem.nd === 'number' ? newItem.nd : mergedItems[itemIndex].nd,
          };
        } else {
          mergedItems.push(newItem);
        }
      });

      const updatedReport = {
        ...existingReport,
        items: mergedItems,
        status: "approved",
        approvedBy: approvedBy || existingReport.approvedBy || "Hệ thống (Excel Admin)",
        submittedAt: new Date().toISOString()
      };
      reports[existingIndex] = updatedReport;
      countUpdated++;

      saveDocument("reports", imported.date, updatedReport);
    } else {
      const newRep = {
        date: imported.date,
        status: "approved",
        submittedBy: "Hệ thống (Excel Admin)",
        submittedAt: new Date().toISOString(),
        approvedBy: approvedBy || "Hệ thống (Excel Admin)",
        items: imported.items
      };
      reports.push(newRep);
      countCreated++;

      saveDocument("reports", imported.date, newRep);
    }
  });

  // Gửi thông báo hệ thống
  const newNotif = {
    id: "n_" + Date.now(),
    title: "Nhập dữ liệu Excel thành công",
    content: `Admin đã hoàn tất tải lên dữ liệu hàng tháng qua Excel (Cập nhật: ${countUpdated} ngày, Khởi tạo: ${countCreated} ngày).`,
    timestamp: new Date().toISOString(),
    type: "update",
    read: false,
  };
  notifications.unshift(newNotif);

  saveDocument("notifications", newNotif.id, newNotif);

  res.json({ success: true, countUpdated, countCreated });
});

app.post("/api/reports/approve", (req, res) => {
  const { date, approvedBy } = req.body;
  const report = reports.find((r) => r.date === date);
  if (report) {
    report.status = "approved";
    report.approvedBy = approvedBy;

    // Add verification/approval notification
    const newNotif = {
      id: "n_" + Date.now(),
      title: "Báo cáo đã được phê duyệt",
      content: `Báo cáo số liệu ngày ${date} đã được phê duyệt bởi Trưởng khoa ${approvedBy}.`,
      timestamp: new Date().toISOString(),
      type: "system",
      read: false,
    };
    notifications.unshift(newNotif);

    saveDocument("reports", date, report);
    saveDocument("notifications", newNotif.id, newNotif);

    res.json({ success: true, report });
  } else {
    res.status(404).json({ error: "Không tìm thấy báo cáo." });
  }
});

// 2. Meetings API
app.get("/api/meetings", (req, res) => {
  res.json(meetings);
});

app.post("/api/meetings", (req, res) => {
  const { meeting: newMeeting, user } = req.body;
  if (!newMeeting) {
    return res.status(400).json({ error: "Dữ liệu cuộc họp không hợp lệ." });
  }

  const actorName = user?.name || "Một bác sĩ";
  const actorId = user?.id || "unknown";

  if (newMeeting.id) {
    const index = meetings.findIndex((m) => m.id === newMeeting.id);
    if (index !== -1) {
      meetings[index] = { 
        ...meetings[index], 
        ...newMeeting 
      };
      
      // Push notification for updated meeting
      const newNotif = {
        id: "n_" + Date.now(),
        title: "Cập nhật lịch họp / biên bản",
        content: `${actorName} đã cập nhật thông tin / ghi chú cuộc họp "${meetings[index].title}".`,
        timestamp: new Date().toISOString(),
        type: "meeting",
        read: false,
      };
      notifications.unshift(newNotif);

      saveDocument("meetings", newMeeting.id, meetings[index]);
      saveDocument("notifications", newNotif.id, newNotif);

      res.json({ success: true, meeting: meetings[index] });
    } else {
      res.status(404).json({ error: "Không tìm thấy cuộc họp." });
    }
  } else {
    const createdMeeting = {
      ...newMeeting,
      id: "m_" + Date.now(),
      status: "scheduled",
      createdBy: actorId, // Store creator's user id for RBAC check
    };
    meetings.unshift(createdMeeting);

    // Push notification for new meeting
    const newNotif = {
      id: "n_" + Date.now(),
      title: "Lịch họp mới được tạo",
      content: `${actorName} đã lên lịch cuộc họp "${createdMeeting.title}" vào lúc ${createdMeeting.dateTime}.`,
      timestamp: new Date().toISOString(),
      type: "meeting",
      read: false,
    };
    notifications.unshift(newNotif);

    saveDocument("meetings", createdMeeting.id, createdMeeting);
    saveDocument("notifications", newNotif.id, newNotif);

    res.json({ success: true, meeting: createdMeeting });
  }
});

app.delete("/api/meetings/:id", (req, res) => {
  const { id } = req.params;
  const { userId, userName } = req.query;
  
  const index = meetings.findIndex((m) => m.id === id);
  if (index !== -1) {
    const deletedMeeting = meetings[index];
    meetings.splice(index, 1);

    const actorName = userName || "Quản trị viên";

    // Push notification for deleted meeting
    const newNotif = {
      id: "n_" + Date.now(),
      title: "Lịch họp đã bị hủy bỏ",
      content: `${actorName} đã xóa lịch họp "${deletedMeeting.title}" khỏi hệ thống giao ban.`,
      timestamp: new Date().toISOString(),
      type: "meeting",
      read: false,
    };
    notifications.unshift(newNotif);

    deleteDocument("meetings", id);
    saveDocument("notifications", newNotif.id, newNotif);

    res.json({ success: true });
  } else {
    res.status(404).json({ error: "Không tìm thấy cuộc họp để xóa." });
  }
});

// 2.5. Work Reports & Directives API
app.get("/api/work-reports", (req, res) => {
  res.json(workReports);
});

app.delete("/api/work-reports/:id", (req, res) => {
  const { id } = req.params;
  const { role, userName } = req.query;
  
  if (role !== "admin" && role !== "truongKhoa") {
    return res.status(403).json({ error: "Bạn không có quyền xóa báo cáo/ý kiến này." });
  }

  const index = workReports.findIndex((r) => r.id === id);
  if (index !== -1) {
    const deletedReport = workReports[index];
    workReports.splice(index, 1);

    const actorName = userName || (role === "admin" ? "Quản trị viên" : "Trưởng khoa");

    // Push notification for deleted work-report
    const newNotif = {
      id: "n_" + Date.now(),
      title: "Báo cáo / ý kiến đã bị xóa",
      content: `${actorName} đã xóa ${deletedReport.category === 'report' ? 'báo cáo' : deletedReport.category === 'suggestion' ? 'ý kiến đóng góp' : 'yêu cầu chỉ đạo'} "${deletedReport.title}" khỏi hệ thống.`,
      timestamp: new Date().toISOString(),
      type: "task" as 'meeting' | 'task' | 'update' | 'report' | 'system' | 'alert',
      read: false,
    };
    notifications.unshift(newNotif);

    deleteDocument("workReports", id);
    saveDocument("notifications", newNotif.id, newNotif);

    res.json({ success: true });
  } else {
    res.status(404).json({ error: "Không tìm thấy báo cáo hoặc ý kiến để xóa." });
  }
});

app.post("/api/work-reports", (req, res) => {
  const { report, user } = req.body;
  if (!report || !user) {
    return res.status(400).json({ error: "Thiếu dữ liệu báo cáo hoặc người dùng" });
  }
  
  const newReport = {
    id: "wr_" + Date.now(),
    title: report.title,
    content: report.content,
    category: report.category || "report",
    departmentName: user.departmentName || "Phòng ban",
    submittedBy: user.name,
    submittedById: user.id,
    submittedAt: new Date().toISOString(),
    status: "pending",
    comments: [] as any[]
  };
  
  workReports.unshift(newReport);
  
  // Push notification for new report
  const newNotif = {
    id: "n_" + Date.now(),
    title: "Báo cáo / Ý kiến mới",
    content: `${user.name} (${user.departmentName}) đã gửi báo cáo/ý kiến mới: "${report.title}".`,
    timestamp: new Date().toISOString(),
    type: "task" as 'meeting' | 'task' | 'update' | 'report' | 'system' | 'alert',
    read: false
  };
  notifications.unshift(newNotif);

  saveDocument("workReports", newReport.id, newReport);
  saveDocument("notifications", newNotif.id, newNotif);
  
  res.json({ success: true, report: newReport });
});

app.post("/api/work-reports/:id/directive", (req, res) => {
  const { id } = req.params;
  const { directiveContent, actionStatus, user } = req.body;
  
  const report = workReports.find(r => r.id === id);
  if (!report) {
    return res.status(404).json({ error: "Không tìm thấy báo cáo" });
  }
  
  report.directive = {
    content: directiveContent,
    directedBy: user?.name || "Lãnh đạo khoa",
    directedAt: new Date().toISOString(),
    actionStatus: actionStatus // 'approve' | 'revise' | 'acknowledge' | 'decline'
  };
  
  // Update status based on leadership directive action
  if (actionStatus === "approve") {
    report.status = "approved";
  } else if (actionStatus === "revise") {
    report.status = "reviewed";
  } else if (actionStatus === "acknowledge") {
    report.status = "reviewed";
  } else if (actionStatus === "decline") {
    report.status = "rejected";
  }
  
  // Notify department
  const newNotif = {
    id: "n_" + Date.now(),
    title: "Có chỉ đạo mới từ lãnh đạo khoa",
    content: `Lãnh đạo khoa đã đưa ra chỉ đạo cho báo cáo "${report.title}" của bạn.`,
    timestamp: new Date().toISOString(),
    type: "alert" as 'meeting' | 'task' | 'update' | 'report' | 'system' | 'alert',
    read: false
  };
  notifications.unshift(newNotif);

  saveDocument("workReports", id, report);
  saveDocument("notifications", newNotif.id, newNotif);
  
  res.json({ success: true, report });
});

app.post("/api/work-reports/:id/assign", (req, res) => {
  const { id } = req.params;
  const { taskDescription, deadline, priority, assigneeName, assigneeId } = req.body;
  
  const report = workReports.find(r => r.id === id);
  if (!report) {
    return res.status(404).json({ error: "Không tìm thấy báo cáo" });
  }
  
  report.assignedTask = {
    description: taskDescription,
    deadline: deadline,
    priority: priority || "medium",
    assigneeName: assigneeName || report.submittedBy,
    assigneeId: assigneeId || report.submittedById,
    progress: "not_started",
    updatedAt: new Date().toISOString()
  };
  report.status = "processing";
  
  // Notify assignee
  const newNotif = {
    id: "n_" + Date.now(),
    title: "Bạn có nhiệm vụ mới được phân công",
    content: `Lãnh đạo khoa đã phân công nhiệm vụ: "${taskDescription}" cho bạn. Hạn chót: ${deadline || "Không có"}.`,
    timestamp: new Date().toISOString(),
    type: "task" as 'meeting' | 'task' | 'update' | 'report' | 'system' | 'alert',
    read: false
  };
  notifications.unshift(newNotif);

  saveDocument("workReports", id, report);
  saveDocument("notifications", newNotif.id, newNotif);
  
  res.json({ success: true, report });
});

app.post("/api/work-reports/:id/comment", (req, res) => {
  const { id } = req.params;
  const { content, user } = req.body;
  
  const report = workReports.find(r => r.id === id);
  if (!report) {
    return res.status(404).json({ error: "Không tìm thấy báo cáo" });
  }
  
  const newComment = {
    id: "c_" + Date.now(),
    user: user?.name || "Ẩn danh",
    userId: user?.id || "unknown",
    content: content,
    createdAt: new Date().toISOString()
  };
  
  if (!report.comments) report.comments = [];
  report.comments.push(newComment);

  saveDocument("workReports", id, report);
  
  res.json({ success: true, comment: newComment, report });
});

app.delete("/api/work-reports/:id/comment/:commentId", (req, res) => {
  const { id, commentId } = req.params;
  const { role } = req.query;
  
  if (role !== "admin" && role !== "truongKhoa") {
    return res.status(403).json({ error: "Bạn không có quyền xóa ý kiến thảo luận này." });
  }
  
  const report = workReports.find(r => r.id === id);
  if (!report) {
    return res.status(404).json({ error: "Không tìm thấy báo cáo" });
  }
  
  if (!report.comments) {
    return res.status(404).json({ error: "Chưa có ý kiến phản hồi nào trong báo cáo này." });
  }
  
  const index = report.comments.findIndex(c => c.id === commentId);
  if (index !== -1) {
    report.comments.splice(index, 1);

    saveDocument("workReports", id, report);

    res.json({ success: true, report });
  } else {
    res.status(404).json({ error: "Không tìm thấy ý kiến thảo luận để xóa." });
  }
});

app.post("/api/work-reports/:id/progress", (req, res) => {
  const { id } = req.params;
  const { progress } = req.body;
  
  const report = workReports.find(r => r.id === id);
  if (!report) {
    return res.status(404).json({ error: "Không tìm thấy báo cáo" });
  }
  
  if (report.assignedTask) {
    report.assignedTask.progress = progress;
    report.assignedTask.updatedAt = new Date().toISOString();
    
    if (progress === "completed") {
      report.status = "approved";
    }

    saveDocument("workReports", id, report);
    
    res.json({ success: true, report });
  } else {
    res.status(400).json({ error: "Báo cáo này chưa được phân công nhiệm vụ" });
  }
});

// 3. Notifications API
app.get("/api/notifications", (req, res) => {
  res.json(notifications);
});

app.post("/api/notifications/read", (req, res) => {
  const { id } = req.body;
  if (id) {
    const notif = notifications.find((n) => n.id === id);
    if (notif) {
      notif.read = true;
      saveDocument("notifications", notif.id, notif);
    }
  } else {
    // Mark all as read
    notifications.forEach((n) => {
      n.read = true;
      saveDocument("notifications", n.id, n);
    });
  }
  res.json({ success: true });
});

// Simulate Notification Custom Trigger Endpoint
app.post("/api/notifications/simulate", (req, res) => {
  const { type } = req.body;
  
  const simulationPool = {
    meeting: [
      {
        title: "Nhắc nhở lịch họp giao ban",
        content: "Nhắc nhở: Lịch họp 'Giao ban khoa đột xuất bàn giao trực kỹ thuật' sẽ diễn ra lúc 07:30 ngày mai tại Văn phòng hành chính khoa. Đề nghị chuẩn bị báo cáo.",
        type: "meeting"
      },
      {
        title: "Họp khẩn cập nhật quy trình",
        content: "BS. Lê Minh Tâm triệu tập cuộc họp trực tuyến khẩn vào lúc 14h00 hôm nay bàn về việc xử lý sự cố rò rỉ phòng X-quang số 2.",
        type: "meeting"
      }
    ],
    task: [
      {
        title: "Nhiệm vụ mới được phân công",
        content: "Trưởng khoa giao: KTV phòng Siêu âm rà soát và nâng cấp firmware máy siêu âm phòng 3, hoàn thành trước 17h00 hôm nay.",
        type: "task"
      },
      {
        title: "Yêu cầu kiểm chuẩn (IQC)",
        content: "Nhiệm vụ: Bộ phận Xét nghiệm thực hiện quy trình nội kiểm máy sinh hóa đầu tuần và cập nhật kết quả lên phần mềm quản lý chất lượng.",
        type: "task"
      },
      {
        title: "Vật tư tiêu hao phòng Nội soi",
        content: "Nhiệm vụ: Bộ phận Nội soi kiểm kho và lập phiếu dự trù vật tư Clotest H.pylori chuyển hành chính khoa tổng hợp trước 11h30.",
        type: "task"
      }
    ],
    update: [
      {
        title: "Cập nhật quan trọng từ Quản lý",
        content: "Thông báo từ Trưởng khoa Lê Minh Tâm: Điều chỉnh định mức sử dụng vật có bảo hiểm và quy trình tiếp đón bệnh nhân giờ cao điểm.",
        type: "update"
      },
      {
        title: "Thông báo sửa chữa thiết bị",
        content: "Thông báo từ phòng Vật tư: Máy chụp CT-Scan phòng X-quang đã hoàn thành bảo dưỡng định kỳ và đưa vào hoạt động bình thường kể từ 10h00.",
        type: "update"
      }
    ]
  };

  const pool = simulationPool[type as 'meeting' | 'task' | 'update'] || simulationPool.meeting;
  const randomIndex = Math.floor(Math.random() * pool.length);
  const selected = pool[randomIndex];

  const newNotif = {
    id: "sn_" + Date.now(),
    title: selected.title,
    content: selected.content,
    timestamp: new Date().toISOString(),
    type: selected.type as 'meeting' | 'task' | 'update' | 'report' | 'system' | 'alert',
    read: false
  };

  notifications.unshift(newNotif);
  saveDocument("notifications", newNotif.id, newNotif);

  res.json({ success: true, notification: newNotif });
});

// 4.1 Gemini AI - Summarizing Daily Clinical Reports
app.post("/api/gemini/summarize-reports", async (req, res) => {
  const { reportDates, customInstructions } = req.body;

  if (!reportDates || !Array.isArray(reportDates) || reportDates.length === 0) {
    return res.status(400).json({ error: "Vui lòng chọn ít nhất một ngày báo cáo để tóm tắt." });
  }

  // Filter selected reports from database
  const selectedReports = reports.filter((r) => reportDates.includes(r.date));
  if (selectedReports.length === 0) {
    return res.status(404).json({ error: "Không tìm thấy dữ liệu báo cáo cho các ngày đã chọn." });
  }

  // Aggregate statistics across selected reports
  let totalBhAll = 0;
  let totalNdAll = 0;
  let totalAll = 0;
  const categoryStats: Record<string, { bh: number; nd: number; total: number }> = {
    sieuAm: { bh: 0, nd: 0, total: 0 },
    noiSoi: { bh: 0, nd: 0, total: 0 },
    xQuang: { bh: 0, nd: 0, total: 0 },
    dienTim: { bh: 0, nd: 0, total: 0 },
    xetNghiem: { bh: 0, nd: 0, total: 0 },
  };

  const dailyBreakdown = selectedReports.map((r) => {
    let dayBh = 0;
    let dayNd = 0;
    const catMap: Record<string, number> = {};

    (r.items || []).forEach((item) => {
      dayBh += item.bh || 0;
      dayNd += item.nd || 0;
      const cat = item.category || "khac";
      if (!categoryStats[cat]) {
        categoryStats[cat] = { bh: 0, nd: 0, total: 0 };
      }
      categoryStats[cat].bh += item.bh || 0;
      categoryStats[cat].nd += item.nd || 0;
      categoryStats[cat].total += (item.bh || 0) + (item.nd || 0);
      catMap[cat] = (catMap[cat] || 0) + (item.bh || 0) + (item.nd || 0);
    });

    totalBhAll += dayBh;
    totalNdAll += dayNd;
    totalAll += dayBh + dayNd;

    return {
      date: r.date,
      status: r.status,
      totalBh: dayBh,
      totalNd: dayNd,
      totalDay: dayBh + dayNd,
      categories: catMap,
    };
  });

  const prompt = `
Bạn là Chuyên gia Phân tích Dữ liệu Y tế & Cố vấn Trưởng khoa Cận lâm sàng tại Bệnh viện Đa khoa.
Nhiệm vụ của bạn là: Tóm tắt và phân tích chuyên sâu các Báo cáo Chuyên môn Cận lâm sàng hàng ngày được lựa chọn dưới đây.

DỮ LIỆU BÁO CÁO ĐƯỢC CHỌN (${reportDates.join(", ")}):
- Tổng số lượt thực hiện: ${totalAll.toLocaleString()} ca (BHYT: ${totalBhAll.toLocaleString()}, Dịch vụ/ND: ${totalNdAll.toLocaleString()})
- Phân bổ theo chuyên khoa:
  + Siêu âm: ${categoryStats.sieuAm.total.toLocaleString()} ca (BHYT: ${categoryStats.sieuAm.bh}, ND: ${categoryStats.sieuAm.nd})
  + Nội soi: ${categoryStats.noiSoi.total.toLocaleString()} ca (BHYT: ${categoryStats.noiSoi.bh}, ND: ${categoryStats.noiSoi.nd})
  + X-quang: ${categoryStats.xQuang.total.toLocaleString()} ca (BHYT: ${categoryStats.xQuang.bh}, ND: ${categoryStats.xQuang.nd})
  + Điện tim & LHN: ${categoryStats.dienTim.total.toLocaleString()} ca (BHYT: ${categoryStats.dienTim.bh}, ND: ${categoryStats.dienTim.nd})
  + Xét nghiệm: ${categoryStats.xetNghiem.total.toLocaleString()} ca (BHYT: ${categoryStats.xetNghiem.bh}, ND: ${categoryStats.xetNghiem.nd})

CHI TIẾT THEO NGÀY:
${dailyBreakdown.map((d) => `- Ngày ${d.date}: ${d.totalDay} ca (BHYT: ${d.totalBh}, ND: ${d.totalNd}) | Siêu âm: ${d.categories.sieuAm || 0}, Nội soi: ${d.categories.noiSoi || 0}, X-quang: ${d.categories.xQuang || 0}, Điện tim: ${d.categories.dienTim || 0}, Xét nghiệm: ${d.categories.xetNghiem || 0}`).join("\n")}

${customInstructions ? `YÊU CẦU TÙY CHỈNH THÊM:\n${customInstructions}` : ""}

HÃY TRÌNH BÀY BẢN TÓM TẮT CHUYÊN MÔN THEO ĐỊNH DẠNG MARKDOWN CHUYÊN NGHIỆP:
1. **TỔNG QUAN KHỐI LƯỢNG CÔNG VIỆC**: Đánh giá tổng ca, tỷ lệ BHYT vs Dịch vụ.
2. **PHÂN TÍCH TỪNG PHÂN HỆ CHUYÊN KHOA**: Nhận xét chi tiết hoạt động của Siêu âm, Nội soi tiêu hóa, X-quang, Điện tim và Xét nghiệm.
3. **ĐIỂM NỔI BẬT & CẢNH BÁO TẢI**: Chỉ ra các ca tăng đột biến, khung giờ/khu vực có nguy cơ quá tải, đề xuất lưu ý an toàn người bệnh.
4. **ĐỀ XUẤT ĐIỀU PHỐI**: 2-3 khuyến nghị ngắn gọn cho phiên giao ban khoa.
`;

  if (ai) {
    try {
      const response = await generateContentWithRetry({
        model: "gemini-2.5-flash",
        contents: prompt,
      });

      const summaryText = response.text;
      res.json({
        success: true,
        summary: summaryText,
        stats: {
          totalAll,
          totalBhAll,
          totalNdAll,
          categoryStats,
          dailyBreakdown,
        },
      });
    } catch (err: any) {
      console.error("Gemini Report Summarize Error:", err);
      // Fallback structured summary
      const fallbackSummary = `### TỔNG HỢP BÁO CÁO CHUYÊN MÔN CẬN LÂM SÀNG (${reportDates.join(", ")})
- **Tổng số ca phục vụ**: **${totalAll.toLocaleString()} ca** (BHYT: **${totalBhAll.toLocaleString()}**, Dịch vụ: **${totalNdAll.toLocaleString()}** - chiếm ${totalAll > 0 ? ((totalNdAll / totalAll) * 100).toFixed(1) : 0}%).
- **Phân bố chuyên khoa**:
  * **Siêu âm**: ${categoryStats.sieuAm.total} ca (Chủ yếu siêu âm ổ bụng tổng quát & Doppler).
  * **Nội soi**: ${categoryStats.noiSoi.total} ca (Dạ dày & Đại trực tràng có gây mê an toàn).
  * **X-quang**: ${categoryStats.xQuang.total} ca (X-quang kỹ thuật số tim phổi & xương khớp).
  * **Điện tim & LHN**: ${categoryStats.dienTim.total} ca.
  * **Xét nghiệm**: ${categoryStats.xetNghiem.total} chỉ định (Sinh hóa, Huyết học & Nước tiểu).
- **Đánh giá chung**: Toàn bộ quy trình tiếp nhận và thực hiện dịch vụ cận lâm sàng diễn ra đúng quy trình kỹ thuật. Cần chú trọng phân luồng phòng Siêu âm vào khung giờ cao điểm sáng.`;

      res.json({
        success: true,
        summary: fallbackSummary,
        stats: {
          totalAll,
          totalBhAll,
          totalNdAll,
          categoryStats,
          dailyBreakdown,
        },
        warning: "Máy chủ AI Gemini đang quá tải. Đã kích hoạt bản tóm tắt số liệu tự động dự phòng.",
      });
    }
  } else {
    // Mock simulation
    const mockSummary = `### TỔNG HỢP BÁO CÁO CHUYÊN MÔN CẬN LÂM SÀNG (${reportDates.join(", ")})
- **Tổng số ca phục vụ**: **${totalAll.toLocaleString()} ca** (BHYT: **${totalBhAll.toLocaleString()}**, Dịch vụ: **${totalNdAll.toLocaleString()}**).
- **Phân bố chuyên khoa**: Siêu âm (${categoryStats.sieuAm.total}), Nội soi (${categoryStats.noiSoi.total}), X-quang (${categoryStats.xQuang.total}), Điện tim (${categoryStats.dienTim.total}), Xét nghiệm (${categoryStats.xetNghiem.total}).
- **Đánh giá**: Hoạt động khám chữa bệnh đạt chỉ tiêu đề ra, an toàn chuyên môn tuyệt đối.`;

    res.json({
      success: true,
      summary: mockSummary,
      stats: { totalAll, totalBhAll, totalNdAll, categoryStats, dailyBreakdown },
      simulated: true,
    });
  }
});

// 4.2 Gemini AI Automation - Generating Official Handover Meeting Minutes
app.post("/api/gemini/generate-minutes", async (req, res) => {
  const {
    meetingId,
    notes,
    tags,
    importantPoints,
    attachments,
    selectedReportDates,
    clinicalSummary,
    customInstructions,
    dateMetrics,
  } = req.body;

  const meeting = meetings.find((m) => m.id === meetingId);
  if (!meeting) {
    return res.status(404).json({ error: "Không tìm thấy cuộc họp." });
  }

  // Compile attached files summary
  let attachmentsContext = "";
  const finalAttachments = attachments || meeting.attachments || [];
  if (finalAttachments.length > 0) {
    attachmentsContext = `
DANH SÁCH TÀI LIỆU & HÌNH ẢNH ĐÍNH KÈM PHỤC VỤ PHIÊN GIAO BAN:
${finalAttachments.map((a: any, i: number) => `${i + 1}. [${a.name}] (${(a.size / 1024).toFixed(1)} KB) - Người nạp: ${a.uploadedBy || "KTV/BS"}${a.description ? ` - Ghi chú: ${a.description}` : ""}`).join("\n")}
`;
  }

  // Compile tagged important items
  let importantItemsContext = "";
  const finalImportant = importantPoints || meeting.importantPoints || [];
  if (finalImportant.length > 0) {
    importantItemsContext = `
DANH MỤC CÁC MỤC QUAN TRỌNG ĐÃ GẮN THẺ TRONG SỔ TAY GHI CHÚ:
${finalImportant.map((item: any, i: number) => `${i + 1}. [Thẻ: ${item.tag}] [Mức độ: ${item.priority === "high" ? "Khẩn cấp/Cao" : item.priority === "medium" ? "Trung bình" : "Thường"}] ${item.title}${item.details ? ` - Chi tiết: ${item.details}` : ""}${item.assignee ? ` - Người phụ trách: ${item.assignee}` : ""}${item.deadline ? ` - Hạn chót: ${item.deadline}` : ""}`).join("\n")}
`;
  }

  // Compile clinical reports summary / metrics
  let reportsSummaryContext = clinicalSummary || meeting.clinicalSummary || "";
  if (!reportsSummaryContext && dateMetrics) {
    reportsSummaryContext = `Số liệu ngày ${dateMetrics.date}: Tổng BHYT ${dateMetrics.totalBh}, Tổng Dịch vụ ${dateMetrics.totalNd}. Siêu âm: ${dateMetrics.sieuAmText || "Ổn định"}, Nội soi: ${dateMetrics.noiSoiText || "Ổn định"}, Xét nghiệm: ${dateMetrics.xetNghiemText || "Ổn định"}.`;
  }

  const prompt = `
Bạn là Trợ lý AI Y khoa Hành chính cao cấp của Bệnh viện Đa khoa. Bạn được giao nhiệm vụ tự động lập:
"DỰ THẢO BIÊN BẢN HỌP GIAO BAN KHOA CẬN LÂM SÀNG CHÍNH QUY & TOÀN DIỆN"

THÔNG TIN CUỘC HỌP:
- Tiêu đề: ${meeting.title}
- Thời gian: ${meeting.dateTime.replace("T", " ")}
- Địa điểm: ${meeting.venue}
- Chủ trì phiên họp: ${meeting.chairperson} (Trưởng khoa / Phó khoa)
- Thư ký ghi chép: ${meeting.secretary}
- Thành phần tham dự: ${meeting.attendees?.join(", ") || "Toàn thể bác sĩ, kỹ thuật viên và nhân viên khoa"}
- Chương trình họp (Agenda):
${meeting.agenda}

SỔ TAY GHI CHÚ SỐ CỦA BÁC SĨ (DIGITAL NOTES):
${notes || meeting.notes || "Không có ghi chú thô bổ sung."}

${importantItemsContext}

${attachmentsContext}

TỔNG HỢP BÁO CÁO CHUYÊN MÔN HÀNG NGÀY LIÊN KẾT:
${reportsSummaryContext || "Các bộ phận Siêu âm, Nội soi, X-quang, Điện tim và Xét nghiệm duy trì năng suất tiếp nhận và chẩn đoán ổn định."}

${customInstructions ? `LƯU Ý SOẠN THẢO THÊM:\n${customInstructions}` : ""}

YÊU CẦU ĐỊNH DẠNG & CẤU TRÚC BIÊN BẢN CHUẨN Y TẾ VIỆT NAM (MARKDOWN):
Soạn thảo biên bản giao ban một cách trang trọng, chuẩn mực ngôn ngữ hành chính bệnh viện:
- **Tiêu đề chính**: CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM / BIÊN BẢN GIAO BAN CHUYÊN MÔN KHOA CẬN LÂM SÀNG
- **I. THỜI GIAN, ĐỊA ĐIỂM & THÀNH PHẦN THAM DỰ**: Ghi rõ chủ trì, thư ký, danh sách đại biểu, kiểm diện.
- **II. BÁO CÁO & TỔNG HỢP SỐ LIỆU CHUYÊN MÔN CẬN LÂM SÀNG**: Tóm tắt tổng thể số ca (BHYT, Ngoài Dịch vụ), tình hình hoạt động 5 phân hệ (Siêu âm, Nội soi tiêu hóa, X-quang, Thăm dò chức năng / Điện tim, Xét nghiệm).
- **III. NỘI DUNG THẢO LUẬN & GHI NHẬN Ý KIẾN CHUYÊN MÔN**: Trình bày mạch lạc các thảo luận về kỹ thuật, chất lượng chẩn đoán, tiếp đón người bệnh và các ca bệnh khó.
- **IV. CÁC MỤC QUAN TRỌNG, SỰ CỐ TRANG THIẾT BỊ & VẬT TƯ Y TẾ**: Làm nổi bật các mục quan trọng đã gắn thẻ, tình trạng máy móc (máy siêu âm, hệ thống nội soi, máy sinh hóa) và dự trù vật tư.
- **V. DANH MỤC HỒ SƠ & TỆP TIN ĐÍNH KÈM**: Liệt kê các tài liệu/hình ảnh đã nạp vào phiên giao ban.
- **VI. KẾT LUẬN & CHỈ ĐẠO CỦA TRƯỞNG KHOA**: Phân công trách nhiệm rõ ràng cho từng cá nhân/bộ phận kèm thời hạn thực hiện cụ thể.
- **Chữ ký**: Trưởng khoa và Thư ký phiên họp.
`;

  if (ai) {
    try {
      const response = await generateContentWithRetry({
        model: "gemini-2.5-flash",
        contents: prompt,
      });

      const generatedMinutes = response.text;

      // Update in memory database
      meeting.notes = notes;
      meeting.tags = tags || meeting.tags;
      meeting.importantPoints = importantPoints || meeting.importantPoints;
      meeting.attachments = finalAttachments;
      meeting.selectedReportDates = selectedReportDates || meeting.selectedReportDates;
      meeting.clinicalSummary = reportsSummaryContext;
      meeting.minutes = generatedMinutes;
      meeting.minutesDraft = generatedMinutes;
      meeting.status = "completed";

      saveDocument("meetings", meeting.id, meeting);

      res.json({ success: true, minutes: generatedMinutes });
    } catch (err: any) {
      console.error("Gemini Generation Error after retries & fallbacks:", err);
      // Generate rich fallback template
      const fallbackMinutes = `### BIÊN BẢN GIAO BAN KHOA CẬN LÂM SÀNG (DỰ THẢO TỔNG HỢP TỰ ĐỘNG)
**Thời gian thực hiện**: ${meeting.dateTime.replace("T", " ")}
**Địa điểm diễn ra**: ${meeting.venue}
**Chủ trì phiên họp**: ${meeting.chairperson} (Trưởng khoa)
**Thư ký lập biên bản**: ${meeting.secretary}

#### I. THÀNH PHẦN THAM DỰ
- **Đại biểu**: ${meeting.attendees?.join(", ") || "Toàn thể nhân viên chi khoa Cận lâm sàng"}.
- **Kiểm diện**: Có mặt đầy đủ, đúng giờ, đảm bảo tính pháp lý của phiên họp giao ban.

#### II. BÁO CÁO & PHÂN TÍCH SỐ LIỆU CHUYÊN MÔN
${reportsSummaryContext ? reportsSummaryContext : `* Các bộ phận Siêu âm, Nội soi, X-quang, Điện tim và Xét nghiệm duy trì năng suất tiếp nhận và chẩn đoán ổn định.
* Tỷ lệ bệnh nhân BHYT và Dịch vụ được phân bổ hợp lý, bảo đảm thời gian chờ đợi của người bệnh đúng quy định.`}

#### III. NỘI DUNG THẢO LUẬN TỪ SỔ TAY GHI CHÚ
${notes ? notes.split("\n").map((l: string) => `* ${l}`).join("\n") : "* Thảo luận sâu về quy trình tiếp đón khép kín, phân làn xét nghiệm và nâng cao chất lượng chẩn đoán hình ảnh."}

${finalImportant.length > 0 ? `#### IV. CÁC MỤC QUAN TRỌNG ĐÃ GẮN THẺ
${finalImportant.map((it: any) => `* **[${it.tag}] ${it.title}**: ${it.details || "Đang xử lý"} *(Phụ trách: ${it.assignee || "Chung"} - Hạn: ${it.deadline || "Tuần này"})*`).join("\n")}` : ""}

${finalAttachments.length > 0 ? `#### V. TÀI LIỆU & TỆP TIN ĐÍNH KÈM
${finalAttachments.map((att: any) => `* **${att.name}** (${(att.size / 1024).toFixed(1)} KB) - ${att.description || "Tài liệu chuyên môn giao ban"}`).join("\n")}` : ""}

#### VI. KẾT LUẬN & CHỈ ĐẠO CỦA TRƯỞNG KHOA
1. **Phòng Siêu Âm**: Bố trí KTV phân làn khoa học trong khung giờ cao điểm sáng, hỗ trợ giảm áp lực phòng khám.
2. **Phòng Nội Soi**: Quản lý chặt chẽ vật tư tiêu hao, kiểm tra bộ ống soi mềm và tuân thủ tuyệt đối an toàn tiền mê.
3. **Phòng Xét Nghiệm**: Duy trì nội kiểm IQC hàng ngày và ngoại kiểm EQC định kỳ đúng quy trình chuẩn ISO 15189.
4. **Hành chính khoa**: Phê duyệt và lưu trữ biên bản lên hệ thống HIS, gửi báo cáo tổng hợp đến Ban Giám đốc.

---
**CHỦ TRÌ PHIÊN HỌP**  
*(Đã ký)*  
**${meeting.chairperson}**

**THƯ KÝ LẬP BIÊN BẢN**  
*(Đã ký)*  
**${meeting.secretary}**`;

      meeting.notes = notes;
      meeting.tags = tags || meeting.tags;
      meeting.importantPoints = importantPoints || meeting.importantPoints;
      meeting.attachments = finalAttachments;
      meeting.selectedReportDates = selectedReportDates || meeting.selectedReportDates;
      meeting.clinicalSummary = reportsSummaryContext;
      meeting.minutes = fallbackMinutes;
      meeting.minutesDraft = fallbackMinutes;
      meeting.status = "completed";

      saveDocument("meetings", meeting.id, meeting);

      res.json({
        success: true,
        minutes: fallbackMinutes,
        warning: "Máy chủ AI Gemini đang tạm thời quá tải. Đã tự động tạo dự thảo biên bản giao ban chuẩn hóa từ ghi chú và báo cáo.",
      });
    }
  } else {
    // Simulated fallback
    const mockResult = `### BIÊN BẢN GIAO BAN KHOA CẬN LÂM SÀNG (BẢN TỰ ĐỘNG - MOCK)
**Thời gian thực hiện**: ${meeting.dateTime.replace("T", " ")}
**Địa điểm**: ${meeting.venue}
**Chủ trì**: ${meeting.chairperson} | **Thư ký**: ${meeting.secretary}

#### I. THÀNH PHẦN THAM DỰ
- Gồm: ${meeting.attendees?.join(", ") || "Toàn thể y bác sĩ chi khoa"}.

#### II. BÁO CÁO CHUYÊN MÔN & TỔNG HỢP SỐ LIỆU
${reportsSummaryContext}

#### III. GHI CHÚ NỘI DUNG THẢO LUẬN
${notes ? notes.split("\n").map((l: string) => `* ${l}`).join("\n") : "* Thảo luận hoạt động chuyên môn."}

#### IV. CHỈ ĐẠO CỦA TRƯỞNG KHOA
1. Tiếp tục duy trì công tác chuyên môn an toàn, bảo đảm chất lượng kết quả cận lâm sàng.
2. Thực hiện nghiêm túc quy trình lưu trữ và gửi biên bản lên Ban Giám đốc.`;

    meeting.notes = notes;
    meeting.minutes = mockResult;
    meeting.minutesDraft = mockResult;
    meeting.status = "completed";

    saveDocument("meetings", meeting.id, meeting);

    res.json({ success: true, minutes: mockResult, simulated: true });
  }
});

// 5. Clinical Demand AI Forecasting Engine
app.post("/api/gemini/forecast", async (req, res) => {
  const activeReports = reports
    .filter((r) => r.status === "approved" || r.status === "submitted")
    .sort((a, b) => a.date.localeCompare(b.date));

  if (activeReports.length === 0) {
    return res.status(400).json({ error: "Không tìm thấy báo cáo nào trong cơ sở dữ liệu." });
  }

  // Format historical series for the prompt
  const historySeries = activeReports.map((r) => {
    const counts = r.items.reduce(
      (acc, item) => {
        acc[item.category] = (acc[item.category] || 0) + item.bh + item.nd;
        acc.total += item.bh + item.nd;
        return acc;
      },
      { sieuAm: 0, noiSoi: 0, xQuang: 0, dienTimLHN: 0, xetNghiem: 0, total: 0 }
    );
    return `Ngày ${r.date}: Tổng ${counts.total} ca (Siêu âm: ${counts.sieuAm}, Nội soi: ${counts.noiSoi}, X-quang: ${counts.xQuang}, Điện tim/LHN: ${counts.dienTimLHN}, Xét nghiệm: ${counts.xetNghiem})`;
  });

  const historyContext = historySeries.join("\n");
  const lastDate = activeReports[activeReports.length - 1].date;

  const prompt = `
Bạn là Chuyên gia phân tích dữ liệu y tế và dự báo nhu cầu lâm sàng (Clinical Demand Forecaster) hoạt động tại Khoa Cận lâm sàng. Hãy phân tích dữ liệu lịch sử sử dụng dịch vụ cận lâm sàng của khoa dưới đây:

DỮ LIỆU LỊCH SỬ THỰC TẾ:
${historyContext}

YÊU CẦU DỰ BÁO:
1. Hãy dự báo chính xác nhu cầu lượt ca thực hiện cho 3 ngày làm việc tiếp theo kể từ ngày cuối cùng ghi nhận trong lịch sử (${lastDate}). Nhớ tiếp tục tăng ngày tiếp theo theo lịch thực tế (ví dụ: ngày tiếp theo tuần tự là ${lastDate} + 1 ngày, + 2 ngày, + 3 ngày). Nếu ngày cuối là 2026-03-17, 3 ngày dự báo tiếp theo lần lượt là 2026-03-18, 2026-03-19, 2026-03-20.
2. Phân tích ước lượng số lượng ca của từng chuyên khoa (sieuAm - Siêu âm, noiSoi - Nội soi, xQuang - X-quang, dienTimLHN - Điện tim & LHN, xetNghiem - Xét nghiệm) dựa trên biến động trong lịch sử. Nhận diện chu kỳ tuần (ví dụ: ngày giữa tuần đông bệnh hơn hay cuối tuần giảm đi).
3. Đề xuất các khuyến nghị mang tính hành động thực tiễn y khoa (Insights) về: bố trí nhân lực trực, chuẩn bị vật tư y tế tiêu hao (Ví dụ: Clotest cho nội soi, hóa chất sinh hóa cho xét nghiệm), cảnh báo nguy cơ quá tải hay hỏng hóc máy móc thiết bị phòng ban.

Đầu ra phải hoàn toàn tuân thủ đúng định dạng JSON đã được cấu hình trong responseSchema. Hãy viết các bình luận và khuyến nghị bằng Tiếng Việt chuẩn y khoa hành chính sạch sẽ, chuyên nghiệp, trang trọng, giàu chuyên môn và có giá trị tham khảo ứng dụng thực nghiệm cao.
`;

  if (ai) {
    try {
      const response = await generateContentWithRetry({
        model: "gemini-2.5-flash",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              predictions: {
                type: Type.ARRAY,
                description: "Danh sách dự báo nhu cầu cho 3 ngày tiếp theo",
                items: {
                  type: Type.OBJECT,
                  properties: {
                    date: { type: Type.STRING, description: "Định dạng YYYY-MM-DD" },
                    dayOfWeek: { type: Type.STRING, description: "Tên thứ trong tuần ở Việt Nam (ví dụ: Thứ Tư)" },
                    sieuAm: { type: Type.INTEGER },
                    noiSoi: { type: Type.INTEGER },
                    xQuang: { type: Type.INTEGER },
                    dienTimLHN: { type: Type.INTEGER },
                    xetNghiem: { type: Type.INTEGER },
                    total: { type: Type.INTEGER, description: "Tổng cộng các category" },
                    reasoning: { type: Type.STRING, description: "Lời giải thích y khoa tóm lược cho ngày dự báo này" }
                  },
                  required: ["date", "dayOfWeek", "sieuAm", "noiSoi", "xQuang", "dienTimLHN", "xetNghiem", "total", "reasoning"]
                }
              },
              insights: {
                type: Type.ARRAY,
                description: "Các ý kiến cảnh báo, đề xuất hoặc khuyến nghị (tối thiểu 3-4 mục)",
                items: {
                  type: Type.OBJECT,
                  properties: {
                    topic: { type: Type.STRING, description: "Tiêu đề ngắn gọn chi tiết" },
                    category: { type: Type.STRING, description: "Phạm vi: 'Nhân lực' | 'Vật tư' | 'Vận hành' | 'Thiết bị'" },
                    impact: { type: Type.STRING, description: "'HIGH' | 'MEDIUM' | 'LOW'" },
                    recommendation: { type: Type.STRING, description: "Mô tả khuyến nghị chi tiết hướng giải quyết" }
                  },
                  required: ["topic", "category", "impact", "recommendation"]
                }
              },
              generalTrend: {
                type: Type.STRING,
                description: "Đánh giá xu hướng chung cho cả kỳ kế tiếp"
              }
            },
            required: ["predictions", "insights", "generalTrend"]
          }
        }
      });

      const parsed = JSON.parse(response.text);
      res.json({ success: true, ...parsed });

    } catch (err: any) {
      console.error("Gemini Forecast Error, running helper fallback:", err);
      const fallbackData = generateFallbackForecast(activeReports);
      res.json({ success: true, ...fallbackData, errorWarning: "Mô hình AI bận, chuyển đổi sang phân tích toán học dự phòng tuyến tính." });
    }
  } else {
    // Simulator Mode when API Key is absent
    const fallbackData = generateFallbackForecast(activeReports);
    res.json({ success: true, ...fallbackData, simulated: true });
  }
});

function generateFallbackForecast(activeReports: any[]) {
  const lastReport = activeReports[activeReports.length - 1];
  const lastDateStr = lastReport ? lastReport.date : "2026-03-17";
  
  const predictions: any[] = [];
  const daysOfWeek = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
  
  const sums = { sieuAm: 0, noiSoi: 0, xQuang: 0, dienTimLHN: 0, xetNghiem: 0 };
  activeReports.forEach(r => {
    r.items.forEach((item: any) => {
      const cat = item.category;
      if (sums[cat as keyof typeof sums] !== undefined) {
        sums[cat as keyof typeof sums] += item.bh + item.nd;
      }
    });
  });
  
  const count = activeReports.length || 1;
  const avg = {
    sieuAm: Math.round(sums.sieuAm / count) || 120,
    noiSoi: Math.round(sums.noiSoi / count) || 20,
    xQuang: Math.round(sums.xQuang / count) || 120,
    dienTimLHN: Math.round(sums.dienTimLHN / count) || 35,
    xetNghiem: Math.round(sums.xetNghiem / count) || 600
  };

  for (let i = 1; i <= 3; i++) {
    const nextDateObj = new Date(lastDateStr);
    nextDateObj.setDate(nextDateObj.getDate() + i);
    const dateString = nextDateObj.toISOString().split('T')[0];
    const dowStr = daysOfWeek[nextDateObj.getDay()];
    
    let multiplier = 1.0;
    const dowNum = nextDateObj.getDay();
    if (dowNum === 1) multiplier = 1.15; // Thứ Hai (+15%)
    else if (dowNum === 0 || dowNum === 6) multiplier = 0.70; // Cuối tuần (-30%)
    else multiplier = 0.95 + (Math.random() * 0.1);
    
    const pSieuAm = Math.round(avg.sieuAm * multiplier);
    const pNoiSoi = Math.round(avg.noiSoi * multiplier);
    const pXQuang = Math.round(avg.xQuang * multiplier);
    const pDienTim = Math.round(avg.dienTimLHN * multiplier);
    const pXetNghiem = Math.round(avg.xetNghiem * multiplier);
    const pTotal = pSieuAm + pNoiSoi + pXQuang + pDienTim + pXetNghiem;
    
    let reasoning = "";
    if (dowNum === 1) {
      reasoning = `Đầu tuần mới ghi nhận áp lượng hội chẩn tăng cao, dự đoán lượng bệnh nhân đăng ký Siêu âm tổng quát và Xét nghiệm máu tăng tương tự các chu kỳ tuần trước.`;
    } else if (dowNum === 0 || dowNum === 6) {
      reasoning = `Cuối tuần công suất hoạt động giảm nhẹ, tập trung phần nhiều vào luồng cấp cứu nội khoa và lịch hẹn tự nguyện có trả phí trước.`;
    } else {
      reasoning = `Giữa tuần tải lượng chẩn đoán cận lâm sàng đi ngang ổn định. Các phòng ban hoạt động đều đặn theo công suất thiết kế.`;
    }
    
    predictions.push({
      date: dateString,
      dayOfWeek: dowStr,
      sieuAm: pSieuAm,
      noiSoi: pNoiSoi,
      xQuang: pXQuang,
      dienTimLHN: pDienTim,
      xetNghiem: pXetNghiem,
      total: pTotal,
      reasoning: reasoning
    });
  }

  const insights = [
    {
      topic: "Bố trí luồng cấp cứu phòng Siêu âm",
      category: "Nhân lực",
      impact: "HIGH",
      recommendation: "Dự báo lượng bệnh nhân đăng ký Siêu âm tổng quát tăng cao trong những ngày tới. Đề xuất tăng cường thêm 01 Bác sĩ tăng cường hỗ trợ phân làn vào khung giờ 08:30 - 10:30."
    },
    {
      topic: "Bảo dưỡng máy ly tâm xét nghiệm",
      category: "Thiết bị",
      impact: "MEDIUM",
      recommendation: "Với công suất Xét nghiệm Sinh hóa dự báo duy trì khoảng 550 ca/ngày, đề xuất điều chuyển bảo lãnh bảo dưỡng máy ly tâm số 2 vào ngày nghỉ để tránh dồn ứ mẫu thử."
    },
    {
      topic: "Dự trù bổ sung Bộ kĩ thuật Clotest",
      category: "Vật tư",
      impact: "HIGH",
      recommendation: "Mô hình dự báo nhận thấy nhu cầu nội soi dạ dày clotest duy trì ổn định cao. Đề xuất kiểm kho và lập phiếu dự trù thêm 50 bộ kit thử Clotest nhằm đảm bảo cung cấp dịch vụ liên tục."
    },
    {
      topic: "Điều tiết bệnh nhân X-quang kỹ thuật số",
      category: "Vận hành",
      impact: "LOW",
      recommendation: "Nhắc nhở y tá tại quầy tiếp đón phân tán khung giờ hẹn chụp X-quang đối với bệnh nhân khám sức khỏe định kỳ sang khung giờ chiều để nhường phòng chụp cho các lượt cấp cứu buổi sáng."
    }
  ];

  return {
    predictions,
    insights,
    generalTrend: `Dự báo trong chu kỳ y tế 3 ngày tới tiếp tục ghi nhận nhu cầu khám chữa bệnh cận lâm sàng ở mức ổn định cao. Tổng ca thực hiện trung bình ước đạt khoảng ${Math.round(predictions.reduce((acc, p) => acc + p.total, 0) / 3)} ca/ngày, trọng tâm dồn vào Xét nghiệm Sinh hóa và Siêu âm tổng hợp. Đề xuất Trưởng khoa cân đối phân bổ ca trực lâm sàng hợp lý.`
  };
}

interface SyncJob {
  id: string;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  progress: string;
  percent: number;
  message?: string;
  error?: string;
  timestamp: string;
  syncType: string;
  date?: string;
  updatedRangesCount?: number;
  details?: any;
}

const activeSyncJobs = new Map<string, SyncJob>();

// Status Polling Endpoint
app.get("/api/sheets/sync-status", (req, res) => {
  const jobId = req.query.jobId as string;
  if (!jobId) {
    const jobsList = Array.from(activeSyncJobs.values())
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
      .slice(0, 10);
    return res.json(jobsList);
  }
  const job = activeSyncJobs.get(jobId);
  if (!job) {
    return res.status(404).json({ error: "Không tìm thấy tiến trình đồng bộ này." });
  }
  res.json(job);
});

function extractSpreadsheetIdFromUrl(rawUrl: string): string {
  const clean = String(rawUrl || "").trim();
  if (!clean) return "";
  const match = clean.match(/\/d\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) {
    return match[1];
  }
  return /^[a-zA-Z0-9-_]+$/.test(clean) ? clean : "";
}

function resolveSpreadsheetUrlForYear(
  targetYear: number | string | undefined,
  settingsObj: any,
  explicitOverrideUrl?: string
): string {
  const yearKey = targetYear !== undefined && targetYear !== null ? String(targetYear).trim() : "";
  const byYear = settingsObj?.googleSpreadsheetUrlsByYear;
  const yearSpecificUrl =
    yearKey && byYear && typeof byYear === "object"
      ? String(byYear[yearKey] || "").trim()
      : "";
  const defaultUrl = String(settingsObj?.googleSpreadsheetUrl || "").trim();
  const cleanOverride = String(explicitOverrideUrl || "").trim();

  if (yearSpecificUrl) {
    if (!cleanOverride || cleanOverride === defaultUrl) {
      return yearSpecificUrl;
    }
    return cleanOverride;
  }
  return cleanOverride || defaultUrl;
}

// 6. Google Sheets API Sync Endpoint
app.post("/api/sheets/sync", async (req, res) => {
  const { month, year, accessToken, spreadsheetUrl, appsScriptUrl, syncAllMonth, date, syncType, overwrite, activeUser } = req.body;

  let activeToken = accessToken || systemSettings.googleAccessToken;
  
  if (accessToken && accessToken !== systemSettings.googleAccessToken) {
    systemSettings.googleAccessToken = accessToken;
    systemSettings.googleTokenRefreshedAt = Date.now();
    saveDocument("settings", "global", systemSettings);
    activeToken = accessToken;
  }

  let cleanToken = String(activeToken || "").trim().replace(/^Bearer\s+/i, "");
  const cleanAppsScriptUrl = String(appsScriptUrl || (systemSettings as any).googleAppsScriptUrl || "").trim();
  const hasRefreshCreds = !!(
    (systemSettings as any).googleRefreshToken &&
    systemSettings.googleClientId &&
    (systemSettings as any).googleClientSecret
  );

  if (!cleanToken && !cleanAppsScriptUrl && !hasRefreshCreds) {
    return res.status(400).json({ error: "Thiếu Access Token hoặc Google Apps Script Webhook URL. Vui lòng kết nối tài khoản Google hoặc cấu hình Webhook." });
  }

  const targetYearForSheet =
    (date && String(date).split("-")[0]) ||
    (year !== undefined && year !== null ? String(year) : String(new Date().getFullYear()));
  const cleanUrl = resolveSpreadsheetUrlForYear(targetYearForSheet, systemSettings, spreadsheetUrl);

  // Extract Spreadsheet ID from URL safely
  const spreadsheetId = extractSpreadsheetIdFromUrl(cleanUrl);
  if (cleanUrl && !spreadsheetId) {
    return res.status(400).json({ error: "Đường dẫn Google Sheets không đúng định dạng." });
  }

  if (!spreadsheetId && !cleanAppsScriptUrl) {
    return res.status(400).json({ error: "Không tìm thấy Spreadsheet ID từ đường dẫn đã cung cấp." });
  }

  // Create background job
  const jobId = "job_" + Date.now() + "_" + Math.floor(Math.random() * 1000);
  const typeOfSync = syncType || (syncAllMonth ? 'month' : 'day');
  
  const job: SyncJob = {
    id: jobId,
    status: 'queued',
    progress: 'Đang xếp hàng đồng bộ...',
    percent: 5,
    timestamp: new Date().toISOString(),
    syncType: typeOfSync,
    date: date
  };
  activeSyncJobs.set(jobId, job);

  // Trigger background execution
  setImmediate(async () => {
    try {
      job.status = 'processing';
      job.progress = cleanAppsScriptUrl && !cleanToken && !hasRefreshCreds
        ? 'Đang kết nối Google Apps Script Webhook...'
        : 'Đang xác thực tài khoản Google & kiểm tra quyền truy cập...';
      job.percent = 10;
      activeSyncJobs.set(jobId, { ...job });

      if (!cleanToken && hasRefreshCreds) {
        try {
          const refreshed = await getFreshAccessToken(
            systemSettings.googleClientId,
            (systemSettings as any).googleClientSecret,
            (systemSettings as any).googleRefreshToken
          );
          if (refreshed) {
            cleanToken = refreshed;
            systemSettings.googleAccessToken = refreshed;
            systemSettings.googleTokenRefreshedAt = Date.now();
            saveDocument("settings", "global", systemSettings);
          }
        } catch (refreshErr: any) {
          console.log("[Sheets API Sync] Refresh token error:", refreshErr?.message || refreshErr);
        }
      }

      let existingSheetTitles: string[] = [];
      let sheetsList: any[] = [];
      let useAppsScript = !cleanToken && !!cleanAppsScriptUrl;

      if (!useAppsScript) {
        // 1. Fetch spreadsheet metadata to check access token AND verify sheet existence
        const metaUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties`;
        let metaResponse = await googleFetch(metaUrl, {
          headers: {
            "Authorization": `Bearer ${cleanToken}`
          }
        });

        if (metaResponse.status === 401 && hasRefreshCreds) {
          try {
            const refreshed = await getFreshAccessToken(
              systemSettings.googleClientId,
              (systemSettings as any).googleClientSecret,
              (systemSettings as any).googleRefreshToken
            );
            if (refreshed) {
              cleanToken = refreshed;
              systemSettings.googleAccessToken = refreshed;
              systemSettings.googleTokenRefreshedAt = Date.now();
              saveDocument("settings", "global", systemSettings);
              metaResponse = await googleFetch(metaUrl, {
                headers: {
                  "Authorization": `Bearer ${cleanToken}`
                }
              });
            }
          } catch (refreshErr: any) {
            console.log("[Sheets API Sync] Retry refresh token error:", refreshErr?.message || refreshErr);
          }
        }

        if (!metaResponse.ok) {
          if (metaResponse.status === 401 && cleanAppsScriptUrl) {
            console.log("[Sheets API Sync] Access Token expired/401. Switching automatically to Google Apps Script Webhook...");
            useAppsScript = true;
          } else {
            let metaErrData: any = {};
            try {
              metaErrData = await metaResponse.json();
            } catch (e) {
              metaErrData = { error: { message: `HTTP status text: ${metaResponse.statusText}` } };
            }
            console.log("[Sheets API Sync Info] Metadata details fetched or failed:", JSON.stringify(metaErrData));
            const status = metaResponse.status;
            
            let customErr = "";
            if (status === 401) {
              customErr = "Mã kết nối Google Access Token đã hết hạn hoặc không hợp lệ (Lỗi 401).\n\nGiải pháp xử lý nhanh:\n1. Dán Google Apps Script Webhook URL trong Quản trị hệ thống để đồng bộ không cần đăng nhập.\n2. Hoặc lấy lại mã 'Access Token' mới / kết nối lại Google Account.";
            } else if (status === 403) {
              customErr = "Tài khoản Google liên kết không có quyền chỉnh sửa tài liệu Google Sheets này (Lỗi 403). Bạn cần:\n1. Kiểm tra xem đã đăng nhập đúng Google Account có quyền 'Chỉnh sửa' (Editor) hay chưa.\n2. Hoặc triển khai Google Apps Script Webhook trên file Google Sheet để đồng bộ trực tiếp.";
            } else if (status === 404) {
              customErr = "Không tìm thấy tài liệu Google Sheets này (Lỗi 404). Vui lòng kiểm tra lại chính xác đường dẫn Google Sheets của bạn.";
            } else {
              customErr = `Không thể kết nối đến Google Sheets: ${metaErrData.error?.message || "Lỗi xác thực hoặc kết nối với Google API."}`;
            }
            throw new Error(customErr);
          }
        } else {
          let metaData: any = {};
          try {
            metaData = await metaResponse.json();
          } catch (e) {
            throw new Error("Phản hồi từ Google API không đúng định dạng JSON.");
          }
          
          sheetsList = (metaData.sheets || []).map((s: any) => ({
            title: s.properties?.title || "",
            sheetId: s.properties?.sheetId,
            columnCount: s.properties?.gridProperties?.columnCount || 26
          }));
          existingSheetTitles = sheetsList.map((s: any) => s.title);
        }
      }

      if (useAppsScript) {
        const hookMeta = await callAppsScriptWebhook(cleanAppsScriptUrl, {
          action: "get_sheets_and_values",
          spreadsheetId,
          ranges: []
        });
        sheetsList = (hookMeta.sheets || []).map((s: any) => ({
          title: s.title || "",
          sheetId: s.sheetId,
          columnCount: s.columnCount || 26,
          rowCount: s.rowCount || 100
        }));
        existingSheetTitles = sheetsList.map((s: any) => s.title);
      }

      job.progress = "Đang tổng hợp danh sách ngày cần đồng bộ...";
      job.percent = 20;
      activeSyncJobs.set(jobId, { ...job });

      // Determine which reports to sync based on syncType
      let datesToSync: string[] = [];
      const isOverwrite = overwrite === true || overwrite === "true";

      if (typeOfSync === 'day') {
        if (!date) {
          throw new Error("Thiếu ngày cần đồng bộ.");
        }
        datesToSync = [date];
      } else if (typeOfSync === 'week') {
        if (!date) {
          throw new Error("Thiếu ngày để xác định tuần cần đồng bộ.");
        }
        const d = new Date(date);
        const dayOfWeek = d.getDay(); // 0 is Sunday, 1 is Monday ...
        const distanceToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
        const monday = new Date(d);
        monday.setDate(d.getDate() + distanceToMonday);

        for (let i = 0; i < 7; i++) {
          const dayDate = new Date(monday);
          dayDate.setDate(monday.getDate() + i);
          const y = dayDate.getFullYear();
          const m = String(dayDate.getMonth() + 1).padStart(2, '0');
          const dayNum = String(dayDate.getDate()).padStart(2, '0');
          datesToSync.push(`${y}-${m}-${dayNum}`);
        }
      } else if (typeOfSync === 'month') {
        const yearNum = parseInt(year, 10);
        const monthNum = parseInt(month, 10);
        const daysInMonth = new Date(yearNum, monthNum, 0).getDate();
        for (let d = 1; d <= daysInMonth; d++) {
          const dayStr = String(d).padStart(2, '0');
          const monthStr = String(monthNum).padStart(2, '0');
          datesToSync.push(`${yearNum}-${monthStr}-${dayStr}`);
        }
      } else if (typeOfSync === 'year') {
        const yearNum = parseInt(year, 10);
        for (let m = 1; m <= 12; m++) {
          const daysInM = new Date(yearNum, m, 0).getDate();
          for (let d = 1; d <= daysInM; d++) {
            const dayStr = String(d).padStart(2, '0');
            const monthStr = String(m).padStart(2, '0');
            datesToSync.push(`${yearNum}-${monthStr}-${dayStr}`);
          }
        }
      } else if (typeOfSync === 'all') {
        const allDates = Array.from(new Set(reports.map(r => r.date)));
        datesToSync = allDates.sort();
      }

      let reportsToSync: any[] = [];
      for (const dStr of datesToSync) {
        const report = reports.find(r => r.date === dStr && (r.status === "approved" || r.status === "submitted"));
        if (report) {
          reportsToSync.push(report);
        } else {
          if (isOverwrite) {
            reportsToSync.push({
              date: dStr,
              items: [],
              status: "approved",
              isMockEmpty: true
            });
          }
        }
      }

      if (reportsToSync.length === 0) {
        throw new Error("Không có dữ liệu báo cáo (đã duyệt hoặc gửi) nào phù hợp để đồng bộ.");
      }

      job.progress = `Đang xử lý trang bảng tính cho ${reportsToSync.length} ngày...`;
      job.percent = 30;
      activeSyncJobs.set(jobId, { ...job });

      // Find unique months across reports to sync
      const uniqueMonths = Array.from(new Set(reportsToSync.map(r => {
        const parts = r.date.split("-");
        const y = parts[0];
        const m = parseInt(parts[1], 10);
        return `${y}-${m}`;
      })));

      const resolvedSheetNamesMap: { [key: string]: string } = {};

      if (useAppsScript) {
        const sheetNamesToEnsure: string[] = [];
        for (const ymKey of uniqueMonths) {
          const [, mVal] = ymKey.split("-");
          const mNum = parseInt(mVal, 10);
          const sheetNameNormal = `Tháng ${mNum}`;
          const sheetNamePad = `Tháng ${String(mNum).padStart(2, "0")}`;
          const targetSheetInfo = sheetsList.find((s: any) => s.title === sheetNameNormal || s.title === sheetNamePad);
          const resolvedSheetName = targetSheetInfo ? targetSheetInfo.title : sheetNameNormal;
          resolvedSheetNamesMap[ymKey] = resolvedSheetName;
          if (!targetSheetInfo || (targetSheetInfo.columnCount || 0) < 70) {
            sheetNamesToEnsure.push(resolvedSheetName);
          }
        }
        if (sheetNamesToEnsure.length > 0) {
          await callAppsScriptWebhook(cleanAppsScriptUrl, {
            action: "ensure_sheets",
            spreadsheetId,
            sheetNames: sheetNamesToEnsure
          });
        }
      } else {
        for (const ymKey of uniqueMonths) {
          const [y, mVal] = ymKey.split("-");
          const mNum = parseInt(mVal, 10);
          const sheetNameNormal = `Tháng ${mNum}`;
          const sheetNamePad = `Tháng ${String(mNum).padStart(2, "0")}`;

          let resolvedSheetName = "";
          let targetSheetInfo = sheetsList.find((s: any) => s.title === sheetNameNormal || s.title === sheetNamePad);

          if (targetSheetInfo) {
            resolvedSheetName = targetSheetInfo.title;
          } else {
            // Dynamically create the sheet tab name if it doesn't exist
            try {
              const createSheetUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`;
              const createResponse = await googleFetch(createSheetUrl, {
                method: "POST",
                headers: {
                  "Authorization": `Bearer ${cleanToken}`,
                  "Content-Type": "application/json"
                },
                body: JSON.stringify({
                  requests: [
                    {
                      addSheet: {
                        properties: {
                          title: sheetNameNormal,
                          gridProperties: {
                            rowCount: 100,
                            columnCount: 70
                          }
                        }
                      }
                    }
                  ]
                })
              });

              if (createResponse.ok) {
                resolvedSheetName = sheetNameNormal;
                const createResData = await createResponse.json() as any;
                const addedSheetProperties = createResData.replies?.[0]?.addSheet?.properties;
                if (addedSheetProperties) {
                  targetSheetInfo = {
                    title: addedSheetProperties.title,
                    sheetId: addedSheetProperties.sheetId,
                    columnCount: addedSheetProperties.gridProperties?.columnCount || 70
                  };
                }
              } else {
                resolvedSheetName = sheetNameNormal; // Fallback
              }
            } catch (e: any) {
              resolvedSheetName = sheetNameNormal; // Fallback
            }
          }

          // Ensure target sheet has at least 70 columns
          if (targetSheetInfo && targetSheetInfo.columnCount < 70) {
            try {
              const updateSheetUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`;
              await googleFetch(updateSheetUrl, {
                method: "POST",
                headers: {
                  "Authorization": `Bearer ${cleanToken}`,
                  "Content-Type": "application/json"
                },
                body: JSON.stringify({
                  requests: [
                    {
                      updateSheetProperties: {
                        properties: {
                          sheetId: targetSheetInfo.sheetId,
                          gridProperties: {
                            rowCount: Math.max(100, targetSheetInfo.rowCount || 0),
                            columnCount: 70
                          }
                        },
                        fields: "gridProperties.columnCount"
                      }
                    }
                  ]
                })
              });
            } catch (e: any) {
              console.log("[Sheets API Sync Info] Exception in sheet column expansion:", e?.message || e);
            }
          }

          resolvedSheetNamesMap[ymKey] = resolvedSheetName || sheetNameNormal;
        }
      }

      const dataPayload: any[] = [];
      const appsScriptUpdates: { sheetName: string; startRow: number; startCol: number; values: any[][] }[] = [];

      // Construct target range strings for each report in reportsToSync
      const rangesToGet = reportsToSync.map(rep => {
        const parts = rep.date.split("-");
        const repYear = parts[0];
        const repMonth = parseInt(parts[1], 10);
        const day = parseInt(parts[2], 10);
        const ymKey = `${repYear}-${repMonth}`;
        const sheetName = resolvedSheetNamesMap[ymKey] || `Tháng ${repMonth}`;
        const colBhLetter = getColLetter(day * 2);
        const colNdLetter = getColLetter(day * 2 + 1);
        return `'${sheetName}'!${colBhLetter}7:${colNdLetter}41`;
      });

      const currentSheetDataMap: { [range: string]: any[][] } = {};

      // Always fetch current values to compare or preserve, but skip for extremely large ranges (Year/All) in overwrite mode to maximize performance
      const shouldFetchCurrentValues = !isOverwrite || (rangesToGet.length <= 31);

      if (shouldFetchCurrentValues) {
        job.progress = "Đang tải dữ liệu hiện tại từ Google Sheets để so sánh...";
        job.percent = 45;
        activeSyncJobs.set(jobId, { ...job });

        try {
          if (useAppsScript) {
            const hookVals = await callAppsScriptWebhook(cleanAppsScriptUrl, {
              action: "get_sheets_and_values",
              spreadsheetId,
              ranges: rangesToGet
            });
            const valuesByRange = hookVals.valuesByRange || {};
            for (const targetRange of rangesToGet) {
              currentSheetDataMap[targetRange] = valuesByRange[targetRange] || [];
            }
          } else {
            const chunkSize = 40;
            for (let i = 0; i < rangesToGet.length; i += chunkSize) {
              const chunk = rangesToGet.slice(i, i + chunkSize);
              const queryParams = chunk.map(r => `ranges=${encodeURIComponent(r)}`).join("&");
              const batchGetUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchGet?${queryParams}`;
              const getResponse = await googleFetch(batchGetUrl, {
                headers: {
                  "Authorization": `Bearer ${cleanToken}`
                }
              });
              if (getResponse.ok) {
                const resData = await getResponse.json() as any;
                if (resData.valueRanges) {
                  resData.valueRanges.forEach((vr: any, index: number) => {
                    const targetRange = chunk[index];
                    if (targetRange) {
                      currentSheetDataMap[targetRange] = vr.values || [];
                    }
                  });
                }
              }
            }
          }
        } catch (err) {
          console.log("[Sheets API Sync Info] Exception during Google Sheets batchGet:", err);
        }
      }

      // To collect details for single-day sync
      let singleDayLogs: any[] = [];

      // Synchronize each report's columns
      for (let repIndex = 0; repIndex < reportsToSync.length; repIndex++) {
        const rep = reportsToSync[repIndex];
        const range = rangesToGet[repIndex];

        // Detailed Progress Updates inside processing
        job.progress = `Đang xử lý ngày ${rep.date} (${repIndex + 1}/${reportsToSync.length})...`;
        job.percent = 50 + Math.floor((repIndex / reportsToSync.length) * 30);
        activeSyncJobs.set(jobId, { ...job });

        const parts = rep.date.split("-");
        if (parts.length < 3) continue;
        const repYear = parts[0];
        const repMonth = parseInt(parts[1], 10);
        const day = parseInt(parts[2], 10);
        if (isNaN(day) || day < 1 || day > 31) continue;

        const ymKey = `${repYear}-${repMonth}`;
        const sheetName = resolvedSheetNamesMap[ymKey] || `Tháng ${repMonth}`;

        const colBhLetter = getColLetter(day * 2);
        const colNdLetter = getColLetter(day * 2 + 1);

        const currentValues = currentSheetDataMap[range] || [];

        const mergedValues: { [id: string]: { bh: number; nd: number; status: string; appBh: number; appNd: number; sheetBh: number; sheetNd: number } } = {};

        rowMetadata.forEach((meta, idx) => {
          if (!meta.id) return; // Skip sum/grand_total rows for metadata loop

          const appItem = rep.items.find((it: any) => it.id === meta.id);
          const appBh = appItem ? Number(appItem.bh || 0) : 0;
          const appNd = appItem ? Number(appItem.nd || 0) : 0;
          const appItemName = appItem?.name || meta.id;

          // Extract existing sheet data
          const sheetBhVal = currentValues[idx]?.[0];
          const sheetNdVal = currentValues[idx]?.[1];
          const sheetBh = (sheetBhVal !== undefined && sheetBhVal !== null && sheetBhVal !== "") ? Number(sheetBhVal) : 0;
          const sheetNd = (sheetNdVal !== undefined && sheetNdVal !== null && sheetNdVal !== "") ? Number(sheetNdVal) : 0;

          const hasSheetData = (sheetBh !== 0 || sheetNd !== 0);

          let resolvedBh = 0;
          let resolvedNd = 0;
          let statusText = 'trong'; // default

          if (isOverwrite) {
            resolvedBh = appBh;
            resolvedNd = appNd;
            if (hasSheetData) {
              statusText = 'ghi_de'; // Overwrote existing sheet data
            } else if (appBh !== 0 || appNd !== 0) {
              statusText = 'dong_bo_moi'; // Sync new data
            } else {
              statusText = 'trong';
            }
          } else {
            if (hasSheetData) {
              // Keep Sheet's existing data!
              resolvedBh = sheetBh;
              resolvedNd = sheetNd;
              statusText = 'giu_nguyen'; // Preserved existing sheet data
            } else {
              // Copy from app
              resolvedBh = appBh;
              resolvedNd = appNd;
              if (appBh !== 0 || appNd !== 0) {
                statusText = 'dong_bo_moi';
              } else {
                statusText = 'trong';
              }
            }
          }

          mergedValues[meta.id] = {
            bh: resolvedBh,
            nd: resolvedNd,
            status: statusText,
            appBh,
            appNd,
            sheetBh,
            sheetNd
          };

          if (typeOfSync === 'day') {
            singleDayLogs.push({
              id: meta.id,
              name: appItemName,
              status: statusText,
              appBh,
              appNd,
              sheetBh,
              sheetNd,
              resolvedBh,
              resolvedNd
            });
          }
        });

        // Compute SUM and Total values based on merged values
        const sieuAmVals: { bh: number; nd: number }[] = [];
        const noiSoiVals: { bh: number; nd: number }[] = [];
        const xQuangVals: { bh: number; nd: number }[] = [];
        const dienTimVals: { bh: number; nd: number }[] = [];
        const xetNghiemVals: { bh: number; nd: number }[] = [];

        rowMetadata.forEach(meta => {
          if (!meta.id) return;
          const val = mergedValues[meta.id];
          if (!val) return;
          if (meta.group === "sieuAm") sieuAmVals.push(val);
          else if (meta.group === "noiSoi") noiSoiVals.push(val);
          else if (meta.group === "xQuang") xQuangVals.push(val);
          else if (meta.group === "dienTim") dienTimVals.push(val);
          else if (meta.group === "xetNghiem") xetNghiemVals.push(val);
        });

        const sumSA_bh = sieuAmVals.reduce((acc, v) => acc + v.bh, 0);
        const sumSA_nd = sieuAmVals.reduce((acc, v) => acc + v.nd, 0);

        const sumNS_bh = noiSoiVals.reduce((acc, v) => acc + v.bh, 0);
        const sumNS_nd = noiSoiVals.reduce((acc, v) => acc + v.nd, 0);

        const sumXQ_bh = xQuangVals.reduce((acc, v) => acc + v.bh, 0);
        const sumXQ_nd = xQuangVals.reduce((acc, v) => acc + v.nd, 0);

        const sumDT_bh = dienTimVals.reduce((acc, v) => acc + v.bh, 0);
        const sumDT_nd = dienTimVals.reduce((acc, v) => acc + v.nd, 0);

        const sumXN_bh = xetNghiemVals.reduce((acc, v) => acc + v.bh, 0);
        const sumXN_nd = xetNghiemVals.reduce((acc, v) => acc + v.nd, 0);

        const total_bh = sumSA_bh + sumNS_bh + sumXQ_bh + sumDT_bh + sumXN_bh;
        const total_nd = sumSA_nd + sumNS_nd + sumXQ_nd + sumDT_nd + sumXN_nd;

        // Build the 35 rows of values
        const sheetRows: any[][] = [];

        // Row 7 to 12
        sheetRows.push([formatCellVal(mergedValues['sieuAm_tim']?.bh), formatCellVal(mergedValues['sieuAm_tim']?.nd)]);
        sheetRows.push([formatCellVal(mergedValues['sieuAm_mach']?.bh), formatCellVal(mergedValues['sieuAm_mach']?.nd)]);
        sheetRows.push([formatCellVal(mergedValues['sieuAm_thai4d']?.bh), formatCellVal(mergedValues['sieuAm_thai4d']?.nd)]);
        sheetRows.push([formatCellVal(mergedValues['sieuAm_tongquat']?.bh), formatCellVal(mergedValues['sieuAm_tongquat']?.nd)]);
        sheetRows.push([formatCellVal(mergedValues['sieuAm_danHoi']?.bh), formatCellVal(mergedValues['sieuAm_danHoi']?.nd)]);
        sheetRows.push([formatCellVal(mergedValues['sieuAm_canThiep']?.bh), formatCellVal(mergedValues['sieuAm_canThiep']?.nd)]);

        // Row 13 - Siêu âm SUM
        sheetRows.push([formatCellVal(sumSA_bh), formatCellVal(sumSA_nd)]);

        // Row 14 to 22
        sheetRows.push([formatCellVal(mergedValues['noiSoi_daDay']?.bh), formatCellVal(mergedValues['noiSoi_daDay']?.nd)]);
        sheetRows.push([formatCellVal(mergedValues['noiSoi_daiTrucTrang']?.bh), formatCellVal(mergedValues['noiSoi_daiTrucTrang']?.nd)]);
        sheetRows.push([formatCellVal(mergedValues['noiSoi_trucTrang']?.bh), formatCellVal(mergedValues['noiSoi_trucTrang']?.nd)]);
        sheetRows.push([formatCellVal(mergedValues['noiSoi_sigma']?.bh), formatCellVal(mergedValues['noiSoi_sigma']?.nd)]);
        sheetRows.push([formatCellVal(mergedValues['noiSoi_thutThao']?.bh), formatCellVal(mergedValues['noiSoi_thutThao']?.nd)]);
        sheetRows.push([formatCellVal(mergedValues['noiSoi_catPolyp']?.bh), formatCellVal(mergedValues['noiSoi_catPolyp']?.nd)]);
        sheetRows.push([formatCellVal(mergedValues['noiSoi_clotest']?.bh), formatCellVal(mergedValues['noiSoi_clotest']?.nd)]);
        sheetRows.push([formatCellVal(mergedValues['noiSoi_gayMeDaDayDaiTrang']?.bh), formatCellVal(mergedValues['noiSoi_gayMeDaDayDaiTrang']?.nd)]);
        sheetRows.push([formatCellVal(mergedValues['noiSoi_gayMeDon']?.bh), formatCellVal(mergedValues['noiSoi_gayMeDon']?.nd)]);

        // Row 23 - Nội soi SUM
        sheetRows.push([formatCellVal(sumNS_bh), formatCellVal(sumNS_nd)]);

        // Row 24 to 26
        sheetRows.push([formatCellVal(mergedValues['xQuang_thuong']?.bh), formatCellVal(mergedValues['xQuang_thuong']?.nd)]);
        sheetRows.push([formatCellVal(mergedValues['xQuang_dacBiet']?.bh), formatCellVal(mergedValues['xQuang_dacBiet']?.nd)]);
        sheetRows.push([formatCellVal(mergedValues['xQuang_clvt']?.bh), formatCellVal(mergedValues['xQuang_clvt']?.nd)]);

        // Row 27 - X-quang SUM
        sheetRows.push([formatCellVal(sumXQ_bh), formatCellVal(sumXQ_nd)]);

        // Row 28 to 29
        sheetRows.push([formatCellVal(mergedValues['dienTim_thuong']?.bh), formatCellVal(mergedValues['dienTim_thuong']?.nd)]);
        sheetRows.push([formatCellVal(mergedValues['dienTim_luuHuyetNao']?.bh), formatCellVal(mergedValues['dienTim_luuHuyetNao']?.nd)]);

        // Row 30 to 39
        sheetRows.push([formatCellVal(mergedValues['xetNghiem_sinhHoa']?.bh), formatCellVal(mergedValues['xetNghiem_sinhHoa']?.nd)]);
        sheetRows.push([formatCellVal(mergedValues['xetNghiem_huyetHoc']?.bh), formatCellVal(mergedValues['xetNghiem_huyetHoc']?.nd)]);
        sheetRows.push([formatCellVal(mergedValues['xetNghiem_nuocTieu']?.bh), formatCellVal(mergedValues['xetNghiem_nuocTieu']?.nd)]);
        sheetRows.push([formatCellVal(mergedValues['xetNghiem_viSinh']?.bh), formatCellVal(mergedValues['xetNghiem_viSinh']?.nd)]);
        sheetRows.push([formatCellVal(mergedValues['xetNghiem_mienDich']?.bh), formatCellVal(mergedValues['xetNghiem_mienDich']?.nd)]);
        sheetRows.push([formatCellVal(mergedValues['xetNghiem_melatec']?.bh), formatCellVal(mergedValues['xetNghiem_melatec']?.nd)]);
        sheetRows.push([formatCellVal(mergedValues['xetNghiem_hopeHpv']?.bh), formatCellVal(mergedValues['xetNghiem_hopeHpv']?.nd)]);
        sheetRows.push([formatCellVal(mergedValues['xetNghiem_hopePap']?.bh), formatCellVal(mergedValues['xetNghiem_hopePap']?.nd)]);
        sheetRows.push([formatCellVal(mergedValues['xetNghiem_teBao']?.bh), formatCellVal(mergedValues['xetNghiem_teBao']?.nd)]);
        sheetRows.push([formatCellVal(mergedValues['xetNghiem_thinPrep']?.bh), formatCellVal(mergedValues['xetNghiem_thinPrep']?.nd)]);

        // Row 40 - Xét nghiệm SUM
        sheetRows.push([formatCellVal(sumXN_bh), formatCellVal(sumXN_nd)]);

        // Row 41 - GRAND TOTAL
        sheetRows.push([formatCellVal(total_bh), formatCellVal(total_nd)]);

        dataPayload.push({
          range,
          values: sheetRows
        });
        appsScriptUpdates.push({
          sheetName,
          startRow: 7,
          startCol: day * 2 + 1,
          values: sheetRows
        });
      }

      // Build detailed statistics for multi-day
      let syncedDays: string[] = [];
      let unsyncedDays: { date: string; reason: string }[] = [];
      let largeSyncSummary: any = null;

      if (typeOfSync === 'week') {
        const d = new Date(date);
        const dayOfWeek = d.getDay();
        const distanceToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
        const monday = new Date(d);
        monday.setDate(d.getDate() + distanceToMonday);

        const weekDates: string[] = [];
        for (let i = 0; i < 7; i++) {
          const dayDate = new Date(monday);
          dayDate.setDate(monday.getDate() + i);
          const y = dayDate.getFullYear();
          const m = String(dayDate.getMonth() + 1).padStart(2, '0');
          const dayNum = String(dayDate.getDate()).padStart(2, '0');
          weekDates.push(`${y}-${m}-${dayNum}`);
        }

        weekDates.forEach(dStr => {
          const rep = reportsToSync.find(r => r.date === dStr);
          if (rep) {
            syncedDays.push(dStr);
          } else {
            const anyRep = reports.find(r => r.date === dStr);
            const reason = anyRep ? "Báo cáo chưa được duyệt" : "Không có dữ liệu báo cáo";
            unsyncedDays.push({ date: dStr, reason });
          }
        });
      } else if (typeOfSync === 'month') {
        const yearNum = parseInt(year, 10);
        const monthNum = parseInt(month, 10);
        const daysInMonth = new Date(yearNum, monthNum, 0).getDate();
        const monthDates: string[] = [];
        for (let d = 1; d <= daysInMonth; d++) {
          const dayStr = String(d).padStart(2, '0');
          const monthStr = String(monthNum).padStart(2, '0');
          monthDates.push(`${yearNum}-${monthStr}-${dayStr}`);
        }

        monthDates.forEach(dStr => {
          const rep = reportsToSync.find(r => r.date === dStr);
          if (rep) {
            syncedDays.push(dStr);
          } else {
            const anyRep = reports.find(r => r.date === dStr);
            const reason = anyRep ? "Báo cáo chưa được duyệt" : "Không có dữ liệu báo cáo";
            unsyncedDays.push({ date: dStr, reason });
          }
        });
      } else if (typeOfSync === 'year') {
        const yearNum = parseInt(year, 10);
        const isLeap = (yearNum % 4 === 0 && yearNum % 100 !== 0) || (yearNum % 400 === 0);
        const totalDaysInYear = isLeap ? 366 : 365;

        const yearPrefix = `${year}-`;
        const yearReports = reports.filter(r => r.date.startsWith(yearPrefix));
        const draftCount = yearReports.filter(r => r.status === 'draft').length;
        const missingCount = totalDaysInYear - yearReports.length;

        largeSyncSummary = {
          syncedCount: reportsToSync.length,
          unsyncedCount: totalDaysInYear - reportsToSync.length,
          reasons: [
            { reason: "Bản nháp (chưa được duyệt)", count: draftCount },
            { reason: "Không có dữ liệu báo cáo", count: missingCount }
          ]
        };
      } else if (typeOfSync === 'all') {
        const draftCount = reports.filter(r => r.status === 'draft').length;
        largeSyncSummary = {
          syncedCount: reportsToSync.length,
          unsyncedCount: draftCount,
          reasons: [
            { reason: "Bản nháp (chưa được duyệt)", count: draftCount }
          ]
        };
      }

      job.progress = useAppsScript
        ? "Đang truyền tải dữ liệu qua Google Apps Script Webhook..."
        : "Đang truyền tải dữ liệu hàng loạt lên máy chủ Google Sheets...";
      job.percent = 85;
      activeSyncJobs.set(jobId, { ...job });

      if (useAppsScript) {
        await callAppsScriptWebhook(cleanAppsScriptUrl, {
          action: "batch_write",
          spreadsheetId,
          updates: appsScriptUpdates
        });
      } else {
        // Gửi yêu cầu lên Google Sheets API
        const googleApiUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`;
        
        const response = await googleFetch(googleApiUrl, {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${cleanToken}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            valueInputOption: "USER_ENTERED",
            data: dataPayload
          })
        });

        const resultData = await response.json();

        if (!response.ok) {
          console.log("[Sheets API Sync Info] Google Sheets API response status not ok:", JSON.stringify(resultData));
          const errMsg = resultData.error?.message || "Lỗi giao dịch với Google API.";
          throw new Error(`Không thể cập nhật Google Sheets: ${errMsg}`);
        }
      }

      job.progress = "Đang ghi nhận nhật ký hệ thống...";
      job.percent = 95;
      activeSyncJobs.set(jobId, { ...job });

      // Ghi nhận Audit Log
      let detailsLogText = "";
      let successMsgText = "";

      if (typeOfSync === 'day') {
        detailsLogText = `Đồng bộ số liệu báo cáo ngày ${date} lên Google Sheets`;
        successMsgText = `Đã đồng bộ thành công dữ liệu ngày ${date} lên Google Sheets.`;
      } else if (typeOfSync === 'week') {
        detailsLogText = `Đồng bộ số liệu báo cáo tuần chứa ngày ${date} lên Google Sheets (${reportsToSync.length} ngày)`;
        successMsgText = `Đã đồng bộ thành công dữ liệu tuần chứa ngày ${date} lên Google Sheets.`;
      } else if (typeOfSync === 'month') {
        detailsLogText = `Đồng bộ báo cáo Tháng ${month}/${year} lên Google Sheets (${reportsToSync.length} ngày)`;
        successMsgText = `Đã đồng bộ thành công dữ liệu của báo cáo Tháng ${month}/${year}.`;
      } else if (typeOfSync === 'year') {
        detailsLogText = `Đồng bộ báo cáo cả năm ${year} lên Google Sheets (${reportsToSync.length} ngày)`;
        successMsgText = `Đã đồng bộ thành công dữ liệu năm ${year} lên Google Sheets.`;
      } else if (typeOfSync === 'all') {
        detailsLogText = `Đồng bộ toàn bộ báo cáo trong hệ thống lên Google Sheets (${reportsToSync.length} ngày)`;
        successMsgText = `Đã đồng bộ toàn bộ dữ liệu báo cáo trong hệ thống lên Google Sheets (${reportsToSync.length} ngày).`;
      }

      serverAuditLogs.unshift({
        id: "log_" + Date.now(),
        actor: activeUser || "Hệ thống",
        action: "Đồng bộ Google Sheets",
        details: detailsLogText,
        timestamp: new Date().toISOString()
      });

      // Complete job
      job.status = 'completed';
      job.percent = 100;
      job.progress = 'Đồng bộ hoàn tất!';
      job.message = successMsgText;
      job.updatedRangesCount = dataPayload.length;
      job.details = {
        dayDetails: singleDayLogs,
        syncedDays,
        unsyncedDays,
        largeSync: largeSyncSummary
      };
      activeSyncJobs.set(jobId, { ...job });

    } catch (err: any) {
      console.log("[Sheets Sync Network Info] Background Sync Exception:", err?.message || err);
      job.status = 'failed';
      job.error = err?.message || "Không thể kết nối đến máy chủ Google Sheets.";
      job.progress = `Lỗi đồng bộ: ${err?.message || "Lỗi không xác định."}`;
      activeSyncJobs.set(jobId, { ...job });
    }
  });

  // Response immediately
  res.json({
    success: true,
    queued: true,
    jobId: jobId,
    message: "Đã tiếp nhận và xếp hàng đồng bộ Google Sheets ngầm thành công."
  });
});

// 7. Google Sheets API Pull Endpoint
app.post("/api/sheets/pull", async (req, res) => {
  const { month, year, accessToken, spreadsheetUrl, apiKey, appsScriptUrl, pullAllMonth, date, activeUser, syncType, overwrite } = req.body;

  let activeToken = accessToken || systemSettings.googleAccessToken;
  
  if (accessToken && accessToken !== systemSettings.googleAccessToken) {
    systemSettings.googleAccessToken = accessToken;
    systemSettings.googleTokenRefreshedAt = Date.now();
    saveDocument("settings", "global", systemSettings);
    activeToken = accessToken;
  }

  const cleanToken = String(activeToken || "").trim().replace(/^Bearer\s+/i, "");
  const cleanApiKey = String(apiKey || systemSettings.googleApiKey || "").trim();
  const cleanAppsScriptUrl = String(appsScriptUrl || (systemSettings as any).googleAppsScriptUrl || "").trim();

  if (!cleanToken && !cleanApiKey && !cleanAppsScriptUrl) {
    return res.status(400).json({ error: "Thiếu thông tin kết nối Google Sheets. Vui lòng nhập Google API Key (cho bảng tính công khai), Google Apps Script Webhook, hoặc kết nối tài khoản Google." });
  }

  const targetYearForSheet =
    (date && String(date).split("-")[0]) ||
    (year !== undefined && year !== null ? String(year) : String(new Date().getFullYear()));
  const cleanUrl = resolveSpreadsheetUrlForYear(targetYearForSheet, systemSettings, spreadsheetUrl);

  // Extract Spreadsheet ID from URL safely
  const spreadsheetId = extractSpreadsheetIdFromUrl(cleanUrl);
  if (cleanUrl && !spreadsheetId) {
    return res.status(400).json({ error: "Đường dẫn Google Sheets không đúng định dạng." });
  }

  if (!spreadsheetId && !cleanAppsScriptUrl) {
    return res.status(400).json({ error: "Không tìm thấy Spreadsheet ID từ đường dẫn đã cung cấp." });
  }

  let existingSheetTitles: string[] = [];
  let useAppsScriptForPull = !cleanToken && !cleanApiKey && !!cleanAppsScriptUrl;
  let useApiKeyOnly = !cleanToken && !!cleanApiKey;

  if (!useAppsScriptForPull) {
    const metaUrl = useApiKeyOnly
      ? `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties&key=${encodeURIComponent(cleanApiKey)}`
      : `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties`;

    try {
      const metaResponse = await googleFetch(metaUrl, useApiKeyOnly ? {} : {
        headers: {
          "Authorization": `Bearer ${cleanToken}`
        }
      });

      if (!metaResponse.ok) {
        if ((metaResponse.status === 401 || metaResponse.status === 403) && cleanAppsScriptUrl) {
          console.log("[Sheets API Pull] Switching to Google Apps Script Webhook fallback...");
          useAppsScriptForPull = true;
        } else {
          let metaErrData: any = {};
          try {
            metaErrData = await metaResponse.json();
          } catch (e) {
            metaErrData = { error: { message: `HTTP status text: ${metaResponse.statusText}` } };
          }
          console.log("[Sheets API Pull Info] Metadata details fetched or failed:", JSON.stringify(metaErrData));
          const status = metaResponse.status;
          if (status === 401) {
            return res.status(401).json({
              error: "Mã kết nối Google Access Token đã hết hạn hoặc không hợp lệ (Lỗi 401). Bạn có thể nhập Google API Key (cho bảng tính công khai), dán Google Apps Script Webhook, hoặc kết nối lại Google Account."
            });
          } else if (status === 403) {
            return res.status(403).json({
              error: useApiKeyOnly
                ? "Google API Key không hợp lệ hoặc bảng tính chưa bật chế độ chia sẻ công khai ('Bất kỳ ai có đường liên kết đều có thể xem')."
                : "Tài khoản Google liên kết không có quyền truy cập tài liệu Google Sheets này (Lỗi 403)."
            });
          } else if (status === 404) {
            return res.status(404).json({
              error: "Không tìm thấy tài liệu Google Sheets này (Lỗi 404). Vui lòng kiểm tra lại chính xác đường dẫn."
            });
          } else {
            const errMsg = metaErrData.error?.message || "Lỗi xác thực hoặc kết nối với Google API.";
            return res.status(status).json({
              error: `Không thể kết nối đến Google Sheets: ${errMsg}`
            });
          }
        }
      } else {
        let metaData: any = {};
        try {
          metaData = await metaResponse.json();
        } catch (e) {
          return res.status(500).json({ error: "Phản hồi từ Google API không đúng định dạng JSON." });
        }
        existingSheetTitles = (metaData.sheets || []).map((s: any) => s.properties?.title || "");
        if (!systemSettings.googleAccessToken && cleanApiKey) {
          useApiKeyOnly = true;
        }
      }
    } catch (err: any) {
      if (cleanAppsScriptUrl) {
        useAppsScriptForPull = true;
      } else {
        console.log("[Sheets Pull Network Info] Exception thrown during pull metadata fetch:", err?.message || err);
        return res.status(500).json({ error: "Không thể kết nối máy chủ Google API để xác thực quyền truy cập: " + (err.message || "") });
      }
    }
  }

  if (useAppsScriptForPull) {
    try {
      const hookMeta = await callAppsScriptWebhook(cleanAppsScriptUrl, {
        action: "get_sheets_and_values",
        spreadsheetId,
        ranges: []
      });
      existingSheetTitles = (hookMeta.sheets || []).map((s: any) => s.title || "");
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || "Không thể kết nối Google Apps Script Webhook." });
    }
  }

  // Determine which dates we want to pull
  const typeOfPull = syncType || (pullAllMonth ? 'month' : 'day');
  const datesToPull: string[] = [];

  if (typeOfPull === 'day') {
    if (!date) {
      return res.status(400).json({ error: "Thiếu ngày cần tải xuống." });
    }
    datesToPull.push(date);
  } else if (typeOfPull === 'week') {
    if (!date) {
      return res.status(400).json({ error: "Thiếu ngày để xác định tuần cần tải xuống." });
    }
    const d = new Date(date);
    const dayOfWeek = d.getDay();
    const distanceToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(d);
    monday.setDate(d.getDate() + distanceToMonday);
    for (let i = 0; i < 7; i++) {
      const dayDate = new Date(monday);
      dayDate.setDate(monday.getDate() + i);
      const y = dayDate.getFullYear();
      const m = String(dayDate.getMonth() + 1).padStart(2, '0');
      const dayNum = String(dayDate.getDate()).padStart(2, '0');
      datesToPull.push(`${y}-${m}-${dayNum}`);
    }
  } else if (typeOfPull === 'month') {
    const prefix = `${year}-${String(month).padStart(2, "0")}-`;
    for (let d = 1; d <= 31; d++) {
      datesToPull.push(`${prefix}${String(d).padStart(2, '0')}`);
    }
  } else if (typeOfPull === 'year' || typeOfPull === 'all') {
    const monthTabs = existingSheetTitles.filter(t => t.match(/^Tháng\s+\d+$/i));
    for (const tab of monthTabs) {
      const mMatch = tab.match(/\d+/);
      if (mMatch) {
        const mNum = parseInt(mMatch[0], 10);
        const prefix = `${year}-${String(mNum).padStart(2, "0")}-`;
        for (let d = 1; d <= 31; d++) {
          datesToPull.push(`${prefix}${String(d).padStart(2, '0')}`);
        }
      }
    }
  }

  // Group dates to pull by Year-Month
  const ymGroups: { [key: string]: { year: string; month: number; days: number[] } } = {};
  for (const dt of datesToPull) {
    const parts = dt.split("-");
    if (parts.length < 3) continue;
    const y = parts[0];
    const m = parseInt(parts[1], 10);
    const d = parseInt(parts[2], 10);
    
    const key = `${y}-${m}`;
    if (!ymGroups[key]) {
      ymGroups[key] = { year: y, month: m, days: [] };
    }
    ymGroups[key].days.push(d);
  }

  // Build range requests for standard C7:BL40 blocks
  const rangesParams: string[] = [];
  const rawRangesList: string[] = [];
  const groupKeys = Object.keys(ymGroups);
  const resolvedGroupsMap: { [key: string]: string } = {};

  for (const ymKey of groupKeys) {
    const group = ymGroups[ymKey];
    const sheetNameNormal = `Tháng ${group.month}`;
    const sheetNamePad = `Tháng ${String(group.month).padStart(2, "0")}`;
    
    let resolvedName = "";
    if (existingSheetTitles.includes(sheetNameNormal)) {
      resolvedName = sheetNameNormal;
    } else if (existingSheetTitles.includes(sheetNamePad)) {
      resolvedName = sheetNamePad;
    }
    
    if (resolvedName) {
      const rawRange = `'${resolvedName}'!C7:BL40`;
      rawRangesList.push(rawRange);
      rangesParams.push(`ranges=${encodeURIComponent(rawRange)}`);
      resolvedGroupsMap[ymKey] = resolvedName;
    }
  }

  if (rangesParams.length === 0) {
    return res.status(404).json({
      error: `Không tìm thấy bất kỳ trang tính dạng 'Tháng X' nào phù hợp trong Google Sheets để tải dữ liệu về.`
    });
  }

  // Fetch all value ranges in one batchGet call (or via Apps Script Webhook)
  let valueRanges: any[] = [];
  if (useAppsScriptForPull) {
    try {
      const hookVals = await callAppsScriptWebhook(cleanAppsScriptUrl, {
        action: "get_sheets_and_values",
        spreadsheetId,
        ranges: rawRangesList
      });
      const valuesByRange = hookVals.valuesByRange || {};
      valueRanges = rawRangesList.map(r => ({
        range: r,
        values: valuesByRange[r] || []
      }));
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || "Lỗi đọc dữ liệu từ Google Apps Script Webhook." });
    }
  } else {
    const batchGetUrl = useApiKeyOnly
      ? `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchGet?${rangesParams.join("&")}&key=${encodeURIComponent(cleanApiKey)}`
      : `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchGet?${rangesParams.join("&")}`;
    try {
      const valResponse = await googleFetch(batchGetUrl, useApiKeyOnly ? {} : {
        headers: {
          "Authorization": `Bearer ${cleanToken}`
        }
      });

      if (!valResponse.ok) {
        const valErrData = await valResponse.json() as any;
        console.log("[Sheets API Pull Info] Values read response not ok:", JSON.stringify(valErrData));
        return res.status(valResponse.status).json({
          error: `Không thể đọc dữ liệu từ Google Sheets: ${valErrData.error?.message || "Lỗi đọc dữ liệu"}`
        });
      }

      const valData = await valResponse.json() as any;
      valueRanges = valData.valueRanges || [];
    } catch (err: any) {
      console.log("[Sheets Pull Network Info] Exception in Sheets value read:", err?.message || err);
      return res.status(500).json({ error: "Không thể kết nối máy chủ Google API để đọc dữ liệu: " + (err.message || "") });
    }
  }

  // Map of row index to item ID
  const rowItemIds: (string | null)[] = [
    'sieuAm_tim',                  // index 0, row 7
    'sieuAm_mach',                 // index 1, row 8
    'sieuAm_thai4d',               // index 2, row 9
    'sieuAm_tongquat',             // index 3, row 10
    'sieuAm_danHoi',               // index 4, row 11
    'sieuAm_canThiep',             // index 5, row 12
    null,                          // index 6, row 13 (sieuAm SUM)
    'noiSoi_daDay',                // index 7, row 14
    'noiSoi_daiTrucTrang',         // index 8, row 15
    'noiSoi_trucTrang',            // index 9, row 16
    'noiSoi_sigma',                // index 10, row 17
    'noiSoi_thutThao',             // index 11, row 18
    'noiSoi_catPolyp',             // index 12, row 19
    'noiSoi_clotest',              // index 13, row 20
    'noiSoi_gayMeDaDayDaiTrang',   // index 14, row 21
    'noiSoi_gayMeDon',             // index 15, row 22
    null,                          // index 16, row 23 (noiSoi SUM)
    'xQuang_thuong',               // index 17, row 24
    'xQuang_dacBiet',              // index 18, row 25
    'xQuang_clvt',                 // index 19, row 26
    null,                          // index 20, row 27 (xQuang SUM)
    'dienTim_thuong',              // index 21, row 28
    'dienTim_luuHuyetNao',         // index 22, row 29
    'xetNghiem_sinhHoa',           // index 23, row 30
    'xetNghiem_huyetHoc',          // index 24, row 31
    'xetNghiem_nuocTieu',          // index 25, row 32
    'xetNghiem_viSinh',            // index 26, row 33
    'xetNghiem_mienDich',          // index 27, row 34
    'xetNghiem_melatec',           // index 28, row 35
    'xetNghiem_hopeHpv',           // index 29, row 36
    'xetNghiem_hopePap',           // index 30, row 37
    'xetNghiem_teBao',             // index 31, row 38
    'xetNghiem_thinPrep',          // index 32, row 39
    null,                          // index 33, row 40 (xetNghiem SUM)
  ];

  let countUpdated = 0;
  let countCreated = 0;
  let countSkipped = 0;
  const pulledDates: string[] = [];

  // Process fetched ranges
  for (const ymKey of groupKeys) {
    const group = ymGroups[ymKey];
    const resolvedName = resolvedGroupsMap[ymKey];
    if (!resolvedName) continue;

    // Find custom valueRange that matches
    const valRange = valueRanges.find(r => r.range && r.range.includes(resolvedName));
    if (!valRange) continue;

    const rawRows = valRange.values || [];

    for (const d of group.days) {
      const targetDateStr = `${group.year}-${String(group.month).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

      // Column C in sheets matches (d-1)*2 index relative to base C
      const colBhIdx = (d - 1) * 2;
      const colNdIdx = (d - 1) * 2 + 1;

      // Prepare items array
      const parsedItems: any[] = [];
      let hasData = false;

      // Map rows in rawRows to items
      rowItemIds.forEach((itemId, rIdx) => {
        if (!itemId) return; // Skip SUM rows

        const rowData = rawRows[rIdx] || [];
        const bhRaw = rowData[colBhIdx];
        const ndRaw = rowData[colNdIdx];

        const bhVal = (bhRaw !== undefined && bhRaw !== "") ? parseInt(bhRaw) : 0;
        const ndVal = (ndRaw !== undefined && ndRaw !== "") ? parseInt(ndRaw) : 0;

        const bhNum = isNaN(bhVal) ? 0 : bhVal;
        const ndNum = isNaN(ndVal) ? 0 : ndVal;

        if (bhNum > 0 || ndNum > 0) {
          hasData = true;
        }

        // Find standard label & category from serverProcedures
        const standardProc = serverProcedures.find(p => p.id === itemId);
        parsedItems.push({
          id: itemId,
          name: standardProc?.name || itemId,
          category: standardProc?.category || "other",
          bh: bhNum,
          nd: ndNum
        });
      });

      // Check if report already exists in database
      const existingIdx = reports.findIndex(r => r.date === targetDateStr);
      const isOverwrite = overwrite === true || overwrite === "true";

      if (!hasData) {
        // If the sheet has no data for this day, but overwrite is true and the report already exists,
        // we should proceed to overwrite the existing report with 0/empty values.
        // Otherwise, skip it (no need to create a new empty report)
        if (isOverwrite && existingIdx !== -1) {
          // Proceed to update the existing report to all 0s
        } else {
          continue; 
        }
      }

      if (existingIdx !== -1) {
        // Respect overwrite choice:
        if (!isOverwrite) {
          // Merge logic: synchronize all technical services from source to destination,
          // bypassing those technical services where destination already has non-zero data (different from 0).
          const existingReport = reports[existingIdx];
          let mergedAny = false;
          
          // Deep copy existing items to prevent reference mutations
          const mergedItems = (existingReport.items || []).map((item: any) => ({ ...item }));

          for (const sourceItem of parsedItems) {
            const destItemIdx = mergedItems.findIndex(di => di.id === sourceItem.id);
            if (destItemIdx !== -1) {
              const destItem = mergedItems[destItemIdx];
              const currentBh = destItem.bh || 0;
              const currentNd = destItem.nd || 0;
              
              // If destination has NO data (meaning both bh and nd are 0)
              if (currentBh === 0 && currentNd === 0) {
                const sourceBh = sourceItem.bh || 0;
                const sourceNd = sourceItem.nd || 0;
                
                // If source has actual non-zero data to copy
                if (sourceBh !== 0 || sourceNd !== 0) {
                  mergedItems[destItemIdx] = {
                    ...destItem,
                    bh: sourceBh,
                    nd: sourceNd
                  };
                  mergedAny = true;
                }
              }
              // If destination has data (different from 0), we bypass/skip it!
            } else {
              // Service from source does not exist in destination, so we add it
              mergedItems.push(sourceItem);
              mergedAny = true;
            }
          }

          if (mergedAny) {
            reports[existingIdx] = {
              ...existingReport,
              items: mergedItems,
              status: "approved",
              approvedBy: activeUser || "Hệ thống (Google Sheets Pull - Trộn an toàn)",
              submittedAt: new Date().toISOString()
            };
            saveDocument("reports", targetDateStr, reports[existingIdx]);
            countUpdated++;
            if (!pulledDates.includes(targetDateStr)) {
              pulledDates.push(targetDateStr);
            }
          } else {
            countSkipped++;
          }
          continue; 
        }

        reports[existingIdx] = {
          ...reports[existingIdx],
          items: parsedItems,
          status: "approved",
          approvedBy: activeUser || "Hệ thống (Google Sheets Pull)",
          submittedAt: new Date().toISOString()
        };
        saveDocument("reports", targetDateStr, reports[existingIdx]);
        countUpdated++;
        if (!pulledDates.includes(targetDateStr)) {
          pulledDates.push(targetDateStr);
        }
      } else {
        const newReport = {
          date: targetDateStr,
          status: "approved",
          submittedBy: "Hệ thống (Google Sheets Pull)",
          submittedAt: new Date().toISOString(),
          approvedBy: activeUser || "Hệ thống (Google Sheets Pull)",
          items: parsedItems
        };
        reports.push(newReport);
        saveDocument("reports", targetDateStr, newReport);
        countCreated++;
        if (!pulledDates.includes(targetDateStr)) {
          pulledDates.push(targetDateStr);
        }
      }
    }
  }

  // Sort pulledDates chronologically
  pulledDates.sort();

  // Submit Audit Log and Notification
  let detailsLog = "";
  let successMessage = "";

  if (typeOfPull === 'day') {
    detailsLog = `Tải dữ liệu báo cáo ngày ${date} từ Google Sheets (Cập nhật: ${countUpdated}, Tạo mới: ${countCreated}, Bỏ qua: ${countSkipped})`;
    successMessage = `Đã tải thành công dữ liệu ngày ${date} từ Google Sheets. (Cập nhật: ${countUpdated}, Tạo mới: ${countCreated}, Bỏ qua: ${countSkipped})`;
  } else if (typeOfPull === 'week') {
    detailsLog = `Tải dữ liệu tuần chứa ngày ${date} từ Google Sheets (Cập nhật: ${countUpdated}, Tạo mới: ${countCreated}, Bỏ qua: ${countSkipped})`;
    successMessage = `Đã tải thành công dữ liệu tuần từ Google Sheets. (Cập nhật: ${countUpdated}, Tạo mới: ${countCreated}, Bỏ qua: ${countSkipped})`;
  } else if (typeOfPull === 'month') {
    detailsLog = `Tải toàn bộ số liệu của Tháng ${month}/${year} từ Google Sheets (Cập nhật: ${countUpdated}, Tạo mới: ${countCreated}, Bỏ qua: ${countSkipped})`;
    successMessage = `Đã tải thành công toàn bộ số liệu của Tháng ${month}/${year} từ Google Sheets. (Cập nhật: ${countUpdated}, Tạo mới: ${countCreated}, Bỏ qua: ${countSkipped})`;
  } else if (typeOfPull === 'year') {
    detailsLog = `Tải toàn bộ số liệu của Năm ${year} từ Google Sheets (Cập nhật: ${countUpdated}, Tạo mới: ${countCreated}, Bỏ qua: ${countSkipped})`;
    successMessage = `Đã tải thành công toàn bộ số liệu của Năm ${year} từ Google Sheets. (Cập nhật: ${countUpdated}, Tạo mới: ${countCreated}, Bỏ qua: ${countSkipped})`;
  } else if (typeOfPull === 'all') {
    detailsLog = `Tải toàn bộ số liệu các tháng hiện có từ Google Sheets (Cập nhật: ${countUpdated}, Tạo mới: ${countCreated}, Bỏ qua: ${countSkipped})`;
    successMessage = `Đã tải thành công toàn bộ số liệu các tháng hiện có từ Google Sheets. (Cập nhật: ${countUpdated}, Tạo mới: ${countCreated}, Bỏ qua: ${countSkipped})`;
  }

  const newLog = {
    id: "log_" + Date.now(),
    actor: activeUser || "Hệ thống",
    action: "Tải từ Google Sheets",
    details: detailsLog,
    timestamp: new Date().toISOString()
  };
  serverAuditLogs.unshift(newLog);
  saveDocument("auditLogs", newLog.id, newLog);

  // Submit to System notifications
  const newNotif = {
    id: "n_" + Date.now(),
    title: "Tải dữ liệu Google Sheets thành công",
    content: `${activeUser || "Hệ thống"} đã tải dữ liệu Google Sheets: ${detailsLog}`,
    timestamp: new Date().toISOString(),
    type: "update" as 'meeting' | 'task' | 'update' | 'report' | 'system' | 'alert',
    read: false,
  };
  notifications.unshift(newNotif);
  saveDocument("notifications", newNotif.id, newNotif);

  res.json({
    success: true,
    message: successMessage,
    countUpdated,
    countCreated,
    countSkipped,
    pulledDates
  });
});

// 8. Google Sheets Auto-Sync & Telegram Reporting
function getYesterdayDateInVietnam() {
  const vnTime = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Ho_Chi_Minh" }));
  vnTime.setDate(vnTime.getDate() - 1);
  const y = vnTime.getFullYear();
  const m = String(vnTime.getMonth() + 1).padStart(2, '0');
  const d = String(vnTime.getDate()).padStart(2, '0');
  return {
    dateStr: `${y}-${m}-${d}`,
    year: y,
    month: vnTime.getMonth() + 1,
    day: vnTime.getDate()
  };
}

async function getFreshAccessToken(clientId: string, clientSecret: string, refreshToken: string): Promise<string> {
  return gsGetFreshAccessToken(clientId, clientSecret, refreshToken);
}

async function googleFetch(url: string, options: RequestInit = {}): Promise<Response> {
  return gsGoogleFetch(url, options, systemSettings, async (updated) => {
    Object.assign(systemSettings, updated);
    await saveDocument("settings", "global", systemSettings);
  });
}

async function callAppsScriptWebhook(webhookUrl: string, payload: any): Promise<any> {
  const cleanWebhook = String(webhookUrl || "").trim();
  if (!cleanWebhook || !/^https?:\/\//i.test(cleanWebhook)) {
    throw new Error("Đường dẫn Google Apps Script Webhook không hợp lệ.");
  }

  const response = await fetch(cleanWebhook, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload),
    redirect: "follow",
    signal: AbortSignal.timeout(30000)
  });

  const text = await response.text();
  if (!response.ok) {
    throw new Error(`Google Apps Script trả về lỗi HTTP ${response.status}: ${text.slice(0, 200)}`);
  }

  if (text.trim().startsWith("<")) {
    throw new Error(
      "Google Apps Script Webhook yêu cầu đăng nhập hoặc chưa mở quyền công khai. Vui lòng triển khai lại Apps Script với quyền: Thực thi dưới dạng 'Tôi' (Me) và Ai có quyền truy cập 'Bất kỳ ai' (Anyone)."
    );
  }

  let parsed: any;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("Phản hồi từ Google Apps Script không đúng định dạng JSON.");
  }

  if (parsed && parsed.ok === false) {
    throw new Error(parsed.error || "Google Apps Script thực thi thất bại.");
  }

  return parsed;
}

async function autoRefreshGoogleTokenIfNeeded(): Promise<void> {
  return gsAutoRefreshGoogleTokenIfNeeded(systemSettings, async (updated) => {
    Object.assign(systemSettings, updated);
    await saveDocument("settings", "global", systemSettings);
  });
}

function escapeTelegramHtml(input: any): string {
  return String(input ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function getAllowedTelegramChatIds(): string[] {
  const raw = String((systemSettings as any).telegramChatId || process.env.TELEGRAM_CHAT_ID || "").trim();
  if (!raw) return [];
  return raw
    .split(/[\s,;]+/)
    .map((id) => id.trim())
    .filter(Boolean);
}

function isAuthorizedTelegramChat(chatId: string | number | undefined): boolean {
  if (chatId === undefined || chatId === null) return false;
  const allowed = getAllowedTelegramChatIds();
  if (allowed.length === 0) return false;
  return allowed.includes(String(chatId).trim());
}

function splitTelegramMessage(text: string, maxLen = 3900): string[] {
  if (text.length <= maxLen) return [text];
  const chunks: string[] = [];
  const lines = text.split("\n");
  let current = "";
  for (const line of lines) {
    if ((current + (current ? "\n" : "") + line).length > maxLen) {
      if (current) {
        chunks.push(current);
        current = "";
      }
      if (line.length > maxLen) {
        for (let i = 0; i < line.length; i += maxLen) {
          chunks.push(line.slice(i, i + maxLen));
        }
      } else {
        current = line;
      }
    } else {
      current = current ? `${current}\n${line}` : line;
    }
  }
  if (current) chunks.push(current);
  return chunks.length > 0 ? chunks : [text.slice(0, maxLen)];
}

async function sendTelegramMessage(
  botToken: string,
  chatId: string | number,
  message: string,
  options?: {
    replyMarkup?: any;
    replyToMessageId?: number;
    disableWebPagePreview?: boolean;
  }
) {
  const rawTargets = String(chatId || "").trim();
  const targets = rawTargets
    .split(/[\s,;]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  if (targets.length === 0) {
    throw new Error("Thiếu Telegram Chat ID.");
  }

  const url = `https://api.telegram.org/bot${botToken}/sendMessage`;
  const chunks = splitTelegramMessage(message);
  let lastResult: any = null;

  for (const targetChatId of targets) {
    for (let i = 0; i < chunks.length; i++) {
      const isFirst = i === 0;
      const isLast = i === chunks.length - 1;
      const payload: any = {
        chat_id: targetChatId,
        text: chunks[i],
        parse_mode: "HTML",
        disable_web_page_preview: options?.disableWebPagePreview ?? true
      };
      if (isFirst && options?.replyToMessageId) {
        payload.reply_to_message_id = options.replyToMessageId;
      }
      if (isLast && options?.replyMarkup) {
        payload.reply_markup = options.replyMarkup;
      }

      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(15000)
      });
      if (!response.ok) {
        const text = await response.text();
        throw new Error(`Telegram API Error: ${text}`);
      }
      lastResult = await response.json();
    }
  }
  return lastResult;
}

async function answerTelegramCallbackQuery(
  botToken: string,
  callbackQueryId: string,
  text?: string,
  showAlert: boolean = false
) {
  try {
    await fetch(`https://api.telegram.org/bot${botToken}/answerCallbackQuery`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        callback_query_id: callbackQueryId,
        text: text ? String(text).slice(0, 190) : undefined,
        show_alert: showAlert
      }),
      signal: AbortSignal.timeout(10000)
    });
  } catch (err) {
    console.warn("[Telegram] answerCallbackQuery failed:", (err as any)?.message || err);
  }
}

async function registerTelegramBotCommands(botToken: string) {
  try {
    const commands = [
      { command: "baocao", description: "Gửi lại số liệu giao ban (hoặc /baocao 24/11/2026)" },
      { command: "guilai", description: "Gửi lại báo cáo số liệu giao ban gần nhất" },
      { command: "dongbo", description: "Đồng bộ lại từ Google Sheet & gửi báo cáo" },
      { command: "trangthai", description: "Xem trạng thái báo cáo hôm nay & hôm qua" },
      { command: "tuan", description: "Tổng hợp số liệu 7 ngày gần nhất" },
      { command: "thang", description: "Tổng hợp số liệu tháng hiện tại" },
      { command: "help", description: "Hướng dẫn các lệnh tra cứu & gửi lại số liệu" },
      { command: "chatid", description: "Xem ID nhóm / cuộc trò chuyện hiện tại" }
    ];

    const res = await fetch(`https://api.telegram.org/bot${botToken}/setMyCommands`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ commands }),
      signal: AbortSignal.timeout(10000)
    });
    if (!res.ok) {
      const errTxt = await res.text();
      console.warn("[Telegram] setMyCommands warning:", errTxt);
    }
  } catch (err) {
    console.warn("[Telegram] Failed to register commands:", (err as any)?.message || err);
  }
}

function getVietnamDateParts(offsetDays = 0) {
  const vnTime = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Ho_Chi_Minh" }));
  if (offsetDays !== 0) {
    vnTime.setDate(vnTime.getDate() + offsetDays);
  }
  const y = vnTime.getFullYear();
  const m = String(vnTime.getMonth() + 1).padStart(2, "0");
  const d = String(vnTime.getDate()).padStart(2, "0");
  return {
    dateStr: `${y}-${m}-${d}`,
    year: y,
    month: vnTime.getMonth() + 1,
    day: vnTime.getDate()
  };
}

function formatDateDDMMYYYY(dateStr: string): string {
  const parts = String(dateStr || "").split("-");
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : dateStr;
}

function buildReportInlineKeyboard(dateStr: string) {
  const formattedDate = formatDateDDMMYYYY(dateStr);
  return {
    inline_keyboard: [
      [
        { text: "📆 Hôm nay", callback_data: "tg_report:today" },
        { text: "📅 Hôm qua", callback_data: "tg_report:yesterday" },
        { text: "📊 Gần nhất", callback_data: "tg_report:latest" }
      ],
      [
        { text: `🔄 Đồng bộ Sheet (${formattedDate})`, callback_data: `tg_sync:${dateStr}` },
        { text: "📌 Trạng thái", callback_data: "tg_status" }
      ],
      [
        { text: "📈 7 ngày", callback_data: "tg_week" },
        { text: "🗓️ Tháng này", callback_data: "tg_month" },
        { text: "❓ Hướng dẫn", callback_data: "tg_help" }
      ]
    ]
  };
}

function buildHelpInlineKeyboard() {
  return {
    inline_keyboard: [
      [
        { text: "📊 Gửi lại số liệu gần nhất", callback_data: "tg_report:latest" },
        { text: "📅 Số liệu hôm qua", callback_data: "tg_report:yesterday" }
      ],
      [
        { text: "📆 Số liệu hôm nay", callback_data: "tg_report:today" },
        { text: "🔄 Đồng bộ GSheet hôm qua", callback_data: "tg_sync:yesterday" }
      ],
      [
        { text: "📌 Trạng thái", callback_data: "tg_status" },
        { text: "📈 Tổng hợp 7 ngày", callback_data: "tg_week" },
        { text: "🗓️ Tháng này", callback_data: "tg_month" }
      ]
    ]
  };
}

function findNearestPreviousReportWithData(targetDateStr: string): any | null {
  const target = String(targetDateStr || "").trim();
  if (!target) return null;
  let best: any | null = null;
  for (const rep of reports) {
    const d = String(rep?.date || "").trim();
    if (!d || d >= target) continue;
    if (!reportHasNonZeroData(rep)) continue;
    if (!best || d > String(best.date || "").trim()) {
      best = rep;
    }
  }
  return best;
}

function formatTelegramPercentValue(pct: number): string {
  const abs = Math.abs(pct);
  const rounded = Number(abs.toFixed(1));
  return Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(1);
}

function formatTelegramSignedPercent(currentVal: number, prevVal: number): string {
  const diff = currentVal - prevVal;
  if (prevVal <= 0) {
    if (currentVal > 0) return `+${currentVal} ca (trước: 0)`;
    return "0%";
  }
  if (diff === 0) return "0%";
  const pct = (diff / prevVal) * 100;
  const sign = diff > 0 ? "+" : "-";
  return `${sign}${formatTelegramPercentValue(pct)}%`;
}

function formatTelegramReportMessage(
  report: any,
  dateStr: string,
  options?: {
    titleOverride?: string;
    footerOverride?: string;
    requestedBy?: string;
    previousReport?: any | null;
  }
): string {
  const formattedDate = formatDateDDMMYYYY(dateStr);
  const titleText = escapeTelegramHtml(options?.titleOverride || "BÁO CÁO GIAO BAN SỐ LIỆU Y KHOA");

  let statusLabel = "📝 Bản nháp";
  if (report?.status === "approved") statusLabel = "✅ Đã phê duyệt";
  else if (report?.status === "pending") statusLabel = "⏳ Chờ phê duyệt";

  let message = `📊 <b>${titleText}</b>\n`;
  message += `📅 <b>Ngày báo cáo:</b> ${escapeTelegramHtml(formattedDate)}\n`;
  message += `📌 <b>Trạng thái:</b> ${statusLabel}\n`;
  message += `👤 <b>Nguồn / Người lập:</b> ${escapeTelegramHtml(report?.submittedBy || "Hệ thống tự động")}\n`;
  if (report?.approvedBy) {
    message += `✍️ <b>Phê duyệt:</b> ${escapeTelegramHtml(report.approvedBy)}\n`;
  }
  if (options?.requestedBy) {
    message += `💬 <b>Phản hồi yêu cầu của:</b> ${escapeTelegramHtml(options.requestedBy)}\n`;
  }
  message += `━━━━━━━━━━━━━━━━━━━━━━\n\n`;

  const categories: { [key: string]: { label: string; items: any[] } } = {
    sieuAm: { label: "🔊 SIÊU ÂM", items: [] },
    noiSoi: { label: "👁️ NỘI SOI", items: [] },
    xQuang: { label: "🩻 X-QUANG & CLVT", items: [] },
    dienTim: { label: "📈 ĐIỆN TIM & LHN", items: [] },
    xetNghiem: { label: "🧪 XÉT NGHIỆM", items: [] },
    other: { label: "📋 CHỈ TIÊU KHÁC", items: [] }
  };

  const items = report?.items || [];
  let totalBhAll = 0;
  let totalNdAll = 0;

  items.forEach((item: any) => {
    const bh = Number(item?.bh) || 0;
    const nd = Number(item?.nd) || 0;
    totalBhAll += bh;
    totalNdAll += nd;

    const cat = String(item?.category || "");
    const itemId = String(item?.id || "");

    if (cat === "sieuAm" || itemId.startsWith("sieuAm_")) {
      categories.sieuAm.items.push(item);
    } else if (cat === "noiSoi" || itemId.startsWith("noiSoi_")) {
      categories.noiSoi.items.push(item);
    } else if (cat === "xQuang" || itemId.startsWith("xQuang_")) {
      categories.xQuang.items.push(item);
    } else if (cat === "dienTimLHN" || cat === "dienTim" || itemId.startsWith("dienTim_")) {
      categories.dienTim.items.push(item);
    } else if (cat === "xetNghiem" || itemId.startsWith("xetNghiem_")) {
      categories.xetNghiem.items.push(item);
    } else {
      categories.other.items.push(item);
    }
  });

  Object.keys(categories).forEach((catKey) => {
    const cat = categories[catKey];
    let catBh = 0;
    let catNd = 0;
    let catLines = "";

    cat.items.forEach((item) => {
      const bh = Number(item?.bh) || 0;
      const nd = Number(item?.nd) || 0;
      catBh += bh;
      catNd += nd;

      if (bh > 0 || nd > 0) {
        catLines += `  • ${escapeTelegramHtml(item?.name || item?.id || "Chỉ tiêu")}: <b>${bh + nd}</b> ca `;
        if (bh > 0 && nd > 0) {
          catLines += `<i>(BH: ${bh}, ND: ${nd})</i>`;
        } else if (bh > 0) {
          catLines += `<i>(BH: ${bh})</i>`;
        } else if (nd > 0) {
          catLines += `<i>(ND: ${nd})</i>`;
        }
        catLines += `\n`;
      }
    });

    if (catBh > 0 || catNd > 0) {
      message += `<b>${cat.label}</b> (Tổng: <b>${catBh + catNd}</b> ca)\n`;
      message += catLines;
      message += `\n`;
    }
  });

  const totalAll = totalBhAll + totalNdAll;
  if (totalAll === 0) {
    message += `<i>Chưa phát sinh ca thực hiện nào cho ngày ${escapeTelegramHtml(formattedDate)}.</i>\n\n`;
  }

  message += `━━━━━━━━━━━━━━━━━━━━━━\n`;
  message += `📈 <b>TỔNG CỘNG TOÀN KHOA:</b> <b>${totalAll}</b> ca thực hiện\n`;
  message += `  - Bảo hiểm Y tế (BH): <b>${totalBhAll}</b> ca\n`;
  message += `  - Ngoài định mức / Dịch vụ (ND): <b>${totalNdAll}</b> ca\n`;

  if (totalAll > 0) {
    const prevReport =
      options?.previousReport !== undefined
        ? options.previousReport
        : findNearestPreviousReportWithData(dateStr);

    if (prevReport) {
      const prevTotals = getReportTotals(prevReport);
      const prevDateFmt = formatDateDDMMYYYY(prevReport.date);
      if (prevTotals.total > 0) {
        const diff = totalAll - prevTotals.total;
        const pct = (diff / prevTotals.total) * 100;
        const pctStr = formatTelegramPercentValue(pct);
        const bhDelta = formatTelegramSignedPercent(totalBhAll, prevTotals.bh);
        const ndDelta = formatTelegramSignedPercent(totalNdAll, prevTotals.nd);

        let trendSummary = `➖ <b>Không đổi 0%</b> (0 ca)`;
        if (diff > 0) {
          trendSummary = `🔺 <b>Tăng ${pctStr}%</b> (+${diff} ca)`;
        } else if (diff < 0) {
          trendSummary = `🔻 <b>Giảm ${pctStr}%</b> (${diff} ca)`;
        }

        message += `  - So với ngày có số liệu gần nhất (${escapeTelegramHtml(prevDateFmt)} — ${prevTotals.total} ca): ${trendSummary}\n`;
        message += `    <i>(BH: ${escapeTelegramHtml(bhDelta)} • ND: ${escapeTelegramHtml(ndDelta)})</i>\n`;
      }
    } else {
      message += `  - So với ngày gần nhất: <i>Chưa có dữ liệu ngày trước đó để so sánh</i>\n`;
    }
  }

  message += `\n`;
  const defaultFooter = options?.footerOverride || "💡 Có thể nhấn nút bên dưới hoặc nhắn /baocao, /dongbo để tra cứu nhanh.";
  message += `🔔 <i>${escapeTelegramHtml(defaultFooter)}</i>`;

  return message;
}

async function runAutomatedSyncAndReport(customDateStr?: string, customReferer?: string, forceOverwrite: boolean = false) {
  try {
    const settings = systemSettings as any;

    let targetDateStr = customDateStr;
    let targetYear = 0;
    let targetMonth = 0;
    let targetDay = 0;

    if (!targetDateStr) {
      const yesterday = getYesterdayDateInVietnam();
      targetDateStr = yesterday.dateStr;
      targetYear = yesterday.year;
      targetMonth = yesterday.month;
      targetDay = yesterday.day;
    } else {
      const parts = targetDateStr.split("-");
      if (parts.length === 3) {
        targetYear = parseInt(parts[0], 10);
        targetMonth = parseInt(parts[1], 10);
        targetDay = parseInt(parts[2], 10);
      } else {
        throw new Error("Định dạng ngày không đúng. Vui lòng dùng YYYY-MM-DD.");
      }
    }

    const spreadsheetUrl = resolveSpreadsheetUrlForYear(targetYear, settings);
    if (!spreadsheetUrl) {
      throw new Error(`Đường dẫn Google Sheets cho năm ${targetYear} chưa được cấu hình.`);
    }

    console.log(`[Auto-Sync] Bắt đầu đồng bộ tự động ngày ${targetDateStr} (Năm ${targetYear})...`);

    const spreadsheetId = extractSpreadsheetIdFromUrl(spreadsheetUrl);
    if (!spreadsheetId) {
      throw new Error(`Không thể xác định Spreadsheet ID hợp lệ cho năm ${targetYear}.`);
    }

    let token = "";
    const apiKey = settings.googleApiKey || "";
    const appsScriptUrl = String(settings.googleAppsScriptUrl || "").trim();
    
    if (settings.googleRefreshToken && settings.googleClientId && settings.googleClientSecret) {
      try {
        console.log("[Auto-Sync] Đang lấy Google Access Token mới từ Refresh Token...");
        token = await getFreshAccessToken(
          settings.googleClientId,
          settings.googleClientSecret,
          settings.googleRefreshToken
        );
        if (token) {
          systemSettings.googleAccessToken = token;
          systemSettings.googleTokenRefreshedAt = Date.now();
          saveDocument("settings", "global", systemSettings);
          console.log("[Auto-Sync] Đã lưu mã kết nối Google Access Token mới vào hệ thống.");
        }
      } catch (err: any) {
        console.error("[Auto-Sync] Lỗi làm mới token:", err?.message || err);
      }
    }

    if (!token && settings.googleAccessToken) {
      token = settings.googleAccessToken;
    }

    if (!token && !apiKey && !appsScriptUrl) {
      throw new Error("Chưa cấu hình thông tin xác thực Google. Vui lòng thiết lập 'Google Apps Script Webhook', 'Google API Key' (cho bảng tính Công khai) hoặc thông tin OAuth trong mục Quản trị hệ thống -> Đồng bộ Google Sheets.");
    }

    let existingSheetTitles: string[] = [];
    let useAppsScriptAuto = !token && !apiKey && !!appsScriptUrl;

    const headers: any = {};
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }

    // Set Referer and Origin to bypass restricted API key restrictions
    let referer = customReferer;
    if (!referer) {
      if (process.env.APP_URL) {
        referer = process.env.APP_URL;
      } else if (process.env.RENDER_EXTERNAL_URL) {
        referer = process.env.RENDER_EXTERNAL_URL;
      } else {
        referer = "https://baocaogbcls.onrender.com/";
      }
    }
    
    if (referer && !referer.endsWith("/")) {
      referer += "/";
    }

    headers["Referer"] = referer;
    try {
      const parsedUrl = new URL(referer);
      headers["Origin"] = parsedUrl.origin;
    } catch {
      headers["Origin"] = "https://baocaogbcls.onrender.com";
    }

    if (!useAppsScriptAuto) {
      let metaUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties`;
      if (apiKey && !token) {
        metaUrl += `&key=${apiKey}`;
      }

      const metaResponse = await googleFetch(metaUrl, { headers });
      if (!metaResponse.ok) {
        if ((metaResponse.status === 401 || metaResponse.status === 403) && appsScriptUrl) {
          useAppsScriptAuto = true;
        } else {
          throw new Error(`Google Sheets Metadata API Error (HTTP ${metaResponse.status}): ${await metaResponse.text()}`);
        }
      } else {
        const metaData = await metaResponse.json() as any;
        existingSheetTitles = (metaData.sheets || []).map((s: any) => s.properties?.title || "");
      }
    }

    if (useAppsScriptAuto) {
      const hookMeta = await callAppsScriptWebhook(appsScriptUrl, {
        action: "get_sheets_and_values",
        spreadsheetId,
        ranges: []
      });
      existingSheetTitles = (hookMeta.sheets || []).map((s: any) => s.title || "");
    }

    const sheetNameNormal = `Tháng ${targetMonth}`;
    const sheetNamePad = `Tháng ${String(targetMonth).padStart(2, "0")}`;
    
    let resolvedName = "";
    if (existingSheetTitles.includes(sheetNameNormal)) {
      resolvedName = sheetNameNormal;
    } else if (existingSheetTitles.includes(sheetNamePad)) {
      resolvedName = sheetNamePad;
    }

    if (!resolvedName) {
      console.log(`[Auto-Sync] Trang tính 'Tháng ${targetMonth}' chưa tồn tại trong Google Sheets cho ngày ${targetDateStr}. Bỏ qua.`);
      return {
        success: true,
        date: targetDateStr,
        skipped: true,
        reason: `Trang tính 'Tháng ${targetMonth}' chưa được tạo trên Google Sheets.`
      };
    }

    const range = `'${resolvedName}'!C7:BL40`;
    let valueRanges: any[] = [];
    if (useAppsScriptAuto) {
      const hookVals = await callAppsScriptWebhook(appsScriptUrl, {
        action: "get_sheets_and_values",
        spreadsheetId,
        ranges: [range]
      });
      valueRanges = [{ range, values: (hookVals.valuesByRange && hookVals.valuesByRange[range]) || [] }];
    } else {
      let batchGetUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchGet?ranges=${encodeURIComponent(range)}`;
      if (apiKey && !token) {
        batchGetUrl += `&key=${apiKey}`;
      }

      const valResponse = await googleFetch(batchGetUrl, { headers });
      if (!valResponse.ok) {
        throw new Error(`Google Sheets Values API Error (HTTP ${valResponse.status}): ${await valResponse.text()}`);
      }

      const valData = await valResponse.json() as any;
      valueRanges = valData.valueRanges || [];
    }
    const valRange = valueRanges[0];
    
    const rawRows = (valRange && valRange.values) ? valRange.values : [];
    const colBhIdx = (targetDay - 1) * 2;
    const colNdIdx = (targetDay - 1) * 2 + 1;

    const rowItemIds: (string | null)[] = [
      'sieuAm_tim',
      'sieuAm_mach',
      'sieuAm_thai4d',
      'sieuAm_tongquat',
      'sieuAm_danHoi',
      'sieuAm_canThiep',
      null,
      'noiSoi_daDay',
      'noiSoi_daiTrucTrang',
      'noiSoi_trucTrang',
      'noiSoi_sigma',
      'noiSoi_thutThao',
      'noiSoi_catPolyp',
      'noiSoi_clotest',
      'noiSoi_gayMeDaDayDaiTrang',
      'noiSoi_gayMeDon',
      null,
      'xQuang_thuong',
      'xQuang_dacBiet',
      'xQuang_clvt',
      null,
      'dienTim_thuong',
      'dienTim_luuHuyetNao',
      'xetNghiem_sinhHoa',
      'xetNghiem_huyetHoc',
      'xetNghiem_nuocTieu',
      'xetNghiem_viSinh',
      'xetNghiem_mienDich',
      'xetNghiem_melatec',
      'xetNghiem_hopeHpv',
      'xetNghiem_hopePap',
      'xetNghiem_teBao',
      'xetNghiem_thinPrep',
      null,
    ];

    const parsedItems: any[] = [];
    rowItemIds.forEach((itemId, rIdx) => {
      if (!itemId) return;

      const rowData = rawRows[rIdx] || [];
      const bhRaw = rowData[colBhIdx];
      const ndRaw = rowData[colNdIdx];

      const bhVal = (bhRaw !== undefined && bhRaw !== "") ? parseInt(bhRaw) : 0;
      const ndVal = (ndRaw !== undefined && ndRaw !== "") ? parseInt(ndRaw) : 0;

      const bhNum = isNaN(bhVal) ? 0 : bhVal;
      const ndNum = isNaN(ndVal) ? 0 : ndVal;

      const standardProc = serverProcedures.find(p => p.id === itemId);
      parsedItems.push({
        id: itemId,
        name: standardProc?.name || itemId,
        category: standardProc?.category || "other",
        bh: bhNum,
        nd: ndNum
      });
    });

    const hasData = parsedItems.some(it => (it.bh || 0) > 0 || (it.nd || 0) > 0);
    const existingIdx = reports.findIndex(r => r.date === targetDateStr);
    
    if (!hasData && existingIdx === -1) {
      console.log(`[Auto-Sync] Bảng tính Google Sheets chưa phát sinh số liệu cho ngày ${targetDateStr}. Bỏ qua.`);
      return {
        success: true,
        date: targetDateStr,
        empty: true,
        reason: `Bảng tính Google Sheets chưa phát sinh số liệu cho ngày ${targetDateStr}.`
      };
    }
    let finalReport: any = null;
    let apiResult: any = null;

    if (existingIdx !== -1) {
      if (!forceOverwrite) {
        // Merge logic: synchronize all technical services from source to destination,
        // bypassing those technical services where destination already has non-zero data (different from 0).
        const existingReport = reports[existingIdx];
        let mergedAny = false;
        
        // Deep copy existing items to prevent reference mutations
        const mergedItems = (existingReport.items || []).map((item: any) => ({ ...item }));

        for (const sourceItem of parsedItems) {
          const destItemIdx = mergedItems.findIndex(di => di.id === sourceItem.id);
          if (destItemIdx !== -1) {
            const destItem = mergedItems[destItemIdx];
            const currentBh = destItem.bh || 0;
            const currentNd = destItem.nd || 0;
            
            // If destination has NO data (meaning both bh and nd are 0)
            if (currentBh === 0 && currentNd === 0) {
              const sourceBh = sourceItem.bh || 0;
              const sourceNd = sourceItem.nd || 0;
              
              // If source has actual non-zero data to copy
              if (sourceBh !== 0 || sourceNd !== 0) {
                mergedItems[destItemIdx] = {
                  ...destItem,
                  bh: sourceBh,
                  nd: sourceNd
                };
                mergedAny = true;
              }
            }
            // If destination has data (different from 0), we bypass/skip it!
          } else {
            // Service from source does not exist in destination, so we add it
            mergedItems.push(sourceItem);
            mergedAny = true;
          }
        }

        if (mergedAny) {
          reports[existingIdx] = {
            ...existingReport,
            items: mergedItems,
            status: "approved",
            approvedBy: "Hệ thống (Đồng bộ Tự động - Trộn an toàn)",
            submittedAt: new Date().toISOString()
          };
          saveDocument("reports", targetDateStr, reports[existingIdx]);

          // Add Audit Log for success merge
          const logId = "log_auto_merge_" + Date.now();
          const newLog = {
            id: logId,
            actor: "Hệ thống tự động",
            action: "Đồng bộ tự động",
            details: `Đồng bộ tự động ngày ${targetDateStr} đã bổ sung dữ liệu mới từ Google Sheets vào các ô trống mà không ghi đè dữ liệu cũ.`,
            timestamp: new Date().toISOString()
          };
          serverAuditLogs.unshift(newLog);
          saveDocument("auditLogs", logId, newLog);

          // Add Notification for success merge
          const notifId = "notif_auto_merge_" + Date.now();
          const newNotification = {
            id: notifId,
            title: "Đồng bộ tự động bổ sung dữ liệu 🕒",
            content: `Đã tự động bổ sung số liệu mới ngày ${targetDateStr} từ Google Sheets vào các phần chưa nhập của Clinis thành công.`,
            timestamp: new Date().toISOString(),
            type: "success",
            read: false
          };
          notifications.push(newNotification);
          saveDocument("notifications", notifId, newNotification);

          finalReport = reports[existingIdx];
          apiResult = { success: true, date: targetDateStr, merged: true, details: "Đã tự động bổ sung số liệu vào các ô trống." };
        } else {
          console.log(`[Auto-Sync] Báo cáo ngày ${targetDateStr} đã tồn tại và không có dữ liệu mới để bổ sung. Bỏ qua.`);
          
          // Add Audit Log
          const logId = "log_auto_skip_" + Date.now();
          const newLog = {
            id: logId,
            actor: "Hệ thống tự động",
            action: "Đồng bộ tự động",
            details: `Đồng bộ tự động ngày ${targetDateStr} được bỏ qua vì báo cáo đã tồn tại trong hệ thống và không phát hiện số liệu mới.`,
            timestamp: new Date().toISOString()
          };
          serverAuditLogs.unshift(newLog);
          saveDocument("auditLogs", logId, newLog);

          // Add Notification
          const notifId = "notif_auto_skip_" + Date.now();
          const newNotification = {
            id: notifId,
            title: "Đồng bộ tự động bỏ qua 🕒",
            content: `Dữ liệu ngày ${targetDateStr} đã đầy đủ. Hệ thống tự động bỏ qua để bảo toàn dữ liệu cũ.`,
            timestamp: new Date().toISOString(),
            type: "warning",
            read: false
          };
          notifications.push(newNotification);
          saveDocument("notifications", notifId, newNotification);

          finalReport = existingReport;
          apiResult = { success: true, date: targetDateStr, skipped: true, reason: "Báo cáo đã đầy đủ, bỏ qua theo cấu hình an toàn." };
        }
      } else {
        reports[existingIdx] = {
          ...reports[existingIdx],
          items: parsedItems,
          status: "approved",
          approvedBy: "Hệ thống (Đồng bộ Tự động)",
          submittedAt: new Date().toISOString()
        };
        finalReport = reports[existingIdx];
        saveDocument("reports", targetDateStr, finalReport);

        // Add Audit Log for overwrite
        const logId = "log_auto_overwrite_" + Date.now();
        const newLog = {
          id: logId,
          actor: "Hệ thống tự động",
          action: "Đồng bộ tự động",
          details: `Đồng bộ dữ liệu báo cáo ngày ${targetDateStr} từ Google Sheets thành công (Ghi đè hoàn toàn).`,
          timestamp: new Date().toISOString()
        };
        serverAuditLogs.unshift(newLog);
        saveDocument("auditLogs", logId, newLog);

        // Add Notification for overwrite
        const notifId = "notif_auto_overwrite_" + Date.now();
        const newNotification = {
          id: notifId,
          title: "Đồng bộ tự động ghi đè hoàn tất 🕒",
          content: `Dữ liệu ngày ${targetDateStr} đã được ghi đè từ Google Sheets và gửi báo cáo Telegram thành công.`,
          timestamp: new Date().toISOString(),
          type: "success",
          read: false
        };
        notifications.push(newNotification);
        saveDocument("notifications", notifId, newNotification);

        apiResult = { success: true, date: targetDateStr, report: finalReport };
      }
    } else {
      finalReport = {
        date: targetDateStr,
        status: "approved",
        submittedBy: "Hệ thống (Đồng bộ Tự động)",
        submittedAt: new Date().toISOString(),
        approvedBy: "Hệ thống (Đồng bộ Tự động)",
        items: parsedItems
      };
      reports.push(finalReport);
      saveDocument("reports", targetDateStr, finalReport);

      // Add Audit Log
      const logId = "log_auto_" + Date.now();
      const newLog = {
        id: logId,
        actor: "Hệ thống tự động",
        action: "Đồng bộ tự động",
        details: `Đồng bộ dữ liệu báo cáo ngày ${targetDateStr} từ Google Sheets thành công.`,
        timestamp: new Date().toISOString()
      };
      serverAuditLogs.unshift(newLog);
      saveDocument("auditLogs", logId, newLog);

      // Add Notification
      const notifId = "notif_auto_" + Date.now();
      const newNotification = {
        id: notifId,
        title: "Đồng bộ tự động hoàn tất 🕒",
        content: `Dữ liệu ngày ${targetDateStr} đã được đồng bộ từ Google Sheets và gửi báo cáo Telegram thành công.`,
        timestamp: new Date().toISOString(),
        type: "success",
        read: false
      };
      notifications.push(newNotification);
      saveDocument("notifications", notifId, newNotification);

      apiResult = { success: true, date: targetDateStr, report: finalReport };
    }

    // Send Telegram
    const botToken = String(settings.telegramBotToken || process.env.TELEGRAM_BOT_TOKEN || "").trim();
    const chatId = String(settings.telegramChatId || process.env.TELEGRAM_CHAT_ID || "").trim();

    if (botToken && chatId) {
      console.log(`[Auto-Sync] Đang gửi báo cáo Telegram ngày ${targetDateStr}...`);
      const syncMode = settings.autoSyncMode === "internal" ? "internal" : "cronjob";
      const syncTimeLabel = settings.autoSyncTime || "07:35";
      const tgMsg = formatTelegramReportMessage(finalReport, targetDateStr, {
        footerOverride:
          syncMode === "cronjob"
            ? `Báo cáo tự động qua Cronjob (khung ${syncTimeLabel} hàng ngày) • Nhắn /baocao để xem lại`
            : `Hệ thống báo cáo tự động lúc ${syncTimeLabel} hàng ngày • Có thể yêu cầu gửi lại bằng lệnh /baocao`
      });
      await sendTelegramMessage(botToken, chatId, tgMsg, {
        replyMarkup: buildReportInlineKeyboard(targetDateStr)
      });
      console.log("[Auto-Sync] Báo cáo Telegram đã gửi thành công.");
    } else {
      console.log("[Auto-Sync] Chưa cấu hình Telegram Bot Token hoặc Chat ID. Bỏ qua gửi báo cáo.");
    }

    return apiResult || { success: true, date: targetDateStr, report: finalReport };
  } catch (err: any) {
    console.error("[Auto-Sync] Đồng bộ tự động thất bại:", err?.message || err);

    let friendlyError = err?.message || String(err);
    if (friendlyError.includes("API_KEY_HTTP_REFERRER_BLOCKED") || friendlyError.includes("Requests from referer") || friendlyError.includes("blocked")) {
      friendlyError = "Lỗi API Key Google (HTTP 403 - Referrer Blocked): Google Cloud Console của bạn đang chặn yêu cầu từ tên miền này. Vui lòng vào Google Cloud Console -> APIs & Services -> Credentials, tìm API Key và thêm tên miền của ứng dụng (hoặc bỏ giới hạn HTTP referrers), hoặc sử dụng tính năng liên kết tài khoản Google (OAuth) trong mục Quản Lý Nhân Sự / Cấu Hình để đồng bộ không cần API Key.";
    }

    try {
      const notifId = "notif_err_" + Date.now();
      const newNotification = {
        id: notifId,
        title: "Đồng bộ tự động thất bại ⚠️",
        content: `Lỗi: ${friendlyError}`,
        timestamp: new Date().toISOString(),
        type: "error",
        read: false
      };
      notifications.unshift(newNotification);
      saveDocument("notifications", notifId, newNotification);
    } catch (e) {}

    return { success: false, error: friendlyError };
  }
}

// REST Endpoint to trigger/test Auto-Sync manually
app.post("/api/sheets/auto-sync-test", async (req, res) => {
  const { date, overwrite } = req.body;
  const forceOverwrite = overwrite === true || overwrite === "true";
  let referer = (req.headers.referer || req.headers.origin) as string | undefined;
  if (!referer) {
    const host = req.get("host");
    if (host) {
      const protocol = (host.includes("localhost") || host.includes("127.0.0.1") || host.includes("3000")) ? "http" : "https";
      referer = `${protocol}://${host}/`;
    }
  }
  const result = await runAutomatedSyncAndReport(date, referer, forceOverwrite);
  // Always return 200 OK so client-side display can handle it gracefully as a valid response
  res.status(200).json(result);
});

// Ultra-lightweight health/keep-alive endpoints for Render & uptime monitors (GET + HEAD, zero DB/Google API calls)
const handleLightweightHealth = (_req: any, res: any) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  res.status(200).json({
    ok: true,
    status: "up",
    timestamp: new Date().toISOString()
  });
};
app.get("/api/health", handleLightweightHealth);
app.head("/api/health", (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.status(200).end();
});
app.get("/api/ping", handleLightweightHealth);
app.head("/api/ping", (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.status(200).end();
});

let activeCronSyncPromise: Promise<any> | null = null;
let lastCronSuccessKey = "";
let lastCronSuccessAt = 0;

// GET Endpoint to trigger Auto-Sync via external cron services (like cron-job.org)
app.get("/api/sheets/auto-sync-cron", async (req, res) => {
  const { date, overwrite, async: asyncFlag } = req.query;
  const forceOverwrite = String(overwrite) === "true";
  const runAsync = String(asyncFlag) === "true" || String(asyncFlag) === "1";

  let referer = (req.headers.referer || req.headers.origin) as string | undefined;
  if (!referer) {
    const host = req.get("host");
    if (host) {
      const protocol = (host.includes("localhost") || host.includes("127.0.0.1") || host.includes("3000")) ? "http" : "https";
      referer = `${protocol}://${host}/`;
    }
  }

  const dedupKey = `${date || "yesterday"}:${forceOverwrite}`;
  const now = Date.now();
  // Prevent accidental duplicate Telegram reports if cron-job.org retries within 90 seconds
  if (!date && !forceOverwrite && lastCronSuccessKey === dedupKey && now - lastCronSuccessAt < 90_000) {
    return res.status(200).json({
      success: true,
      deduplicated: true,
      message: "Yêu cầu Cronjob vừa được thực thi thành công trước đó."
    });
  }

  const executeCron = async () => {
    if (!activeCronSyncPromise) {
      activeCronSyncPromise = runAutomatedSyncAndReport(date as string | undefined, referer, forceOverwrite)
        .then((result) => {
          if (result?.success) {
            lastCronSuccessKey = dedupKey;
            lastCronSuccessAt = Date.now();
          }
          return result;
        })
        .finally(() => {
          activeCronSyncPromise = null;
        });
    }
    return activeCronSyncPromise;
  };

  if (runAsync) {
    executeCron().catch((err) => console.error("[Cron Async] Error:", err));
    return res.status(200).json({
      ok: true,
      queued: true,
      message: "Đã tiếp nhận lệnh Cronjob và đang xử lý đồng bộ dưới nền."
    });
  }

  const result = await executeCron();
  // Always return 200 OK so that external cron-job.org scheduler doesn't disable the cron job due to temporary API failures or configuration issues
  res.status(200).json(result);
});

// 8b. Two-Way Interactive Telegram Bot Responder (Polling + Webhook + Admin Actions)
function normalizeVietnameseText(input: string): string {
  return String(input || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

function reportHasNonZeroData(report: any): boolean {
  if (!report || !Array.isArray(report.items)) return false;
  return report.items.some((it: any) => (Number(it?.bh) || 0) > 0 || (Number(it?.nd) || 0) > 0);
}

function getReportTotals(report: any): { bh: number; nd: number; total: number } {
  const items = Array.isArray(report?.items) ? report.items : [];
  let bh = 0;
  let nd = 0;
  for (const it of items) {
    bh += Number(it?.bh) || 0;
    nd += Number(it?.nd) || 0;
  }
  return { bh, nd, total: bh + nd };
}

function parseRequestedDateFromTelegramText(rawText: string): { dateStr: string; isKeyword: boolean } | null {
  const text = String(rawText || "").trim();
  const norm = normalizeVietnameseText(text);

  // YYYY-MM-DD
  const isoMatch = text.match(/\b(20\d{2})-(0?[1-9]|1[0-2])-(0?[1-9]|[12]\d|3[01])\b/);
  if (isoMatch) {
    const y = isoMatch[1];
    const m = isoMatch[2].padStart(2, "0");
    const d = isoMatch[3].padStart(2, "0");
    return { dateStr: `${y}-${m}-${d}`, isKeyword: false };
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = text.match(/\b(0?[1-9]|[12]\d|3[01])[\/\-](0?[1-9]|1[0-2])[\/\-](20\d{2})\b/);
  if (dmyMatch) {
    const d = dmyMatch[1].padStart(2, "0");
    const m = dmyMatch[2].padStart(2, "0");
    const y = dmyMatch[3];
    return { dateStr: `${y}-${m}-${d}`, isKeyword: false };
  }

  // DD/MM (current VN year)
  const dmMatch = text.match(/\b(0?[1-9]|[12]\d|3[01])[\/\-](0?[1-9]|1[0-2])\b/);
  if (dmMatch) {
    const currentYear = getVietnamDateParts(0).year;
    const d = dmMatch[1].padStart(2, "0");
    const m = dmMatch[2].padStart(2, "0");
    return { dateStr: `${currentYear}-${m}-${d}`, isKeyword: false };
  }

  if (/\b(hom nay|hien tai|today|ngay nay)\b/.test(norm)) {
    return { dateStr: getVietnamDateParts(0).dateStr, isKeyword: true };
  }
  if (/\b(hom qua|yesterday|ngay qua)\b/.test(norm)) {
    return { dateStr: getVietnamDateParts(-1).dateStr, isKeyword: true };
  }
  if (/\b(hom kia|2 ngay truoc)\b/.test(norm)) {
    return { dateStr: getVietnamDateParts(-2).dateStr, isKeyword: true };
  }

  return null;
}

function findBestReportForTelegram(preferredDateStr?: string | null): { report: any | null; resolvedDate: string; fallbackNote?: string } {
  if (preferredDateStr) {
    const exact = reports.find((r) => r.date === preferredDateStr);
    if (exact) {
      return { report: exact, resolvedDate: preferredDateStr };
    }
    return { report: null, resolvedDate: preferredDateStr };
  }

  const todayStr = getVietnamDateParts(0).dateStr;
  const yesterdayStr = getVietnamDateParts(-1).dateStr;

  const todayRep = reports.find((r) => r.date === todayStr);
  if (todayRep && reportHasNonZeroData(todayRep)) {
    return { report: todayRep, resolvedDate: todayStr };
  }

  const yesterdayRep = reports.find((r) => r.date === yesterdayStr);
  if (yesterdayRep && reportHasNonZeroData(yesterdayRep)) {
    return {
      report: yesterdayRep,
      resolvedDate: yesterdayStr,
      fallbackNote: `Hôm nay (${formatDateDDMMYYYY(todayStr)}) chưa có số liệu phát sinh, hiển thị số liệu ngày gần nhất (${formatDateDDMMYYYY(yesterdayStr)}).`
    };
  }

  const sortedDesc = [...reports].sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  const latestWithData = sortedDesc.find((r) => reportHasNonZeroData(r)) || sortedDesc[0] || null;
  if (latestWithData) {
    return {
      report: latestWithData,
      resolvedDate: latestWithData.date,
      fallbackNote: `Hiển thị báo cáo giao ban gần nhất hiện có (${formatDateDDMMYYYY(latestWithData.date)}).`
    };
  }

  return { report: null, resolvedDate: todayStr };
}

function recordTelegramAuditLog(actor: string, action: string, details: string) {
  try {
    const logId = "log_tg_" + Date.now() + "_" + Math.floor(Math.random() * 1000);
    const newLog = {
      id: logId,
      actor,
      action,
      details,
      timestamp: new Date().toISOString()
    };
    serverAuditLogs.unshift(newLog);
    saveDocument("auditLogs", logId, newLog);
  } catch (err) {
    console.warn("[Telegram] Failed to save audit log:", (err as any)?.message || err);
  }
}

async function sendTelegramReportForTarget(
  botToken: string,
  targetChatId: string | number,
  options: {
    requestedDateStr?: string | null;
    mode?: "exact_or_latest" | "latest";
    requestedBy?: string;
    replyToMessageId?: number;
  }
) {
  const { report, resolvedDate, fallbackNote } =
    options.mode === "latest"
      ? (() => {
          const sortedDesc = [...reports].sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
          const best = sortedDesc.find((r) => reportHasNonZeroData(r)) || sortedDesc[0] || null;
          return {
            report: best,
            resolvedDate: best?.date || getVietnamDateParts(0).dateStr,
            fallbackNote: best ? `Báo cáo giao ban gần nhất (${formatDateDDMMYYYY(best.date)})` : undefined
          };
        })()
      : findBestReportForTelegram(options.requestedDateStr);

  if (!report) {
    const formattedDate = formatDateDDMMYYYY(resolvedDate);
    await sendTelegramMessage(
      botToken,
      targetChatId,
      `ℹ️ <b>Chưa có số liệu giao ban ngày ${escapeTelegramHtml(formattedDate)}</b> trong hệ thống.\n\nBạn có thể bấm nút bên dưới để tải trực tiếp từ Google Sheets hoặc xem ngày gần nhất.`,
      {
        replyToMessageId: options.replyToMessageId,
        replyMarkup: {
          inline_keyboard: [
            [
              { text: `🔄 Đồng bộ Google Sheet (${formattedDate})`, callback_data: `tg_sync:${resolvedDate}` }
            ],
            [
              { text: "📊 Xem số liệu gần nhất", callback_data: "tg_report:latest" },
              { text: "📅 Hôm qua", callback_data: "tg_report:yesterday" }
            ]
          ]
        }
      }
    );
    return { found: false, date: resolvedDate };
  }

  const msg = formatTelegramReportMessage(report, resolvedDate, {
    titleOverride: "SỐ LIỆU BÁO CÁO GIAO BAN KHOA",
    requestedBy: options.requestedBy,
    footerOverride: fallbackNote || "Số liệu được truy xuất trực tiếp từ hệ thống Clinis."
  });

  await sendTelegramMessage(botToken, targetChatId, msg, {
    replyToMessageId: options.replyToMessageId,
    replyMarkup: buildReportInlineKeyboard(resolvedDate)
  });

  return { found: true, date: resolvedDate, report };
}

async function sendTelegramStatusSummary(botToken: string, targetChatId: string | number, replyToMessageId?: number) {
  const todayStr = getVietnamDateParts(0).dateStr;
  const yesterdayStr = getVietnamDateParts(-1).dateStr;

  const formatDayLine = (label: string, dateStr: string) => {
    const rep = reports.find((r) => r.date === dateStr);
    const fmt = formatDateDDMMYYYY(dateStr);
    if (!rep) {
      return `• <b>${label} (${fmt}):</b> ⚪ Chưa có báo cáo`;
    }
    const { bh, nd, total } = getReportTotals(rep);
    const st =
      rep.status === "approved"
        ? "✅ Đã duyệt"
        : rep.status === "pending"
        ? "⏳ Chờ duyệt"
        : "📝 Bản nháp";
    return `• <b>${label} (${fmt}):</b> ${st} — <b>${total}</b> ca <i>(BH: ${bh}, ND: ${nd})</i>`;
  };

  const sortedDesc = [...reports].sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  const latestWithData = sortedDesc.find((r) => reportHasNonZeroData(r));
  const settings = systemSettings as any;

  let text = `📌 <b>TRẠNG THÁI BÁO CÁO GIAO BAN</b>\n━━━━━━━━━━━━━━━━━━━━━━\n`;
  text += `${formatDayLine("Hôm nay", todayStr)}\n`;
  text += `${formatDayLine("Hôm qua", yesterdayStr)}\n`;
  if (latestWithData) {
    const { total } = getReportTotals(latestWithData);
    text += `• <b>Gần nhất có số liệu:</b> ${escapeTelegramHtml(formatDateDDMMYYYY(latestWithData.date))} (<b>${total}</b> ca)\n`;
  }
  const syncStatusDesc =
    settings.autoSyncMode !== "internal"
      ? `Chỉ dùng Cronjob (${escapeTelegramHtml(settings.autoSyncTime || "07:35")} hàng ngày)`
      : settings.autoSyncEnabled
      ? `BẬT nội bộ (${escapeTelegramHtml(settings.autoSyncTime || "07:35")} hàng ngày)`
      : "TẮT";
  text += `\n⚙️ <b>Tự động đồng bộ:</b> ${syncStatusDesc}`;

  await sendTelegramMessage(botToken, targetChatId, text, {
    replyToMessageId,
    replyMarkup: buildHelpInlineKeyboard()
  });
}

async function sendTelegramWeekSummary(botToken: string, targetChatId: string | number, replyToMessageId?: number) {
  let totalBh = 0;
  let totalNd = 0;
  let lines = "";
  let daysWithData = 0;

  for (let i = 0; i < 7; i++) {
    const { dateStr } = getVietnamDateParts(-i);
    const rep = reports.find((r) => r.date === dateStr);
    const fmt = formatDateDDMMYYYY(dateStr);
    if (rep && reportHasNonZeroData(rep)) {
      const { bh, nd, total } = getReportTotals(rep);
      totalBh += bh;
      totalNd += nd;
      daysWithData++;
      const badge = rep.status === "approved" ? "✅" : rep.status === "pending" ? "⏳" : "📝";
      lines += `${badge} <b>${fmt}:</b> <b>${total}</b> ca <i>(BH: ${bh}, ND: ${nd})</i>\n`;
    } else {
      lines += `⚪ <b>${fmt}:</b> <i>Chưa có số liệu</i>\n`;
    }
  }

  const msg =
    `📈 <b>TỔNG HỢP SỐ LIỆU 7 NGÀY GẦN NHẤT</b>\n━━━━━━━━━━━━━━━━━━━━━━\n` +
    `${lines}\n` +
    `━━━━━━━━━━━━━━━━━━━━━━\n` +
    `📅 <b>Số ngày có báo cáo:</b> ${daysWithData}/7 ngày\n` +
    `📊 <b>Tổng cộng 7 ngày:</b> <b>${totalBh + totalNd}</b> ca <i>(BH: ${totalBh}, ND: ${totalNd})</i>`;

  await sendTelegramMessage(botToken, targetChatId, msg, {
    replyToMessageId,
    replyMarkup: buildHelpInlineKeyboard()
  });
}

async function sendTelegramMonthSummary(botToken: string, targetChatId: string | number, replyToMessageId?: number) {
  const vnNow = getVietnamDateParts(0);
  const monthPrefix = `${vnNow.year}-${String(vnNow.month).padStart(2, "0")}`;
  const monthReports = reports
    .filter((r) => String(r.date || "").startsWith(monthPrefix) && reportHasNonZeroData(r))
    .sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));

  let totalBh = 0;
  let totalNd = 0;
  let approvedDays = 0;

  for (const rep of monthReports) {
    const t = getReportTotals(rep);
    totalBh += t.bh;
    totalNd += t.nd;
    if (rep.status === "approved") approvedDays++;
  }

  const recent5 = monthReports.slice(-5).reverse();
  let recentLines = "";
  for (const rep of recent5) {
    const t = getReportTotals(rep);
    const badge = rep.status === "approved" ? "✅" : rep.status === "pending" ? "⏳" : "📝";
    recentLines += `${badge} ${formatDateDDMMYYYY(rep.date)}: <b>${t.total}</b> ca <i>(BH: ${t.bh}, ND: ${t.nd})</i>\n`;
  }

  const msg =
    `🗓️ <b>TỔNG HỢP THÁNG ${String(vnNow.month).padStart(2, "0")}/${vnNow.year}</b>\n━━━━━━━━━━━━━━━━━━━━━━\n` +
    `📅 <b>Số ngày có số liệu:</b> ${monthReports.length} ngày (Đã duyệt: ${approvedDays})\n` +
    `📈 <b>Tổng cộng toàn khoa:</b> <b>${totalBh + totalNd}</b> ca\n` +
    `  • Bảo hiểm (BH): <b>${totalBh}</b> ca\n` +
    `  • Ngoài DV (ND): <b>${totalNd}</b> ca\n` +
    (recentLines ? `\n<b>Các ngày gần nhất trong tháng:</b>\n${recentLines}` : "");

  await sendTelegramMessage(botToken, targetChatId, msg, {
    replyToMessageId,
    replyMarkup: buildHelpInlineKeyboard()
  });
}

async function sendTelegramHelpMessage(botToken: string, targetChatId: string | number, replyToMessageId?: number) {
  const msg =
    `🤖 <b>TRỢ LÝ BÁO CÁO GIAO BAN TELEGRAM (2 CHIỀU)</b>\n` +
    `━━━━━━━━━━━━━━━━━━━━━━\n` +
    `Bạn có thể nhấn các nút bên dưới hoặc gửi trực tiếp tin nhắn/lệnh sau:\n\n` +
    `📊 <b>Xem / Gửi lại số liệu giao ban:</b>\n` +
    `• <code>/baocao</code> hoặc <code>/guilai</code> — Gửi lại số liệu gần nhất\n` +
    `• <code>/baocao hôm nay</code> | <code>/baocao hôm qua</code>\n` +
    `• <code>/baocao 24/11/2026</code> — Xem đúng ngày bất kỳ\n` +
    `• Hoặc nhắn tự nhiên: <i>"gửi lại số liệu giao ban"</i>, <i>"số liệu hôm qua"</i>\n\n` +
    `🔄 <b>Đồng bộ lại từ Google Sheet & gửi báo cáo:</b>\n` +
    `• <code>/dongbo</code> — Đồng bộ ngày hôm qua từ Google Sheet\n` +
    `• <code>/dongbo 24/11/2026</code> — Đồng bộ lại ngày chỉ định\n\n` +
    `📈 <b>Thống kê & Kiểm tra nhanh:</b>\n` +
    `• <code>/trangthai</code> — Trạng thái duyệt hôm nay & hôm qua\n` +
    `• <code>/tuan</code> — Tổng hợp 7 ngày gần nhất\n` +
    `• <code>/thang</code> — Tổng hợp tháng hiện tại\n` +
    `• <code>/chatid</code> — Lấy Chat ID của nhóm hiện tại`;

  await sendTelegramMessage(botToken, targetChatId, msg, {
    replyToMessageId,
    replyMarkup: buildHelpInlineKeyboard()
  });
}

async function triggerSyncAndNotifyChat(
  botToken: string,
  targetChatId: string | number,
  targetDateStr: string,
  requesterName?: string,
  replyToMessageId?: number
) {
  const fmt = formatDateDDMMYYYY(targetDateStr);
  await sendTelegramMessage(
    botToken,
    targetChatId,
    `⏳ Đang đồng bộ số liệu ngày <b>${escapeTelegramHtml(fmt)}</b> từ Google Sheets theo yêu cầu của <b>${escapeTelegramHtml(requesterName || "Telegram")}</b>...`,
    { replyToMessageId }
  );

  const result: any = await runAutomatedSyncAndReport(targetDateStr, undefined, true);
  if (!result || result.success === false) {
    await sendTelegramMessage(
      botToken,
      targetChatId,
      `⚠️ <b>Đồng bộ Google Sheets ngày ${escapeTelegramHtml(fmt)} thất bại:</b>\n${escapeTelegramHtml(result?.error || "Không rõ nguyên nhân")}`,
      { replyMarkup: buildHelpInlineKeyboard() }
    );
    return;
  }

  if (result.skipped || result.empty) {
    await sendTelegramMessage(
      botToken,
      targetChatId,
      `ℹ️ <b>Thông báo đồng bộ ngày ${escapeTelegramHtml(fmt)}:</b>\n${escapeTelegramHtml(result.reason || "Không có số liệu mới.")}`,
      { replyMarkup: buildHelpInlineKeyboard() }
    );
    return;
  }

  // Note: runAutomatedSyncAndReport already broadcasts the report to configured telegramChatId.
  // If the command originated from an additional allowed chat ID not equal to the primary setting string, also deliver to targetChatId.
  const primaryChatIds = getAllowedTelegramChatIds();
  if (primaryChatIds.length > 0 && !primaryChatIds.includes(String(targetChatId).trim())) {
    if (result.report) {
      const msg = formatTelegramReportMessage(result.report, targetDateStr, { requestedBy: requesterName });
      await sendTelegramMessage(botToken, targetChatId, msg, {
        replyMarkup: buildReportInlineKeyboard(targetDateStr)
      });
    }
  }

  recordTelegramAuditLog(
    `Telegram (${requesterName || targetChatId})`,
    "Đồng bộ & Gửi lại qua Telegram",
    `Yêu cầu đồng bộ Google Sheet và gửi lại số liệu ngày ${targetDateStr} từ Telegram.`
  );
}

const processedTelegramUpdateIds = new Set<number>();

async function handleTelegramIncomingUpdate(update: any, botToken: string) {
  if (!update || typeof update !== "object") return;
  const updateId = Number(update.update_id);
  if (!isNaN(updateId)) {
    if (processedTelegramUpdateIds.has(updateId)) return;
    processedTelegramUpdateIds.add(updateId);
    if (processedTelegramUpdateIds.size > 500) {
      const oldest = processedTelegramUpdateIds.values().next().value;
      if (oldest !== undefined) processedTelegramUpdateIds.delete(oldest);
    }
  }

  // 1. Handle Inline Button Callback Queries
  if (update.callback_query) {
    const cq = update.callback_query;
    const cqId = String(cq.id || "");
    const data = String(cq.data || "");
    const chatId = cq.message?.chat?.id;
    const senderName = [cq.from?.first_name, cq.from?.last_name].filter(Boolean).join(" ") || cq.from?.username || "Người dùng Telegram";

    if (!isAuthorizedTelegramChat(chatId)) {
      await answerTelegramCallbackQuery(botToken, cqId, "Nhóm/tài khoản chưa được cấp quyền nhận số liệu.", true);
      return;
    }

    if ((systemSettings as any).telegramInteractiveEnabled === false) {
      await answerTelegramCallbackQuery(botToken, cqId, "Tính năng phản hồi 2 chiều đang tạm tắt.", true);
      return;
    }

    await answerTelegramCallbackQuery(botToken, cqId, "Đang xử lý yêu cầu...");

    try {
      if (data === "tg_report:today") {
        const d = getVietnamDateParts(0).dateStr;
        await sendTelegramReportForTarget(botToken, chatId, { requestedDateStr: d, requestedBy: senderName });
        recordTelegramAuditLog(`Telegram (${senderName})`, "Gửi lại số liệu Telegram", `Gửi lại số liệu hôm nay (${d}) theo yêu cầu nút bấm.`);
      } else if (data === "tg_report:yesterday") {
        const d = getVietnamDateParts(-1).dateStr;
        await sendTelegramReportForTarget(botToken, chatId, { requestedDateStr: d, requestedBy: senderName });
        recordTelegramAuditLog(`Telegram (${senderName})`, "Gửi lại số liệu Telegram", `Gửi lại số liệu hôm qua (${d}) theo yêu cầu nút bấm.`);
      } else if (data === "tg_report:latest") {
        await sendTelegramReportForTarget(botToken, chatId, { mode: "latest", requestedBy: senderName });
        recordTelegramAuditLog(`Telegram (${senderName})`, "Gửi lại số liệu Telegram", "Gửi lại số liệu giao ban gần nhất theo yêu cầu nút bấm.");
      } else if (data.startsWith("tg_report:")) {
        const target = data.replace("tg_report:", "").trim();
        await sendTelegramReportForTarget(botToken, chatId, { requestedDateStr: target, requestedBy: senderName });
        recordTelegramAuditLog(`Telegram (${senderName})`, "Gửi lại số liệu Telegram", `Gửi lại số liệu ngày ${target} theo yêu cầu nút bấm.`);
      } else if (data.startsWith("tg_sync:")) {
        let target = data.replace("tg_sync:", "").trim();
        if (target === "today") target = getVietnamDateParts(0).dateStr;
        else if (target === "yesterday") target = getVietnamDateParts(-1).dateStr;
        await triggerSyncAndNotifyChat(botToken, chatId, target, senderName);
      } else if (data === "tg_status") {
        await sendTelegramStatusSummary(botToken, chatId);
      } else if (data === "tg_week") {
        await sendTelegramWeekSummary(botToken, chatId);
      } else if (data === "tg_month") {
        await sendTelegramMonthSummary(botToken, chatId);
      } else if (data === "tg_help") {
        await sendTelegramHelpMessage(botToken, chatId);
      }
    } catch (err: any) {
      console.error("[Telegram] Callback error:", err?.message || err);
      await sendTelegramMessage(botToken, chatId, `⚠️ Có lỗi khi xử lý yêu cầu: ${escapeTelegramHtml(err?.message || err)}`);
    }
    return;
  }

  // 2. Handle Text Messages / Commands
  const msg = update.message || update.channel_post;
  if (!msg) return;

  const rawText = String(msg.text || msg.caption || "").trim();
  if (!rawText) return;

  const chatId = msg.chat?.id;
  const messageId = msg.message_id;
  const senderName = [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(" ") || msg.from?.username || msg.chat?.title || "Telegram";

  // Normalize command (strip @botname in group chats)
  const firstToken = rawText.split(/\s+/)[0] || "";
  const cleanedCmd = firstToken.startsWith("/") ? firstToken.split("@")[0].toLowerCase() : "";

  // Helper command to discover Chat ID safely without exposing clinical data
  if (cleanedCmd === "/chatid" || cleanedCmd === "/id") {
    const chatTitle = msg.chat?.title || msg.chat?.username || "Cuộc trò chuyện riêng";
    await sendTelegramMessage(
      botToken,
      chatId,
      `🆔 <b>THÔNG TIN CHAT ID TELEGRAM</b>\n\n• <b>Chat ID:</b> <code>${escapeTelegramHtml(String(chatId))}</code>\n• <b>Tên/Loại:</b> ${escapeTelegramHtml(chatTitle)} (${escapeTelegramHtml(msg.chat?.type || "unknown")})\n\n<i>Sao chép Chat ID trên dán vào mục Quản trị hệ thống → Telegram Chat ID để cấp quyền nhận & gửi lại báo cáo.</i>`,
      { replyToMessageId: messageId }
    );
    return;
  }

  // Strict allowlist check for all clinical data & sync commands
  if (!isAuthorizedTelegramChat(chatId)) {
    return;
  }

  if ((systemSettings as any).telegramInteractiveEnabled === false) {
    if (cleanedCmd) {
      await sendTelegramMessage(
        botToken,
        chatId,
        "ℹ️ Tính năng phản hồi yêu cầu 2 chiều từ Telegram hiện đang tắt trong phần Quản trị hệ thống.",
        { replyToMessageId: messageId }
      );
    }
    return;
  }

  const normText = normalizeVietnameseText(rawText);
  const parsedDate = parseRequestedDateFromTelegramText(rawText);

  try {
    // A. Help / Start
    if (
      cleanedCmd === "/help" ||
      cleanedCmd === "/start" ||
      cleanedCmd === "/menu" ||
      /\b(huong dan|tro giup|lenh nao|danh sach lenh|menu)\b/.test(normText)
    ) {
      await sendTelegramHelpMessage(botToken, chatId, messageId);
      return;
    }

    // B. Status
    if (
      cleanedCmd === "/trangthai" ||
      cleanedCmd === "/status" ||
      /\b(trang thai|tinh hinh|duyet chua|da duyet chua)\b/.test(normText)
    ) {
      await sendTelegramStatusSummary(botToken, chatId, messageId);
      return;
    }

    // C. Week / 7 days
    if (
      cleanedCmd === "/tuan" ||
      cleanedCmd === "/week" ||
      /\b(7 ngay|tuan nay|trong tuan|bao cao tuan)\b/.test(normText)
    ) {
      await sendTelegramWeekSummary(botToken, chatId, messageId);
      return;
    }

    // D. Month
    if (
      cleanedCmd === "/thang" ||
      cleanedCmd === "/month" ||
      /\b(thang nay|trong thang|bao cao thang|tong hop thang)\b/.test(normText)
    ) {
      await sendTelegramMonthSummary(botToken, chatId, messageId);
      return;
    }

    // E. Re-sync from Google Sheets & resend
    if (
      cleanedCmd === "/dongbo" ||
      cleanedCmd === "/sync" ||
      /\b(dong bo|cap nhat lai tu sheet|tai lai tu sheet|sync lai)\b/.test(normText)
    ) {
      const targetDate = parsedDate?.dateStr || getVietnamDateParts(-1).dateStr;
      await triggerSyncAndNotifyChat(botToken, chatId, targetDate, senderName, messageId);
      return;
    }

    // F. Resend / View briefing numbers
    const isExplicitReportCmd =
      cleanedCmd === "/baocao" ||
      cleanedCmd === "/guilai" ||
      cleanedCmd === "/solieu" ||
      cleanedCmd === "/giaoban" ||
      cleanedCmd === "/resend" ||
      cleanedCmd === "/report";

    const isNaturalReportRequest =
      /\b(gui lai|xem lai|gui bao cao|xem bao cao|so lieu|giao ban|bao cao ngay)\b/.test(normText) ||
      (msg.chat?.type === "private" && parsedDate !== null);

    if (isExplicitReportCmd || isNaturalReportRequest) {
      const requestedDateStr = parsedDate ? parsedDate.dateStr : null;
      const result = await sendTelegramReportForTarget(botToken, chatId, {
        requestedDateStr,
        requestedBy: senderName,
        replyToMessageId: messageId
      });
      recordTelegramAuditLog(
        `Telegram (${senderName})`,
        "Gửi lại số liệu qua Telegram",
        `Phản hồi yêu cầu "${rawText.slice(0, 80)}" → đã xử lý báo cáo ngày ${result.date}.`
      );
      return;
    }

    // G. In private chat, offer helpful guide for unrecognized text
    if (msg.chat?.type === "private" || cleanedCmd) {
      await sendTelegramMessage(
        botToken,
        chatId,
        `💬 Chưa nhận diện rõ yêu cầu. Bạn có thể chọn nhanh thao tác bên dưới hoặc gõ <code>/baocao</code>, <code>/dongbo</code>, <code>/help</code>.`,
        {
          replyToMessageId: messageId,
          replyMarkup: buildHelpInlineKeyboard()
        }
      );
    }
  } catch (err: any) {
    console.error("[Telegram] Error processing incoming message:", err?.message || err);
    await sendTelegramMessage(
      botToken,
      chatId,
      `⚠️ Lỗi khi xử lý yêu cầu: ${escapeTelegramHtml(err?.message || err)}`,
      { replyToMessageId: messageId }
    ).catch(() => {});
  }
}

const telegramPollingState: {
  running: boolean;
  activeToken: string;
  offset: number;
  abortController: AbortController | null;
  generation: number;
} = {
  running: false,
  activeToken: "",
  offset: 0,
  abortController: null,
  generation: 0
};

function stopTelegramPollingLoop() {
  telegramPollingState.generation++;
  telegramPollingState.running = false;
  if (telegramPollingState.abortController) {
    try {
      telegramPollingState.abortController.abort();
    } catch {}
    telegramPollingState.abortController = null;
  }
}

async function startTelegramPollingLoop() {
  const settings = systemSettings as any;
  const botToken = String(settings.telegramBotToken || process.env.TELEGRAM_BOT_TOKEN || "").trim();
  const interactiveEnabled = settings.telegramInteractiveEnabled !== false;

  if (!botToken || !interactiveEnabled) {
    stopTelegramPollingLoop();
    telegramPollingState.activeToken = "";
    return;
  }

  // Already running with this exact token
  if (telegramPollingState.running && telegramPollingState.activeToken === botToken) {
    return;
  }

  stopTelegramPollingLoop();
  const myGeneration = ++telegramPollingState.generation;
  telegramPollingState.running = true;
  telegramPollingState.activeToken = botToken;

  console.log("[Telegram] Starting 2-way interactive Bot polling loop...");

  // Ensure no stale webhook blocks getUpdates, and register slash commands
  try {
    await fetch(`https://api.telegram.org/bot${botToken}/deleteWebhook?drop_pending_updates=false`, {
      method: "POST",
      signal: AbortSignal.timeout(10000)
    });
    await registerTelegramBotCommands(botToken);
  } catch (initErr: any) {
    console.warn("[Telegram] Startup webhook/commands setup warning:", initErr?.message || initErr);
  }

  const runLoop = async () => {
    while (telegramPollingState.running && telegramPollingState.generation === myGeneration) {
      const controller = new AbortController();
      telegramPollingState.abortController = controller;
      const timeoutTimer = setTimeout(() => controller.abort(), 35000);

      try {
        const url = `https://api.telegram.org/bot${botToken}/getUpdates?offset=${telegramPollingState.offset}&timeout=25&allowed_updates=${encodeURIComponent(
          JSON.stringify(["message", "callback_query", "channel_post"])
        )}`;

        const res = await fetch(url, { signal: controller.signal });
        clearTimeout(timeoutTimer);

        if (telegramPollingState.generation !== myGeneration || !telegramPollingState.running) break;

        if (!res.ok) {
          const errBody = await res.text().catch(() => "");
          if (res.status === 401 || res.status === 404) {
            console.error("[Telegram] Bot Token không hợp lệ, tạm dừng polling.");
            telegramPollingState.running = false;
            break;
          }
          if (res.status === 409) {
            console.warn("[Telegram] 409 Conflict (có phiên getUpdates/webhook khác đang hoạt động), đợi 10s...");
            await new Promise((r) => setTimeout(r, 10000));
            continue;
          }
          if (res.status === 429) {
            let retrySeconds = 30;
            try {
              const parsedErr = JSON.parse(errBody);
              if (Number(parsedErr?.parameters?.retry_after) > 0) {
                retrySeconds = Number(parsedErr.parameters.retry_after);
              }
            } catch {}
            console.warn(`[Telegram] 429 Too Many Requests, tạm nghỉ ${retrySeconds}s...`);
            await new Promise((r) => setTimeout(r, retrySeconds * 1000));
            continue;
          }
          console.warn(`[Telegram] getUpdates HTTP ${res.status}: ${errBody.slice(0, 150)}`);
          await new Promise((r) => setTimeout(r, 5000));
          continue;
        }

        const data = (await res.json()) as any;
        if (data?.ok && Array.isArray(data.result)) {
          for (const upd of data.result) {
            if (typeof upd.update_id === "number" && upd.update_id >= telegramPollingState.offset) {
              telegramPollingState.offset = upd.update_id + 1;
            }
            await handleTelegramIncomingUpdate(upd, botToken);
          }
        }
      } catch (err: any) {
        clearTimeout(timeoutTimer);
        if (telegramPollingState.generation !== myGeneration || !telegramPollingState.running) break;
        if (err?.name !== "AbortError") {
          console.warn("[Telegram] Polling error:", err?.message || err);
        }
        await new Promise((r) => setTimeout(r, 3000));
      }
    }
  };

  runLoop().catch((err) => {
    console.error("[Telegram] Polling loop exited unexpectedly:", err);
  });
}

function refreshTelegramBotPolling() {
  startTelegramPollingLoop().catch((err) => {
    console.error("[Telegram] Failed to refresh polling:", err);
  });
}

// Optional Webhook Endpoint for Telegram (if deployed with webhook instead of polling)
app.post("/api/telegram/webhook", async (req, res) => {
  try {
    const webhookSecret = String(process.env.TELEGRAM_WEBHOOK_SECRET || "").trim();
    if (webhookSecret) {
      const incomingSecret = String(req.headers["x-telegram-bot-api-secret-token"] || "").trim();
      if (incomingSecret !== webhookSecret) {
        return res.status(403).json({ error: "Forbidden" });
      }
    }

    const botToken = String((systemSettings as any).telegramBotToken || process.env.TELEGRAM_BOT_TOKEN || "").trim();
    if (!botToken) {
      return res.status(200).json({ ok: true, skipped: "No bot token configured" });
    }

    await handleTelegramIncomingUpdate(req.body, botToken);
    res.status(200).json({ ok: true });
  } catch (err: any) {
    console.error("[Telegram Webhook] Error:", err?.message || err);
    res.status(200).json({ ok: false });
  }
});

// Admin Endpoint: Verify Telegram Bot connection, register slash commands, ensure 2-way polling active
app.post("/api/telegram/test-bot", async (req, res) => {
  try {
    const settings = systemSettings as any;
    const botToken = String(settings.telegramBotToken || process.env.TELEGRAM_BOT_TOKEN || "").trim();
    const chatId = String(settings.telegramChatId || process.env.TELEGRAM_CHAT_ID || "").trim();

    if (!botToken) {
      return res.status(400).json({ success: false, error: "Chưa nhập Telegram Bot Token." });
    }

    const meRes = await fetch(`https://api.telegram.org/bot${botToken}/getMe`, {
      signal: AbortSignal.timeout(10000)
    });
    const meData = (await meRes.json()) as any;
    if (!meRes.ok || !meData?.ok) {
      return res.status(400).json({
        success: false,
        error: meData?.description || "Bot Token không hợp lệ hoặc không kết nối được Telegram."
      });
    }

    await registerTelegramBotCommands(botToken);
    refreshTelegramBotPolling();

    const botUsername = meData.result?.username || "TelegramBot";
    if (req.body?.sendTestMessage && chatId) {
      await sendTelegramMessage(
        botToken,
        chatId,
        `🤖 <b>KẾT NỐI BOT TELEGRAM 2 CHIỀU THÀNH CÔNG</b>\n\n` +
          `• <b>Bot:</b> @${escapeTelegramHtml(botUsername)}\n` +
          `• <b>Trạng thái:</b> Sẵn sàng tiếp nhận yêu cầu gửi lại số liệu giao ban!\n\n` +
          `<i>Hãy thử nhấn các nút bên dưới hoặc nhắn /baocao để nhận lại số liệu ngay.</i>`,
        { replyMarkup: buildHelpInlineKeyboard() }
      );
    }

    res.json({
      success: true,
      botUsername,
      pollingActive: settings.telegramInteractiveEnabled !== false,
      message: chatId
        ? `Kết nối Bot @${botUsername} thành công! Đã kích hoạt chế độ phản hồi 2 chiều và gửi tin nhắn kiểm tra tới Telegram.`
        : `Kết nối Bot @${botUsername} thành công! Nhớ nhập Telegram Chat ID (có thể nhắn /chatid cho Bot để lấy ID).`
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || String(err) });
  }
});

// Admin Endpoint: Immediately resend briefing numbers for a date to Telegram from existing DB data
app.post("/api/telegram/resend", async (req, res) => {
  try {
    const settings = systemSettings as any;
    const botToken = String(settings.telegramBotToken || process.env.TELEGRAM_BOT_TOKEN || "").trim();
    const chatId = String(settings.telegramChatId || process.env.TELEGRAM_CHAT_ID || "").trim();

    if (!botToken || !chatId) {
      return res.status(400).json({
        success: false,
        error: "Vui lòng cấu hình đầy đủ Telegram Bot Token và Telegram Chat ID trước khi gửi."
      });
    }

    const requestedDate = req.body?.date ? String(req.body.date).trim() : null;
    const result = await sendTelegramReportForTarget(botToken, chatId, {
      requestedDateStr: requestedDate,
      requestedBy: "Quản trị viên (Gửi lại từ ứng dụng)"
    });

    if (!result.found) {
      return res.status(200).json({
        success: false,
        date: result.date,
        error: `Chưa có dữ liệu giao ban ngày ${formatDateDDMMYYYY(result.date)} trong hệ thống. Bạn có thể bấm 'Đồng bộ GSheet & Gửi Telegram' để tải từ Google Sheets.`
      });
    }

    recordTelegramAuditLog(
      "Quản trị viên",
      "Gửi lại số liệu Telegram",
      `Đã gửi lại báo cáo số liệu giao ban ngày ${result.date} tới Telegram.`
    );

    res.json({
      success: true,
      date: result.date,
      message: `Đã gửi lại số liệu giao ban ngày ${formatDateDDMMYYYY(result.date)} qua Telegram thành công!`
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || String(err) });
  }
});

// Periodic internal check (disabled when autoSyncMode === 'cronjob')
setInterval(async () => {
  try {
    const settings = systemSettings as any;
    if (settings.autoSyncMode !== "internal" || !settings.autoSyncEnabled) {
      return;
    }

    const vnTime = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Ho_Chi_Minh" }));
    const hour = vnTime.getHours();
    const minute = vnTime.getMinutes();
    
    // Parse target hour and target minute (default to 07:35)
    const targetTime = settings.autoSyncTime || "07:35";
    const [targetHourStr, targetMinStr] = targetTime.split(":");
    const targetHour = parseInt(targetHourStr, 10) || 7;
    const targetMin = parseInt(targetMinStr, 10) || 35;

    if (hour === targetHour && minute === targetMin) {
      const dateKey = vnTime.toDateString();
      if ((global as any).lastAutoSyncDate === dateKey) {
        return; // Already run today
      }
      (global as any).lastAutoSyncDate = dateKey;
      
      console.log(`[Auto-Sync Scheduler] Triggering automatic daily sync and Telegram reporting at ${targetTime} VN time...`);
      await runAutomatedSyncAndReport();
    }
  } catch (err) {
    console.error("[Auto-Sync Scheduler] Error in background scheduler:", err);
  }
}, 60000); // Check once every minute

async function syncAllFromFirebase() {
  console.log("Starting Firebase data synchronization...");
  try {
    await syncCollection("reports", reports);
    await syncCollection("meetings", meetings);
    await syncCollection("notifications", notifications);
    await syncCollection("users", serverUsers);
    await syncCollection("departments", serverDepartments);
    await syncCollection("auditLogs", serverAuditLogs);
    await syncCollection("procedures", serverProcedures);

    // Assign order to procedures if they don't have it, based on their index
    let changedProcs = false;
    serverProcedures.forEach((proc, idx) => {
      if (proc.order === undefined) {
        proc.order = idx;
        changedProcs = true;
      }
    });

    // Sort serverProcedures by order
    serverProcedures.sort((a, b) => {
      const orderA = a.order !== undefined ? a.order : 9999;
      const orderB = b.order !== undefined ? b.order : 9999;
      return orderA - orderB;
    });

    if (changedProcs) {
      for (const proc of serverProcedures) {
        saveDocument("procedures", proc.id, proc);
      }
    }
    await syncCollection("workReports", workReports);

    const syncedSettings = await syncSettings("settings", "global", systemSettings);
    if (syncedSettings) {
      systemSettings = {
        ...systemSettings,
        ...syncedSettings
      };
      
      // Tự động nâng cấp cấu hình cũ sang giao diện y tế xanh sáng chuyên nghiệp
      if (systemSettings.themeColor === "#4f46e5") {
        systemSettings.themeColor = "#0284c7";
      }
      if (systemSettings.bgStyle === "clean-mint" || systemSettings.bgStyle === "default") {
        systemSettings.bgStyle = "modern-blue";
      }
      if (systemSettings.bannerPreset === "default") {
        systemSettings.bannerPreset = "medical";
      }

      // Ensure essential defaults are kept if they became falsy in the DB/local backup
      if (!systemSettings.googleSpreadsheetUrl) {
        systemSettings.googleSpreadsheetUrl = "https://docs.google.com/spreadsheets/d/1n7yQQmninnDTVNtIZqCzUEiAI1jRHSj4VTr7pVs3KMM/edit?usp=sharing";
      }
      if (!systemSettings.googleSpreadsheetUrlsByYear || typeof systemSettings.googleSpreadsheetUrlsByYear !== "object") {
        systemSettings.googleSpreadsheetUrlsByYear = {};
      }
      if (!systemSettings.googleClientId) {
        systemSettings.googleClientId = "1067215171120-g7a7fge4vbe050m3oabm896v1k6g6m2f.apps.googleusercontent.com";
      }
      if (!systemSettings.autoSyncMode) {
        systemSettings.autoSyncMode = "cronjob";
      }
      if (!systemSettings.autoSyncTime) {
        systemSettings.autoSyncTime = "07:35";
      }
    }

    console.log("Firebase data synchronization completed successfully!");

    // Initial auto token refresh if settings are loaded
    try {
      await autoRefreshGoogleTokenIfNeeded();
    } catch (tokenErr) {
      console.error("Initial Google Token refresh failed on startup:", tokenErr);
    }
  } catch (err) {
    console.error("Firebase startup synchronization failed:", err);
  }
}

// Vite middleware for development
async function startServer() {
  await syncAllFromFirebase();

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Express server running on http://localhost:${PORT}`);

    // STARTUP CONNECTION & SYNC TRIGGER
    const settings = systemSettings as any;
    if (settings) {
      const botToken = String(settings.telegramBotToken || process.env.TELEGRAM_BOT_TOKEN || "").trim();
      const chatId = String(settings.telegramChatId || process.env.TELEGRAM_CHAT_ID || "").trim();
      const isInternalMode = settings.autoSyncMode === "internal";

      if (botToken && settings.telegramInteractiveEnabled !== false) {
        refreshTelegramBotPolling();
      }

      // Only notify / sync automatically on boot when running in internal scheduler mode.
      // In Cronjob-only mode, Render cold-starts shouldn't spam Telegram or trigger unscheduled syncs.
      if (isInternalMode && settings.autoSyncEnabled) {
        if (botToken && chatId) {
          console.log("[Startup] Internal Auto-Sync mode active. Sending startup status notification...");
          const startupMsg = `🚀 <b>HỆ THỐNG GIAO BAN & BÁO CÁO Y KHOA CLINIS</b>\n\n✅ Đã kết nối & khởi động thành công!\n📅 Thời gian: ${new Date().toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}\n⚙️ Cấu hình đồng bộ tự động: <b>BẬT</b> (Khung giờ ${settings.autoSyncTime || "07:35"})`;
          sendTelegramMessage(botToken, chatId, startupMsg, {
            replyMarkup: buildHelpInlineKeyboard()
          }).catch((err) => {
            console.error("[Startup] Failed to send Telegram startup notification:", err?.message || err);
          });
        }
        console.log("[Startup] Internal Auto-Sync is enabled. Triggering auto-sync & reporting on startup...");
        runAutomatedSyncAndReport().then((result) => {
          console.log("[Startup] Auto-sync and reporting finished on startup. Result:", result);
        }).catch((err) => {
          console.error("[Startup] Auto-sync and reporting failed on startup:", err);
        });
      } else {
        console.log(`[Startup] Cronjob-only mode (${settings.autoSyncTime || "07:35"}). Waiting for /api/sheets/auto-sync-cron.`);
      }
    }
  });
}

startServer();
