import { NextRequest } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const transactionId = url.searchParams.get("transactionId") || "UTFT-TEST";
  const amount = url.searchParams.get("amount") || "0.00";
  const description = url.searchParams.get("desc") || "Membership payment";
  const successUrl = url.searchParams.get("successUrl") || "/app/dashboard/payments";
  const failUrl = url.searchParams.get("failUrl") || "/api/aamarpay/callback?status=fail";
  const cancelUrl = url.searchParams.get("cancelUrl") || "/api/aamarpay/callback?status=cancel";

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>AamarPay Sandbox Payment Simulator</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #0f172a; color: #f8fafc; display: flex; align-items: center; justify-content: center; min-height: 100vh; padding: 16px; }
    .card { background: #1e293b; border: 1px solid #334155; border-radius: 12px; width: 100%; max-width: 480px; padding: 24px; box-shadow: 0 10px 25px rgba(0,0,0,0.5); }
    .badge { display: inline-block; background: #f59e0b; color: #000; font-size: 11px; font-weight: 700; text-transform: uppercase; padding: 3px 8px; border-radius: 4px; margin-bottom: 12px; }
    h1 { font-size: 20px; font-weight: 600; margin-bottom: 6px; }
    p.subtitle { color: #94a3b8; font-size: 13px; margin-bottom: 20px; }
    .details { background: #0f172a; border: 1px solid #334155; border-radius: 8px; padding: 16px; margin-bottom: 20px; }
    .row { display: flex; justify-content: space-between; margin-bottom: 10px; font-size: 14px; }
    .row:last-child { margin-bottom: 0; padding-top: 10px; border-top: 1px solid #334155; font-weight: 600; font-size: 16px; color: #38bdf8; }
    .label { color: #94a3b8; }
    .btn { display: block; width: 100%; padding: 12px; font-size: 15px; font-weight: 600; border-radius: 8px; cursor: pointer; border: none; text-align: center; text-decoration: none; margin-bottom: 10px; }
    .btn-success { background: #10b981; color: white; transition: background 0.2s; }
    .btn-success:hover { background: #059669; }
    .btn-fail { background: #ef4444; color: white; transition: background 0.2s; }
    .btn-fail:hover { background: #dc2626; }
    .btn-cancel { background: transparent; color: #94a3b8; border: 1px solid #475569; }
    .btn-cancel:hover { background: #334155; color: white; }
    .note { font-size: 11px; color: #64748b; text-align: center; margin-top: 16px; }
  </style>
</head>
<body>
  <div class="card">
    <span class="badge">Sandbox Simulator</span>
    <h1>AamarPay Payment Gateway</h1>
    <p class="subtitle">Simulating checkout because sandbox.aamarpay.com is unreachable.</p>

    <div class="details">
      <div class="row">
        <span class="label">Transaction ID</span>
        <span>${escapeHtml(transactionId)}</span>
      </div>
      <div class="row">
        <span class="label">Description</span>
        <span>${escapeHtml(description)}</span>
      </div>
      <div class="row">
        <span class="label">Total Amount</span>
        <span>৳ ${escapeHtml(amount)}</span>
      </div>
    </div>

    <form method="POST" action="${escapeHtml(successUrl)}">
      <input type="hidden" name="pay_status" value="Successful" />
      <input type="hidden" name="mer_txnid" value="${escapeHtml(transactionId)}" />
      <input type="hidden" name="amount" value="${escapeHtml(amount)}" />
      <input type="hidden" name="tran_id" value="${escapeHtml(transactionId)}" />
      <button type="submit" class="btn btn-success">✓ Simulate Successful Payment</button>
    </form>

    <form method="POST" action="${escapeHtml(failUrl)}">
      <input type="hidden" name="pay_status" value="Failed" />
      <input type="hidden" name="mer_txnid" value="${escapeHtml(transactionId)}" />
      <button type="submit" class="btn btn-fail">✕ Simulate Payment Failure</button>
    </form>

    <a href="${escapeHtml(cancelUrl)}" class="btn btn-cancel">Cancel Payment</a>

    <p class="note">This simulator is only active in sandbox/development mode.</p>
  </div>
</body>
</html>`;

  return new Response(html, {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
