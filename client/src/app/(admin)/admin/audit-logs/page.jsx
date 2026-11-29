'use client';

import { useState, useEffect, useCallback } from 'react';
import { apiClient } from '@/lib/api';
import {
  Panel,
  Table,
  Pagination,
  Select,
  StatusPill,
  Skeleton,
  EmptyState,
  ErrorState,
} from '@/components/ui';
import { FileText } from 'lucide-react';

export default function AdminAuditLogsPage() {
  const [logs, setLogs] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [entityFilter, setEntityFilter] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [page, setPage] = useState(1);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (entityFilter) params.set('entity', entityFilter);
      if (actionFilter) params.set('action', actionFilter);
      const res = await apiClient(`/admin/audit-logs?${params.toString()}`);
      if (res.success) {
        setLogs(res.data?.logs || []);
        setPagination(res.data?.pagination || { page: 1, totalPages: 1, total: 0 });
      } else {
        setError(res.message || 'Unable to load audit logs.');
      }
    } catch (err) {
      setError(err.message || 'Unable to load audit logs.');
    } finally {
      setLoading(false);
    }
  }, [page, entityFilter, actionFilter]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const columns = [
    {
      key: 'timestamp',
      header: 'Timestamp',
      render: (log) => (
        <span className="text-xs text-ink-muted tabular-nums whitespace-nowrap">
          {new Date(log.createdAt).toLocaleString()}
        </span>
      ),
    },
    {
      key: 'actor',
      header: 'Actor',
      render: (log) => (
        <div>
          <p className="text-sm font-medium text-ink">{log.actor?.name || 'System'}</p>
          <p className="text-xs text-ink-muted">{log.actorRole || log.actor?.role || 'system'}</p>
        </div>
      ),
    },
    {
      key: 'action',
      header: 'Action',
      render: (log) => <StatusPill status={log.action || 'event'} />,
    },
    {
      key: 'target',
      header: 'Target entity',
      render: (log) => (
        <span className="font-mono text-xs text-ink">
          {log.targetType}
          {log.targetId ? ` #${String(log.targetId).slice(-6)}` : ''}
        </span>
      ),
    },
    {
      key: 'details',
      header: 'Details',
      render: (log) => (
        <span className="text-xs text-ink-muted line-clamp-2 max-w-md block">
          {log.reason || log.summary || (log.metadata ? JSON.stringify(log.metadata) : '—')}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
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
            className="w-40"
          >
            <option value="">All entities</option>
            <option value="Booking">Bookings</option>
            <option value="Technician">Technicians</option>
            <option value="User">Users</option>
            <option value="Payment">Payments</option>
            <option value="Dispute">Disputes</option>
            <option value="PlatformSettings">Settings</option>
          </Select>

          <Select
            aria-label="Filter by action"
            value={actionFilter}
            onChange={(e) => {
              setActionFilter(e.target.value);
              setPage(1);
            }}
            className="w-44"
          >
            <option value="">All actions</option>
            <option value="MANUAL_ASSIGN">Manual assign</option>
            <option value="DISPATCH_RETRY">Dispatch retry</option>
            <option value="APPROVE_TECHNICIAN">Approve technician</option>
            <option value="REJECT_TECHNICIAN">Reject technician</option>
            <option value="RESOLVE_DISPUTE">Resolve dispute</option>
            <option value="REFUND_PAYMENT">Refund payment</option>
            <option value="UPDATE_SETTINGS">Update settings</option>
          </Select>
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
              description="Try clearing the entity or action filter."
            />
          </div>
        ) : (
          <>
            <Table columns={columns} rows={logs} rowKey={(r) => r._id} />
            <div className="border-t border-line px-4 py-3">
              <Pagination
                page={pagination.page || page}
                totalPages={pagination.totalPages || 1}
                onPageChange={setPage}
              />
            </div>
          </>
        )}
      </Panel>
    </div>
  );
}
