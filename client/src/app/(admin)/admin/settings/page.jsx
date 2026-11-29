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
  { key: 'skillMatch', label: 'Skill match' },
  { key: 'proximity', label: 'Proximity' },
  { key: 'partsAvailability', label: 'Parts availability' },
  { key: 'workloadBalance', label: 'Workload balance' },
  { key: 'rating', label: 'Rating' },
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
    ? Object.values(settings.dispatchWeights || {}).reduce((acc, v) => acc + Number(v || 0), 0)
    : 0;

  const isWeightValid = totalWeights === 100;

  const handleResetDefaults = () => {
    setSettings((prev) => ({
      ...prev,
      dispatchWeights: {
        skillMatch: 35,
        proximity: 25,
        partsAvailability: 20,
        workloadBalance: 10,
        rating: 10,
      },
      offerExpirySeconds: 60,
      autoVerificationHours: 48,
      platformFeePerTicket: 50,
      feePayer: 'customer',
      currency: 'INR',
      pricingConfig: {
        urgentSurchargePercent: 20,
        deliveryRatePerKm: 12,
      },
      slaMonitoring: {
        enabled: true,
        targetMinutes: 120,
      },
      cancellationPolicy: {
        freeCancelWindowMinutes: 15,
        lateCancelFeePercent: 10,
      },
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
      const res = await apiClient('/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(settings),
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
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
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
              max={200}
              value={settings.pricingConfig?.urgentSurchargePercent ?? 20}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  pricingConfig: {
                    ...settings.pricingConfig,
                    urgentSurchargePercent: Number(e.target.value),
                  },
                })
              }
            />
          </FormField>

          <FormField label={`Delivery rate per km (${currency})`}>
            <Input
              type="number"
              min={0}
              value={settings.pricingConfig?.deliveryRatePerKm ?? 12}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  pricingConfig: {
                    ...settings.pricingConfig,
                    deliveryRatePerKm: Number(e.target.value),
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
        title="Dispatch timers and SLA"
        description="Offer response window, completion verification, and arrival SLA monitoring."
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <FormField label="Offer expiry (seconds)">
            <Input
              type="number"
              min={15}
              max={600}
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
              value={settings.autoVerificationHours ?? 48}
              onChange={(e) =>
                setSettings({ ...settings, autoVerificationHours: Number(e.target.value) })
              }
            />
          </FormField>

          <FormField label="Target arrival SLA (minutes)">
            <Input
              type="number"
              min={15}
              max={1440}
              value={settings.slaMonitoring?.targetMinutes ?? 120}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  slaMonitoring: {
                    ...settings.slaMonitoring,
                    targetMinutes: Number(e.target.value),
                  },
                })
              }
            />
          </FormField>

          <FormField label="SLA monitoring">
            <Select
              value={settings.slaMonitoring?.enabled === false ? 'false' : 'true'}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  slaMonitoring: {
                    ...settings.slaMonitoring,
                    enabled: e.target.value === 'true',
                  },
                })
              }
            >
              <option value="true">Enabled</option>
              <option value="false">Disabled</option>
            </Select>
          </FormField>
        </div>
      </Panel>

      {/* Policy placeholders */}
      <Panel
        title="Fee and cancellation policies"
        description="Commercial policy settings — currently placeholder values pending operations sign-off."
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <FormField label="Fee payer" hint="Placeholder pending operations decision.">
            <Select
              value={settings.feePayer || 'customer'}
              onChange={(e) => setSettings({ ...settings, feePayer: e.target.value })}
            >
              <option value="customer">Customer</option>
              <option value="technician">Technician</option>
              <option value="split">Split equally</option>
            </Select>
          </FormField>

          <FormField
            label="Free cancellation window (min)"
            hint="Placeholder pending operations decision."
          >
            <Input
              type="number"
              min={0}
              value={settings.cancellationPolicy?.freeCancelWindowMinutes ?? 15}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  cancellationPolicy: {
                    ...settings.cancellationPolicy,
                    freeCancelWindowMinutes: Number(e.target.value),
                  },
                })
              }
            />
          </FormField>

          <FormField
            label="Late cancellation fee (%)"
            hint="Placeholder pending operations decision."
          >
            <Input
              type="number"
              min={0}
              max={100}
              value={settings.cancellationPolicy?.lateCancelFeePercent ?? 10}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  cancellationPolicy: {
                    ...settings.cancellationPolicy,
                    lateCancelFeePercent: Number(e.target.value),
                  },
                })
              }
            />
          </FormField>
        </div>
      </Panel>
    </form>
  );
}
