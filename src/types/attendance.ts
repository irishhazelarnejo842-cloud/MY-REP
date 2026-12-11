export type AttendanceType = 'TIME_IN' | 'TIME_OUT';
export type CameraFacing = 'user' | 'environment';
export type TimeFormat = '12h' | '24h';
export type PhotoQuality = 'high' | 'standard';
export type NavTab = 'home' | 'attendance' | 'history' | 'reports' | 'settings';
export type HistoryFilter = 'ALL' | 'TIME_IN' | 'TIME_OUT' | 'TODAY' | 'WEEK' | 'MONTH';
export type ReportScope = 'daily' | 'weekly' | 'monthly';

export interface EmployeeProfile {
  id: 'active';
  employeeId: string;
  fullName: string;
  position: string;
  branch: string;
  profilePhotoDataUrl: string | null;
  updatedAt: number;
}

export interface AttendanceRecord {
  id: string;
  type: AttendanceType;
  timestampMs: number;
  manilaDateKey: string;
  formattedDate: string;
  formattedTime12h: string;
  formattedTime24h: string;
  employeeId: string;
  employeeName: string;
  position: string;
  branch: string;
  photoDataUrl: string;
  cameraFacing: CameraFacing;
  createdAt: number;
}

export interface AppSettings {
  id: 'singleton';
  defaultCameraFacing: CameraFacing;
  mirrorFrontCamera: boolean;
  photoQuality: PhotoQuality;
  timeFormat: TimeFormat;
  pinEnabled: boolean;
  adminPinHash: string | null;
}

export interface BackupBundle {
  appName: 'CLC ATTENDANCE CAMERA';
  company: 'CLC Marketing Ventures Corp.';
  version: number;
  exportedAt: number;
  profile: EmployeeProfile;
  settings: Pick<AppSettings, 'defaultCameraFacing' | 'mirrorFrontCamera' | 'photoQuality' | 'timeFormat'>;
  records: AttendanceRecord[];
}
