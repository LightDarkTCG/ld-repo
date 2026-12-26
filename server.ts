import express from 'express';
import crypto from 'crypto';
import dns from 'dns/promises';
import net from 'net';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { execFile } from 'child_process';
import { fileURLToPath } from 'url';
import { createServer as createViteServer, loadEnv } from 'vite';
import { AccessToken } from 'livekit-server-sdk';
import {
  getWhatsAppBotStatus,
  startWhatsAppBot,
  disconnectWhatsAppBot,
  sendDirectWhatsAppMessage
} from './whatsappBot';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const mode = process.env.NODE_ENV || 'development';
const env = loadEnv(mode, __dirname, '');

const ADMIN_EMAIL = 'viniciuspdiasuzumaki@gmail.com';
const DEFAULT_STORE_WHATSAPP_PHONE = '5534992166735';
const MAX_PROXY_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_IMAGE_PROXY_HOSTS = new Set([
  'i.imgur.com',
  'imgur.com',
  'drive.google.com',
  'drive.usercontent.google.com',
  'lh3.googleusercontent.com',
  'firebasestorage.googleapis.com',
  'storage.googleapis.com',
  'res.cloudinary.com',
  'cdn.discordapp.com',
  'media.discordapp.net'
]);

const loadFirebaseApiKey = (): string => {
  try {
    const cfgPath = path.join(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
      if (parsed?.apiKey) return String(parsed.apiKey).trim();
    }
  } catch {
    // ignore
  }
  return String(process.env.VITE_FIREBASE_API_KEY || env.VITE_FIREBASE_API_KEY || '').trim();
};

const FIREBASE_WEB_API_KEY = loadFirebaseApiKey();
const verifiedAdminTokenCache = new Map<string, number>();

const verifyFirebaseAdminRequest = async (req: express.Request): Promise<boolean> => {
  const authHeader = String(req.headers.authorization || '').trim();
  if (!authHeader.startsWith('Bearer ')) return false;
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken || idToken.length > 4096 || !FIREBASE_WEB_API_KEY) return false;

  const tokenHash = crypto.createHash('sha256').update(idToken).digest('hex');
  const cachedExp = verifiedAdminTokenCache.get(tokenHash);
  const now = Date.now();
  if (cachedExp && cachedExp > now) {
    return true;
  }

  try {
    const lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_WEB_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken })
      }
    );
    if (!lookupRes.ok) return false;
    const data: any = await lookupRes.json();
    const user = Array.isArray(data?.users) ? data.users[0] : null;
    const email = String(user?.email || '').trim().toLowerCase();
    if (email !== ADMIN_EMAIL) return false;

    verifiedAdminTokenCache.set(tokenHash, now + 60_000);
    if (verifiedAdminTokenCache.size > 200) {
      for (const [k, exp] of verifiedAdminTokenCache.entries()) {
        if (exp <= now) verifiedAdminTokenCache.delete(k);
      }
    }
    return true;
  } catch {
    return false;
  }
};

const isPrivateOrReservedIp = (ip: string): boolean => {
  const cleaned = ip.toLowerCase().trim();
  if (net.isIPv4(cleaned)) {
    const parts = cleaned.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(cleaned)) {
    if (cleaned === '::1' || cleaned === '::') return true;
    if (cleaned.startsWith('fc') || cleaned.startsWith('fd')) return true;
    if (cleaned.startsWith('fe8') || cleaned.startsWith('fe9') || cleaned.startsWith('fea') || cleaned.startsWith('feb')) return true;
    if (cleaned.startsWith('::ffff:')) {
      return isPrivateOrReservedIp(cleaned.slice('::ffff:'.length));
    }
    return false;
  }
  return true;
};

const isAllowedImageProxyHost = (hostname: string): boolean => {
  const host = hostname.toLowerCase();
  if (ALLOWED_IMAGE_PROXY_HOSTS.has(host)) return true;
  if (host.endsWith('.googleusercontent.com')) return true;
  if (host.endsWith('.firebasestorage.app')) return true;
  return false;
};

const validateSafePublicHttpsUrl = async (
  rawUrl: string,
  requireImageHostAllowlist: boolean
): Promise<URL | null> => {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    const host = parsed.hostname.toLowerCase();
    if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
      return null;
    }
    if (requireImageHostAllowlist && !isAllowedImageProxyHost(host)) {
      return null;
    }
    if (net.isIP(host)) {
      if (isPrivateOrReservedIp(host)) return null;
      return parsed;
    }
    const resolved = await dns.lookup(host, { all: true });
    if (!resolved || resolved.length === 0) return null;
    if (resolved.some((entry) => isPrivateOrReservedIp(entry.address))) return null;
    return parsed;
  } catch {
    return null;
  }
};

const sanitizeCheckoutOriginUrl = (rawOrigin: unknown): string => {
  const fallback = 'https://lightdark.com.br';
  const raw = String(rawOrigin || '').trim();
  if (!raw) return fallback;
  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.toLowerCase();
    if (parsed.protocol === 'https:' && host && !net.isIP(host)) {
      return `${parsed.protocol}//${parsed.host}`;
    }
    if (parsed.protocol === 'http:' && (host === 'localhost' || host === '127.0.0.1')) {
      return `${parsed.protocol}//${parsed.host}`;
    }
    return fallback;
  } catch {
    return fallback;
  }
};

const notifyRateLimitMap = new Map<string, { count: number; resetAt: number }>();
const checkNotifyRateLimit = (ip: string): boolean => {
  const now = Date.now();
  const entry = notifyRateLimitMap.get(ip);
  if (!entry || entry.resetAt <= now) {
    notifyRateLimitMap.set(ip, { count: 1, resetAt: now + 10 * 60 * 1000 });
    return true;
  }
  if (entry.count >= 12) return false;
  entry.count += 1;
  return true;
};

const getMpAccessToken = (): string => {
  return (
    process.env.MERCADOPAGO_ACCESS_TOKEN ||
    env.MERCADOPAGO_ACCESS_TOKEN ||
    ''
  ).trim();
};

const getMpPublicKey = (): string => {
  return (
    process.env.VITE_MERCADOPAGO_PUBLIC_KEY ||
    env.VITE_MERCADOPAGO_PUBLIC_KEY ||
    ''
  ).trim();
};

const normalizeLiveKitUrl = (raw: string): string => {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('https://')) {
    return `wss://${trimmed.slice('https://'.length)}`;
  }
  if (trimmed.startsWith('http://')) {
    return `ws://${trimmed.slice('http://'.length)}`;
  }
  if (trimmed.startsWith('wss://') || trimmed.startsWith('ws://')) {
    return trimmed;
  }
  return '';
};

const getLiveKitConfig = () => {
  const url = normalizeLiveKitUrl(process.env.LIVEKIT_URL || env.LIVEKIT_URL || '');
  const apiKey = (process.env.LIVEKIT_API_KEY || env.LIVEKIT_API_KEY || '').trim();
  const apiSecret = (process.env.LIVEKIT_API_SECRET || env.LIVEKIT_API_SECRET || '').trim();
  return {
    url,
    apiKey,
    apiSecret,
    configured: Boolean(url && apiKey && apiSecret)
  };
};

const getFirebaseWebApiKey = (): string => {
  const fromEnv = (process.env.FIREBASE_WEB_API_KEY || env.FIREBASE_WEB_API_KEY || '').trim();
  if (fromEnv) return fromEnv;
  try {
    const raw = fs.readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw);
    return typeof parsed?.apiKey === 'string' ? parsed.apiKey.trim() : '';
  } catch {
    return '';
  }
};

const verifyFirebaseIdToken = async (
  idToken: string
): Promise<{ uid: string; email?: string; displayName?: string } | null> => {
  const apiKey = getFirebaseWebApiKey();
  if (!apiKey || !idToken || idToken.length > 8192) return null;
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken })
      }
    );
    if (!resp.ok) return null;
    const data: any = await resp.json();
    const user = Array.isArray(data?.users) ? data.users[0] : null;
    if (!user || typeof user.localId !== 'string' || !user.localId) return null;
    return {
      uid: user.localId,
      email: typeof user.email === 'string' ? user.email.toLowerCase() : undefined,
      displayName: typeof user.displayName === 'string' ? user.displayName : undefined
    };
  } catch {
    return null;
  }
};

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'geolocation=(), payment=()');
    next();
  });

  app.use(express.json({ limit: '5mb' }));

  // Health & Config Check
  app.get('/api/mercadopago/config', (_req, res) => {
    const hasToken = Boolean(getMpAccessToken());
    const publicKey = getMpPublicKey();
    res.json({
      configured: hasToken,
      publicKey
    });
  });

  // LiveKit Cloud Secure Token Route (SFU Audio & Video Broadcast)
  const LIVEKIT_ALLOWED_ROLES = new Set(['p1', 'p2', 'admin', 'spectator']);
  const LIVEKIT_ROOM_ID_PATTERN = /^[a-zA-Z0-9_-]{3,120}$/;

  app.get('/api/livekit/token', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    const cfg = getLiveKitConfig();
    res.json({ configured: cfg.configured });
  });

  app.post('/api/livekit/token', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    const cfg = getLiveKitConfig();
    if (!cfg.configured) {
      res.json({ configured: false });
      return;
    }

    try {
      const body = req.body || {};
      const roomId = typeof body.roomId === 'string' ? body.roomId.trim() : '';
      const requestedRole =
        typeof body.role === 'string' ? body.role.trim().toLowerCase() : 'spectator';

      if (!LIVEKIT_ROOM_ID_PATTERN.test(roomId)) {
        res.status(400).json({ error: 'Identificador da sala inválido.' });
        return;
      }

      if (!LIVEKIT_ALLOWED_ROLES.has(requestedRole)) {
        res.status(400).json({ error: 'Função de participante inválida.' });
        return;
      }

      const authHeader = String(req.headers.authorization || '');
      const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const verifiedUser = bearerToken ? await verifyFirebaseIdToken(bearerToken) : null;

      const wantsPublish =
        requestedRole === 'p1' || requestedRole === 'p2' || requestedRole === 'admin';
      if (wantsPublish && !verifiedUser) {
        res.status(401).json({
          error: 'Autenticação necessária para transmitir vídeo ou áudio nesta sala.'
        });
        return;
      }

      if (requestedRole === 'admin' && verifiedUser?.email !== ADMIN_EMAIL) {
        res.status(403).json({
          error: 'Apenas o administrador pode transmitir com a função admin.'
        });
        return;
      }

      const sessionSuffix = crypto.randomBytes(4).toString('hex');
      const safeUid = (verifiedUser?.uid || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
      const identity = safeUid
        ? `${requestedRole}_${safeUid}_${sessionSuffix}`
        : `spectator_${crypto.randomBytes(8).toString('hex')}`;

      const rawName = typeof body.participantName === 'string' ? body.participantName : '';
      const participantName =
        rawName.replace(/[\r\n\t<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 64) ||
        verifiedUser?.displayName ||
        (requestedRole === 'spectator' ? 'Visitante' : requestedRole.toUpperCase());

      const canPublish = wantsPublish && Boolean(verifiedUser);

      const tokenGenerator = new AccessToken(cfg.apiKey, cfg.apiSecret, {
        identity,
        name: participantName,
        ttl: '2h',
        metadata: JSON.stringify({ role: requestedRole })
      });

      tokenGenerator.addGrant({
        room: roomId,
        roomJoin: true,
        canPublish,
        canSubscribe: true,
        canPublishData: false
      });

      const token = await tokenGenerator.toJwt();

      res.json({
        configured: true,
        token,
        url: cfg.url,
        identity,
        canPublish
      });
    } catch (err) {
      console.error('Erro ao gerar token LiveKit:', err);
      res.status(500).json({
        error: 'Não foi possível gerar o token de conexão da transmissão.'
      });
    }
  });

  // Official Light Dark Spotify Artist Tracks Proxy
  app.get('/api/spotify-tracks', async (_req, res) => {
    try {
      const upstream = await fetch(
        'https://open.spotify.com/embed/artist/07k0ysslV4dERl0GGaFaji?utm_source=generator&theme=0',
        {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36'
          }
        }
      );
      if (!upstream.ok) {
        res.status(upstream.status).json({ tracks: [] });
        return;
      }
      const html = await upstream.text();
      const match = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
      if (!match) {
        res.json({ tracks: [] });
        return;
      }
      const parsed = JSON.parse(match[1]);
      const rawList = parsed?.props?.pageProps?.state?.data?.entity?.trackList || [];
      const tracks = rawList
        .filter((t: any) => t && t.title && t.audioPreview?.url)
        .map((t: any) => ({
          uri: t.uri || '',
          title: String(t.title).replace(/\s*-\s*Toca do Salazar$/i, '').trim(),
          fullTitle: String(t.title),
          subtitle: t.subtitle || 'Salazar Dias',
          audioUrl: t.audioPreview.url
        }));
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.json({ tracks });
    } catch {
      res.json({ tracks: [] });
    }
  });

  // Card Image Proxy for Canvas / Deck export (strict host allowlist, DNS check, MIME & size limits)
  app.get('/api/image-proxy', async (req, res) => {
    const rawUrl = String(req.query.url || '').trim();
    if (!rawUrl || rawUrl.length > 2048) {
      res.status(400).send('Invalid URL');
      return;
    }

    try {
      let currentUrl = await validateSafePublicHttpsUrl(rawUrl, true);
      if (!currentUrl) {
        res.status(403).send('Image host not permitted');
        return;
      }

      let upstream: globalThis.Response | null = null;
      for (let hop = 0; hop < 3; hop++) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10000);
        try {
          upstream = await fetch(currentUrl.toString(), {
            headers: {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
              'Accept': 'image/avif,image/webp,image/apng,image/png,image/jpeg,image/gif,*/*;q=0.5'
            },
            referrerPolicy: 'no-referrer',
            redirect: 'manual',
            signal: controller.signal
          });
        } finally {
          clearTimeout(timeout);
        }

        if (upstream.status >= 300 && upstream.status < 400) {
          const location = upstream.headers.get('location');
          if (!location) {
            res.status(400).send('Invalid redirect');
            return;
          }
          const nextUrlStr = new URL(location, currentUrl).toString();
          const validatedNext = await validateSafePublicHttpsUrl(nextUrlStr, true);
          if (!validatedNext) {
            res.status(403).send('Redirect target not permitted');
            return;
          }
          currentUrl = validatedNext;
          upstream = null;
          continue;
        }
        break;
      }

      if (!upstream || !upstream.ok) {
        res.status(upstream?.status || 502).send('Failed to fetch upstream image');
        return;
      }

      const contentType = (upstream.headers.get('content-type') || '').toLowerCase().split(';')[0].trim();
      const allowedMimeTypes = new Set([
        'image/png',
        'image/jpeg',
        'image/jpg',
        'image/webp',
        'image/gif',
        'image/avif'
      ]);
      if (!allowedMimeTypes.has(contentType)) {
        res.status(415).send('Unsupported media type');
        return;
      }

      const declaredLength = Number(upstream.headers.get('content-length') || '0');
      if (declaredLength > MAX_PROXY_IMAGE_BYTES) {
        res.status(413).send('Image too large');
        return;
      }

      const arrayBuffer = await upstream.arrayBuffer();
      if (arrayBuffer.byteLength > MAX_PROXY_IMAGE_BYTES) {
        res.status(413).send('Image too large');
        return;
      }

      res.setHeader('Content-Type', contentType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(Buffer.from(arrayBuffer));
    } catch {
      res.status(500).send('Proxy error');
    }
  });

  // Safe WebM -> MP4 (H.264 + AAC) converter for the Blair Site Showcase Video Studio
  let activeVideoTranscodes = 0;
  const MAX_CONCURRENT_VIDEO_TRANSCODES = 2;
  const MAX_VIDEO_CONVERT_BYTES = 80 * 1024 * 1024; // 80 MB

  app.post(
    '/api/video/convert-mp4',
    express.raw({
      type: ['video/webm', 'application/octet-stream'],
      limit: MAX_VIDEO_CONVERT_BYTES
    }),
    async (req, res) => {
      const inputBuf = req.body;
      if (!Buffer.isBuffer(inputBuf) || inputBuf.length < 32 || inputBuf.length > MAX_VIDEO_CONVERT_BYTES) {
        res.status(400).json({ error: 'Arquivo de vídeo inválido ou acima do limite permitido.' });
        return;
      }

      // Verify WebM / Matroska EBML header signature (0x1A 0x45 0xDF 0xA3)
      const isEbml =
        inputBuf[0] === 0x1a &&
        inputBuf[1] === 0x45 &&
        inputBuf[2] === 0xdf &&
        inputBuf[3] === 0xa3;
      if (!isEbml) {
        res.status(415).json({ error: 'Formato de entrada não suportado. Envie um vídeo WebM válido.' });
        return;
      }

      if (activeVideoTranscodes >= MAX_CONCURRENT_VIDEO_TRANSCODES) {
        res.status(429).json({ error: 'Servidor ocupado convertendo outro vídeo. Tente novamente em instantes.' });
        return;
      }

      activeVideoTranscodes += 1;
      const jobId = crypto.randomUUID();
      const tmpDir = os.tmpdir();
      const inputPath = path.join(tmpDir, `ld-showcase-${jobId}.webm`);
      const outputPath = path.join(tmpDir, `ld-showcase-${jobId}.mp4`);

      try {
        await fs.promises.writeFile(inputPath, inputBuf);

        await new Promise<void>((resolve, reject) => {
          execFile(
            'ffmpeg',
            [
              '-y',
              '-i',
              inputPath,
              '-c:v',
              'libx264',
              '-preset',
              'veryfast',
              '-crf',
              '21',
              '-pix_fmt',
              'yuv420p',
              '-movflags',
              '+faststart',
              '-c:a',
              'aac',
              '-b:a',
              '160k',
              outputPath
            ],
            { timeout: 90_000, maxBuffer: 4 * 1024 * 1024 },
            (err) => {
              if (err) reject(err);
              else resolve();
            }
          );
        });

        const mp4Buf = await fs.promises.readFile(outputPath);
        res.setHeader('Content-Type', 'video/mp4');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Disposition', 'attachment; filename="light-dark-tcg-apresentacao.mp4"');
        res.setHeader('Cache-Control', 'no-store');
        res.send(mp4Buf);
      } catch (err) {
        console.error('Erro na conversão WebM -> MP4:', err);
        res.status(500).json({ error: 'Falha ao converter vídeo para MP4.' });
      } finally {
        activeVideoTranscodes = Math.max(0, activeVideoTranscodes - 1);
        await Promise.allSettled([
          fs.promises.unlink(inputPath),
          fs.promises.unlink(outputPath)
        ]);
      }
    }
  );

  // CEP Lookup Proxy with ViaCEP + BrasilAPI fallback
  app.get('/api/cep/:cep', async (req, res) => {
    const cleanCep = String(req.params.cep || '').replace(/\D/g, '');
    if (cleanCep.length !== 8) {
      res.status(400).json({ error: 'CEP inválido. Digite 8 números.' });
      return;
    }

    try {
      const viaRes = await fetch(`https://viacep.com.br/ws/${cleanCep}/json/`);
      if (viaRes.ok) {
        const data: any = await viaRes.json();
        if (!data.erro) {
          res.json({
            cep: data.cep || cleanCep,
            street: data.logradouro || '',
            neighborhood: data.bairro || '',
            city: data.localidade || '',
            state: data.uf || ''
          });
          return;
        }
      }
    } catch {
      // Fallback to BrasilAPI below
    }

    try {
      const brRes = await fetch(`https://brasilapi.com.br/api/cep/v1/${cleanCep}`);
      if (brRes.ok) {
        const data: any = await brRes.json();
        res.json({
          cep: data.cep || cleanCep,
          street: data.street || '',
          neighborhood: data.neighborhood || '',
          city: data.city || '',
          state: data.state || ''
        });
        return;
      }
    } catch {
      // Both failed
    }

    res.status(404).json({ error: 'CEP não encontrado.' });
  });

  // 1. Create Transparent PIX Payment via Mercado Pago API
  app.post('/api/mercadopago/pix', async (req, res) => {
    const accessToken = getMpAccessToken();
    if (!accessToken) {
      res.status(500).json({ error: 'Credenciais do Mercado Pago não configuradas no servidor.' });
      return;
    }

    try {
      const {
        orderId,
        amount,
        description,
        payerEmail,
        payerName,
        payerCpf
      } = req.body || {};

      const numericAmount = Number(Number(amount).toFixed(2));
      if (!Number.isFinite(numericAmount) || numericAmount <= 0 || numericAmount > 50000) {
        res.status(400).json({ error: 'Valor do pedido inválido para geração do PIX.' });
        return;
      }

      const cleanOrderId = String(orderId || '').trim();
      if (cleanOrderId && !/^[A-Za-z0-9_-]{3,40}$/.test(cleanOrderId)) {
        res.status(400).json({ error: 'Identificador de pedido inválido.' });
        return;
      }

      const cleanCpf = String(payerCpf || '').replace(/\D/g, '');
      const nameParts = String(payerName || 'Cliente Light Dark').trim().slice(0, 120).split(/\s+/);
      const firstName = nameParts[0] || 'Cliente';
      const lastName = nameParts.length > 1 ? nameParts.slice(1).join(' ') : 'TCG';
      const email = String(payerEmail || '').trim().slice(0, 160) || 'comprador@lightdark.com.br';

      const payload: any = {
        transaction_amount: numericAmount,
        description: String(description || `Pedido #${cleanOrderId || 'LD'} - Light Dark TCG`).slice(0, 250),
        payment_method_id: 'pix',
        external_reference: cleanOrderId || `LD-${Date.now()}`,
        payer: {
          email,
          first_name: firstName,
          last_name: lastName,
          ...(cleanCpf.length === 11
            ? {
                identification: {
                  type: 'CPF',
                  number: cleanCpf
                }
              }
            : {})
        }
      };

      const idempotencyKey = `pix_${cleanOrderId || 'order'}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

      const mpResponse = await fetch('https://api.mercadopago.com/v1/payments', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
          'X-Idempotency-Key': idempotencyKey
        },
        body: JSON.stringify(payload)
      });

      const mpData: any = await mpResponse.json();

      if (!mpResponse.ok) {
        const detail =
          mpData?.cause?.[0]?.description ||
          mpData?.message ||
          'Não foi possível gerar o QR Code PIX no Mercado Pago.';
        res.status(mpResponse.status).json({ error: detail });
        return;
      }

      const txData = mpData?.point_of_interaction?.transaction_data || {};

      res.json({
        paymentId: String(mpData.id),
        status: mpData.status || 'pending',
        statusDetail: mpData.status_detail || '',
        qrCode: txData.qr_code || '',
        qrCodeBase64: txData.qr_code_base64 || '',
        ticketUrl: txData.ticket_url || '',
        expiresAt: mpData.date_of_expiration || null
      });
    } catch (err: any) {
      console.error('Erro ao criar pagamento PIX Mercado Pago:', err);
      res.status(500).json({
        error: 'Erro interno ao comunicar com o Mercado Pago.'
      });
    }
  });

  // 2. Create Checkout Pro Preference (Credit Card up to 12x, PIX, Boleto, Saldo MP)
  app.post('/api/mercadopago/preference', async (req, res) => {
    const accessToken = getMpAccessToken();
    if (!accessToken) {
      res.status(500).json({ error: 'Credenciais do Mercado Pago não configuradas no servidor.' });
      return;
    }

    try {
      const {
        orderId,
        items,
        shippingCost,
        discountAmount,
        payer,
        originUrl
      } = req.body || {};

      if (!Array.isArray(items) || items.length === 0 || items.length > 100) {
        res.status(400).json({ error: 'O carrinho é inválido ou excede o limite de itens.' });
        return;
      }

      const cleanOrderId = String(orderId || '').trim();
      if (cleanOrderId && !/^[A-Za-z0-9_-]{3,40}$/.test(cleanOrderId)) {
        res.status(400).json({ error: 'Identificador de pedido inválido.' });
        return;
      }

      const subtotal = items.reduce(
        (acc: number, it: any) =>
          acc + Math.max(0, Number(it.unitPrice) || 0) * Math.max(1, Math.min(99, Number(it.quantity) || 1)),
        0
      );
      if (!Number.isFinite(subtotal) || subtotal <= 0 || subtotal > 50000) {
        res.status(400).json({ error: 'Valor total do carrinho inválido.' });
        return;
      }

      const numericDiscount = Math.max(0, Math.min(subtotal, Number(discountAmount) || 0));
      const discountRatio = numericDiscount > 0 ? Math.max(0, 1 - numericDiscount / subtotal) : 1;

      const mpItems = items.map((item: any, idx: number) => ({
        id: String(item.id || `item-${idx + 1}`).slice(0, 80),
        title: String(item.title || 'Produto Light Dark TCG').slice(0, 250),
        description: String(item.variationName ? `${item.title} - ${item.variationName}` : item.title).slice(0, 250),
        picture_url: typeof item.imageUrl === 'string' && item.imageUrl.startsWith('https://') ? item.imageUrl.slice(0, 500) : undefined,
        category_id: 'games',
        quantity: Math.max(1, Math.min(99, Number(item.quantity) || 1)),
        currency_id: 'BRL',
        unit_price: Number(Math.max(0.5, Number(item.unitPrice) * discountRatio).toFixed(2))
      }));

      const numericShipping = Number(Math.max(0, Math.min(5000, Number(shippingCost || 0))).toFixed(2));
      if (numericShipping > 0) {
        mpItems.push({
          id: 'frete-envio',
          title: `Frete e Envio (${String(payer?.shippingMethodName || 'Correios').slice(0, 80)})`,
          description: 'Custo de envio do pedido',
          picture_url: undefined,
          category_id: 'shipping',
          quantity: 1,
          currency_id: 'BRL',
          unit_price: numericShipping
        });
      }

      const baseUrl = sanitizeCheckoutOriginUrl(originUrl);
      const cleanCpf = String(payer?.cpf || '').replace(/\D/g, '');
      const cleanCep = String(payer?.cep || '').replace(/\D/g, '');
      const nameParts = String(payer?.name || 'Cliente Light Dark').trim().slice(0, 120).split(/\s+/);
      const firstName = nameParts[0] || 'Cliente';
      const lastName = nameParts.length > 1 ? nameParts.slice(1).join(' ') : 'TCG';

      const preferencePayload: any = {
        items: mpItems,
        external_reference: cleanOrderId || `LD-${Date.now()}`,
        statement_descriptor: 'LIGHTDARKTCG',
        payer: {
          name: firstName,
          surname: lastName,
          email: String(payer?.email || 'comprador@lightdark.com.br').trim().slice(0, 160),
          ...(cleanCpf.length === 11
            ? {
                identification: {
                  type: 'CPF',
                  number: cleanCpf
                }
              }
            : {}),
          ...(cleanCep.length === 8
            ? {
                address: {
                  zip_code: cleanCep,
                  street_name: String(payer?.street || '').slice(0, 160),
                  street_number: Number(String(payer?.number || '0').replace(/\D/g, '')) || 0
                }
              }
            : {})
        },
        back_urls: {
          success: `${baseUrl}/?mp_order=${encodeURIComponent(cleanOrderId)}&mp_status=approved`,
          failure: `${baseUrl}/?mp_order=${encodeURIComponent(cleanOrderId)}&mp_status=failure`,
          pending: `${baseUrl}/?mp_order=${encodeURIComponent(cleanOrderId)}&mp_status=pending`
        },
        auto_return: 'approved'
      };

      const mpResponse = await fetch('https://api.mercadopago.com/checkout/preferences', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(preferencePayload)
      });

      const mpData: any = await mpResponse.json();

      if (!mpResponse.ok) {
        const detail =
          mpData?.cause?.[0]?.description ||
          mpData?.message ||
          'Erro ao gerar link de Checkout no Mercado Pago.';
        res.status(mpResponse.status).json({ error: detail });
        return;
      }

      res.json({
        preferenceId: String(mpData.id),
        initPoint: mpData.init_point,
        sandboxInitPoint: mpData.sandbox_init_point
      });
    } catch (err: any) {
      console.error('Erro ao criar preferência Mercado Pago:', err);
      res.status(500).json({
        error: 'Erro interno ao criar preferência no Mercado Pago.'
      });
    }
  });

  // 3. Check Payment Status by Payment ID
  app.get('/api/mercadopago/payment/:paymentId', async (req, res) => {
    const accessToken = getMpAccessToken();
    if (!accessToken) {
      res.status(500).json({ error: 'Credenciais não configuradas.' });
      return;
    }

    try {
      const paymentId = String(req.params.paymentId || '').replace(/\D/g, '');
      if (!paymentId) {
        res.status(400).json({ error: 'ID de pagamento inválido.' });
        return;
      }

      const mpResponse = await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}`, {
        headers: {
          'Authorization': `Bearer ${accessToken}`
        }
      });

      const mpData: any = await mpResponse.json();
      if (!mpResponse.ok) {
        res.status(mpResponse.status).json({ error: mpData?.message || 'Pagamento não encontrado.' });
        return;
      }

      res.json({
        paymentId: String(mpData.id),
        status: mpData.status,
        statusDetail: mpData.status_detail,
        externalReference: mpData.external_reference,
        transactionAmount: mpData.transaction_amount,
        paymentMethodId: mpData.payment_method_id,
        paymentTypeId: mpData.payment_type_id,
        dateApproved: mpData.date_approved
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Erro ao consultar pagamento.' });
    }
  });

  // 4. Search Payment Status by Order ID (external_reference)
  app.get('/api/mercadopago/order/:orderId', async (req, res) => {
    const accessToken = getMpAccessToken();
    if (!accessToken) {
      res.status(500).json({ error: 'Credenciais não configuradas.' });
      return;
    }

    try {
      const orderId = String(req.params.orderId || '').trim();
      if (!orderId) {
        res.status(400).json({ error: 'ID do pedido inválido.' });
        return;
      }

      const url = `https://api.mercadopago.com/v1/payments/search?external_reference=${encodeURIComponent(orderId)}&sort=date_created&criteria=desc`;
      const mpResponse = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${accessToken}`
        }
      });

      const mpData: any = await mpResponse.json();
      if (!mpResponse.ok) {
        res.status(mpResponse.status).json({ error: mpData?.message || 'Erro na busca de pagamentos.' });
        return;
      }

      const results = Array.isArray(mpData.results) ? mpData.results : [];
      const approvedPayment = results.find((p: any) => p.status === 'approved');
      const latestPayment = approvedPayment || results[0] || null;

      if (!latestPayment) {
        res.json({ found: false, status: 'pending' });
        return;
      }

      res.json({
        found: true,
        paymentId: String(latestPayment.id),
        status: latestPayment.status,
        statusDetail: latestPayment.status_detail,
        transactionAmount: latestPayment.transaction_amount,
        paymentMethodId: latestPayment.payment_method_id,
        dateApproved: latestPayment.date_approved
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Erro ao consultar pedido no Mercado Pago.' });
    }
  });

  // 5. Self-Hosted Direct WhatsApp Connection (Admin-Only Authenticated Endpoints)
  app.get('/api/whatsapp/status', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    if (!(await verifyFirebaseAdminRequest(req))) {
      res.status(403).json({ error: 'Acesso restrito ao administrador.' });
      return;
    }
    res.json(getWhatsAppBotStatus());
  });

  app.post('/api/whatsapp/connect', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    if (!(await verifyFirebaseAdminRequest(req))) {
      res.status(403).json({ error: 'Acesso restrito ao administrador.' });
      return;
    }
    try {
      const { usePairingCode, phoneNumber, forceReset } = req.body || {};
      const cleanPhone = String(phoneNumber || DEFAULT_STORE_WHATSAPP_PHONE).replace(/\D/g, '');
      await startWhatsAppBot({
        usePairingCode: Boolean(usePairingCode),
        phoneNumber: cleanPhone || DEFAULT_STORE_WHATSAPP_PHONE,
        forceReset: Boolean(forceReset)
      });

      // Wait up to 8 seconds (32 * 250ms) for QR code or pairing code to become ready
      for (let i = 0; i < 32; i++) {
        const current = getWhatsAppBotStatus();
        if (current.status === 'connected' || current.qrDataUrl || current.pairingCode || current.lastError) {
          break;
        }
        await new Promise((r) => setTimeout(r, 250));
      }

      res.json(getWhatsAppBotStatus());
    } catch {
      res.status(500).json({ error: 'Erro ao iniciar conexão WhatsApp.' });
    }
  });

  app.post('/api/whatsapp/disconnect', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    if (!(await verifyFirebaseAdminRequest(req))) {
      res.status(403).json({ error: 'Acesso restrito ao administrador.' });
      return;
    }
    await disconnectWhatsAppBot(true);
    res.json(getWhatsAppBotStatus());
  });

  // 6. Automatic WhatsApp Notification on New Order / Approved Payment
  // Security: target phone, CallMeBot key, and Webhook URL are strictly server-controlled (never accepted from client body).
  app.post('/api/whatsapp/notify-order', async (req, res) => {
    try {
      const clientIp = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown')
        .split(',')[0]
        .trim();
      if (!checkNotifyRateLimit(clientIp)) {
        res.status(429).json({ error: 'Muitas solicitações. Aguarde alguns minutos.' });
        return;
      }

      const { order, eventType } = req.body || {};
      if (!order || !order.id) {
        res.status(400).json({ error: 'Dados do pedido ausentes.' });
        return;
      }

      const orderIdStr = String(order.id).trim();
      const isAdminCaller = await verifyFirebaseAdminRequest(req);
      if (orderIdStr === 'TESTE-001') {
        if (!isAdminCaller) {
          res.status(403).json({ error: 'Apenas o administrador pode disparar alertas de teste.' });
          return;
        }
      } else if (!/^LD-\d{8}-[A-Za-z0-9]{4,12}$/.test(orderIdStr)) {
        res.status(400).json({ error: 'Código do pedido inválido.' });
        return;
      }

      const numericTotal = Number(order.totalAmount || 0);
      if (!Number.isFinite(numericTotal) || numericTotal <= 0 || numericTotal > 50000) {
        res.status(400).json({ error: 'Valor do pedido inválido.' });
        return;
      }

      const safeItems = Array.isArray(order.items) ? order.items.slice(0, 50) : [];
      const itemsText = safeItems
        .map((it: any) => `• ${Math.max(1, Math.min(99, Number(it.quantity) || 1))}x ${String(it.title || '').slice(0, 120)}${it.variationName ? ` (${String(it.variationName).slice(0, 80)})` : ''}`)
        .join('\n');

      const addr = order.shippingAddress || {};
      const header =
        eventType === 'payment_approved'
          ? `✅ *PAGAMENTO APROVADO - LIGHT DARK TCG*`
          : `🛒 *NOVO PEDIDO GERADO - LIGHT DARK TCG*`;

      const bonusesText =
        Array.isArray(order.unlockedBonusesSummary) && order.unlockedBonusesSummary.length > 0
          ? order.unlockedBonusesSummary.slice(0, 20).map((b: string) => `• ${String(b).slice(0, 140)}`).join('\n')
          : '';

      const message = [
        header,
        `📦 *Pedido:* #${orderIdStr}`,
        `👤 *Cliente:* ${String(order.customerName || '').slice(0, 120)} (Tel: ${String(order.customerPhone || '').slice(0, 30)})`,
        `💰 *Total:* R$ ${numericTotal.toFixed(2).replace('.', ',')} (${order.paymentMethod === 'pix' ? 'PIX' : 'Cartão/MP'})`,
        `🚚 *Frete:* ${String(order.shippingMethodName || 'Correios').slice(0, 80)}`,
        `📍 *Destino:* ${String(addr.street || '').slice(0, 120)}, ${String(addr.number || '').slice(0, 20)} - ${String(addr.city || '').slice(0, 80)}/${String(addr.state || '').slice(0, 10)} (CEP: ${String(addr.cep || '').slice(0, 15)})`,
        itemsText ? `\n🃏 *Itens:*\n${itemsText}` : '',
        bonusesText ? `\n🎁 *Bônus Liberados:*\n${bonusesText}` : ''
      ]
        .filter(Boolean)
        .join('\n');

      const results: Record<string, any> = {};

      // Strictly read destination and secrets from server environment variables
      const targetPhone = String(
        process.env.WHATSAPP_NOTIFY_PHONE || env.WHATSAPP_NOTIFY_PHONE || DEFAULT_STORE_WHATSAPP_PHONE
      ).replace(/\D/g, '');
      const targetApiKey = String(process.env.CALLMEBOT_API_KEY || env.CALLMEBOT_API_KEY || '').trim();
      const targetWebhook = String(process.env.WHATSAPP_WEBHOOK_URL || env.WHATSAPP_WEBHOOK_URL || '').trim();

      const fullPhone = targetPhone.startsWith('55') ? targetPhone : `55${targetPhone}`;

      // 1st Priority: Built-in Direct WhatsApp Bot (Baileys)
      const botStatus = getWhatsAppBotStatus();
      if (botStatus.status === 'connected') {
        const directRes = await sendDirectWhatsAppMessage(fullPhone, message);
        results.directBot = directRes;
      }

      // 2nd Priority: CallMeBot (if configured on server env)
      if (targetPhone && targetApiKey) {
        const callUrl = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(fullPhone)}&text=${encodeURIComponent(message)}&apikey=${encodeURIComponent(targetApiKey)}`;
        const cbRes = await fetch(callUrl);
        const cbBody = await cbRes.text().catch(() => '');
        const isSuccess =
          cbRes.ok &&
          !cbBody.toLowerCase().includes('apikey is invalid') &&
          !cbBody.toLowerCase().includes('error');
        results.callmebot = {
          ok: isSuccess,
          status: cbRes.status,
          detail: cbBody.replace(/<[^>]*>?/gm, ' ').replace(/\s+/g, ' ').trim().slice(0, 220)
        };
      }

      // 3rd Priority: Custom Webhook (if configured on server env and validated as safe public HTTPS URL)
      if (targetWebhook) {
        const safeWebhook = await validateSafePublicHttpsUrl(targetWebhook, false);
        if (safeWebhook) {
          const whRes = await fetch(safeWebhook.toString(), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              eventType: eventType === 'payment_approved' ? 'payment_approved' : 'new_order',
              message,
              text: message,
              content: message,
              phone: fullPhone,
              orderId: orderIdStr,
              totalAmount: numericTotal
            })
          });
          results.webhook = { ok: whRes.ok, status: whRes.status };
        }
      }

      const delivered = Boolean(results.directBot?.ok || results.callmebot?.ok || results.webhook?.ok);
      if (isAdminCaller) {
        res.json({
          sent: delivered,
          botConnected: botStatus.status === 'connected',
          needsSetup: botStatus.status !== 'connected' && !targetApiKey && !targetWebhook,
          results
        });
      } else {
        res.json({ sent: delivered });
      }
    } catch (err: any) {
      console.error('Erro ao disparar notificação WhatsApp:', err);
      res.status(500).json({ error: 'Erro ao enviar notificação WhatsApp.' });
    }
  });

  // Vite middleware in development or static dist in production
  const distPath = path.join(__dirname, 'dist');
  if (process.env.NODE_ENV === 'production' && fs.existsSync(distPath)) {
    app.use(
      express.static(distPath, {
        maxAge: '365d',
        immutable: true,
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath).toLowerCase();
          if (
            filePath.endsWith('.html') ||
            base.startsWith('favicon') ||
            base === 'apple-touch-icon.png' ||
            base === 'site.webmanifest' ||
            base.startsWith('og-')
          ) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        }
      })
    );
    app.get('*all', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
