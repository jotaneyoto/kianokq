export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,POST');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.status(200).end();
  
  const SECRET_KEY = process.env.ABACASH_SECRET;
  if (!SECRET_KEY) return res.status(500).json({ error: "Chave não configurada" });

  try {
    const { action } = req.body;

    // === 1. CRIAR O PIX (ESTRUTURA EXATA DO DONO) ===
    if (action === 'create' || !action) {
        const { amount, buyerName } = req.body;
        
        // Dados montados identico ao exemplo de Node.js que você enviou
        const payload = {
            action: "create",
            product_id: "8gq7gb5en", // Seu novo ID
            amount: parseFloat(amount), // Garante que é número (ex: 1.02)
            customer: {
                name: buyerName || "Cliente"
                // CPF e Email removidos conforme instrução do dono
            }
        };

        const response = await fetch("https://app.abacash.com/api/payment.php", {
            method: "POST",
            headers: { 
                "Content-Type": "application/json", 
                "Authorization": `Bearer ${SECRET_KEY}` 
            },
            body: JSON.stringify(payload)
        });

        const json = await response.json();

        // Mapeamento de retorno para o seu index.html não quebrar
        const data = json.data || json; 
        const code = data.qr_code || data.pix_code;
        const img = data.qr_image_url || data.qrcode_image;
        const pid = data.payment_id || data.id;

        if (code) {
            return res.status(200).json({
                qr_code_text: code,
                qrCodeUrl: img,
                payment_id: pid 
            });
        }
        return res.status(400).json({ error: "Erro no Gateway", detail: json });
    }

    // === 2. VERIFICAR STATUS ===
    if (action === 'check_status') {
        const { payment_id, qtde_numeros } = req.body;

        const response = await fetch("https://app.abacash.com/api/payment.php", {
            method: "POST",
            headers: { 
                "Content-Type": "application/json", 
                "Authorization": `Bearer ${SECRET_KEY}` 
            },
            body: JSON.stringify({ 
                action: "check_status", 
                payment_id: payment_id 
            })
        });

        const json = await response.json();
        const status = json.data?.status || json.status;

        if (status === 'approved' || status === 'paid') {
            const numeros = new Set();
            const total = parseInt(qtde_numeros) || 1;
            while(numeros.size < total) {
                const num = Math.floor(Math.random() * 1000000).toString().padStart(6, '0');
                numeros.add(num);
            }
            return res.status(200).json({ status: 'approved', numeros: Array.from(numeros) });
        }
        return res.status(200).json({ status: 'pending' });
    }

  } catch (error) {
    return res.status(500).json({ error: "Erro Interno", msg: error.message });
  }
}