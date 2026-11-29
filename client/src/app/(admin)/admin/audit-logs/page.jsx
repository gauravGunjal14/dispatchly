'use client';

import { useState, useEffect, useCallback } from 'react';
import { apiClient } from '@/lib/api';
import {
  Panel,
  Pagination,
  Select,
  Input,
  Button,
  StatusPill,
  Skeleton,
  EmptyState,
  ErrorState,
} from '@/components/ui';
import { FileText, Search, ChevronDown, ChevronUp } from 'lucide-react';

export default function AdminAuditLogsPage() {
  const [logs, setLogs] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [entityFilter, setEntityFilter] = useState('');
  const [actionSearch, setActionSearch] = useState('');
  const [appliedAction, setAppliedAction] = useState('');
  const [expandedId, setExpandedId] = useState(null);
  const [page, setPage] = useState(1);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ page: String(page), limit: '25' });
      if (entityFilter) params.set('entity', entityFilter);
      if (appliedAction) params.set('action', appliedAction);
      const res = await apiClient(`/admin/audit-logs?${params.toString()}`);
      if (res.success) {
        setLogs(res.data?.logs || []);
        setPagination(res.data?.pagination || { page: 1, pages: 1, total: 0 });
      } else {
        setError(res.message || 'Unable to load audit logs.');
      }
    } catch (err) {
      setError(err.message || 'Unable to load audit logs.');
    } finally {
      setLoading(false);
    }
  }, [page, entityFilter, appliedAction]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    setAppliedAction(actionSearch.trim());
  };

  const toggleExpand = (id) => {
    setExpandedId((prev) => (prev === id ? null : id));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink">Audit logs</h1>
          <p className="text-sm text-ink-muted mt-0.5">
            Immutable record of administrative actions, overrides, and platform configuration changes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            aria-label="Filter by entity"
            value={entityFilter}
            onChange={(e) => {
              setEntityFilter(e.target.value);
              setPage(1);
            }}
            className="w-44"
          >
            <option value="">All entities</option>
            <option value="Booking">Bookings</option>
            <option value="TechnicianProfile">Technicians</option>
            <option value="User">Users</option>
            <option value="Payment">Payments</option>
            <option value="Dispute">Disputes</option>
            <option value="ServiceCatalog">Services</option>
            <option value="PlatformSettings">Settings</option>
          </Select>

          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
            <Input
              value={actionSearch}
              onChange={(e) => setActionSearch(e.target.value)}
              placeholder="Search action keyword..."
              className="w-52"
            />
            <Button type="submit" variant="secondary" size="sm" leftIcon={Search}>
              Search
            </Button>
          </form>
        </div>
      </div>

      <Panel padding="none">
        {loading ? (
          <div className="p-6 space-y-3">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : error ? (
          <div className="p-6">
            <ErrorState title="Could not load audit logs" message={error} onRetry={fetchLogs} />
          </div>
        ) : logs.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={FileText}
              title="No audit events match your filters"
              description="Try clearing the entity or action search filter."
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto max-h-[600px] overflow-y-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead className="bg-concrete border-b border-line text-xs font-semibold text-ink sticky top-0 z-10">
                  <tr>
                    <th className="py-3 px-4">Timestamp</th>
                    <th className="py-3 px-4">Actor</th>
                    <th className="py-3 px-4">Action</th>
                    <th className="py-3 px-4">Target entity</th>
                    <th className="py-3 px-4 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line bg-white">
                  {logs.map((log) => {
                    const isExpanded = expandedId === log._id;
                    return (
                      <>
                        <tr key={log._id} className="hover:bg-concrete/40 transition-colors">
                          <td className="py-3 px-4 text-xs text-ink-muted tabular-nums whitespace-nowrap">
                            {new Date(log.createdAt).toLocaleString()}
                          </td>
                          <td className="py-3 px-4">
                            <p className="text-sm font-medium text-ink">
                              {log.performedBy?.name || 'System actor'}
                            </p>
                            <p className="text-xs text-ink-muted">
                              {log.performedBy?.email || log.role || 'system'}
                            </p>
                          </td>
                          <td className="py-3 px-4">
                            <StatusPill status={log.action || 'event'} />
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-ink">
                            {log.targetEntity || '—'}
                            {log.entityId ? ` #${String(log.entityId).slice(-8)}` : ''}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => toggleExpand(log._id)}
                              rightIcon={isExpanded ? ChevronUp : ChevronDown}
                            >
                              {isExpanded ? 'Hide' : 'Inspect'}
                            </Button>
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr key={`${log._id}-details`} className="bg-concrete-subtle">
                            <td colSpan={5} className="p-4 border-t border-line">
                              <div className="rounded-lg border border-line bg-ink text-white p-3 font-mono text-xs overflow-x-auto">
                                <pre>{JSON.stringify(log.details || {}, null, 2)}</pre>
                                {log.ipAddress && (
                                  <div className="mt-2 pt-2 border-t border-white/15 text-white/70">
                                    Client IP: {log.ipAddress}
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="border-t border-line px-4 py-3">
              <Pagination
                currentPage={pagination.page || page}
                totalPages={pagination.pages || 1}
                totalItems={pagination.total}
                onPageChange={setPage}
              />
            </div>
          </>
        )}
      </Panel>
    </div>
  );
}
