import React, {useCallback, useEffect, useState} from 'react';
import {
  BarChart3,
  Camera,
  History,
  Home,
  Settings,
  WifiOff,
} from 'lucide-react';
import {AttendanceCameraView} from './components/AttendanceCameraView';
import {HistoryView} from './components/HistoryView';
import {HomeDashboard} from './components/HomeDashboard';
import {PhotoViewerModal} from './components/PhotoViewerModal';
import {ConfirmDialog, PinPromptModal} from './components/PinPromptModal';
import {PWAInstallButton} from './components/PWAInstallButton';
import {ReportsView} from './components/ReportsView';
import {SettingsView} from './components/SettingsView';
import {SplashScreen} from './components/SplashScreen';
import {
  addAttendanceRecord,
  DEFAULT_PROFILE,
  DEFAULT_SETTINGS,
  deleteAttendanceRecord,
  initDatabase,
  saveProfile,
  saveSettings,
} from './db/offlineDb';
import {useOnlineStatus} from './hooks/useOnlineStatus';
import type {
  AppSettings,
  AttendanceRecord,
  AttendanceType,
  EmployeeProfile,
  NavTab,
} from './types/attendance';

const NAV_ITEMS: {id: NavTab; label: string; icon: React.ComponentType<{className?: string}>}[] = [
  {id: 'home', label: 'HOME', icon: Home},
  {id: 'attendance', label: 'ATTENDANCE', icon: Camera},
  {id: 'history', label: 'HISTORY', icon: History},
  {id: 'reports', label: 'REPORTS', icon: BarChart3},
  {id: 'settings', label: 'SETTINGS', icon: Settings},
];

export default function App() {
  const isOnline = useOnlineStatus();
  const [showSplash, setShowSplash] = useState(true);
  const [loadingDb, setLoadingDb] = useState(true);
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [cameraActionType, setCameraActionType] = useState<AttendanceType>('TIME_IN');

  const [profile, setProfile] = useState<EmployeeProfile>(DEFAULT_PROFILE);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);

  const [viewingRecord, setViewingRecord] = useState<AttendanceRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AttendanceRecord | null>(null);
  const [pendingPinAction, setPendingPinAction] = useState<(() => void | Promise<void>) | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(id);
  }, [toast]);

  const loadLocalDatabase = useCallback(async () => {
    try {
      const data = await initDatabase();
      setProfile(data.profile);
      setSettings(data.settings);
      setRecords(data.records);
    } catch {
      notify('Unable to initialize local offline database.');
    } finally {
      setLoadingDb(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadLocalDatabase();
  }, [loadLocalDatabase]);

  const handleRequirePin = useCallback(
    (action: () => void | Promise<void>) => {
      if (!settings.pinEnabled || !settings.adminPinHash) {
        void action();
        return;
      }
      setPendingPinAction(() => action);
    },
    [settings.adminPinHash, settings.pinEnabled]
  );

  const handleStartAttendance = (type: AttendanceType) => {
    setCameraActionType(type);
    setActiveTab('attendance');
  };

  const handleSaveAttendanceRecord = async (record: AttendanceRecord) => {
    try {
      const saved = await addAttendanceRecord(record);
      setRecords((prev) => [saved, ...prev]);
      notify(
        `${saved.type === 'TIME_IN' ? 'TIME IN' : 'TIME OUT'} saved locally at ${saved.formattedTime12h}.`
      );
      setActiveTab('history');
    } catch (err) {
      notify((err as Error).message || 'Could not save attendance record.');
    }
  };

  const handleSaveProfile = async (nextProfile: EmployeeProfile) => {
    const saved = await saveProfile(nextProfile);
    setProfile(saved);
  };

  const handleSaveSettings = async (nextSettings: AppSettings) => {
    const saved = await saveSettings(nextSettings);
    setSettings(saved);
  };

  const handleConfirmDeleteRecord = () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);

    handleRequirePin(async () => {
      await deleteAttendanceRecord(target.id);
      setRecords((prev) => prev.filter((r) => r.id !== target.id));
      if (viewingRecord?.id === target.id) {
        setViewingRecord(null);
      }
      notify('Attendance record deleted.');
    });
  };

  return (
    <div className="min-h-screen bg-[#060B08] text-slate-50 flex flex-col">
      {showSplash && <SplashScreen onFinish={() => setShowSplash(false)} />}

      {/* Compact Top App Header */}
      <header className="sticky top-0 z-30 h-14 border-b border-emerald-500/15 bg-[#060B08]/90 backdrop-blur-md px-4 lg:px-8 flex items-center justify-between gap-4 pt-safe">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/assets/aistudio/CLCAPPS_2440e608.jpg"
            alt="CLC"
            referrerPolicy="no-referrer"
            className="w-8 h-8 rounded-lg object-cover border border-emerald-400/40 shrink-0"
          />
          <span className="font-display text-sm sm:text-base font-extrabold tracking-tight text-white truncate">
            CLC ATTENDANCE CAMERA
          </span>
        </div>

        {/* Desktop Inline Nav */}
        <nav className="hidden lg:flex items-center gap-1" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`min-h-[40px] px-3.5 py-2 rounded-xl inline-flex items-center gap-2 text-xs font-bold whitespace-nowrap transition ${
                  active
                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                    : 'text-slate-300 hover:text-white hover:bg-emerald-950/50'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          {!isOnline && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 whitespace-nowrap">
              <WifiOff className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Offline Mode</span>
            </span>
          )}
          <PWAInstallButton compact />
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-24 lg:pb-10">
        {loadingDb ? (
          <div className="rounded-2xl border border-emerald-500/15 bg-[#0C1812] p-10 text-center text-sm text-slate-300">
            Loading offline attendance database...
          </div>
        ) : (
          <>
            {activeTab === 'home' && (
              <HomeDashboard
                profile={profile}
                settings={settings}
                records={records}
                onStartAttendance={handleStartAttendance}
                onOpenHistory={() => setActiveTab('history')}
                onViewPhoto={(rec) => setViewingRecord(rec)}
              />
            )}

            {activeTab === 'attendance' && (
              <AttendanceCameraView
                initialType={cameraActionType}
                profile={profile}
                settings={settings}
                onSaveRecord={handleSaveAttendanceRecord}
                onCancel={() => setActiveTab('home')}
              />
            )}

            {activeTab === 'history' && (
              <HistoryView
                records={records}
                timeFormat={settings.timeFormat}
                onViewPhoto={(rec) => setViewingRecord(rec)}
              />
            )}

            {activeTab === 'reports' && (
              <ReportsView
                records={records}
                profile={profile}
                timeFormat={settings.timeFormat}
                onViewPhoto={(rec) => setViewingRecord(rec)}
                onRequirePin={handleRequirePin}
                onDatabaseUpdated={loadLocalDatabase}
                onNotify={notify}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsView
                profile={profile}
                settings={settings}
                records={records}
                onSaveProfile={handleSaveProfile}
                onSaveSettings={handleSaveSettings}
                onRequirePin={handleRequirePin}
                onDatabaseUpdated={loadLocalDatabase}
                onNotify={notify}
              />
            )}
          </>
        )}
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Bottom navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-emerald-500/20 bg-[#07100B]/95 backdrop-blur-md pb-safe"
      >
        <div className="grid grid-cols-5 h-16">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-1 transition ${
                  active ? 'text-emerald-400' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span className="text-[10px] font-bold tracking-tight whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-sm w-[calc(100%-2rem)] rounded-xl border border-emerald-400/35 bg-[#0C1D14] px-4 py-3 text-center text-xs font-semibold text-white shadow-2xl">
          {toast}
        </div>
      )}

      {/* Full Photo Viewer */}
      <PhotoViewerModal
        record={viewingRecord}
        timeFormat={settings.timeFormat}
        onClose={() => setViewingRecord(null)}
        onRequestDelete={(rec) => setDeleteTarget(rec)}
        onNotify={notify}
      />

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete Attendance Record?"
        message="This attendance photo and timestamp will be permanently deleted from local device storage."
        confirmLabel="Delete"
        destructive
        onConfirm={handleConfirmDeleteRecord}
        onCancel={() => setDeleteTarget(null)}
      />

      {/* Admin PIN Gate */}
      <PinPromptModal
        open={!!pendingPinAction}
        title="Administrator Unlock"
        description="Enter your PIN to proceed with this protected action."
        storedHash={settings.adminPinHash}
        onSuccess={() => {
          const fn = pendingPinAction;
          setPendingPinAction(null);
          if (fn) void fn();
        }}
        onCancel={() => setPendingPinAction(null)}
      />
    </div>
  );
}
