import express from 'express';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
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

  // Card Image Proxy for Canvas / PDF generation (avoids Imgur Referer/CORS blocks)
  app.get('/api/image-proxy', async (req, res) => {
    const rawUrl = String(req.query.url || '').trim();
    if (!rawUrl || (!rawUrl.startsWith('http://') && !rawUrl.startsWith('https://'))) {
      res.status(400).send('Invalid URL');
      return;
    }

    try {
      const upstream = await fetch(rawUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
          'Accept': 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8'
        },
        referrerPolicy: 'no-referrer'
      });

      if (!upstream.ok) {
        res.status(upstream.status).send('Failed to fetch upstream image');
        return;
      }

      const contentType = upstream.headers.get('content-type') || 'image/png';
      const arrayBuffer = await upstream.arrayBuffer();
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.send(Buffer.from(arrayBuffer));
    } catch (err) {
      res.status(500).send('Proxy error');
    }
  });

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
      if (!numericAmount || numericAmount <= 0) {
        res.status(400).json({ error: 'Valor do pedido inválido para geração do PIX.' });
        return;
      }

      const cleanCpf = String(payerCpf || '').replace(/\D/g, '');
      const nameParts = String(payerName || 'Cliente Light Dark').trim().split(/\s+/);
      const firstName = nameParts[0] || 'Cliente';
      const lastName = nameParts.length > 1 ? nameParts.slice(1).join(' ') : 'TCG';
      const email = String(payerEmail || '').trim() || 'comprador@lightdark.com.br';

      const payload: any = {
        transaction_amount: numericAmount,
        description: String(description || `Pedido #${orderId} - Light Dark TCG`).slice(0, 250),
        payment_method_id: 'pix',
        external_reference: String(orderId || `LD-${Date.now()}`),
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

      const idempotencyKey = `pix_${orderId || 'order'}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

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
        res.status(mpResponse.status).json({
          error: detail,
          details: mpData
        });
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
        error: err.message || 'Erro interno ao comunicar com o Mercado Pago.'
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

      if (!Array.isArray(items) || items.length === 0) {
        res.status(400).json({ error: 'O carrinho está vazio.' });
        return;
      }

      const discountRatio = Number(discountAmount) > 0
        ? Math.max(0, 1 - Number(discountAmount) / items.reduce((acc: number, it: any) => acc + (Number(it.unitPrice) * Number(it.quantity || 1)), 0))
        : 1;

      const mpItems = items.map((item: any, idx: number) => ({
        id: String(item.id || `item-${idx + 1}`),
        title: String(item.title || 'Produto Light Dark TCG').slice(0, 250),
        description: String(item.variationName ? `${item.title} - ${item.variationName}` : item.title).slice(0, 250),
        picture_url: item.imageUrl || undefined,
        category_id: 'games',
        quantity: Math.max(1, Number(item.quantity) || 1),
        currency_id: 'BRL',
        unit_price: Number(Math.max(0.5, Number(item.unitPrice) * discountRatio).toFixed(2))
      }));

      const numericShipping = Number(Number(shippingCost || 0).toFixed(2));
      if (numericShipping > 0) {
        mpItems.push({
          id: 'frete-envio',
          title: `Frete e Envio (${payer?.shippingMethodName || 'Correios'})`,
          description: 'Custo de envio do pedido',
          picture_url: undefined,
          category_id: 'shipping',
          quantity: 1,
          currency_id: 'BRL',
          unit_price: numericShipping
        });
      }

      const baseUrl = String(originUrl || 'https://lightdark.com.br').replace(/\/+$/, '');
      const cleanCpf = String(payer?.cpf || '').replace(/\D/g, '');
      const cleanCep = String(payer?.cep || '').replace(/\D/g, '');
      const nameParts = String(payer?.name || 'Cliente Light Dark').trim().split(/\s+/);
      const firstName = nameParts[0] || 'Cliente';
      const lastName = nameParts.length > 1 ? nameParts.slice(1).join(' ') : 'TCG';

      const preferencePayload: any = {
        items: mpItems,
        external_reference: String(orderId || `LD-${Date.now()}`),
        statement_descriptor: 'LIGHTDARKTCG',
        payer: {
          name: firstName,
          surname: lastName,
          email: String(payer?.email || 'comprador@lightdark.com.br').trim(),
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
                  street_name: String(payer?.street || ''),
                  street_number: Number(String(payer?.number || '0').replace(/\D/g, '')) || 0
                }
              }
            : {})
        },
        back_urls: {
          success: `${baseUrl}/?mp_order=${encodeURIComponent(String(orderId || ''))}&mp_status=approved`,
          failure: `${baseUrl}/?mp_order=${encodeURIComponent(String(orderId || ''))}&mp_status=failure`,
          pending: `${baseUrl}/?mp_order=${encodeURIComponent(String(orderId || ''))}&mp_status=pending`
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
        res.status(mpResponse.status).json({
          error: detail,
          details: mpData
        });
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
        error: err.message || 'Erro interno ao criar preferência no Mercado Pago.'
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

  // 5. Self-Hosted Direct WhatsApp Connection (QR Code / Pairing Code)
  app.get('/api/whatsapp/status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.json(getWhatsAppBotStatus());
  });

  app.post('/api/whatsapp/connect', async (req, res) => {
    try {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      const { usePairingCode, phoneNumber, forceReset } = req.body || {};
      await startWhatsAppBot({
        usePairingCode: Boolean(usePairingCode),
        phoneNumber: String(phoneNumber || '5534992166735'),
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
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erro ao iniciar conexão WhatsApp.' });
    }
  });

  app.post('/api/whatsapp/disconnect', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    await disconnectWhatsAppBot(true);
    res.json(getWhatsAppBotStatus());
  });

  // 6. Automatic WhatsApp Notification on New Order / Approved Payment
  app.post('/api/whatsapp/notify-order', async (req, res) => {
    try {
      const {
        order,
        eventType,
        phone,
        callmebotApiKey,
        webhookUrl
      } = req.body || {};

      if (!order || !order.id) {
        res.status(400).json({ error: 'Dados do pedido ausentes.' });
        return;
      }

      const itemsText = Array.isArray(order.items)
        ? order.items
            .map((it: any) => `• ${it.quantity}x ${it.title}${it.variationName ? ` (${it.variationName})` : ''}`)
            .join('\n')
        : '';

      const addr = order.shippingAddress || {};
      const header =
        eventType === 'payment_approved'
          ? `✅ *PAGAMENTO APROVADO - LIGHT DARK TCG*`
          : `🛒 *NOVO PEDIDO GERADO - LIGHT DARK TCG*`;

      const bonusesText =
        Array.isArray(order.unlockedBonusesSummary) && order.unlockedBonusesSummary.length > 0
          ? order.unlockedBonusesSummary.map((b: string) => `• ${b}`).join('\n')
          : '';

      const message = [
        header,
        `📦 *Pedido:* #${order.id}`,
        `👤 *Cliente:* ${order.customerName || ''} (Tel: ${order.customerPhone || ''})`,
        `💰 *Total:* R$ ${Number(order.totalAmount || 0).toFixed(2).replace('.', ',')} (${order.paymentMethod === 'pix' ? 'PIX' : 'Cartão/MP'})`,
        `🚚 *Frete:* ${order.shippingMethodName || 'Correios'}`,
        `📍 *Destino:* ${addr.street || ''}, ${addr.number || ''} - ${addr.city || ''}/${addr.state || ''} (CEP: ${addr.cep || ''})`,
        itemsText ? `\n🃏 *Itens:*\n${itemsText}` : '',
        bonusesText ? `\n🎁 *Bônus Liberados:*\n${bonusesText}` : ''
      ]
        .filter(Boolean)
        .join('\n');

      const results: Record<string, any> = {};

      const targetPhone = String(
        phone || process.env.WHATSAPP_NOTIFY_PHONE || env.WHATSAPP_NOTIFY_PHONE || '5534992166735'
      ).replace(/\D/g, '');
      const targetApiKey = String(callmebotApiKey || process.env.CALLMEBOT_API_KEY || env.CALLMEBOT_API_KEY || '').trim();
      const targetWebhook = String(webhookUrl || process.env.WHATSAPP_WEBHOOK_URL || env.WHATSAPP_WEBHOOK_URL || '').trim();

      const fullPhone = targetPhone.startsWith('55') ? targetPhone : `55${targetPhone}`;

      // 1st Priority: Built-in Direct WhatsApp Bot (Baileys)
      const botStatus = getWhatsAppBotStatus();
      if (botStatus.status === 'connected') {
        const directRes = await sendDirectWhatsAppMessage(fullPhone, message);
        results.directBot = directRes;
      }

      // 2nd Priority: CallMeBot (if API Key configured)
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

      // 3rd Priority: Custom Webhook (if configured)
      if (targetWebhook) {
        const whRes = await fetch(targetWebhook, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            eventType: eventType || 'new_order',
            message,
            text: message,
            content: message,
            phone: fullPhone,
            order
          })
        });
        results.webhook = { ok: whRes.ok, status: whRes.status };
      }

      const delivered = Boolean(results.directBot?.ok || results.callmebot?.ok || results.webhook?.ok);
      res.json({
        sent: delivered,
        phone: fullPhone,
        botConnected: botStatus.status === 'connected',
        needsSetup: botStatus.status !== 'connected' && !targetApiKey && !targetWebhook,
        results,
        message
      });
    } catch (err: any) {
      console.error('Erro ao disparar notificação WhatsApp:', err);
      res.status(500).json({ error: err.message || 'Erro ao enviar notificação WhatsApp.' });
    }
  });

  // Vite middleware in development or static dist in production
  const distPath = path.join(__dirname, 'dist');
  if (process.env.NODE_ENV === 'production' && fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('*all', (_req, res) => {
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
