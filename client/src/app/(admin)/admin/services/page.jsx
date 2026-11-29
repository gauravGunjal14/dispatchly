'use client';

import { useState, useEffect, useCallback } from 'react';
import { apiClient } from '@/lib/api';
import { formatMoney, getPlatformCurrency } from '@/lib/format';
import {
  Panel,
  Tabs,
  StatusPill,
  Button,
  Modal,
  Input,
  Select,
  Textarea,
  FormField,
  Skeleton,
  EmptyState,
  ErrorState,
} from '@/components/ui';
import { Wrench, Plus, Edit3, Power, CheckCircle2, AlertCircle } from 'lucide-react';

const EMPTY_FORM = {
  category: 'plumbing',
  name: '',
  code: '',
  description: '',
  pricingType: 'fixed',
  basePrice: 800,
  minPrice: 500,
  maxPrice: 1500,
  estimatedDurationMin: 60,
  requiredSkillsText: 'pipe_repair, leak_detection',
};

export default function AdminServicesPage() {
  const currency = getPlatformCurrency();

  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingService, setEditingService] = useState(null);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState({ type: '', text: '' });
  const [formData, setFormData] = useState(EMPTY_FORM);

  const fetchServices = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiClient('/admin/services');
      if (res.success) {
        setServices(res.data?.services || []);
      } else {
        setError(res.message || 'Unable to load services.');
      }
    } catch (err) {
      setError(err.message || 'Unable to load services.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchServices();
  }, [fetchServices]);

  const openCreateModal = () => {
    setEditingService(null);
    setFormData(EMPTY_FORM);
    setIsModalOpen(true);
  };

  const openEditModal = (s) => {
    setEditingService(s);
    setFormData({
      category: s.category || 'plumbing',
      name: s.name || '',
      code: s.code || '',
      description: s.description || '',
      pricingType: s.pricingType || 'fixed',
      basePrice: s.basePrice || 0,
      minPrice: s.minPrice || 0,
      maxPrice: s.maxPrice || 0,
      estimatedDurationMin: s.estimatedDurationMin || 60,
      requiredSkillsText: (s.requirements?.requiredSkills || []).join(', '),
    });
    setIsModalOpen(true);
  };

  const handleSaveService = async (e) => {
    e.preventDefault();
    setSaving(true);
    setBanner({ type: '', text: '' });
    try {
      const requiredSkills = formData.requiredSkillsText
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);

      const payload = {
        category: formData.category,
        name: formData.name,
        code: formData.code.toUpperCase(),
        description: formData.description,
        pricingType: formData.pricingType,
        basePrice: Number(formData.basePrice),
        minPrice: Number(formData.minPrice),
        maxPrice: Number(formData.maxPrice),
        estimatedDurationMin: Number(formData.estimatedDurationMin),
        requirements: { requiredSkills },
      };

      const res = editingService
        ? await apiClient(`/admin/services/${editingService._id}`, {
            method: 'PUT',
            body: JSON.stringify(payload),
          })
        : await apiClient('/admin/services', {
            method: 'POST',
            body: JSON.stringify(payload),
          });

      if (res.success) {
        setBanner({
          type: 'success',
          text: editingService ? 'Service updated.' : 'New service created.',
        });
        setIsModalOpen(false);
        fetchServices();
      } else {
        setBanner({ type: 'error', text: res.message || 'Could not save service.' });
      }
    } catch (err) {
      setBanner({ type: 'error', text: err.message || 'Could not save service.' });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (id) => {
    setBanner({ type: '', text: '' });
    try {
      const res = await apiClient(`/admin/services/${id}`, { method: 'DELETE' });
      if (res.success) {
        setBanner({ type: 'success', text: res.message || 'Service status updated.' });
        fetchServices();
      } else {
        setBanner({ type: 'error', text: res.message || 'Failed to update service status.' });
      }
    } catch (err) {
      setBanner({ type: 'error', text: err.message || 'Failed to update service status.' });
    }
  };

  const formatPricing = (s) => {
    if (s.pricingType === 'fixed') return formatMoney(s.basePrice || 0, currency);
    if (s.pricingType === 'range') {
      return `${formatMoney(s.minPrice || 0, currency)} – ${formatMoney(s.maxPrice || 0, currency)}`;
    }
    return 'Requires quotation';
  };

  const filteredServices = services.filter(
    (s) => categoryFilter === 'all' || s.category === categoryFilter
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink">Services catalogue</h1>
          <p className="text-sm text-ink-muted mt-0.5">
            Manage dispatchable service types, pricing models, and required technician skills.
          </p>
        </div>

        <Button variant="primary" leftIcon={Plus} onClick={openCreateModal}>
          New service
        </Button>
      </div>

      <Tabs
        activeTab={categoryFilter}
        onChange={setCategoryFilter}
        tabs={[
          { value: 'all', label: 'All categories' },
          { value: 'plumbing', label: 'Plumbing' },
          { value: 'hvac', label: 'AC and HVAC' },
          { value: 'delivery', label: 'Delivery' },
        ]}
      />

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
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <Skeleton className="h-52 w-full" />
          <Skeleton className="h-52 w-full" />
          <Skeleton className="h-52 w-full" />
        </div>
      ) : error ? (
        <ErrorState title="Could not load services" message={error} onRetry={fetchServices} />
      ) : filteredServices.length === 0 ? (
        <Panel>
          <EmptyState
            icon={Wrench}
            title="No services in this category"
            description="Add a new service or switch category filters."
          />
        </Panel>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredServices.map((s) => (
            <Panel key={s._id} className={!s.isActive ? 'opacity-65' : ''}>
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-line">
                <div>
                  <span className="text-xs font-medium text-ink-muted capitalize">
                    {s.category === 'hvac' ? 'AC and HVAC' : s.category}
                  </span>
                  <h3 className="text-base font-semibold text-ink mt-0.5">{s.name}</h3>
                  <span className="font-mono text-xs text-ink-subtle">{s.code}</span>
                </div>
                <StatusPill status={s.isActive ? 'active' : 'inactive'} />
              </div>

              <p className="text-sm text-ink-muted py-3 line-clamp-2 min-h-[3.25rem]">
                {s.description || 'No description provided.'}
              </p>

              <div className="rounded-lg border border-line bg-concrete-subtle p-3 space-y-1.5 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-ink-muted">Pricing</span>
                  <span className="font-semibold text-ink tabular-nums">{formatPricing(s)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-ink-muted">Estimated duration</span>
                  <span className="font-medium text-ink tabular-nums">
                    {s.estimatedDurationMin || 60} min
                  </span>
                </div>
              </div>

              {s.requirements?.requiredSkills?.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-3">
                  {s.requirements.requiredSkills.map((sk) => (
                    <span
                      key={sk}
                      className="rounded border border-line bg-surface px-2 py-0.5 font-mono text-xs text-ink-muted"
                    >
                      {sk}
                    </span>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-2 pt-4 mt-4 border-t border-line">
                <Button
                  variant="secondary"
                  size="sm"
                  className="flex-1"
                  onClick={() => openEditModal(s)}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Edit
                </Button>
                <Button
                  variant={s.isActive ? 'ghost' : 'secondary'}
                  size="sm"
                  onClick={() => handleToggleActive(s._id)}
                  title={s.isActive ? 'Deactivate service' : 'Activate service'}
                >
                  <Power className="w-3.5 h-3.5" />
                  {s.isActive ? 'Disable' : 'Enable'}
                </Button>
              </div>
            </Panel>
          ))}
        </div>
      )}

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingService ? 'Edit service' : 'Create service'}
        description="Configure pricing model, duration estimate, and required skills for dispatch matching."
      >
        <form onSubmit={handleSaveService} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Category" required>
              <Select
                value={formData.category}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
              >
                <option value="plumbing">Plumbing</option>
                <option value="hvac">AC and HVAC</option>
                <option value="delivery">Delivery</option>
              </Select>
            </FormField>

            <FormField label="Service code" required>
              <Input
                required
                value={formData.code}
                onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                placeholder="PLUMB_LEAK_REPAIR"
                disabled={Boolean(editingService)}
              />
            </FormField>
          </div>

          <FormField label="Service name" required>
            <Input
              required
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              placeholder="Emergency pipe leak repair"
            />
          </FormField>

          <FormField label="Description">
            <Textarea
              rows={2}
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              placeholder="Short description shown to customers..."
            />
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Pricing model" required>
              <Select
                value={formData.pricingType}
                onChange={(e) => setFormData({ ...formData, pricingType: e.target.value })}
              >
                <option value="fixed">Fixed price</option>
                <option value="range">Range estimate</option>
                <option value="quotation">Quotation required</option>
              </Select>
            </FormField>

            <FormField label="Estimated duration (min)" required>
              <Input
                type="number"
                required
                min={15}
                value={formData.estimatedDurationMin}
                onChange={(e) =>
                  setFormData({ ...formData, estimatedDurationMin: e.target.value })
                }
              />
            </FormField>
          </div>

          {formData.pricingType === 'fixed' && (
            <FormField label={`Fixed price (${currency})`} required>
              <Input
                type="number"
                required
                min={0}
                value={formData.basePrice}
                onChange={(e) => setFormData({ ...formData, basePrice: e.target.value })}
              />
            </FormField>
          )}

          {formData.pricingType === 'range' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label={`Minimum price (${currency})`} required>
                <Input
                  type="number"
                  required
                  min={0}
                  value={formData.minPrice}
                  onChange={(e) => setFormData({ ...formData, minPrice: e.target.value })}
                />
              </FormField>
              <FormField label={`Maximum price (${currency})`} required>
                <Input
                  type="number"
                  required
                  min={0}
                  value={formData.maxPrice}
                  onChange={(e) => setFormData({ ...formData, maxPrice: e.target.value })}
                />
              </FormField>
            </div>
          )}

          <FormField
            label="Required skills"
            hint="Comma-separated skill codes used by dispatch eligibility checks."
          >
            <Input
              value={formData.requiredSkillsText}
              onChange={(e) =>
                setFormData({ ...formData, requiredSkillsText: e.target.value })
              }
              placeholder="pipe_repair, leak_detection"
            />
          </FormField>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              {editingService ? 'Save changes' : 'Create service'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
