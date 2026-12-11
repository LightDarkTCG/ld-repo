export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Método não permitido. Use POST.' });
    return;
  }

  const accessToken = (process.env.MERCADOPAGO_ACCESS_TOKEN || '').trim();
  if (!accessToken) {
    res.status(500).json({
      error:
        'Credenciais do Mercado Pago (MERCADOPAGO_ACCESS_TOKEN) não configuradas nas variáveis de ambiente da hospedagem (Vercel).'
    });
    return;
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const {
      orderId,
      items,
      shippingCost,
      discountAmount,
      payer,
      originUrl
    } = body;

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
      description: String(
        item.variationName ? `${item.title} - ${item.variationName}` : item.title
      ).slice(0, 250),
      picture_url:
        typeof item.imageUrl === 'string' && item.imageUrl.startsWith('https://')
          ? item.imageUrl.slice(0, 500)
          : undefined,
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

    let baseUrl = 'https://lightdark.com.br';
    try {
      const parsedOrigin = new URL(String(originUrl || '').trim());
      if (parsedOrigin.protocol === 'https:' && parsedOrigin.hostname) {
        baseUrl = `${parsedOrigin.protocol}//${parsedOrigin.host}`;
      } else if (
        parsedOrigin.protocol === 'http:' &&
        (parsedOrigin.hostname === 'localhost' || parsedOrigin.hostname === '127.0.0.1')
      ) {
        baseUrl = `${parsedOrigin.protocol}//${parsedOrigin.host}`;
      }
    } catch {
      // keep default
    }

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
        Authorization: `Bearer ${accessToken}`,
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

    res.status(200).json({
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
}
