'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { apiClient } from '@/lib/api';
import { DEFAULT_MAP_CENTER } from '@/lib/config';
import { Button, StatusPill } from '@/components/ui';
import { AlertTriangle, CheckCircle2, Clock, Radio, ArrowRight } from 'lucide-react';

export default function TechnicianLayout({ children }) {
  const pathname = usePathname();
  const [profile, setProfile] = useState(null);
  const [toggling, setToggling] = useState(false);
  const [sharingLocation, setSharingLocation] = useState(false);
  const [locationDenied, setLocationDenied] = useState(false);

  const loadProfile = async () => {
    try {
      const res = await apiClient('/technicians/me/profile');
      if (res.success && res.data?.profile) {
        setProfile(res.data.profile);
      }
    } catch {
      // Non-blocking if auth guard handles redirect
    }
  };

  useEffect(() => {
    loadProfile();
  }, [pathname]);

  // 60-second location heartbeat when approved & online
  useEffect(() => {
    if (profile?.verificationStatus !== 'approved' || !profile?.isAvailable) {
      setSharingLocation(false);
      return;
    }

    const sendHeartbeat = () => {
      const fallback = profile?.serviceArea?.center?.coordinates || DEFAULT_MAP_CENTER.coordinates;
      const sendPatch = (lat, lng) => {
        apiClient('/technicians/location', {
          method: 'PATCH',
          body: JSON.stringify({ latitude: lat, longitude: lng }),
        })
          .then((res) => {
            if (res.success) setSharingLocation(true);
          })
          .catch(() => {});
      };

      if (typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            setLocationDenied(false);
            sendPatch(pos.coords.latitude, pos.coords.longitude);
          },
          (err) => {
            if (err?.code === 1) setLocationDenied(true);
            sendPatch(fallback[1], fallback[0]);
          },
          { timeout: 5000 }
        );
      } else {
        sendPatch(fallback[1], fallback[0]);
      }
    };

    sendHeartbeat();
    const id = setInterval(sendHeartbeat, 60000);
    return () => clearInterval(id);
  }, [profile?.verificationStatus, profile?.isAvailable]);

  const handleToggleAvailability = async () => {
    if (!profile || profile.verificationStatus !== 'approved') return;
    setToggling(true);
    try {
      const res = await apiClient('/technicians/me/availability', {
        method: 'PUT',
        body: JSON.stringify({ isAvailable: !profile.isAvailable }),
      });
      if (res.success) {
        setProfile((prev) => (prev ? { ...prev, isAvailable: res.data.isAvailable } : prev));
        window.dispatchEvent(new CustomEvent('technician:availability-changed', { detail: res.data.isAvailable }));
      }
    } catch {
      // Ignore error
    } finally {
      setToggling(false);
    }
  };

  const navLinks = [
    { href: '/technician/dashboard', label: 'Offers', match: '/technician/dashboard' },
    { href: '/technician/dashboard#active-job', label: 'Active job', match: '/technician/dashboard#active-job' },
    { href: '/technician/inventory', label: 'Parts', match: '/technician/inventory' },
    { href: '/technician/earnings', label: 'Earnings', match: '/technician/earnings' },
    { href: '/technician/profile', label: 'Profile', match: '/technician/profile' },
  ];

  const isApproved = profile?.verificationStatus === 'approved';
  const isRejected = profile?.verificationStatus === 'rejected';
  const isPending = profile?.verificationStatus === 'pending';

  return (
    <div className="min-h-screen bg-concrete/40 text-ink">
      {/* Technician Sub-bar */}
      <div className="bg-white border-b border-line">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          {/* Navigation links */}
          <nav aria-label="Technician navigation" className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0">
            {navLinks.map((item) => {
              const isActive = pathname === item.match;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`px-3 py-1.5 rounded-control text-xs sm:text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 ${
                    isActive
                      ? 'bg-ink text-white font-semibold'
                      : 'text-ink/70 hover:text-ink hover:bg-concrete'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Prominent Online/Offline Toggle + Location Heartbeat */}
          <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
            {sharingLocation && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-control bg-status-success-tint text-status-success-text text-xs font-semibold">
                <Radio className="w-3.5 h-3.5" />
                <span>Sharing location</span>
              </span>
            )}
            {locationDenied && (
              <span className="text-xs text-status-danger-text font-medium">
                Location denied (using hub center)
              </span>
            )}

            <div className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-control border border-line bg-white">
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  profile?.isAvailable ? 'bg-status-success' : 'bg-ink/30'
                }`}
              />
              <span className="text-xs font-semibold text-ink">
                {profile?.isAvailable ? 'Online for offers' : 'Offline'}
              </span>
              <Button
                variant={profile?.isAvailable ? 'outline' : 'secondary'}
                size="sm"
                disabled={!isApproved || toggling}
                onClick={handleToggleAvailability}
              >
                {profile?.isAvailable ? 'Go offline' : 'Go online'}
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Verification Status Banner */}
      {profile && (isPending || isRejected) && (
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 pt-4">
          <div
            className={`p-4 rounded-panel border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              isRejected
                ? 'bg-status-danger-tint border-status-danger/40 text-status-danger-text'
                : 'bg-status-warning-tint border-amber text-ink'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {isRejected ? (
                <AlertTriangle className="w-5 h-5 text-status-danger flex-shrink-0 mt-0.5" />
              ) : (
                <Clock className="w-5 h-5 text-ink flex-shrink-0 mt-0.5" />
              )}
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-bold">
                    {isRejected ? 'Verification rejected' : 'Profile awaiting verification'}
                  </span>
                  <StatusPill status={profile.verificationStatus} />
                </div>
                <p className="text-xs leading-relaxed">
                  {isRejected
                    ? `Reason: ${profile.rejectionReason || 'Please review and re-upload your documents.'}`
                    : 'An operations reviewer must approve your ID and trade documents before you can go online.'}
                </p>
              </div>
            </div>
            <Link href="/technician/profile" className="flex-shrink-0">
              <Button variant="outline" size="sm" rightIcon={ArrowRight}>
                Update documents
              </Button>
            </Link>
          </div>
        </div>
      )}

      {profile && isApproved && pathname === '/technician/profile' && (
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 pt-4">
          <div className="p-3.5 rounded-panel border border-status-success/40 bg-status-success-tint text-status-success-text flex items-center gap-2 text-xs font-semibold">
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            <span>Your technician profile is verified and approved to receive dispatch offers.</span>
          </div>
        </div>
      )}

      <main className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {children}
      </main>
    </div>
  );
}
