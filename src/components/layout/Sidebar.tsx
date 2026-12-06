import React, { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  Boxes,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileText,
  FolderTree,
  LayoutDashboard,
  Package,
  Settings,
  ShoppingBag,
  ShoppingCart,
  Truck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { Permission } from '../../types/rbac';
import { cn } from '../../utils/format';
import { NexStockLogo } from '../brand/NexStockLogo';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  permission: Permission;
}

interface NavGroup {
  id: string;
  title: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    id: 'overview',
    title: 'Overview',
    items: [
      {
        label: 'Dashboard',
        to: '/',
        icon: LayoutDashboard,
        permission: 'dashboard:view',
      },
    ],
  },
  {
    id: 'catalog',
    title: 'Inventory & Catalog',
    items: [
      {
        label: 'Inventory',
        to: '/inventory',
        icon: Boxes,
        permission: 'inventory:view',
      },
      {
        label: 'Products',
        to: '/products',
        icon: Package,
        permission: 'products:view',
      },
      {
        label: 'Categories',
        to: '/categories',
        icon: FolderTree,
        permission: 'categories:view',
      },
      {
        label: 'Stock Movements',
        to: '/stock-movements',
        icon: ArrowLeftRight,
        permission: 'inventory:view',
      },
    ],
  },
  {
    id: 'operations',
    title: 'Procurement & Sales',
    items: [
      {
        label: 'Purchases',
        to: '/purchases',
        icon: ShoppingBag,
        permission: 'purchases:view',
      },
      {
        label: 'Suppliers',
        to: '/suppliers',
        icon: Truck,
        permission: 'suppliers:view',
      },
      {
        label: 'Sales',
        to: '/sales',
        icon: ShoppingCart,
        permission: 'sales:view',
      },
      {
        label: 'Customers',
        to: '/customers',
        icon: Users,
        permission: 'customers:view',
      },
      {
        label: 'Invoices',
        to: '/invoices',
        icon: FileText,
        permission: 'invoices:view',
      },
    ],
  },
  {
    id: 'admin',
    title: 'Administration',
    items: [
      {
        label: 'Employees',
        to: '/employees',
        icon: UserCheck,
        permission: 'employees:view',
      },
      {
        label: 'Reports',
        to: '/reports',
        icon: BarChart3,
        permission: 'reports:view',
      },
      {
        label: 'Notifications',
        to: '/notifications',
        icon: Bell,
        permission: 'notifications:view',
      },
      {
        label: 'Settings',
        to: '/settings',
        icon: Settings,
        permission: 'settings:profile',
      },
    ],
  },
];

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const { hasPermission } = useAuth();
  const location = useLocation();
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    overview: true,
    catalog: true,
    operations: true,
    admin: true,
  });

  const toggleGroup = (id: string) => {
    setExpandedGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const renderNavContent = (isMobileDrawer: boolean) => {
    const isCompact = !isMobileDrawer && collapsed;

    return (
      <div className="flex flex-col h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
        <div
          className={cn(
            'h-16 px-4 border-b border-slate-200 dark:border-slate-800 flex items-center shrink-0',
            isCompact ? 'justify-center' : 'justify-between'
          )}
        >
          <NavLink to="/" onClick={isMobileDrawer ? onCloseMobile : undefined}>
            <NexStockLogo collapsed={isCompact} />
          </NavLink>

          {isMobileDrawer ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="p-2 rounded-md text-slate-500 hover:text-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className={cn(
                'p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors',
                isCompact && 'hidden'
              )}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}
        </div>

        {isCompact && (
          <div className="px-3 pt-3 flex justify-center">
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
              className="p-2 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        <nav
          aria-label="Primary navigation"
          className="flex-1 overflow-y-auto px-3 py-4 space-y-5"
        >
          {NAV_GROUPS.map((group) => {
            const visibleItems = group.items.filter((item) =>
              hasPermission(item.permission)
            );
            if (visibleItems.length === 0) return null;

            const isGroupExpanded = isCompact || expandedGroups[group.id];

            return (
              <div key={group.id}>
                {!isCompact && group.id !== 'overview' && (
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.id)}
                    className="w-full px-2.5 mb-1.5 flex items-center justify-between text-[11px] font-semibold text-slate-400 dark:text-slate-500 tracking-wide hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
                  >
                    <span>{group.title}</span>
                    <ChevronDown
                      className={cn(
                        'w-3.5 h-3.5 transition-transform duration-150',
                        !isGroupExpanded && '-rotate-90'
                      )}
                    />
                  </button>
                )}

                {isGroupExpanded && (
                  <ul className="space-y-0.5">
                    {visibleItems.map((item) => {
                      const Icon = item.icon;
                      const isActive =
                        item.to === '/'
                          ? location.pathname === '/'
                          : location.pathname.startsWith(item.to);

                      return (
                        <li key={item.to}>
                          <NavLink
                            to={item.to}
                            onClick={isMobileDrawer ? onCloseMobile : undefined}
                            title={isCompact ? item.label : undefined}
                            className={cn(
                              'flex items-center gap-3 h-9 px-2.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap',
                              isCompact && 'justify-center px-0',
                              isActive
                                ? 'bg-[#14213D] text-white dark:bg-[#2563EB]'
                                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                            )}
                          >
                            <Icon
                              className={cn(
                                'w-4 h-4 shrink-0',
                                isActive
                                  ? 'text-white'
                                  : 'text-slate-400 dark:text-slate-400'
                              )}
                            />
                            {!isCompact && (
                              <span className="truncate">{item.label}</span>
                            )}
                          </NavLink>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })}
        </nav>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={cn(
          'hidden lg:block shrink-0 transition-[width] duration-200 ease-out h-screen sticky top-0 z-30',
          collapsed ? 'w-[72px]' : 'w-[256px]'
        )}
      >
        {renderNavContent(false)}
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[272px] max-w-[85vw] h-full">
            {renderNavContent(true)}
          </aside>
        </div>
      )}
    </>
  );
}
