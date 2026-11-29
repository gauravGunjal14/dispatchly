'use client';

import React, { useState, useEffect } from 'react';
import { apiClient } from '@/lib/api';
import { formatMoney, formatDateTime } from '@/lib/format';
import {
  Button,
  Panel,
  StatusPill,
  Table,
  Modal,
  Select,
  Skeleton,
  EmptyState,
  ErrorState,
} from '@/components/ui';
import { ClipboardList, Eye, RefreshCw } from 'lucide-react';

export default function AdminBookingsPage() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [selectedBooking, setSelectedBooking] = useState(null);

  const fetchBookings = async () => {
    try {
      setLoading(true);
      setError('');
      const params = new URLSearchParams();
      if (statusFilter !== 'ALL') params.append('status', statusFilter);
      if (categoryFilter !== 'ALL') params.append('category', categoryFilter.toLowerCase());
      if (priorityFilter !== 'ALL') params.append('priority', priorityFilter.toLowerCase());

      const res = await apiClient(`/admin/bookings?${params.toString()}`);
      if (res.success && res.data) {
        setBookings(res.data.bookings || []);
      }
    } catch (err) {
      setError(err.message || 'Failed to load bookings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBookings();
  }, [statusFilter, categoryFilter, priorityFilter]);

  const columns = [
    {
      key: 'ticketNumber',
      header: 'Ticket',
      render: (val, b) => (
        <div>
          <span className="font-mono font-bold text-ink">{val || `#${b._id.slice(-6)}`}</span>
          <div className="text-xs text-ink/60 capitalize">{b.category}</div>
        </div>
      ),
    },
    {
      key: 'service',
      header: 'Service',
      render: (_, b) => (
        <div>
          <div className="font-medium text-ink">{b.service?.name || 'Service'}</div>
          <div className="text-xs text-ink/60 truncate max-w-[200px]">{b.location?.address}</div>
        </div>
      ),
    },
    {
      key: 'customer',
      header: 'Customer',
      render: (_, b) => b.customer?.name || 'Customer',
    },
    {
      key: 'priority',
      header: 'Priority',
      render: (val) => <StatusPill status={val || 'normal'} />,
    },
    {
      key: 'status',
      header: 'Status',
      render: (val) => <StatusPill status={val} />,
    },
    {
      key: 'pricing',
      header: 'Amount',
      align: 'right',
      render: (_, b) => (
        <span className="font-semibold tabular-nums">
          {formatMoney(b.completion?.finalPrice || b.pricing?.baseAmount || 0, b.pricing?.currency)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Action',
      align: 'right',
      render: (_, b) => (
        <Button variant="outline" size="sm" leftIcon={Eye} onClick={() => setSelectedBooking(b)}>
          Inspect
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-headline font-bold text-2xl sm:text-3xl text-ink">Bookings</h1>
          <p className="text-sm text-ink/70 mt-0.5">
            All customer requests, arrival targets, and assigned technicians.
          </p>
        </div>
        <Button variant="outline" size="md" leftIcon={RefreshCw} onClick={fetchBookings}>
          Refresh
        </Button>
      </div>

      <Panel>
        <div className="flex flex-wrap gap-3 mb-4">
          <div className="w-44">
            <Select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              options={[
                { value: 'ALL', label: 'All statuses' },
                { value: 'searching', label: 'Searching' },
                { value: 'offered', label: 'Offered' },
                { value: 'assigned', label: 'Assigned' },
                { value: 'en_route', label: 'En route' },
                { value: 'in_progress', label: 'In progress' },
                { value: 'completed', label: 'Completed' },
                { value: 'cancelled', label: 'Cancelled' },
                { value: 'disputed', label: 'Disputed' },
              ]}
            />
          </div>
          <div className="w-44">
            <Select
              aria-label="Filter by category"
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
          <div className="w-44">
            <Select
              aria-label="Filter by priority"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              options={[
                { value: 'ALL', label: 'All priorities' },
                { value: 'normal', label: 'Standard priority' },
                { value: 'urgent', label: 'Urgent priority' },
              ]}
            />
          </div>
        </div>

        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={fetchBookings} />
        ) : bookings.length === 0 ? (
          <EmptyState icon={ClipboardList} title="No bookings match your filters" />
        ) : (
          <Table columns={columns} data={bookings} />
        )}
      </Panel>

      <Modal
        isOpen={Boolean(selectedBooking)}
        onClose={() => setSelectedBooking(null)}
        title={`Booking ${selectedBooking?.ticketNumber || ''}`}
        maxWidth="max-w-lg"
      >
        {selectedBooking && (
          <div className="space-y-4 text-sm">
            <div className="flex items-center justify-between">
              <StatusPill status={selectedBooking.status} />
              <StatusPill status={selectedBooking.priority || 'normal'} />
            </div>
            <div className="p-3.5 rounded-panel border border-line bg-concrete/50 space-y-2 text-xs">
              <div>
                <span className="text-ink/60 block">Description</span>
                <p className="text-ink mt-0.5">{selectedBooking.description}</p>
              </div>
              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-line/60">
                <div>
                  <span className="text-ink/60 block">Target arrival SLA</span>
                  <span className="font-semibold text-ink">
                    {selectedBooking.sla?.arrivalDeadline
                      ? formatDateTime(selectedBooking.sla.arrivalDeadline)
                      : 'Not set'}
                  </span>
                </div>
                <div>
                  <span className="text-ink/60 block">Estimated / final amount</span>
                  <span className="font-bold text-ink tabular-nums">
                    {formatMoney(
                      selectedBooking.completion?.finalPrice || selectedBooking.pricing?.baseAmount || 0,
                      selectedBooking.pricing?.currency
                    )}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
