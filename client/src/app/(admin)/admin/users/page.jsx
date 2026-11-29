'use client';

import React, { useState, useEffect } from 'react';
import { apiClient } from '@/lib/api';
import { formatDate } from '@/lib/format';
import {
  Button,
  Panel,
  StatusPill,
  Table,
  Pagination,
  Modal,
  Input,
  Select,
  Textarea,
  Skeleton,
  EmptyState,
  ErrorState,
} from '@/components/ui';
import { Users, Search } from 'lucide-react';

export default function AdminUsersPage() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [feedback, setFeedback] = useState({ text: '', type: '' });
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, pages: 1 });

  const [targetUser, setTargetUser] = useState(null);
  const [reason, setReason] = useState('Administrative review');
  const [actionLoading, setActionLoading] = useState(false);

  const fetchUsers = async () => {
    try {
      setLoading(true);
      setError('');
      const params = new URLSearchParams({ page: String(page), limit: '15' });
      if (roleFilter && roleFilter !== 'ALL') params.append('role', roleFilter);
      if (statusFilter) params.append('status', statusFilter);
      if (search.trim()) params.append('search', search.trim());

      const res = await apiClient(`/admin/users?${params.toString()}`);
      if (res.success && res.data) {
        setUsers(res.data.users || []);
        setPagination(res.data.pagination || { total: 0, pages: 1 });
      }
    } catch (err) {
      setError(err.message || 'Failed to load users');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, [page, roleFilter, statusFilter]);

  const handleToggleConfirm = async (e) => {
    e.preventDefault();
    if (!targetUser) return;
    const nextStatus = !targetUser.isActive;
    setActionLoading(true);
    try {
      const res = await apiClient(`/admin/users/${targetUser._id}/toggle-status`, {
        method: 'PUT',
        body: JSON.stringify({ isActive: nextStatus, reason: reason.trim() || 'Administrative review' }),
      });
      if (res.success) {
        setFeedback({
          text: `${targetUser.name} has been ${nextStatus ? 'reactivated' : 'deactivated'}.`,
          type: 'success',
        });
        setTargetUser(null);
        await fetchUsers();
      }
    } catch (err) {
      setFeedback({ text: err.message || 'Could not update user status', type: 'error' });
    } finally {
      setActionLoading(false);
    }
  };

  const columns = [
    {
      key: 'name',
      header: 'User',
      render: (_, u) => (
        <div>
          <div className="font-semibold text-ink">{u.name}</div>
          <div className="text-xs text-ink/60">{u.email}</div>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Role',
      render: (val) => <span className="capitalize font-medium">{val}</span>,
    },
    {
      key: 'phone',
      header: 'Phone',
      render: (val) => <span className="tabular-nums text-ink/80">{val || '—'}</span>,
    },
    {
      key: 'isActive',
      header: 'Account status',
      render: (val) => (
        <StatusPill variant={val !== false ? 'success' : 'danger'} label={val !== false ? 'Active' : 'Deactivated'} />
      ),
    },
    {
      key: 'createdAt',
      header: 'Joined',
      render: (val) => <span className="text-ink/70">{formatDate(val)}</span>,
    },
    {
      key: 'actions',
      header: 'Action',
      align: 'right',
      render: (_, u) => (
        <Button
          variant={u.isActive !== false ? 'outline' : 'secondary'}
          size="sm"
          onClick={() => {
            setReason('Administrative review');
            setTargetUser(u);
          }}
        >
          {u.isActive !== false ? 'Deactivate' : 'Reactivate'}
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-headline font-bold text-2xl sm:text-3xl text-ink">Users directory</h1>
        <p className="text-sm text-ink/70 mt-0.5">
          Manage customer, technician, and admin accounts and session access.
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

      <Panel>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            fetchUsers();
          }}
          className="flex flex-col sm:flex-row gap-3 mb-4"
        >
          <div className="flex-1">
            <Input
              leftIcon={Search}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name or email"
            />
          </div>
          <div className="w-full sm:w-40">
            <Select
              aria-label="Role filter"
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value);
                setPage(1);
              }}
              options={[
                { value: 'ALL', label: 'All roles' },
                { value: 'customer', label: 'Customer' },
                { value: 'technician', label: 'Technician' },
                { value: 'admin', label: 'Admin' },
              ]}
            />
          </div>
          <div className="w-full sm:w-40">
            <Select
              aria-label="Status filter"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              options={[
                { value: '', label: 'All statuses' },
                { value: 'active', label: 'Active' },
                { value: 'inactive', label: 'Deactivated' },
              ]}
            />
          </div>
          <Button type="submit" variant="primary" size="md">
            Search
          </Button>
        </form>

        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={fetchUsers} />
        ) : users.length === 0 ? (
          <EmptyState icon={Users} title="No users found" description="Try adjusting your filters." />
        ) : (
          <>
            <Table columns={columns} data={users} />
            <Pagination
              currentPage={page}
              totalPages={pagination.pages}
              totalItems={pagination.total}
              onPageChange={setPage}
            />
          </>
        )}
      </Panel>

      <Modal
        isOpen={Boolean(targetUser)}
        onClose={() => setTargetUser(null)}
        title={`${targetUser?.isActive !== false ? 'Deactivate' : 'Reactivate'} ${targetUser?.name || 'user'}`}
      >
        <form onSubmit={handleToggleConfirm} className="space-y-4">
          <Textarea
            label="Audit reason (required)"
            required
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="md" onClick={() => setTargetUser(null)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant={targetUser?.isActive !== false ? 'danger' : 'primary'}
              size="md"
              loading={actionLoading}
            >
              Confirm
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
