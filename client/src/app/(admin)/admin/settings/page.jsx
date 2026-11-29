'use client';

import { useState, useEffect, useCallback } from 'react';
import { apiClient } from '@/lib/api';
import { setPlatformCurrency } from '@/lib/format';
import {
  Panel,
  Button,
  Input,
  Select,
  FormField,
  Skeleton,
  ErrorState,
} from '@/components/ui';
import { Save, RotateCcw, CheckCircle2, AlertCircle } from 'lucide-react';

const WEIGHT_FIELDS = [
  { key: 'sla', label: 'SLA feasibility' },
  { key: 'location', label: 'Proximity' },
  { key: 'skills', label: 'Skill match' },
  { key: 'workload', label: 'Workload balance' },
  { key: 'inventory', label: 'Parts availability' },
  { key: 'reliability', label: 'Reliability' },
];

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState({ type: '', text: '' });

  const fetchSettings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiClient('/admin/settings');
      if (res.success) {
        setSettings(res.data?.settings);
      } else {
        setError(res.message || 'Unable to load settings.');
      }
    } catch (err) {
      setError(err.message || 'Unable to load settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const handleWeightChange = (key, val) => {
    const num = Math.max(0, Math.min(100, Number(val) || 0));
    setSettings((prev) => ({
      ...prev,
      dispatchWeights: {
        ...prev.dispatchWeights,
        [key]: num,
      },
    }));
  };

  const totalWeights = settings
    ? WEIGHT_FIELDS.reduce((acc, { key }) => acc + Number(settings.dispatchWeights?.[key] || 0), 0)
    : 0;

  const isWeightValid = totalWeights === 100;

  const handleResetDefaults = () => {
    setSettings((prev) => ({
      ...prev,
      dispatchWeights: {
        sla: 30,
        location: 25,
        skills: 15,
        workload: 10,
        inventory: 10,
        reliability: 10,
      },
      offerExpirySeconds: 60,
      autoVerificationHours: 24,
      platformFeePerTicket: 50,
      feePayer: 'technician',
      currency: 'INR',
      pricingConfig: {
        urgentSurchargePercentage: 20,
        deliveryPricePerKm: 12,
      },
      slaMonitoring: {
        atRiskThresholdPercent: 80,
        sweeperIntervalSeconds: 30,
      },
      cancellationPolicy: 'free_before_start',
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!isWeightValid) {
      setBanner({
        type: 'error',
        text: `Dispatch weights must add up to 100% (currently ${totalWeights}%).`,
      });
      return;
    }

    setSaving(true);
    setBanner({ type: '', text: '' });
    try {
      const payload = {
        platformFeePerTicket: Number(settings.platformFeePerTicket ?? 50),
        currency: settings.currency || 'INR',
        offerExpirySeconds: Number(settings.offerExpirySeconds ?? 60),
        dispatchWeights: {
          sla: Number(settings.dispatchWeights?.sla ?? 0),
          location: Number(settings.dispatchWeights?.location ?? 0),
          skills: Number(settings.dispatchWeights?.skills ?? 0),
          workload: Number(settings.dispatchWeights?.workload ?? 0),
          inventory: Number(settings.dispatchWeights?.inventory ?? 0),
          reliability: Number(settings.dispatchWeights?.reliability ?? 0),
        },
        pricingConfig: {
          urgentSurchargePercentage: Number(settings.pricingConfig?.urgentSurchargePercentage ?? 20),
          deliveryPricePerKm: Number(settings.pricingConfig?.deliveryPricePerKm ?? 12),
        },
        slaMonitoring: {
          atRiskThresholdPercent: Number(settings.slaMonitoring?.atRiskThresholdPercent ?? 80),
          sweeperIntervalSeconds: Number(settings.slaMonitoring?.sweeperIntervalSeconds ?? 30),
        },
        autoVerificationHours: Number(settings.autoVerificationHours ?? 24),
        feePayer: settings.feePayer || 'technician',
        cancellationPolicy: settings.cancellationPolicy || 'free_before_start',
      };

      const res = await apiClient('/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      if (res.success) {
        setBanner({ type: 'success', text: 'Platform settings saved and applied.' });
        const saved = res.data?.settings || settings;
        setSettings(saved);
        if (saved?.currency) setPlatformCurrency(saved.currency);
      } else {
        setBanner({ type: 'error', text: res.message || 'Failed to save settings.' });
      }
    } catch (err) {
      setBanner({ type: 'error', text: err.message || 'Failed to save settings.' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-12 w-72" />
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (error || !settings) {
    return (
      <ErrorState
        title="Could not load platform settings"
        message={error || 'Settings could not be retrieved.'}
        onRetry={fetchSettings}
      />
    );
  }

  const currency = settings.currency || 'INR';

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink">Platform settings</h1>
          <p className="text-sm text-ink-muted mt-0.5">
            Configure dispatch scoring weights, pricing multipliers, fees, and SLA thresholds.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button type="button" variant="secondary" leftIcon={RotateCcw} onClick={handleResetDefaults}>
            Reset defaults
          </Button>
          <Button type="submit" variant="primary" leftIcon={Save} loading={saving} disabled={!isWeightValid}>
            Save settings
          </Button>
        </div>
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

      {/* Dispatch weights */}
      <Panel
        title="Dispatch scoring weights"
        description="Controls how eligible technicians are ranked for incoming jobs. Weights must total 100%."
        action={
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium tabular-nums ${
              isWeightValid
                ? 'bg-status-success-bg text-status-success'
                : 'bg-status-danger-bg text-status-danger'
            }`}
          >
            Total: {totalWeights}%
          </span>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
          {WEIGHT_FIELDS.map(({ key, label }) => (
            <FormField key={key} label={`${label} (%)`}>
              <Input
                type="number"
                min={0}
                max={100}
                value={settings.dispatchWeights?.[key] ?? 0}
                onChange={(e) => handleWeightChange(key, e.target.value)}
              />
            </FormField>
          ))}
        </div>
      </Panel>

      {/* Pricing & currency */}
      <Panel
        title="Currency and pricing"
        description="Controls display currency and automated surcharge calculations."
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <FormField label="Platform currency">
            <Select
              value={currency}
              onChange={(e) => setSettings({ ...settings, currency: e.target.value })}
            >
              <option value="INR">INR (₹)</option>
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
            </Select>
          </FormField>

          <FormField label="Urgent surcharge (%)">
            <Input
              type="number"
              min={0}
              max={100}
              value={settings.pricingConfig?.urgentSurchargePercentage ?? 20}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  pricingConfig: {
                    ...settings.pricingConfig,
                    urgentSurchargePercentage: Number(e.target.value),
                  },
                })
              }
            />
          </FormField>

          <FormField label={`Delivery rate per km (${currency})`}>
            <Input
              type="number"
              min={0}
              value={settings.pricingConfig?.deliveryPricePerKm ?? 12}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  pricingConfig: {
                    ...settings.pricingConfig,
                    deliveryPricePerKm: Number(e.target.value),
                  },
                })
              }
            />
          </FormField>

          <FormField
            label={`Platform fee per ticket (${currency})`}
            hint="Placeholder pending operations decision."
          >
            <Input
              type="number"
              min={0}
              value={settings.platformFeePerTicket ?? 50}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  platformFeePerTicket: Number(e.target.value),
                })
              }
            />
          </FormField>
        </div>
      </Panel>

      {/* Dispatch timers & SLA */}
      <Panel
        title="Dispatch timers and SLA monitoring"
        description="Offer response window, completion verification, and SLA sweeper thresholds."
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <FormField label="Offer expiry (seconds)">
            <Input
              type="number"
              min={15}
              max={300}
              value={settings.offerExpirySeconds ?? 60}
              onChange={(e) =>
                setSettings({ ...settings, offerExpirySeconds: Number(e.target.value) })
              }
            />
          </FormField>

          <FormField label="Auto-verification window (hours)">
            <Input
              type="number"
              min={1}
              max={168}
              value={settings.autoVerificationHours ?? 24}
              onChange={(e) =>
                setSettings({ ...settings, autoVerificationHours: Number(e.target.value) })
              }
            />
          </FormField>

          <FormField label="SLA at-risk threshold (%)">
            <Input
              type="number"
              min={50}
              max={95}
              value={settings.slaMonitoring?.atRiskThresholdPercent ?? 80}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  slaMonitoring: {
                    ...settings.slaMonitoring,
                    atRiskThresholdPercent: Number(e.target.value),
                  },
                })
              }
            />
          </FormField>

          <FormField label="Sweeper interval (seconds)">
            <Input
              type="number"
              min={5}
              max={300}
              value={settings.slaMonitoring?.sweeperIntervalSeconds ?? 30}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  slaMonitoring: {
                    ...settings.slaMonitoring,
                    sweeperIntervalSeconds: Number(e.target.value),
                  },
                })
              }
            />
          </FormField>
        </div>
      </Panel>

      {/* Policy placeholders */}
      <Panel
        title="Fee and cancellation policies"
        description="Commercial policy settings — currently placeholder values pending operations sign-off."
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="Fee payer" hint="Placeholder pending operations decision.">
            <Select
              value={settings.feePayer || 'technician'}
              onChange={(e) => setSettings({ ...settings, feePayer: e.target.value })}
            >
              <option value="technician">Technician</option>
              <option value="customer">Customer</option>
              <option value="split">Split equally</option>
            </Select>
          </FormField>

          <FormField label="Cancellation policy" hint="Placeholder pending operations decision.">
            <Select
              value={settings.cancellationPolicy || 'free_before_start'}
              onChange={(e) => setSettings({ ...settings, cancellationPolicy: e.target.value })}
            >
              <option value="free_before_start">Free before job starts</option>
              <option value="fee_after_quote_reject">Fee after quote rejection</option>
            </Select>
          </FormField>
        </div>
      </Panel>
    </form>
  );
}
