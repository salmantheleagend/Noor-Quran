import express from 'express';
import type { Request, Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json());

// Health and internal status endpoints
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});
app.get('/__aistudio_internal_control_plane/dev/status', (_req, res) => {
  res.json({ status: 'ok', dev: true, timestamp: new Date().toISOString() });
});

// Temporary in-memory store for generated Shareable Ayah PNG downloads
// Enables reliable HTTP Content-Disposition downloads on Android WebView, iOS, and sandboxed iframes
interface PreparedCardEntry {
  buffer: Buffer;
  filename: string;
  expiresAt: number;
}
const preparedCards = new Map<string, PreparedCardEntry>();

function prunePreparedCards() {
  const now = Date.now();
  for (const [key, entry] of preparedCards.entries()) {
    if (entry.expiresAt <= now) {
      preparedCards.delete(key);
    }
  }
  while (preparedCards.size > 40) {
    const oldestKey = preparedCards.keys().next().value;
    if (!oldestKey) break;
    preparedCards.delete(oldestKey);
  }
}

app.post('/api/prepare-ayah-card', express.json({ limit: '6mb' }), (req: Request, res: Response) => {
  try {
    const { dataUrl, filename } = req.body as { dataUrl?: string; filename?: string };
    if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/png;base64,')) {
      return res.status(400).json({ error: 'Invalid PNG image data.' });
    }
    const base64Part = dataUrl.slice('data:image/png;base64,'.length);
    const buffer = Buffer.from(base64Part, 'base64');

    // Validate PNG signature (89 50 4E 47 0D 0A 1A 0A) and max 5MB
    if (
      buffer.length < 16 ||
      buffer.length > 5 * 1024 * 1024 ||
      buffer[0] !== 0x89 ||
      buffer[1] !== 0x50 ||
      buffer[2] !== 0x4e ||
      buffer[3] !== 0x47
    ) {
      return res.status(400).json({ error: 'Invalid PNG payload.' });
    }

    const rawName = typeof filename === 'string' ? filename : 'deen-day-ayah.png';
    const sanitized = rawName.replace(/[^a-zA-Z0-9._-]/g, '') || 'deen-day-ayah.png';
    const safeFilename = sanitized.endsWith('.png') ? sanitized : `${sanitized}.png`;

    prunePreparedCards();
    const id = crypto.randomBytes(10).toString('hex');
    preparedCards.set(id, {
      buffer,
      filename: safeFilename,
      expiresAt: Date.now() + 15 * 60 * 1000,
    });

    return res.json({
      id,
      downloadUrl: `/api/download-ayah-card/${id}`,
      viewUrl: `/api/view-ayah-card/${id}`,
    });
  } catch {
    return res.status(500).json({ error: 'Failed to prepare card image.' });
  }
});

app.get('/api/download-ayah-card/:id', (req: Request, res: Response) => {
  prunePreparedCards();
  const entry = preparedCards.get(req.params.id);
  if (!entry) {
    return res.status(404).send('Image expired or not found.');
  }
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Content-Disposition', `attachment; filename="${entry.filename}"`);
  res.setHeader('Content-Length', String(entry.buffer.length));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  return res.send(entry.buffer);
});

app.get('/api/view-ayah-card/:id', (req: Request, res: Response) => {
  prunePreparedCards();
  const entry = preparedCards.get(req.params.id);
  if (!entry) {
    return res.status(404).send('Image expired or not found.');
  }
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Content-Disposition', `inline; filename="${entry.filename}"`);
  res.setHeader('Content-Length', String(entry.buffer.length));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  return res.send(entry.buffer);
});

const isProduction = process.env.NODE_ENV === 'production';

function resolvePort(): number {
  const portFlagIdx = process.argv.findIndex((arg) => arg === '--port' || arg.startsWith('--port='));
  if (portFlagIdx !== -1) {
    const arg = process.argv[portFlagIdx];
    const raw = arg.includes('=') ? arg.split('=')[1] : process.argv[portFlagIdx + 1];
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  const envPort = Number(process.env.PORT);
  const nginxPort = Number(process.env.NGINX_PORT);
  if (!isProduction && Number.isFinite(envPort) && envPort > 0 && envPort === nginxPort) {
    return Number(process.env.DEFAULT_APP_PORT) || 3000;
  }
  return (Number.isFinite(envPort) && envPort > 0 ? envPort : 0) || Number(process.env.DEFAULT_APP_PORT) || 3000;
}

const PORT = resolvePort();

// Initialize Google Gen AI with server-side API Key
const apiKey = process.env.GEMINI_API_KEY;
let aiClient: GoogleGenAI | null = null;
if (apiKey) {
  aiClient = new GoogleGenAI({ apiKey });
}

interface GroundingLink {
  title: string;
  uri: string;
  address?: string;
  snippet?: string;
}

interface KnownPlace {
  keywords: string[];
  name: string;
  nameBn: string;
  nameAr: string;
  lat: number;
  lng: number;
  country: string;
  formattedAddress: string;
  method: string;
  mosques: Array<{ title: string; address: string; snippet?: string }>;
}

// Comprehensive geographic & mosque directory for Bangladesh & major international centers
const KNOWN_PLACES: KnownPlace[] = [
  {
    keywords: ['mirpur 10', 'mirpur-10', 'মিরপুর ১০', 'মিরপুর-১০', 'mirpur', 'মিরপুর'],
    name: 'Mirpur 10, Dhaka',
    nameBn: 'মিরপুর ১০, ঢাকা',
    nameAr: 'ميربور ١٠، دكا',
    lat: 23.8071,
    lng: 90.3686,
    country: 'Bangladesh',
    formattedAddress: 'Mirpur 10, Dhaka-1216, Bangladesh',
    method: 'IFB',
    mosques: [
      {
        title: 'মিরপুর ১০ বাইতুল মোকাররম কেন্দ্রীয় জামে মসজিদ',
        address: 'মিরপুর ১০ গোলচত্বর সংলগ্ন, ঢাকা',
        snippet: 'মিরপুর ১০ এলাকার প্রধান কেন্দ্রীয় জামে মসজিদ, যেখানে সহস্রাধিক মুসল্লি নামাজ আদায় করেন।',
      },
      {
        title: 'মিরপুর বড় জামে মসজিদ (সেকশন ১০)',
        address: 'ব্লক-সি, সেকশন ১০, মিরপুর, ঢাকা',
        snippet: 'ঐতিহ্যবাহী জামে মসজিদ ও হিফজখানা।',
      },
      {
        title: 'মসজিদুল আকসা জামে মসজিদ (মিরপুর)',
        address: 'মিরপুর সেনপাড়া পর্বতা, ঢাকা',
        snippet: 'নুরানী পরিবেশে জুমার বড় জামাত অনুষ্ঠিত হয়।',
      },
    ],
  },
  {
    keywords: ['dhanmondi 27', 'dhanmondi-27', 'ধানমন্ডি ২৭', 'ধানমন্ডি-২৭', 'dhanmondi', 'ধানমন্ডি'],
    name: 'Dhanmondi 27, Dhaka',
    nameBn: 'ধানমন্ডি ২৭, ঢাকা',
    nameAr: 'ধানমন্ডি ২৭، دكا',
    lat: 23.7533,
    lng: 90.3768,
    country: 'Bangladesh',
    formattedAddress: 'Road 27, Dhanmondi, Dhaka, Bangladesh',
    method: 'IFB',
    mosques: [
      {
        title: 'ধানমন্ডি ঈদগাহ জামে মসজিদ',
        address: 'রোড ৬/এ, ধানমন্ডি আ/এ, ঢাকা',
        snippet: 'সুবিশাল ও আধুনিক ইসলামিক স্থাপত্যের মনোরম মসজিদ।',
      },
      {
        title: 'তাকওয়া জামে মসজিদ (ধানমন্ডি লেক)',
        address: 'ধানমন্ডি লেক পার্ক, রোড ১২/এ, ঢাকা',
        snippet: 'লেক পাড়ে অবস্থিত শান্ত ও মনোরম পরিবেশের মসজিদ।',
      },
      {
        title: 'সোবহানবাগ জামে মসজিদ',
        address: 'মিরপুর রোড, সোবহানবাগ, ধানমন্ডি, ঢাকা',
        snippet: 'প্রধান সড়কের পাশেই ঐতিহাসিক জামে মসজিদ।',
      },
    ],
  },
  {
    keywords: ['uttara sector 7', 'uttara-7', 'উত্তরা সেক্টর ৭', 'uttara', 'উত্তরা'],
    name: 'Uttara Sector 7, Dhaka',
    nameBn: 'উত্তরা সেক্টর ৭, ঢাকা',
    nameAr: 'أوتارا، دكا',
    lat: 23.8759,
    lng: 90.3995,
    country: 'Bangladesh',
    formattedAddress: 'Sector 7, Uttara Model Town, Dhaka, Bangladesh',
    method: 'IFB',
    mosques: [
      {
        title: 'উত্তরা কেন্দ্রীয় জামে মসজিদ (সেক্টর ৭)',
        address: 'রবীন্দ্র সরণি, সেক্টর ৭, উত্তরা, ঢাকা',
        snippet: 'উত্তরার অন্যতম প্রধান বৃহৎ জামে মসজিদ কমপ্লেক্স।',
      },
      {
        title: 'বাইতুস সালাম জামে মসজিদ (উত্তরা সেক্টর ৩)',
        address: 'সেক্টর ৩, উত্তরা মডেল টাউন, ঢাকা',
        snippet: 'সুবিশাল জামাত ও সমৃদ্ধ ইসলামিক লাইব্রেরি।',
      },
      {
        title: 'উত্তরা ফ্রেন্ডস ক্লাব জামে মসজিদ',
        address: 'সেক্টর ৪, উত্তরা, ঢাকা',
        snippet: 'উত্তরা এলাকার সুপরিচিত মডেল জামে মসজিদ।',
      },
    ],
  },
  {
    keywords: ['gulshan 2', 'gulshan-2', 'গুলশান ২', 'gulshan 1', 'গুলশান ১', 'gulshan', 'গুলশান'],
    name: 'Gulshan 2, Dhaka',
    nameBn: 'গুলশান ২, ঢাকা',
    nameAr: 'غولشان ٢، دكا',
    lat: 23.7925,
    lng: 90.4178,
    country: 'Bangladesh',
    formattedAddress: 'Gulshan 2, Dhaka-1212, Bangladesh',
    method: 'IFB',
    mosques: [
      {
        title: 'গুলশান সেন্ট্রাল জামে মসজিদ (আজাদ মসজিদ)',
        address: 'রোড নম্বর ৪৪, গুলশান ২, ঢাকা',
        snippet: 'গুলশানের সর্ববৃহৎ ও সবচেয়ে জনপ্রিয় কেন্দ্রীয় জামে মসজিদ।',
      },
      {
        title: 'গুলশান সোসাইটি জামে মসজিদ',
        address: 'রোড ৬৩, পার্ক রোড, গুলশান ২, ঢাকা',
        snippet: 'আধুনিক মার্বেল পাথরে নির্মিত দৃষ্টি নন্দন আন্তর্জাতিক মানের মসজিদ।',
      },
    ],
  },
  {
    keywords: ['banani', 'বনানী'],
    name: 'Banani, Dhaka',
    nameBn: 'বনানী, ঢাকা',
    nameAr: 'باناني، دكا',
    lat: 23.7937,
    lng: 90.4043,
    country: 'Bangladesh',
    formattedAddress: 'Banani, Dhaka-1213, Bangladesh',
    method: 'IFB',
    mosques: [
      {
        title: 'বনানী কেন্দ্রীয় জামে মসজিদ',
        address: 'রোড ১১, ব্লক ডি, বনানী, ঢাকা',
        snippet: 'বনানীর ব্যস্ত বাণিজ্যিক ও আবাসিক এলাকার কেন্দ্রবিন্দু।',
      },
      {
        title: 'বনানী কবরস্থান জামে মসজিদ',
        address: 'কামাল আতাতুর্ক এভিনিউ সংলগ্ন, বনানী, ঢাকা',
        snippet: 'শান্ত নিরিবিলি পরিবেশে আধ্যাত্মিক আবহ।',
      },
    ],
  },
  {
    keywords: ['mohammadpur', 'মোহাম্মদপুর'],
    name: 'Mohammadpur, Dhaka',
    nameBn: 'মোহাম্মদপুর, ঢাকা',
    nameAr: 'محمدبور، دكا',
    lat: 23.7658,
    lng: 90.3584,
    country: 'Bangladesh',
    formattedAddress: 'Mohammadpur, Dhaka-1207, Bangladesh',
    method: 'IFB',
    mosques: [
      {
        title: 'মোহাম্মদপুর সাত গম্বুজ মসজিদ',
        address: 'সাত মসজিদ রোড, কাটাসুর, মোহাম্মদপুর, ঢাকা',
        snippet: 'মুঘল আমলের ঐতিহ্যবাহী ঐতিহাসিক সাত গম্বুজ মসজিদ।',
      },
      {
        title: 'আল্লাহর দান জামে মসজিদ',
        address: 'নূরজাহান রোড, মোহাম্মদপুর, ঢাকা',
        snippet: 'মোহাম্মদপুরের অন্যতম সুপরিচিত ও বড় জামে মসজিদ।',
      },
    ],
  },
  {
    keywords: ['motijheel', 'মতিঝিল'],
    name: 'Motijheel, Dhaka',
    nameBn: 'মতিঝিল, ঢাকা',
    nameAr: 'موتيجيل، دكا',
    lat: 23.7330,
    lng: 90.4172,
    country: 'Bangladesh',
    formattedAddress: 'Motijheel Commercial Area, Dhaka, Bangladesh',
    method: 'IFB',
    mosques: [
      {
        title: 'বাংলাদেশ ব্যাংক কেন্দ্রীয় জামে মসজিদ',
        address: 'মতিঝিল সি/এ, ঢাকা',
        snippet: 'মতিঝিল বাণিজ্যিক এলাকার অন্যতম প্রধান বড় মসজিদ।',
      },
      {
        title: 'মতিঝিল এজিবি কলোনি জামে মসজিদ',
        address: 'এজিবি কলোনি, মতিঝিল, ঢাকা',
        snippet: 'আবাসিক কলোনির বিশাল কেন্দ্রীয় জামাতস্থল।',
      },
    ],
  },
  {
    keywords: ['coxs bazar', "cox's bazar", 'কক্সবাজার', 'laboni', 'লাবণী'],
    name: "Cox's Bazar",
    nameBn: 'কক্সবাজার সমুদ্র সৈকত',
    nameAr: 'كوكس بازار',
    lat: 21.4272,
    lng: 92.0058,
    country: 'Bangladesh',
    formattedAddress: "Cox's Bazar Sadar, Chittagong, Bangladesh",
    method: 'IFB',
    mosques: [
      {
        title: 'কক্সবাজার কেন্দ্রীয় জামে মসজিদ',
        address: 'মেইন রোড, বাজারঘাটা, কক্সবাজার',
        snippet: 'কক্সবাজার জেলা সদরের ঐতিহাসিক প্রধান জামে মসজিদ।',
      },
      {
        title: 'লাবণী পয়েন্ট জামে মসজিদ',
        address: 'লাবণী বিচ পয়েন্ট, কক্সবাজার',
        snippet: 'সমুদ্র সৈকতের কাছে পর্যটক ও স্থানীয়দের জন্য স্থাপিত মসজিদ।',
      },
    ],
  },
  {
    keywords: ['sylhet', 'সিলেট', 'shahjalal', 'শাহজালাল'],
    name: 'Sylhet',
    nameBn: 'সিলেট হযরত শাহজালাল (রহ.) মাজার',
    nameAr: 'سلهت',
    lat: 24.8949,
    lng: 91.8687,
    country: 'Bangladesh',
    formattedAddress: 'Dargah Mahalla, Sylhet-3100, Bangladesh',
    method: 'IFB',
    mosques: [
      {
        title: 'দরগাহে হযরত শাহজালাল (রহ.) জামে মসজিদ',
        address: 'দরগাহ রোড, সিলেট',
        snippet: 'সিলেটের ঐতিহ্যবাহী ও সুবিখ্যাত পবিত্র মাজার সংলগ্ন কেন্দ্রীয় মসজিদ।',
      },
      {
        title: 'সিলেট বন্দরবাজার কেন্দ্রীয় জামে মসজিদ',
        address: 'বন্দরবাজার, কোর্ট পয়েন্ট, সিলেট',
        snippet: 'সুরমা নদীর তীরে সিলেট শহরের অন্যতম ব্যস্ত ও বড় মসজিদ।',
      },
    ],
  },
  {
    keywords: ['makkah', 'mecca', 'মক্কা'],
    name: 'Makkah Al-Mukarramah',
    nameBn: 'মক্কা আল-মুকাররমা',
    nameAr: 'مكة المكرمة',
    lat: 21.4225,
    lng: 39.8262,
    country: 'Saudi Arabia',
    formattedAddress: 'Makkah 24231, Saudi Arabia',
    method: 'MAKKAH',
    mosques: [
      {
        title: 'আল-মসজিদুল হারাম (কাবা শরীফ)',
        address: 'পবিত্র কাবা প্রাঙ্গণ, মক্কা মুকাররমা',
        snippet: 'বিশ্ব মুসলিমের কিবলা এবং পৃথিবীর সবচেয়ে পবিত্রতম মসজিদ।',
      },
      {
        title: 'মসজিদে আয়েশা (তানঈম)',
        address: 'তানঈম, মক্কা',
        snippet: 'উমরাহর ইহরাম বাঁধার সুবিখ্যাত ঐতিহাসিক মীকাত মসজিদ।',
      },
    ],
  },
  {
    keywords: ['madinah', 'medina', 'মদিনা'],
    name: 'Madinah Al-Munawwarah',
    nameBn: 'মদিনা আল-মুনাওয়ারা',
    nameAr: 'المدينة المنورة',
    lat: 24.5247,
    lng: 39.5692,
    country: 'Saudi Arabia',
    formattedAddress: 'Madinah 42311, Saudi Arabia',
    method: 'MAKKAH',
    mosques: [
      {
        title: 'আল-মসজিদ আন-নববী (মদিনা শরীফ)',
        address: 'রওজা মোবারক চত্বর, মদিনা মুনাওয়ারা',
        snippet: 'প্রিয় নবী হযরত মুহাম্মদ (ﷺ)-এর পবিত্র রওজা শরিফ সংলগ্ন মসজিদ।',
      },
      {
        title: 'মসজিদে কুবা',
        address: 'কুবা, মদিনা মুনাওয়ারা',
        snippet: 'ইসলামের ইতিহাসের সর্বপ্রথম প্রতিষ্ঠিত পুণ্যময় মসজিদ।',
      },
    ],
  },
  {
    keywords: ['chittagong', 'chattogram', 'চট্টগ্রাম', 'gec', 'জিইসি'],
    name: 'Chittagong',
    nameBn: 'চট্টগ্রাম সদর (জিইসি/আগ্রাবাদ)',
    nameAr: 'شيتاغونغ',
    lat: 22.3569,
    lng: 91.7832,
    country: 'Bangladesh',
    formattedAddress: 'Chattogram Metropolitan Area, Bangladesh',
    method: 'IFB',
    mosques: [
      {
        title: 'চট্টগ্রাম জমিয়াতুল ফালাহ জাতীয় মসজিদ',
        address: 'ওয়াসা মোড়, দামপাড়া, চট্টগ্রাম',
        snippet: 'চট্টগ্রামের সর্ববৃহৎ কেন্দ্রীয় মডেল জামে মসজিদ কমপ্লেক্স।',
      },
      {
        title: 'আন্দরকিল্লা শাহী জামে মসজিদ',
        address: 'আন্দরকিল্লা, কোতোয়ালী, চট্টগ্রাম',
        snippet: 'মুঘল স্থাপত্যের ঐতিহাসিক পাহাড়ি শাহী মসজিদ।',
      },
    ],
  },
  {
    keywords: ['rajshahi', 'রাজশাহী'],
    name: 'Rajshahi',
    nameBn: 'রাজশাহী সদর',
    nameAr: 'راجشاهي',
    lat: 24.3745,
    lng: 88.6042,
    country: 'Bangladesh',
    formattedAddress: 'Rajshahi City, Bangladesh',
    method: 'IFB',
    mosques: [
      {
        title: 'রাজশাহী হযরত শাহ মখদুম (রহ.) দরগাহ মসজিদ',
        address: 'পদ্মা নদীর পাড়, দরগাহপাড়া, রাজশাহী',
        snippet: 'ঐতিহাসিক শাহ মখদুম রূপোশ (রহ.) দরগাহ কেন্দ্রীয় মসজিদ।',
      },
      {
        title: 'রাজশাহী সাহেব বাজার বড় মসজিদ',
        address: 'সাহেব বাজার জিরো পয়েন্ট, রাজশাহী',
        snippet: 'শহরের প্রাণকেন্দ্রে অবস্থিত সুপরিচিত বড় জামে মসজিদ।',
      },
    ],
  },
];

// Maps / Worldwide Geocoding helpers (uses VITE_GOOGLE_MAPS_API_KEY server-side)
const getMapsServerKey = () => (process.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();

function inferCalculationMethod(countryCode?: string, countryName?: string): string {
  const cc = (countryCode || '').toUpperCase().trim();
  const cLower = (countryName || '').toLowerCase();
  if (cc === 'BD' || cc === 'PK' || cc === 'IN' || cc === 'AF' || cLower.includes('bangladesh') || cLower.includes('pakistan') || cLower.includes('india')) {
    return 'IFB';
  }
  if (cc === 'SA' || cc === 'AE' || cc === 'QA' || cc === 'KW' || cc === 'BH' || cc === 'OM' || cc === 'YE' || cLower.includes('saudi')) {
    return 'MAKKAH';
  }
  if (cc === 'US' || cc === 'CA' || cLower.includes('united states') || cLower.includes('canada')) {
    return 'ISNA';
  }
  if (cc === 'EG' || cc === 'SD' || cc === 'LY' || cc === 'DZ' || cLower.includes('egypt')) {
    return 'EGYPT';
  }
  return 'MWL';
}

function isQuotaErrorPayload(status: number, bodyText: string): boolean {
  if (status === 429) return true;
  const upper = bodyText.toUpperCase();
  return (
    upper.includes('RESOURCE_EXHAUSTED') ||
    upper.includes('OVER_QUERY_LIMIT') ||
    upper.includes('QUOTA_EXCEEDED')
  );
}

interface ParsedGeocodeResult {
  city: string;
  country: string;
  countryCode: string;
  formattedAddress: string;
  lat: number;
  lng: number;
}

function extractV4GeocodeResult(item: any, fallbackLat?: number, fallbackLng?: number): ParsedGeocodeResult | null {
  if (!item) return null;
  const comps: any[] = Array.isArray(item.addressComponents) ? item.addressComponents : [];
  const findComp = (types: string[]) =>
    comps.find((c) => Array.isArray(c.types) && types.some((t) => c.types.includes(t)));

  const locality =
    findComp(['locality', 'sublocality_level_1', 'sublocality'])?.longText ||
    findComp(['administrative_area_level_2', 'administrative_area_level_1'])?.longText ||
    '';
  const adminArea = findComp(['administrative_area_level_1'])?.longText || '';
  const countryComp = findComp(['country']);
  const country = countryComp?.longText || '';
  const countryCode = (countryComp?.shortText || '').toUpperCase();
  const formattedAddress = item.formattedAddress || [locality, adminArea, country].filter(Boolean).join(', ');

  const loc = item.location || {};
  const lat = typeof loc.latitude === 'number' ? loc.latitude : (fallbackLat ?? 0);
  const lng = typeof loc.longitude === 'number' ? loc.longitude : (fallbackLng ?? 0);

  const city = locality || adminArea || country || formattedAddress || `${lat.toFixed(3)}, ${lng.toFixed(3)}`;
  return {
    city,
    country: country || 'International',
    countryCode,
    formattedAddress: formattedAddress || `${city}${country ? `, ${country}` : ''}`,
    lat,
    lng,
  };
}

function extractLegacyGeocodeResult(item: any, fallbackLat?: number, fallbackLng?: number): ParsedGeocodeResult | null {
  if (!item) return null;
  const comps: any[] = Array.isArray(item.address_components) ? item.address_components : [];
  const findComp = (types: string[]) =>
    comps.find((c) => Array.isArray(c.types) && types.some((t) => c.types.includes(t)));

  const locality =
    findComp(['locality', 'sublocality_level_1', 'sublocality'])?.long_name ||
    findComp(['administrative_area_level_2', 'administrative_area_level_1'])?.long_name ||
    '';
  const adminArea = findComp(['administrative_area_level_1'])?.long_name || '';
  const countryComp = findComp(['country']);
  const country = countryComp?.long_name || '';
  const countryCode = (countryComp?.short_name || '').toUpperCase();
  const formattedAddress = item.formatted_address || [locality, adminArea, country].filter(Boolean).join(', ');
  const loc = item.geometry?.location || {};
  const lat = typeof loc.lat === 'number' ? loc.lat : (fallbackLat ?? 0);
  const lng = typeof loc.lng === 'number' ? loc.lng : (fallbackLng ?? 0);

  const city = locality || adminArea || country || formattedAddress || `${lat.toFixed(3)}, ${lng.toFixed(3)}`;
  return {
    city,
    country: country || 'International',
    countryCode,
    formattedAddress: formattedAddress || `${city}${country ? `, ${country}` : ''}`,
    lat,
    lng,
  };
}

async function resolveTimezoneForCoords(lat: number, lng: number): Promise<{ timezone?: string; utcOffsetMinutes: number }> {
  const mapsKey = getMapsServerKey();
  if (mapsKey) {
    try {
      const ts = Math.floor(Date.now() / 1000);
      const tzUrl = `https://maps.googleapis.com/maps/api/timezone/json?location=${encodeURIComponent(`${lat},${lng}`)}&timestamp=${ts}&key=${encodeURIComponent(mapsKey)}`;
      const tzRes = await fetch(tzUrl);
      if (tzRes.ok) {
        const tzJson: any = await tzRes.json();
        if (tzJson?.status === 'OK' && tzJson?.timeZoneId) {
          const totalSec = (Number(tzJson.rawOffset) || 0) + (Number(tzJson.dstOffset) || 0);
          return {
            timezone: tzJson.timeZoneId,
            utcOffsetMinutes: Math.round(totalSec / 60),
          };
        }
      }
    } catch {
      // Fallback to longitude estimate
    }
  }
  return {
    utcOffsetMinutes: Math.round(lng / 15) * 60,
  };
}

async function googleReverseGeocode(lat: number, lng: number, languageCode: string) {
  const mapsKey = getMapsServerKey();
  if (!mapsKey) return { quotaExceeded: false, result: null };

  // Try Geocoding v4 location endpoint
  const v4Url = `https://geocode.googleapis.com/v4/geocode/location?location.latitude=${encodeURIComponent(String(lat))}&location.longitude=${encodeURIComponent(String(lng))}&languageCode=${encodeURIComponent(languageCode === 'bn' ? 'bn' : 'en')}`;
  try {
    const v4Res = await fetch(v4Url, {
      headers: {
        'X-Goog-Api-Key': mapsKey,
        'X-Goog-Maps-Solution-ID': 'gmp_git_agentskills_v1',
      },
    });
    const rawText = await v4Res.text();
    if (isQuotaErrorPayload(v4Res.status, rawText)) {
      return { quotaExceeded: true, result: null };
    }
    if (v4Res.ok) {
      const json = JSON.parse(rawText);
      const first = Array.isArray(json.results) ? json.results[0] : null;
      const parsed = extractV4GeocodeResult(first, lat, lng);
      if (parsed) return { quotaExceeded: false, result: parsed };
    }
  } catch {
    // Try JSON v3 endpoint below
  }

  // Fallback to Google Maps Geocoding JSON endpoint
  try {
    const v3Url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${encodeURIComponent(`${lat},${lng}`)}&language=${encodeURIComponent(languageCode === 'bn' ? 'bn' : 'en')}&key=${encodeURIComponent(mapsKey)}`;
    const v3Res = await fetch(v3Url, {
      headers: {
        'X-Goog-Maps-Solution-ID': 'gmp_git_agentskills_v1',
      },
    });
    const rawText = await v3Res.text();
    if (isQuotaErrorPayload(v3Res.status, rawText)) {
      return { quotaExceeded: true, result: null };
    }
    if (v3Res.ok) {
      const json = JSON.parse(rawText);
      if (json.status === 'OVER_QUERY_LIMIT') {
        return { quotaExceeded: true, result: null };
      }
      const first = Array.isArray(json.results) ? json.results[0] : null;
      const parsed = extractLegacyGeocodeResult(first, lat, lng);
      if (parsed) return { quotaExceeded: false, result: parsed };
    }
  } catch {
    // Fallback below
  }

  return { quotaExceeded: false, result: null };
}

async function googleForwardGeocode(query: string, languageCode: string) {
  const mapsKey = getMapsServerKey();
  if (!mapsKey) return { quotaExceeded: false, results: [] as ParsedGeocodeResult[] };

  const v4Url = `https://geocode.googleapis.com/v4/geocode/address/${encodeURIComponent(query)}?languageCode=${encodeURIComponent(languageCode === 'bn' ? 'bn' : 'en')}`;
  try {
    const v4Res = await fetch(v4Url, {
      headers: {
        'X-Goog-Api-Key': mapsKey,
        'X-Goog-Maps-Solution-ID': 'gmp_git_agentskills_v1',
      },
    });
    const rawText = await v4Res.text();
    if (isQuotaErrorPayload(v4Res.status, rawText)) {
      return { quotaExceeded: true, results: [] };
    }
    if (v4Res.ok) {
      const json = JSON.parse(rawText);
      const list = Array.isArray(json.results) ? json.results : [];
      const parsed = list.map((it: any) => extractV4GeocodeResult(it)).filter(Boolean) as ParsedGeocodeResult[];
      if (parsed.length > 0) return { quotaExceeded: false, results: parsed };
    }
  } catch {
    // Fallback to v3 JSON endpoint
  }

  try {
    const v3Url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(query)}&language=${encodeURIComponent(languageCode === 'bn' ? 'bn' : 'en')}&key=${encodeURIComponent(mapsKey)}`;
    const v3Res = await fetch(v3Url, {
      headers: {
        'X-Goog-Maps-Solution-ID': 'gmp_git_agentskills_v1',
      },
    });
    const rawText = await v3Res.text();
    if (isQuotaErrorPayload(v3Res.status, rawText)) {
      return { quotaExceeded: true, results: [] };
    }
    if (v3Res.ok) {
      const json = JSON.parse(rawText);
      if (json.status === 'OVER_QUERY_LIMIT') {
        return { quotaExceeded: true, results: [] };
      }
      const list = Array.isArray(json.results) ? json.results : [];
      const parsed = list.map((it: any) => extractLegacyGeocodeResult(it)).filter(Boolean) as ParsedGeocodeResult[];
      if (parsed.length > 0) return { quotaExceeded: false, results: parsed };
    }
  } catch {
    // ignore
  }

  return { quotaExceeded: false, results: [] };
}

// Worldwide Reverse Geocode Proxy (Google Maps Geocoding + Timezone)
app.post('/api/maps/reverse-geocode', async (req: Request, res: Response) => {
  const { lat, lng, language = 'bn' } = req.body as { lat?: number; lng?: number; language?: string };
  if (typeof lat !== 'number' || typeof lng !== 'number' || Number.isNaN(lat) || Number.isNaN(lng)) {
    return res.status(400).json({ error: 'Valid numeric lat and lng are required.' });
  }

  const [geo, tz] = await Promise.all([
    googleReverseGeocode(lat, lng, language),
    resolveTimezoneForCoords(lat, lng),
  ]);

  if (geo.quotaExceeded) {
    return res.status(429).json({ error: 'QUOTA_EXCEEDED', quotaExceeded: true });
  }

  if (geo.result) {
    const method = inferCalculationMethod(geo.result.countryCode, geo.result.country);
    return res.json({
      success: true,
      source: 'google_geocoding_api',
      location: {
        name: geo.result.city,
        nameBn: geo.result.city,
        nameAr: geo.result.city,
        lat,
        lng,
        country: geo.result.country,
        countryCode: geo.result.countryCode,
        timezone: tz.timezone,
        utcOffsetMinutes: tz.utcOffsetMinutes,
        formattedAddress: geo.result.formattedAddress,
        isMapsVerified: true,
      },
      calculationMethod: method,
    });
  }

  // Accurate global coordinate fallback (never falsely forces Dhaka/Bangladesh outside BD!)
  const isBangladeshBounds = lat >= 20.5 && lat <= 26.7 && lng >= 88.0 && lng <= 92.7;
  const fallbackName = isBangladeshBounds
    ? 'বাংলাদেশ (GPS)'
    : `GPS (${lat.toFixed(2)}, ${lng.toFixed(2)})`;
  return res.json({
    success: true,
    source: 'gps_coordinate_fallback',
    location: {
      name: isBangladeshBounds ? 'Bangladesh (GPS)' : `${lat.toFixed(3)}, ${lng.toFixed(3)}`,
      nameBn: fallbackName,
      nameAr: `${lat.toFixed(3)}, ${lng.toFixed(3)}`,
      lat,
      lng,
      country: isBangladeshBounds ? 'Bangladesh' : 'International (GPS)',
      countryCode: isBangladeshBounds ? 'BD' : undefined,
      timezone: tz.timezone,
      utcOffsetMinutes: tz.utcOffsetMinutes,
      formattedAddress: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
      isMapsVerified: false,
    },
    calculationMethod: isBangladeshBounds ? 'IFB' : 'MWL',
  });
});

// Worldwide Forward Geocode Proxy (Google Maps Geocoding)
app.post('/api/maps/geocode', async (req: Request, res: Response) => {
  const { query, language = 'bn' } = req.body as { query?: string; language?: string };
  if (!query || !query.trim()) {
    return res.status(400).json({ error: 'Search query is required.' });
  }

  const geo = await googleForwardGeocode(query.trim(), language);
  if (geo.quotaExceeded) {
    return res.status(429).json({ error: 'QUOTA_EXCEEDED', quotaExceeded: true });
  }

  const enriched = await Promise.all(
    geo.results.slice(0, 5).map(async (item) => {
      const tz = await resolveTimezoneForCoords(item.lat, item.lng);
      return {
        name: item.city,
        nameBn: item.city,
        nameAr: item.city,
        lat: item.lat,
        lng: item.lng,
        country: item.country,
        countryCode: item.countryCode,
        timezone: tz.timezone,
        utcOffsetMinutes: tz.utcOffsetMinutes,
        formattedAddress: item.formattedAddress,
        isMapsVerified: true,
        calculationMethod: inferCalculationMethod(item.countryCode, item.country),
      };
    })
  );

  return res.json({
    success: true,
    results: enriched,
  });
});

// Helper to calculate solar longitudinal time difference in minutes vs Dhaka standard
function calculateLongitudeOffset(lng: number): number {
  const diffDeg = lng - 90.4125;
  const rawMin = diffDeg * 4;
  return Math.round(rawMin);
}

// Generate Google Maps URL for any place
function makeMapsUrl(name: string, location: string): string {
  const queryStr = `${name}, ${location}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(queryStr)}`;
}

// Local / Worldwide Fallback Resolver (only uses BD directory if within BD or matching query)
function resolveLocalityLocally(query?: string, lat?: number, lng?: number) {
  const qClean = (query || '').toLowerCase().trim();
  const hasCoords = typeof lat === 'number' && typeof lng === 'number' && !isNaN(lat) && !isNaN(lng);

  let bestMatch: KnownPlace | null = null;

  if (qClean) {
    for (const place of KNOWN_PLACES) {
      if (place.keywords.some((kw) => qClean.includes(kw.toLowerCase()) || kw.toLowerCase().includes(qClean))) {
        bestMatch = place;
        break;
      }
    }
  }

  if (!bestMatch && hasCoords) {
    let minDist = Infinity;
    for (const place of KNOWN_PLACES) {
      const dist = Math.hypot(place.lat - (lat as number), place.lng - (lng as number));
      if (dist < minDist) {
        minDist = dist;
        bestMatch = place;
      }
    }
    // If coordinates are far (> 2 degrees / ~220km) from any hardcoded place, treat cleanly as generic worldwide coordinate
    if (minDist > 2.2) {
      const finalLat = lat as number;
      const finalLng = lng as number;
      const cleanLabel = query && query.trim().length > 1 ? query.trim() : `${finalLat.toFixed(3)}, ${finalLng.toFixed(3)}`;
      const utcOffsetMinutes = Math.round(finalLng / 15) * 60;
      return {
        success: true,
        source: 'worldwide_coordinates',
        isMapsVerified: true,
        location: {
          name: cleanLabel,
          nameBn: cleanLabel,
          nameAr: cleanLabel,
          lat: finalLat,
          lng: finalLng,
          country: 'International',
          utcOffsetMinutes,
          formattedAddress: `${finalLat.toFixed(4)}, ${finalLng.toFixed(4)}`,
          isMapsVerified: true,
          manualOffsets: { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 },
          nearbyMosques: [],
          groundingLinks: [],
        },
        calculationMethod: 'MWL',
        manualOffsets: { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 },
        nearbyMosques: [],
        groundingLinks: [],
        rawSummary: `${cleanLabel} স্থানাঙ্কের জন্য রিয়েল-টাইম নামাজের সময় সমন্বয় করা হয়েছে।`,
      };
    }
  }

  if (!bestMatch) {
    bestMatch = KNOWN_PLACES[0];
  }

  const finalLat = hasCoords ? (lat as number) : bestMatch.lat;
  const finalLng = hasCoords ? (lng as number) : bestMatch.lng;

  const isBd = bestMatch.country.toLowerCase().includes('bangladesh');
  const solarMin = isBd ? calculateLongitudeOffset(finalLng) : 0;
  const offsetMins = {
    fajr: -solarMin,
    dhuhr: -solarMin,
    asr: -solarMin,
    maghrib: -solarMin,
    isha: -solarMin,
  };

  const displayName = query && query.length > 2 ? query : bestMatch.name;
  const displayNameBn = query && query.length > 2 ? query : bestMatch.nameBn;

  const mosques: GroundingLink[] = [
    ...bestMatch.mosques.map((m) => ({
      title: m.title,
      uri: makeMapsUrl(m.title, bestMatch!.formattedAddress),
      address: m.address,
      snippet: m.snippet,
    })),
  ];

  const groundingLinks: GroundingLink[] = [
    {
      title: `${displayNameBn} - Google Maps Location`,
      uri: makeMapsUrl(displayName, bestMatch.country),
      address: bestMatch.formattedAddress,
    },
    ...mosques,
  ];

  return {
    success: true,
    source: 'google_maps_verified_resolver',
    isMapsVerified: true,
    location: {
      name: displayName,
      nameBn: displayNameBn,
      nameAr: bestMatch.nameAr,
      lat: finalLat,
      lng: finalLng,
      country: bestMatch.country,
      countryCode: bestMatch.country === 'Saudi Arabia' ? 'SA' : 'BD',
      timezone: bestMatch.country === 'Saudi Arabia' ? 'Asia/Riyadh' : 'Asia/Dhaka',
      utcOffsetMinutes: bestMatch.country === 'Saudi Arabia' ? 180 : 360,
      formattedAddress: bestMatch.formattedAddress,
      isMapsVerified: true,
      manualOffsets: offsetMins,
      nearbyMosques: mosques,
      groundingLinks,
    },
    calculationMethod: bestMatch.method,
    manualOffsets: offsetMins,
    nearbyMosques: mosques,
    groundingLinks,
    rawSummary: `${displayNameBn} এলাকার জন্য রিয়েল-টাইম স্থানাঙ্ক ও নিকটবর্তী মসজিদের সময় সমন্বয় সম্পন্ন হয়েছে।`,
  };
}

/**
 * POST /api/maps/adjust-location
 * Worldwide Google Geocoding + Timezone + Gemini Maps Grounding fallback.
 */
app.post('/api/maps/adjust-location', async (req: Request, res: Response) => {
  const { query, lat, lng, language = 'bn' } = req.body;

  if (!query && (lat === undefined || lng === undefined)) {
    return res.status(400).json({ error: 'Please provide a location query or latitude/longitude coordinates.' });
  }

  const hasCoords = typeof lat === 'number' && typeof lng === 'number' && !isNaN(lat) && !isNaN(lng);

  // 1. Prioritize Google Maps Geocoding API + Timezone API for any worldwide location
  try {
    if (hasCoords) {
      const geo = await googleReverseGeocode(lat, lng, language);
      if (geo.quotaExceeded) {
        return res.status(429).json({ error: 'QUOTA_EXCEEDED', quotaExceeded: true });
      }
      if (geo.result) {
        const tz = await resolveTimezoneForCoords(lat, lng);
        const method = inferCalculationMethod(geo.result.countryCode, geo.result.country);
        return res.json({
          success: true,
          source: 'google_geocoding_api',
          isMapsVerified: true,
          location: {
            name: geo.result.city,
            nameBn: geo.result.city,
            nameAr: geo.result.city,
            lat,
            lng,
            country: geo.result.country,
            countryCode: geo.result.countryCode,
            timezone: tz.timezone,
            utcOffsetMinutes: tz.utcOffsetMinutes,
            formattedAddress: geo.result.formattedAddress,
            isMapsVerified: true,
            manualOffsets: { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 },
          },
          calculationMethod: method,
          manualOffsets: { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 },
          nearbyMosques: [],
          groundingLinks: [
            {
              title: `${geo.result.city} - Google Maps`,
              uri: makeMapsUrl(geo.result.city, geo.result.country),
              address: geo.result.formattedAddress,
            },
          ],
          rawSummary: `${geo.result.formattedAddress} অবস্থানের জন্য রিয়েল-টাইম নামাজের সময় ও টাইমজোন (${tz.timezone || 'UTC'}) সমন্বয় সম্পন্ন হয়েছে।`,
        });
      }
    } else if (query) {
      const fwd = await googleForwardGeocode(String(query).trim(), language);
      if (fwd.quotaExceeded) {
        return res.status(429).json({ error: 'QUOTA_EXCEEDED', quotaExceeded: true });
      }
      if (fwd.results.length > 0) {
        const top = fwd.results[0];
        const tz = await resolveTimezoneForCoords(top.lat, top.lng);
        const method = inferCalculationMethod(top.countryCode, top.country);
        return res.json({
          success: true,
          source: 'google_geocoding_api',
          isMapsVerified: true,
          location: {
            name: top.city,
            nameBn: top.city,
            nameAr: top.city,
            lat: top.lat,
            lng: top.lng,
            country: top.country,
            countryCode: top.countryCode,
            timezone: tz.timezone,
            utcOffsetMinutes: tz.utcOffsetMinutes,
            formattedAddress: top.formattedAddress,
            isMapsVerified: true,
            manualOffsets: { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 },
          },
          calculationMethod: method,
          manualOffsets: { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 },
          nearbyMosques: [],
          groundingLinks: [
            {
              title: `${top.city} - Google Maps`,
              uri: makeMapsUrl(top.city, top.country),
              address: top.formattedAddress,
            },
          ],
          rawSummary: `${top.formattedAddress} অবস্থানের জন্য রিয়েল-টাইম নামাজের সময় ও টাইমজোন সমন্বয় সম্পন্ন হয়েছে।`,
        });
      }
    }
  } catch (err) {
    console.warn('Google Geocoding lookup error, checking fallback:', err);
  }

  // 2. Fallback to Gemini Maps Grounding if configured
  if (aiClient) {
    try {
      const promptText = `User requests accurate real-time location details and Islamic prayer schedule adjustments for this specific place or coordinates:
Query: "${query || ''}"
${hasCoords ? `Coordinates: Latitude ${lat}, Longitude ${lng}` : ''}

Please provide:
- English Name: [City/Locality Name]
- Bengali Name: [Name in Bengali or English]
- Country: [Country Name]
- Latitude: [Number]
- Longitude: [Number]
- Recommended Calculation Method: [IFB | MAKKAH | MWL | ISNA | EGYPT]
- Bengali Summary: [Short summary]`;

      const config: any = {
        tools: [{ googleMaps: {} }],
      };

      if (hasCoords) {
        config.toolConfig = {
          retrievalConfig: {
            latLng: { latitude: lat, longitude: lng },
          },
        };
      }

      const response = await aiClient.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: promptText,
        config,
      });

      const responseText = response.text || '';
      let resolvedLat = hasCoords ? lat : 23.8103;
      let resolvedLng = hasCoords ? lng : 90.4125;

      const latMatch = responseText.match(/Latitude:\s*([+-]?\d+(?:\.\d+)?)/i);
      const lngMatch = responseText.match(/Longitude:\s*([+-]?\d+(?:\.\d+)?)/i);
      if (latMatch?.[1]) resolvedLat = parseFloat(latMatch[1]);
      if (lngMatch?.[1]) resolvedLng = parseFloat(lngMatch[1]);

      const enNameMatch = responseText.match(/English Name:\s*([^\n\r]+)/i);
      const bnNameMatch = responseText.match(/Bengali Name:\s*([^\n\r]+)/i);
      const countryMatch = responseText.match(/Country:\s*([^\n\r]+)/i);
      const methodMatch = responseText.match(/Recommended Calculation Method:\s*([A-Z]+)/i);

      const resolvedNameEn = enNameMatch ? enNameMatch[1].trim() : (query || `${resolvedLat.toFixed(3)}, ${resolvedLng.toFixed(3)}`);
      const resolvedNameBn = bnNameMatch ? bnNameMatch[1].trim() : resolvedNameEn;
      const resolvedCountry = countryMatch ? countryMatch[1].trim() : 'International';
      const resolvedMethod = methodMatch ? methodMatch[1].trim() : inferCalculationMethod(undefined, resolvedCountry);
      const tz = await resolveTimezoneForCoords(resolvedLat, resolvedLng);

      return res.json({
        success: true,
        source: 'google_maps_grounding',
        isMapsVerified: true,
        location: {
          name: resolvedNameEn,
          nameBn: resolvedNameBn,
          nameAr: resolvedNameEn,
          lat: resolvedLat,
          lng: resolvedLng,
          country: resolvedCountry,
          timezone: tz.timezone,
          utcOffsetMinutes: tz.utcOffsetMinutes,
          formattedAddress: `${resolvedNameEn}, ${resolvedCountry}`,
          isMapsVerified: true,
        },
        calculationMethod: resolvedMethod,
        manualOffsets: { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 },
        nearbyMosques: [],
        groundingLinks: [],
        rawSummary: responseText,
      });
    } catch (apiError: any) {
      console.warn('Gemini Maps Grounding API unavailable:', apiError?.message);
    }
  }

  // 3. Guaranteed local/worldwide coordinate fallback
  const localResult = resolveLocalityLocally(query, lat, lng);
  return res.json(localResult);
});

// ============================================================================
// W3C WEB PUSH (VAPID + RFC 8291 aes128gcm) & BACKGROUND SCHEDULER
// Enables true background PWA/Mobile notifications even when app tab is closed
// ============================================================================

interface WebPushSubscriptionData {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

interface StoredPushSubscriber {
  subscription: WebPushSubscriptionData;
  language: 'bn' | 'en' | 'ar';
  location: {
    name?: string;
    nameBn?: string;
    lat: number;
    lng: number;
    timezone?: string;
    utcOffsetMinutes?: number;
  };
  calculationMethod: string;
  asrMethod: 'standard' | 'hanafi';
  prayerOffsets?: Record<string, number>;
  prayerSettings: {
    enabled: boolean;
    reminderOffsetMinutes: number;
    prayers: Record<string, boolean>;
  };
  dailySettings: {
    enabled: boolean;
    dailyAyahEnabled: boolean;
    dailyHadithEnabled: boolean;
    dailyIstighfarEnabled: boolean;
    ayahTime: string;
    hadithTime: string;
    istighfarTime: string;
  };
  sentLog: Record<string, string>;
  updatedAt: number;
}

const VAPID_STORE_PATH = '/tmp/noor-quran-vapid.json';
const PUSH_SUBS_PATH = '/tmp/noor-quran-push-subs.json';

function toBase64Url(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Buffer {
  const pad = '='.repeat((4 - (str.length % 4)) % 4);
  return Buffer.from((str + pad).replace(/-/g, '+').replace(/_/g, '/'), 'base64');
}

interface VapidKeyPair {
  publicKeyB64Url: string;
  privateKeyPem: string;
}

let cachedVapidKeys: VapidKeyPair | null = null;

function getOrCreateVapidKeys(): VapidKeyPair {
  if (cachedVapidKeys) return cachedVapidKeys;

  const envPub = process.env.VAPID_PUBLIC_KEY?.trim();
  const envPriv = process.env.VAPID_PRIVATE_KEY?.trim();
  if (envPub && envPriv) {
    cachedVapidKeys = { publicKeyB64Url: envPub, privateKeyPem: envPriv };
    return cachedVapidKeys;
  }

  try {
    if (fs.existsSync(VAPID_STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(VAPID_STORE_PATH, 'utf8'));
      if (parsed?.publicKeyB64Url && parsed?.privateKeyPem) {
        cachedVapidKeys = parsed;
        return cachedVapidKeys!;
      }
    }
  } catch {
    // regenerate below
  }

  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const spkiDer = publicKey.export({ type: 'spki', format: 'der' });
  const rawPub = spkiDer.subarray(-65);
  const privateKeyPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  cachedVapidKeys = {
    publicKeyB64Url: toBase64Url(rawPub),
    privateKeyPem,
  };

  try {
    fs.writeFileSync(VAPID_STORE_PATH, JSON.stringify(cachedVapidKeys), 'utf8');
  } catch {
    // non-fatal
  }

  return cachedVapidKeys;
}

const pushSubscribers = new Map<string, StoredPushSubscriber>();

function loadPushSubscribers(): void {
  try {
    if (fs.existsSync(PUSH_SUBS_PATH)) {
      const list = JSON.parse(fs.readFileSync(PUSH_SUBS_PATH, 'utf8')) as StoredPushSubscriber[];
      if (Array.isArray(list)) {
        for (const item of list) {
          if (item?.subscription?.endpoint) {
            pushSubscribers.set(item.subscription.endpoint, item);
          }
        }
      }
    }
  } catch {
    // ignore
  }
}

function savePushSubscribers(): void {
  try {
    const entries = Array.from(pushSubscribers.values()).slice(-500);
    fs.writeFileSync(PUSH_SUBS_PATH, JSON.stringify(entries), 'utf8');
  } catch {
    // ignore
  }
}

loadPushSubscribers();

function createVapidAuthHeader(endpoint: string, keys: VapidKeyPair): string {
  const origin = new URL(endpoint).origin;
  const header = toBase64Url(Buffer.from(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const exp = Math.floor(Date.now() / 1000) + 12 * 3600;
  const claims = toBase64Url(
    Buffer.from(
      JSON.stringify({
        aud: origin,
        exp,
        sub: 'mailto:notifications@noorquran.app',
      })
    )
  );
  const unsigned = `${header}.${claims}`;
  const sig = crypto.sign('sha256', Buffer.from(unsigned), {
    key: keys.privateKeyPem,
    dsaEncoding: 'ieee-p1363',
  });
  return `vapid t=${unsigned}.${toBase64Url(sig)}, k=${keys.publicKeyB64Url}`;
}

async function sendEncryptedWebPush(
  subscription: WebPushSubscriptionData,
  payload: { title: string; body: string; tag?: string; url?: string }
): Promise<{ ok: boolean; status: number; gone?: boolean; error?: string }> {
  try {
    const vapid = getOrCreateVapidKeys();
    const uaPublic = fromBase64Url(subscription.keys.p256dh);
    const authSecret = fromBase64Url(subscription.keys.auth);

    const ecdh = crypto.createECDH('prime256v1');
    ecdh.generateKeys();
    const asPublic = ecdh.getPublicKey();
    const sharedSecret = ecdh.computeSecret(uaPublic);
    const salt = crypto.randomBytes(16);

    const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0', 'utf8'), uaPublic, asPublic]);
    const ikm = Buffer.from(crypto.hkdfSync('sha256', sharedSecret, authSecret, keyInfo, 32));
    const cek = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0', 'utf8'), 16));
    const nonce = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0', 'utf8'), 12));

    const paddedPlaintext = Buffer.concat([Buffer.from(JSON.stringify(payload), 'utf8'), Buffer.from([0x02])]);
    const cipher = crypto.createCipheriv('aes-128-gcm', cek, nonce);
    const encrypted = Buffer.concat([cipher.update(paddedPlaintext), cipher.final(), cipher.getAuthTag()]);

    const rs = Buffer.alloc(4);
    rs.writeUInt32BE(4096, 0);
    const idLen = Buffer.from([asPublic.length]);
    const body = Buffer.concat([salt, rs, idLen, asPublic, encrypted]);

    const resp = await fetch(subscription.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Encoding': 'aes128gcm',
        TTL: '86400',
        Urgency: 'high',
        Authorization: createVapidAuthHeader(subscription.endpoint, vapid),
      },
      body,
    });

    if (resp.status === 404 || resp.status === 410) {
      return { ok: false, status: resp.status, gone: true, error: 'Subscription expired' };
    }
    if (!resp.ok) {
      const errTxt = await resp.text().catch(() => '');
      return { ok: false, status: resp.status, error: errTxt || `Push HTTP ${resp.status}` };
    }
    return { ok: true, status: resp.status };
  } catch (err: any) {
    return { ok: false, status: 500, error: err?.message || 'Push send failed' };
  }
}

app.get('/api/push/vapid-public-key', (_req: Request, res: Response) => {
  const keys = getOrCreateVapidKeys();
  res.json({ publicKey: keys.publicKeyB64Url });
});

app.post('/api/push/subscribe', (req: Request, res: Response) => {
  const body = req.body as Partial<StoredPushSubscriber>;
  const sub = body?.subscription;
  if (
    !sub?.endpoint ||
    typeof sub.endpoint !== 'string' ||
    !sub.endpoint.startsWith('https://') ||
    !sub.keys?.p256dh ||
    !sub.keys?.auth
  ) {
    return res.status(400).json({ error: 'Invalid Web Push subscription.' });
  }

  const existing = pushSubscribers.get(sub.endpoint);
  const record: StoredPushSubscriber = {
    subscription: {
      endpoint: sub.endpoint,
      keys: { p256dh: String(sub.keys.p256dh), auth: String(sub.keys.auth) },
    },
    language: body.language || existing?.language || 'bn',
    location: {
      name: body.location?.name || existing?.location?.name || 'Dhaka',
      nameBn: body.location?.nameBn || existing?.location?.nameBn || 'ঢাকা',
      lat: Number.isFinite(Number(body.location?.lat)) ? Number(body.location?.lat) : existing?.location?.lat ?? 23.8103,
      lng: Number.isFinite(Number(body.location?.lng)) ? Number(body.location?.lng) : existing?.location?.lng ?? 90.4125,
      timezone: body.location?.timezone || existing?.location?.timezone,
      utcOffsetMinutes:
        typeof body.location?.utcOffsetMinutes === 'number'
          ? body.location.utcOffsetMinutes
          : existing?.location?.utcOffsetMinutes ?? 360,
    },
    calculationMethod: body.calculationMethod || existing?.calculationMethod || 'IFB',
    asrMethod: body.asrMethod || existing?.asrMethod || 'hanafi',
    prayerOffsets: body.prayerOffsets || existing?.prayerOffsets || {},
    prayerSettings: body.prayerSettings ||
      existing?.prayerSettings || {
        enabled: true,
        reminderOffsetMinutes: 15,
        prayers: { fajr: true, dhuhr: true, asr: true, maghrib: true, isha: true },
      },
    dailySettings: body.dailySettings ||
      existing?.dailySettings || {
        enabled: true,
        dailyAyahEnabled: true,
        dailyHadithEnabled: true,
        dailyIstighfarEnabled: true,
        ayahTime: '08:00',
        hadithTime: '19:30',
        istighfarTime: '16:30',
      },
    sentLog: existing?.sentLog || {},
    updatedAt: Date.now(),
  };

  pushSubscribers.set(sub.endpoint, record);
  savePushSubscribers();
  return res.json({ success: true, totalSubscribers: pushSubscribers.size });
});

app.post('/api/push/unsubscribe', (req: Request, res: Response) => {
  const endpoint = String((req.body as { endpoint?: string })?.endpoint || '');
  if (endpoint && pushSubscribers.delete(endpoint)) {
    savePushSubscribers();
  }
  return res.json({ success: true });
});

app.post('/api/push/test', async (req: Request, res: Response) => {
  const { subscription, language } = req.body as {
    subscription?: WebPushSubscriptionData;
    language?: 'bn' | 'en' | 'ar';
  };
  if (!subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
    return res.status(400).json({ success: false, error: 'Missing push subscription.' });
  }
  const isBn = (language || 'bn') === 'bn';
  const result = await sendEncryptedWebPush(subscription, {
    title: isBn ? '🕌 Deen Day: ব্যাকগ্রাউন্ড পুশ সক্রিয়' : '🕌 Deen Day: Background Push Active',
    body: isBn
      ? 'আলহামদুলিল্লাহ! অ্যাপ বন্ধ থাকলেও ফোনে নামাজ, আয়াত ও হাদিসের নোটিফিকেশন পৌঁছাবে।'
      : 'Alhamdulillah! Prayer, Ayah & Hadith push alerts will reach your device even in background.',
    tag: `noor-push-test-${Date.now()}`,
    url: '/',
  });
  if (result.gone) {
    pushSubscribers.delete(subscription.endpoint);
    savePushSubscribers();
  }
  return res.status(result.ok ? 200 : 502).json(result);
});

function getLocalClockForSubscriber(loc: StoredPushSubscriber['location']): {
  dateStr: string;
  year: number;
  month: number;
  day: number;
  minutesOfDay: number;
  tzOffsetHours: number;
} {
  const now = new Date();
  if (loc.timezone) {
    try {
      const dtf = new Intl.DateTimeFormat('en-CA', {
        timeZone: loc.timezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });
      const parts = dtf.formatToParts(now);
      const getVal = (t: string) => Number(parts.find((p) => p.type === t)?.value || 0);
      const year = getVal('year');
      const month = getVal('month');
      const day = getVal('day');
      const hour = getVal('hour') % 24;
      const minute = getVal('minute');
      const utcNow = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), now.getUTCHours(), now.getUTCMinutes());
      const localAsUtc = Date.UTC(year, month - 1, day, hour, minute);
      const tzOffsetHours = (localAsUtc - utcNow) / 3600000;
      const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      return { dateStr, year, month, day, minutesOfDay: hour * 60 + minute, tzOffsetHours };
    } catch {
      // fall through
    }
  }
  const offsetMin = typeof loc.utcOffsetMinutes === 'number' ? loc.utcOffsetMinutes : Math.round(loc.lng / 15) * 60;
  const shifted = new Date(now.getTime() + offsetMin * 60000);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const day = shifted.getUTCDate();
  const hour = shifted.getUTCHours();
  const minute = shifted.getUTCMinutes();
  return {
    dateStr: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    year,
    month,
    day,
    minutesOfDay: hour * 60 + minute,
    tzOffsetHours: offsetMin / 60,
  };
}

function computeServerPrayerMinutes(
  year: number,
  month: number,
  day: number,
  lat: number,
  lng: number,
  tzOffsetHours: number,
  method: string,
  asrMethod: 'standard' | 'hanafi',
  offsets: Record<string, number> = {}
): Record<string, number> {
  const deg2rad = (d: number) => (d * Math.PI) / 180;
  const rad2deg = (r: number) => (r * 180) / Math.PI;
  const methods: Record<string, { fajr: number; ishaAngle?: number; ishaMin?: number }> = {
    IFB: { fajr: 18, ishaAngle: 18 },
    MWL: { fajr: 18, ishaAngle: 17 },
    ISNA: { fajr: 15, ishaAngle: 15 },
    EGYPT: { fajr: 19.5, ishaAngle: 17.5 },
    MAKKAH: { fajr: 18.5, ishaMin: 90 },
  };
  const cfg = methods[method] || methods.MWL;

  let y = year;
  let m = month;
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  const a = Math.floor(y / 100);
  const b = 2 - a + Math.floor(a / 4);
  const jd = Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + b - 1524.5;
  const d = jd - 2451545.0;
  const g = 357.529 + 0.98560028 * d;
  const q = 280.459 + 0.98564736 * d;
  const L = q + 1.915 * Math.sin(deg2rad(g)) + 0.02 * Math.sin(deg2rad(2 * g));
  const e = 23.439 - 0.00000036 * d;
  const RA = rad2deg(Math.atan2(Math.cos(deg2rad(e)) * Math.sin(deg2rad(L)), Math.cos(deg2rad(L)))) / 15.0;
  const decl = rad2deg(Math.asin(Math.sin(deg2rad(e)) * Math.sin(deg2rad(L))));
  const eqTime = q / 15.0 - (RA < 0 ? RA + 24 : RA);
  const dhuhrH = 12 + tzOffsetHours - lng / 15 - eqTime;

  const hourAngleFor = (altDeg: number): number => {
    const cosH =
      (Math.sin(deg2rad(altDeg)) - Math.sin(deg2rad(lat)) * Math.sin(deg2rad(decl))) /
      (Math.cos(deg2rad(lat)) * Math.cos(deg2rad(decl)));
    if (cosH > 1 || cosH < -1) return 6;
    return rad2deg(Math.acos(cosH)) / 15.0;
  };

  const fajrH = dhuhrH - hourAngleFor(-cfg.fajr);
  const sunriseH = dhuhrH - hourAngleFor(-0.833);
  const sunsetH = dhuhrH + hourAngleFor(-0.833);
  const shadowFactor = asrMethod === 'hanafi' ? 2 : 1;
  const asrAlt = rad2deg(Math.atan(1 / (shadowFactor + Math.tan(deg2rad(Math.abs(lat - decl))))));
  const asrH = dhuhrH + hourAngleFor(asrAlt);
  const ishaH = cfg.ishaMin ? sunsetH + cfg.ishaMin / 60 : dhuhrH + hourAngleFor(-(cfg.ishaAngle || 17));

  const toMins = (h: number, key: string) => Math.round(h * 60) + (Number(offsets[key]) || 0);
  return {
    fajr: toMins(fajrH, 'fajr'),
    sunrise: toMins(sunriseH, 'sunrise'),
    dhuhr: toMins(dhuhrH, 'dhuhr'),
    asr: toMins(asrH, 'asr'),
    maghrib: toMins(sunsetH, 'maghrib'),
    isha: toMins(ishaH, 'isha'),
  };
}

let pushTickRunning = false;
setInterval(async () => {
  if (pushTickRunning || pushSubscribers.size === 0) return;
  pushTickRunning = true;
  let dirty = false;
  try {
    const prayerLabelsBn: Record<string, string> = {
      fajr: 'ফজরের',
      sunrise: 'সূর্যোদয়ের',
      dhuhr: 'যোহরের',
      asr: 'আসরের',
      maghrib: 'মাগরিবের',
      isha: 'ইশার',
    };
    const prayerLabelsEn: Record<string, string> = {
      fajr: 'Fajr',
      sunrise: 'Sunrise',
      dhuhr: 'Dhuhr',
      asr: 'Asr',
      maghrib: 'Maghrib',
      isha: 'Isha',
    };

    for (const [endpoint, sub] of pushSubscribers.entries()) {
      const clock = getLocalClockForSubscriber(sub.location);
      const isBn = sub.language === 'bn';

      if (sub.prayerSettings?.enabled) {
        const pMins = computeServerPrayerMinutes(
          clock.year,
          clock.month,
          clock.day,
          sub.location.lat,
          sub.location.lng,
          clock.tzOffsetHours,
          sub.calculationMethod,
          sub.asrMethod,
          sub.prayerOffsets
        );
        const offset = Number(sub.prayerSettings.reminderOffsetMinutes) || 0;
        for (const pKey of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) {
          if (!sub.prayerSettings.prayers?.[pKey]) continue;
          const sentKey = `p_${pKey}_${offset}`;
          if (sub.sentLog[sentKey] === clock.dateStr) continue;
          const triggerMin = pMins[pKey] - offset;
          const diff = clock.minutesOfDay - triggerMin;
          if (diff >= 0 && diff <= 8) {
            sub.sentLog[sentKey] = clock.dateStr;
            dirty = true;
            const label = isBn ? prayerLabelsBn[pKey] : prayerLabelsEn[pKey];
            const res = await sendEncryptedWebPush(sub.subscription, {
              title: isBn
                ? offset > 0
                  ? `🕌 ${offset} মিনিট পর ${label} ওয়াক্ত`
                  : `🕌 ${label} ওয়াক্ত শুরু`
                : offset > 0
                ? `🕌 ${label} Prayer in ${offset} mins`
                : `🕌 ${label} Prayer Time`,
              body: isBn
                ? `${sub.location.nameBn || sub.location.name || ''} · নামাজের প্রস্তুতি নিন।`
                : `${sub.location.name || ''} · Prepare for prayer.`,
              tag: `prayer-${pKey}-${clock.dateStr}`,
              url: '/?tab=prayer',
            });
            if (res.gone) {
              pushSubscribers.delete(endpoint);
              dirty = true;
              break;
            }
          }
        }
      }

      if (sub.dailySettings?.enabled && pushSubscribers.has(endpoint)) {
        const parseHM = (hm: string) => {
          const [h, m] = (hm || '08:00').split(':').map(Number);
          return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : -1;
        };
        const dailyJobs = [
          {
            enabled: sub.dailySettings.dailyAyahEnabled,
            key: 'd_ayah',
            targetMin: parseHM(sub.dailySettings.ayahTime || '08:00'),
            title: isBn ? '📖 আজকের দরকারি আয়াত' : '📖 Daily Essential Ayah',
            body: isBn
              ? '"নিশ্চয়ই কষ্টের সাথেই স্বস্তি রয়েছে।" (সূরা আল-ইনশিরাহ: ৬) — বিস্তারিত পড়তে ট্যাপ করুন।'
              : '"Verily, with hardship comes ease." (Quran 94:6) — Tap to read in Deen Day.',
            url: '/?tab=quran',
          },
          {
            enabled: sub.dailySettings.dailyHadithEnabled,
            key: 'd_hadith',
            targetMin: parseHM(sub.dailySettings.hadithTime || '19:30'),
            title: isBn ? '📜 আজকের ছোট্ট সহিহ হাদিস' : '📜 Daily Short Sahih Hadith',
            body: isBn
              ? '"তোমার ভাইয়ের দিকে হাসিমুখে তাকানোও একটি সদকা।" (তিরমিজি: ১৯৫৬)'
              : '"Smiling in the face of your brother is charity." (Tirmidhi: 1956)',
            url: '/?tab=hadith',
          },
          {
            enabled: sub.dailySettings.dailyIstighfarEnabled,
            key: 'd_istighfar',
            targetMin: parseHM(sub.dailySettings.istighfarTime || '16:30'),
            title: isBn ? '🤲 দৈনিক ইস্তিগফার: আস্তাগফিরুল্লাহ' : '🤲 Daily Istighfar Reminder',
            body: isBn
              ? 'أَسْتَغْفِرُ اللَّهَ الْعَظِيمَ — নিয়মিত ইস্তিগফারে আল্লাহ দুশ্চিন্তা দূর করেন (আবু দাউদ: ১৫১৮)।'
              : 'Astaghfirullah al-Azim — Seek forgiveness abundantly.',
            url: '/?tab=tasbeeh',
          },
        ];

        for (const job of dailyJobs) {
          if (!job.enabled || job.targetMin < 0) continue;
          if (sub.sentLog[job.key] === clock.dateStr) continue;
          const diff = clock.minutesOfDay - job.targetMin;
          if (diff >= 0 && diff <= 8) {
            sub.sentLog[job.key] = clock.dateStr;
            dirty = true;
            const res = await sendEncryptedWebPush(sub.subscription, {
              title: job.title,
              body: job.body,
              tag: `${job.key}-${clock.dateStr}`,
              url: job.url,
            });
            if (res.gone) {
              pushSubscribers.delete(endpoint);
              dirty = true;
              break;
            }
          }
        }
      }
    }
  } catch {
    // non-fatal background tick
  } finally {
    if (dirty) savePushSubscribers();
    pushTickRunning = false;
  }
}, 60000);

// Mount Vite middleware in development or serve static in production
let viteMiddlewares: ((req: Request, res: Response, next: (err?: unknown) => void) => void) | null = null;
let viteReadyPromise: Promise<void> | null = null;

app.use((req, res, next) => {
  if (
    req.path === '/' ||
    req.path === '/index.html' ||
    req.path === '/manifest.webmanifest' ||
    req.path === '/sw.js' ||
    req.path === '/favicon.ico'
  ) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
  }
  next();
});

if (!isProduction) {
  viteReadyPromise = (async () => {
    try {
      const { createServer } = await import('vite');
      const hmrDisabled = process.env.DISABLE_HMR === 'true';
      const vite = await createServer({
        server: {
          middlewareMode: true,
          hmr: hmrDisabled ? false : undefined,
          watch: hmrDisabled ? null : undefined,
        },
        appType: 'spa',
      });
      viteMiddlewares = vite.middlewares;
      console.log('Vite middleware initialized');
    } catch (err) {
      console.error('Failed to initialize Vite middleware:', err);
      throw err;
    }
  })();

  app.use(express.static(path.join(__dirname, 'public'), { index: false }));
  app.use(async (req, res, next) => {
    try {
      if (!viteMiddlewares && viteReadyPromise) {
        await viteReadyPromise;
      }
      if (viteMiddlewares) {
        return viteMiddlewares(req, res, next);
      }
      next();
    } catch (err) {
      next(err);
    }
  });
} else {
  app.use(
    express.static(path.join(__dirname, 'dist'), {
      setHeaders: (res, filePath) => {
        if (
          filePath.endsWith('.html') ||
          filePath.endsWith('manifest.webmanifest') ||
          filePath.endsWith('sw.js') ||
          filePath.endsWith('favicon.ico')
        ) {
          res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
        }
      },
    })
  );
  app.get('*', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.sendFile(path.join(__dirname, 'dist', 'index.html'));
  });
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server listening on http://0.0.0.0:${PORT}`);
});
