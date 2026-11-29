'use client';

import React, { useState, useEffect } from 'react';
import { apiClient } from '@/lib/api';
import { formatMoney, formatDate } from '@/lib/format';
import {
  Panel,
  StatCard,
  StatusPill,
  Table,
  Pagination,
  Skeleton,
  EmptyState,
  ErrorState,
} from '@/components/ui';
import { Receipt } from 'lucide-react';

export default function TechnicianEarningsPage() {
  const [earningsData, setEarningsData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);

  const fetchEarnings = async (targetPage = 1) => {
    try {
      setLoading(true);
      setError('');
      const res = await apiClient(`/technicians/me/earnings?page=${targetPage}&limit=10`);
      if (res.success && res.data) {
        setEarningsData(res.data);
      }
    } catch (err) {
      setError(err.message || 'Failed to load earnings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEarnings(page);
  }, [page]);

  const summary = earningsData?.summary || { totalEarnings: 0, totalFeesDeducted: 0, paidJobsCount: 0 };
  const payouts = earningsData?.payouts || [];
  const pagination = earningsData?.pagination || { total: 0, page: 1, pages: 1 };

  const columns = [
    {
      key: 'ticket',
      header: 'Ticket',
      render: (_, p) => (
        <span className="font-mono font-semibold text-ink">
          {p.booking?.ticketNumber || p.booking?._id?.slice(-6) || 'Ticket'}
        </span>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      render: (_, p) => <span className="capitalize">{p.booking?.category || 'Service'}</span>,
    },
    {
      key: 'gross',
      header: 'Gross amount',
      align: 'right',
      render: (_, p) => (
        <span className="tabular-nums">{formatMoney((p.amount || 0) + (p.feeDeducted || 0), p.currency)}</span>
      ),
    },
    {
      key: 'feeDeducted',
      header: 'Platform fee',
      align: 'right',
      render: (_, p) => (
        <span className="tabular-nums text-status-danger-text">-{formatMoney(p.feeDeducted || 0, p.currency)}</span>
      ),
    },
    {
      key: 'amount',
      header: 'Net payout',
      align: 'right',
      render: (_, p) => (
        <span className="tabular-nums font-bold text-status-success-text">{formatMoney(p.amount || 0, p.currency)}</span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (val) => <StatusPill status={val || 'paid'} />,
    },
    {
      key: 'paidAt',
      header: 'Date',
      render: (val, p) => <span className="text-ink/70">{formatDate(val || p.createdAt)}</span>,
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-headline font-bold text-2xl text-ink">Earnings and payouts</h1>
        <p className="text-sm text-ink/70 mt-0.5">
          Breakdown of completed jobs, platform fee deductions, and net payouts.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Net total earnings"
          value={formatMoney(summary.totalEarnings || 0)}
          sublabel="Credited balance"
        />
        <StatCard
          label="Platform fees deducted"
          value={formatMoney(summary.totalFeesDeducted || 0)}
          sublabel="Per completed ticket"
        />
        <StatCard
          label="Paid service jobs"
          value={summary.paidJobsCount || 0}
          sublabel="Settled tickets"
        />
      </div>

      <Panel title="Payout history">
        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={() => fetchEarnings(page)} />
        ) : payouts.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title="No payouts yet"
            description="Completed and customer-verified jobs will appear here once settled."
          />
        ) : (
          <>
            <div className="hidden md:block">
              <Table columns={columns} data={payouts} />
            </div>

            <div className="md:hidden divide-y divide-line border border-line rounded-panel overflow-hidden">
              {payouts.map((p) => {
                const gross = (p.amount || 0) + (p.feeDeducted || 0);
                return (
                  <div key={p._id} className="p-4 bg-white space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-sm text-ink">
                        {p.booking?.ticketNumber || p.booking?._id?.slice(-6) || 'Ticket'}
                      </span>
                      <StatusPill status={p.status || 'paid'} />
                    </div>
                    <div className="flex items-center justify-between text-xs text-ink/70">
                      <span className="capitalize">{p.booking?.category || 'Service'}</span>
                      <span>{formatDate(p.paidAt || p.createdAt)}</span>
                    </div>
                    <div className="flex items-center justify-between text-sm pt-1 border-t border-line/50">
                      <span className="text-ink/70">
                        Gross {formatMoney(gross, p.currency)} &bull; Fee -{formatMoney(p.feeDeducted || 0, p.currency)}
                      </span>
                      <span className="font-bold text-status-success-text tabular-nums">
                        {formatMoney(p.amount || 0, p.currency)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <Pagination
              currentPage={pagination.page}
              totalPages={pagination.pages}
              totalItems={pagination.total}
              onPageChange={setPage}
            />
          </>
        )}
      </Panel>
    </div>
  );
}
