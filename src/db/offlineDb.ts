import type {
  AppSettings,
  AttendanceRecord,
  BackupBundle,
  EmployeeProfile,
} from '../types/attendance';

const DB_NAME = 'clc_attendance_camera_db';
const DB_VERSION = 1;

const STORE_PROFILE = 'employee_profile';
const STORE_SETTINGS = 'app_settings';
const STORE_RECORDS = 'attendance_records';

export const DEFAULT_PROFILE: EmployeeProfile = {
  id: 'active',
  employeeId: 'CLC-001',
  fullName: 'Juan Dela Cruz',
  position: 'CLCMV - FURNITURE',
  branch: 'EMCOR QUEZON',
  profilePhotoDataUrl: null,
  updatedAt: Date.now(),
};

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'singleton',
  defaultCameraFacing: 'user',
  mirrorFrontCamera: true,
  photoQuality: 'high',
  timeFormat: '12h',
  pinEnabled: false,
  adminPinHash: null,
};

let dbPromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains(STORE_PROFILE)) {
        db.createObjectStore(STORE_PROFILE, {keyPath: 'id'});
      }

      if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
        db.createObjectStore(STORE_SETTINGS, {keyPath: 'id'});
      }

      if (!db.objectStoreNames.contains(STORE_RECORDS)) {
        const recordStore = db.createObjectStore(STORE_RECORDS, {keyPath: 'id'});
        recordStore.createIndex('by_timestamp', 'timestampMs', {unique: false});
        recordStore.createIndex('by_dateKey', 'manilaDateKey', {unique: false});
        recordStore.createIndex('by_type', 'type', {unique: false});
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error('Failed to open local attendance database'));
    };
  });

  return dbPromise;
}

function reqToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error('Database transaction aborted'));
    tx.onerror = () => reject(tx.error ?? new Error('Database transaction error'));
  });
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage && navigator.storage.persist) {
      return await navigator.storage.persist();
    }
  } catch {
    // Non-fatal if browser denies persist prompt
  }
  return false;
}

export async function initDatabase(): Promise<{
  profile: EmployeeProfile;
  settings: AppSettings;
  records: AttendanceRecord[];
}> {
  await requestPersistentStorage();
  const db = await openDatabase();
  const tx = db.transaction([STORE_PROFILE, STORE_SETTINGS, STORE_RECORDS], 'readwrite');

  const profileStore = tx.objectStore(STORE_PROFILE);
  const settingsStore = tx.objectStore(STORE_SETTINGS);
  const recordsStore = tx.objectStore(STORE_RECORDS);

  let profile = (await reqToPromise(profileStore.get('active'))) as EmployeeProfile | undefined;
  if (!profile) {
    profile = {...DEFAULT_PROFILE, updatedAt: Date.now()};
    profileStore.put(profile);
  }

  let settings = (await reqToPromise(settingsStore.get('singleton'))) as AppSettings | undefined;
  if (!settings) {
    settings = {...DEFAULT_SETTINGS};
    settingsStore.put(settings);
  }

  const allRecords = (await reqToPromise(recordsStore.getAll())) as AttendanceRecord[];
  await txDone(tx);

  allRecords.sort((a, b) => b.timestampMs - a.timestampMs);
  return {profile, settings, records: allRecords};
}

export async function getProfile(): Promise<EmployeeProfile> {
  const db = await openDatabase();
  const tx = db.transaction(STORE_PROFILE, 'readonly');
  const found = (await reqToPromise(tx.objectStore(STORE_PROFILE).get('active'))) as
    | EmployeeProfile
    | undefined;
  await txDone(tx);
  return found ?? {...DEFAULT_PROFILE};
}

export async function saveProfile(profile: EmployeeProfile): Promise<EmployeeProfile> {
  const db = await openDatabase();
  const updated: EmployeeProfile = {
    ...profile,
    id: 'active',
    updatedAt: Date.now(),
  };
  const tx = db.transaction(STORE_PROFILE, 'readwrite');
  tx.objectStore(STORE_PROFILE).put(updated);
  await txDone(tx);
  return updated;
}

export async function getSettings(): Promise<AppSettings> {
  const db = await openDatabase();
  const tx = db.transaction(STORE_SETTINGS, 'readonly');
  const found = (await reqToPromise(tx.objectStore(STORE_SETTINGS).get('singleton'))) as
    | AppSettings
    | undefined;
  await txDone(tx);
  return found ?? {...DEFAULT_SETTINGS};
}

export async function saveSettings(settings: AppSettings): Promise<AppSettings> {
  const db = await openDatabase();
  const updated: AppSettings = {...settings, id: 'singleton'};
  const tx = db.transaction(STORE_SETTINGS, 'readwrite');
  tx.objectStore(STORE_SETTINGS).put(updated);
  await txDone(tx);
  return updated;
}

export async function getAllAttendanceRecords(): Promise<AttendanceRecord[]> {
  const db = await openDatabase();
  const tx = db.transaction(STORE_RECORDS, 'readonly');
  const records = (await reqToPromise(tx.objectStore(STORE_RECORDS).getAll())) as AttendanceRecord[];
  await txDone(tx);
  records.sort((a, b) => b.timestampMs - a.timestampMs);
  return records;
}

export async function addAttendanceRecord(record: AttendanceRecord): Promise<AttendanceRecord> {
  if (!record.photoDataUrl || !record.photoDataUrl.startsWith('data:image/')) {
    throw new Error('A valid captured attendance photo is required.');
  }

  const db = await openDatabase();
  const tx = db.transaction(STORE_RECORDS, 'readwrite');
  const store = tx.objectStore(STORE_RECORDS);

  const existingSameId = await reqToPromise(store.get(record.id));
  if (existingSameId) {
    tx.abort();
    throw new Error('Duplicate attendance record ID detected.');
  }

  const existingAll = (await reqToPromise(store.getAll())) as AttendanceRecord[];
  const recentDuplicate = existingAll.find(
    (item) =>
      item.type === record.type && Math.abs(item.timestampMs - record.timestampMs) < 1500
  );
  if (recentDuplicate) {
    tx.abort();
    throw new Error('Duplicate submission prevented. Record already saved.');
  }

  store.add(record);
  await txDone(tx);
  return record;
}

export async function deleteAttendanceRecord(recordId: string): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORE_RECORDS, 'readwrite');
  tx.objectStore(STORE_RECORDS).delete(recordId);
  await txDone(tx);
}

export async function clearAllAttendanceRecords(): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORE_RECORDS, 'readwrite');
  tx.objectStore(STORE_RECORDS).clear();
  await txDone(tx);
}

export async function buildBackupBundle(): Promise<BackupBundle> {
  const [profile, settings, records] = await Promise.all([
    getProfile(),
    getSettings(),
    getAllAttendanceRecords(),
  ]);

  return {
    appName: 'CLC ATTENDANCE CAMERA',
    company: 'CLC Marketing Ventures Corp.',
    version: 1,
    exportedAt: Date.now(),
    profile,
    settings: {
      defaultCameraFacing: settings.defaultCameraFacing,
      mirrorFrontCamera: settings.mirrorFrontCamera,
      photoQuality: settings.photoQuality,
      timeFormat: settings.timeFormat,
    },
    records,
  };
}

function isValidAttendanceRecord(candidate: unknown): candidate is AttendanceRecord {
  if (!candidate || typeof candidate !== 'object') return false;
  const r = candidate as Record<string, unknown>;
  return (
    typeof r.id === 'string' &&
    r.id.length > 0 &&
    (r.type === 'TIME_IN' || r.type === 'TIME_OUT') &&
    typeof r.timestampMs === 'number' &&
    Number.isFinite(r.timestampMs) &&
    typeof r.manilaDateKey === 'string' &&
    typeof r.formattedDate === 'string' &&
    typeof r.formattedTime12h === 'string' &&
    typeof r.formattedTime24h === 'string' &&
    typeof r.employeeName === 'string' &&
    typeof r.branch === 'string' &&
    typeof r.position === 'string' &&
    typeof r.photoDataUrl === 'string' &&
    r.photoDataUrl.startsWith('data:image/')
  );
}

export async function restoreFromBackupJson(
  rawJson: string,
  mode: 'merge' | 'replace'
): Promise<{restoredCount: number; skippedCount: number}> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Invalid JSON file. Please select a valid CLC backup file.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Backup structure is invalid.');
  }

  const bundle = parsed as Partial<BackupBundle>;
  if (bundle.appName !== 'CLC ATTENDANCE CAMERA' || !Array.isArray(bundle.records)) {
    throw new Error('This file is not a recognized CLC ATTENDANCE CAMERA backup.');
  }

  const validRecords = bundle.records.filter(isValidAttendanceRecord);
  const skippedCount = bundle.records.length - validRecords.length;

  const db = await openDatabase();
  const tx = db.transaction([STORE_PROFILE, STORE_SETTINGS, STORE_RECORDS], 'readwrite');
  const profileStore = tx.objectStore(STORE_PROFILE);
  const settingsStore = tx.objectStore(STORE_SETTINGS);
  const recordsStore = tx.objectStore(STORE_RECORDS);

  if (mode === 'replace') {
    recordsStore.clear();
  }

  let restoredCount = 0;
  for (const rec of validRecords) {
    if (mode === 'merge') {
      const existing = await reqToPromise(recordsStore.get(rec.id));
      if (!existing) {
        recordsStore.add(rec);
        restoredCount++;
      }
    } else {
      recordsStore.put(rec);
      restoredCount++;
    }
  }

  if (bundle.profile && typeof bundle.profile.fullName === 'string') {
    profileStore.put({
      ...DEFAULT_PROFILE,
      ...bundle.profile,
      id: 'active',
      updatedAt: Date.now(),
    });
  }

  if (bundle.settings) {
    const currentSettings = (await reqToPromise(settingsStore.get('singleton'))) as
      | AppSettings
      | undefined;
    settingsStore.put({
      ...(currentSettings ?? DEFAULT_SETTINGS),
      ...bundle.settings,
      id: 'singleton',
    });
  }

  await txDone(tx);
  return {restoredCount, skippedCount};
}
