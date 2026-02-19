export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,POST');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.status(200).end();

  const SECRET_KEY = process.env.ABACASH_SECRET;
  if (!SECRET_KEY) return res.status(500).json({ error: "Chave não configurada" });

  try {
    const { action } = req.body || {};

    // ID fixo do produto
    const PRODUTO_ID = "c66tx13c0";

    if (action === 'create' || !action) {
      const { amount, buyerName } = req.body || {};

      // DEBUG: validações básicas
      if (amount === undefined || amount === null) {
        return res.status(400).json({ error: "amount ausente" });
      }

      // ENVIAR COMO STRING COM 2 CASAS (evita float do JS)
      const amountStr = Number(amount).toFixed(2);

      const bodyCreate = {
        action: "create",
        product_id: PRODUTO_ID,
        amount: amountStr,
        customer: { name: buyerName || "Cliente" },
        // opcional mas ajuda MUITO a rastrear:
        external_reference: `site_${Date.now()}`
      };

      const response = await fetch("https://app.abacash.com/api/payment.php", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${SECRET_KEY}`
        },
        body: JSON.stringify(bodyCreate)
      });

      const json = await response.json().catch(() => ({}));

      // LOG PRA VOCÊ VER NO LOG DA VERCEL
      console.log("ABACASH CREATE status:", response.status);
      console.log("ABACASH CREATE body:", JSON.stringify(json));

      // Se a Abacash respondeu erro HTTP, devolve o erro pra você ver no front
      if (!response.ok) {
        return res.status(response.status).json({
          error: "Abacash retornou erro",
          detail: json
        });
      }

      const data = json.data || json || {};
      const code = data.qr_code || data.pix_code || data.qr_code_text || json.qr_code;
      const img  = data.qr_image_url || data.qrcode_image || data.qrCodeUrl || json.qr_image_url;
      const pid  = data.payment_id || data.id || json.payment_id;

      if (!code || !pid) {
        return res.status(400).json({
          error: "Resposta da Abacash sem qr_code/payment_id",
          detail: json
        });
      }

      return res.status(200).json({
        qr_code_text: code,
        qrCodeUrl: img || null,
        payment_id: pid,
        debug: {
          product_id_used: PRODUTO_ID,
          amount_sent: amountStr
        }
      });
    }

    if (action === 'check_status') {
      const { payment_id, qtde_numeros } = req.body || {};
      if (!payment_id) return res.status(400).json({ error: "payment_id ausente" });

      const response = await fetch("https://app.abacash.com/api/payment.php", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${SECRET_KEY}`
        },
        body: JSON.stringify({ action: "check_status", payment_id })
      });

      const json = await response.json().catch(() => ({}));

      console.log("ABACASH CHECK status:", response.status);
      console.log("ABACASH CHECK body:", JSON.stringify(json));

      if (!response.ok) {
        return res.status(response.status).json({ error: "Erro no check_status", detail: json });
      }

      const status = json.data?.status || json.status;

      if (status === 'approved' || status === 'paid') {
        const total = parseInt(qtde_numeros) || 1;
        const numeros = new Set();
        const maxTentativas = total * 3;
        let tentativas = 0;

        while (numeros.size < total && tentativas < maxTentativas) {
          const num = Math.floor(Math.random() * 1000000).toString().padStart(6, '0');
          numeros.add(num);
          tentativas++;
        }

        return res.status(200).json({ status: 'approved', numeros: Array.from(numeros) });
      }

      return res.status(200).json({ status: 'pending', raw_status: status });
    }

    return res.status(400).json({ error: "action inválida" });

  } catch (error) {
    console.error("Erro Backend:", error);
    return res.status(500).json({ error: "Justino_k1ng", msg: error.message });
  }
}
