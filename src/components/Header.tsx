import React, { useState, useEffect, useRef } from 'react';
import { User, Notification, SystemSettings } from '../types';
import { Shield, Bell, Check, UserCircle, Hospital, RefreshCw, Layers, Settings, LogOut, Key, X, Heart, Award, ShieldCheck, ChevronDown, ChevronRight, Menu } from 'lucide-react';

interface HeaderProps {
  currentUser: User;
  users: User[];
  onUserChange: (user: User) => void;
  notifications: Notification[];
  onMarkNotificationAsRead: (id: string) => void;
  onMarkAllAsRead: () => void;
  isSyncing: boolean;
  onRefresh: () => void;
  onOpenSettings: () => void;
  onLogout?: () => void;
  systemSettings?: SystemSettings;
  breadcrumb?: { group: string; page: string };
}

export default function Header({
  currentUser,
  users,
  onUserChange,
  notifications,
  onMarkNotificationAsRead,
  onMarkAllAsRead,
  isSyncing,
  onRefresh,
  onOpenSettings,
  onLogout,
  systemSettings,
  breadcrumb
}: HeaderProps) {
  const [showNotifications, setShowNotifications] = useState(false);
  const unreadCount = notifications.filter(n => !n.read).length;

  // Password Setup & Change states
  const [isPasswordChangeOpen, setIsPasswordChangeOpen] = useState(false);
  const [currentPasswordInput, setCurrentPasswordInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [passwordStateError, setPasswordStateError] = useState('');
  const [passwordStateSuccess, setPasswordStateSuccess] = useState('');
  const [isPasswordSubmitting, setIsPasswordSubmitting] = useState(false);
  const [showRemovePasswordConfirm, setShowRemovePasswordConfirm] = useState(false);

  const [showMobileMenu, setShowMobileMenu] = useState(false);

  const notificationRef = useRef<HTMLDivElement>(null);
  const mobileMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent | TouchEvent) {
      const target = event.target as Node | null;
      if (target && notificationRef.current && !notificationRef.current.contains(target)) {
        setShowNotifications(false);
      }
      if (target && mobileMenuRef.current && !mobileMenuRef.current.contains(target)) {
        setShowMobileMenu(false);
      }
    }

    function handlePageScroll(event: Event) {
      const target = event.target as Node | null;
      const insideMenu = target && mobileMenuRef.current && mobileMenuRef.current.contains(target);
      const insideNotif = target && notificationRef.current && notificationRef.current.contains(target);
      if (!insideMenu) {
        setShowMobileMenu(false);
      }
      if (!insideNotif) {
        setShowNotifications(false);
      }
    }

    if (showNotifications || showMobileMenu) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('touchstart', handleClickOutside, { passive: true });
      window.addEventListener('scroll', handlePageScroll, { passive: true, capture: true });
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
      window.removeEventListener('scroll', handlePageScroll, true);
    };
  }, [showNotifications, showMobileMenu]);

  const [isGoogleConnected, setIsGoogleConnected] = useState(false);

  useEffect(() => {
    const hasRefresh = !!(systemSettings?.googleRefreshToken && systemSettings?.googleClientId && systemSettings?.googleClientSecret);
    setIsGoogleConnected(!!(
      systemSettings?.googleAccessToken ||
      localStorage.getItem('google_access_token') ||
      systemSettings?.googleApiKey ||
      systemSettings?.googleAppsScriptUrl ||
      hasRefresh
    ));
  }, [systemSettings]);

  const bgStyle = systemSettings?.bgStyle || 'default';
  const isHeaderDark = bgStyle === 'cyberpunk' || bgStyle === 'dark-slate';

  const headerBgStyle = isHeaderDark
    ? bgStyle === 'cyberpunk'
      ? 'bg-[#0a0c14]/95 text-slate-100 border-b border-rose-500/10'
      : 'bg-[#070b12]/95 text-slate-200 border-b border-slate-800'
    : bgStyle === 'elegant'
    ? 'bg-[#faf8f5]/96 text-slate-800 border-b border-amber-900/10 shadow-3xs'
    : bgStyle === 'clean-mint'
    ? 'bg-[#ecf7f3]/96 text-slate-800 border-b border-emerald-900/10 shadow-3xs'
    : bgStyle === 'warm-wood'
    ? 'bg-[#fcf7ee]/96 text-slate-800 border-b border-amber-900/10 shadow-3xs'
    : bgStyle === 'modern-blue'
    ? 'bg-[#f0f4f8]/96 text-slate-805 border-b border-blue-200/80 shadow-3xs'
    : bgStyle === 'soft-slate'
    ? 'bg-[#f1f5f9]/96 text-slate-800 border-b border-slate-300/80 shadow-3xs'
    : 'bg-white/96 text-slate-805 border-b border-slate-200 shadow-3xs'; // default light

  const btnBgClass = isHeaderDark
    ? 'bg-slate-900/40 text-slate-400 hover:text-white hover:bg-slate-800 border-slate-850 hover:border-slate-800'
    : 'bg-slate-100/50 text-slate-600 hover:text-slate-900 hover:bg-slate-100 border-slate-200/50 hover:border-slate-300';

  const titleClass = isHeaderDark ? 'text-white' : 'text-slate-900';
  const subtitleClass = isHeaderDark ? 'text-slate-400' : 'text-slate-550';

  const badgeClass = isHeaderDark 
    ? 'text-[#f1f3f5] border border-slate-705 bg-slate-800/80' 
    : 'text-slate-650 border border-slate-250 bg-slate-100';

  const profileNameClass = isHeaderDark ? 'text-white' : 'text-slate-900';
  const profileRoleClass = isHeaderDark ? 'text-indigo-400' : 'text-slate-500';
  const profileContainerBorder = isHeaderDark ? 'border-slate-800' : 'border-slate-200';
  const profileIconBg = isHeaderDark ? 'bg-slate-900 text-slate-300 border-slate-800' : 'bg-slate-50 text-slate-500 border-slate-200';

  const pwdBtnClass = isHeaderDark
    ? 'bg-slate-900 hover:bg-slate-850 hover:text-white text-indigo-400 border border-slate-800 hover:border-slate-705'
    : 'bg-slate-50 hover:bg-slate-100 hover:text-slate-900 text-indigo-650 border border-slate-200 hover:border-slate-300';

  return (
    <header className={`${headerBgStyle} sticky top-0 z-30 transition-all duration-200 select-none backdrop-blur-md`}>
      {/* Dynamic line colored matching the primary theme choice at the top (mobile only; desktop uses sidebar top accent) */}
      <div className="h-[3px] w-full shrink-0 md:hidden" style={{ backgroundColor: systemSettings?.themeColor || '#0284c7' }} />
      
      <div className="max-w-[1600px] mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-12 md:h-14 gap-2">
          {/* Mobile Logo / Brand (Independent Mobile Layout) */}
          <div className="flex md:hidden items-center space-x-2 min-w-0">
            {systemSettings?.logoPreset === 'custom' && systemSettings?.logoUrl ? (
              <div className="shrink-0 flex items-center justify-center transition-all duration-300">
                <img 
                  src={systemSettings.logoUrl} 
                  className="h-8 w-auto max-w-[90px] object-contain rounded" 
                  referrerPolicy="no-referrer" 
                  alt="Logo" 
                />
              </div>
            ) : (
              <div 
                className="p-1.5 rounded text-white shadow-sm shrink-0 flex items-center justify-center transition-all duration-300"
                style={{ backgroundColor: systemSettings?.themeColor || '#0284c7' }}
              >
                {systemSettings?.logoPreset === 'shield' ? (
                  <ShieldCheck className="w-4 h-4" />
                ) : systemSettings?.logoPreset === 'cross' ? (
                  <Heart className="w-4 h-4 fill-white" />
                ) : systemSettings?.logoPreset === 'custom' ? (
                  <Award className="w-4 h-4" />
                ) : (
                  <Hospital className="w-4 h-4" />
                )}
              </div>
            )}
            <div className="min-w-0">
              <h1 className={`text-xs font-bold tracking-tight flex items-center gap-1.5 leading-none ${titleClass}`}>
                <span className="truncate max-w-[165px]">
                  {systemSettings?.systemTitle || 'Giao Ban Khoa Cận Lâm Sàng'}
                </span>
              </h1>
            </div>
          </div>

          {/* Desktop Enterprise Breadcrumb & Context Trail */}
          <div className="hidden md:flex items-center gap-2 min-w-0">
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs min-w-0">
              <span className={`font-semibold truncate ${subtitleClass}`}>
                {systemSettings?.systemTitle || 'Giao Ban Khoa Cận Lâm Sàng'}
              </span>
              {breadcrumb && (
                <>
                  <ChevronRight className={`w-3.5 h-3.5 shrink-0 ${subtitleClass} opacity-60`} />
                  <span className={`font-medium truncate ${subtitleClass}`}>
                    {breadcrumb.group}
                  </span>
                  <ChevronRight className={`w-3.5 h-3.5 shrink-0 ${subtitleClass} opacity-60`} />
                  <span className={`font-bold truncate ${titleClass}`}>
                    {breadcrumb.page}
                  </span>
                </>
              )}
            </nav>
            <span className={`hidden lg:inline-block shrink-0 text-[10px] px-2 py-0.5 rounded-md font-bold uppercase tracking-wider ${badgeClass}`}>
              HMS Chính Quy
            </span>
          </div>

          {/* Controls */}
          <div className="flex items-center space-x-1.5 sm:space-x-2.5 shrink-0">
            {/* Google Connection Status Indicator */}
            <div 
              className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center border cursor-help select-none transition-all duration-200 relative shrink-0 ${
                isGoogleConnected 
                  ? 'bg-emerald-50 border-emerald-200 dark:bg-emerald-950/60 dark:border-emerald-800'
                  : 'bg-slate-100 border-slate-200 dark:bg-slate-900/60 dark:border-slate-800'
              }`}
              title={isGoogleConnected ? "Google: Đã kết nối để đồng bộ Google Sheets" : "Google: Chưa kết nối"}
            >
              <div className="w-3.5 h-3.5 sm:w-4 sm:h-4 flex items-center justify-center shrink-0">
                <svg viewBox="0 0 48 48" className="w-full h-full">
                  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
                  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
                  <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
                  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
                </svg>
              </div>
              <span className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border border-white dark:border-slate-900 ${
                isGoogleConnected ? 'bg-emerald-500' : 'bg-slate-400'
              }`} />
            </div>

            {/* Syncing State Indicator (Desktop) */}
            <button 
              onClick={onRefresh}
              className={`hidden md:flex p-1 px-2 rounded-md transition duration-150 items-center gap-1 text-[11px] border cursor-pointer ${btnBgClass}`}
              title="Cập nhật dữ liệu từ máy chủ (Hỗ trợ Thời gian thực)"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} style={{ color: systemSettings?.themeColor || '#4f46e5' }} />
              <span>Đồng bộ</span>
            </button>

            {/* Notification Settings Toggle (Desktop) */}
            <button
              onClick={onOpenSettings}
              className={`hidden md:flex p-1.5 rounded-md focus:outline-none transition relative border cursor-pointer ${btnBgClass}`}
              title="Cài đặt thông báo đẩy"
            >
              <Settings className="w-4 h-4" />
            </button>

            {/* Notification Center */}
            <div className="relative" ref={notificationRef}>
              <button
                onClick={() => {
                  setShowNotifications(!showNotifications);
                  setShowMobileMenu(false);
                }}
                className={`p-1.5 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-md focus:outline-none transition relative border cursor-pointer ${btnBgClass}`}
              >
                <span className="sr-only">Xem thông báo</span>
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className={`absolute top-1.5 right-1.5 block h-2 w-2 rounded-full bg-rose-500 animate-pulse ring-1 ${isHeaderDark ? 'ring-slate-950' : 'ring-white'}`} />
                )}
              </button>

              {showNotifications && (
                <div className="origin-top-right fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 top-14 sm:top-auto sm:mt-1.5 w-auto sm:w-96 rounded-xl sm:rounded-lg shadow-xl bg-white text-slate-900 border border-slate-200 py-1 focus:outline-none z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                  <div className="px-3.5 py-2 border-b border-slate-100 flex items-center justify-between bg-slate-50 rounded-t-xl sm:rounded-t-lg">
                    <span className="font-bold text-xs text-slate-800">Thông báo ({unreadCount})</span>
                    {unreadCount > 0 && (
                      <button
                        onClick={() => {
                          onMarkAllAsRead();
                          setShowNotifications(false);
                        }}
                        className="text-[10px] text-indigo-650 hover:text-indigo-800 font-bold hover:underline"
                      >
                        Đánh dấu tất cả đã đọc
                      </button>
                    )}
                  </div>
                  <div className="max-h-[60vh] sm:max-h-72 overflow-y-auto divide-y divide-slate-100 custom-scrollbar">
                    {notifications.length === 0 ? (
                      <div className="px-4 py-6 text-center text-slate-400 text-xs">Không có thông báo mới</div>
                    ) : (
                      notifications.map(notif => (
                        <div
                          key={notif.id}
                          className={`px-3.5 py-2.5 hover:bg-slate-50 transition cursor-pointer flex items-start gap-2 ${!notif.read ? 'bg-indigo-50/30' : ''}`}
                          onClick={() => onMarkNotificationAsRead(notif.id)}
                        >
                          <div className={`w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0 ${!notif.read ? 'bg-indigo-600' : 'bg-slate-300'}`} />
                          <div className="flex-1 min-w-0">
                            <p className="text-[11px] font-bold text-slate-800">{notif.title}</p>
                            <p className="text-[11px] text-slate-600 mt-0.5 leading-normal">{notif.content}</p>
                            <span className="text-[9px] text-slate-400 mt-0.5 block">
                              {new Date(notif.timestamp).toLocaleString('vi-VN')}
                            </span>
                          </div>
                          {!notif.read && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                onMarkNotificationAsRead(notif.id);
                              }}
                              className="text-slate-400 hover:text-indigo-600 p-1 self-center"
                              title="Đánh dấu đã đọc"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Mobile Account & Quick Actions Menu Button */}
            <div className="relative md:hidden" ref={mobileMenuRef}>
              <button
                type="button"
                onClick={() => {
                  setShowMobileMenu(!showMobileMenu);
                  setShowNotifications(false);
                }}
                className={`min-h-[36px] px-2 py-1 rounded-md border flex items-center gap-1.5 text-[11px] font-bold transition cursor-pointer ${btnBgClass}`}
                aria-label="Menu tài khoản và công cụ"
              >
                <Shield className={`w-3.5 h-3.5 shrink-0 ${currentUser.role === 'admin' || currentUser.role === 'truongKhoa' ? 'text-amber-500' : 'text-indigo-500'}`} />
                <span className="max-w-[92px] truncate">
                  {currentUser.name?.trim()
                    ? currentUser.name.trim().split(' ').slice(-2).join(' ')
                    : (currentUser.departmentName || '')}
                </span>
                <ChevronDown className={`w-3 h-3 transition-transform ${showMobileMenu ? 'rotate-180' : ''}`} />
              </button>

              {showMobileMenu && (
                <div className="fixed left-3 right-3 top-14 max-h-[calc(100vh-4.5rem)] overflow-y-auto rounded-xl shadow-2xl bg-white text-slate-900 border border-slate-200 p-3 z-50 space-y-2.5 animate-in fade-in slide-in-from-top-2 duration-150">
                  {/* Profile header */}
                  <div className="flex items-center gap-2.5 p-2.5 rounded-lg bg-slate-50 border border-slate-200/80">
                    <div className="p-2 rounded-lg bg-indigo-50 border border-indigo-100 shrink-0">
                      <Shield className={`w-4 h-4 ${currentUser.role === 'admin' || currentUser.role === 'truongKhoa' ? 'text-amber-500' : 'text-indigo-600'}`} />
                    </div>
                    <div className="min-w-0 flex-1">
                      {currentUser.name?.trim() && (
                        <p className="text-xs font-black text-slate-900 truncate">{currentUser.name}</p>
                      )}
                      <p className={`${currentUser.name?.trim() ? 'text-[10px]' : 'text-xs'} font-bold text-indigo-600 truncate`}>
                        {currentUser.role === 'admin' ? 'Quản trị viên (Admin)' : currentUser.role === 'truongKhoa' ? 'Trưởng Khoa (Ban Giám Đốc)' : `Kíp trực: ${currentUser.departmentName}`}
                      </p>
                    </div>
                  </div>

                  {/* Quick Actions Grid */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onRefresh();
                        setShowMobileMenu(false);
                      }}
                      className="min-h-[44px] px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} style={{ color: systemSettings?.themeColor || '#4f46e5' }} />
                      Đồng bộ ngay
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowMobileMenu(false);
                        onOpenSettings();
                      }}
                      className="min-h-[44px] px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Settings className="w-4 h-4 text-slate-600" />
                      Thông báo đẩy
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowMobileMenu(false);
                        setIsPasswordChangeOpen(true);
                      }}
                      className="min-h-[44px] px-3 py-2 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Key className="w-4 h-4" />
                      Đổi mật khẩu
                    </button>

                    {onLogout && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowMobileMenu(false);
                          onLogout();
                        }}
                        className="min-h-[44px] px-3 py-2 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <LogOut className="w-4 h-4" />
                        Đăng xuất
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Profile Info (Desktop) */}
            <div className={`hidden md:flex items-center space-x-3 border-l pl-3 ${profileContainerBorder}`}>
              <div className="text-right">
                {currentUser.name?.trim() && (
                  <p className={`text-xs font-bold leading-none ${profileNameClass}`}>{currentUser.name}</p>
                )}
                <span className={`text-[9px] font-mono tracking-wider uppercase leading-none block ${currentUser.name?.trim() ? 'mt-1.5' : ''} ${profileRoleClass}`}>
                  {currentUser.role === 'admin' ? 'Quản trị viên (Admin)' : currentUser.role === 'truongKhoa' ? 'Trưởng Khoa (Ban Giám Đốc)' : `Kíp trực: ${currentUser.departmentName}`}
                </span>
              </div>
              <div className={`p-1.5 rounded-md border shrink-0 ${profileIconBg}`}>
                <Shield className={`w-3.5 h-3.5 ${currentUser.role === 'admin' || currentUser.role === 'truongKhoa' ? 'text-amber-400' : 'text-slate-400'}`} />
              </div>

              <button
                onClick={() => setIsPasswordChangeOpen(true)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition flex items-center gap-1 cursor-pointer select-none ${pwdBtnClass}`}
                title="Thiết lập hoặc đổi mật khẩu tài khoản"
              >
                <Key className="w-3.5 h-3.5" />
                <span>Mật khẩu</span>
              </button>

              {onLogout && (
                <button
                  onClick={onLogout}
                  className={isHeaderDark
                    ? "bg-rose-950/40 hover:bg-rose-900 border border-rose-900/45 hover:border-rose-705 text-rose-300 hover:text-white px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition flex items-center gap-1 cursor-pointer select-none"
                    : "bg-rose-50 hover:bg-rose-100 border border-rose-200 hover:border-rose-300 text-rose-700 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition flex items-center gap-1 cursor-pointer select-none"
                  }
                  title="Đăng xuất khỏi phòng trực"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Đăng xuất</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Password Setup & Update Modal Overlay */}
      {isPasswordChangeOpen && (
        <div 
          id="password-setup-modal" 
          onClick={() => {
            setIsPasswordChangeOpen(false);
            setPasswordStateError('');
            setPasswordStateSuccess('');
            setCurrentPasswordInput('');
            setNewPasswordInput('');
            setConfirmPasswordInput('');
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-3 sm:p-4 animate-fade-in text-slate-800 select-none"
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-sm p-4 sm:p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5 text-left">
                <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg border border-indigo-100">
                  <Key className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-black uppercase text-slate-900 tracking-tight">Cấu hình Mật khẩu</h3>
                  <p className="text-[10px] text-slate-400 font-extrabold leading-none mt-1">
                    Tài khoản: {currentUser.name?.trim() || currentUser.departmentName}
                  </p>
                </div>
              </div>
              <button 
                onClick={() => {
                  setIsPasswordChangeOpen(false);
                  setPasswordStateError('');
                  setPasswordStateSuccess('');
                  setCurrentPasswordInput('');
                  setNewPasswordInput('');
                  setConfirmPasswordInput('');
                }}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {passwordStateSuccess ? (
              <div className="space-y-4 py-2">
                <div className="bg-emerald-50 text-emerald-800 border border-emerald-150 p-3 rounded-xl text-[11px] font-bold leading-relaxed">
                  ✔️ {passwordStateSuccess}
                </div>
                <button
                  onClick={() => {
                    setIsPasswordChangeOpen(false);
                    setPasswordStateError('');
                    setPasswordStateSuccess('');
                    setCurrentPasswordInput('');
                    setNewPasswordInput('');
                    setConfirmPasswordInput('');
                  }}
                  className="w-full py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs rounded-lg cursor-pointer"
                >
                  Xong
                </button>
              </div>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setPasswordStateError('');
                  
                  // Validation
                  if (currentUser.password && currentPasswordInput !== currentUser.password) {
                    setPasswordStateError('Mật khẩu cũ không chính xác. Nếu quên, bạn có thể Đăng xuất và gửi Yêu cầu khôi phục tới Admin.');
                    return;
                  }
                  
                  if (!newPasswordInput) {
                    setPasswordStateError('Vui lòng cung cấp mật khẩu mới.');
                    return;
                  }

                  if (newPasswordInput !== confirmPasswordInput) {
                    setPasswordStateError('Mật khẩu mới và mật khẩu xác nhận không trùng khớp.');
                    return;
                  }

                  setIsPasswordSubmitting(true);
                  try {
                    const res = await fetch('/api/users/change-password', {
                      method: 'POST',
                      headers: {'Content-Type': 'application/json'},
                      body: JSON.stringify({ userId: currentUser.id, newPassword: newPasswordInput })
                    });
                    if (res.ok) {
                      const data = await res.json();
                      const updatedUser = data.users.find((u: User) => u.id === currentUser.id);
                      if (updatedUser) {
                        onUserChange(updatedUser);
                      }
                      setPasswordStateSuccess('Cập nhật mật khẩu cá nhân thành công!');
                    } else {
                      setPasswordStateError('Không thể lưu mật khẩu. Vui lòng liên hệ hỗ trợ kỹ thuật.');
                    }
                  } catch {
                    setPasswordStateError('Hệ thống mất kết nối. Vui lòng thử lại sau.');
                  } finally {
                    setIsPasswordSubmitting(false);
                  }
                }}
                className="space-y-3"
              >
                {currentUser.password && (
                  <div className="space-y-1 text-left">
                    <label className="text-[10px] font-black uppercase text-slate-400 block">Mật khẩu cũ của bạn:</label>
                    <input
                      type="password"
                      placeholder="Mật khẩu hiện tại..."
                      value={currentPasswordInput}
                      onChange={(e) => setCurrentPasswordInput(e.target.value)}
                      className="w-full text-xs font-mono bg-slate-50 border border-slate-250 rounded-lg px-3 py-2.5 focus:ring-1 focus:ring-indigo-500 focus:outline-none"
                      required
                    />
                  </div>
                )}

                <div className="space-y-1 text-left">
                  <label className="text-[10px] font-black uppercase text-slate-400 block">Mật khẩu mới:</label>
                  <input
                    type="password"
                    placeholder="Mật khẩu mới..."
                    value={newPasswordInput}
                    onChange={(e) => setNewPasswordInput(e.target.value)}
                    className="w-full text-xs font-mono bg-slate-50 border border-slate-250 rounded-lg px-3 py-2.5 focus:ring-1 focus:ring-indigo-500 focus:outline-none"
                    required
                  />
                </div>

                <div className="space-y-1 text-left">
                  <label className="text-[10px] font-black uppercase text-slate-400 block">Xác nhận mật khẩu mới:</label>
                  <input
                    type="password"
                    placeholder="Nhập lại mật khẩu mới..."
                    value={confirmPasswordInput}
                    onChange={(e) => setConfirmPasswordInput(e.target.value)}
                    className="w-full text-xs font-mono bg-slate-50 border border-slate-250 rounded-lg px-3 py-2.5 focus:ring-1 focus:ring-indigo-500 focus:outline-none"
                    required
                  />
                </div>

                {currentUser.password && (
                  <div className="text-right pt-1.5">
                    <button
                      type="button"
                      onClick={() => setShowRemovePasswordConfirm(true)}
                      className="text-[10px] font-extrabold text-rose-600 hover:text-rose-800 transition py-1 text-right cursor-pointer"
                    >
                      🔓 Hủy mật khẩu hiện tại (Trình tự đăng nhập trực tiếp)
                    </button>
                  </div>
                )}

                {passwordStateError && (
                  <p className="text-[10px] text-rose-600 font-extrabold leading-normal text-left">
                    ⚠️ {passwordStateError}
                  </p>
                )}

                <div className="flex gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setIsPasswordChangeOpen(false);
                      setPasswordStateError('');
                      setCurrentPasswordInput('');
                      setNewPasswordInput('');
                      setConfirmPasswordInput('');
                    }}
                    className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 font-bold text-[11px] rounded-lg transition"
                    disabled={isPasswordSubmitting}
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-[11px] rounded-lg transition shadow-2xs cursor-pointer active:scale-98 disabled:opacity-50"
                    disabled={isPasswordSubmitting}
                  >
                    {isPasswordSubmitting ? 'Đang lưu...' : 'Xác nhận'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {showRemovePasswordConfirm && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-white rounded-xl max-w-sm w-full p-5 shadow-xl border border-slate-200 space-y-4 animate-scale-up text-slate-800">
            <div className="flex items-center gap-3">
              <span className="p-2.5 rounded-full bg-amber-50 text-amber-600 shrink-0">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </span>
              <h4 className="font-extrabold text-slate-900 text-sm">Xác nhận hủy mật khẩu</h4>
            </div>
            <p className="text-xs text-slate-650 leading-relaxed font-semibold">
              Bạn có chắc muốn hủy bỏ/xóa bảo mật mật khẩu của tài khoản này? Sau khi gỡ, bạn có thể tự động vào hệ thống trực tiếp mà không cần mật khẩu.
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowRemovePasswordConfirm(false)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 text-slate-600 bg-white text-xs font-bold transition hover:bg-slate-50 cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={async () => {
                  setShowRemovePasswordConfirm(false);
                  setIsPasswordSubmitting(true);
                  try {
                    const res = await fetch('/api/users/change-password', {
                      method: 'POST',
                      headers: {'Content-Type': 'application/json'},
                      body: JSON.stringify({ userId: currentUser.id, newPassword: '' })
                    });
                    if (res.ok) {
                      const data = await res.json();
                      const updatedUser = data.users.find((u: User) => u.id === currentUser.id);
                      if (updatedUser) {
                        onUserChange(updatedUser);
                      }
                      setPasswordStateSuccess('Đã gỡ bỏ mật khẩu cá nhân thành công. Tài khoản sẽ tự động đăng nhập từ nay về sau!');
                    }
                  } catch {
                    setPasswordStateError('Không thể gỡ mật khẩu.');
                  } finally {
                    setIsPasswordSubmitting(false);
                  }
                }}
                className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-bold transition hover:bg-indigo-700 cursor-pointer"
              >
                Đồng ý
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
