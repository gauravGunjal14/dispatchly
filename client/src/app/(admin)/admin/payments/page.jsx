'use client';

import React, { useState, useEffect } from 'react';
import { apiClient, getApiBaseUrl } from '@/lib/api';
import { formatMoney, formatDateTime } from '@/lib/format';
import {
  Button,
  Panel,
  StatCard,
  StatusPill,
  Table,
  Tabs,
  Pagination,
  Modal,
  Textarea,
  Skeleton,
  EmptyState,
  ErrorState,
} from '@/components/ui';
import { CreditCard, Download, RotateCcw } from 'lucide-react';

export default function AdminPaymentsPage() {
  const [payments, setPayments] = useState([]);
  const [summary, setSummary] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, pages: 1 });
  const [feedback, setFeedback] = useState({ text: '', type: '' });

  const [refundTarget, setRefundTarget] = useState(null);
  const [refundReason, setRefundReason] = useState('Customer satisfaction / disputed service');
  const [refundLoading, setRefundLoading] = useState(false);

  const fetchLedger = async () => {
    try {
      setLoading(true);
      setError('');
      const params = new URLSearchParams({ page: String(page), limit: '15' });
      if (statusFilter && statusFilter !== 'ALL') params.append('status', statusFilter);

      const res = await apiClient(`/admin/payments/ledger?${params.toString()}`);
      if (res.success && res.data) {
        setPayments(res.data.payments || []);
        setSummary(res.data.summary || {});
        setPagination(res.data.pagination || { total: 0, pages: 1 });
      }
    } catch (err) {
      setError(err.message || 'Failed to load payments ledger');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLedger();
  }, [page, statusFilter]);

  const handleRefundSubmit = async (e) => {
    e.preventDefault();
    if (!refundTarget?.booking?._id) return;
    setRefundLoading(true);
    try {
      const res = await apiClient(`/admin/bookings/${refundTarget.booking._id}/refund`, {
        method: 'POST',
        body: JSON.stringify({ reason: refundReason.trim() || 'Administrative refund' }),
      });
      if (res.success) {
        setFeedback({
          text: `Payment of ${formatMoney(refundTarget.amount, refundTarget.currency)} refunded.`,
          type: 'success',
        });
        setRefundTarget(null);
        await fetchLedger();
      }
    } catch (err) {
      setFeedback({ text: err.message || 'Refund failed', type: 'error' });
    } finally {
      setRefundLoading(false);
    }
  };

  const handleExportCsv = async () => {
    try {
      const token = localStorage.getItem('dispatchly_access_token');
      const res = await fetch(`${getApiBaseUrl()}/admin/reports/payments`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `payments_ledger_${Date.now()}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setFeedback({ text: err.message || 'CSV export failed', type: 'error' });
    }
  };

  const columns = [
    {
      key: 'ticket',
      header: 'Ticket',
      render: (_, p) => (
        <span className="font-mono font-bold text-ink">
          {p.booking?.ticketNumber || p.booking?._id?.slice(-6) || 'Ticket'}
        </span>
      ),
    },
    {
      key: 'customer',
      header: 'Customer',
      render: (_, p) => p.customer?.name || 'Customer',
    },
    {
      key: 'technician',
      header: 'Technician',
      render: (_, p) => p.technician?.user?.name || 'Technician',
    },
    {
      key: 'amount',
      header: 'Amount',
      align: 'right',
      render: (val, p) => (
        <span className="font-bold tabular-nums">{formatMoney(val || 0, p.currency)}</span>
      ),
    },
    {
      key: 'reconciliation',
      header: 'Reconciliation',
      render: (_, p) => (
        <StatusPill
          variant={p.status === 'captured' ? 'success' : p.status === 'refunded' ? 'neutral' : 'warning'}
          label={p.status === 'captured' ? 'Reconciled' : p.status === 'refunded' ? 'Reversed' : 'Pending'}
        />
      ),
    },
    {
      key: 'status',
      header: 'Payment status',
      render: (val) => <StatusPill status={val === 'captured' ? 'paid' : val} />,
    },
    {
      key: 'createdAt',
      header: 'Date',
      render: (val) => <span className="text-ink/70">{formatDateTime(val)}</span>,
    },
    {
      key: 'actions',
      header: 'Action',
      align: 'right',
      render: (_, p) =>
        p.status === 'captured' ? (
          <Button variant="outline" size="sm" leftIcon={RotateCcw} onClick={() => setRefundTarget(p)}>
            Refund
          </Button>
        ) : (
          <span className="text-xs text-ink/40">—</span>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-headline font-bold text-2xl sm:text-3xl text-ink">
            Payments and fees
          </h1>
          <p className="text-sm text-ink/70 mt-0.5">
            Customer charges, platform fee records, reconciliation state, and refunds (test mode).
          </p>
        </div>
        <Button variant="primary" size="md" leftIcon={Download} onClick={handleExportCsv}>
          Export ledger CSV
        </Button>
      </div>

      {feedback.text && (
        <div
          className={`p-3.5 rounded-control border text-sm ${
            feedback.type === 'success'
              ? 'bg-status-success-tint border-status-success/40 text-status-success-text'
              : 'bg-status-danger-tint border-status-danger/40 text-status-danger-text'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Gross volume" value={formatMoney(summary.totalVolume || 0)} sublabel="Customer charges" />
        <StatCard
          label="Platform fees collected"
          value={formatMoney(summary.platformFeesCollected || 0)}
          sublabel="Fee per completed ticket"
        />
        <StatCard label="Settled payments" value={summary.capturedCount || 0} sublabel="Reconciled" />
        <StatCard label="Refunds issued" value={summary.refundedCount || 0} sublabel="Reversed transactions" />
      </div>

      <Tabs
        activeTab={statusFilter}
        onChange={(st) => {
          setStatusFilter(st);
          setPage(1);
        }}
        tabs={[
          { id: 'ALL', label: 'All transactions' },
          { id: 'captured', label: 'Captured' },
          { id: 'authorized', label: 'Authorized' },
          { id: 'pending', label: 'Pending' },
          { id: 'refunded', label: 'Refunded' },
        ]}
      />

      <Panel>
        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={fetchLedger} />
        ) : payments.length === 0 ? (
          <EmptyState icon={CreditCard} title="No payment transactions found" />
        ) : (
          <>
            <Table columns={columns} data={payments} />
            <Pagination
              currentPage={page}
              totalPages={pagination.pages}
              totalItems={pagination.total}
              onPageChange={setPage}
            />
          </>
        )}
      </Panel>

      <Modal
        isOpen={Boolean(refundTarget)}
        onClose={() => setRefundTarget(null)}
        title={`Refund ${refundTarget ? formatMoney(refundTarget.amount, refundTarget.currency) : ''}`}
      >
        <form onSubmit={handleRefundSubmit} className="space-y-4">
          <Textarea
            label="Refund reason (required)"
            required
            rows={3}
            value={refundReason}
            onChange={(e) => setRefundReason(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="md" onClick={() => setRefundTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" size="md" loading={refundLoading}>
              Issue refund
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
