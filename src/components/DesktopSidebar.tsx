import React from 'react';
import {
  ClipboardList,
  BarChart3,
  CalendarCheck2,
  Briefcase,
  Search,
  Sliders,
  Hospital,
  ShieldCheck,
  Heart,
  Award,
  PanelLeftClose,
  PanelLeftOpen,
  Shield
} from 'lucide-react';
import { SystemSettings, User } from '../types';

export type MainTabId = 'report' | 'dashboard' | 'meetings' | 'work-reports' | 'search' | 'personnel';

interface DesktopSidebarProps {
  activeTab: MainTabId;
  onSelectTab: (tab: MainTabId) => void;
  currentUser: User;
  systemSettings?: SystemSettings;
  collapsed: boolean;
  onToggleCollapse: () => void;
}

interface NavGroup {
  label: string;
  items: {
    id: MainTabId;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    adminOnly?: boolean;
  }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Nghiệp vụ chuyên môn',
    items: [
      {
        id: 'report',
        label: 'Kê khai & Phê duyệt',
        shortLabel: 'Số liệu',
        icon: ClipboardList
      },
      {
        id: 'dashboard',
        label: 'Thống kê & Chỉ số',
        shortLabel: 'Thống kê',
        icon: BarChart3
      }
    ]
  },
  {
    label: 'Điều hành & Hội ý',
    items: [
      {
        id: 'meetings',
        label: 'Hội họp & Biên bản',
        shortLabel: 'Hội họp',
        icon: CalendarCheck2
      },
      {
        id: 'work-reports',
        label: 'Báo cáo & Chỉ đạo',
        shortLabel: 'Công việc',
        icon: Briefcase
      }
    ]
  },
  {
    label: 'Tra cứu & Quản trị',
    items: [
      {
        id: 'search',
        label: 'Tìm kiếm nâng cao',
        shortLabel: 'Tra cứu',
        icon: Search
      },
      {
        id: 'personnel',
        label: 'Quản trị hệ thống',
        shortLabel: 'Quản trị',
        icon: Sliders,
        adminOnly: true
      }
    ]
  }
];

export default function DesktopSidebar({
  activeTab,
  onSelectTab,
  currentUser,
  systemSettings,
  collapsed,
  onToggleCollapse
}: DesktopSidebarProps) {
  const bgStyle = systemSettings?.bgStyle || 'default';
  const isDark = bgStyle === 'cyberpunk' || bgStyle === 'dark-slate';
  const accentColor = systemSettings?.themeColor || '#0284c7';

  const containerSurface = isDark
    ? bgStyle === 'cyberpunk'
      ? 'bg-[#090b12] border-rose-500/15 text-slate-200'
      : 'bg-[#070b13] border-slate-800 text-slate-200'
    : bgStyle === 'elegant'
    ? 'bg-[#fcfaf6] border-amber-900/10 text-slate-800'
    : bgStyle === 'clean-mint'
    ? 'bg-[#f1faf6] border-emerald-900/10 text-slate-800'
    : bgStyle === 'warm-wood'
    ? 'bg-[#fdf8f0] border-amber-900/10 text-slate-800'
    : bgStyle === 'modern-blue'
    ? 'bg-[#f4f8fc] border-blue-200/80 text-slate-800'
    : 'bg-white border-slate-200 text-slate-800';

  const mutedText = isDark ? 'text-slate-400' : 'text-slate-400';
  const dividerBorder = isDark ? 'border-slate-800/80' : 'border-slate-200/80';
  const itemHover = isDark
    ? 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
    : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900';

  const roleLabel =
    currentUser.role === 'admin'
      ? 'Quản trị viên (Admin)'
      : currentUser.role === 'truongKhoa'
      ? 'Trưởng Khoa'
      : currentUser.departmentName || 'Nhân sự trực';

  return (
    <aside
      aria-label="Điều hướng chính máy tính"
      className={`hidden md:flex flex-col shrink-0 sticky top-0 h-screen md:h-full z-40 border-r transition-all duration-200 select-none ${containerSurface} ${
        collapsed ? 'w-[72px]' : 'w-[252px]'
      }`}
    >
      {/* Top accent line matching header */}
      <div className="h-[3px] w-full shrink-0" style={{ backgroundColor: accentColor }} />

      {/* Brand Header Block */}
      <div className={`flex items-center ${collapsed ? 'justify-center px-2' : 'justify-between px-4'} h-14 border-b ${dividerBorder} shrink-0`}>
        {!collapsed && (
          <div className="flex items-center gap-2.5 min-w-0">
            {systemSettings?.logoPreset === 'custom' && systemSettings?.logoUrl ? (
              <img
                src={systemSettings.logoUrl}
                alt="Logo"
                referrerPolicy="no-referrer"
                className="h-8 w-8 object-contain rounded-lg shrink-0"
              />
            ) : (
              <div
                className="w-8 h-8 rounded-lg text-white flex items-center justify-center shadow-xs shrink-0"
                style={{ backgroundColor: accentColor }}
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
              <p className={`text-[13px] font-extrabold tracking-tight truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                Khoa Cận Lâm Sàng
              </p>
              <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider truncate">
                HMS • Giao ban Y khoa
              </p>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onToggleCollapse}
          title={collapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
          className={`p-1.5 rounded-lg border transition cursor-pointer ${
            isDark
              ? 'border-slate-800 bg-slate-900/60 text-slate-400 hover:text-white hover:bg-slate-800'
              : 'border-slate-200 bg-slate-50 text-slate-500 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
        </button>
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 overflow-y-auto custom-scrollbar px-2.5 py-4 space-y-5">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter(
            (item) => !item.adminOnly || currentUser.role === 'admin'
          );
          if (visibleItems.length === 0) return null;

          return (
            <div key={group.label} className="space-y-1">
              {!collapsed ? (
                <div className={`px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider ${mutedText}`}>
                  {group.label}
                </div>
              ) : (
                <div className={`mx-2 my-1.5 border-t ${dividerBorder}`} />
              )}

              {visibleItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectTab(item.id)}
                    title={collapsed ? item.label : undefined}
                    className={`group relative w-full flex items-center ${
                      collapsed ? 'justify-center px-0 py-2.5' : 'gap-2.5 px-3 py-2.5'
                    } rounded-xl text-[13px] transition-all duration-150 cursor-pointer ${
                      isActive
                        ? 'font-bold shadow-xs'
                        : `font-semibold ${itemHover}`
                    }`}
                    style={
                      isActive
                        ? {
                            backgroundColor: isDark ? `${accentColor}26` : `${accentColor}14`,
                            color: isDark ? '#ffffff' : accentColor
                          }
                        : undefined
                    }
                  >
                    {isActive && (
                      <span
                        className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full"
                        style={{ backgroundColor: accentColor }}
                      />
                    )}
                    <Icon
                      className={`w-[18px] h-[18px] shrink-0 transition-transform duration-150 ${
                        isActive ? 'scale-105' : 'opacity-80 group-hover:opacity-100'
                      }`}
                    />
                    {!collapsed && (
                      <span className="truncate text-left flex-1">{item.label}</span>
                    )}
                  </button>
                );
              })}
            </div>
          );
        })}
      </nav>

      {/* Bottom Department / User Shift Card */}
      <div className={`p-3 border-t ${dividerBorder} shrink-0`}>
        <div
          className={`rounded-xl border ${
            isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-slate-50/90 border-slate-200/80'
          } ${collapsed ? 'p-2 flex justify-center' : 'p-2.5 flex items-center gap-2.5'}`}
          title={collapsed ? `${currentUser.name || currentUser.departmentName} — ${roleLabel}` : undefined}
        >
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border"
            style={{
              backgroundColor: `${accentColor}15`,
              borderColor: `${accentColor}30`,
              color: accentColor
            }}
          >
            <Shield className="w-4 h-4" />
          </div>
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <p className={`text-xs font-bold truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {currentUser.name?.trim() || currentUser.departmentName}
              </p>
              <p className="text-[10.5px] font-medium text-slate-500 truncate">
                {roleLabel}
              </p>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
