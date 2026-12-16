export type AyahCardThemeId =
  | 'teal'
  | 'emerald'
  | 'midnight'
  | 'kaaba_gold'
  | 'parchment'
  | 'madinah_sage'
  | 'andalusia'
  | 'rose_dusk'
  | 'azure_iznik'
  | 'ivory_bronze';

export type AyahCardAspectRatio = 'auto' | 'square' | 'story';

export interface AyahCardTheme {
  id: AyahCardThemeId;
  nameBn: string;
  nameEn: string;
  bgStart: string;
  bgMid: string;
  bgEnd: string;
  border: string;
  accent: string;
  arabicColor: string;
  textColor: string;
  mutedColor: string;
  glowColor: string;
  isLight: boolean;
  motif: 'star_arch' | 'celestial' | 'geometric' | 'minimal';
}

export const AYAH_CARD_THEMES: AyahCardTheme[] = [
  {
    id: 'teal',
    nameBn: 'টিল পার্ল',
    nameEn: 'Teal Pearl',
    bgStart: '#062C30',
    bgMid: '#0A494E',
    bgEnd: '#0F5F62',
    border: '#B9E2DD',
    accent: '#D2F1ED',
    arabicColor: '#FFFFFF',
    textColor: '#F3FAF9',
    mutedColor: '#B9E2DD',
    glowColor: 'rgba(185, 226, 221, 0.14)',
    isLight: false,
    motif: 'star_arch',
  },
  {
    id: 'kaaba_gold',
    nameBn: 'কিসওয়া স্বর্ণ',
    nameEn: 'Kiswah Gold',
    bgStart: '#0B0B0D',
    bgMid: '#151419',
    bgEnd: '#201C16',
    border: '#E6C16E',
    accent: '#F5D37E',
    arabicColor: '#FFF8E7',
    textColor: '#F5EFE2',
    mutedColor: '#D4B46A',
    glowColor: 'rgba(230, 193, 110, 0.14)',
    isLight: false,
    motif: 'geometric',
  },
  {
    id: 'emerald',
    nameBn: 'পান্না সবুজ',
    nameEn: 'Emerald Dome',
    bgStart: '#043629',
    bgMid: '#064E3B',
    bgEnd: '#046C4E',
    border: '#A7F3D0',
    accent: '#6EE7B7',
    arabicColor: '#FFFFFF',
    textColor: '#ECFDF5',
    mutedColor: '#A7F3D0',
    glowColor: 'rgba(110, 231, 183, 0.14)',
    isLight: false,
    motif: 'star_arch',
  },
  {
    id: 'midnight',
    nameBn: 'রয়েল মিডনাইট',
    nameEn: 'Royal Night',
    bgStart: '#081024',
    bgMid: '#122042',
    bgEnd: '#1C2F5E',
    border: '#FDE68A',
    accent: '#FBBF24',
    arabicColor: '#FFFFFF',
    textColor: '#F8FAFC',
    mutedColor: '#FDE68A',
    glowColor: 'rgba(251, 191, 36, 0.13)',
    isLight: false,
    motif: 'celestial',
  },
  {
    id: 'parchment',
    nameBn: 'ক্লাসিক পার্ল',
    nameEn: 'Parchment',
    bgStart: '#FCF9F2',
    bgMid: '#F8F3E8',
    bgEnd: '#EFE7D6',
    border: '#0F5F62',
    accent: '#0F5F62',
    arabicColor: '#083B40',
    textColor: '#1E3436',
    mutedColor: '#4E6B6D',
    glowColor: 'rgba(15, 95, 98, 0.06)',
    isLight: true,
    motif: 'star_arch',
  },
  {
    id: 'madinah_sage',
    nameBn: 'মদিনা সেজ',
    nameEn: 'Madinah Sage',
    bgStart: '#F2F7F4',
    bgMid: '#E3EFE8',
    bgEnd: '#D5E6DC',
    border: '#25604A',
    accent: '#1E523E',
    arabicColor: '#103527',
    textColor: '#1D4435',
    mutedColor: '#466D5E',
    glowColor: 'rgba(37, 96, 74, 0.08)',
    isLight: true,
    motif: 'minimal',
  },
  {
    id: 'andalusia',
    nameBn: 'আন্দালুসিয়া',
    nameEn: 'Andalusian',
    bgStart: '#3D1C1A',
    bgMid: '#592924',
    bgEnd: '#73382D',
    border: '#F4D5B8',
    accent: '#F7C99E',
    arabicColor: '#FFF9F3',
    textColor: '#FDEEE0',
    mutedColor: '#EBC2A0',
    glowColor: 'rgba(247, 201, 158, 0.13)',
    isLight: false,
    motif: 'geometric',
  },
  {
    id: 'rose_dusk',
    nameBn: 'ফজর ডাস্ক',
    nameEn: 'Fajr Dusk',
    bgStart: '#2B1325',
    bgMid: '#441E39',
    bgEnd: '#5D294A',
    border: '#F5C4D7',
    accent: '#F9B8D1',
    arabicColor: '#FFF7FA',
    textColor: '#FCEBF2',
    mutedColor: '#EAB6CA',
    glowColor: 'rgba(249, 184, 209, 0.13)',
    isLight: false,
    motif: 'celestial',
  },
  {
    id: 'azure_iznik',
    nameBn: 'মসজিদ নীল',
    nameEn: 'Iznik Azure',
    bgStart: '#092B4C',
    bgMid: '#0E4170',
    bgEnd: '#145894',
    border: '#BAE6FD',
    accent: '#7DD3FC',
    arabicColor: '#FFFFFF',
    textColor: '#F0F9FF',
    mutedColor: '#BAE6FD',
    glowColor: 'rgba(125, 211, 252, 0.14)',
    isLight: false,
    motif: 'geometric',
  },
  {
    id: 'ivory_bronze',
    nameBn: 'আইভরি ব্রোঞ্জ',
    nameEn: 'Ivory Bronze',
    bgStart: '#FAF8F5',
    bgMid: '#F4EFE8',
    bgEnd: '#EAE1D5',
    border: '#8C6239',
    accent: '#7A522C',
    arabicColor: '#2B1D12',
    textColor: '#3B2A1C',
    mutedColor: '#6D5540',
    glowColor: 'rgba(140, 98, 57, 0.07)',
    isLight: true,
    motif: 'minimal',
  },
];

export interface AyahCardPayload {
  surahNameBn: string;
  surahNameEn: string;
  surahNumber: number;
  ayahNumber: number | string;
  textArabic: string;
  translationBn: string;
  translationEn?: string;
}

export interface AyahCardOptions {
  themeId: AyahCardThemeId;
  aspectRatio?: AyahCardAspectRatio;
  showBangla: boolean;
  showEnglish: boolean;
  language: 'bn' | 'en' | 'ar';
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let currentLine = words[0];

  for (let i = 1; i < words.length; i++) {
    const word = words[i];
    const testLine = `${currentLine} ${word}`;
    if (ctx.measureText(testLine).width <= maxWidth) {
      currentLine = testLine;
    } else {
      lines.push(currentLine);
      currentLine = word;
    }
  }
  lines.push(currentLine);
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawRubElHizbStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string,
  alpha: number
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.globalAlpha = alpha;
  ctx.lineWidth = 1.6;

  // Square 1
  ctx.strokeRect(cx - size, cy - size, size * 2, size * 2);

  // Square 2 rotated 45 deg
  ctx.translate(cx, cy);
  ctx.rotate(Math.PI / 4);
  ctx.strokeRect(-size, -size, size * 2, size * 2);
  ctx.restore();
}

function drawCrescentMotif(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string
) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalCompositeOperation = 'destination-out';
  // Instead of destination-out which clears background, draw outer + inner crescent path cleanly
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0.25 * Math.PI, 1.75 * Math.PI);
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.arc(cx + radius * 0.45, cy, 2.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawThemeOrnaments(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  theme: AyahCardTheme
) {
  // Subtle geometric corner Rub el Hizb stars
  if (theme.motif === 'geometric' || theme.motif === 'star_arch') {
    const offset = 82;
    const starAlpha = theme.isLight ? 0.16 : 0.2;
    drawRubElHizbStar(ctx, offset, offset, 18, theme.border, starAlpha);
    drawRubElHizbStar(ctx, width - offset, offset, 18, theme.border, starAlpha);
    drawRubElHizbStar(ctx, offset, height - offset, 18, theme.border, starAlpha);
    drawRubElHizbStar(ctx, width - offset, height - offset, 18, theme.border, starAlpha);
  }

  // Subtle pointed arch header silhouette for star_arch & geometric
  if (theme.motif === 'star_arch') {
    ctx.save();
    ctx.strokeStyle = theme.border;
    ctx.globalAlpha = theme.isLight ? 0.12 : 0.14;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(96, 170);
    ctx.quadraticCurveTo(width / 2, 54, width - 96, 170);
    ctx.stroke();
    ctx.restore();
  }

  // Subtle celestial starfield dots
  if (theme.motif === 'celestial') {
    ctx.save();
    ctx.fillStyle = theme.accent;
    const stars = [
      [140, 145, 2.2],
      [230, 110, 1.5],
      [855, 130, 2.4],
      [930, 210, 1.6],
      [125, height - 180, 1.8],
      [920, height - 150, 2.2],
      [780, 105, 1.4],
      [310, height - 135, 1.5],
    ];
    for (const [sx, sy, sr] of stars) {
      ctx.globalAlpha = 0.36;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

export async function renderAyahCardCanvas(
  payload: AyahCardPayload,
  options: AyahCardOptions
): Promise<HTMLCanvasElement> {
  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await Promise.race([
        document.fonts.ready,
        new Promise<void>((resolve) => setTimeout(resolve, 900)),
      ]);
    } catch {
      // continue with available fonts
    }
  }

  const theme = AYAH_CARD_THEMES.find((t) => t.id === options.themeId) || AYAH_CARD_THEMES[0];
  const aspectRatio = options.aspectRatio || 'auto';
  const width = 1080;
  const paddingX = 96;
  const maxTextWidth = width - paddingX * 2;

  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d')!;

  const arabicLen = payload.textArabic.length;
  const arabicFontSize =
    arabicLen > 280 ? 40 : arabicLen > 180 ? 46 : arabicLen > 110 ? 52 : 58;
  const arabicLineHeight = Math.round(arabicFontSize * 1.78);
  mCtx.font = `400 ${arabicFontSize}px "IndoPakNastaleeq", "AlQalamMajeed", "Scheherazade New", "Amiri", serif`;
  const arabicLines = wrapTextLines(mCtx, payload.textArabic, maxTextWidth);

  const bnText = (payload.translationBn || '').trim();
  const bnFontSize = bnText.length > 260 ? 29 : 33;
  const bnLineHeight = Math.round(bnFontSize * 1.58);
  mCtx.font = `500 ${bnFontSize}px "Hind Siliguri", "Noto Sans Bengali", sans-serif`;
  const bnLines =
    options.showBangla && bnText ? wrapTextLines(mCtx, `"${bnText}"`, maxTextWidth) : [];

  const enText = (payload.translationEn || '').trim();
  const enFontSize = enText.length > 240 ? 26 : 29;
  const enLineHeight = Math.round(enFontSize * 1.5);
  mCtx.font = `italic 400 ${enFontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
  const enLines =
    options.showEnglish && enText ? wrapTextLines(mCtx, `"${enText}"`, maxTextWidth) : [];

  const headerH = 150;
  const arabicBlockH = Math.max(120, arabicLines.length * arabicLineHeight) + 54;
  const bnBlockH = bnLines.length > 0 ? bnLines.length * bnLineHeight + 48 : 0;
  const enBlockH = enLines.length > 0 ? enLines.length * enLineHeight + 42 : 0;
  const footerH = 134;

  const naturalHeight = headerH + arabicBlockH + bnBlockH + enBlockH + footerH + 110;

  let height = Math.max(960, naturalHeight);
  if (aspectRatio === 'square') {
    height = Math.max(1080, naturalHeight);
  } else if (aspectRatio === 'story') {
    height = Math.max(1920, naturalHeight + 160);
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Rich 3-stop diagonal gradient background
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, theme.bgStart);
  grad.addColorStop(0.52, theme.bgMid);
  grad.addColorStop(1, theme.bgEnd);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Radial central ambient spotlight
  const radial = ctx.createRadialGradient(
    width * 0.5,
    height * 0.38,
    40,
    width * 0.5,
    height * 0.38,
    Math.max(width, height) * 0.56
  );
  radial.addColorStop(0, theme.glowColor);
  radial.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, width, height);

  // Ornamental double architectural border
  ctx.save();
  ctx.strokeStyle = theme.border;
  ctx.globalAlpha = theme.isLight ? 0.38 : 0.32;
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, 38, 38, width - 76, height - 76, 36);
  ctx.stroke();

  ctx.globalAlpha = theme.isLight ? 0.2 : 0.16;
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, 54, 54, width - 108, height - 108, 28);
  ctx.stroke();
  ctx.restore();

  drawThemeOrnaments(ctx, width, height, theme);

  // Vertically center the main body block gracefully within available canvas height
  const bodyContentH = arabicBlockH + bnBlockH + enBlockH;
  const availableSpace = height - headerH - footerH;
  const verticalPad = Math.max(40, Math.round((availableSpace - bodyContentH) / 2));

  // Header Badge & Reference
  let cursorY = 128;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  drawCrescentMotif(ctx, width / 2, cursorY - 40, 11, theme.accent);

  const surahRef =
    options.language === 'bn'
      ? `সূরা ${payload.surahNameBn} (${payload.surahNumber}:${payload.ayahNumber})`
      : `Surah ${payload.surahNameEn} (${payload.surahNumber}:${payload.ayahNumber})`;

  ctx.fillStyle = theme.accent;
  ctx.font = '700 28px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
  ctx.fillText(surahRef, width / 2, cursorY + 4);

  // Thin ornamental divider below header
  cursorY += 42;
  ctx.save();
  ctx.strokeStyle = theme.accent;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(width / 2 - 120, cursorY);
  ctx.lineTo(width / 2 + 120, cursorY);
  ctx.stroke();
  ctx.restore();

  // Arabic Ayah (centered vertically within canvas space)
  cursorY = headerH + verticalPad + 28;
  ctx.fillStyle = theme.arabicColor;
  ctx.font = `400 ${arabicFontSize}px "IndoPakNastaleeq", "AlQalamMajeed", "Scheherazade New", "Amiri", serif`;
  ctx.direction = 'rtl';
  for (const line of arabicLines) {
    ctx.fillText(line, width / 2, cursorY);
    cursorY += arabicLineHeight;
  }
  ctx.direction = 'ltr';

  // Decorative diamond separator
  cursorY += 18;
  ctx.save();
  ctx.fillStyle = theme.accent;
  ctx.globalAlpha = 0.78;
  ctx.translate(width / 2, cursorY);
  ctx.rotate(Math.PI / 4);
  ctx.fillRect(-5, -5, 10, 10);
  ctx.restore();
  cursorY += 46;

  // Bangla Translation
  if (bnLines.length > 0) {
    ctx.fillStyle = theme.textColor;
    ctx.font = `500 ${bnFontSize}px "Hind Siliguri", "Noto Sans Bengali", sans-serif`;
    for (const line of bnLines) {
      ctx.fillText(line, width / 2, cursorY);
      cursorY += bnLineHeight;
    }
    cursorY += 24;
  }

  // English Translation
  if (enLines.length > 0) {
    ctx.fillStyle = theme.mutedColor;
    ctx.font = `italic 400 ${enFontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
    for (const line of enLines) {
      ctx.fillText(line, width / 2, cursorY);
      cursorY += enLineHeight;
    }
  }

  // Bottom Watermark Footer
  const footerY = height - 92;
  ctx.save();
  ctx.strokeStyle = theme.border;
  ctx.globalAlpha = 0.28;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(paddingX, footerY - 36);
  ctx.lineTo(width - paddingX, footerY - 36);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = theme.mutedColor;
  ctx.font = '700 24px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Deen Day  •  কুরআন ও দৈনিক সুন্নাহ', width / 2, footerY);

  return canvas;
}

export async function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png', 1.0);
  });
}
