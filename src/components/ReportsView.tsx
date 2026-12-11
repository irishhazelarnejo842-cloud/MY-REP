import React, {useMemo, useRef, useState} from 'react';
import {Download, FileSpreadsheet, HardDriveDownload, Share2, Upload} from 'lucide-react';
import {buildBackupBundle, restoreFromBackupJson} from '../db/offlineDb';
import type {AttendanceRecord, EmployeeProfile, ReportScope, TimeFormat} from '../types/attendance';
import {buildAttendanceCsv, shareOrDownloadText} from '../utils/exportReports';
import {
  formatRecordDisplayTime,
  getManilaClockParts,
  getManilaMonthPrefix,
  getManilaWeekDateKeys,
} from '../utils/manilaTime';
import {ConfirmDialog} from './PinPromptModal';

interface ReportsViewProps {
  records: AttendanceRecord[];
  profile: EmployeeProfile;
  timeFormat: TimeFormat;
  onViewPhoto: (record: AttendanceRecord) => void;
  onRequirePin: (action: () => void) => void;
  onDatabaseUpdated: () => Promise<void>;
  onNotify: (message: string) => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  records,
  profile,
  timeFormat,
  onViewPhoto,
  onRequirePin,
  onDatabaseUpdated,
  onNotify,
}) => {
  const [scope, setScope] = useState<ReportScope>('daily');
  const [selectedDateKey, setSelectedDateKey] = useState<string>(() => getManilaClockParts().dateKey);
  const [pendingRestoreJson, setPendingRestoreJson] = useState<string | null>(null);
  const [restoreCountPreview, setRestoreCountPreview] = useState<number>(0);
  const [busy, setBusy] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const scopedRecords = useMemo(() => {
    const refMs = Date.parse(`${selectedDateKey}T12:00:00+08:00`) || Date.now();
    const weekKeys = getManilaWeekDateKeys(refMs);
    const monthPrefix = getManilaMonthPrefix(refMs);

    return records.filter((rec) => {
      if (scope === 'daily') return rec.manilaDateKey === selectedDateKey;
      if (scope === 'weekly') return weekKeys.has(rec.manilaDateKey);
      return rec.manilaDateKey.startsWith(monthPrefix);
    });
  }, [records, scope, selectedDateKey]);

  const totalTimeIn = scopedRecords.filter((r) => r.type === 'TIME_IN').length;
  const totalTimeOut = scopedRecords.filter((r) => r.type === 'TIME_OUT').length;
  const activeDays = new Set(scopedRecords.map((r) => r.manilaDateKey)).size;

  const handleExportCsv = async (exportAll: boolean) => {
    const source = exportAll ? records : scopedRecords;
    if (source.length === 0) {
      onNotify('No attendance records available to export for this range.');
      return;
    }
    const csv = buildAttendanceCsv(source, timeFormat);
    const filename = exportAll
      ? `CLC_Attendance_All_${getManilaClockParts().dateKey}.csv`
      : `CLC_Attendance_${scope}_${selectedDateKey}.csv`;

    try {
      const outcome = await shareOrDownloadText(
        csv,
        filename,
        'text/csv;charset=utf-8',
        'CLC Attendance CSV Report'
      );
      onNotify(outcome === 'shared' ? 'CSV report shared.' : 'CSV report downloaded.');
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        onNotify('Unable to export CSV.');
      }
    }
  };

  const handleShareSummary = async () => {
    const lines = [
      'CLC ATTENDANCE CAMERA REPORT',
      'CLC Marketing Ventures Corp.',
      `Employee: ${profile.fullName} (${profile.employeeId})`,
      `Position: ${profile.position}`,
      `Branch: ${profile.branch}`,
      `Scope: ${scope.toUpperCase()} (${selectedDateKey})`,
      `Total TIME IN: ${totalTimeIn}`,
      `Total TIME OUT: ${totalTimeOut}`,
      '',
      ...scopedRecords.map(
        (r) =>
          `${r.manilaDateKey} | ${r.type === 'TIME_IN' ? 'TIME IN ' : 'TIME OUT'} | ${formatRecordDisplayTime(r, timeFormat)}`
      ),
    ];

    try {
      const outcome = await shareOrDownloadText(
        lines.join('\n'),
        `CLC_Summary_${scope}_${selectedDateKey}.txt`,
        'text/plain;charset=utf-8',
        'CLC Attendance Summary Report'
      );
      onNotify(outcome === 'shared' ? 'Report shared.' : 'Report summary saved.');
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        onNotify('Unable to share report.');
      }
    }
  };

  const handleBackupJson = async () => {
    setBusy(true);
    try {
      const bundle = await buildBackupBundle();
      const json = JSON.stringify(bundle, null, 2);
      const filename = `CLC_Backup_${getManilaClockParts().dateKey}.json`;
      const outcome = await shareOrDownloadText(
        json,
        filename,
        'application/json',
        'CLC Attendance JSON Backup'
      );
      onNotify(
        outcome === 'shared'
          ? `Backup shared (${bundle.records.length} records).`
          : `JSON backup saved (${bundle.records.length} records).`
      );
    } catch {
      onNotify('Failed to generate JSON backup.');
    } finally {
      setBusy(false);
    }
  };

  const handleBackupFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as {appName?: string; records?: unknown[]};
      if (parsed.appName !== 'CLC ATTENDANCE CAMERA' || !Array.isArray(parsed.records)) {
        onNotify('Invalid backup file. Choose a valid CLC ATTENDANCE CAMERA JSON backup.');
        return;
      }
      setRestoreCountPreview(parsed.records.length);
      setPendingRestoreJson(text);
    } catch {
      onNotify('Unable to read backup file. Ensure it is valid JSON.');
    }
  };

  const executeRestore = (mode: 'merge' | 'replace') => {
    if (!pendingRestoreJson) return;
    const raw = pendingRestoreJson;
    setPendingRestoreJson(null);
    onRequirePin(async () => {
      setBusy(true);
      try {
        const result = await restoreFromBackupJson(raw, mode);
        await onDatabaseUpdated();
        onNotify(
          `Restored ${result.restoredCount} records${
            result.skippedCount > 0 ? ` (${result.skippedCount} skipped)` : ''
          }.`
        );
      } catch (err) {
        onNotify((err as Error).message || 'Restore failed.');
      } finally {
        setBusy(false);
      }
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight">Attendance Reports</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {profile.fullName} · {profile.branch} · {profile.position}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#0C1812] border border-emerald-500/20">
            {(['daily', 'weekly', 'monthly'] as ReportScope[]).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setScope(item)}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold capitalize transition ${
                  scope === item
                    ? 'bg-emerald-500 text-slate-950 font-bold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {item}
              </button>
            ))}
          </div>

          <input
            type="date"
            value={selectedDateKey}
            onChange={(e) => {
              if (e.target.value) setSelectedDateKey(e.target.value);
            }}
            aria-label="Reference report date"
            className="min-h-[42px] rounded-xl border border-emerald-500/20 bg-[#0C1812] px-3 text-xs font-mono text-white focus:border-emerald-400 focus:outline-none"
          />
        </div>
      </div>

      {/* Summary Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl border border-emerald-500/20 bg-[#0C1812] p-4">
          <p className="text-xs text-slate-400">Total TIME IN</p>
          <p className="mt-1 font-mono text-2xl font-bold text-emerald-400 tabular-nums">
            {totalTimeIn}
          </p>
        </div>
        <div className="rounded-2xl border border-blue-500/20 bg-[#0C1812] p-4">
          <p className="text-xs text-slate-400">Total TIME OUT</p>
          <p className="mt-1 font-mono text-2xl font-bold text-blue-400 tabular-nums">
            {totalTimeOut}
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-500/15 bg-[#0C1812] p-4">
          <p className="text-xs text-slate-400">Records in Scope</p>
          <p className="mt-1 font-mono text-2xl font-bold text-white tabular-nums">
            {scopedRecords.length}
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-500/15 bg-[#0C1812] p-4">
          <p className="text-xs text-slate-400">Days Logged</p>
          <p className="mt-1 font-mono text-2xl font-bold text-white tabular-nums">
            {activeDays}
          </p>
        </div>
      </div>

      {/* Export, Backup & Restore Actions */}
      <div className="rounded-2xl border border-emerald-500/15 bg-[#0C1812] p-4 sm:p-5 space-y-3">
        <h3 className="text-sm font-bold text-white">Export &amp; Offline Backup</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => void handleExportCsv(false)}
            className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 active:scale-[0.98] transition"
          >
            <FileSpreadsheet className="w-4 h-4 shrink-0" />
            <span>Export CSV ({scope})</span>
          </button>
          <button
            type="button"
            onClick={() => void handleShareSummary()}
            className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-blue-500 active:scale-[0.98] transition"
          >
            <Share2 className="w-4 h-4 shrink-0" />
            <span>Share / Save Report</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleBackupJson()}
            className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-500/25 bg-[#060B08] px-4 py-2.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-950 transition"
          >
            <HardDriveDownload className="w-4 h-4 shrink-0" />
            <span>Backup JSON</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl border border-blue-500/25 bg-[#060B08] px-4 py-2.5 text-xs font-semibold text-blue-300 hover:bg-blue-950/60 transition"
          >
            <Upload className="w-4 h-4 shrink-0" />
            <span>Restore JSON</span>
          </button>
        </div>
        <div className="flex items-center justify-between pt-1">
          <p className="text-xs text-slate-400">
            JSON backup includes all local stamped photos and employee profile data.
          </p>
          <button
            type="button"
            onClick={() => void handleExportCsv(true)}
            className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export All CSV ({records.length})</span>
          </button>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          onChange={handleBackupFileSelected}
          className="hidden"
        />
      </div>

      {/* Employee Attendance History Table */}
      <div className="rounded-2xl border border-emerald-500/15 bg-[#0C1812] overflow-hidden">
        <div className="px-4 py-3.5 border-b border-emerald-500/15 flex items-center justify-between">
          <h3 className="text-sm font-bold text-white">Employee Attendance Log</h3>
          <span className="text-xs text-slate-400 font-mono tabular-nums">
            {scopedRecords.length} entries
          </span>
        </div>

        {scopedRecords.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            No attendance entries recorded for this {scope} period.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-emerald-500/15 text-slate-400 bg-[#08120D]">
                  <th className="py-3 px-4 font-semibold">Action</th>
                  <th className="py-3 px-4 font-semibold">Date</th>
                  <th className="py-3 px-4 font-semibold">Time</th>
                  <th className="py-3 px-4 font-semibold">Employee</th>
                  <th className="py-3 px-4 font-semibold">Branch</th>
                  <th className="py-3 px-4 font-semibold text-right">Photo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-emerald-500/10">
                {scopedRecords.map((rec) => {
                  const isTimeIn = rec.type === 'TIME_IN';
                  return (
                    <tr key={rec.id} className="hover:bg-emerald-950/30 transition">
                      <td
                        className={`py-3 px-4 font-bold whitespace-nowrap ${
                          isTimeIn ? 'text-emerald-400' : 'text-blue-400'
                        }`}
                      >
                        {isTimeIn ? 'TIME IN' : 'TIME OUT'}
                      </td>
                      <td className="py-3 px-4 text-slate-200 whitespace-nowrap font-mono tabular-nums">
                        {rec.manilaDateKey}
                      </td>
                      <td className="py-3 px-4 text-white font-semibold whitespace-nowrap font-mono tabular-nums">
                        {formatRecordDisplayTime(rec, timeFormat)}
                      </td>
                      <td className="py-3 px-4 text-slate-200 whitespace-nowrap">
                        {rec.employeeName}
                      </td>
                      <td className="py-3 px-4 text-slate-300 whitespace-nowrap">{rec.branch}</td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onViewPhoto(rec)}
                          className="text-xs font-semibold text-blue-400 hover:text-blue-300"
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={!!pendingRestoreJson}
        title="Restore Attendance Backup"
        message={`Found ${restoreCountPreview} attendance records in this backup. Merge new records with your existing local database?`}
        confirmLabel="Merge & Restore"
        onConfirm={() => executeRestore('merge')}
        onCancel={() => setPendingRestoreJson(null)}
      />
    </div>
  );
};
