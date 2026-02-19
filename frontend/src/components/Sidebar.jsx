import React, { useMemo, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useSidebar } from '../context/SidebarContext';
import { useTranslation } from 'react-i18next';
import { Button } from './ui/button';
import { Sidebar as ProSidebar, Menu, MenuItem } from 'react-pro-sidebar';
import {
  LayoutDashboard,
  Calendar,
  Clock,
  CheckSquare,
  Users,
  LogOut,
  Settings,
  Map,
  Package,
  Layers,
  Flag,
  ChevronLeft,
  ChevronRight,
  Menu as MenuIcon
} from 'lucide-react';
import LanguageSwitcher from './LanguageSwitcher';
import { userAPI } from '../services/api';

const hexToRgba = (hex, alpha) => {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

const Sidebar = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout, updateUser } = useAuth();
  const { isDarkMode } = useTheme();
  const { isMobileMenuOpen, toggleMobileMenu, closeMobileMenu } = useSidebar();
  const { t } = useTranslation();

  const [collapsed, setCollapsed] = useState(false);
  const [broken, setBroken] = useState(false);

  const theme = isDarkMode
    ? {
        sidebar: { backgroundColor: '#2a171b', color: '#f1dede' },
        menu: {
          menuContent: '#241317',
          icon: '#f1dede',
          hover: { backgroundColor: '#693039', color: '#ffffff' },
          active: { backgroundColor: '#481619', color: '#ffffff' }
        },
        footerButton: 'border-white/25 text-white hover:bg-white/10 hover:text-white'
      }
    : {
        sidebar: { backgroundColor: '#2a171b', color: '#f6e6e6' },
        menu: {
          menuContent: '#241317',
          icon: '#f6e6e6',
          hover: { backgroundColor: '#693039', color: '#ffffff' },
          active: { backgroundColor: '#481619', color: '#ffffff' }
        },
        footerButton: 'border-white/25 text-white hover:bg-white/10 hover:text-white'
      };

  const menuItems = useMemo(
    () => [
      { icon: LayoutDashboard, label: t('navigation.dashboard'), path: '/dashboard' },
      { icon: Calendar, label: t('navigation.schedule'), path: '/schedule' },
      { icon: Clock, label: t('navigation.timeTracking'), path: '/time-tracking' },
      { icon: CheckSquare, label: t('navigation.tasks'), path: '/task-v2' },
      { icon: Layers, label: 'Scenario', path: '/scenario' },
      { icon: Map, label: 'City Editor', path: '/city-editor' },
      { icon: Package, label: 'Asset Library', path: '/asset-library' },
      { icon: Users, label: t('navigation.team'), path: '/team' }
    ],
    [t]
  );

  const handleNavigation = (path) => {
    closeMobileMenu();
    navigate(path);
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const handleToggleRedFlag = async () => {
    if (!user?.id) return;

    try {
      if (user.redFlag) {
        const updated = await userAPI.updateRedFlag(user.id, false, '', null);
        updateUser({
          redFlag: updated.redFlag ?? false,
          redFlagNote: updated.redFlagNote ?? '',
          redFlagRaisedAt: updated.redFlagRaisedAt ?? null
        });
        return;
      }

      const note = window.prompt('What is blocking your work? (optional)') || '';
      const raisedAt = new Date().toISOString();
      const updated = await userAPI.updateRedFlag(user.id, true, note.trim(), raisedAt);
      updateUser({
        redFlag: updated.redFlag ?? true,
        redFlagNote: updated.redFlagNote ?? note.trim(),
        redFlagRaisedAt: updated.redFlagRaisedAt ?? raisedAt
      });
    } catch (error) {
      console.error('Failed to update red flag:', error);
    }
  };

  const menuItemStyles = {
    root: { fontSize: '14px', fontWeight: 500 },
    icon: { color: theme.menu.icon },
    button: ({ active }) => ({
      borderRadius: '12px',
      margin: '2px 8px',
      color: active ? theme.menu.active.color : theme.sidebar.color,
      backgroundColor: active ? theme.menu.active.backgroundColor : 'transparent',
      '&:hover': {
        backgroundColor: active ? theme.menu.active.backgroundColor : theme.menu.hover.backgroundColor,
        color: active ? theme.menu.active.color : theme.menu.hover.color
      }
    }),
    label: ({ open }) => ({ fontWeight: open ? 600 : 500 }),
    subMenuContent: () => ({ backgroundColor: theme.menu.menuContent })
  };

  return (
    <>
      <button
        onClick={toggleMobileMenu}
        className={`lg:hidden fixed top-4 left-4 z-[70] bg-[#2a171b] text-white p-3 rounded-xl shadow-lg transition-opacity duration-200 ${
          isMobileMenuOpen ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
        aria-label="Open menu"
      >
        <MenuIcon className="w-6 h-6" />
      </button>

      <div className="relative">
        <ProSidebar
          collapsed={collapsed}
          toggled={isMobileMenuOpen}
          onBackdropClick={closeMobileMenu}
          onBreakPoint={setBroken}
          breakPoint="lg"
          backgroundColor={hexToRgba(theme.sidebar.backgroundColor, 1)}
          rootStyles={{
            color: theme.sidebar.color,
            borderRight: '1px solid rgba(255,255,255,0.08)',
            height: '100vh',
            position: 'sticky',
            top: 0,
            zIndex: 50
          }}
        >
          <div className="flex flex-col h-full">
            <div className="h-16 min-h-16 flex items-center px-5 border-b border-white/10 mt-2">
              <div className="w-[35px] h-[35px] min-w-[35px] rounded-lg bg-[#481619] text-white text-sm font-bold flex items-center justify-center mr-3">
                TP
              </div>
              {!collapsed && (
                <div className="overflow-hidden">
                  <div className="text-white text-[26px] leading-none font-bold tracking-normal">TimePavilion</div>
                  <div className="text-xs text-slate-300 mt-0.5">{user?.role === 'admin' ? 'Admin' : 'Employee'}</div>
                </div>
              )}
            </div>

            <div className="flex-1 mt-4 mb-6 overflow-y-auto">
              <div className="px-6 mb-2">
                <div className="text-xs font-semibold tracking-[0.2em] uppercase" style={{ opacity: collapsed ? 0 : 0.7 }}>
                  General
                </div>
              </div>

              <Menu menuItemStyles={menuItemStyles}>
                {menuItems.map((item) => {
                  const isActive = location.pathname === item.path;
                  return (
                    <MenuItem
                      key={item.path}
                      icon={<item.icon size={22} />}
                      active={isActive}
                      onClick={() => handleNavigation(item.path)}
                    >
                      {item.label}
                    </MenuItem>
                  );
                })}
              </Menu>

              <div className="px-6 mb-2 mt-6">
                <div className="text-xs font-semibold tracking-[0.2em] uppercase" style={{ opacity: collapsed ? 0 : 0.7 }}>
                  Extra
                </div>
              </div>

              <Menu menuItemStyles={menuItemStyles}>
                <MenuItem
                  icon={<Settings size={22} />}
                  active={location.pathname === '/settings'}
                  onClick={() => handleNavigation('/settings')}
                >
                  {t('navigation.settings')}
                </MenuItem>
                <MenuItem
                  icon={<Flag size={22} />}
                  active={Boolean(user?.redFlag)}
                  onClick={handleToggleRedFlag}
                >
                  {user?.redFlag ? 'Red Flag Active' : 'Red Flag'}
                </MenuItem>
              </Menu>
            </div>

            <div className="p-4 border-t border-white/10">
              {!collapsed && (
                <div className="mb-4 p-4 rounded-xl border border-white/20 bg-white/10">
                  <div className="flex items-center gap-3">
                    <div className="relative">
                      <img src={user?.avatar} alt={user?.name} className="w-10 h-10 rounded-full" />
                      <div className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-white ${user?.isActive ? 'bg-green-500' : 'bg-red-500'}`} />
                    </div>
                    <div className="flex-1">
                      <p className="font-semibold text-sm text-white">{user?.name}</p>
                      <p className="text-xs text-slate-300">{user?.department}</p>
                      {user?.redFlag && (
                        <p className="mt-1 text-[11px] font-semibold text-[#ffcaca]">
                          Red Flag Raised
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {!collapsed && <div className="mb-2"><LanguageSwitcher /></div>}

              <Button
                variant={user?.redFlag ? 'destructive' : 'outline'}
                className={`w-full justify-start gap-2 mb-2 ${!user?.redFlag ? theme.footerButton : ''}`}
                onClick={handleToggleRedFlag}
              >
                <Flag className="w-4 h-4" />
                {!collapsed && (user?.redFlag ? 'Unraise Red Flag' : 'Raise Red Flag')}
              </Button>

              <Button
                variant="destructive"
                className="w-full justify-start gap-2"
                onClick={handleLogout}
              >
                <LogOut className="w-4 h-4" />
                {!collapsed && t('navigation.logout')}
              </Button>
            </div>
          </div>
        </ProSidebar>

        {!broken && (
          <button
            type="button"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={() => setCollapsed((v) => !v)}
            className="hidden lg:flex absolute -right-4 top-24 z-[60] w-9 h-9 rounded-full items-center justify-center bg-[#481619] text-white shadow-lg border border-black/10"
          >
            {collapsed ? <ChevronRight className="w-5 h-5" /> : <ChevronLeft className="w-5 h-5" />}
          </button>
        )}
      </div>
    </>
  );
};

export default Sidebar;
