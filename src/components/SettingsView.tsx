import React, {useEffect, useRef, useState} from 'react';
import {
  Camera,
  Check,
  Database,
  FileSpreadsheet,
  HardDriveDownload,
  Info,
  Lock,
  Shield,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import {
  buildBackupBundle,
  clearAllAttendanceRecords,
  restoreFromBackupJson,
} from '../db/offlineDb';
import type {
  AppSettings,
  AttendanceRecord,
  CameraFacing,
  EmployeeProfile,
  PhotoQuality,
  TimeFormat,
} from '../types/attendance';
import {buildAttendanceCsv, shareOrDownloadText} from '../utils/exportReports';
import {getManilaClockParts} from '../utils/manilaTime';
import {hashPin, verifyPin} from '../utils/security';
import {ConfirmDialog} from './PinPromptModal';
import {PWAInstallButton} from './PWAInstallButton';

interface SettingsViewProps {
  profile: EmployeeProfile;
  settings: AppSettings;
  records: AttendanceRecord[];
  onSaveProfile: (profile: EmployeeProfile) => Promise<void>;
  onSaveSettings: (settings: AppSettings) => Promise<void>;
  onRequirePin: (action: () => void) => void;
  onDatabaseUpdated: () => Promise<void>;
  onNotify: (message: string) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  profile,
  settings,
  records,
  onSaveProfile,
  onSaveSettings,
  onRequirePin,
  onDatabaseUpdated,
  onNotify,
}) => {
  const [fullName, setFullName] = useState(profile.fullName);
  const [employeeId, setEmployeeId] = useState(profile.employeeId);
  const [position, setPosition] = useState(profile.position);
  const [branch, setBranch] = useState(profile.branch);
  const [profilePhoto, setProfilePhoto] = useState<string | null>(profile.profilePhotoDataUrl);
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    setFullName(profile.fullName);
    setEmployeeId(profile.employeeId);
    setPosition(profile.position);
    setBranch(profile.branch);
    setProfilePhoto(profile.profilePhotoDataUrl);
  }, [profile]);

  const [currentPinInput, setCurrentPinInput] = useState('');
  const [newPinInput, setNewPinInput] = useState('');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [pendingRestoreJson, setPendingRestoreJson] = useState<string | null>(null);

  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const backupInputRef = useRef<HTMLInputElement | null>(null);

  const handleAvatarSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        setProfilePhoto(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleProfileSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !employeeId.trim() || !position.trim() || !branch.trim()) {
      onNotify('All employee and branch fields are required.');
      return;
    }

    onRequirePin(async () => {
      setSavingProfile(true);
      try {
        await onSaveProfile({
          ...profile,
          fullName: fullName.trim(),
          employeeId: employeeId.trim(),
          position: position.trim(),
          branch: branch.trim(),
          profilePhotoDataUrl: profilePhoto,
        });
        onNotify('Employee profile and branch saved locally.');
      } finally {
        setSavingProfile(false);
      }
    });
  };

  const updateSetting = async <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    await onSaveSettings({
      ...settings,
      [key]: value,
    });
    onNotify('Settings updated.');
  };

  const handleSetOrChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (settings.pinEnabled) {
      const valid = await verifyPin(currentPinInput.trim(), settings.adminPinHash);
      if (!valid) {
        onNotify('Current Administrator PIN is incorrect.');
        return;
      }
    }

    const cleanNew = newPinInput.trim();
    if (cleanNew.length < 4 || cleanNew.length > 6 || !/^\d+$/.test(cleanNew)) {
      onNotify('Administrator PIN must be 4 to 6 numeric digits.');
      return;
    }

    const hashed = await hashPin(cleanNew);
    await onSaveSettings({
      ...settings,
      pinEnabled: true,
      adminPinHash: hashed,
    });
    setCurrentPinInput('');
    setNewPinInput('');
    onNotify('Administrator PIN enabled.');
  };

  const handleDisablePin = async () => {
    if (!settings.pinEnabled) return;
    const valid = await verifyPin(currentPinInput.trim(), settings.adminPinHash);
    if (!valid) {
      onNotify('Enter your current Administrator PIN to disable lock.');
      return;
    }
    await onSaveSettings({
      ...settings,
      pinEnabled: false,
      adminPinHash: null,
    });
    setCurrentPinInput('');
    setNewPinInput('');
    onNotify('Administrator PIN removed.');
  };

  const handleClearHistoryConfirmed = () => {
    setConfirmClearOpen(false);
    onRequirePin(async () => {
      await clearAllAttendanceRecords();
      await onDatabaseUpdated();
      onNotify('Local attendance history cleared.');
    });
  };

  const handleBackupDownload = async () => {
    const bundle = await buildBackupBundle();
    const json = JSON.stringify(bundle, null, 2);
    await shareOrDownloadText(
      json,
      `CLC_Backup_${getManilaClockParts().dateKey}.json`,
      'application/json',
      'CLC Attendance JSON Backup'
    );
    onNotify(`Backup exported (${bundle.records.length} records).`);
  };

  const handleExportAllCsv = async () => {
    if (records.length === 0) {
      onNotify('No records to export.');
      return;
    }
    const csv = buildAttendanceCsv(records, settings.timeFormat);
    await shareOrDownloadText(
      csv,
      `CLC_Attendance_All_${getManilaClockParts().dateKey}.csv`,
      'text/csv;charset=utf-8',
      'CLC Attendance CSV Export'
    );
    onNotify('CSV exported.');
  };

  const handleRestoreSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      JSON.parse(text);
      setPendingRestoreJson(text);
    } catch {
      onNotify('Invalid JSON backup file.');
    }
  };

  const executeRestore = () => {
    if (!pendingRestoreJson) return;
    const raw = pendingRestoreJson;
    setPendingRestoreJson(null);
    onRequirePin(async () => {
      try {
        const res = await restoreFromBackupJson(raw, 'merge');
        await onDatabaseUpdated();
        onNotify(`Restored ${res.restoredCount} records.`);
      } catch (err) {
        onNotify((err as Error).message || 'Restore failed.');
      }
    });
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-white tracking-tight">Settings &amp; Profile</h2>
        <p className="text-xs text-slate-400 mt-0.5">
          Manage employee details, branch configuration, camera defaults, and local security
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Employee & Branch Profile */}
        <form
          onSubmit={handleProfileSubmit}
          className="lg:col-span-7 rounded-2xl border border-emerald-500/15 bg-[#0C1812] p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <User className="w-4 h-4 text-emerald-400" />
              <h3 className="text-sm font-bold text-white">Employee &amp; Branch Information</h3>
            </div>
            {settings.pinEnabled && (
              <span className="text-xs font-medium text-blue-400 inline-flex items-center gap-1">
                <Lock className="w-3.5 h-3.5" />
                <span>PIN Protected</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-4">
            {profilePhoto ? (
              <img
                src={profilePhoto}
                alt="Employee profile"
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-2xl object-cover border border-emerald-400/40 shrink-0"
              />
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-[#060B08] border border-emerald-500/25 flex items-center justify-center text-emerald-400 shrink-0">
                <User className="w-7 h-7" />
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                className="min-h-[40px] px-3.5 py-2 rounded-xl border border-emerald-500/25 bg-[#060B08] text-xs font-semibold text-emerald-300 hover:bg-emerald-950 transition"
              >
                Upload Profile Photo
              </button>
              {profilePhoto && (
                <button
                  type="button"
                  onClick={() => setProfilePhoto(null)}
                  className="min-h-[40px] px-3 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-rose-400 transition"
                >
                  Remove
                </button>
              )}
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                onChange={handleAvatarSelected}
                className="hidden"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="emp-name" className="block text-xs font-medium text-slate-300 mb-1.5">
                Employee Name
              </label>
              <input
                id="emp-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-emerald-500/20 bg-[#060B08] px-3.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="emp-id" className="block text-xs font-medium text-slate-300 mb-1.5">
                Employee ID
              </label>
              <input
                id="emp-id"
                type="text"
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-emerald-500/20 bg-[#060B08] px-3.5 font-mono text-sm text-white focus:border-emerald-400 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="emp-position" className="block text-xs font-medium text-slate-300 mb-1.5">
                Position
              </label>
              <input
                id="emp-position"
                type="text"
                value={position}
                onChange={(e) => setPosition(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-emerald-500/20 bg-[#060B08] px-3.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="emp-branch" className="block text-xs font-medium text-slate-300 mb-1.5">
                Branch Name
              </label>
              <input
                id="emp-branch"
                type="text"
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-emerald-500/20 bg-[#060B08] px-3.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-emerald-400 active:scale-[0.98] transition"
          >
            <Check className="w-4 h-4 shrink-0" />
            <span>{savingProfile ? 'Saving...' : 'Save Profile & Branch'}</span>
          </button>
        </form>

        {/* Camera & Time Format Preferences */}
        <div className="lg:col-span-5 space-y-5">
          <section className="rounded-2xl border border-emerald-500/15 bg-[#0C1812] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Camera className="w-4 h-4 text-blue-400" />
              <h3 className="text-sm font-bold text-white">Camera &amp; Time Preferences</h3>
            </div>

            <div className="space-y-3">
              <div>
                <p className="text-xs font-medium text-slate-300 mb-1.5">Default Camera Lens</p>
                <div className="grid grid-cols-2 gap-2">
                  {(['user', 'environment'] as CameraFacing[]).map((lens) => (
                    <button
                      key={lens}
                      type="button"
                      onClick={() => void updateSetting('defaultCameraFacing', lens)}
                      className={`min-h-[42px] rounded-xl text-xs font-semibold transition ${
                        settings.defaultCameraFacing === lens
                          ? 'bg-blue-600 text-white font-bold'
                          : 'border border-emerald-500/20 bg-[#060B08] text-slate-300'
                      }`}
                    >
                      {lens === 'user' ? 'Front Selfie' : 'Rear Camera'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-slate-300 mb-1.5">Photo Capture Quality</p>
                <div className="grid grid-cols-2 gap-2">
                  {(['high', 'standard'] as PhotoQuality[]).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => void updateSetting('photoQuality', q)}
                      className={`min-h-[42px] rounded-xl text-xs font-semibold capitalize transition ${
                        settings.photoQuality === q
                          ? 'bg-emerald-500 text-slate-950 font-bold'
                          : 'border border-emerald-500/20 bg-[#060B08] text-slate-300'
                      }`}
                    >
                      {q === 'high' ? 'High (HD)' : 'Standard'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-slate-300 mb-1.5">Display Time Format</p>
                <div className="grid grid-cols-2 gap-2">
                  {(['12h', '24h'] as TimeFormat[]).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => void updateSetting('timeFormat', fmt)}
                      className={`min-h-[42px] rounded-xl text-xs font-semibold transition ${
                        settings.timeFormat === fmt
                          ? 'bg-emerald-500 text-slate-950 font-bold'
                          : 'border border-emerald-500/20 bg-[#060B08] text-slate-300'
                      }`}
                    >
                      {fmt === '12h' ? '12-Hour (AM/PM)' : '24-Hour'}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center justify-between gap-3 pt-1 cursor-pointer min-h-[44px]">
                <span className="text-xs font-medium text-slate-200">Mirror front camera selfie</span>
                <input
                  type="checkbox"
                  checked={settings.mirrorFrontCamera}
                  onChange={(e) => void updateSetting('mirrorFrontCamera', e.target.checked)}
                  className="w-5 h-5 accent-emerald-500 rounded"
                />
              </label>
            </div>
          </section>

          {/* Install App */}
          <PWAInstallButton />
        </div>
      </div>

      {/* Security & Data Management Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <form
          onSubmit={handleSetOrChangePin}
          className="lg:col-span-6 rounded-2xl border border-emerald-500/15 bg-[#0C1812] p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-emerald-400" />
              <h3 className="text-sm font-bold text-white">Administrator PIN</h3>
            </div>
            <span className="text-xs font-medium text-slate-400">
              {settings.pinEnabled ? 'Active' : 'Optional (Off)'}
            </span>
          </div>

          <p className="text-xs text-slate-400 leading-relaxed">
            Protect employee profile edits, backup restores, and attendance deletion with a local 4–6 digit PIN.
          </p>

          {settings.pinEnabled && (
            <div>
              <label htmlFor="curr-pin" className="block text-xs font-medium text-slate-300 mb-1.5">
                Current PIN
              </label>
              <input
                id="curr-pin"
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={currentPinInput}
                onChange={(e) => setCurrentPinInput(e.target.value.replace(/\D/g, ''))}
                placeholder="Enter current PIN"
                className="w-full min-h-[44px] rounded-xl border border-emerald-500/20 bg-[#060B08] px-3.5 font-mono text-sm text-white focus:border-emerald-400 focus:outline-none"
              />
            </div>
          )}

          <div>
            <label htmlFor="new-pin" className="block text-xs font-medium text-slate-300 mb-1.5">
              {settings.pinEnabled ? 'New PIN (4–6 digits)' : 'Set PIN (4–6 digits)'}
            </label>
            <input
              id="new-pin"
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={newPinInput}
              onChange={(e) => setNewPinInput(e.target.value.replace(/\D/g, ''))}
              placeholder="e.g. 1234"
              className="w-full min-h-[44px] rounded-xl border border-emerald-500/20 bg-[#060B08] px-3.5 font-mono text-sm text-white focus:border-emerald-400 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              className="min-h-[44px] rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-500 transition"
            >
              {settings.pinEnabled ? 'Update PIN' : 'Enable PIN'}
            </button>
            {settings.pinEnabled && (
              <button
                type="button"
                onClick={() => void handleDisablePin()}
                className="min-h-[44px] rounded-xl border border-slate-700 bg-[#060B08] px-4 py-2 text-xs font-semibold text-slate-300 hover:text-white transition"
              >
                Disable PIN
              </button>
            )}
          </div>
        </form>

        {/* Database Backup, Restore, Export & Clear */}
        <section className="lg:col-span-6 rounded-2xl border border-emerald-500/15 bg-[#0C1812] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-blue-400" />
            <h3 className="text-sm font-bold text-white">Local Database &amp; Data Protection</h3>
          </div>

          <p className="text-xs text-slate-400 leading-relaxed">
            Currently storing <strong className="text-white font-mono">{records.length}</strong> stamped attendance records offline on this device.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => void handleBackupDownload()}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-500/25 bg-[#060B08] px-4 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-950 transition"
            >
              <HardDriveDownload className="w-4 h-4 shrink-0" />
              <span>Database Backup</span>
            </button>
            <button
              type="button"
              onClick={() => backupInputRef.current?.click()}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-blue-500/25 bg-[#060B08] px-4 py-2 text-xs font-semibold text-blue-300 hover:bg-blue-950/60 transition"
            >
              <Upload className="w-4 h-4 shrink-0" />
              <span>Restore Backup</span>
            </button>
            <button
              type="button"
              onClick={() => void handleExportAllCsv()}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-500/20 bg-[#060B08] px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-900 transition"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>Export All CSV</span>
            </button>
            <button
              type="button"
              disabled={records.length === 0}
              onClick={() => setConfirmClearOpen(true)}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-rose-500/30 bg-rose-950/35 px-4 py-2 text-xs font-bold text-rose-300 hover:bg-rose-900/50 disabled:opacity-45 transition"
            >
              <Trash2 className="w-4 h-4 shrink-0" />
              <span>Clear History</span>
            </button>
          </div>

          <input
            ref={backupInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleRestoreSelect}
            className="hidden"
          />

          <div className="pt-3 border-t border-emerald-500/15 flex items-start gap-3">
            <Info className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <div className="text-xs text-slate-400 space-y-0.5">
              <p className="font-semibold text-slate-200">About CLC ATTENDANCE CAMERA</p>
              <p>CLC Marketing Ventures Corp. · Timezone: Asia/Manila · Offline IndexedDB Storage</p>
            </div>
          </div>
        </section>
      </div>

      <ConfirmDialog
        open={confirmClearOpen}
        title="Clear All Attendance History?"
        message={`This permanently removes all ${records.length} locally saved attendance photos and timestamps from this device. Export a JSON backup first if needed.`}
        confirmLabel="Clear History"
        destructive
        onConfirm={handleClearHistoryConfirmed}
        onCancel={() => setConfirmClearOpen(false)}
      />

      <ConfirmDialog
        open={!!pendingRestoreJson}
        title="Restore Backup File?"
        message="This will import attendance records and profile details from the selected JSON backup into your local database."
        confirmLabel="Restore Now"
        onConfirm={executeRestore}
        onCancel={() => setPendingRestoreJson(null)}
      />
    </div>
  );
};
