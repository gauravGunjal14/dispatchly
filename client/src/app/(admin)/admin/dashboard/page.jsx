'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Legend,
} from 'recharts';
import { apiClient, getApiBaseUrl } from '@/lib/api';
import { getSocket } from '@/lib/socket';
import { formatMoney } from '@/lib/format';
import {
  Button,
  Panel,
  StatCard,
  Select,
  DropdownMenu,
  Skeleton,
  ErrorState,
} from '@/components/ui';
import { Download, RefreshCw, ArrowRight, AlertTriangle, Clock, UserCheck, Compass } from 'lucide-react';

export default function AdminDashboardExecutive() {
  const [dateRangePreset, setDateRangePreset] = useState('30d');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [kpiData, setKpiData] = useState(null);
  const [timeseriesData, setTimeseriesData] = useState(null);
  const [operationsPanel, setOperationsPanel] = useState(null);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);

  const getDateRange = (preset) => {
    const to = new Date();
    let from;
    if (preset === 'today') {
      from = new Date();
      from.setHours(0, 0, 0, 0);
    } else if (preset === '7d') {
      from = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    } else if (preset === '90d') {
      from = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
    } else {
      from = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    }
    return { from: from.toISOString(), to: to.toISOString() };
  };

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      setError('');
      const { from, to } = getDateRange(dateRangePreset);
      const params = new URLSearchParams({ from, to, category: categoryFilter });

      const [kpiRes, tsRes, opsRes] = await Promise.all([
        apiClient(`/admin/kpis?${params.toString()}`),
        apiClient(`/admin/kpis/timeseries?${params.toString()}`),
        apiClient('/admin/operations/panel'),
      ]);

      if (kpiRes.success) setKpiData(kpiRes.data);
      if (tsRes.success) setTimeseriesData(tsRes.data);
      if (opsRes.success) setOperationsPanel(opsRes.data);
    } catch (err) {
      setError(err.message || 'Failed to load dashboard metrics');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, [dateRangePreset, categoryFilter]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;
    socket.emit('join:room', 'admin:dispatch');
    const refreshOps = () => {
      apiClient('/admin/operations/panel').then((res) => {
        if (res?.success) setOperationsPanel(res.data);
      });
    };
    socket.on('admin:dispatch:update', refreshOps);
    socket.on('booking:status', refreshOps);
    socket.on('sla:alert', refreshOps);
    return () => {
      socket.off('admin:dispatch:update', refreshOps);
      socket.off('booking:status', refreshOps);
      socket.off('sla:alert', refreshOps);
    };
  }, []);

  const handleDownloadCsv = async (reportType) => {
    try {
      setExporting(true);
      const token = localStorage.getItem('dispatchly_access_token');
      const { from, to } = getDateRange(dateRangePreset);
      const url = `${getApiBaseUrl()}/admin/reports/${reportType}?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
      const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) throw new Error('CSV export failed');
      const blob = await res.blob();
      const downloadUrl = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = `dispatchly_${reportType}_${dateRangePreset}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(downloadUrl);
    } catch (err) {
      setError(err.message || 'CSV export failed');
    } finally {
      setExporting(false);
    }
  };

  const cur = kpiData?.current || {};
  const chartSeries = timeseriesData?.series || [];
  const queues = operationsPanel?.queues || {};
  const activeStates = operationsPanel?.activeByState || {};

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-headline font-bold text-2xl sm:text-3xl text-ink">
            Operations dashboard
          </h1>
          <p className="text-sm text-ink/70 mt-0.5">
            Live dispatch volume, arrival SLA compliance, and operational queues.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="w-36">
            <Select
              aria-label="Date range"
              value={dateRangePreset}
              onChange={(e) => setDateRangePreset(e.target.value)}
              options={[
                { value: 'today', label: 'Today' },
                { value: '7d', label: 'Last 7 days' },
                { value: '30d', label: 'Last 30 days' },
                { value: '90d', label: 'Last 90 days' },
              ]}
            />
          </div>
          <div className="w-40">
            <Select
              aria-label="Service category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              options={[
                { value: 'ALL', label: 'All categories' },
                { value: 'plumbing', label: 'Plumbing' },
                { value: 'hvac', label: 'AC and HVAC' },
                { value: 'delivery', label: 'Urgent delivery' },
              ]}
            />
          </div>
          <Button variant="outline" size="md" leftIcon={RefreshCw} onClick={fetchDashboardData}>
            Refresh
          </Button>
          <DropdownMenu
            trigger={
              <Button variant="primary" size="md" leftIcon={Download} loading={exporting}>
                Export CSV
              </Button>
            }
            items={[
              { label: 'Bookings report', onClick: () => handleDownloadCsv('bookings') },
              { label: 'Payments and fees', onClick: () => handleDownloadCsv('payments') },
              { label: 'SLA compliance', onClick: () => handleDownloadCsv('sla') },
              { label: 'Technician performance', onClick: () => handleDownloadCsv('technicians') },
            ]}
          />
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={fetchDashboardData} />}

      {/* Top Row of KPI StatCards */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            label="Dispatch success rate"
            value={`${cur.dispatchSuccessRate ?? 0}%`}
            sublabel={`${cur.assignedCount || 0} jobs assigned`}
          />
          <StatCard
            label="SLA compliance rate"
            value={`${cur.slaComplianceRate ?? 100}%`}
            sublabel="On-time arrivals"
          />
          <StatCard
            label="Average arrival time"
            value={`${cur.avgArrivalMinutes ?? 0} min`}
            sublabel="From assignment to site"
          />
          <StatCard
            label="Platform fee revenue"
            value={formatMoney(cur.platformRevenue || 0)}
            sublabel={`${cur.platformFeeCount || 0} tickets • Gross ${formatMoney(cur.grossVolume || 0)}`}
          />
        </div>
      )}

      {/* Dominant Recharts Chart: Bookings and completions per day */}
      <Panel
        title="Bookings and completions per day"
        subtitle="Daily volume across the selected window"
      >
        {loading ? (
          <Skeleton className="h-72 w-full" />
        ) : chartSeries.length === 0 ? (
          <div className="h-72 flex items-center justify-center text-sm text-ink/60">
            No booking activity recorded for the selected date range.
          </div>
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartSeries} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#D9DDE2" vertical={false} />
                <XAxis
                  dataKey="date"
                  tick={{ fill: '#4A5260', fontSize: 12 }}
                  axisLine={{ stroke: '#D9DDE2' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#4A5260', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <RechartsTooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#D9DDE2',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#12161C',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px', color: '#12161C' }} />
                <Bar dataKey="bookings" name="Bookings" fill="#12161C" radius={[4, 4, 0, 0]} />
                <Bar dataKey="completed" name="Completed" fill="#17753F" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Panel>

      {/* Live Operations Queues & Active Fleet States */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Panel title="Live operations queues" subtitle="Items needing dispatcher attention" className="lg:col-span-7">
          <div className="divide-y divide-line border border-line rounded-panel overflow-hidden">
            {[
              {
                label: 'SLA at risk or breached',
                count: (queues.atRiskSla || 0) + (queues.breachedSla || 0),
                href: '/admin/bookings',
                icon: Clock,
              },
              {
                label: 'Exhausted dispatches (manual assign)',
                count: queues.exhaustedDispatches || 0,
                href: '/admin/dispatch',
                icon: Compass,
              },
              {
                label: 'Pending technician verifications',
                count: queues.pendingVerifications || 0,
                href: '/admin/technicians',
                icon: UserCheck,
              },
              {
                label: 'Open customer disputes',
                count: queues.openDisputes || 0,
                href: '/admin/disputes',
                icon: AlertTriangle,
              },
            ].map((row) => {
              const Icon = row.icon;
              return (
                <Link
                  key={row.label}
                  href={row.href}
                  className="p-4 bg-white hover:bg-concrete/50 flex items-center justify-between gap-3 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon className="w-4 h-4 text-ink/70 flex-shrink-0" strokeWidth={1.75} />
                    <span className="text-sm font-medium text-ink truncate">{row.label}</span>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <span
                      className={`px-2 py-0.5 rounded-control text-xs font-semibold tabular-nums ${
                        row.count > 0
                          ? 'bg-status-warning-tint border border-amber text-ink'
                          : 'bg-concrete text-ink/70'
                      }`}
                    >
                      {row.count}
                    </span>
                    <ArrowRight className="w-4 h-4 text-ink/40" />
                  </div>
                </Link>
              );
            })}
          </div>
        </Panel>

        <Panel title="Active fleet states" subtitle="Current live tickets" className="lg:col-span-5">
          <div className="grid grid-cols-2 gap-3">
            {[
              { label: 'Searching', value: activeStates.confirmed || 0 },
              { label: 'Assigned', value: activeStates.assigned || 0 },
              { label: 'En route', value: activeStates.en_route || 0 },
              { label: 'Arrived / working', value: (activeStates.arrived || 0) + (activeStates.in_progress || 0) },
            ].map((st) => (
              <div key={st.label} className="p-4 rounded-panel border border-line bg-concrete/50">
                <div className="text-xs font-medium text-ink/70">{st.label}</div>
                <div className="text-2xl font-headline font-bold text-ink mt-1 tabular-nums">{st.value}</div>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}
