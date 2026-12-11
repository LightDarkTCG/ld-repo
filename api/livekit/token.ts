import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { AccessToken } from 'livekit-server-sdk';

type DuelStreamRole = 'p1' | 'p2' | 'admin' | 'spectator';

const ALLOWED_ROLES = new Set<DuelStreamRole>(['p1', 'p2', 'admin', 'spectator']);
const ROOM_ID_PATTERN = /^[a-zA-Z0-9_-]{3,120}$/;

function normalizeLiveKitUrl(raw: string): string {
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
}

function getFirebaseWebApiKey(): string {
  const fromEnv = (process.env.FIREBASE_WEB_API_KEY || '').trim();
  if (fromEnv) return fromEnv;
  try {
    const cfgPath = path.join(process.cwd(), 'firebase-applet-config.json');
    const raw = fs.readFileSync(cfgPath, 'utf8');
    const parsed = JSON.parse(raw);
    return typeof parsed?.apiKey === 'string' ? parsed.apiKey.trim() : '';
  } catch {
    return '';
  }
}

async function verifyFirebaseIdToken(
  idToken: string
): Promise<{ uid: string; email?: string; displayName?: string } | null> {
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
}

function sanitizeDisplayName(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[\r\n\t<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 64);
  return cleaned || fallback;
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');

  const livekitUrl = normalizeLiveKitUrl(process.env.LIVEKIT_URL || '');
  const apiKey = (process.env.LIVEKIT_API_KEY || '').trim();
  const apiSecret = (process.env.LIVEKIT_API_SECRET || '').trim();
  const configured = Boolean(livekitUrl && apiKey && apiSecret);

  if (req.method === 'GET') {
    res.status(200).json({ configured });
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Método não permitido. Use POST.' });
    return;
  }

  if (!configured) {
    res.status(200).json({ configured: false });
    return;
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const roomId = typeof body.roomId === 'string' ? body.roomId.trim() : '';
    const requestedRole = typeof body.role === 'string' ? body.role.trim().toLowerCase() : 'spectator';

    if (!ROOM_ID_PATTERN.test(roomId)) {
      res.status(400).json({ error: 'Identificador da sala inválido.' });
      return;
    }

    if (!ALLOWED_ROLES.has(requestedRole as DuelStreamRole)) {
      res.status(400).json({ error: 'Função de participante inválida.' });
      return;
    }

    const role = requestedRole as DuelStreamRole;
    const authHeader = String(req.headers?.authorization || req.headers?.Authorization || '');
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const verifiedUser = bearerToken ? await verifyFirebaseIdToken(bearerToken) : null;

    const wantsPublish = role === 'p1' || role === 'p2' || role === 'admin';
    if (wantsPublish && !verifiedUser) {
      res.status(401).json({
        error: 'Autenticação necessária para transmitir vídeo ou áudio nesta sala.'
      });
      return;
    }

    if (role === 'admin' && verifiedUser?.email !== 'viniciuspdiasuzumaki@gmail.com') {
      res.status(403).json({
        error: 'Apenas o administrador pode transmitir com a função admin.'
      });
      return;
    }

    const sessionSuffix = crypto.randomBytes(4).toString('hex');
    const safeUid = (verifiedUser?.uid || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
    const identity = safeUid
      ? `${role}_${safeUid}_${sessionSuffix}`
      : `spectator_${crypto.randomBytes(8).toString('hex')}`;

    const participantName = sanitizeDisplayName(
      body.participantName,
      verifiedUser?.displayName || (role === 'spectator' ? 'Visitante' : role.toUpperCase())
    );

    const canPublish = wantsPublish && Boolean(verifiedUser);

    const tokenGenerator = new AccessToken(apiKey, apiSecret, {
      identity,
      name: participantName,
      ttl: '2h',
      metadata: JSON.stringify({ role })
    });

    tokenGenerator.addGrant({
      room: roomId,
      roomJoin: true,
      canPublish,
      canSubscribe: true,
      canPublishData: false
    });

    const token = await tokenGenerator.toJwt();

    res.status(200).json({
      configured: true,
      token,
      url: livekitUrl,
      identity,
      canPublish
    });
  } catch (err: any) {
    console.error('Erro ao gerar token LiveKit:', err);
    res.status(500).json({
      error: 'Não foi possível gerar o token de conexão da transmissão.'
    });
  }
}
