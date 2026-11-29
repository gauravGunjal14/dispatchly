'use client';

import React, { useState, useEffect } from 'react';
import { apiClient, getApiBaseUrl } from '@/lib/api';
import {
  Button,
  Panel,
  StatusPill,
  Table,
  Tabs,
  Modal,
  Input,
  Select,
  Textarea,
  Skeleton,
  EmptyState,
  ErrorState,
} from '@/components/ui';
import { UserCheck, Search, Eye, FileText, Check, X } from 'lucide-react';

export default function AdminTechniciansPage() {
  const [technicians, setTechnicians] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('pending');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [feedback, setFeedback] = useState({ text: '', type: '' });

  // Review modal
  const [selectedTech, setSelectedTech] = useState(null);
  const [techDetails, setTechDetails] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchTechnicians = async () => {
    try {
      setLoading(true);
      setError('');
      const params = new URLSearchParams();
      if (statusFilter && statusFilter !== 'ALL') params.append('status', statusFilter);
      if (categoryFilter && categoryFilter !== 'ALL') params.append('category', categoryFilter.toLowerCase());
      if (search.trim()) params.append('search', search.trim());

      const res = await apiClient(`/admin/technicians?${params.toString()}`);
      if (res.success && res.data) {
        setTechnicians(res.data.technicians || []);
      }
    } catch (err) {
      setError(err.message || 'Failed to load technicians');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTechnicians();
  }, [statusFilter, categoryFilter]);

  const handleOpenReview = async (tech) => {
    setSelectedTech(tech);
    setRejectionReason('');
    setDetailsLoading(true);
    try {
      const res = await apiClient(`/admin/technicians/${tech._id}`);
      if (res.success) setTechDetails(res.data);
    } catch (err) {
      setFeedback({ text: err.message || 'Failed to load technician details', type: 'error' });
    } finally {
      setDetailsLoading(false);
    }
  };

  const handleDownloadDoc = async (docId, fileName) => {
    try {
      const token = localStorage.getItem('dispatchly_access_token');
      const res = await fetch(`${getApiBaseUrl()}/technicians/documents/${docId}/download`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Failed to download document');
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName || 'document';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setActionError(err.message || 'Failed to download document');
    }
  };

  const handleVerifyAction = async (action) => {
    if (action === 'rejected' && !rejectionReason.trim()) {
      setFeedback({ text: 'A rejection reason is required.', type: 'error' });
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiClient(`/admin/technicians/${selectedTech._id}/verify`, {
        method: 'PUT',
        body: JSON.stringify({
          action,
          rejectionReason: action === 'rejected' ? rejectionReason.trim() : undefined,
        }),
      });
      if (res.success) {
        setFeedback({
          text: `Technician ${selectedTech.user?.name || ''} ${action === 'approved' ? 'approved' : 'rejected'}.`,
          type: 'success',
        });
        setSelectedTech(null);
        setTechDetails(null);
        await fetchTechnicians();
      }
    } catch (err) {
      setFeedback({ text: err.message || 'Verification update failed', type: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const columns = [
    {
      key: 'name',
      header: 'Technician',
      render: (_, t) => (
        <div>
          <div className="font-semibold text-ink">{t.user?.name || 'Technician'}</div>
          <div className="text-xs text-ink/60">{t.user?.email}</div>
        </div>
      ),
    },
    {
      key: 'serviceCategories',
      header: 'Trades',
      render: (val) => (
        <span className="capitalize">{Array.isArray(val) ? val.join(', ') : 'General'}</span>
      ),
    },
    {
      key: 'experienceYears',
      header: 'Experience',
      render: (val) => <span className="tabular-nums">{val || 0} yrs</span>,
    },
    {
      key: 'verificationStatus',
      header: 'Verification',
      render: (val) => <StatusPill status={val} />,
    },
    {
      key: 'isAvailable',
      header: 'Availability',
      render: (val) => (
        <StatusPill variant={val ? 'success' : 'neutral'} label={val ? 'Online' : 'Offline'} />
      ),
    },
    {
      key: 'actions',
      header: 'Action',
      align: 'right',
      render: (_, t) => (
        <Button variant="outline" size="sm" leftIcon={Eye} onClick={() => handleOpenReview(t)}>
          Review
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-headline font-bold text-2xl sm:text-3xl text-ink">
          Technicians and verification
        </h1>
        <p className="text-sm text-ink/70 mt-0.5">
          Review submitted documents, approve qualified technicians, or reject with an audit reason.
        </p>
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

      <Tabs
        activeTab={statusFilter}
        onChange={setStatusFilter}
        tabs={[
          { id: 'pending', label: 'Pending review' },
          { id: 'approved', label: 'Approved' },
          { id: 'rejected', label: 'Rejected' },
          { id: 'ALL', label: 'All technicians' },
        ]}
      />

      <Panel>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            fetchTechnicians();
          }}
          className="flex flex-col sm:flex-row gap-3 mb-4"
        >
          <div className="flex-1">
            <Input
              leftIcon={Search}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by technician name or email"
            />
          </div>
          <div className="w-full sm:w-44">
            <Select
              aria-label="Filter by trade"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              options={[
                { value: 'ALL', label: 'All trades' },
                { value: 'plumbing', label: 'Plumbing' },
                { value: 'hvac', label: 'AC and HVAC' },
                { value: 'delivery', label: 'Urgent delivery' },
              ]}
            />
          </div>
          <Button type="submit" variant="outline" size="md">
            Search
          </Button>
        </form>

        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={fetchTechnicians} />
        ) : technicians.length === 0 ? (
          <EmptyState
            icon={UserCheck}
            title="No technicians in this view"
            description="Adjust your verification or category filter to view other technicians."
          />
        ) : (
          <Table columns={columns} data={technicians} />
        )}
      </Panel>

      {/* Review Modal */}
      <Modal
        isOpen={Boolean(selectedTech)}
        onClose={() => {
          setSelectedTech(null);
          setTechDetails(null);
        }}
        title={`Review: ${selectedTech?.user?.name || 'Technician'}`}
        maxWidth="max-w-2xl"
      >
        {detailsLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : (
          <div className="space-y-5 max-h-[75vh] overflow-y-auto pr-1">
            <div className="p-4 rounded-panel border border-line bg-concrete/50 grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-ink/60 block">Email</span>
                <span className="font-semibold text-ink">{selectedTech?.user?.email}</span>
              </div>
              <div>
                <span className="text-ink/60 block">Phone</span>
                <span className="font-semibold text-ink">{selectedTech?.user?.phone || 'Not provided'}</span>
              </div>
              <div>
                <span className="text-ink/60 block">Skills</span>
                <span className="font-medium text-ink">
                  {(techDetails?.profile?.skills || selectedTech?.skills || []).join(', ') || 'None listed'}
                </span>
              </div>
              <div>
                <span className="text-ink/60 block">Service radius</span>
                <span className="font-semibold text-ink">
                  {techDetails?.profile?.serviceArea?.radiusKm || selectedTech?.serviceArea?.radiusKm || 10} km
                </span>
              </div>
            </div>

            {/* Uploaded Documents */}
            <div className="space-y-2">
              <h4 className="text-sm font-bold text-ink">
                Submitted documents ({techDetails?.documents?.length || 0})
              </h4>
              {(techDetails?.documents || []).length === 0 ? (
                <p className="text-xs text-ink/60 p-3 rounded-control border border-line bg-white">
                  No documents uploaded by this technician yet.
                </p>
              ) : (
                <div className="divide-y divide-line border border-line rounded-panel overflow-hidden">
                  {techDetails.documents.map((doc) => (
                    <div key={doc._id} className="p-3 bg-white flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className="w-4 h-4 text-ink/60 flex-shrink-0" />
                        <div className="min-w-0">
                          <div className="font-semibold text-ink truncate">{doc.originalName}</div>
                          <div className="text-ink/60">{doc.docType.replace(/_/g, ' ')}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDownloadDoc(doc._id, doc.originalName)}
                        className="text-xs font-semibold text-ink underline"
                      >
                        Download
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Approve vs Reject clearly separated */}
            <div className="pt-4 border-t border-line space-y-4">
              <div className="flex items-center justify-between gap-3 p-3.5 rounded-panel border border-line bg-white">
                <div>
                  <div className="text-sm font-semibold text-ink">Approve technician</div>
                  <div className="text-xs text-ink/60">Allows technician to go online and accept jobs.</div>
                </div>
                <Button
                  variant="primary"
                  size="md"
                  leftIcon={Check}
                  loading={submitting}
                  onClick={() => handleVerifyAction('approved')}
                >
                  Approve
                </Button>
              </div>

              <div className="p-3.5 rounded-panel border border-status-danger/40 bg-status-danger-tint/30 space-y-3">
                <Textarea
                  label="Rejection reason (required to reject)"
                  rows={2}
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="Specify missing or expired documents"
                />
                <div className="flex justify-end">
                  <Button
                    variant="danger"
                    size="sm"
                    leftIcon={X}
                    loading={submitting}
                    disabled={!rejectionReason.trim()}
                    onClick={() => handleVerifyAction('rejected')}
                  >
                    Reject application
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
