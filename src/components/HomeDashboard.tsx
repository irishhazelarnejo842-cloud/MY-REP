import React, {useEffect, useRef, useState} from 'react';
import {
  ArrowRight,
  Building2,
  Camera,
  Clock,
  History,
  LogIn,
  LogOut,
  User,
  Video,
  VideoOff,
} from 'lucide-react';
import {useManilaClock} from '../hooks/useManilaClock';
import type {
  AppSettings,
  AttendanceRecord,
  AttendanceType,
  EmployeeProfile,
} from '../types/attendance';
import {formatRecordDisplayTime} from '../utils/manilaTime';

interface HomeDashboardProps {
  profile: EmployeeProfile;
  settings: AppSettings;
  records: AttendanceRecord[];
  onStartAttendance: (type: AttendanceType) => void;
  onOpenHistory: () => void;
  onViewPhoto: (record: AttendanceRecord) => void;
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  profile,
  settings,
  records,
  onStartAttendance,
  onOpenHistory,
  onViewPhoto,
}) => {
  const clock = useManilaClock();
  const todayRecords = records.filter((r) => r.manilaDateKey === clock.dateKey);
  const todayInCount = todayRecords.filter((r) => r.type === 'TIME_IN').length;
  const todayOutCount = todayRecords.filter((r) => r.type === 'TIME_OUT').length;
  const latestRecord = records[0] ?? null;

  const [previewActive, setPreviewActive] = useState(false);
  const [previewError, setPreviewError] = useState(false);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const previewStreamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    let cancelled = false;

    const stopPreview = () => {
      if (previewStreamRef.current) {
        previewStreamRef.current.getTracks().forEach((t) => t.stop());
        previewStreamRef.current = null;
      }
      if (previewVideoRef.current) {
        previewVideoRef.current.srcObject = null;
      }
    };

    const startPreview = async () => {
      if (!previewActive || !navigator.mediaDevices?.getUserMedia) {
        stopPreview();
        return;
      }
      setPreviewError(false);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {facingMode: {ideal: settings.defaultCameraFacing}, width: {ideal: 640}},
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        previewStreamRef.current = stream;
        if (previewVideoRef.current) {
          previewVideoRef.current.srcObject = stream;
          await previewVideoRef.current.play();
        }
      } catch {
        if (!cancelled) {
          setPreviewError(true);
          setPreviewActive(false);
        }
      }
    };

    void startPreview();
    return () => {
      cancelled = true;
      stopPreview();
    };
  }, [previewActive, settings.defaultCameraFacing]);

  const timeParts =
    settings.timeFormat === '24h'
      ? {main: clock.time24h, period: '24H'}
      : {main: `${clock.hours12}:${clock.minutes}:${clock.seconds}`, period: clock.ampm};

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left Column: Branding, Live Clock & Primary Time In / Time Out Actions */}
      <div className="lg:col-span-7 space-y-5">
        {/* Official Brand Hero Card */}
        <section className="rounded-3xl border border-emerald-500/20 bg-gradient-to-br from-[#0E2417] via-[#0A1810] to-[#070E0A] p-5 sm:p-6 shadow-xl">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden border border-emerald-400/40 bg-[#060B08] shrink-0 shadow-[0_0_24px_rgba(34,197,94,0.18)]">
              <img
                src="/assets/aistudio/CLCAPPS_2440e608.jpg"
                alt="CLC Attendance Camera Logo"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-emerald-400 tracking-wide">
                CLC Marketing Ventures Corp.
              </p>
              <h1 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight truncate">
                CLC ATTENDANCE CAMERA
              </h1>
              <p className="mt-1 text-xs text-slate-300 flex items-center gap-1.5 truncate">
                <Building2 className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                <span>Branch: {profile.branch}</span>
              </p>
            </div>
          </div>

          {/* Live Philippine Clock */}
          <div className="mt-5 pt-5 border-t border-emerald-500/15">
            <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5 font-medium text-emerald-300">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>Philippine Standard Time (Asia/Manila)</span>
              </span>
              <span className="font-medium text-slate-300">{clock.dayName}</span>
            </div>

            <div className="mt-2 flex items-baseline gap-3">
              <span className="font-mono text-4xl sm:text-5xl font-bold tracking-tight text-white tabular-nums">
                {timeParts.main}
              </span>
              <span className="font-mono text-lg sm:text-xl font-bold text-emerald-400">
                {timeParts.period}
              </span>
            </div>

            <p className="mt-1.5 text-sm sm:text-base font-semibold text-slate-200">
              {clock.dayName}, {clock.fullDate}
            </p>
          </div>
        </section>

        {/* Primary Thumb-Zone TIME IN / TIME OUT Actions */}
        <section className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <button
            type="button"
            onClick={() => onStartAttendance('TIME_IN')}
            className="min-h-[84px] rounded-2xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] transition p-5 flex items-center justify-between gap-4 text-left shadow-[0_10px_28px_rgba(34,197,94,0.22)]"
          >
            <div>
              <span className="block text-xl font-extrabold tracking-tight text-slate-950">
                TIME IN
              </span>
              <span className="block text-xs font-semibold text-emerald-950/85 mt-0.5">
                Open camera &amp; capture selfie
              </span>
            </div>
            <div className="w-12 h-12 rounded-xl bg-slate-950/15 flex items-center justify-center text-slate-950 shrink-0">
              <LogIn className="w-6 h-6" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => onStartAttendance('TIME_OUT')}
            className="min-h-[84px] rounded-2xl bg-blue-600 hover:bg-blue-500 active:scale-[0.98] transition p-5 flex items-center justify-between gap-4 text-left shadow-[0_10px_28px_rgba(37,99,235,0.22)]"
          >
            <div>
              <span className="block text-xl font-extrabold tracking-tight text-white">
                TIME OUT
              </span>
              <span className="block text-xs font-semibold text-blue-100/90 mt-0.5">
                Capture departure photo
              </span>
            </div>
            <div className="w-12 h-12 rounded-xl bg-white/15 flex items-center justify-center text-white shrink-0">
              <LogOut className="w-6 h-6" />
            </div>
          </button>
        </section>

        {/* Today's Quick Attendance Summary */}
        <section className="rounded-2xl border border-emerald-500/15 bg-[#0C1812] p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-white">Today&apos;s Activity</h2>
              <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                {todayInCount} Time In · {todayOutCount} Time Out · {todayRecords.length} total today
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenHistory}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/25 bg-[#060B08] px-3.5 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-950 transition whitespace-nowrap shrink-0"
            >
              <History className="w-4 h-4 shrink-0" />
              <span>History</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          </div>

          {latestRecord ? (
            <button
              type="button"
              onClick={() => onViewPhoto(latestRecord)}
              className="mt-4 w-full rounded-xl border border-emerald-500/15 bg-[#060B08] p-3 flex items-center gap-3.5 text-left hover:border-emerald-400/40 transition"
            >
              <img
                src={latestRecord.photoDataUrl}
                alt="Latest attendance capture"
                referrerPolicy="no-referrer"
                className="w-14 h-14 rounded-lg object-cover border border-emerald-500/20 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <p
                  className={`text-xs font-bold ${
                    latestRecord.type === 'TIME_IN' ? 'text-emerald-400' : 'text-blue-400'
                  }`}
                >
                  Latest: {latestRecord.type === 'TIME_IN' ? 'TIME IN' : 'TIME OUT'}
                </p>
                <p className="font-mono text-sm font-semibold text-white tabular-nums truncate mt-0.5">
                  {formatRecordDisplayTime(latestRecord, settings.timeFormat)}
                </p>
                <p className="text-xs text-slate-400 truncate">{latestRecord.formattedDate}</p>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>
          ) : (
            <p className="mt-3 text-xs text-slate-400">
              No attendance records saved yet. Tap TIME IN or TIME OUT to capture your first stamped photo.
            </p>
          )}
        </section>
      </div>

      {/* Right Column: Employee Identity Card & Quick Camera Preview */}
      <div className="lg:col-span-5 space-y-5">
        {/* Employee Card */}
        <section className="rounded-2xl border border-emerald-500/15 bg-[#0C1812] p-5">
          <div className="flex items-center gap-4">
            {profile.profilePhotoDataUrl ? (
              <img
                src={profile.profilePhotoDataUrl}
                alt={profile.fullName}
                referrerPolicy="no-referrer"
                className="w-14 h-14 rounded-2xl object-cover border border-emerald-400/40 shrink-0"
              />
            ) : (
              <div className="w-14 h-14 rounded-2xl bg-emerald-950 border border-emerald-500/30 flex items-center justify-center text-emerald-300 shrink-0">
                <User className="w-6 h-6" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-400">Active Employee</p>
              <h2 className="text-lg font-bold text-white truncate">{profile.fullName}</h2>
              <p className="font-mono text-xs text-emerald-400 mt-0.5">{profile.employeeId}</p>
            </div>
          </div>

          <div className="mt-4 pt-4 border-t border-emerald-500/15 grid grid-cols-2 gap-3 text-xs">
            <div>
              <p className="text-slate-400">Position</p>
              <p className="font-semibold text-slate-100 mt-0.5 truncate">{profile.position}</p>
            </div>
            <div>
              <p className="text-slate-400">Branch</p>
              <p className="font-semibold text-emerald-300 mt-0.5 truncate">{profile.branch}</p>
            </div>
          </div>
        </section>

        {/* Quick Camera Preview Card */}
        <section className="rounded-2xl border border-emerald-500/15 bg-[#0C1812] p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Camera className="w-4 h-4 text-emerald-400 shrink-0" />
              <h2 className="text-sm font-bold text-white">Camera Preview</h2>
            </div>
            <button
              type="button"
              onClick={() => setPreviewActive((prev) => !prev)}
              className="min-h-[38px] px-3 rounded-lg border border-emerald-500/25 bg-[#060B08] text-xs font-semibold text-slate-200 hover:border-emerald-400/50 transition"
            >
              {previewActive ? 'Pause Preview' : 'Enable Preview'}
            </button>
          </div>

          <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden border border-emerald-500/20 bg-[#050A07] flex items-center justify-center">
            {previewActive ? (
              <video
                ref={previewVideoRef}
                playsInline
                muted
                autoPlay
                className={`w-full h-full object-cover ${
                  settings.defaultCameraFacing === 'user' && settings.mirrorFrontCamera ? '-scale-x-100' : ''
                }`}
              />
            ) : (
              <div className="p-4 text-center space-y-2.5">
                <div className="w-11 h-11 rounded-xl bg-emerald-950/80 border border-emerald-500/25 flex items-center justify-center text-emerald-400 mx-auto">
                  {previewError ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
                </div>
                <p className="text-xs text-slate-300 max-w-[230px]">
                  {previewError
                    ? 'Camera permission is disabled. Open Attendance Camera to grant access.'
                    : 'Tap Enable Preview to test your lens or press TIME IN / TIME OUT directly.'}
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
