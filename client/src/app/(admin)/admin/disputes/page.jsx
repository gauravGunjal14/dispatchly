'use client';

import { useState, useEffect, useCallback } from 'react';
import { apiClient } from '@/lib/api';
import {
  Panel,
  Tabs,
  StatusPill,
  Button,
  Modal,
  Textarea,
  FormField,
  Skeleton,
  EmptyState,
  ErrorState,
} from '@/components/ui';
import { Scale, CheckCircle2, AlertCircle } from 'lucide-react';

export default function AdminDisputesPage() {
  const [disputes, setDisputes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('open');
  const [selectedDispute, setSelectedDispute] = useState(null);
  const [resolution, setResolution] = useState('proceed');
  const [adminNotes, setAdminNotes] = useState('');
  const [resolving, setResolving] = useState(false);
  const [banner, setBanner] = useState({ type: '', text: '' });

  const fetchDisputes = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const query = statusFilter ? `?status=${statusFilter}` : '';
      const res = await apiClient(`/admin/disputes${query}`);
      if (res.success) {
        setDisputes(res.data?.disputes || []);
      } else {
        setError(res.message || 'Unable to load disputes.');
      }
    } catch (err) {
      setError(err.message || 'Unable to load disputes.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    fetchDisputes();
  }, [fetchDisputes]);

  const handleResolve = async (e) => {
    e.preventDefault();
    if (!selectedDispute || !adminNotes.trim()) return;
    setResolving(true);
    setBanner({ type: '', text: '' });
    try {
      const res = await apiClient(`/admin/disputes/${selectedDispute._id}/resolve`, {
        method: 'PUT',
        body: JSON.stringify({ resolution, adminNotes: adminNotes.trim() }),
      });
      if (res.success) {
        setBanner({ type: 'success', text: 'Dispute resolved and parties notified.' });
        setSelectedDispute(null);
        setAdminNotes('');
        fetchDisputes();
      } else {
        setBanner({ type: 'error', text: res.message || 'Failed to resolve dispute.' });
      }
    } catch (err) {
      setBanner({ type: 'error', text: err.message || 'Failed to resolve dispute.' });
    } finally {
      setResolving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink">Disputes</h1>
          <p className="text-sm text-ink-muted mt-0.5">
            Review customer complaints and decide whether to release escrow or issue a refund.
          </p>
        </div>

        <Tabs
          activeTab={statusFilter}
          onChange={setStatusFilter}
          tabs={[
            { value: 'open', label: 'Open' },
            { value: 'resolved', label: 'Resolved' },
            { value: '', label: 'All' },
          ]}
        />
      </div>

      {banner.text && (
        <div
          className={`flex items-center gap-2 rounded-lg border px-4 py-3 text-sm ${
            banner.type === 'success'
              ? 'border-status-success/30 bg-status-success-bg text-status-success'
              : 'border-status-danger/30 bg-status-danger-bg text-status-danger'
          }`}
        >
          {banner.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-36 w-full" />
        </div>
      ) : error ? (
        <ErrorState title="Could not load disputes" message={error} onRetry={fetchDisputes} />
      ) : disputes.length === 0 ? (
        <Panel>
          <EmptyState
            icon={Scale}
            title="No disputes in this view"
            description="All service tickets in this filter are in good standing."
          />
        </Panel>
      ) : (
        <div className="space-y-4">
          {disputes.map((d) => {
            const b = d.booking || {};
            const isOpen = d.status === 'open';
            return (
              <Panel key={d._id}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-line">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-semibold text-ink tabular-nums">
                      {b.ticketNumber || `#${b._id?.toString().slice(-6) || 'Job'}`}
                    </span>
                    <StatusPill status={b.category || 'service'} />
                    <StatusPill status={d.status} />
                  </div>
                  <div className="text-xs text-ink-muted tabular-nums">
                    Filed {new Date(d.createdAt).toLocaleString()}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 text-sm">
                  <div className="rounded-lg border border-status-danger/20 bg-status-danger-bg p-3.5 space-y-1">
                    <p className="text-xs font-medium text-status-danger">Customer complaint</p>
                    <p className="text-ink font-medium">{d.reason}</p>
                    <p className="text-xs text-ink-muted pt-1">
                      Raised by <span className="font-medium text-ink">{d.raisedBy?.name || 'Customer'}</span>
                      {d.raisedBy?.email ? ` (${d.raisedBy.email})` : ''}
                    </p>
                  </div>

                  <div className="rounded-lg border border-line bg-concrete-subtle p-3.5 space-y-1">
                    <p className="text-xs font-medium text-ink-muted">Service details</p>
                    <p className="text-ink font-medium">{b.description || 'Service ticket'}</p>
                    <p className="text-xs text-ink-muted">
                      Assigned technician:{' '}
                      <span className="font-medium text-ink">
                        {b.assignedTechnician?.user?.name || 'Assigned'}
                      </span>
                    </p>
                    {d.resolution && d.resolution !== 'none' && (
                      <p className="text-xs font-medium text-status-success pt-1">
                        Resolution: {d.resolution === 'proceed' ? 'Hold released' : 'Refund issued'}
                        {d.adminNotes ? ` — ${d.adminNotes}` : ''}
                      </p>
                    )}
                  </div>
                </div>

                {isOpen && (
                  <div className="flex justify-end pt-4">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setSelectedDispute(d);
                        setResolution('proceed');
                        setAdminNotes('');
                      }}
                    >
                      Mediate and resolve
                    </Button>
                  </div>
                )}
              </Panel>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={Boolean(selectedDispute)}
        onClose={() => setSelectedDispute(null)}
        title={selectedDispute ? `Resolve dispute #${selectedDispute._id.slice(-6)}` : 'Resolve dispute'}
        description="Releasing the hold marks the job verified for technician payout. Refunding debits the gateway and returns funds to the customer."
      >
        <form onSubmit={handleResolve} className="space-y-4">
          <FormField label="Resolution decision" required>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setResolution('proceed')}
                className={`rounded-lg border px-3 py-2.5 text-sm font-medium text-left transition ${
                  resolution === 'proceed'
                    ? 'border-ink bg-ink text-white'
                    : 'border-line bg-surface text-ink hover:bg-concrete-subtle'
                }`}
              >
                Release hold (proceed)
              </button>
              <button
                type="button"
                onClick={() => setResolution('refund')}
                className={`rounded-lg border px-3 py-2.5 text-sm font-medium text-left transition ${
                  resolution === 'refund'
                    ? 'border-status-danger bg-status-danger text-white'
                    : 'border-line bg-surface text-ink hover:bg-concrete-subtle'
                }`}
              >
                Issue refund to customer
              </button>
            </div>
          </FormField>

          <FormField label="Mediation notes" required hint="Recorded in the audit log and shown to both parties.">
            <Textarea
              required
              rows={3}
              value={adminNotes}
              onChange={(e) => setAdminNotes(e.target.value)}
              placeholder="State the evidence and reason for this decision..."
            />
          </FormField>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setSelectedDispute(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={resolving} disabled={!adminNotes.trim()}>
              Confirm resolution
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
