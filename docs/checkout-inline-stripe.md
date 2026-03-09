# Checkout Modes

The checkout page supports two Stripe flows:

1. `redirect` (Stripe Checkout Session redirect)
2. `inline` (card input inside `/checkout` via Stripe.js)

## Config keys

Set these on `window.CONFIG` before `checkout.js` loads.

```html
<script>
  window.CONFIG = Object.assign({}, window.CONFIG || {}, {
    CHECKOUT_MODE: 'inline',
    STRIPE_PUBLISHABLE_KEY: 'pk_live_xxx',
    CHECKOUT_PAYMENT_INTENT_ENDPOINT: 'https://YOUR_API_DOMAIN/api/checkout/payment-intent',
    CHECKOUT_SESSION_ENDPOINT: 'https://YOUR_API_DOMAIN/api/checkout/session'
  });
</script>
```

Notes:

- `CHECKOUT_MODE: 'inline'` uses on-page card checkout only when both `STRIPE_PUBLISHABLE_KEY` and `CHECKOUT_PAYMENT_INTENT_ENDPOINT` are set.
- If inline mode is not ready, checkout falls back to `redirect` only if `CHECKOUT_SESSION_ENDPOINT` is set.
- A placeholder key like `pk_live_REPLACE_WITH_YOUR_PUBLISHABLE_KEY` is treated as not configured until replaced.

## cPanel PHP routes in this repo

This repo now includes same-origin API routes:

- `/api/checkout/session` -> `api/checkout/session/index.php`
- `/api/checkout/payment-intent` -> `api/checkout/payment-intent/index.php`

Required server key:

- Set `STRIPE_SECRET_KEY` in cPanel environment vars, or create `api/checkout/.stripe-secret` on server with your `sk_live_...` key.
- You can start from `api/checkout/.stripe-secret.example` and rename it to `.stripe-secret` on the server.
- Never commit secret keys to git.

Quick checks after deploy:

1. `POST /api/checkout/session` returns JSON with `ok: true` and a Stripe `url`.
2. `POST /api/checkout/payment-intent` returns JSON with `ok: true` and `client_secret`.

## Backend contract for inline mode

### Request

`POST CHECKOUT_PAYMENT_INTENT_ENDPOINT`

Body: same payload used by redirect mode

```json
{
  "cart": { "items": [] },
  "customer": { "name": "", "email": "", "phone": "" },
  "shipping": {
    "address1": "",
    "address2": "",
    "city": "",
    "state": "",
    "zip": "",
    "country": "US",
    "method": "standard"
  }
}
```

### Response

```json
{
  "ok": true,
  "client_secret": "pi_xxx_secret_xxx",
  "order_id": "optional-order-id"
}
```

`client_secret` is required for inline card confirmation.
