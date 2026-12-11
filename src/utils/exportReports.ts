import type {AttendanceRecord, TimeFormat} from '../types/attendance';
import {formatRecordDisplayTime} from './manilaTime';

function escapeCsvCell(value: string): string {
  const safe = value.replace(/"/g, '""');
  return `"${safe}"`;
}

export function buildAttendanceCsv(records: AttendanceRecord[], timeFormat: TimeFormat): string {
  const headers = [
    'Record ID',
    'Action Type',
    'Date (Asia/Manila)',
    'Time',
    '12H Time',
    '24H Time',
    'Employee ID',
    'Employee Name',
    'Position',
    'Branch',
    'Camera Lens',
    'Epoch Timestamp',
  ];

  const rows = records.map((rec) => [
    rec.id,
    rec.type === 'TIME_IN' ? 'TIME IN' : 'TIME OUT',
    rec.formattedDate,
    formatRecordDisplayTime(rec, timeFormat),
    rec.formattedTime12h,
    rec.formattedTime24h,
    rec.employeeId,
    rec.employeeName,
    rec.position,
    rec.branch,
    rec.cameraFacing === 'user' ? 'Front Camera' : 'Rear Camera',
    String(rec.timestampMs),
  ]);

  const lines = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(','));
  return '\uFEFF' + lines.join('\r\n');
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadDataUrl(dataUrl: string, filename: string): void {
  const anchor = document.createElement('a');
  anchor.href = dataUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}

export async function shareOrDownloadText(
  content: string,
  filename: string,
  mimeType: string,
  title: string
): Promise<'shared' | 'downloaded'> {
  const blob = new Blob([content], {type: mimeType});
  const file = new File([blob], filename, {type: mimeType});

  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({files: [file]})
  ) {
    try {
      await navigator.share({
        title,
        files: [file],
      });
      return 'shared';
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        throw err;
      }
    }
  }

  downloadBlob(blob, filename);
  return 'downloaded';
}

export async function shareOrDownloadImage(
  dataUrl: string,
  filename: string,
  title: string
): Promise<'shared' | 'downloaded'> {
  try {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    const file = new File([blob], filename, {type: 'image/jpeg'});

    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({files: [file]})
    ) {
      await navigator.share({title, files: [file]});
      return 'shared';
    }
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') {
      throw err;
    }
  }

  downloadDataUrl(dataUrl, filename);
  return 'downloaded';
}
