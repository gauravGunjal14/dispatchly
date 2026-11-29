'use client';

import React, { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { apiClient } from '@/lib/api';
import { getSocket } from '@/lib/socket';
import { DEFAULT_MAP_CENTER } from '@/lib/config';
import { formatDateTime } from '@/lib/format';
import {
  Button,
  Panel,
  StatCard,
  StatusPill,
  Table,
  Tabs,
  Modal,
  Select,
  Textarea,
  ScoreBar,
  Timeline,
  Skeleton,
  EmptyState,
  ErrorState,
} from '@/components/ui';
import { Compass, RefreshCw, Eye, UserCheck, RotateCcw } from 'lucide-react';

const BrandMap = dynamic(() => import('@/components/map/BrandMap'), { ssr: false });

export default function AdminDispatchMonitorPage() {
  const [activeTab, setActiveTab] = useState('monitor');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [bookings, setBookings] = useState([]);
  const [stats, setStats] = useState({
    totalActive: 0,
    searching: 0,
    offered: 0,
    assigned: 0,
    inTransit: 0,
    failed: 0,
    pendingReassignments: 0,
  });
  const [reassignments, setReassignments] = useState([]);
  const [approvedTechnicians, setApprovedTechnicians] = useState([]);
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');

  // Diagnostic detail modal
  const [selectedBookingId, setSelectedBookingId] = useState(null);
  const [diagnosticData, setDiagnosticData] = useState(null);
  const [selectedRoute, setSelectedRoute] = useState(null);
  const [loadingDiagnostic, setLoadingDiagnostic] = useState(false);

  // Manual override & Retry modals (with required reason)
  const [overrideBooking, setOverrideBooking] = useState(null);
  const [selectedTechId, setSelectedTechId] = useState('');
  const [overrideReason, setOverrideReason] = useState('');

  const [retryBooking, setRetryBooking] = useState(null);
  const [retryReason, setRetryReason] = useState('');
  const [clearExclusions, setClearExclusions] = useState(false);

  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState('');

  const fetchData = async () => {
    try {
      setLoading(true);
      setError('');
      const [monitorRes, reassignRes, techRes] = await Promise.all([
        apiClient('/admin/dispatch/monitor'),
        apiClient('/admin/reassignments?status=pending'),
        apiClient('/admin/technicians?status=approved'),
      ]);

      if (monitorRes.success) {
        setBookings(monitorRes.data.bookings || []);
        if (monitorRes.data.stats) setStats(monitorRes.data.stats);
      }
      if (reassignRes.success) {
        setReassignments(reassignRes.data.requests || []);
      }
      if (techRes.success) {
        setApprovedTechnicians(techRes.data.technicians || []);
      }
    } catch (err) {
      setError(err.message || 'Failed to load dispatch monitor');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    const socket = getSocket();
    if (!socket) return;
    socket.emit('join:admin');
    const refresh = () => fetchData();
    socket.on('dispatch:update', refresh);
    socket.on('dispatch:assigned', refresh);
    socket.on('dispatch:offer_created', refresh);
    socket.on('dispatch:reassignment_requested', refresh);
    return () => {
      socket.off('dispatch:update', refresh);
      socket.off('dispatch:assigned', refresh);
      socket.off('dispatch:offer_created', refresh);
      socket.off('dispatch:reassignment_requested', refresh);
    };
  }, []);

  const openDiagnostic = async (bookingId) => {
    setSelectedBookingId(bookingId);
    setLoadingDiagnostic(true);
    try {
      const [res, routeRes] = await Promise.all([
        apiClient(`/admin/dispatch/${bookingId}`),
        apiClient(`/bookings/${bookingId}/route`).catch(() => ({ success: false })),
      ]);
      if (res.success) setDiagnosticData(res.data);
      setSelectedRoute(routeRes.success && routeRes.data ? routeRes.data : null);
    } catch {
      setDiagnosticData(null);
    } finally {
      setLoadingDiagnostic(false);
    }
  };

  const handleManualOverride = async (e) => {
    e.preventDefault();
    if (!overrideBooking || !selectedTechId || !overrideReason.trim()) return;
    setActionLoading(true);
    setActionError('');
    try {
      const res = await apiClient(`/admin/dispatch/${overrideBooking._id}/assign`, {
        method: 'POST',
        body: JSON.stringify({
          technicianId: selectedTechId,
          adminNote: overrideReason.trim(),
        }),
      });
      if (res.success) {
        const id = overrideBooking._id;
        setOverrideBooking(null);
        setSelectedTechId('');
        setOverrideReason('');
        await fetchData();
        if (selectedBookingId === id) openDiagnostic(id);
      }
    } catch (err) {
      setActionError(err.message || 'Manual assignment failed');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRetryDispatch = async (e) => {
    e.preventDefault();
    if (!retryBooking || !retryReason.trim()) return;
    setActionLoading(true);
    setActionError('');
    try {
      await apiClient(`/admin/dispatch/${retryBooking._id}/retry`, {
        method: 'POST',
        body: JSON.stringify({ clearExclusions, reason: retryReason.trim() }),
      });
      const id = retryBooking._id;
      setRetryBooking(null);
      setRetryReason('');
      setClearExclusions(false);
      await fetchData();
      if (selectedBookingId === id) openDiagnostic(id);
    } catch (err) {
      setActionError(err.message || 'Retry dispatch failed');
    } finally {
      setActionLoading(false);
    }
  };

  const handleDecideReassignment = async (requestId, decision) => {
    setActionLoading(true);
    try {
      await apiClient(`/admin/reassignments/${requestId}/decide`, {
        method: 'PUT',
        body: JSON.stringify({ decision, decisionNote: `Dispatcher ${decision}` }),
      });
      await fetchData();
    } catch (err) {
      setError(err.message || 'Decision failed');
    } finally {
      setActionLoading(false);
    }
  };

  const filteredBookings = bookings.filter((b) => {
    if (filterCategory !== 'all' && b.category !== filterCategory) return false;
    if (filterStatus !== 'all' && b.status !== filterStatus) return false;
    return true;
  });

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
      key: 'customer',
      header: 'Customer & location',
      render: (_, b) => (
        <div>
          <div className="font-medium text-ink">{b.customer?.name || 'Customer'}</div>
          <div className="text-xs text-ink/60 truncate max-w-[200px]">
            {b.location?.address || DEFAULT_MAP_CENTER.city}
          </div>
        </div>
      ),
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
      key: 'assignedTechnician',
      header: 'Technician',
      render: (_, b) =>
        b.assignedTechnician?.user?.name || (
          <span className="text-ink/50">Unassigned</span>
        ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (_, b) => (
        <div className="inline-flex items-center gap-1.5">
          <Button variant="outline" size="sm" leftIcon={Eye} onClick={() => openDiagnostic(b._id)}>
            Inspect
          </Button>
          <Button
            variant="ghost"
            size="sm"
            leftIcon={UserCheck}
            onClick={() => {
              setActionError('');
              setOverrideBooking(b);
            }}
          >
            Assign
          </Button>
          <Button
            variant="ghost"
            size="sm"
            leftIcon={RotateCcw}
            onClick={() => {
              setActionError('');
              setRetryBooking(b);
            }}
          >
            Retry
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-headline font-bold text-2xl sm:text-3xl text-ink">
            Dispatch monitor
          </h1>
          <p className="text-sm text-ink/70 mt-0.5">
            Live technician locations, candidate ranking scores, and manual overrides.
          </p>
        </div>
        <Button variant="primary" size="md" leftIcon={RefreshCw} onClick={fetchData}>
          Refresh live feed
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        <StatCard label="Active tickets" value={stats.totalActive} />
        <StatCard label="Searching" value={stats.searching} />
        <StatCard label="Offered" value={stats.offered} />
        <StatCard label="In transit" value={stats.inTransit} />
        <StatCard label="Exhausted" value={stats.failed} />
      </div>

      {/* Live Map */}
      <Panel
        title="Live dispatch map"
        subtitle={`${bookings.length} active bookings • ${approvedTechnicians.length} approved technicians`}
      >
        <BrandMap
          mode="admin"
          heightClass="h-72 sm:h-80"
          routeGeometry={selectedRoute?.geometry}
          adminMarkers={[
            ...bookings
              .filter((b) => Array.isArray(b.location?.coordinates))
              .map((b) => ({
                id: `bk_${b._id}`,
                bookingId: b._id,
                coordinates: b.location.coordinates,
                label: b.ticketNumber || 'Booking',
                type: 'booking',
                category: b.category,
              })),
            ...approvedTechnicians
              .filter((t) => Array.isArray(t.currentLocation?.coordinates))
              .map((t) => ({
                id: `tech_${t._id}`,
                coordinates: t.currentLocation.coordinates,
                label: t.user?.name || 'Technician',
                type: 'technician',
                category: t.serviceCategories?.[0] || 'plumbing',
              })),
          ]}
          onAdminMarkerClick={(marker) => {
            if (marker.bookingId) openDiagnostic(marker.bookingId);
          }}
        />
      </Panel>

      <Tabs
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'monitor', label: 'Dispatch queue', count: bookings.length },
          { id: 'reassignments', label: 'Reassignment requests', count: reassignments.length },
        ]}
      />

      {error && <ErrorState message={error} onRetry={fetchData} />}

      {activeTab === 'monitor' && (
        <Panel>
          <div className="flex flex-wrap gap-3 mb-4">
            <div className="w-44">
              <Select
                aria-label="Filter by category"
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value)}
                options={[
                  { value: 'all', label: 'All categories' },
                  { value: 'plumbing', label: 'Plumbing' },
                  { value: 'hvac', label: 'AC and HVAC' },
                  { value: 'delivery', label: 'Urgent delivery' },
                ]}
              />
            </div>
            <div className="w-44">
              <Select
                aria-label="Filter by status"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                options={[
                  { value: 'all', label: 'All statuses' },
                  { value: 'searching', label: 'Searching' },
                  { value: 'offered', label: 'Offered' },
                  { value: 'assigned', label: 'Assigned' },
                  { value: 'en_route', label: 'En route' },
                  { value: 'in_progress', label: 'In progress' },
                ]}
              />
            </div>
          </div>

          {loading ? (
            <div className="space-y-3">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : filteredBookings.length === 0 ? (
            <EmptyState
              icon={Compass}
              title="No active dispatch tickets"
              description="Active requests awaiting assignment or in transit will appear here."
            />
          ) : (
            <Table columns={columns} data={filteredBookings} />
          )}
        </Panel>
      )}

      {activeTab === 'reassignments' && (
        <Panel title="Technician reassignment requests">
          {reassignments.length === 0 ? (
            <EmptyState title="No pending reassignment requests" />
          ) : (
            <div className="divide-y divide-line border border-line rounded-panel overflow-hidden">
              {reassignments.map((req) => (
                <div key={req._id} className="p-4 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-sm font-semibold text-ink">
                      {req.technician?.user?.name || 'Technician'} &bull;{' '}
                      <span className="font-mono">{req.booking?.ticketNumber || req.booking?._id}</span>
                    </div>
                    <p className="text-xs text-ink/70">Reason: {req.reason}</p>
                    <div className="text-xs text-ink/50">{formatDateTime(req.createdAt)}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={actionLoading}
                      onClick={() => handleDecideReassignment(req._id, 'approved')}
                    >
                      Approve & re-dispatch
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      loading={actionLoading}
                      onClick={() => handleDecideReassignment(req._id, 'denied')}
                    >
                      Deny
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>
      )}

      {/* Dispatch Detail Modal: Ranked candidates + ScoreBar + Disqualified + Offer Timeline */}
      <Modal
        isOpen={Boolean(selectedBookingId)}
        onClose={() => {
          setSelectedBookingId(null);
          setDiagnosticData(null);
        }}
        title={`Dispatch detail ${diagnosticData?.booking?.ticketNumber || ''}`}
        maxWidth="max-w-3xl"
      >
        {loadingDiagnostic ? (
          <div className="space-y-3">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        ) : !diagnosticData ? (
          <ErrorState message="Could not load dispatch detail." />
        ) : (
          <div className="space-y-6 max-h-[75vh] overflow-y-auto pr-1">
            {/* Ranked Eligible Candidates */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-ink">
                  Ranked candidates ({diagnosticData.rankedEligibleCandidates?.length || 0})
                </h4>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setActionError('');
                      setOverrideBooking(diagnosticData.booking);
                    }}
                  >
                    Manual assign
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setActionError('');
                      setRetryBooking(diagnosticData.booking);
                    }}
                  >
                    Retry dispatch
                  </Button>
                </div>
              </div>

              {diagnosticData.rankedEligibleCandidates?.length === 0 ? (
                <p className="text-xs text-ink/70 p-3 rounded-control border border-line bg-concrete">
                  No eligible technicians satisfy all rules for this booking right now.
                </p>
              ) : (
                <div className="space-y-3">
                  {diagnosticData.rankedEligibleCandidates?.map((cand) => (
                    <div key={cand.technician._id} className="p-4 rounded-panel border border-line bg-white space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="text-sm font-bold text-ink">
                            #{cand.rank} {cand.technician.name}
                          </span>
                          <span className="text-xs text-ink/60 ml-2 tabular-nums">
                            {cand.distanceKm} km away &bull; ETA {cand.etaMinutes} min
                          </span>
                        </div>
                        <span className="text-base font-headline font-bold text-ink tabular-nums">
                          {cand.totalScore} / 100
                        </span>
                      </div>

                      {cand.scoreBreakdown && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 pt-2 border-t border-line/60">
                          {Object.entries(cand.scoreBreakdown).map(([factor, val]) => (
                            <ScoreBar
                              key={factor}
                              label={factor === 'sla' ? 'SLA feasibility' : factor}
                              value={Number(val) || 0}
                              isTop={cand.rank === 1 && factor === 'sla'}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Ineligible Candidates */}
            <div className="space-y-2">
              <h4 className="text-sm font-bold text-ink">
                Ineligible candidates ({diagnosticData.rejectedCandidates?.length || 0})
              </h4>
              {!diagnosticData.rejectedCandidates?.length ? (
                <p className="text-xs text-ink/60">No candidates disqualified.</p>
              ) : (
                <div className="divide-y divide-line border border-line rounded-panel overflow-hidden">
                  {(diagnosticData.rejectedCandidates || []).map((rej, idx) => (
                    <div key={idx} className="p-3 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-semibold text-ink">{rej.technician?.name || 'Technician'}</span>
                        <span className="text-ink/60 ml-1.5">({rej.technician?.email})</span>
                      </div>
                      <span className="text-status-danger-text font-medium">{rej.reason}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Offer Timeline */}
            <div className="space-y-2">
              <h4 className="text-sm font-bold text-ink">Offer timeline</h4>
              {!diagnosticData.dispatchHistory?.length ? (
                <p className="text-xs text-ink/60">No dispatch events recorded yet.</p>
              ) : (
                <Timeline
                  items={(diagnosticData.dispatchHistory || []).map((item) => ({
                    title: item.event.replace(/_/g, ' '),
                    description: item.meta?.reason || undefined,
                    timestamp: formatDateTime(item.at),
                    status: 'completed',
                  }))}
                />
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Manual Assign Modal (reason required) */}
      <Modal
        isOpen={Boolean(overrideBooking)}
        onClose={() => setOverrideBooking(null)}
        title="Manual technician assignment"
      >
        <form onSubmit={handleManualOverride} className="space-y-4">
          {actionError && (
            <div className="p-3 rounded-control bg-status-danger-tint text-status-danger-text text-xs">
              {actionError}
            </div>
          )}
          <Select
            label="Select approved technician"
            required
            value={selectedTechId}
            onChange={(e) => setSelectedTechId(e.target.value)}
            options={[
              { value: '', label: 'Choose a technician...' },
              ...approvedTechnicians.map((t) => ({
                value: t._id,
                label: `${t.user?.name || 'Technician'} (${(t.serviceCategories || []).join(', ')})`,
              })),
            ]}
          />
          <Textarea
            label="Audit reason (required)"
            required
            rows={3}
            value={overrideReason}
            onChange={(e) => setOverrideReason(e.target.value)}
            placeholder="Explain why manual assignment is required"
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="md" onClick={() => setOverrideBooking(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="md" loading={actionLoading}>
              Confirm assignment
            </Button>
          </div>
        </form>
      </Modal>

      {/* Retry Dispatch Modal (reason required) */}
      <Modal
        isOpen={Boolean(retryBooking)}
        onClose={() => setRetryBooking(null)}
        title="Retry automated dispatch"
      >
        <form onSubmit={handleRetryDispatch} className="space-y-4">
          {actionError && (
            <div className="p-3 rounded-control bg-status-danger-tint text-status-danger-text text-xs">
              {actionError}
            </div>
          )}
          <label className="flex items-center gap-2 text-sm text-ink cursor-pointer">
            <input
              type="checkbox"
              checked={clearExclusions}
              onChange={(e) => setClearExclusions(e.target.checked)}
              className="w-4 h-4 rounded-control border-line"
            />
            <span>Clear previously excluded technicians before retrying</span>
          </label>
          <Textarea
            label="Audit reason (required)"
            required
            rows={3}
            value={retryReason}
            onChange={(e) => setRetryReason(e.target.value)}
            placeholder="Explain why dispatch is being retried"
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="md" onClick={() => setRetryBooking(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="md" loading={actionLoading}>
              Retry dispatch
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
