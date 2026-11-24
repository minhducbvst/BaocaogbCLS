import React, { useState, useEffect } from 'react';
import { CategoryKey, User } from '../types';
import { USERS } from '../data';
import { mapDepartmentToCategory, resolveDepartmentHead } from '../utils/department';
import loginPortalBg from '../assets/images/login_portal_clean_1795520243884.jpg';
import { 
  Hospital, 
  Shield, 
  Activity, 
  FlaskConical, 
  Eye, 
  Heart, 
  AlertCircle, 
  ArrowRight, 
  Lock, 
  Clock, 
  Check, 
  UserCheck
} from 'lucide-react';

interface LoginScreenProps {
  onLoginSuccess: (user: User, preferredCategory?: CategoryKey | 'all') => void;
  initialUser?: User;
  users?: User[];
  departments?: any[];
}

const DEFAULT_DEPARTMENTS = [
  { id: 'd1', name: 'Ban giám khoa & Cận lâm sàng', code: 'BGK-CLS', headId: 'u1', headName: 'BS. Lê Minh Tâm', location: 'Tầng 2, Nhà B', phone: '024-3851-1234 (Ext: 101)', description: 'Chỉ đạo chuyên môn, điều động kíp trực và hội chẩn chất lượng toàn khoa cận lâm sàng.' },
  { id: 'd2', name: 'Phòng Siêu Âm', code: 'SA', headId: 'u2', headName: 'KTV. Nguyễn Văn Hùng', location: 'Phòng 201, Nhà T', phone: '024-3851-1234 (Ext: 102)', description: 'Thực hiện chẩn đoán hình ảnh siêu âm tổng quát, siêu âm mạch, tim mạch, đàn hồi mô và sản phụ khoa.' },
  { id: 'd3', name: 'Phòng Nội Soi', code: 'NS', headId: 'u3', headName: 'BS. Trần Thị Mai', location: 'Phòng 205, Nhà T', phone: '024-3851-1234 (Ext: 103)', description: 'Thực hiện thủ thuật nội soi tiêu hóa dạ dày, trực tràng, clotest và cắt polyp ống tiêu hóa.' },
  { id: 'd4', name: 'Phòng X-quang', code: 'XQ', headId: 'u4', headName: 'BS. Hoàng Đức Toàn', location: 'Phòng 102, Nhà T', phone: '024-3851-1230', description: 'Chụp hình X-quang kỹ thuật số thông dụng và chụp cắt lớp vi tính (CT scan) đa lát cắt.' },
  { id: 'd5', name: 'Phòng Điện Tim & LHN', code: 'DT-LHN', headId: 'u5', headName: 'KTV. Phạm Lê Vy', location: 'Phòng 203, Nhà T', phone: '024-3851-1231', description: 'Ghi điện tâm đồ thường quy và đo chỉ số lưu huyết não phục vụ khám sức khỏe & lâm sàng.' },
  { id: 'd6', name: 'Khoa Xét Nghiệm', code: 'XN', headId: 'u6', headName: 'BS. Thân Trọng Kha', location: 'Tầng 1, Nhà A', phone: '024-3851-1232', description: 'Sinh hóa, Huyết học, Nước tiểu, Vi sinh, Xét nghiệm Miễn dịch tinh chuẩn cao.' }
];

export default function LoginScreen({ onLoginSuccess, initialUser, users = USERS, departments = [] }: LoginScreenProps) {
  const [selectedUser, setSelectedUser] = useState<User>(initialUser || users[0] || USERS[0]);
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [currentTime, setCurrentTime] = useState('');
  const [loginBgError, setLoginBgError] = useState(false);

  // Password Login Modal States
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [targetUserForLogin, setTargetUserForLogin] = useState<User | null>(null);
  const [targetCategoryForLogin, setTargetCategoryForLogin] = useState<CategoryKey | 'all' | null>(null);
  const [enteredPassword, setEnteredPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [resetStatus, setResetStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');

  // Keep selected user updated if users list changes or becomes synchronized
  useEffect(() => {
    if (initialUser) {
      const found = users.find(u => u.id === initialUser.id);
      if (found) setSelectedUser(found);
    } else if (users.length > 0) {
      setSelectedUser(users[0]);
    }
  }, [users, initialUser]);

  // Real-time server clock rendering
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      const timeStr = now.toLocaleTimeString('vi-VN', { 
        hour: '2-digit', 
        minute: '2-digit', 
        second: '2-digit',
        timeZone: 'Asia/Ho_Chi_Minh'
      });
      const dateStr = now.toLocaleDateString('vi-VN', { 
        weekday: 'long', 
        year: 'numeric', 
        month: 'long', 
        day: 'numeric',
        timeZone: 'Asia/Ho_Chi_Minh'
      });
      setCurrentTime(`${dateStr} | ${timeStr}`);
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  // Map roles/departments to distinctive medical icons and styles
  const getDeptIconAndStyle = (role: string) => {
    switch (role) {
      case 'admin':
        return {
          icon: <Shield className="w-6 h-6 text-amber-600" />,
          bgColor: 'bg-amber-50 border-amber-200 text-amber-800',
          hoverColor: 'hover:bg-amber-100 hover:border-amber-300',
          activeBg: 'bg-gradient-to-br from-amber-50 to-amber-100 border-amber-500 shadow-md ring-2 ring-amber-500/20',
          badge: 'Tài khoản Admin'
        };
      case 'truongKhoa':
        return {
          icon: <Shield className="w-6 h-6 text-indigo-600 animate-pulse" />,
          bgColor: 'bg-indigo-50 border-indigo-200 text-indigo-800',
          hoverColor: 'hover:bg-indigo-100 hover:border-indigo-300',
          activeBg: 'bg-gradient-to-br from-indigo-50 to-indigo-100 border-indigo-500 shadow-md ring-2 ring-indigo-550/20',
          badge: 'Trưởng Khoa (Phê duyệt)'
        };
      case 'sieuAm':
        return {
          icon: <Activity className="w-6 h-6 text-sky-600 animate-pulse" />,
          bgColor: 'bg-sky-50 border-sky-200 text-sky-800',
          hoverColor: 'hover:bg-sky-100 hover:border-sky-300',
          activeBg: 'bg-gradient-to-br from-sky-50 to-sky-100 border-sky-500 shadow-md ring-2 ring-sky-500/20',
          badge: 'Chẩn đoán hình ảnh'
        };
      case 'noiSoi':
        return {
          icon: <Eye className="w-6 h-6 text-emerald-600" />,
          bgColor: 'bg-emerald-50 border-emerald-200 text-emerald-800',
          hoverColor: 'hover:bg-emerald-100 hover:border-emerald-300',
          activeBg: 'bg-gradient-to-br from-emerald-50 to-emerald-100 border-emerald-500 shadow-md ring-2 ring-emerald-500/20',
          badge: 'Nội soi Tiêu hóa'
        };
      case 'xQuang':
        return {
          icon: <UserCheck className="w-6 h-6 text-blue-600" />,
          bgColor: 'bg-blue-50 border-blue-200 text-blue-800',
          hoverColor: 'hover:bg-blue-100 hover:border-blue-300',
          activeBg: 'bg-gradient-to-br from-blue-50 to-blue-100 border-blue-500 shadow-md ring-2 ring-blue-500/20',
          badge: 'Chẩn đoán hình ảnh'
        };
      case 'dienTimLHN':
        return {
          icon: <Heart className="w-6 h-6 text-purple-600" />,
          bgColor: 'bg-purple-50 border-purple-200 text-purple-800',
          hoverColor: 'hover:bg-purple-100 hover:border-purple-300',
          activeBg: 'bg-gradient-to-br from-purple-50 to-purple-100 border-purple-500 shadow-md ring-2 ring-purple-500/20',
          badge: 'Thăm dò chức năng'
        };
      case 'xetNghiem':
        return {
          icon: <FlaskConical className="w-6 h-6 text-cyan-600" />,
          bgColor: 'bg-cyan-50 border-cyan-200 text-cyan-800',
          hoverColor: 'hover:bg-cyan-100 hover:border-cyan-300',
          activeBg: 'bg-gradient-to-br from-cyan-50 to-cyan-100 border-cyan-500 shadow-md ring-2 ring-cyan-500/20',
          badge: 'Xét nghiệm Y học'
        };
      default:
        return {
          icon: <Hospital className="w-6 h-6 text-slate-600" />,
          bgColor: 'bg-slate-50 border-slate-200 text-slate-800',
          hoverColor: 'hover:bg-slate-100 hover:border-slate-300',
          activeBg: 'bg-gradient-to-br from-slate-50 to-slate-100 border-slate-500 shadow-md ring-2 ring-slate-505/20',
          badge: 'Liên khoa'
        };
    }
  };

  const getDeptCardStyle = (code: string, name: string) => {
    const lowerCode = (code || '').toLowerCase();
    const lowerName = (name || '').toLowerCase();
    
    if (lowerCode === 'bgk-cls' || lowerName.includes('giám khoa') || lowerName.includes('admin')) {
      return {
        icon: <Shield className="w-6 h-6 text-amber-600" />,
        badge: 'Ban Điều Hành',
        themeRole: 'admin'
      };
    }
    if (lowerCode === 'sa' || lowerName.includes('siêu âm')) {
      return {
        icon: <Activity className="w-6 h-6 text-sky-600 animate-pulse" />,
        badge: 'Chẩn đoán hình ảnh',
        themeRole: 'sieuAm'
      };
    }
    if (lowerCode === 'ns' || lowerName.includes('nội soi')) {
      return {
        icon: <Eye className="w-6 h-6 text-emerald-600" />,
        badge: 'Nội soi Tiêu hóa',
        themeRole: 'noiSoi'
      };
    }
    if (lowerCode === 'xq' || lowerName.includes('x-quang') || lowerName.includes('x quang')) {
      return {
        icon: <UserCheck className="w-6 h-6 text-blue-600" />,
        badge: 'Chẩn đoán hình ảnh',
        themeRole: 'xQuang'
      };
    }
    if (lowerCode === 'dt-lhn' || lowerName.includes('điện tim') || lowerName.includes('lưu huyết')) {
      return {
        icon: <Heart className="w-6 h-6 text-purple-600" />,
        badge: 'Thăm dò chức năng',
        themeRole: 'dienTimLHN'
      };
    }
    if (lowerCode === 'xn' || lowerName.includes('xét nghiệm')) {
      return {
        icon: <FlaskConical className="w-6 h-6 text-cyan-600 animate-pulse" />,
        badge: 'Xét nghiệm Y học',
        themeRole: 'xetNghiem'
      };
    }
    
    return {
      icon: <Hospital className="w-6 h-6 text-slate-600" />,
      badge: 'Phòng chuyên môn',
      themeRole: 'general'
    };
  };

  const handleSelectDepartment = (dept: any) => {
    const resolvedHead = resolveDepartmentHead(dept, users);
    let user = resolvedHead.user;

    // Fallback if no user record exists for the designated head (or if no head is designated yet)
    if (!user) {
      const isLeaderDept = (dept.code || '').toLowerCase() === 'bgk-cls' || (dept.name || '').toLowerCase().includes('giám khoa') || (dept.name || '').toLowerCase().includes('admin');
      user = {
        id: `dept_user_${dept.id}`,
        name: resolvedHead.name,
        role: isLeaderDept ? 'admin' : 'general',
        email: `${(dept.code || 'general').toLowerCase()}@hospital.gov.vn`,
        departmentName: dept.name,
        title: resolvedHead.name ? 'Trưởng bộ phận' : '',
      };
    }

    const deptCategory = mapDepartmentToCategory(dept.code, dept.name) || 'all';

    setSelectedUser(user);
    if (user.password) {
      setTargetUserForLogin(user);
      setTargetCategoryForLogin(deptCategory);
      setEnteredPassword('');
      setPasswordError('');
      setResetStatus('idle');
      setIsPasswordModalOpen(true);
    } else {
      // Instant direct login on click as per user requirement (automatic sign-in)
      onLoginSuccess(user, deptCategory);
    }
  };

  const getDeptRole = (dept: any): string => {
    const resolvedHead = resolveDepartmentHead(dept, users);
    if (resolvedHead.user) {
      return resolvedHead.user.role;
    }
    const isLeaderDept = (dept.code || '').toLowerCase() === 'bgk-cls' ||
                         (dept.name || '').toLowerCase().includes('giám khoa') ||
                         (dept.name || '').toLowerCase().includes('admin');
    if (isLeaderDept) return 'admin';
    return 'general';
  };

  const deptListToRender = departments && departments.length > 0 ? departments : DEFAULT_DEPARTMENTS;
  const sortedDepts = [...deptListToRender].sort((a, b) => {
    const roleA = getDeptRole(a);
    const roleB = getDeptRole(b);

    if (roleA === roleB) return 0;

    // "truongKhoa" role goes to the top (first)
    if (roleA === 'truongKhoa') return -1;
    if (roleB === 'truongKhoa') return 1;

    // "admin" role goes to the bottom (last)
    if (roleA === 'admin') return 1;
    if (roleB === 'admin') return -1;

    return 0;
  });

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 font-sans antialiased flex flex-col items-center justify-center p-3 sm:p-6 md:p-8 overflow-x-hidden relative">
      
      {/* Background Graphic Accents */}
      <div className="absolute top-0 right-0 w-96 h-96 rounded-full bg-indigo-500/10 blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-0 w-96 h-96 rounded-full bg-emerald-500/5 blur-3xl pointer-events-none" />

      <div className="w-full max-w-4xl bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden flex flex-col md:flex-row relative z-10 animate-fade-in duration-300">
        
        {/* Left Side / Mobile Top: Hospital Branding & Active Status with Background Image */}
        <div className="w-full md:w-[35%] bg-slate-950 text-white p-4 sm:p-6 md:p-8 flex flex-col justify-between border-b md:border-b-0 md:border-r border-slate-800 relative overflow-hidden group">
          {/* Background Image Layer + Calibrated Contrast Scrim */}
          {!loginBgError && (
            <div className="absolute inset-0 overflow-hidden pointer-events-none select-none">
              <img
                src={loginPortalBg}
                alt="Không gian Bệnh viện và Khoa Cận Lâm Sàng"
                referrerPolicy="no-referrer"
                onError={() => setLoginBgError(true)}
                className="w-full h-full object-cover object-center animate-banner-ken-burns transition-transform duration-700 ease-out group-hover:scale-[1.03]"
              />
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'linear-gradient(155deg, rgba(6, 10, 26, 0.88) 0%, rgba(11, 17, 38, 0.72) 52%, rgba(9, 14, 34, 0.86) 100%)',
                }}
              />
              <div
                aria-hidden="true"
                className="absolute inset-y-0 -left-1/3 w-1/3 bg-gradient-to-r from-transparent via-indigo-200/15 to-transparent animate-banner-sheen"
              />
            </div>
          )}

          <div className="space-y-3 md:space-y-6 relative z-10">
            {/* Hospital Logo block */}
            <div className="flex items-center gap-3">
              <div className="bg-gradient-to-br from-indigo-500 to-indigo-700 p-2 sm:p-2.5 rounded-lg text-white shadow-md ring-1 ring-white/15">
                <Hospital className="w-5 h-5 sm:w-6 sm:h-6" />
              </div>
              <div>
                <div className="text-[10px] font-extrabold text-indigo-300 tracking-wider uppercase leading-none drop-shadow-xs">Hệ thống Y khoa</div>
                <h2 className="text-sm font-black tracking-tight text-white mt-1 leading-none drop-shadow-xs">HOSPITAL PORTAL</h2>
              </div>
            </div>

            <div className="h-px bg-white/15 my-2 md:my-4" />

            <div className="space-y-2 md:space-y-4">
              <div>
                <span className="text-[10px] text-slate-300/80 font-bold uppercase tracking-wider block">Đơn vị quản lý</span>
                <p className="text-xs font-black text-white mt-0.5 drop-shadow-xs">KHOA CẬN LÂM SÀNG & CHẨN ĐOÁN HÌNH ẢNH</p>
              </div>

              <div className="hidden sm:block">
                <span className="text-[10px] text-slate-300/80 font-bold uppercase tracking-wider block">Nhiệm vụ trực tiếp</span>
                <p className="text-[11px] text-slate-200/90 mt-0.5 leading-relaxed font-semibold">
                  Kê khai dữ liệu hiệu suất, tiếp nhận kế hoạch chuyển giao ban, đồng bộ biên bản hội ý điều hành y khoa bằng AI.
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2 pt-3 md:pt-0 relative z-10">
            <div className="flex items-center gap-2 text-slate-200">
              <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-indigo-300 shrink-0" />
              <span className="text-[10px] font-bold text-slate-200 uppercase tracking-wider">Thời gian hệ thống</span>
            </div>
            <div className="text-[11px] font-mono font-bold text-white/95 bg-slate-950/65 backdrop-blur-md border border-white/15 p-2 sm:p-2.5 rounded-lg shadow-inner text-center md:text-left tabular-nums">
              {currentTime || 'Đang đồng bộ...'}
            </div>
          </div>
        </div>

        {/* Right Side: Department Selection Grid with Instant Automated Login */}
        <div className="w-full md:w-[65%] p-4 sm:p-6 md:p-8 flex flex-col justify-between bg-white">
          <div className="space-y-4 sm:space-y-5">
            <div className="text-center md:text-left space-y-1.5">
              <span className="text-[9px] bg-red-100 text-rose-700 px-2.5 py-1 rounded-full font-extrabold uppercase tracking-widest inline-flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-600 animate-ping shrink-0" />
                Hệ thống truy cập trực tiếp
              </span>
              <h1 className="text-lg font-black tracking-tight text-slate-900 uppercase">Đăng nhập khoa phòng trực ban</h1>
              <p className="text-xs text-indigo-600 font-bold bg-indigo-50 border border-indigo-100 rounded-lg p-2.5 flex items-center gap-2">
                💡 Cổng truy cập tức thì: Chỉ cần nhấn vào hộp bộ phận hoặc biểu tượng phòng ban dưới đây để tự động đăng nhập nhanh mà không cần xác nhận.
              </p>
            </div>

            {/* Department grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
              {sortedDepts.map((dept) => {
                const { icon, badge } = getDeptCardStyle(dept.code, dept.name);
                const designatedHeadName = resolveDepartmentHead(dept, users).name;

                return (
                  <button
                    key={dept.id}
                    id={`login-dept-card-${dept.id}`}
                    onClick={() => handleSelectDepartment(dept)}
                    className="border border-slate-200 bg-white hover:bg-slate-50 hover:border-indigo-400 hover:shadow-md active:scale-[0.99] rounded-xl p-3.5 cursor-pointer transition-all duration-200 flex flex-col items-start text-left gap-2.5 select-none w-full"
                  >
                    <div className="flex items-center gap-3 w-full min-w-0">
                      <div className="shrink-0 p-2 bg-slate-50 rounded-lg border border-slate-200 shadow-2xs">
                        {icon}
                      </div>
                      <div className="flex-1 min-w-0 space-y-0.5">
                        <span className="text-[9px] bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded-md font-bold uppercase tracking-wide inline-block">
                          {badge}
                        </span>
                        <h4 className="text-sm font-extrabold text-slate-900 tracking-tight leading-snug truncate">{dept.name}</h4>
                      </div>
                    </div>
                    
                    <div className="w-full pt-2 border-t border-slate-100 flex items-center justify-between gap-2 overflow-hidden mt-0.5 min-h-[24px]">
                      <span className="text-[11px] text-slate-700 font-extrabold truncate">
                        {designatedHeadName}
                      </span>
                      {dept.location && (
                        <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider font-sans shrink-0">
                          {dept.location}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="text-center text-[10px] text-slate-400 mt-6 leading-normal font-semibold">
            &copy; 2026 - Mạng lưới Kỹ thuật số Trung tâm Bệnh viện Đa Khoa Quốc Tế.
            <br />
            Phần mềm phân hiệu cận lâm sàng hỗ trợ chỉ danh kỹ thuật tự động.
          </div>
        </div>
      </div>

      {/* Password Verification Modal Overlay */}
      {isPasswordModalOpen && targetUserForLogin && (
        <div 
          id="password-login-modal" 
          onClick={() => {
            setIsPasswordModalOpen(false);
            setTargetUserForLogin(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4 animate-fade-in"
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-sm p-4 sm:p-6 space-y-4"
          >
            <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
              <div className="p-2 bg-indigo-50 text-indigo-650 rounded-lg shrink-0 border border-indigo-100">
                <Lock className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-xs font-black text-slate-900 uppercase tracking-tight truncate">Yêu cầu bảo mật</h3>
                <p className="text-[10px] text-indigo-600 font-bold leading-normal truncate">{targetUserForLogin.departmentName}</p>
              </div>
            </div>

            <div className="space-y-1.5 text-slate-700 text-xs leading-normal font-medium">
              <p>
                Đăng nhập tài khoản kíp trực: <strong className="text-slate-900 font-extrabold">{targetUserForLogin.name}</strong>
              </p>
              <p className="text-[10.5px] text-slate-500 font-semibold leading-normal">
                Tài khoản này đã cấu hình mật khẩu làm việc. Vui lòng cung cấp mật khẩu để tiếp tục truy cập.
              </p>
            </div>

            <form 
              onSubmit={(e) => {
                e.preventDefault();
                if (enteredPassword === targetUserForLogin.password) {
                  setIsPasswordModalOpen(false);
                  onLoginSuccess(targetUserForLogin, targetCategoryForLogin || undefined);
                } else {
                  setPasswordError('Mật khẩu không chính xác. Vui lòng kiểm tra lại.');
                }
              }}
              className="space-y-3.5"
            >
              <div className="space-y-1 text-left">
                <label className="text-[9.5px] font-black uppercase text-slate-400 block tracking-wider">Mật khẩu làm việc:</label>
                <input
                  type="password"
                  placeholder="Nhập mật khẩu..."
                  value={enteredPassword}
                  onChange={(e) => {
                    setEnteredPassword(e.target.value);
                    setPasswordError('');
                  }}
                  className="w-full text-base sm:text-xs font-mono bg-slate-50 border border-slate-250 rounded-lg px-3 py-2.5 min-h-[44px] focus:ring-1 focus:ring-indigo-500 focus:outline-none"
                  autoFocus
                />
                {passwordError && (
                  <p className="text-[10px] text-rose-600 font-bold mt-1 inline-flex items-center gap-1">
                    <span>⚠️ {passwordError}</span>
                  </p>
                )}
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setIsPasswordModalOpen(false);
                    setTargetUserForLogin(null);
                  }}
                  className="flex-1 min-h-[44px] py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-lg cursor-pointer transition select-none text-center"
                >
                  Quay lại
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[44px] py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs rounded-lg cursor-pointer transition active:scale-98 shadow-3xs flex items-center justify-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  Đăng nhập
                </button>
              </div>
            </form>

            <div className="border-t border-slate-150 pt-3 text-left">
              {resetStatus === 'idle' && (
                <button
                  type="button"
                  onClick={async () => {
                    setResetStatus('loading');
                    try {
                      const res = await fetch('/api/users/request-reset', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ userId: targetUserForLogin.id })
                      });
                      if (res.ok) {
                        setResetStatus('success');
                      } else {
                        setResetStatus('error');
                      }
                    } catch {
                      setResetStatus('error');
                    }
                  }}
                  className="text-[10px] font-bold text-slate-500 hover:text-indigo-600 flex items-center gap-1 transition decoration-dotted hover:underline cursor-pointer"
                >
                  <span>🔑 Quên mật khẩu? Gửi yêu cầu reset tới Admin</span>
                </button>
              )}

              {resetStatus === 'loading' && (
                <span className="text-[10px] font-semibold text-slate-400">Đang chỉ điểm yêu cầu reset...</span>
              )}

              {resetStatus === 'success' && (
                <div className="bg-emerald-50 text-emerald-800 border border-emerald-150 p-2.5 rounded-lg text-[10px] font-bold leading-normal">
                  ✔️ Đã gửi chỉ thị reset tới Admin thành công! Vui lòng báo Giáo ban/Trưởng khoa gỡ mật khẩu cho bạn.
                </div>
              )}

              {resetStatus === 'error' && (
                <div className="bg-rose-50 text-rose-800 border border-rose-150 p-2.5 rounded-lg text-[10px] font-bold leading-normal">
                  ⚠️ Không thể truyền chỉ thị tới Admin tự động. Vui lòng phản ánh trực tiếp với Trưởng khoa Giao ban.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
