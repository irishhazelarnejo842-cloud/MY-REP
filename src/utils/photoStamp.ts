import type {AttendanceType, CameraFacing, EmployeeProfile, PhotoQuality} from '../types/attendance';
import type {ManilaClockParts} from './manilaTime';

const LOGO_URL = '/assets/aistudio/CLCAPPS_2440e608.jpg';

let cachedLogo: HTMLImageElement | null = null;

function loadLogoImage(): Promise<HTMLImageElement | null> {
  if (cachedLogo && cachedLogo.complete && cachedLogo.naturalWidth > 0) {
    return Promise.resolve(cachedLogo);
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      cachedLogo = img;
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = LOGO_URL;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export interface StampInput {
  source: HTMLVideoElement | HTMLImageElement;
  sourceWidth: number;
  sourceHeight: number;
  mirror: boolean;
  type: AttendanceType;
  clock: ManilaClockParts;
  profile: EmployeeProfile;
  facing: CameraFacing;
  quality: PhotoQuality;
}

export async function renderStampedAttendancePhoto(input: StampInput): Promise<string> {
  const maxDimension = input.quality === 'high' ? 1280 : 960;
  const aspect = input.sourceWidth / Math.max(1, input.sourceHeight);

  let targetW = input.sourceWidth;
  let targetH = input.sourceHeight;
  if (targetW > maxDimension || targetH > maxDimension) {
    if (aspect >= 1) {
      targetW = maxDimension;
      targetH = Math.round(maxDimension / aspect);
    } else {
      targetH = maxDimension;
      targetW = Math.round(maxDimension * aspect);
    }
  }

  // Ensure minimum readable width for crisp overlay text
  if (targetW < 720) {
    const scale = 720 / Math.max(1, targetW);
    targetW = 720;
    targetH = Math.round(targetH * scale);
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize image canvas.');
  }

  // Draw camera frame (with optional horizontal mirror for front selfies)
  ctx.save();
  if (input.mirror) {
    ctx.translate(targetW, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(input.source, 0, 0, targetW, targetH);
  ctx.restore();

  const scale = targetW / 960;
  const pad = Math.round(28 * scale);

  // Top subtle watermark strip
  const topGrad = ctx.createLinearGradient(0, 0, 0, Math.round(110 * scale));
  topGrad.addColorStop(0, 'rgba(4, 12, 8, 0.78)');
  topGrad.addColorStop(1, 'rgba(4, 12, 8, 0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, targetW, Math.round(110 * scale));

  // Bottom dark emerald contrast scrim
  const overlayHeight = Math.round(Math.max(255 * scale, targetH * 0.28));
  const overlayTop = targetH - overlayHeight;
  const bottomGrad = ctx.createLinearGradient(0, overlayTop - Math.round(50 * scale), 0, targetH);
  bottomGrad.addColorStop(0, 'rgba(4, 10, 7, 0)');
  bottomGrad.addColorStop(0.22, 'rgba(4, 12, 8, 0.80)');
  bottomGrad.addColorStop(1, 'rgba(3, 9, 6, 0.94)');
  ctx.fillStyle = bottomGrad;
  ctx.fillRect(0, overlayTop - Math.round(50 * scale), targetW, overlayHeight + Math.round(50 * scale));

  // Action accent color: Neon Green for TIME IN, Royal Blue for TIME OUT
  const isTimeIn = input.type === 'TIME_IN';
  const accentHex = isTimeIn ? '#22C55E' : '#3B82F6';
  const accentTextHex = isTimeIn ? '#4ADE80' : '#60A5FA';
  const actionLabel = isTimeIn ? 'TIME IN' : 'TIME OUT';

  // Top-left company header
  ctx.fillStyle = '#E2E8F0';
  ctx.font = `700 ${Math.round(18 * scale)}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillText('CLC MARKETING VENTURES CORP.', pad, pad + Math.round(18 * scale));

  // Top-right action badge
  const badgeW = Math.round(166 * scale);
  const badgeH = Math.round(44 * scale);
  const badgeX = targetW - pad - badgeW;
  const badgeY = pad;
  drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, Math.round(10 * scale));
  ctx.fillStyle = accentHex;
  ctx.fill();

  ctx.fillStyle = '#04120A';
  if (!isTimeIn) ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 ${Math.round(21 * scale)}px "Outfit", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(actionLabel, badgeX + badgeW / 2, badgeY + badgeH / 2 + 1);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // Bottom CLC Logo badge
  const logoImg = await loadLogoImage();
  const logoSize = Math.round(112 * scale);
  const logoX = pad;
  const logoY = targetH - pad - logoSize;

  ctx.save();
  drawRoundedRect(ctx, logoX, logoY, logoSize, logoSize, Math.round(16 * scale));
  ctx.clip();
  if (logoImg) {
    ctx.drawImage(logoImg, logoX, logoY, logoSize, logoSize);
  } else {
    ctx.fillStyle = '#064E3B';
    ctx.fillRect(logoX, logoY, logoSize, logoSize);
    ctx.fillStyle = '#4ADE80';
    ctx.font = `800 ${Math.round(34 * scale)}px "Outfit", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CLC', logoX + logoSize / 2, logoY + logoSize / 2);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }
  ctx.restore();

  // Subtle emerald border around logo
  drawRoundedRect(ctx, logoX, logoY, logoSize, logoSize, Math.round(16 * scale));
  ctx.strokeStyle = 'rgba(74, 222, 128, 0.55)';
  ctx.lineWidth = Math.max(2, Math.round(2.5 * scale));
  ctx.stroke();

  // Text block right of the logo
  const textX = logoX + logoSize + Math.round(22 * scale);
  const maxTextW = targetW - textX - pad;

  // Exact Time with AM/PM (large monospace)
  ctx.fillStyle = accentTextHex;
  ctx.font = `700 ${Math.round(42 * scale)}px "JetBrains Mono", monospace`;
  ctx.fillText(input.clock.time12h, textX, logoY + Math.round(34 * scale), maxTextW);

  // Complete Date & Day
  ctx.fillStyle = '#F8FAFC';
  ctx.font = `600 ${Math.round(20 * scale)}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillText(
    `${input.clock.dayName}, ${input.clock.fullDate}`,
    textX,
    logoY + Math.round(64 * scale),
    maxTextW
  );

  // Employee Name & ID
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 ${Math.round(23 * scale)}px "Outfit", sans-serif`;
  ctx.fillText(
    `${input.profile.fullName}  (${input.profile.employeeId})`,
    textX,
    logoY + Math.round(94 * scale),
    maxTextW
  );

  // Branch & Position line
  ctx.fillStyle = '#CBD5E1';
  ctx.font = `600 ${Math.round(17 * scale)}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillText(
    `Branch: ${input.profile.branch}  ·  Position: ${input.profile.position}`,
    textX,
    logoY + Math.round(120 * scale),
    maxTextW
  );

  const jpegQuality = input.quality === 'high' ? 0.92 : 0.78;
  return canvas.toDataURL('image/jpeg', jpegQuality);
}
