import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  Camera,
  Check,
  FlipHorizontal,
  ImagePlus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  VideoOff,
} from 'lucide-react';
import {useManilaClock} from '../hooks/useManilaClock';
import type {
  AppSettings,
  AttendanceRecord,
  AttendanceType,
  CameraFacing,
  EmployeeProfile,
} from '../types/attendance';
import {getManilaClockParts, type ManilaClockParts} from '../utils/manilaTime';
import {renderStampedAttendancePhoto} from '../utils/photoStamp';

interface AttendanceCameraViewProps {
  initialType: AttendanceType;
  profile: EmployeeProfile;
  settings: AppSettings;
  onSaveRecord: (record: AttendanceRecord) => Promise<void>;
  onCancel?: () => void;
}

interface CapturedDraft {
  id: string;
  type: AttendanceType;
  photoDataUrl: string;
  clock: ManilaClockParts;
  facing: CameraFacing;
}

export const AttendanceCameraView: React.FC<AttendanceCameraViewProps> = ({
  initialType,
  profile,
  settings,
  onSaveRecord,
  onCancel,
}) => {
  const liveClock = useManilaClock();
  const [actionType, setActionType] = useState<AttendanceType>(initialType);
  const [facing, setFacing] = useState<CameraFacing>(settings.defaultCameraFacing);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturing, setCapturing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [flashActive, setFlashActive] = useState(false);
  const [draft, setDraft] = useState<CapturedDraft | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setActionType(initialType);
    setDraft(null);
  }, [initialType]);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
  }, []);

  const startCamera = useCallback(async () => {
    stopStream();
    setCameraError(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Live camera streaming is unavailable in this browser. Use Capture via Device Camera below.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: {ideal: facing},
          width: {ideal: 1280},
          height: {ideal: 960},
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraReady(true);
    } catch {
      try {
        const fallbackStream = await navigator.mediaDevices.getUserMedia({video: true, audio: false});
        streamRef.current = fallbackStream;
        if (videoRef.current) {
          videoRef.current.srcObject = fallbackStream;
          await videoRef.current.play();
        }
        setCameraReady(true);
      } catch {
        setCameraError(
          'Camera permission denied or no camera detected. Allow camera permission or use Device Camera Capture below.'
        );
      }
    }
  }, [facing, stopStream]);

  useEffect(() => {
    if (!draft) {
      void startCamera();
    } else {
      stopStream();
    }
    return () => {
      stopStream();
    };
  }, [draft, startCamera, stopStream]);

  const handleToggleFacing = () => {
    setFacing((prev) => (prev === 'user' ? 'environment' : 'user'));
  };

  const handleCapture = async () => {
    const video = videoRef.current;
    if (!video || !cameraReady || video.videoWidth === 0) return;

    setCapturing(true);
    setFlashActive(true);
    window.setTimeout(() => setFlashActive(false), 180);

    try {
      const captureClock = getManilaClockParts(new Date());
      const mirror = facing === 'user' && settings.mirrorFrontCamera;
      const stampedDataUrl = await renderStampedAttendancePhoto({
        source: video,
        sourceWidth: video.videoWidth,
        sourceHeight: video.videoHeight,
        mirror,
        type: actionType,
        clock: captureClock,
        profile,
        facing,
        quality: settings.photoQuality,
      });

      setDraft({
        id: crypto.randomUUID(),
        type: actionType,
        photoDataUrl: stampedDataUrl,
        clock: captureClock,
        facing,
      });
    } catch {
      setCameraError('Unable to capture frame. Please try again.');
    } finally {
      setCapturing(false);
    }
  };

  const handleFallbackFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setCapturing(true);
    try {
      const imageUrl = URL.createObjectURL(file);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Failed to load captured photo'));
        el.src = imageUrl;
      });
      const captureClock = getManilaClockParts(new Date());
      const stampedDataUrl = await renderStampedAttendancePhoto({
        source: img,
        sourceWidth: img.naturalWidth,
        sourceHeight: img.naturalHeight,
        mirror: false,
        type: actionType,
        clock: captureClock,
        profile,
        facing,
        quality: settings.photoQuality,
      });
      URL.revokeObjectURL(imageUrl);

      setDraft({
        id: crypto.randomUUID(),
        type: actionType,
        photoDataUrl: stampedDataUrl,
        clock: captureClock,
        facing,
      });
    } catch {
      setCameraError('Could not process the selected photo.');
    } finally {
      setCapturing(false);
    }
  };

  const handleSave = async () => {
    if (!draft || saving) return;
    setSaving(true);
    try {
      const record: AttendanceRecord = {
        id: draft.id,
        type: draft.type,
        timestampMs: draft.clock.timestampMs,
        manilaDateKey: draft.clock.dateKey,
        formattedDate: `${draft.clock.dayName}, ${draft.clock.fullDate}`,
        formattedTime12h: draft.clock.time12h,
        formattedTime24h: draft.clock.time24h,
        employeeId: profile.employeeId,
        employeeName: profile.fullName,
        position: profile.position,
        branch: profile.branch,
        photoDataUrl: draft.photoDataUrl,
        cameraFacing: draft.facing,
        createdAt: Date.now(),
      };
      await onSaveRecord(record);
      setDraft(null);
    } finally {
      setSaving(false);
    }
  };

  const isTimeIn = actionType === 'TIME_IN';
  const liveDisplayTime = settings.timeFormat === '24h' ? liveClock.time24h : liveClock.time12h;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight">Attendance Camera</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {profile.fullName} · {profile.branch} · {profile.position}
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#0C1812] border border-emerald-500/20">
          <button
            type="button"
            disabled={!!draft}
            onClick={() => setActionType('TIME_IN')}
            className={`min-h-[40px] px-4 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition ${
              isTimeIn
                ? 'bg-emerald-500 text-slate-950 shadow-sm'
                : 'text-slate-300 hover:text-white disabled:opacity-50'
            }`}
          >
            TIME IN
          </button>
          <button
            type="button"
            disabled={!!draft}
            onClick={() => setActionType('TIME_OUT')}
            className={`min-h-[40px] px-4 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition ${
              !isTimeIn
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-300 hover:text-white disabled:opacity-50'
            }`}
          >
            TIME OUT
          </button>
        </div>
      </div>

      {/* Viewfinder / Stamped Photo Preview */}
      <div className="relative rounded-3xl overflow-hidden border border-emerald-500/25 bg-black shadow-2xl">
        {flashActive && (
          <div className="absolute inset-0 z-30 bg-white/85 pointer-events-none transition-opacity duration-150" />
        )}

        {draft ? (
          <div className="relative bg-black">
            <img
              src={draft.photoDataUrl}
              alt="Stamped attendance preview"
              referrerPolicy="no-referrer"
              className="w-full max-h-[62vh] object-contain mx-auto"
            />
          </div>
        ) : (
          <div className="relative aspect-[3/4] sm:aspect-[4/3] max-h-[62vh] w-full bg-[#050A07] flex items-center justify-center overflow-hidden">
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className={`w-full h-full object-cover ${
                facing === 'user' && settings.mirrorFrontCamera ? '-scale-x-100' : ''
              } ${cameraReady ? 'opacity-100' : 'opacity-0'}`}
            />

            {!cameraReady && !cameraError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
                <RefreshCw className="w-8 h-8 text-emerald-400 animate-spin" />
                <p className="text-sm font-medium text-slate-300">Starting {facing === 'user' ? 'front' : 'rear'} camera...</p>
              </div>
            )}

            {cameraError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center bg-[#07110B]">
                <div className="w-14 h-14 rounded-2xl bg-emerald-950/90 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                  <VideoOff className="w-7 h-7" />
                </div>
                <div className="max-w-sm">
                  <h3 className="text-base font-bold text-white">Camera Preview Unavailable</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{cameraError}</p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => void startCamera()}
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-[#0C1812] px-4 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-950 transition"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>Retry Live Camera</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-500 transition"
                  >
                    <ImagePlus className="w-4 h-4" />
                    <span>Device Camera Capture</span>
                  </button>
                </div>
              </div>
            )}

            {/* Live Overlay Preview (mirrors what Canvas burns into saved photo) */}
            {cameraReady && (
              <>
                <div className="absolute top-0 inset-x-0 p-3.5 bg-gradient-to-b from-black/75 to-transparent flex items-center justify-between gap-2 pointer-events-none">
                  <span className="text-[11px] font-bold tracking-wide text-slate-100">
                    CLC MARKETING VENTURES CORP.
                  </span>
                  <span
                    className={`px-3 py-1 rounded-lg text-xs font-extrabold tracking-wide ${
                      isTimeIn ? 'bg-emerald-500 text-slate-950' : 'bg-blue-600 text-white'
                    }`}
                  >
                    {isTimeIn ? 'TIME IN' : 'TIME OUT'}
                  </span>
                </div>

                <div className="absolute bottom-0 inset-x-0 p-3.5 bg-gradient-to-t from-black/90 via-black/70 to-transparent flex items-end gap-3 pointer-events-none">
                  <img
                    src="/assets/aistudio/CLCAPPS_2440e608.jpg"
                    alt="CLC Logo"
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-xl object-cover border border-emerald-400/50 shrink-0"
                  />
                  <div className="min-w-0">
                    <p
                      className={`font-mono text-lg sm:text-xl font-bold tabular-nums leading-tight ${
                        isTimeIn ? 'text-emerald-400' : 'text-blue-400'
                      }`}
                    >
                      {liveDisplayTime}
                    </p>
                    <p className="text-xs font-semibold text-white truncate">
                      {liveClock.dayName}, {liveClock.fullDate}
                    </p>
                    <p className="text-xs text-slate-200 truncate">
                      {profile.fullName} · {profile.branch} · {profile.position}
                    </p>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture={facing === 'user' ? 'user' : 'environment'}
        onChange={handleFallbackFile}
        className="hidden"
      />

      {/* Camera Action Controls */}
      {!draft ? (
        <div className="rounded-2xl border border-emerald-500/15 bg-[#0C1812] p-4 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleToggleFacing}
            className="min-h-[48px] inline-flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-[#060B08] px-4 py-2.5 text-xs font-semibold text-slate-100 hover:border-emerald-400/50 active:scale-[0.98] transition"
          >
            <FlipHorizontal className="w-4 h-4 text-blue-400 shrink-0" />
            <span>{facing === 'user' ? 'Front Lens' : 'Rear Lens'}</span>
          </button>

          <button
            type="button"
            disabled={!cameraReady || capturing}
            onClick={() => void handleCapture()}
            className={`flex-1 max-w-xs min-h-[52px] inline-flex items-center justify-center gap-2.5 rounded-2xl px-6 py-3 text-sm font-extrabold active:scale-[0.98] transition disabled:opacity-45 ${
              isTimeIn
                ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400 shadow-[0_0_24px_rgba(34,197,94,0.28)]'
                : 'bg-blue-600 text-white hover:bg-blue-500 shadow-[0_0_24px_rgba(37,99,235,0.28)]'
            }`}
          >
            <Camera className="w-5 h-5 shrink-0" />
            <span>{capturing ? 'Stamping...' : `Capture ${isTimeIn ? 'TIME IN' : 'TIME OUT'}`}</span>
          </button>

          {onCancel ? (
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[48px] px-3.5 rounded-xl text-xs font-semibold text-slate-400 hover:text-white transition"
            >
              Back
            </button>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Capture using device camera app"
              className="min-h-[48px] min-w-[48px] inline-flex items-center justify-center rounded-xl border border-emerald-500/20 bg-[#060B08] text-slate-300 hover:text-white transition"
            >
              <ImagePlus className="w-4 h-4" />
            </button>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-emerald-500/20 bg-[#0C1812] p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs text-emerald-300">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>
              Timestamp locked at <strong className="font-mono">{draft.clock.time12h}</strong> · Ready to save locally.
            </span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setDraft(null)}
              disabled={saving}
              className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-[#060B08] px-4 py-2.5 text-sm font-bold text-slate-200 hover:bg-slate-900 active:scale-[0.98] transition"
            >
              <RotateCcw className="w-4 h-4 shrink-0" />
              <span>Retake Photo</span>
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving}
              className={`min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-extrabold active:scale-[0.98] transition disabled:opacity-50 ${
                draft.type === 'TIME_IN'
                  ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                  : 'bg-blue-600 text-white hover:bg-blue-500'
              }`}
            >
              <Check className="w-4 h-4 shrink-0" />
              <span>{saving ? 'Saving...' : 'Save Photo & Record'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
