import React, {useMemo, useState} from 'react';
import {Calendar, Eye, Search} from 'lucide-react';
import type {AttendanceRecord, HistoryFilter, TimeFormat} from '../types/attendance';
import {
  formatRecordDisplayTime,
  getManilaClockParts,
  getManilaMonthPrefix,
  getManilaWeekDateKeys,
} from '../utils/manilaTime';

interface HistoryViewProps {
  records: AttendanceRecord[];
  timeFormat: TimeFormat;
  onViewPhoto: (record: AttendanceRecord) => void;
}

const FILTER_OPTIONS: {id: HistoryFilter; label: string}[] = [
  {id: 'ALL', label: 'All Records'},
  {id: 'TIME_IN', label: 'TIME IN'},
  {id: 'TIME_OUT', label: 'TIME OUT'},
  {id: 'TODAY', label: 'Today'},
  {id: 'WEEK', label: 'This Week'},
  {id: 'MONTH', label: 'This Month'},
];

export const HistoryView: React.FC<HistoryViewProps> = ({
  records,
  timeFormat,
  onViewPhoto,
}) => {
  const [filter, setFilter] = useState<HistoryFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredRecords = useMemo(() => {
    const nowMs = Date.now();
    const todayKey = getManilaClockParts(nowMs).dateKey;
    const weekKeys = getManilaWeekDateKeys(nowMs);
    const monthPrefix = getManilaMonthPrefix(nowMs);
    const q = searchQuery.trim().toLowerCase();

    return records.filter((rec) => {
      if (filter === 'TIME_IN' && rec.type !== 'TIME_IN') return false;
      if (filter === 'TIME_OUT' && rec.type !== 'TIME_OUT') return false;
      if (filter === 'TODAY' && rec.manilaDateKey !== todayKey) return false;
      if (filter === 'WEEK' && !weekKeys.has(rec.manilaDateKey)) return false;
      if (filter === 'MONTH' && !rec.manilaDateKey.startsWith(monthPrefix)) return false;

      if (q) {
        const haystack = `${rec.employeeName} ${rec.employeeId} ${rec.branch} ${rec.position} ${rec.formattedDate}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [filter, records, searchQuery]);

  const timeInCount = filteredRecords.filter((r) => r.type === 'TIME_IN').length;
  const timeOutCount = filteredRecords.filter((r) => r.type === 'TIME_OUT').length;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight">Attendance History</h2>
          <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
            {filteredRecords.length} records · {timeInCount} TIME IN · {timeOutCount} TIME OUT
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search date, name, branch..."
            className="w-full min-h-[44px] rounded-xl border border-emerald-500/20 bg-[#0C1812] pl-10 pr-3.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
          />
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {FILTER_OPTIONS.map((opt) => {
          const active = filter === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFilter(opt.id)}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                active
                  ? 'bg-emerald-500 text-slate-950 font-bold'
                  : 'border border-emerald-500/20 bg-[#0C1812] text-slate-300 hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* Records List */}
      {filteredRecords.length === 0 ? (
        <div className="rounded-2xl border border-emerald-500/15 bg-[#0C1812] p-10 text-center space-y-2">
          <Calendar className="w-8 h-8 text-emerald-400/70 mx-auto" />
          <h3 className="text-base font-bold text-white">No attendance records found</h3>
          <p className="text-xs text-slate-400 max-w-xs mx-auto">
            {records.length === 0
              ? 'Use TIME IN or TIME OUT from the dashboard to capture your first attendance photo.'
              : 'Try selecting All Records or clearing your search filter.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filteredRecords.map((rec) => {
            const isTimeIn = rec.type === 'TIME_IN';
            const displayTime = formatRecordDisplayTime(rec, timeFormat);
            return (
              <button
                key={rec.id}
                type="button"
                onClick={() => onViewPhoto(rec)}
                className="w-full rounded-2xl border border-emerald-500/15 bg-[#0C1812] p-3.5 flex items-center gap-4 text-left hover:border-emerald-400/45 active:scale-[0.99] transition"
              >
                <div className="w-20 h-20 rounded-xl overflow-hidden border border-emerald-500/20 bg-black shrink-0">
                  <img
                    src={rec.photoDataUrl}
                    alt={`${rec.employeeName} ${rec.type}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-xs font-extrabold tracking-wide ${
                        isTimeIn ? 'text-emerald-400' : 'text-blue-400'
                      }`}
                    >
                      {isTimeIn ? 'TIME IN' : 'TIME OUT'}
                    </span>
                    <span className="font-mono text-sm font-bold text-white tabular-nums">
                      {displayTime}
                    </span>
                  </div>

                  <p className="text-sm font-bold text-white truncate">{rec.employeeName}</p>
                  <p className="text-xs text-slate-300 truncate">{rec.formattedDate}</p>
                  <p className="text-xs text-slate-400 truncate">
                    {rec.branch} · {rec.position}
                  </p>
                </div>

                <div className="w-9 h-9 rounded-xl bg-[#060B08] border border-emerald-500/20 flex items-center justify-center text-slate-300 shrink-0">
                  <Eye className="w-4 h-4" />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
