import React from 'react';
import {Download, Share2, Trash2, X} from 'lucide-react';
import type {AttendanceRecord, TimeFormat} from '../types/attendance';
import {formatRecordDisplayTime} from '../utils/manilaTime';
import {shareOrDownloadImage} from '../utils/exportReports';

interface PhotoViewerModalProps {
  record: AttendanceRecord | null;
  timeFormat: TimeFormat;
  onClose: () => void;
  onRequestDelete: (record: AttendanceRecord) => void;
  onNotify: (message: string) => void;
}

export const PhotoViewerModal: React.FC<PhotoViewerModalProps> = ({
  record,
  timeFormat,
  onClose,
  onRequestDelete,
  onNotify,
}) => {
  if (!record) return null;

  const isTimeIn = record.type === 'TIME_IN';
  const displayTime = formatRecordDisplayTime(record, timeFormat);
  const filename = `CLC_${record.type}_${record.manilaDateKey}_${record.employeeId}.jpg`;

  const handleSaveOrShare = async () => {
    try {
      const result = await shareOrDownloadImage(
        record.photoDataUrl,
        filename,
        `CLC ${isTimeIn ? 'TIME IN' : 'TIME OUT'} - ${record.employeeName}`
      );
      onNotify(result === 'shared' ? 'Attendance photo shared.' : 'Attendance photo downloaded.');
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        onNotify('Unable to export photo.');
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black/95 backdrop-blur-md">
      <header className="flex items-center justify-between gap-4 px-4 py-3 border-b border-emerald-500/15 bg-[#060B08]/90">
        <div className="min-w-0">
          <p className={`text-xs font-bold tracking-wide ${isTimeIn ? 'text-emerald-400' : 'text-blue-400'}`}>
            {isTimeIn ? 'TIME IN RECORD' : 'TIME OUT RECORD'}
          </p>
          <p className="text-sm font-semibold text-white truncate">
            {record.formattedDate} · <span className="font-mono tabular-nums">{displayTime}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close photo viewer"
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-slate-900 text-slate-200 hover:bg-slate-800 transition shrink-0"
        >
          <X className="w-5 h-5" />
        </button>
      </header>

      <div className="flex-1 overflow-y-auto p-4 flex flex-col items-center justify-center gap-4">
        <div className="w-full max-w-2xl rounded-2xl overflow-hidden border border-emerald-500/20 bg-[#0C1812] shadow-2xl">
          <img
            src={record.photoDataUrl}
            alt={`${record.employeeName} ${record.type} attendance photo`}
            referrerPolicy="no-referrer"
            className="w-full max-h-[65vh] object-contain bg-black"
          />
        </div>

        <div className="w-full max-w-2xl rounded-2xl border border-emerald-500/15 bg-[#0C1812] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div>
            <p className="text-xs text-slate-400">Employee</p>
            <p className="font-semibold text-white">
              {record.employeeName} · <span className="font-mono text-slate-300">{record.employeeId}</span>
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Exact Time (Asia/Manila)</p>
            <p className="font-mono font-semibold text-white tabular-nums">
              {record.formattedTime12h} ({record.formattedTime24h})
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Branch</p>
            <p className="font-semibold text-emerald-300">{record.branch}</p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Position &amp; Lens</p>
            <p className="font-medium text-slate-200">
              {record.position} · {record.cameraFacing === 'user' ? 'Front Camera' : 'Rear Camera'}
            </p>
          </div>
        </div>
      </div>

      <footer className="px-4 py-3 border-t border-emerald-500/15 bg-[#060B08]/95 pb-safe">
        <div className="max-w-2xl mx-auto flex items-center gap-3">
          <button
            type="button"
            onClick={() => void handleSaveOrShare()}
            className="flex-1 min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-500 active:scale-[0.98] transition"
          >
            <Share2 className="w-4 h-4 shrink-0" />
            <span>Share / Save Photo</span>
          </button>
          <a
            href={record.photoDataUrl}
            download={filename}
            className="min-h-[46px] min-w-[46px] inline-flex items-center justify-center rounded-xl border border-emerald-500/25 bg-[#0C1812] px-4 text-emerald-300 hover:bg-emerald-950 transition"
            aria-label="Download JPEG"
          >
            <Download className="w-4 h-4" />
          </a>
          <button
            type="button"
            onClick={() => onRequestDelete(record)}
            className="min-h-[46px] min-w-[46px] inline-flex items-center justify-center rounded-xl border border-rose-500/30 bg-rose-950/40 px-4 text-rose-300 hover:bg-rose-900/50 transition"
            aria-label="Delete attendance record"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </footer>
    </div>
  );
};
