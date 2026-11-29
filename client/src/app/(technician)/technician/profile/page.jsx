'use client';

import React, { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { apiClient, getApiBaseUrl } from '@/lib/api';
import { DEFAULT_MAP_CENTER } from '@/lib/config';
import {
  Button,
  Panel,
  Stepper,
  StatusPill,
  Input,
  Select,
  Textarea,
  Skeleton,
  ErrorState,
} from '@/components/ui';
import { Upload, Wrench, Snowflake, Truck, FileText, ArrowLeft, ArrowRight, Save } from 'lucide-react';

const BrandMap = dynamic(() => import('@/components/map/BrandMap'), { ssr: false });

const STEPS = [
  { title: 'Services & skills' },
  { title: 'Service area' },
  { title: 'Vehicle' },
  { title: 'Documents' },
];

export default function TechnicianProfilePage() {
  const [activeStep, setActiveStep] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [feedback, setFeedback] = useState({ text: '', type: '' });

  const [profile, setProfile] = useState(null);
  const [categories, setCategories] = useState(['plumbing']);
  const [skillsText, setSkillsText] = useState('pipe_repair, drain_cleaning');
  const [qualificationsText, setQualificationsText] = useState('');
  const [experienceYears, setExperienceYears] = useState(3);
  const [serviceCenter, setServiceCenter] = useState(DEFAULT_MAP_CENTER.coordinates);
  const [radiusKm, setRadiusKm] = useState(10);
  const [vehicleType, setVehicleType] = useState('none');
  const [packageCapacityKg, setPackageCapacityKg] = useState(0);
  const [workingHours, setWorkingHours] = useState({
    start: '08:00',
    end: '20:00',
    days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  });
  const [documents, setDocuments] = useState([]);
  const [docType, setDocType] = useState('id_proof');
  const [selectedFile, setSelectedFile] = useState(null);

  const fetchProfile = async () => {
    try {
      setLoading(true);
      setLoadError('');
      const res = await apiClient('/technicians/me/profile');
      if (res.success && res.data) {
        const p = res.data.profile;
        setProfile(p);
        setCategories(p.serviceCategories?.length ? p.serviceCategories : ['plumbing']);
        setSkillsText((p.skills || []).join(', '));
        setQualificationsText((p.qualifications || []).join(', '));
        setExperienceYears(p.experienceYears ?? 1);
        if (p.serviceArea?.center?.coordinates) setServiceCenter(p.serviceArea.center.coordinates);
        if (p.serviceArea?.radiusKm) setRadiusKm(p.serviceArea.radiusKm);
        setVehicleType(p.vehicleType || 'none');
        setPackageCapacityKg(p.packageCapacityKg || 0);
        if (p.workingHours) setWorkingHours(p.workingHours);
        setDocuments(res.data.documents || []);
      }
    } catch (err) {
      setLoadError(err.message || 'Failed to load technician profile');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProfile();
  }, []);

  const handleCategoryToggle = (cat) => {
    if (categories.includes(cat)) {
      if (categories.length > 1) setCategories(categories.filter((c) => c !== cat));
    } else {
      setCategories([...categories, cat]);
    }
  };

  const handleUploadDocument = async (fileToUpload = selectedFile) => {
    if (!fileToUpload) return;
    setUploading(true);
    setFeedback({ text: '', type: '' });

    try {
      const formData = new FormData();
      formData.append('file', fileToUpload);
      formData.append('docType', docType);

      const token = localStorage.getItem('dispatchly_access_token');
      const res = await fetch(`${getApiBaseUrl()}/technicians/me/documents`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Document upload failed');

      setSelectedFile(null);
      setFeedback({ text: 'Document uploaded and queued for review.', type: 'success' });
      await fetchProfile();
    } catch (err) {
      setFeedback({ text: err.message || 'Document upload failed', type: 'error' });
    } finally {
      setUploading(false);
    }
  };

  const handleSaveProfile = async (e) => {
    if (e) e.preventDefault();
    setSaving(true);
    setFeedback({ text: '', type: '' });

    try {
      const skills = skillsText.split(',').map((s) => s.trim()).filter(Boolean);
      const qualifications = qualificationsText.split(',').map((q) => q.trim()).filter(Boolean);

      if (skills.length === 0) {
        setFeedback({ text: 'Enter at least one skill (for example pipe_repair).', type: 'error' });
        setSaving(false);
        return;
      }

      const payload = {
        serviceCategories: categories,
        skills,
        qualifications,
        experienceYears: Number(experienceYears),
        serviceArea: {
          center: { type: 'Point', coordinates: serviceCenter },
          radiusKm: Number(radiusKm),
        },
        vehicleType,
        packageCapacityKg: Number(packageCapacityKg),
        workingHours,
      };

      const res = await apiClient('/technicians/me/profile', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });

      if (selectedFile) {
        await handleUploadDocument(selectedFile);
      }

      if (res.success) {
        setFeedback({ text: 'Profile saved.', type: 'success' });
        await fetchProfile();
      }
    } catch (err) {
      setFeedback({ text: err.message || 'Could not save profile', type: 'error' });
    } finally {
      setSaving(false);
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
      setFeedback({ text: err.message || 'Could not download document', type: 'error' });
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-12 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (loadError) {
    return <ErrorState message={loadError} onRetry={fetchProfile} />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="font-headline font-bold text-2xl text-ink">Profile and onboarding</h1>
          <p className="text-sm text-ink/70 mt-0.5">
            Set your trades, coverage area, vehicle capacity, and verification documents.
          </p>
        </div>
        {profile && <StatusPill status={profile.verificationStatus} />}
      </div>

      <Panel>
        <div className="pb-6 border-b border-line mb-6">
          <Stepper steps={STEPS} currentStep={activeStep} onStepClick={setActiveStep} />
        </div>

        {feedback.text && (
          <div
            className={`mb-5 p-3.5 rounded-control border text-sm ${
              feedback.type === 'success'
                ? 'bg-status-success-tint border-status-success/40 text-status-success-text'
                : 'bg-status-danger-tint border-status-danger/40 text-status-danger-text'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Step 1: Services & skills */}
        {activeStep === 1 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-base font-bold text-ink">Service categories</h2>
              <p className="text-xs text-ink/70 mt-0.5">Select the categories you are qualified to handle.</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { id: 'plumbing', label: 'Plumbing', icon: Wrench },
                { id: 'hvac', label: 'AC and HVAC', icon: Snowflake },
                { id: 'delivery', label: 'Urgent delivery', icon: Truck },
              ].map(({ id, label, icon: Icon }) => {
                const selected = categories.includes(id);
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleCategoryToggle(id)}
                    className={`p-4 rounded-panel border text-left flex items-center gap-3 transition ${
                      selected ? 'bg-ink text-white border-ink' : 'bg-white text-ink border-line hover:bg-concrete'
                    }`}
                  >
                    <Icon className="w-5 h-5 flex-shrink-0" strokeWidth={1.75} />
                    <span className="text-sm font-semibold">{label}</span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Experience (years)"
                type="number"
                min="0"
                max="50"
                value={experienceYears}
                onChange={(e) => setExperienceYears(e.target.value)}
              />
              <Input
                label="Certifications (comma-separated)"
                value={qualificationsText}
                onChange={(e) => setQualificationsText(e.target.value)}
                placeholder="e.g. Licensed Plumber, HVAC Certified"
              />
            </div>

            <Textarea
              label="Technical skills (comma-separated)"
              rows={3}
              required
              value={skillsText}
              onChange={(e) => setSkillsText(e.target.value)}
              hint="Used by dispatch matching to pair you with matching jobs."
            />
          </div>
        )}

        {/* Step 2: Service area */}
        {activeStep === 2 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-base font-bold text-ink">Service area</h2>
              <p className="text-xs text-ink/70 mt-0.5">
                Click or drag the pin to set your hub center, and adjust your coverage radius.
              </p>
            </div>

            <BrandMap
              mode="service-area"
              center={serviceCenter}
              radiusKm={radiusKm}
              onLocationChange={setServiceCenter}
              onRadiusChange={setRadiusKm}
            />

            <div className="p-3 rounded-control border border-line bg-concrete text-xs text-ink/80 tabular-nums">
              Hub coordinates: {serviceCenter[1].toFixed(4)}, {serviceCenter[0].toFixed(4)} &bull; Radius: {radiusKm} km
            </div>
          </div>
        )}

        {/* Step 3: Vehicle */}
        {activeStep === 3 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-base font-bold text-ink">Vehicle and capacity</h2>
              <p className="text-xs text-ink/70 mt-0.5">
                Required for delivery jobs and carrying parts.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Select
                label="Vehicle type"
                value={vehicleType}
                onChange={(e) => setVehicleType(e.target.value)}
                options={[
                  { value: 'none', label: 'None / on foot' },
                  { value: 'bicycle', label: 'Bicycle' },
                  { value: 'motorcycle', label: 'Motorcycle' },
                  { value: 'car', label: 'Car' },
                  { value: 'van', label: 'Small van' },
                  { value: 'pickup', label: 'Pickup truck' },
                ]}
              />
              <Input
                label="Package capacity (kg)"
                type="number"
                min="0"
                value={packageCapacityKg}
                onChange={(e) => setPackageCapacityKg(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Shift start time"
                type="time"
                value={workingHours.start}
                onChange={(e) => setWorkingHours({ ...workingHours, start: e.target.value })}
              />
              <Input
                label="Shift end time"
                type="time"
                value={workingHours.end}
                onChange={(e) => setWorkingHours({ ...workingHours, end: e.target.value })}
              />
            </div>
          </div>
        )}

        {/* Step 4: Documents */}
        {activeStep === 4 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-base font-bold text-ink">Verification documents</h2>
              <p className="text-xs text-ink/70 mt-0.5">
                Upload government ID and trade license documents for operations approval.
              </p>
            </div>

            <div className="p-4 rounded-panel border border-line bg-concrete/60 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Select
                  label="Document type"
                  value={docType}
                  onChange={(e) => setDocType(e.target.value)}
                  options={[
                    { value: 'id_proof', label: 'Government ID proof' },
                    { value: 'trade_license', label: 'Trade license' },
                    { value: 'vehicle_registration', label: 'Vehicle registration' },
                    { value: 'insurance', label: 'Insurance certificate' },
                  ]}
                />
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-ink">Select file (PDF, JPG, PNG)</label>
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                    className="block w-full text-xs text-ink file:mr-3 file:py-2 file:px-3 file:rounded-control file:border file:border-line file:text-xs file:font-semibold file:bg-white file:text-ink hover:file:bg-concrete"
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={Upload}
                  disabled={!selectedFile}
                  loading={uploading}
                  onClick={() => handleUploadDocument(selectedFile)}
                >
                  Upload document
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-ink">Uploaded documents ({documents.length})</h3>
              {documents.length === 0 ? (
                <p className="text-xs text-ink/60 p-4 rounded-control border border-line bg-white">
                  No documents uploaded yet.
                </p>
              ) : (
                <div className="divide-y divide-line border border-line rounded-panel bg-white overflow-hidden">
                  {documents.map((doc) => (
                    <div key={doc._id} className="p-3.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText className="w-4 h-4 text-ink/60 flex-shrink-0" />
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-ink truncate">{doc.originalName}</div>
                          <div className="text-xs text-ink/60">{doc.docType.replace(/_/g, ' ')}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 flex-shrink-0">
                        <StatusPill status={doc.status || 'pending'} />
                        <button
                          type="button"
                          onClick={() => handleDownloadDoc(doc._id, doc.originalName)}
                          className="text-xs font-semibold text-ink underline"
                        >
                          Download
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Step Navigation */}
        <div className="pt-6 mt-6 border-t border-line flex items-center justify-between gap-3">
          <Button
            variant="outline"
            size="md"
            leftIcon={ArrowLeft}
            disabled={activeStep <= 1}
            onClick={() => setActiveStep((s) => Math.max(1, s - 1))}
          >
            Back
          </Button>

          <div className="flex items-center gap-2">
            {activeStep < 4 ? (
              <Button
                variant="primary"
                size="md"
                rightIcon={ArrowRight}
                onClick={() => setActiveStep((s) => Math.min(4, s + 1))}
              >
                Continue
              </Button>
            ) : (
              <Button
                variant="primary"
                size="md"
                leftIcon={Save}
                loading={saving}
                onClick={handleSaveProfile}
              >
                Save profile
              </Button>
            )}
          </div>
        </div>
      </Panel>
    </div>
  );
}
