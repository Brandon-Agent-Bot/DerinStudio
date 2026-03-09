# DerinStudio WordPress Control Center (Zero-Payment Stack)

This setup keeps your public site static while giving clients a simple admin panel at `/wordpress/wp-admin/`.

## Free plugin stack

1. **DerinStudio Control Center** (included in this repo)
   - Path: `wordpress-plugin/derinstudio-control-center/derinstudio-control-center.php`
   - Adds:
     - `Artworks` content type
     - `Inquiries` and `Bookings` content types
     - `Site Settings` screen
     - `Store Settings` screen
     - `Import Prints` screen for one-click migration from `prints.json`
     - Public API endpoint: `/wordpress/wp-json/derinstudio/v1/bootstrap`
     - Public submission endpoints:
       - `POST /wordpress/wp-json/derinstudio/v1/inquiries`
       - `POST /wordpress/wp-json/derinstudio/v1/bookings`
2. **Members** (optional, free from WordPress.org)
   - Use only if you want UI-based role edits beyond the built-in `DerinStudio Editor` role created by this plugin.

No paid plugins are required.

## What is mapped from your current files

### `settings.json` -> WordPress

- `site_settings.studio_email` -> Site Settings > Studio Email
- `site_settings.phone` -> Site Settings > Phone
- `site_settings.location` -> Site Settings > Location
- `site_settings.booking_cta` -> Site Settings > Booking Button Text
- `site_settings.instagram_url` -> Site Settings > Instagram URL
- `site_settings.footer_text` -> Site Settings > Footer Text
- `site_settings.privacy_text` -> Site Settings > Privacy Link Text
- `site_settings.legal_text` -> Site Settings > Legal Link Text
- `site_settings.hours_by_day` -> Site Settings > Hours By Day (line format: `Day|Hours`)
- `site_settings.preloader_images` -> Site Settings > Preloader Images (one absolute URL per line)

### `settings.json` store section -> WordPress

- `store_settings.rate_per_sq_in` -> Store Settings > Rate Per Sq/In
- `store_settings.free_shipping_threshold` -> Store Settings > Free Shipping Threshold
- `store_settings.size_presets` -> Store Settings > size textareas (`WIDTHxHEIGHT|LABEL`)
- `store_settings.shipping_methods` -> Store Settings > Shipping Methods (`code|Label|price_cents`)

### `prints.json` -> WordPress Artworks

Each Artwork post maps to:

- `id` -> Artwork Settings > Artwork ID (or post slug if blank)
- `title` -> post title
- `src` -> Artwork Settings > Image URL Override, or Featured Image URL
- `alt` -> Artwork Settings > Alt Text (fallback to image alt/title)
- `collection` -> Artwork Settings > Collection
- `featured` -> Artwork Settings > Featured Artwork checkbox
- `created` -> post publish date (unix timestamp)
- `gallery_group` -> Artwork Settings > Gallery Group Code (`G1`, `G2`, etc.)

## Install steps

1. Copy folder `wordpress-plugin/derinstudio-control-center` into:
   - `/public_html/wordpress/wp-content/plugins/`
2. In WordPress admin, activate **DerinStudio Control Center**.
3. Open:
   - `DerinStudio > Site Settings`
   - `DerinStudio > Store Settings`
   - `DerinStudio > Artworks`
   - `DerinStudio > Import Prints` (run once to migrate `prints.json`)
   - `DerinStudio > Inquiries`
   - `DerinStudio > Bookings`
4. Create a client user with role **DerinStudio Editor**.
5. Verify endpoint (try in this order):
   - `https://derinstudio.com/wordpress/wp-json/derinstudio/v1/bootstrap`
   - `https://derinstudio.com/wordpress/?rest_route=/derinstudio/v1/bootstrap`
   - `https://derinstudio.com/wordpress/index.php?rest_route=/derinstudio/v1/bootstrap`

## Frontend integration status in this repo

The frontend now defaults to `PUBLIC_BOOTSTRAP_ENDPOINT = /wordpress/wp-json/derinstudio/v1/bootstrap`.
It also defaults contact/booking submissions to:
- `CONTACT_ENDPOINT = /wordpress/?rest_route=/derinstudio/v1/inquiries`
- `BOOKING_ENDPOINT = /wordpress/?rest_route=/derinstudio/v1/bookings`

If that path returns 404 on your host, it automatically retries query-mode REST endpoints before falling back to local JSON.

If WordPress API is unavailable, it automatically falls back to `settings.json` and `prints.json`, so rollout is safe.

## Troubleshooting

### Bootstrap endpoint is 404

1. Confirm plugin is activated in `/wordpress/wp-admin/plugins.php`.
2. In WP admin, go to `Settings > Permalinks` and click `Save` once (flush rewrite rules).
3. Test both endpoint styles listed above.
4. If both fail, verify plugin path on server is:
   - `/public_html/wordpress/wp-content/plugins/derinstudio-control-center/derinstudio-control-center.php`

### Why checkout says unavailable

Current checkout is static-mode only because checkout endpoints are intentionally blank in `window.CONFIG`.
That message is expected until a live checkout-session API endpoint is added.

To enable checkout later, set `window.CONFIG.CHECKOUT_SESSION_ENDPOINT` to your live endpoint before `checkout.js` loads.
For inline Stripe card checkout inside the page, also set:
- `window.CONFIG.CHECKOUT_MODE = "inline"`
- `window.CONFIG.STRIPE_PUBLISHABLE_KEY`
- `window.CONFIG.CHECKOUT_PAYMENT_INTENT_ENDPOINT`
