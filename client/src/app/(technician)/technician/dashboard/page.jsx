'use client';

import React, { useState, useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { apiClient, getApiBaseUrl } from '@/lib/api';
import { getSocket } from '@/lib/socket';
import { DEFAULT_MAP_CENTER } from '@/lib/config';
import { formatMoney } from '@/lib/format';
import {
  Button,
  Panel,
  StatusPill,
  StatCard,
  CountdownRing,
  Modal,
  Input,
  Textarea,
  Skeleton,
  EmptyState,
  ErrorState,
} from '@/components/ui';
import {
  MapPin,
  Phone,
  Navigation,
  Check,
  Receipt,
  CheckCircle2,
  Package,
  Plus,
  Trash2,
  Clock,
  AlertTriangle,
} from 'lucide-react';

const BrandMap = dynamic(() => import('@/components/map/BrandMap'), { ssr: false });
const IS_DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE === 'true';

export default function TechnicianDashboardPage() {
  const { user } = useAuth();
  const [profile, setProfile] = useState(null);
  const [stats, setStats] = useState({ inventoryCount: 0, activeJobCount: 0, rating: 5.0, reliabilityScore: 100 });
  const [inventory, setInventory] = useState([]);
  const [offers, setOffers] = useState([]);
  const [currentJob, setCurrentJob] = useState(null);
  const [routeData, setRouteData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [feedback, setFeedback] = useState({ text: '', type: '' });
  const [nowMs, setNowMs] = useState(Date.now());

  // Modals
  const [rejectModalOffer, setRejectModalOffer] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');

  // Quote modal
  const [quoteModalOpen, setQuoteModalOpen] = useState(false);
  const [quoteLineItems, setQuoteLineItems] = useState([{ description: '', qty: 1, unitPrice: 0 }]);
  const [quoteNotes, setQuoteNotes] = useState('');
  const [submittingQuote, setSubmittingQuote] = useState(false);

  // Completion modal
  const [completeModalOpen, setCompleteModalOpen] = useState(false);
  const [completeNotes, setCompleteNotes] = useState('');
  const [completeFinalPrice, setCompleteFinalPrice] = useState('');
  const [completeParts, setCompleteParts] = useState([]);
  const [evidenceFiles, setEvidenceFiles] = useState([]);
  const [submittingComplete, setSubmittingComplete] = useState(false);

  // Demo-only simulation
  const [simSpeed, setSimSpeed] = useState(5);
  const [simulatingTravel, setSimulatingTravel] = useState(false);
  const simAbortRef = useRef(false);

  const fetchAllData = async () => {
    try {
      setLoading(true);
      setLoadError('');
      const [profileRes, offersRes, jobRes, invRes] = await Promise.all([
        apiClient('/technicians/me/profile'),
        apiClient('/dispatch/offers'),
        apiClient('/technicians/jobs/current'),
        apiClient('/technicians/me/inventory').catch(() => ({ success: false })),
      ]);

      if (profileRes.success && profileRes.data) {
        setProfile(profileRes.data.profile);
        if (profileRes.data.stats) setStats(profileRes.data.stats);
      }
      if (offersRes.success && offersRes.data) {
        setOffers(offersRes.data.offers || []);
      }
      if (jobRes.success && jobRes.data) {
        setCurrentJob(jobRes.data.job || null);
      }
      if (invRes.success && invRes.data) {
        setInventory(invRes.data.items || []);
      }
    } catch (err) {
      setLoadError(err.message || 'Failed to load technician dashboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllData();

    const onAvailabilityChange = () => fetchAllData();
    window.addEventListener('technician:availability-changed', onAvailabilityChange);

    const socket = getSocket();
    if (socket) {
      if (user?._id) socket.emit('join:user', user._id);
      const refresh = () => fetchAllData();
      socket.on('dispatch:offer', refresh);
      socket.on('offer:expired', refresh);
      socket.on('booking:status', refresh);
      socket.on('booking:quote', refresh);
      socket.on('payment:success', refresh);

      return () => {
        window.removeEventListener('technician:availability-changed', onAvailabilityChange);
        socket.off('dispatch:offer', refresh);
        socket.off('offer:expired', refresh);
        socket.off('booking:status', refresh);
        socket.off('booking:quote', refresh);
        socket.off('payment:success', refresh);
      };
    }

    return () => {
      window.removeEventListener('technician:availability-changed', onAvailabilityChange);
    };
  }, [user?._id]);

  // Countdown tick for offer cards
  useEffect(() => {
    if (offers.length === 0) return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [offers.length]);

  // Fetch route when active job changes
  useEffect(() => {
    if (!currentJob?._id) {
      setRouteData(null);
      return;
    }
    apiClient(`/bookings/${currentJob._id}/route`)
      .then((res) => {
        if (res.success && res.data) setRouteData(res.data);
      })
      .catch(() => {});
  }, [currentJob?._id, currentJob?.status]);

  const handleAcceptOffer = async (offerId) => {
    setActionLoading(true);
    setFeedback({ text: '', type: '' });
    try {
      const res = await apiClient(`/technicians/offers/${offerId}/accept`, { method: 'POST' });
      if (res.success) {
        setFeedback({ text: 'Offer accepted. Job assigned to you.', type: 'success' });
        await fetchAllData();
      }
    } catch (err) {
      setFeedback({ text: err.message || 'Could not accept offer', type: 'error' });
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeclineOffer = async (e) => {
    e.preventDefault();
    if (!rejectModalOffer) return;
    setActionLoading(true);
    try {
      await apiClient(`/technicians/offers/${rejectModalOffer._id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason: rejectReason || 'Unavailable' }),
      });
      setRejectModalOffer(null);
      setRejectReason('');
      await fetchAllData();
    } catch (err) {
      setFeedback({ text: err.message || 'Could not decline offer', type: 'error' });
    } finally {
      setActionLoading(false);
    }
  };

  const handleUpdateJobStatus = async (status) => {
    if (!currentJob) return;
    setActionLoading(true);
    setFeedback({ text: '', type: '' });
    try {
      const res = await apiClient(`/technicians/jobs/${currentJob._id}/status`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      if (res.success) {
        await fetchAllData();
      }
    } catch (err) {
      setFeedback({ text: err.message || 'Status update failed', type: 'error' });
    } finally {
      setActionLoading(false);
    }
  };

  const handleCancelJob = async (e) => {
    e.preventDefault();
    if (!currentJob || !cancelReason.trim()) return;
    setActionLoading(true);
    try {
      const res = await apiClient(`/technicians/jobs/${currentJob._id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: cancelReason }),
      });
      if (res.success) {
        setCancelModalOpen(false);
        setCancelReason('');
        setFeedback({ text: 'Job returned for reassignment.', type: 'success' });
        await fetchAllData();
      }
    } catch (err) {
      setFeedback({ text: err.message || 'Could not cancel job', type: 'error' });
    } finally {
      setActionLoading(false);
    }
  };

  const handleSubmitQuote = async (e) => {
    e.preventDefault();
    if (!currentJob) return;
    setSubmittingQuote(true);
    try {
      const cleanItems = quoteLineItems
        .filter((i) => i.description.trim())
        .map((i) => ({
          description: i.description.trim(),
          qty: Number(i.qty) || 1,
          unitPrice: Number(i.unitPrice) || 0,
        }));
      const res = await apiClient(`/technicians/jobs/${currentJob._id}/quote`, {
        method: 'POST',
        body: JSON.stringify({ lineItems: cleanItems, notes: quoteNotes }),
      });
      if (res.success) {
        setQuoteModalOpen(false);
        setQuoteLineItems([{ description: '', qty: 1, unitPrice: 0 }]);
        setQuoteNotes('');
        setFeedback({ text: 'Quotation sent to customer for approval.', type: 'success' });
        await fetchAllData();
      }
    } catch (err) {
      setFeedback({ text: err.message || 'Failed to submit quote', type: 'error' });
    } finally {
      setSubmittingQuote(false);
    }
  };

  const handleCompleteJob = async (e) => {
    e.preventDefault();
    if (!currentJob) return;
    setSubmittingComplete(true);
    try {
      const fd = new FormData();
      fd.append('notes', completeNotes);
      if (completeFinalPrice) fd.append('finalPrice', completeFinalPrice);
      const validParts = completeParts.filter((p) => p.partCode && p.quantity > 0);
      if (validParts.length > 0) fd.append('partsUsed', JSON.stringify(validParts));
      evidenceFiles.forEach((f) => fd.append('evidence', f));

      const token = localStorage.getItem('dispatchly_access_token');
      const res = await fetch(`${getApiBaseUrl()}/technicians/jobs/${currentJob._id}/complete`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Completion failed');

      setCompleteModalOpen(false);
      setCompleteNotes('');
      setCompleteFinalPrice('');
      setCompleteParts([]);
      setEvidenceFiles([]);
      setFeedback({ text: 'Completion submitted for customer verification.', type: 'success' });
      await fetchAllData();
    } catch (err) {
      setFeedback({ text: err.message || 'Failed to complete job', type: 'error' });
    } finally {
      setSubmittingComplete(false);
    }
  };

  const handleSimulateTravel = async () => {
    if (!IS_DEMO_MODE || !currentJob?._id || simulatingTravel) return;
    simAbortRef.current = false;
    setSimulatingTravel(true);
    setFeedback({ text: '', type: '' });

    try {
      if (currentJob.status === 'assigned') {
        await handleUpdateJobStatus('en_route');
      }

      const routeRes = await apiClient(`/bookings/${currentJob._id}/route`);
      const coords = routeRes.data?.geometry?.coordinates || [
        profile?.currentLocation?.coordinates || DEFAULT_MAP_CENTER.coordinates,
        currentJob.location?.coordinates || DEFAULT_MAP_CENTER.coordinates,
      ];
      if (routeRes.data) setRouteData(routeRes.data);

      const maxSteps = Math.min(6, Math.max(2, coords.length));
      const waypoints = [];
      for (let i = 0; i < maxSteps - 1; i++) {
        waypoints.push(coords[Math.floor((i * (coords.length - 1)) / (maxSteps - 1))]);
      }
      waypoints.push(coords[coords.length - 1]);

      const stepDelayMs = Math.max(3200, Math.round(10000 / simSpeed));

      for (let i = 0; i < waypoints.length; i++) {
        if (simAbortRef.current) break;
        const point = waypoints[i];
        const prev = i > 0 ? waypoints[i - 1] : point;
        const heading = Math.round((Math.atan2(point[0] - prev[0], point[1] - prev[1]) * 180) / Math.PI + 360) % 360;
        const isFinal = i === waypoints.length - 1;

        const stepRes = await apiClient(`/technicians/jobs/${currentJob._id}/simulate-travel`, {
          method: 'POST',
          body: JSON.stringify({ coordinates: point, heading, speed: 35, markArrived: isFinal }),
        });

        if (stepRes.success) {
          setProfile((prevProf) =>
            prevProf
              ? { ...prevProf, currentLocation: { type: 'Point', coordinates: point, updatedAt: new Date().toISOString() } }
              : prevProf
          );
          if (stepRes.data?.eta) {
            setCurrentJob((prevJob) => (prevJob ? { ...prevJob, eta: stepRes.data.eta } : prevJob));
          }
          if (isFinal) await fetchAllData();
        }

        if (!isFinal && !simAbortRef.current) {
          await new Promise((r) => setTimeout(r, stepDelayMs));
        }
      }
    } catch (err) {
      setFeedback({ text: err.message || 'Travel simulation failed', type: 'error' });
    } finally {
      setSimulatingTravel(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (loadError) {
    return <ErrorState message={loadError} onRetry={fetchAllData} />;
  }

  // Determine the single milestone CTA for the active job
  const getMilestoneAction = (job) => {
    if (!job) return null;
    if (job.status === 'assigned') {
      return { label: 'Start travelling', onClick: () => handleUpdateJobStatus('en_route'), icon: Navigation };
    }
    if (job.status === 'en_route') {
      return { label: 'Mark arrived', onClick: () => handleUpdateJobStatus('arrived'), icon: MapPin };
    }
    if (job.status === 'arrived') {
      if (job.pricing?.type === 'quotation' && job.quoteStatus !== 'approved') {
        return { label: 'Submit quote', onClick: () => setQuoteModalOpen(true), icon: Receipt };
      }
      return { label: 'Start work', onClick: () => handleUpdateJobStatus('in_progress'), icon: Check };
    }
    if (job.status === 'in_progress') {
      return { label: 'Complete job', onClick: () => setCompleteModalOpen(true), icon: CheckCircle2 };
    }
    return null;
  };

  const milestone = getMilestoneAction(currentJob);

  return (
    <div className="space-y-8">
      {/* Quick Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatCard label="Active jobs" value={stats.activeJobCount || (currentJob ? 1 : 0)} />
        <StatCard label="Pending offers" value={offers.length} />
        <StatCard label="Parts stocked" value={stats.inventoryCount || inventory.length} />
        <StatCard label="Reliability score" value={`${stats.reliabilityScore || 100}%`} sublabel={`Rating ${Number(stats.rating || 5).toFixed(1)}`} />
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

      {/* 1. OFFERS SECTION */}
      <section id="offers" className="space-y-3">
        <div className="flex items-center justify-between">
          <h1 className="font-headline font-bold text-xl sm:text-2xl text-ink">
            Incoming dispatch offers
          </h1>
          <span className="text-xs font-semibold text-ink/60">{offers.length} active</span>
        </div>

        {offers.length === 0 ? (
          <EmptyState
            icon={Clock}
            title="No active offers right now"
            description={
              profile?.isAvailable
                ? 'You are online. New matching jobs in your Mumbai coverage area will appear here.'
                : 'Go online from the top bar when you are ready to receive dispatch offers.'
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {offers.map((offer) => {
              const b = offer.booking || {};
              const secondsLeft = Math.max(0, Math.floor((new Date(offer.expiresAt).getTime() - nowMs) / 1000));
              const reqParts = b.requirementSnapshot?.requiredParts || [];
              const partsCheck = reqParts.map((rp) => {
                const match = inventory.find((inv) => inv.partCode === rp.partCode);
                const avail = match ? Math.max(0, (match.quantity || 0) - (match.reservedQuantity || 0)) : 0;
                return { ...rp, inStock: avail >= (rp.quantity || 1), avail };
              });

              return (
                <Panel key={offer._id} className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold text-ink">
                          {b.ticketNumber || `#${b._id?.slice(-6)}`}
                        </span>
                        <StatusPill status={b.priority || 'normal'} />
                      </div>
                      <h2 className="font-headline font-bold text-base sm:text-lg text-ink truncate">
                        {b.service?.name || `${b.category || 'Service'} request`}
                      </h2>
                      <p className="text-xs text-ink/70 line-clamp-2">{b.description}</p>
                    </div>
                    <CountdownRing secondsLeft={secondsLeft} totalSeconds={60} size={52} />
                  </div>

                  {/* Payout & distance */}
                  <div className="grid grid-cols-2 gap-3 p-3 rounded-control border border-line bg-concrete/60 text-xs">
                    <div>
                      <span className="text-ink/60 block">Estimated payout</span>
                      <span className="text-sm font-bold text-ink tabular-nums">
                        {b.pricing?.type === 'quotation'
                          ? 'Quote on site'
                          : formatMoney(b.pricing?.baseAmount || 0, b.pricing?.currency)}
                      </span>
                    </div>
                    <div>
                      <span className="text-ink/60 block">Travel distance</span>
                      <span className="text-sm font-bold text-ink tabular-nums">
                        {offer.distanceKm != null ? `${Number(offer.distanceKm).toFixed(1)} km` : 'Nearby'}
                      </span>
                    </div>
                  </div>

                  {/* Required parts check against stock */}
                  {partsCheck.length > 0 && (
                    <div className="space-y-1.5 text-xs">
                      <span className="font-semibold text-ink">Required parts check</span>
                      <div className="space-y-1">
                        {partsCheck.map((p, idx) => (
                          <div key={idx} className="flex items-center justify-between py-1 px-2.5 rounded-control border border-line bg-white">
                            <span className="text-ink">{p.name} (x{p.quantity || 1})</span>
                            <StatusPill
                              variant={p.inStock ? 'success' : 'danger'}
                              label={p.inStock ? `In stock (${p.avail})` : 'Missing'}
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Actions: single amber Accept button */}
                  <div className="flex items-center gap-2 pt-2 border-t border-line">
                    <Button
                      variant="primary"
                      size="md"
                      fullWidth
                      disabled={actionLoading || secondsLeft === 0}
                      onClick={() => handleAcceptOffer(offer._id)}
                    >
                      Accept offer
                    </Button>
                    <Button
                      variant="outline"
                      size="md"
                      disabled={actionLoading}
                      onClick={() => setRejectModalOffer(offer)}
                    >
                      Decline
                    </Button>
                  </div>
                </Panel>
              );
            })}
          </div>
        )}
      </section>

      {/* 2. ACTIVE JOB SECTION */}
      <section id="active-job" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-headline font-bold text-xl text-ink">Active job</h2>
          {currentJob && <StatusPill status={currentJob.status} />}
        </div>

        {!currentJob ? (
          <Panel>
            <p className="text-sm text-ink/70">
              No active job assigned right now. Accept an incoming offer above to begin.
            </p>
          </Panel>
        ) : (
          <Panel className="space-y-5">
            {/* Header & Customer Info (only shown after acceptance) */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-line">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-sm font-bold text-ink">
                    {currentJob.ticketNumber || `#${currentJob._id?.slice(-6)}`}
                  </span>
                  <StatusPill status={currentJob.priority || 'normal'} />
                </div>
                <h3 className="font-headline font-bold text-lg text-ink">
                  {currentJob.service?.name || 'Service request'}
                </h3>
                <p className="text-sm text-ink/80">{currentJob.description}</p>
              </div>

              <div className="text-sm font-bold text-ink tabular-nums">
                {currentJob.pricing?.type === 'quotation'
                  ? 'Quote on site'
                  : formatMoney(currentJob.pricing?.baseAmount || 0, currentJob.pricing?.currency)}
              </div>
            </div>

            {/* Customer Contact & Destination */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-panel border border-line bg-concrete/50 text-sm">
              <div className="space-y-1">
                <span className="text-xs font-semibold text-ink/60 block">Customer</span>
                <div className="font-semibold text-ink">{currentJob.customer?.name || 'Customer'}</div>
                {(currentJob.contactPhone || currentJob.customer?.phone) && (
                  <a
                    href={`tel:${currentJob.contactPhone || currentJob.customer?.phone}`}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink hover:underline"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>{currentJob.contactPhone || currentJob.customer?.phone}</span>
                  </a>
                )}
              </div>

              <div className="space-y-1">
                <span className="text-xs font-semibold text-ink/60 block">Destination address</span>
                <div className="flex items-start gap-1.5 text-ink">
                  <MapPin className="w-4 h-4 text-ink/60 flex-shrink-0 mt-0.5" />
                  <span>{currentJob.location?.address || DEFAULT_MAP_CENTER.city}</span>
                </div>
              </div>
            </div>

            {/* Live Route Map */}
            <BrandMap
              mode="tracking"
              customerCoords={currentJob.location?.coordinates || DEFAULT_MAP_CENTER.coordinates}
              technicianCoords={profile?.currentLocation?.coordinates || profile?.serviceArea?.center?.coordinates}
              technicianName={user?.name}
              category={currentJob.category || 'plumbing'}
              eta={currentJob.eta}
              distanceKm={routeData ? routeData.distanceMeters / 1000 : undefined}
              routeGeometry={routeData?.geometry}
              heightClass="h-64 sm:h-72"
            />

            {/* One large milestone button at a time */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2 border-t border-line">
              {milestone && (
                <Button
                  variant={offers.length === 0 ? 'primary' : 'secondary'}
                  size="lg"
                  fullWidth
                  className="sm:w-auto min-w-[220px]"
                  leftIcon={milestone.icon}
                  loading={actionLoading}
                  onClick={milestone.onClick}
                >
                  {milestone.label}
                </Button>
              )}

              <div className="flex items-center gap-2 justify-end">
                {currentJob.status === 'arrived' && currentJob.pricing?.type !== 'quotation' && (
                  <Button variant="outline" size="md" leftIcon={Receipt} onClick={() => setQuoteModalOpen(true)}>
                    Submit quote
                  </Button>
                )}
                {['assigned', 'en_route'].includes(currentJob.status) && (
                  <Button variant="outline" size="md" onClick={() => setCancelModalOpen(true)}>
                    Request reassignment
                  </Button>
                )}
              </div>
            </div>

            {/* Demo-only Simulate travel control (visually separate) */}
            {IS_DEMO_MODE && ['assigned', 'en_route'].includes(currentJob.status) && (
              <div className="p-4 rounded-panel border border-line bg-concrete flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs px-2 py-0.5 rounded-control bg-white border border-line font-semibold text-ink">
                      Demo
                    </span>
                    <span className="text-sm font-semibold text-ink">Route simulator</span>
                  </div>
                  <p className="text-xs text-ink/70">
                    Moves along the real route geometry via validated location updates.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <div className="inline-flex rounded-control border border-line bg-white overflow-hidden">
                    {[1, 5, 10].map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        disabled={simulatingTravel}
                        onClick={() => setSimSpeed(spd)}
                        className={`px-2.5 py-1.5 text-xs font-semibold transition ${
                          simSpeed === spd ? 'bg-ink text-white' : 'text-ink hover:bg-concrete'
                        }`}
                      >
                        {spd}x
                      </button>
                    ))}
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={simulatingTravel}
                    onClick={handleSimulateTravel}
                  >
                    {simulatingTravel ? 'Simulating...' : 'Simulate travel'}
                  </Button>
                </div>
              </div>
            )}
          </Panel>
        )}
      </section>

      {/* Decline Offer Modal */}
      <Modal
        isOpen={Boolean(rejectModalOffer)}
        onClose={() => setRejectModalOffer(null)}
        title="Decline dispatch offer"
      >
        <form onSubmit={handleDeclineOffer} className="space-y-4">
          <Textarea
            label="Reason (optional)"
            rows={3}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="e.g. Stuck on previous repair or missing tool"
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="md" onClick={() => setRejectModalOffer(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" size="md" loading={actionLoading}>
              Decline offer
            </Button>
          </div>
        </form>
      </Modal>

      {/* Reassignment / Cancel Modal */}
      <Modal
        isOpen={cancelModalOpen}
        onClose={() => setCancelModalOpen(false)}
        title="Request reassignment"
      >
        <form onSubmit={handleCancelJob} className="space-y-4">
          <Textarea
            label="Reason"
            required
            rows={3}
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="Explain why this job needs to be reassigned"
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="md" onClick={() => setCancelModalOpen(false)}>
              Keep job
            </Button>
            <Button type="submit" variant="danger" size="md" loading={actionLoading}>
              Submit request
            </Button>
          </div>
        </form>
      </Modal>

      {/* Submit Quote Modal */}
      <Modal
        isOpen={quoteModalOpen}
        onClose={() => setQuoteModalOpen(false)}
        title="Submit itemised quote"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSubmitQuote} className="space-y-4">
          <div className="space-y-2">
            {quoteLineItems.map((item, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-end">
                <div className="col-span-6">
                  <Input
                    label={idx === 0 ? 'Item description' : undefined}
                    required
                    value={item.description}
                    onChange={(e) => {
                      const next = [...quoteLineItems];
                      next[idx].description = e.target.value;
                      setQuoteLineItems(next);
                    }}
                    placeholder="e.g. Copper pipe replacement"
                  />
                </div>
                <div className="col-span-2">
                  <Input
                    label={idx === 0 ? 'Qty' : undefined}
                    type="number"
                    min="1"
                    value={item.qty}
                    onChange={(e) => {
                      const next = [...quoteLineItems];
                      next[idx].qty = e.target.value;
                      setQuoteLineItems(next);
                    }}
                  />
                </div>
                <div className="col-span-3">
                  <Input
                    label={idx === 0 ? 'Price' : undefined}
                    type="number"
                    min="0"
                    value={item.unitPrice}
                    onChange={(e) => {
                      const next = [...quoteLineItems];
                      next[idx].unitPrice = e.target.value;
                      setQuoteLineItems(next);
                    }}
                  />
                </div>
                <div className="col-span-1">
                  {quoteLineItems.length > 1 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setQuoteLineItems(quoteLineItems.filter((_, i) => i !== idx))}
                    >
                      <Trash2 className="w-4 h-4 text-status-danger" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
            <Button
              variant="outline"
              size="sm"
              leftIcon={Plus}
              onClick={() => setQuoteLineItems([...quoteLineItems, { description: '', qty: 1, unitPrice: 0 }])}
            >
              Add line item
            </Button>
          </div>

          <Textarea
            label="Diagnosis notes"
            rows={2}
            value={quoteNotes}
            onChange={(e) => setQuoteNotes(e.target.value)}
            placeholder="Explain findings on site"
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="md" onClick={() => setQuoteModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="md" loading={submittingQuote}>
              Send quote
            </Button>
          </div>
        </form>
      </Modal>

      {/* Complete Job Modal */}
      <Modal
        isOpen={completeModalOpen}
        onClose={() => setCompleteModalOpen(false)}
        title="Complete job and attach proof"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleCompleteJob} className="space-y-4">
          <Textarea
            label="Work summary notes"
            required
            rows={3}
            value={completeNotes}
            onChange={(e) => setCompleteNotes(e.target.value)}
            placeholder="Describe the repair and pressure/safety tests performed"
          />
          <Input
            label="Final price (optional override)"
            type="number"
            min="0"
            value={completeFinalPrice}
            onChange={(e) => setCompleteFinalPrice(e.target.value)}
            placeholder="Leave blank to use agreed estimate/quote"
          />
          {inventory.length > 0 && (
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-ink">Parts used from van</span>
              <div className="max-h-32 overflow-y-auto border border-line rounded-control divide-y divide-line">
                {inventory.map((inv) => {
                  const used = completeParts.find((p) => p.partCode === inv.partCode)?.quantity || 0;
                  return (
                    <div key={inv._id} className="px-3 py-2 flex items-center justify-between text-xs">
                      <span>{inv.name} ({inv.quantity} left)</span>
                      <input
                        type="number"
                        min="0"
                        max={inv.quantity}
                        value={used}
                        onChange={(e) => {
                          const qty = Number(e.target.value) || 0;
                          const filtered = completeParts.filter((p) => p.partCode !== inv.partCode);
                          if (qty > 0) filtered.push({ partCode: inv.partCode, name: inv.name, quantity: qty });
                          setCompleteParts(filtered);
                        }}
                        className="w-16 px-2 py-1 border border-line rounded-control text-right tabular-nums"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-ink">Completion photos (up to 5)</label>
            <input
              type="file"
              multiple
              accept="image/*"
              onChange={(e) => setEvidenceFiles(Array.from(e.target.files || []).slice(0, 5))}
              className="block w-full text-xs text-ink file:mr-3 file:py-2 file:px-3 file:rounded-control file:border file:border-line file:text-xs file:font-semibold file:bg-white file:text-ink"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="md" onClick={() => setCompleteModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="md" loading={submittingComplete}>
              Submit completion
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
