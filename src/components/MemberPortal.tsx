import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  CreditCard,
  Download,
  Edit3,
  FileSpreadsheet,
  Globe,
  Mail,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { COUNTRIES_LIST, formatConvertedPrice } from '../data/initialData';
import {
  CurrencyCode,
  FeeConfig,
  FeedErrorRow,
  MemberProfile,
  NotificationLog,
  PaymentPurpose,
  VehicleListing,
} from '../types/marketplace';
import { formatFileSize, MAX_IMAGES_PER_LISTING, optimizeUploadedImage } from '../utils/imageOptimizer';
import { parseSellerVideoUrl } from '../utils/videoUrl';
import { PaymentPortalModal } from './PaymentPortalModal';
import { SellerVideoUrlField } from './SellerVideoUrlField';

interface MemberPortalProps {
  token: string;
  member: MemberProfile;
  feeConfig: FeeConfig;
  vehicles: VehicleListing[];
  vehicleTypes: string[];
  buyerCurrency: CurrencyCode;
  exchangeRates: Record<CurrencyCode, number>;
  adminEmail: string;
  onUpdateMember: (updated: MemberProfile) => void;
  onVehiclesSynced: () => Promise<void>;
  onVehicleTypesUpdated: (types: string[]) => void;
  onOpenSellModal: () => void;
  onSelectVehicle: (vehicle: VehicleListing) => void;
}

type PortalTab = 'inventory' | 'feed' | 'profile';

export const MemberPortal: React.FC<MemberPortalProps> = ({
  token,
  member,
  feeConfig,
  vehicles,
  vehicleTypes,
  buyerCurrency,
  exchangeRates,
  adminEmail,
  onUpdateMember,
  onVehiclesSynced,
  onVehicleTypesUpdated,
  onOpenSellModal,
  onSelectVehicle,
}) => {
  const [activeTab, setActiveTab] = useState<PortalTab>('feed');
  const [paymentModal, setPaymentModal] = useState<{
    purpose: PaymentPurpose;
    title: string;
    subtitle: string;
    amountUsd: number;
    vehicleId?: string;
  } | null>(null);

  // Profile & Logo Upload state
  const [companyName, setCompanyName] = useState(member.companyName || '');
  const [country, setCountry] = useState(member.country || 'United States');
  const [city, setCity] = useState(member.city || '');
  const [logoUrl, setLogoUrl] = useState(member.logoUrl || '');
  const [logoBusy, setLogoBusy] = useState(false);
  const [logoOptimizeNote, setLogoOptimizeNote] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');

  // Feed Auto-Fetch & CSV Upload state
  const [feedUrl, setFeedUrl] = useState(member.feedUrl || '');
  const [autoSyncEnabled, setAutoSyncEnabled] = useState(Boolean(member.autoSyncEnabled));
  const [csvText, setCsvText] = useState('');
  const [feedBusy, setFeedBusy] = useState(false);
  const [feedError, setFeedError] = useState('');
  const [lastSyncResult, setLastSyncResult] = useState<{
    importedCount: number;
    errorCount: number;
    errorRows: FeedErrorRow[];
    notification: NotificationLog | null;
  } | null>(null);
  const [notifications, setNotifications] = useState<NotificationLog[]>([]);

  // Local Listing Editor state
  const [editingVehicle, setEditingVehicle] = useState<VehicleListing | null>(null);
  const [editSaving, setEditSaving] = useState(false);
  const [editMsg, setEditMsg] = useState('');
  const [editImageBusy, setEditImageBusy] = useState(false);
  const [editImageOptimizeNote, setEditImageOptimizeNote] = useState('');
  const [newImageUrl, setNewImageUrl] = useState('');

  const myVehicles = useMemo(
    () => vehicles.filter((v) => v.ownerId === member.id),
    [vehicles, member.id]
  );

  const loadNotifications = useCallback(async () => {
    try {
      const res = await fetch('/api/member/notifications', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = (await res.json()) as { notifications: NotificationLog[] };
        setNotifications(data.notifications || []);
      }
    } catch {
      // ignore network failure
    }
  }, [token]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const handleLogoFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLogoBusy(true);
    setLogoOptimizeNote('');
    try {
      const optimized = await optimizeUploadedImage(file, {
        maxWidth: 512,
        maxHeight: 512,
        targetMaxBytes: 150 * 1024,
      });
      setLogoUrl(optimized.dataUrl);
      setLogoOptimizeNote(
        `Auto-resized logo: ${formatFileSize(optimized.originalBytes)} → ${formatFileSize(optimized.finalBytes)} (${optimized.width}×${optimized.height})`
      );
    } catch {
      setLogoOptimizeNote('Could not process that image file. Please try PNG, JPG, or WebP.');
    } finally {
      setLogoBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSaving(true);
    setProfileMsg('');
    try {
      const res = await fetch('/api/member/profile', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          companyName,
          country,
          city,
          logoUrl,
          feedUrl,
          autoSyncEnabled,
        }),
      });
      const data = await res.json();
      if (res.ok && data.member) {
        onUpdateMember(data.member);
        await onVehiclesSynced();
        setProfileMsg('Profile and dealership logo saved across all your listings.');
      } else {
        setProfileMsg(data.error || 'Could not update profile.');
      }
    } finally {
      setProfileSaving(false);
    }
  };

  const handleCsvFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCsvText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handleImportCsv = async () => {
    if (!csvText.trim()) {
      setFeedError('Please upload a .csv file or paste CSV rows first.');
      return;
    }
    setFeedBusy(true);
    setFeedError('');
    try {
      const res = await fetch('/api/member/feed/import-csv', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ csvText }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedError(data.error || 'CSV import failed.');
        return;
      }
      setLastSyncResult({
        importedCount: data.importedCount,
        errorCount: data.errorCount,
        errorRows: data.errorRows || [],
        notification: data.notification || null,
      });
      if (Array.isArray(data.vehicleTypes)) {
        onVehicleTypesUpdated(data.vehicleTypes);
      }
      await onVehiclesSynced();
      await loadNotifications();
    } catch {
      setFeedError('Network error importing CSV feed.');
    } finally {
      setFeedBusy(false);
    }
  };

  const handleFetchFeedUrl = async (targetUrl: string) => {
    if (!targetUrl.trim()) {
      setFeedError('Enter an external provider CSV URL or use the Sample Dealer Feed.');
      return;
    }
    setFeedBusy(true);
    setFeedError('');
    try {
      const res = await fetch('/api/member/feed/fetch-url', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ feedUrl: targetUrl.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedError(data.error || 'External feed fetch failed.');
        return;
      }
      setLastSyncResult({
        importedCount: data.importedCount,
        errorCount: data.errorCount,
        errorRows: data.errorRows || [],
        notification: data.notification || null,
      });
      if (Array.isArray(data.vehicleTypes)) {
        onVehicleTypesUpdated(data.vehicleTypes);
      }
      await onVehiclesSynced();
      await loadNotifications();
    } catch {
      setFeedError('Network error fetching external inventory feed.');
    } finally {
      setFeedBusy(false);
    }
  };

  const downloadCsvSpreadsheet = (csvContent: string, filename: string) => {
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleEditImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !editingVehicle) return;
    const remainingSlots = MAX_IMAGES_PER_LISTING - editingVehicle.images.length;
    e.target.value = '';
    if (remainingSlots <= 0) {
      setEditImageOptimizeNote(
        `Maximum ${MAX_IMAGES_PER_LISTING} images per listing reached. Remove a photo first to upload another.`
      );
      return;
    }

    const allSelected = Array.from(files);
    const selectedFiles = allSelected.slice(0, remainingSlots);
    const skippedCount = allSelected.length - selectedFiles.length;
    setEditImageBusy(true);
    setEditImageOptimizeNote('');
    try {
      let totalOrig = 0;
      let totalFinal = 0;
      const newUrls: string[] = [];
      for (const file of selectedFiles) {
        const optimized = await optimizeUploadedImage(file, {
          maxWidth: 1440,
          maxHeight: 1080,
          targetMaxBytes: 420 * 1024,
        });
        totalOrig += optimized.originalBytes;
        totalFinal += optimized.finalBytes;
        newUrls.push(optimized.dataUrl);
      }
      setEditingVehicle((prev) =>
        prev ? { ...prev, images: [...prev.images, ...newUrls].slice(0, MAX_IMAGES_PER_LISTING) } : null
      );
      const limitSuffix =
        skippedCount > 0
          ? ` (${skippedCount} extra file(s) skipped due to ${MAX_IMAGES_PER_LISTING}-image limit)`
          : '';
      setEditImageOptimizeNote(
        `Auto-resized ${newUrls.length} photo(s) under 450 KB each: ${formatFileSize(totalOrig)} → ${formatFileSize(totalFinal)}${limitSuffix}`
      );
    } catch {
      setEditImageOptimizeNote('Could not optimize one or more uploaded images.');
    } finally {
      setEditImageBusy(false);
    }
  };

  const handleSaveEditedVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingVehicle) return;
    setEditMsg('');

    let nextVideoUrl = editingVehicle.video360Url.trim();
    let nextVideoLabel = editingVehicle.video360Label;
    if (nextVideoUrl) {
      const parsedVideo = parseSellerVideoUrl(nextVideoUrl);
      if (!parsedVideo.isValid) {
        setEditMsg(parsedVideo.errorReason || 'Please enter a valid video URL.');
        return;
      }
      nextVideoUrl = parsedVideo.safeUrl || nextVideoUrl;
      nextVideoLabel =
        parsedVideo.kind === 'turntable'
          ? 'Seller-Provided 360° Orbit Reel'
          : `Seller Walkaround Video (${parsedVideo.providerName})`;
    }

    setEditSaving(true);
    try {
      const res = await fetch(`/api/listings/${encodeURIComponent(editingVehicle.id)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          stockNumber: editingVehicle.stockNumber,
          year: editingVehicle.year,
          make: editingVehicle.make,
          model: editingVehicle.model,
          trim: editingVehicle.trim || '',
          bodyType: editingVehicle.bodyType,
          exteriorColor: editingVehicle.exteriorColor,
          runningCondition: editingVehicle.runningCondition || '',
          price: editingVehicle.price,
          discountPrice: editingVehicle.discountPrice || 0,
          mileage: editingVehicle.mileage,
          mileageUnit: editingVehicle.mileageUnit,
          description: editingVehicle.description,
          images: editingVehicle.images,
          video360Url: nextVideoUrl,
          video360Label: nextVideoLabel,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.vehicleTypes)) {
          onVehicleTypesUpdated(data.vehicleTypes);
        }
        await onVehiclesSynced();
        setEditingVehicle(null);
        setEditMsg('Vehicle updated locally and synced online.');
      } else {
        const data = await res.json();
        setEditMsg(data.error || 'Could not save listing changes.');
      }
    } finally {
      setEditSaving(false);
    }
  };

  const handleDeleteVehicle = async (id: string) => {
    const res = await fetch(`/api/listings/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      await onVehiclesSynced();
      if (editingVehicle?.id === id) setEditingVehicle(null);
    }
  };

  return (
    <div className="mx-auto max-w-[1160px] space-y-6 py-4">
      {/* Header Banner with Member Logo */}
      <div
        className="flex flex-wrap items-center justify-between gap-4 border p-6"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-color)',
          borderRadius: 'var(--radius-card)',
        }}
      >
        <div className="flex items-center gap-4">
          {member.logoUrl ? (
            <img
              src={member.logoUrl}
              alt={`${member.companyName || member.fullName} logo`}
              className="h-14 w-14 rounded-lg object-cover border"
              style={{ borderColor: 'var(--border-color)' }}
            />
          ) : (
            <div
              className="flex h-14 w-14 items-center justify-center border rounded-lg"
              style={{
                backgroundColor: 'var(--bg-surface-alt)',
                borderColor: 'var(--border-color)',
              }}
            >
              <Building2 className="h-6 w-6" style={{ color: 'var(--accent)' }} />
            </div>
          )}

          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
              <span>@{member.username}</span>
              <span aria-hidden="true">·</span>
              <span>{member.accountType}</span>
              <span aria-hidden="true">·</span>
              <span>{member.city ? `${member.city}, ${member.country}` : member.country}</span>
            </div>
            <h1 className="font-display text-2xl" style={{ color: 'var(--text-primary)' }}>
              {member.companyName || member.fullName}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setPaymentModal({
                purpose: member.plan === 'annual' ? 'membership_annual' : 'membership_monthly',
                title:
                  member.plan === 'annual'
                    ? 'Activate Annual Dealer Membership'
                    : 'Activate Monthly Dealer Membership',
                subtitle: 'Direct payment to Marketplace Owner via Wise.com (or PayPal fallback)',
                amountUsd:
                  member.plan === 'annual' ? feeConfig.annualPlanUsd : feeConfig.monthlyPlanUsd,
              })
            }
            className="inline-flex items-center gap-1.5 border px-3.5 py-2 text-xs font-medium cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface-alt)',
              borderColor: 'var(--border-color)',
              color: 'var(--text-primary)',
              borderRadius: 'var(--radius-btn)',
            }}
          >
            <CreditCard className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
            <span>
              {member.status === 'active'
                ? 'Renew / Pay Plan'
                : `Pay ${member.plan === 'annual' ? 'Annual' : 'Monthly'} Plan`}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenSellModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium cursor-pointer"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-fg)',
              borderRadius: 'var(--radius-btn)',
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Single Vehicle</span>
          </button>
        </div>
      </div>

      {/* Portal Tabs */}
      <div
        className="inline-flex flex-wrap items-center gap-1 border p-1"
        style={{
          backgroundColor: 'var(--bg-surface-alt)',
          borderColor: 'var(--border-color)',
          borderRadius: 'var(--radius-btn)',
        }}
      >
        <button
          type="button"
          onClick={() => setActiveTab('feed')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium cursor-pointer whitespace-nowrap"
          style={{
            backgroundColor: activeTab === 'feed' ? 'var(--bg-surface)' : 'transparent',
            color: activeTab === 'feed' ? 'var(--text-primary)' : 'var(--text-muted)',
            borderRadius: 'calc(var(--radius-btn) - 2px)',
          }}
        >
          <FileSpreadsheet className="h-3.5 w-3.5" />
          <span>CSV & Auto-Fetch Feeds</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('inventory')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium cursor-pointer whitespace-nowrap"
          style={{
            backgroundColor: activeTab === 'inventory' ? 'var(--bg-surface)' : 'transparent',
            color: activeTab === 'inventory' ? 'var(--text-primary)' : 'var(--text-muted)',
            borderRadius: 'calc(var(--radius-btn) - 2px)',
          }}
        >
          <Edit3 className="h-3.5 w-3.5" />
          <span>Manage Listings Locally ({myVehicles.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('profile')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium cursor-pointer whitespace-nowrap"
          style={{
            backgroundColor: activeTab === 'profile' ? 'var(--bg-surface)' : 'transparent',
            color: activeTab === 'profile' ? 'var(--text-primary)' : 'var(--text-muted)',
            borderRadius: 'calc(var(--radius-btn) - 2px)',
          }}
        >
          <Building2 className="h-3.5 w-3.5" />
          <span>Dealership Logo & Profile</span>
        </button>
      </div>

      {/* TAB 1: CSV UPLOAD & PROVIDER AUTO-FETCH */}
      {activeTab === 'feed' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Automatic Provider / Website Feed Fetch */}
            <section
              className="border p-6 space-y-4"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-color)',
                borderRadius: 'var(--radius-card)',
              }}
            >
              <div className="space-y-1">
                <h2 className="font-display text-lg flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                  <Globe className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                  Automatic Website / Provider Feed Fetch
                </h2>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Connect your DMS or dealership website CSV feed URL. AutoGrid scans Stock Number, Year, Make, Model, Trim, Color, Running Condition, Price, and Discount Price.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                  Dealership / Provider CSV Feed URL
                </label>
                <input
                  type="text"
                  value={feedUrl}
                  onChange={(e) => setFeedUrl(e.target.value)}
                  placeholder="https://yourdealership.com/inventory-feed.csv"
                  className="w-full border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={feedBusy}
                  onClick={() => void handleFetchFeedUrl(feedUrl)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium cursor-pointer disabled:opacity-60"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-fg)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${feedBusy ? 'animate-spin' : ''}`} />
                  <span>Fetch & Sync Feed Now</span>
                </button>

                <button
                  type="button"
                  disabled={feedBusy}
                  onClick={() => {
                    setFeedUrl('/api/sample-dealer-feed.csv');
                    void handleFetchFeedUrl('/api/sample-dealer-feed.csv');
                  }}
                  className="inline-flex items-center gap-1.5 border px-3.5 py-2 text-xs font-medium cursor-pointer disabled:opacity-60"
                  style={{
                    backgroundColor: 'var(--bg-surface-alt)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  <span>Test Sample Dealer CSV</span>
                </button>
              </div>

              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                The sample feed includes discounted vehicles (showing Savings % badges) plus rows with missing fields & an unknown model so you can test the Error Spreadsheet workflow right away.
              </p>
            </section>

            {/* Manual CSV Upload */}
            <section
              className="border p-6 space-y-4"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-color)',
                borderRadius: 'var(--radius-card)',
              }}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <h2 className="font-display text-lg" style={{ color: 'var(--text-primary)' }}>
                    Manual CSV Inventory Upload
                  </h2>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Upload a CSV spreadsheet or paste rows below. Cars with missing fields or unknown models still go online while generating an Error Spreadsheet for evaluation.
                  </p>
                </div>

                <label
                  className="inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-surface-alt)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Choose .csv File</span>
                  <input type="file" accept=".csv,text/csv" onChange={handleCsvFileSelected} className="hidden" />
                </label>
              </div>

              <textarea
                rows={4}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder="Stock Number,Year,Make,Model,Trim,Color,Running Condition,Price,Discount Price&#10;STK-101,2024,Porsche,911,Carrera S,Chalk Gray,Runs & Drives,159000,141500"
                className="w-full border px-3 py-2 font-mono text-xs"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                  borderRadius: 'var(--radius-btn)',
                }}
              />

              <div className="flex items-center justify-between gap-3">
                <a
                  href="/api/sample-dealer-feed.csv"
                  download="sample-dealer-feed.csv"
                  className="text-xs underline"
                  style={{ color: 'var(--accent)' }}
                >
                  Download CSV Template
                </a>

                <button
                  type="button"
                  disabled={feedBusy}
                  onClick={() => void handleImportCsv()}
                  className="px-4 py-2 text-xs font-medium cursor-pointer disabled:opacity-60"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-fg)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                >
                  {feedBusy ? 'Processing Feed...' : 'Upload & Process CSV'}
                </button>
              </div>
            </section>
          </div>

          {feedError && (
            <div
              className="border px-4 py-3 text-xs font-medium"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: '#dc2626',
                color: '#dc2626',
                borderRadius: 'var(--radius-btn)',
              }}
            >
              {feedError}
            </div>
          )}

          {/* Latest Feed Sync Result & Error Spreadsheet */}
          {lastSyncResult && (
            <section
              className="border p-6 space-y-4"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-color)',
                borderRadius: 'var(--radius-card)',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-start gap-2.5">
                  {lastSyncResult.errorCount > 0 ? (
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                  ) : (
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                  )}
                  <div>
                    <h3 className="font-display text-lg" style={{ color: 'var(--text-primary)' }}>
                      Feed Processed: {lastSyncResult.importedCount} Vehicles Listed Online
                    </h3>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      {lastSyncResult.errorCount === 0
                        ? 'All required fields and vehicle models validated cleanly.'
                        : `${lastSyncResult.errorCount} row(s) had missing fields or unknown models. They remain listed online, and an Error Spreadsheet has been logged for Seller (${member.email}) and Admin (${adminEmail}).`}
                    </p>
                  </div>
                </div>

                {lastSyncResult.notification && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        downloadCsvSpreadsheet(
                          lastSyncResult.notification!.csvReportContent,
                          `feed-errors-${lastSyncResult.notification!.id}.csv`
                        )
                      }
                      className="inline-flex items-center gap-1.5 border px-3.5 py-2 text-xs font-medium cursor-pointer"
                      style={{
                        backgroundColor: 'var(--bg-surface-alt)',
                        borderColor: 'var(--border-color)',
                        color: 'var(--text-primary)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Download Error Spreadsheet (.csv)</span>
                    </button>

                    <a
                      href={`mailto:${encodeURIComponent(
                        `${member.email},${adminEmail}`
                      )}?subject=${encodeURIComponent(
                        `AutoGrid Feed Error Spreadsheet (${lastSyncResult.errorCount} items listed for review)`
                      )}&body=${encodeURIComponent(
                        `Feed Report:\n\n${lastSyncResult.notification.csvReportContent}`
                      )}`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium"
                      style={{
                        backgroundColor: 'var(--accent)',
                        color: 'var(--accent-fg)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    >
                      <Mail className="h-3.5 w-3.5" />
                      <span>Email Seller & Admin</span>
                    </a>
                  </div>
                )}
              </div>

              {lastSyncResult.errorRows.length > 0 && (
                <div className="overflow-x-auto border" style={{ borderColor: 'var(--border-color)', borderRadius: 'var(--radius-btn)' }}>
                  <table className="w-full text-left text-xs">
                    <thead style={{ backgroundColor: 'var(--bg-surface-alt)', color: 'var(--text-muted)' }}>
                      <tr>
                        <th className="px-3 py-2.5 font-medium">Row</th>
                        <th className="px-3 py-2.5 font-medium">Stock #</th>
                        <th className="px-3 py-2.5 font-medium">Year / Make / Model</th>
                        <th className="px-3 py-2.5 font-medium">Trim / Color</th>
                        <th className="px-3 py-2.5 font-medium">Price / Discount</th>
                        <th className="px-3 py-2.5 font-medium">Detected Errors</th>
                        <th className="px-3 py-2.5 font-medium">Site Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: 'var(--border-color)' }}>
                      {lastSyncResult.errorRows.map((row) => (
                        <tr key={`${row.rowNumber}-${row.listingId}`}>
                          <td className="px-3 py-2.5 tabular-nums">{row.rowNumber}</td>
                          <td className="px-3 py-2.5 font-mono">{row.stockNumber}</td>
                          <td className="px-3 py-2.5">
                            {row.year} {row.make} {row.model}
                          </td>
                          <td className="px-3 py-2.5">
                            {row.trim} / {row.color}
                          </td>
                          <td className="px-3 py-2.5 tabular-nums">
                            {row.price} {row.discountPrice !== '—' ? `→ ${row.discountPrice}` : ''}
                          </td>
                          <td className="px-3 py-2.5 font-medium text-amber-700">{row.errorSummary}</td>
                          <td className="px-3 py-2.5 font-medium text-emerald-700">
                            Listed Online
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* Notification History */}
          {notifications.length > 0 && (
            <section
              className="border p-5 space-y-3"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-color)',
                borderRadius: 'var(--radius-card)',
              }}
            >
              <h3 className="font-display text-base" style={{ color: 'var(--text-primary)' }}>
                Seller & Admin Error Spreadsheet History ({notifications.length})
              </h3>
              <div className="space-y-2">
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    className="flex flex-wrap items-center justify-between gap-3 border p-3 text-xs"
                    style={{
                      backgroundColor: 'var(--bg-surface-alt)',
                      borderColor: 'var(--border-color)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    <div className="space-y-0.5">
                      <p className="font-medium" style={{ color: 'var(--text-primary)' }}>
                        {n.deliveryStatus}
                      </p>
                      <p style={{ color: 'var(--text-muted)' }}>
                        {n.createdAt.slice(0, 16).replace('T', ' ')} · {n.errorCount} flagged of {n.totalImported} vehicles
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => downloadCsvSpreadsheet(n.csvReportContent, `errors-${n.id}.csv`)}
                      className="inline-flex items-center gap-1 border px-3 py-1.5 font-medium cursor-pointer"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-color)',
                        color: 'var(--text-primary)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Download CSV</span>
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 2: LOCAL LISTING MANAGEMENT */}
      {activeTab === 'inventory' && (
        <div className="space-y-6">
          {editMsg && (
            <div
              className="border px-4 py-3 text-xs font-medium"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--accent)',
                color: 'var(--accent)',
                borderRadius: 'var(--radius-btn)',
              }}
            >
              {editMsg}
            </div>
          )}

          {editingVehicle && (
            <form
              onSubmit={handleSaveEditedVehicle}
              className="border p-6 space-y-5"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--accent)',
                borderRadius: 'var(--radius-card)',
              }}
            >
              <div className="flex items-center justify-between gap-3 border-b pb-3" style={{ borderColor: 'var(--border-color)' }}>
                <h2 className="font-display text-lg" style={{ color: 'var(--text-primary)' }}>
                  Edit Listing Locally: {editingVehicle.title}
                </h2>
                <button
                  type="button"
                  onClick={() => setEditingVehicle(null)}
                  className="text-xs underline cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Close Editor
                </button>
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div>
                  <label className="block text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
                    Stock Number
                  </label>
                  <input
                    type="text"
                    value={editingVehicle.stockNumber || ''}
                    onChange={(e) =>
                      setEditingVehicle({ ...editingVehicle, stockNumber: e.target.value })
                    }
                    className="w-full border px-3 py-2 text-sm font-mono"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-color)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
                    Year
                  </label>
                  <input
                    type="number"
                    value={editingVehicle.year}
                    onChange={(e) =>
                      setEditingVehicle({ ...editingVehicle, year: Number(e.target.value) })
                    }
                    className="w-full border px-3 py-2 text-sm tabular-nums"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-color)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
                    Make
                  </label>
                  <input
                    type="text"
                    value={editingVehicle.make}
                    onChange={(e) =>
                      setEditingVehicle({ ...editingVehicle, make: e.target.value })
                    }
                    className="w-full border px-3 py-2 text-sm"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-color)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
                    Model
                  </label>
                  <input
                    type="text"
                    value={editingVehicle.model}
                    onChange={(e) =>
                      setEditingVehicle({ ...editingVehicle, model: e.target.value })
                    }
                    className="w-full border px-3 py-2 text-sm"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-color)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
                    Trim
                  </label>
                  <input
                    type="text"
                    value={editingVehicle.trim || ''}
                    onChange={(e) =>
                      setEditingVehicle({ ...editingVehicle, trim: e.target.value })
                    }
                    className="w-full border px-3 py-2 text-sm"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-color)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
                    Color
                  </label>
                  <input
                    type="text"
                    value={editingVehicle.exteriorColor}
                    onChange={(e) =>
                      setEditingVehicle({ ...editingVehicle, exteriorColor: e.target.value })
                    }
                    className="w-full border px-3 py-2 text-sm"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-color)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
                    Running Condition
                  </label>
                  <input
                    type="text"
                    value={editingVehicle.runningCondition || ''}
                    onChange={(e) =>
                      setEditingVehicle({ ...editingVehicle, runningCondition: e.target.value })
                    }
                    className="w-full border px-3 py-2 text-sm"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-color)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
                    List Price (USD $)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editingVehicle.price}
                    onChange={(e) =>
                      setEditingVehicle({ ...editingVehicle, price: Number(e.target.value) })
                    }
                    className="w-full border px-3 py-2 text-sm tabular-nums"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-color)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
                    Discount Price (USD $)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editingVehicle.discountPrice || 0}
                    onChange={(e) =>
                      setEditingVehicle({
                        ...editingVehicle,
                        discountPrice: Number(e.target.value) || undefined,
                      })
                    }
                    className="w-full border px-3 py-2 text-sm tabular-nums"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-color)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
                    Type
                  </label>
                  <select
                    value={editingVehicle.bodyType}
                    onChange={(e) =>
                      setEditingVehicle({ ...editingVehicle, bodyType: e.target.value })
                    }
                    className="w-full border px-3 py-2 text-sm"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-color)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    {Array.from(new Set([...vehicleTypes, editingVehicle.bodyType])).map((typeOpt) => (
                      <option key={typeOpt} value={typeOpt}>
                        {typeOpt}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <SellerVideoUrlField
                    compact
                    value={editingVehicle.video360Url}
                    onChange={(nextUrl) =>
                      setEditingVehicle({ ...editingVehicle, video360Url: nextUrl })
                    }
                    fallbackImages={editingVehicle.images}
                    vehicleTitle={editingVehicle.title}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
                  Main Description
                </label>
                <textarea
                  rows={3}
                  value={editingVehicle.description}
                  onChange={(e) =>
                    setEditingVehicle({ ...editingVehicle, description: e.target.value })
                  }
                  className="w-full border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-color)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                />
              </div>

              {/* Manage Images Locally */}
              <div className="space-y-3 border-t pt-4" style={{ borderColor: 'var(--border-color)' }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-semibold block">
                      Auto-Carousel Images ({editingVehicle.images.length}/{MAX_IMAGES_PER_LISTING} max)
                    </span>
                    <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      Up to {MAX_IMAGES_PER_LISTING} images per listing. Uploaded photos are auto-resized under 450 KB (well below 2 MB) for fast loading.
                    </span>
                  </div>
                  <label
                    className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium ${
                      editingVehicle.images.length >= MAX_IMAGES_PER_LISTING || editImageBusy
                        ? 'opacity-50 cursor-not-allowed'
                        : 'cursor-pointer'
                    }`}
                    style={{
                      backgroundColor: 'var(--bg-surface-alt)',
                      borderColor: 'var(--border-color)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>
                      {editImageBusy
                        ? 'Resizing Photos...'
                        : editingVehicle.images.length >= MAX_IMAGES_PER_LISTING
                          ? `Limit Reached (${MAX_IMAGES_PER_LISTING}/${MAX_IMAGES_PER_LISTING})`
                          : 'Upload Photo'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={editImageBusy || editingVehicle.images.length >= MAX_IMAGES_PER_LISTING}
                      onChange={(e) => void handleEditImageUpload(e)}
                      className="hidden"
                    />
                  </label>
                </div>

                {editImageOptimizeNote && (
                  <p className="text-[11px] font-medium" style={{ color: 'var(--accent)' }}>
                    {editImageOptimizeNote}
                  </p>
                )}

                <div className="flex gap-2">
                  <input
                    type="url"
                    value={newImageUrl}
                    disabled={editingVehicle.images.length >= MAX_IMAGES_PER_LISTING}
                    onChange={(e) => setNewImageUrl(e.target.value)}
                    placeholder={
                      editingVehicle.images.length >= MAX_IMAGES_PER_LISTING
                        ? `Maximum ${MAX_IMAGES_PER_LISTING} photos reached`
                        : 'Paste additional photo URL...'
                    }
                    className="flex-1 border px-3 py-1.5 text-xs disabled:opacity-60"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-color)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  />
                  <button
                    type="button"
                    disabled={editingVehicle.images.length >= MAX_IMAGES_PER_LISTING}
                    onClick={() => {
                      if (!newImageUrl.trim()) return;
                      if (editingVehicle.images.length >= MAX_IMAGES_PER_LISTING) {
                        setEditImageOptimizeNote(`Maximum ${MAX_IMAGES_PER_LISTING} images per listing reached.`);
                        return;
                      }
                      setEditingVehicle({
                        ...editingVehicle,
                        images: [...editingVehicle.images, newImageUrl.trim()],
                      });
                      setNewImageUrl('');
                    }}
                    className="border px-3 py-1.5 text-xs font-medium cursor-pointer disabled:opacity-50"
                    style={{
                      backgroundColor: 'var(--bg-surface-alt)',
                      borderColor: 'var(--border-color)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    Add Photo
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  {editingVehicle.images.map((img, i) => (
                    <div key={`${img}-${i}`} className="relative h-16 w-24 overflow-hidden border" style={{ borderColor: 'var(--border-color)', borderRadius: 'var(--radius-btn)' }}>
                      <img src={img} alt="" className="h-full w-full object-cover" />
                      {editingVehicle.images.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setEditingVehicle({
                              ...editingVehicle,
                              images: editingVehicle.images.filter((_, idx) => idx !== i),
                            })
                          }
                          className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded bg-black/70 text-white cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingVehicle(null)}
                  className="border px-4 py-2 text-xs font-medium cursor-pointer"
                  style={{ borderColor: 'var(--border-color)', borderRadius: 'var(--radius-btn)' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-fg)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{editSaving ? 'Saving...' : 'Save Vehicle Changes'}</span>
                </button>
              </div>
            </form>
          )}

          {myVehicles.length === 0 ? (
            <div
              className="border p-10 text-center text-sm"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-color)',
                color: 'var(--text-muted)',
                borderRadius: 'var(--radius-card)',
              }}
            >
              You have no vehicles listed yet. Use CSV Upload, Auto-Fetch, or Add Single Vehicle above.
            </div>
          ) : (
            <div className="space-y-3">
              {myVehicles.map((v) => {
                const hasDisc = Boolean(v.discountPrice && v.discountPrice > 0 && v.discountPrice < v.price);
                const pct = hasDisc ? Math.round(((v.price - v.discountPrice!) / v.price) * 100) : 0;
                return (
                  <div
                    key={v.id}
                    className="flex flex-wrap items-center justify-between gap-4 border p-4"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: v.feedErrors?.length ? '#d97706' : 'var(--border-color)',
                      borderRadius: 'var(--radius-card)',
                    }}
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      <img
                        src={v.images[0]}
                        alt={v.title}
                        className="h-16 w-24 shrink-0 rounded object-cover border"
                        style={{ borderColor: 'var(--border-color)' }}
                      />
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                          <span className="font-mono">{v.stockNumber || v.id}</span>
                          <span>·</span>
                          <span>{v.exteriorColor}</span>
                          {hasDisc && (
                            <span className="px-1.5 py-0.5 text-[11px] font-semibold bg-emerald-700 text-white rounded">
                              Save {pct}%
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onSelectVehicle(v)}
                          className="font-display text-base hover:underline text-left cursor-pointer truncate block"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {v.title}
                        </button>
                        <p className="text-xs font-semibold tabular-nums" style={{ color: 'var(--accent)' }}>
                          {formatConvertedPrice(hasDisc ? v.discountPrice! : v.price, buyerCurrency, exchangeRates)}
                        </p>
                        {v.feedErrors && v.feedErrors.length > 0 && (
                          <p className="text-xs font-medium text-amber-700">
                            Needs Review: {v.feedErrors.join(' · ')}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {!v.featured ? (
                        <button
                          type="button"
                          onClick={() =>
                            setPaymentModal({
                              purpose: 'featured_boost',
                              title: `Feature Listing: ${v.title}`,
                              subtitle: 'Promote listing to top featured showroom slots via Wise.com or PayPal',
                              amountUsd: Math.max(1, feeConfig.featuredBoostUsd),
                              vehicleId: v.id,
                            })
                          }
                          className="inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium cursor-pointer"
                          style={{
                            backgroundColor: 'var(--bg-surface-alt)',
                            borderColor: 'var(--accent)',
                            color: 'var(--accent)',
                            borderRadius: 'var(--radius-btn)',
                          }}
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>Boost (${Math.max(1, feeConfig.featuredBoostUsd)})</span>
                        </button>
                      ) : (
                        <span
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold"
                          style={{
                            backgroundColor: 'var(--accent)',
                            color: 'var(--accent-fg)',
                            borderRadius: 'var(--radius-btn)',
                          }}
                        >
                          Featured
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => setEditingVehicle(v)}
                        className="inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium cursor-pointer"
                        style={{
                          backgroundColor: 'var(--bg-surface-alt)',
                          borderColor: 'var(--border-color)',
                          borderRadius: 'var(--radius-btn)',
                        }}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Edit Locally</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteVehicle(v.id)}
                        className="inline-flex items-center gap-1 border px-3 py-1.5 text-xs font-medium text-red-600 cursor-pointer"
                        style={{
                          borderColor: 'var(--border-color)',
                          borderRadius: 'var(--radius-btn)',
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: PROFILE & LOGO UPLOAD */}
      {activeTab === 'profile' && (
        <form
          onSubmit={handleSaveProfile}
          className="border p-6 space-y-5 max-w-[760px]"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-color)',
            borderRadius: 'var(--radius-card)',
          }}
        >
          <div className="space-y-1">
            <h2 className="font-display text-lg" style={{ color: 'var(--text-primary)' }}>
              Dealership Logo & Seller Branding
            </h2>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Upload your dealership or seller logo. It automatically appears on every vehicle card and listing detail page you publish.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5 border p-4" style={{ backgroundColor: 'var(--bg-surface-alt)', borderColor: 'var(--border-color)', borderRadius: 'var(--radius-btn)' }}>
            {logoUrl ? (
              <img
                src={logoUrl}
                alt="Dealership logo preview"
                className="h-20 w-20 rounded-lg object-cover border bg-white"
                style={{ borderColor: 'var(--border-color)' }}
              />
            ) : (
              <div className="flex h-20 w-20 items-center justify-center rounded-lg border" style={{ borderColor: 'var(--border-color)' }}>
                <Building2 className="h-8 w-8 opacity-40" />
              </div>
            )}

            <div className="flex-1 space-y-2 min-w-[220px]">
              <div className="flex flex-wrap items-center gap-2">
                <label
                  className="inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-color)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>{logoBusy ? 'Resizing Logo...' : 'Upload Logo Image'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={logoBusy}
                    onChange={(e) => void handleLogoFileUpload(e)}
                    className="hidden"
                  />
                </label>

                {logoUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setLogoUrl('');
                      setLogoOptimizeNote('');
                    }}
                    className="text-xs underline text-red-600 cursor-pointer"
                  >
                    Remove Logo
                  </button>
                )}
              </div>

              {logoOptimizeNote && (
                <p className="text-[11px] font-medium" style={{ color: 'var(--accent)' }}>
                  {logoOptimizeNote}
                </p>
              )}

              <input
                type="url"
                value={logoUrl.startsWith('data:') ? '' : logoUrl}
                onChange={(e) => setLogoUrl(e.target.value)}
                placeholder="Or paste logo image URL (https://...)"
                className="w-full border px-3 py-1.5 text-xs"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-color)',
                  borderRadius: 'var(--radius-btn)',
                }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                Showroom / Company Name
              </label>
              <input
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="w-full border px-3 py-2 text-sm"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-color)',
                  borderRadius: 'var(--radius-btn)',
                }}
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                City
              </label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full border px-3 py-2 text-sm"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-color)',
                  borderRadius: 'var(--radius-btn)',
                }}
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                Country
              </label>
              <select
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="w-full border px-3 py-2 text-sm"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-color)',
                  borderRadius: 'var(--radius-btn)',
                }}
              >
                {COUNTRIES_LIST.filter((c) => c !== 'All Countries').map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={autoSyncEnabled}
              onChange={(e) => setAutoSyncEnabled(e.target.checked)}
              className="h-4 w-4"
              style={{ accentColor: 'var(--accent)' }}
            />
            <span>Enable automatic feed sync flag for connected provider URL</span>
          </label>

          {profileMsg && (
            <p className="text-xs font-medium" style={{ color: 'var(--accent)' }}>
              {profileMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={profileSaving}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-medium cursor-pointer disabled:opacity-60"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-fg)',
              borderRadius: 'var(--radius-btn)',
            }}
          >
            <Save className="h-4 w-4" />
            <span>{profileSaving ? 'Saving Profile...' : 'Save Logo & Profile'}</span>
          </button>
        </form>
      )}

      {paymentModal && (
        <PaymentPortalModal
          isOpen={Boolean(paymentModal)}
          onClose={() => setPaymentModal(null)}
          purpose={paymentModal.purpose}
          title={paymentModal.title}
          subtitle={paymentModal.subtitle}
          estimatedAmountUsd={paymentModal.amountUsd}
          vehicleId={paymentModal.vehicleId}
          token={token}
          defaultName={member.fullName}
          defaultEmail={member.email}
          buyerCurrency={buyerCurrency}
          exchangeRates={exchangeRates}
        />
      )}
    </div>
  );
};
