# DerinStudio Control Center

WordPress plugin for using `/wordpress` as a control panel while keeping the public site static.

## Install

1. Copy `derinstudio-control-center.php` to:
   - `/public_html/wordpress/wp-content/plugins/derinstudio-control-center/`
2. Activate **DerinStudio Control Center** in WordPress Admin.
3. Confirm the endpoint returns JSON:
   - `/wordpress/wp-json/derinstudio/v1/bootstrap`
4. Confirm submission endpoints are reachable:
   - `POST /wordpress/wp-json/derinstudio/v1/inquiries`
   - `POST /wordpress/wp-json/derinstudio/v1/bookings`
5. Import existing static prints:
   - Go to `DerinStudio > Import Prints`
   - Click `Import from URL` to pull from `/prints.json`

## What it provides

- `Artworks` custom post type for gallery/store items.
- `Inquiries` and `Bookings` post types for contact form records.
- `Site Settings` and `Store Settings` admin screens.
- `Import Prints` screen for migrating `prints.json` into Artwork posts.
- Built-in `DerinStudio Editor` role for client handoff.
- Public bootstrap payload for frontend:
  - `ok`
  - `site_settings`
  - `store_settings`
  - `gallery_groups`
  - `artworks`

## Post-Reset Recovery (cPanel / WordPress Reinstall)

When cPanel resets WordPress, plugin state and DB options can drift out of sync. Run this script from the project root after reinstalling/activating WordPress:

```bash
scripts/wp-reset-recovery.sh \
  --wp-path /home/<cpanel-user>/public_html/wordpress \
  --site-url https://derinstudio.com \
  --fix-active-plugins \
  --seed-gallery-groups
```

What this does:

- Verifies the WordPress instance path and site URL.
- Verifies/activates `derinstudio-control-center`.
- Finds and optionally removes stale deleted plugin entries from `active_plugins`.
- Enforces studio email `thederinstudio@gmail.com`.
- Enforces gallery names:
  - `G1 - City`
  - `G2 - Nature`
  - `G3 - Life`
  - `G4 - Motion`
- Optionally seeds gallery groups if empty.
- Flushes transients/cache.
- Verifies the public bootstrap endpoint includes the expected gallery labels.
