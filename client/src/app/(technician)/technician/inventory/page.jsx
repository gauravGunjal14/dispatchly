'use client';

import React, { useState, useEffect } from 'react';
import { apiClient } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import {
  Button,
  Panel,
  StatCard,
  StatusPill,
  Table,
  Modal,
  Input,
  Select,
  Skeleton,
  EmptyState,
  ErrorState,
} from '@/components/ui';
import { Package, Plus, Edit2, Trash2, Search } from 'lucide-react';

export default function TechnicianInventoryPage() {
  const [items, setItems] = useState([]);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState({ text: '', type: '' });
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState('ALL');

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    category: 'Plumbing',
    partCode: '',
    quantity: 10,
    reservedQuantity: 0,
    unit: 'pcs',
    unitCost: 250,
    lowStockThreshold: 5,
  });

  const fetchData = async () => {
    try {
      setLoading(true);
      setError('');
      const [profileRes, invRes] = await Promise.all([
        apiClient('/technicians/me/profile'),
        apiClient('/technicians/me/inventory'),
      ]);
      if (profileRes.success) setProfile(profileRes.data?.profile);
      if (invRes.success) setItems(invRes.data?.items || []);
    } catch (err) {
      setError(err.message || 'Failed to load parts inventory');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const openAddModal = () => {
    setEditingItem(null);
    setFormData({
      name: '',
      category: profile?.serviceCategories?.includes('hvac') ? 'HVAC' : 'Plumbing',
      partCode: '',
      quantity: 10,
      reservedQuantity: 0,
      unit: 'pcs',
      unitCost: 250,
      lowStockThreshold: 5,
    });
    setIsModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setFormData({
      name: item.name,
      category: item.category,
      partCode: item.partCode,
      quantity: item.quantity,
      reservedQuantity: item.reservedQuantity || 0,
      unit: item.unit || 'pcs',
      unitCost: item.unitCost || 0,
      lowStockThreshold: item.lowStockThreshold || 5,
    });
    setIsModalOpen(true);
  };

  const handleSaveItem = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFeedback({ text: '', type: '' });

    try {
      const payload = {
        ...formData,
        quantity: Number(formData.quantity),
        reservedQuantity: Number(formData.reservedQuantity),
        unitCost: Number(formData.unitCost),
        lowStockThreshold: Number(formData.lowStockThreshold),
      };

      if (editingItem) {
        const res = await apiClient(`/technicians/me/inventory/${editingItem._id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        if (res.success) {
          setFeedback({ text: 'Part updated.', type: 'success' });
          setIsModalOpen(false);
          fetchData();
        }
      } else {
        const res = await apiClient('/technicians/me/inventory', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        if (res.success) {
          setFeedback({ text: 'Part added to van stock.', type: 'success' });
          setIsModalOpen(false);
          fetchData();
        }
      }
    } catch (err) {
      setFeedback({ text: err.message || 'Could not save part', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteItem = async (id) => {
    try {
      const res = await apiClient(`/technicians/me/inventory/${id}`, { method: 'DELETE' });
      if (res.success) {
        setItems((prev) => prev.filter((i) => i._id !== id));
        setFeedback({ text: 'Part removed from inventory.', type: 'success' });
      }
    } catch (err) {
      setFeedback({ text: err.message || 'Could not remove part', type: 'error' });
    }
  };

  const filteredItems = items.filter((item) => {
    const matchesSearch =
      item.name.toLowerCase().includes(search.toLowerCase()) ||
      item.partCode.toLowerCase().includes(search.toLowerCase());
    const matchesCat = filterCat === 'ALL' || item.category === filterCat;
    return matchesSearch && matchesCat;
  });

  const totalUnits = items.reduce((sum, i) => sum + (i.quantity || 0), 0);
  const lowStockCount = items.filter((i) => i.quantity - (i.reservedQuantity || 0) <= (i.lowStockThreshold || 5)).length;

  const columns = [
    {
      key: 'name',
      header: 'Part',
      render: (_, item) => (
        <div>
          <div className="font-semibold text-ink">{item.name}</div>
          <div className="text-xs font-mono text-ink/60">{item.partCode}</div>
        </div>
      ),
    },
    { key: 'category', header: 'Category' },
    {
      key: 'quantity',
      header: 'Available',
      align: 'right',
      render: (_, item) => {
        const available = Math.max(0, (item.quantity || 0) - (item.reservedQuantity || 0));
        return (
          <span className="font-semibold tabular-nums">
            {available} {item.unit || 'pcs'}
          </span>
        );
      },
    },
    {
      key: 'unitCost',
      header: 'Unit cost',
      align: 'right',
      render: (val) => <span className="tabular-nums">{formatMoney(val || 0)}</span>,
    },
    {
      key: 'status',
      header: 'Stock status',
      render: (_, item) => {
        const available = Math.max(0, (item.quantity || 0) - (item.reservedQuantity || 0));
        const isLow = available <= (item.lowStockThreshold || 5);
        return (
          <StatusPill
            variant={isLow ? 'warning' : 'success'}
            label={isLow ? 'Low stock' : 'In stock'}
          />
        );
      },
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (_, item) => (
        <div className="inline-flex items-center gap-1">
          <Button variant="ghost" size="sm" onClick={() => openEditModal(item)} aria-label={`Edit ${item.name}`}>
            <Edit2 className="w-3.5 h-3.5" />
          </Button>
          <Button variant="ghost" size="sm" onClick={() => handleDeleteItem(item._id)} aria-label={`Delete ${item.name}`}>
            <Trash2 className="w-3.5 h-3.5 text-status-danger" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-headline font-bold text-2xl text-ink">Van parts inventory</h1>
          <p className="text-sm text-ink/70 mt-0.5">
            Keep stock accurate so you match jobs requiring parts on hand.
          </p>
        </div>
        <Button variant="primary" size="md" leftIcon={Plus} onClick={openAddModal}>
          Add part
        </Button>
      </div>

      {/* Totals */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Part types" value={items.length} sublabel="Tracked SKUs" />
        <StatCard label="Total units" value={totalUnits} sublabel="On-hand inventory" />
        <StatCard
          label="Low stock items"
          value={lowStockCount}
          sublabel={lowStockCount > 0 ? 'Restock recommended' : 'All parts stocked'}
        />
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

      {/* Search & Filter */}
      <Panel>
        <div className="flex flex-col sm:flex-row gap-3 mb-4">
          <div className="flex-1">
            <Input
              leftIcon={Search}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by part name or code"
            />
          </div>
          <div className="w-full sm:w-48">
            <Select
              value={filterCat}
              onChange={(e) => setFilterCat(e.target.value)}
              options={[
                { value: 'ALL', label: 'All categories' },
                { value: 'Plumbing', label: 'Plumbing' },
                { value: 'HVAC', label: 'AC and HVAC' },
                { value: 'General', label: 'General' },
              ]}
            />
          </div>
        </div>

        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={fetchData} />
        ) : filteredItems.length === 0 ? (
          <EmptyState
            icon={Package}
            title="No parts found"
            description="Add parts from your van so you remain eligible for jobs with part requirements."
          />
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block">
              <Table columns={columns} data={filteredItems} />
            </div>

            {/* Mobile Stacked Cards */}
            <div className="md:hidden divide-y divide-line border border-line rounded-panel overflow-hidden">
              {filteredItems.map((item) => {
                const available = Math.max(0, (item.quantity || 0) - (item.reservedQuantity || 0));
                const isLow = available <= (item.lowStockThreshold || 5);
                return (
                  <div key={item._id} className="p-4 bg-white space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-sm text-ink">{item.name}</div>
                        <div className="text-xs font-mono text-ink/60">{item.partCode}</div>
                      </div>
                      <StatusPill
                        variant={isLow ? 'warning' : 'success'}
                        label={isLow ? 'Low stock' : 'In stock'}
                      />
                    </div>
                    <div className="flex items-center justify-between text-xs text-ink/80">
                      <span>
                        Available: <strong className="tabular-nums">{available} {item.unit || 'pcs'}</strong>
                      </span>
                      <span className="tabular-nums font-semibold">{formatMoney(item.unitCost || 0)}</span>
                    </div>
                    <div className="flex justify-end gap-2 pt-1">
                      <Button variant="outline" size="sm" onClick={() => openEditModal(item)}>
                        Edit
                      </Button>
                      <Button variant="danger" size="sm" onClick={() => handleDeleteItem(item._id)}>
                        Remove
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </Panel>

      {/* Add/Edit Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingItem ? 'Edit part' : 'Add part to van'}
      >
        <form onSubmit={handleSaveItem} className="space-y-4">
          <Input
            label="Part name"
            required
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            placeholder='e.g. Brass Ball Valve 3/4"'
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Part code"
              required
              value={formData.partCode}
              onChange={(e) => setFormData({ ...formData, partCode: e.target.value.toUpperCase() })}
              placeholder="VALVE_BALL_34"
            />
            <Select
              label="Category"
              value={formData.category}
              onChange={(e) => setFormData({ ...formData, category: e.target.value })}
              options={[
                { value: 'Plumbing', label: 'Plumbing' },
                { value: 'HVAC', label: 'HVAC' },
                { value: 'General', label: 'General' },
              ]}
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Input
              label="Quantity"
              type="number"
              min="0"
              required
              value={formData.quantity}
              onChange={(e) => setFormData({ ...formData, quantity: e.target.value })}
            />
            <Input
              label="Low threshold"
              type="number"
              min="0"
              value={formData.lowStockThreshold}
              onChange={(e) => setFormData({ ...formData, lowStockThreshold: e.target.value })}
            />
            <Input
              label="Unit cost"
              type="number"
              min="0"
              value={formData.unitCost}
              onChange={(e) => setFormData({ ...formData, unitCost: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="md" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="md" loading={saving}>
              {editingItem ? 'Save changes' : 'Add part'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
