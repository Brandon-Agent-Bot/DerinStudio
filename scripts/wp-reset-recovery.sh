#!/usr/bin/env bash
set -euo pipefail

usage() {
  cat <<'EOF'
Usage:
  scripts/wp-reset-recovery.sh --wp-path /home/<user>/public_html/wordpress --site-url https://derinstudio.com [options]

Options:
  --wp-path <path>            WordPress install path (required).
  --site-url <url>            Public site URL (required for bootstrap verification).
  --plugin-slug <slug>        Plugin slug to verify/activate. Default: derinstudio-control-center
  --fix-active-plugins        Remove stale/deleted entries from active_plugins option.
  --seed-gallery-groups       If ds_gallery_groups is empty, seed G1..G4 defaults.
  --skip-cache-flush          Skip transient/cache flush.
  -h, --help                  Show this help text.

Examples:
  scripts/wp-reset-recovery.sh \
    --wp-path /home/myuser/public_html/wordpress \
    --site-url https://derinstudio.com \
    --fix-active-plugins \
    --seed-gallery-groups
EOF
}

WP_PATH=""
SITE_URL=""
PLUGIN_SLUG="derinstudio-control-center"
FIX_ACTIVE_PLUGINS=0
SEED_GALLERY_GROUPS=0
SKIP_CACHE_FLUSH=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --wp-path)
      WP_PATH="${2:-}"
      shift 2
      ;;
    --site-url)
      SITE_URL="${2:-}"
      shift 2
      ;;
    --plugin-slug)
      PLUGIN_SLUG="${2:-}"
      shift 2
      ;;
    --fix-active-plugins)
      FIX_ACTIVE_PLUGINS=1
      shift
      ;;
    --seed-gallery-groups)
      SEED_GALLERY_GROUPS=1
      shift
      ;;
    --skip-cache-flush)
      SKIP_CACHE_FLUSH=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown argument: $1" >&2
      usage
      exit 1
      ;;
  esac
done

if [[ -z "$WP_PATH" ]]; then
  echo "Error: --wp-path is required." >&2
  usage
  exit 1
fi

if ! command -v wp >/dev/null 2>&1; then
  echo "Error: wp-cli is required but was not found in PATH." >&2
  exit 1
fi

if [[ ! -d "$WP_PATH" ]]; then
  echo "Error: WordPress path does not exist: $WP_PATH" >&2
  exit 1
fi

if [[ -z "$SITE_URL" ]]; then
  SITE_URL="$(wp --path="$WP_PATH" option get home 2>/dev/null || true)"
fi
SITE_URL="${SITE_URL%/}"

wp_cmd() {
  wp --path="$WP_PATH" "$@"
}

hr() {
  printf '\n%s\n' "------------------------------------------------------------"
}

echo "DerinStudio WordPress reset recovery"
echo "WP_PATH: $WP_PATH"
if [[ -n "$SITE_URL" ]]; then
  echo "SITE_URL: $SITE_URL"
else
  echo "SITE_URL: (not set; bootstrap verification will be skipped)"
fi

hr
echo "1) Install identity"
ABSPATH_VALUE="$(wp_cmd eval 'echo ABSPATH;' 2>/dev/null || true)"
HOME_VALUE="$(wp_cmd option get home 2>/dev/null || true)"
SITEURL_VALUE="$(wp_cmd option get siteurl 2>/dev/null || true)"
echo "ABSPATH : ${ABSPATH_VALUE:-unknown}"
echo "home    : ${HOME_VALUE:-unknown}"
echo "siteurl : ${SITEURL_VALUE:-unknown}"

hr
echo "2) Plugin inventory"
wp_cmd plugin list --fields=name,status,version --format=table

if wp_cmd plugin is-installed "$PLUGIN_SLUG" >/dev/null 2>&1; then
  if wp_cmd plugin is-active "$PLUGIN_SLUG" >/dev/null 2>&1; then
    echo "Plugin '$PLUGIN_SLUG' is active."
  else
    echo "Plugin '$PLUGIN_SLUG' is installed but inactive. Activating now..."
    wp_cmd plugin activate "$PLUGIN_SLUG"
  fi
else
  echo "Warning: plugin '$PLUGIN_SLUG' is not installed in this WordPress instance."
fi

hr
echo "3) Stale active plugin entries"
STALE_COUNT="$(wp_cmd eval '
$active = get_option("active_plugins", array());
if (!is_array($active)) { $active = array(); }
$missing = array_values(array_filter($active, function($p) {
  return !file_exists(WP_PLUGIN_DIR . "/" . $p);
}));
echo count($missing);
' 2>/dev/null || echo "0")"

if [[ "$STALE_COUNT" =~ ^[0-9]+$ ]] && (( STALE_COUNT > 0 )); then
  echo "Found $STALE_COUNT stale entries in active_plugins:"
  wp_cmd eval '
$active = get_option("active_plugins", array());
if (!is_array($active)) { $active = array(); }
$missing = array_values(array_filter($active, function($p) {
  return !file_exists(WP_PLUGIN_DIR . "/" . $p);
}));
foreach ($missing as $plugin_file) {
  echo " - " . $plugin_file . PHP_EOL;
}
'
  if (( FIX_ACTIVE_PLUGINS == 1 )); then
    REMOVED_COUNT="$(wp_cmd eval '
$active = get_option("active_plugins", array());
if (!is_array($active)) { $active = array(); }
$before = count($active);
$filtered = array_values(array_filter($active, function($p) {
  return file_exists(WP_PLUGIN_DIR . "/" . $p);
}));
update_option("active_plugins", $filtered, false);
echo ($before - count($filtered));
')"
    echo "Removed $REMOVED_COUNT stale active_plugins entries."
  else
    echo "Run again with --fix-active-plugins to auto-remove stale entries."
  fi
else
  echo "No stale active_plugins entries detected."
fi

hr
echo "4) Enforce studio email and gallery names"
EMAIL_RESULT="$(wp_cmd eval '
$settings = get_option("ds_site_settings", array());
if (!is_array($settings)) { $settings = array(); }
$target = "thederinstudio@gmail.com";
$changed = (!isset($settings["studio_email"]) || $settings["studio_email"] !== $target);
$settings["studio_email"] = $target;
update_option("ds_site_settings", $settings, false);
echo $changed ? "updated" : "unchanged";
' 2>/dev/null || echo "failed")"
echo "Studio email: $EMAIL_RESULT"

GALLERY_RESULT="$(
  DS_SEED_GROUPS="$SEED_GALLERY_GROUPS" DS_SITE_URL="$SITE_URL" wp --path="$WP_PATH" eval '
$groups = get_option("ds_gallery_groups", array());
if (!is_array($groups)) { $groups = array(); }
$map = array(
  "G1" => "G1 - City",
  "G2" => "G2 - Nature",
  "G3" => "G3 - Life",
  "G4" => "G4 - Motion",
);

$site = rtrim((string) getenv("DS_SITE_URL"), "/");
if ($site === "") {
  $site = rtrim((string) get_option("siteurl"), "/");
}

$defaults = array(
  array("code" => "G1", "name" => "G1 - City", "wallImage" => $site . "/gallery_wall/g1/img-g1-001.jpg?v=20260217-galleries", "overlayStart" => "rgba(6, 10, 16, 0.08)", "overlayEnd" => "rgba(6, 10, 16, 0.34)", "spotlightAlpha" => 0.26),
  array("code" => "G2", "name" => "G2 - Nature", "wallImage" => $site . "/gallery_wall/g2/img-g2-001.jpg?v=20260217-galleries", "overlayStart" => "rgba(6, 10, 16, 0.08)", "overlayEnd" => "rgba(6, 10, 16, 0.34)", "spotlightAlpha" => 0.26),
  array("code" => "G3", "name" => "G3 - Life", "wallImage" => $site . "/gallery_wall/g3/img-g3-001.jpg?v=20260217-galleries", "overlayStart" => "rgba(6, 10, 16, 0.08)", "overlayEnd" => "rgba(6, 10, 16, 0.34)", "spotlightAlpha" => 0.26),
  array("code" => "G4", "name" => "G4 - Motion", "wallImage" => $site . "/gallery_wall/g4/img-g4-001.jpg?v=20260217-galleries", "overlayStart" => "rgba(6, 10, 16, 0.08)", "overlayEnd" => "rgba(6, 10, 16, 0.34)", "spotlightAlpha" => 0.26),
);

$seed = getenv("DS_SEED_GROUPS") === "1";
$changed = 0;

if ($seed && empty($groups)) {
  update_option("ds_gallery_groups", $defaults, false);
  echo "seeded:4";
  return;
}

foreach ($groups as $idx => $group) {
  if (!is_array($group)) { continue; }
  $code = strtoupper(trim((string) ($group["code"] ?? "")));
  if ($code === "" || !isset($map[$code])) { continue; }
  if (!isset($group["name"]) || $group["name"] !== $map[$code]) {
    $groups[$idx]["name"] = $map[$code];
    $changed += 1;
  }
}

if ($changed > 0) {
  update_option("ds_gallery_groups", $groups, false);
}
echo "renamed:" . $changed;
'
  2>/dev/null || echo "failed"
)"
echo "Gallery groups: $GALLERY_RESULT"

hr
echo "5) Cache cleanup"
if (( SKIP_CACHE_FLUSH == 1 )); then
  echo "Skipped cache flush (--skip-cache-flush)."
else
  wp_cmd transient delete --all >/dev/null || true
  wp_cmd cache flush >/dev/null || true
  echo "Cleared transients and object cache."
fi

hr
echo "6) Bootstrap verification"
if [[ -z "$SITE_URL" ]]; then
  echo "Skipped: no site URL available."
else
  if ! command -v curl >/dev/null 2>&1; then
    echo "Skipped: curl not found."
  else
    BOOTSTRAP_URL=""
    BOOTSTRAP_JSON=""
    BOOTSTRAP_STATUS=""
    BOOTSTRAP_CANDIDATES=(
      "$SITE_URL/wordpress/wp-json/derinstudio/v1/bootstrap"
      "$SITE_URL/wordpress/?rest_route=/derinstudio/v1/bootstrap"
      "$SITE_URL/wordpress/index.php?rest_route=/derinstudio/v1/bootstrap"
    )

    for candidate in "${BOOTSTRAP_CANDIDATES[@]}"; do
      response_file="$(mktemp)"
      status_code="$(
        curl -sS -L \
          -A "Mozilla/5.0 (compatible; DerinStudioRecovery/1.0)" \
          -H "Accept: application/json" \
          -o "$response_file" \
          -w "%{http_code}" \
          "$candidate" 2>/dev/null || true
      )"
      payload="$(cat "$response_file" 2>/dev/null || true)"
      rm -f "$response_file"

      if [[ "$status_code" =~ ^2[0-9][0-9]$ ]] && [[ -n "$payload" ]]; then
        BOOTSTRAP_URL="$candidate"
        BOOTSTRAP_STATUS="$status_code"
        BOOTSTRAP_JSON="$payload"
        break
      fi
      echo "  Candidate $candidate -> HTTP ${status_code:-000}"
    done

    if [[ -z "$BOOTSTRAP_JSON" ]]; then
      echo "Unable to fetch bootstrap JSON from any known endpoint:"
      for candidate in "${BOOTSTRAP_CANDIDATES[@]}"; do
        echo "  - $candidate"
      done
      echo "Likely blocked by host WAF/mod_security (common status: 406)."
    else
      echo "Bootstrap fetched from: $BOOTSTRAP_URL (HTTP $BOOTSTRAP_STATUS)"
      for label in "G1 - City" "G2 - Nature" "G3 - Life" "G4 - Motion"; do
        if printf '%s' "$BOOTSTRAP_JSON" | grep -Fq "$label"; then
          echo "  OK: found '$label'"
        else
          echo "  MISSING: '$label' not present in bootstrap response"
        fi
      done
    fi
  fi
fi

hr
echo "Recovery check complete."
