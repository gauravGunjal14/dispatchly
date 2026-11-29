'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { apiClient } from '@/lib/api';
import {
  BarChart3,
  Compass,
  ClipboardList,
  AlertTriangle,
  UserCheck,
  Users,
  CreditCard,
  Wrench,
  Settings,
  FileText,
  Menu,
  X,
} from 'lucide-react';

export default function AdminLayout({ children }) {
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [counts, setCounts] = useState({ openDisputes: 0, pendingVerifications: 0 });

  useEffect(() => {
    apiClient('/admin/operations/panel')
      .then((res) => {
        if (res.success && res.data?.queues) {
          setCounts({
            openDisputes: res.data.queues.openDisputes || 0,
            pendingVerifications: res.data.queues.pendingVerifications || 0,
          });
        }
      })
      .catch(() => {});
  }, [pathname]);

  const navGroups = [
    {
      label: 'Operations',
      items: [
        { href: '/admin/dashboard', label: 'Dashboard', icon: BarChart3 },
        { href: '/admin/dispatch', label: 'Dispatch', icon: Compass },
        { href: '/admin/bookings', label: 'Bookings', icon: ClipboardList },
        {
          href: '/admin/disputes',
          label: 'Disputes',
          icon: AlertTriangle,
          count: counts.openDisputes,
        },
      ],
    },
    {
      label: 'People',
      items: [
        {
          href: '/admin/technicians',
          label: 'Technicians',
          icon: UserCheck,
          count: counts.pendingVerifications,
        },
        { href: '/admin/users', label: 'Users', icon: Users },
      ],
    },
    {
      label: 'Money',
      items: [{ href: '/admin/payments', label: 'Payments and fees', icon: CreditCard }],
    },
    {
      label: 'System',
      items: [
        { href: '/admin/services', label: 'Services', icon: Wrench },
        { href: '/admin/settings', label: 'Settings', icon: Settings },
        { href: '/admin/audit-logs', label: 'Audit log', icon: FileText },
      ],
    },
  ];

  const renderNav = () => (
    <nav aria-label="Admin navigation" className="p-4 space-y-6">
      {navGroups.map((group) => (
        <div key={group.label} className="space-y-1">
          <div className="px-3 text-xs font-semibold text-ink/60">{group.label}</div>
          <div className="space-y-0.5">
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setSidebarOpen(false)}
                  className={`flex items-center justify-between px-3 py-2 rounded-control text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 ${
                    isActive
                      ? 'bg-ink text-white font-semibold'
                      : 'text-ink/80 hover:text-ink hover:bg-concrete'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 flex-shrink-0" strokeWidth={1.75} />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.count > 0 && (
                    <span
                      className={`ml-2 px-1.5 py-0.5 text-xs font-semibold rounded-control tabular-nums ${
                        isActive ? 'bg-amber text-ink' : 'bg-status-warning-tint text-ink border border-amber'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen bg-concrete/40 text-ink flex flex-col lg:flex-row">
      {/* Mobile / Tablet Top Bar */}
      <div className="lg:hidden bg-white border-b border-line px-4 py-3 flex items-center justify-between">
        <span className="text-sm font-bold text-ink">Operations console</span>
        <button
          type="button"
          onClick={() => setSidebarOpen(true)}
          aria-label="Open admin menu"
          className="p-2 rounded-control border border-line bg-white hover:bg-concrete text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
        >
          <Menu className="w-4 h-4" />
        </button>
      </div>

      {/* Desktop Left Sidebar (240px) */}
      <aside className="hidden lg:block w-60 flex-shrink-0 bg-white border-r border-line">
        <div className="px-5 py-4 border-b border-line">
          <div className="text-sm font-bold text-ink">Operations console</div>
          <div className="text-xs text-ink/60">Dispatch & governance</div>
        </div>
        {renderNav()}
      </aside>

      {/* Mobile Collapsible Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-ink/40" onClick={() => setSidebarOpen(false)} />
          <aside className="relative w-60 max-w-[80vw] bg-white border-r border-line h-full overflow-y-auto shadow-lg z-10">
            <div className="px-4 py-3.5 border-b border-line flex items-center justify-between">
              <span className="text-sm font-bold text-ink">Operations console</span>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                aria-label="Close admin menu"
                className="p-1.5 rounded-control text-ink/70 hover:bg-concrete"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderNav()}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-[1400px]">
        {children}
      </main>
    </div>
  );
}
