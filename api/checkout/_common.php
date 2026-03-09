<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if (!empty($_SERVER['HTTP_ORIGIN'])) {
  header('Access-Control-Allow-Origin: ' . $_SERVER['HTTP_ORIGIN']);
  header('Vary: Origin');
}

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
  http_response_code(204);
  exit;
}

function checkout_json_response(array $payload, int $status = 200): void {
  http_response_code($status);
  echo json_encode($payload, JSON_UNESCAPED_SLASHES);
  exit;
}

function checkout_fail(string $message, int $status = 400, array $extra = array()): void {
  checkout_json_response(array_merge(array('ok' => false, 'error' => $message), $extra), $status);
}

function checkout_require_post(): void {
  if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
    header('Allow: POST, OPTIONS');
    checkout_fail('Method not allowed. Use POST.', 405);
  }
}

function checkout_read_payload(): array {
  $raw = file_get_contents('php://input');
  if ($raw === false || trim($raw) === '') {
    checkout_fail('Request body is required.', 400);
  }

  $decoded = json_decode($raw, true);
  if (!is_array($decoded)) {
    checkout_fail('Invalid JSON payload.', 400);
  }

  return $decoded;
}

function checkout_string($value, int $maxLen = 280): string {
  $str = is_string($value) ? trim($value) : trim((string) $value);
  if ($str === '') return '';
  if (strlen($str) <= $maxLen) return $str;
  return substr($str, 0, $maxLen);
}

function checkout_int($value, int $default = 0): int {
  if ($value === null || $value === '') return $default;
  if (is_int($value)) return $value;
  if (is_float($value)) return (int) round($value);
  if (is_numeric($value)) return (int) round((float) $value);
  return $default;
}

function checkout_starts_with(string $value, string $prefix): bool {
  if ($prefix === '') return true;
  return substr($value, 0, strlen($prefix)) === $prefix;
}

function checkout_contains(string $value, string $needle): bool {
  if ($needle === '') return true;
  return strpos($value, $needle) !== false;
}

function checkout_first_key(array $values): string {
  foreach ($values as $key => $_value) {
    return (string) $key;
  }
  return '';
}

function checkout_get_secret_key(): string {
  $candidates = array(
    getenv('STRIPE_SECRET_KEY') ?: null,
    getenv('STRIPE_API_KEY') ?: null,
    $_SERVER['STRIPE_SECRET_KEY'] ?? null,
    $_ENV['STRIPE_SECRET_KEY'] ?? null,
  );

  foreach ($candidates as $candidate) {
    $value = checkout_string($candidate, 255);
    if (checkout_starts_with($value, 'sk_')) {
      return $value;
    }
  }

  $filePath = __DIR__ . '/.stripe-secret';
  if (is_readable($filePath)) {
    $raw = trim((string) file_get_contents($filePath));
    if (checkout_starts_with($raw, 'sk_')) {
      return $raw;
    }
  }

  checkout_fail(
    'Stripe secret key is missing. Set STRIPE_SECRET_KEY in cPanel or api/checkout/.stripe-secret.',
    500
  );
}

function checkout_get_origin(): string {
  $protoHeader = checkout_string($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '', 32);
  if ($protoHeader !== '' && checkout_contains($protoHeader, ',')) {
    $parts = explode(',', $protoHeader);
    $protoHeader = trim((string) ($parts[0] ?? ''));
  }

  $scheme = 'http';
  if (
    $protoHeader === 'https' ||
    (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ||
    checkout_string($_SERVER['REQUEST_SCHEME'] ?? '', 16) === 'https'
  ) {
    $scheme = 'https';
  }

  $host = checkout_string($_SERVER['HTTP_X_FORWARDED_HOST'] ?? $_SERVER['HTTP_HOST'] ?? '', 255);
  if ($host !== '' && checkout_contains($host, ',')) {
    $parts = explode(',', $host);
    $host = trim((string) ($parts[0] ?? ''));
  }

  if ($host === '') {
    checkout_fail('Unable to determine request host for checkout redirect URLs.', 500);
  }

  return $scheme . '://' . $host;
}

function checkout_build_order_id(): string {
  try {
    return 'ds_' . gmdate('YmdHis') . '_' . bin2hex(random_bytes(4));
  } catch (Throwable $err) {
    return 'ds_' . gmdate('YmdHis') . '_' . mt_rand(100000, 999999);
  }
}

function checkout_shipping_catalog(): array {
  return array(
    'standard' => array('label' => 'Standard Shipping', 'price_cents' => 0),
    'express' => array('label' => 'Express Shipping', 'price_cents' => 895),
    'expedited' => array('label' => 'Expedited Shipping', 'price_cents' => 1495),
  );
}

function checkout_store_settings(): array {
  static $cached = null;
  if (is_array($cached)) return $cached;

  $shippingCatalog = checkout_shipping_catalog();
  $freeShippingThresholdCents = 10000;

  $settingsPath = dirname(__DIR__, 2) . '/settings.json';
  if (!is_readable($settingsPath)) {
    $cached = array(
      'free_shipping_threshold_cents' => $freeShippingThresholdCents,
      'shipping_catalog' => $shippingCatalog,
    );
    return $cached;
  }

  $raw = file_get_contents($settingsPath);
  $decoded = is_string($raw) ? json_decode($raw, true) : null;
  if (!is_array($decoded)) {
    $cached = array(
      'free_shipping_threshold_cents' => $freeShippingThresholdCents,
      'shipping_catalog' => $shippingCatalog,
    );
    return $cached;
  }

  $storeSettings = is_array($decoded['store_settings'] ?? null) ? $decoded['store_settings'] : array();
  $threshold = checkout_int($storeSettings['free_shipping_threshold'] ?? null, $freeShippingThresholdCents);
  if ($threshold >= 0) {
    $freeShippingThresholdCents = $threshold;
  }

  $shippingMethods = is_array($storeSettings['shipping_methods'] ?? null)
    ? $storeSettings['shipping_methods']
    : array();
  if (count($shippingMethods) > 0) {
    $nextCatalog = array();
    foreach ($shippingMethods as $method) {
      if (!is_array($method)) continue;
      $code = strtolower(checkout_string($method['code'] ?? '', 30));
      if ($code === '') continue;

      $nextCatalog[$code] = array(
        'label' => checkout_string($method['label'] ?? $code, 80),
        'price_cents' => max(0, checkout_int($method['price_cents'] ?? 0, 0)),
      );
    }

    if (count($nextCatalog) > 0) {
      $shippingCatalog = $nextCatalog;
    }
  }

  $cached = array(
    'free_shipping_threshold_cents' => $freeShippingThresholdCents,
    'shipping_catalog' => $shippingCatalog,
  );
  return $cached;
}

function checkout_build_order(array $payload): array {
  $rawItems = $payload['cart']['items'] ?? null;
  if (!is_array($rawItems) || count($rawItems) < 1) {
    checkout_fail('Your cart is empty.', 400);
  }

  $items = array();
  $subtotalCents = 0;

  foreach ($rawItems as $rawItem) {
    if (!is_array($rawItem)) continue;

    $qty = max(1, min(99, checkout_int($rawItem['qty'] ?? 1, 1)));
    $unitCents = max(0, checkout_int($rawItem['unit_price_cents'] ?? 0, 0));
    if ($unitCents <= 0) {
      continue;
    }

    $title = checkout_string($rawItem['title'] ?? 'Print', 120);
    if ($title === '') $title = 'Print';

    $id = checkout_string($rawItem['id'] ?? '', 80);
    $sizeLabel = '';
    if (isset($rawItem['size']) && is_array($rawItem['size'])) {
      $sizeLabel = checkout_string($rawItem['size']['label'] ?? '', 80);
    } elseif (isset($rawItem['size']) && is_string($rawItem['size'])) {
      $sizeLabel = checkout_string($rawItem['size'], 80);
    }

    $descriptionParts = array();
    if ($id !== '') $descriptionParts[] = 'ID: ' . $id;
    if ($sizeLabel !== '') $descriptionParts[] = 'Size: ' . $sizeLabel;
    $description = implode(' | ', $descriptionParts);

    $lineTotalCents = $unitCents * $qty;
    $subtotalCents += $lineTotalCents;

    $items[] = array(
      'id' => $id,
      'title' => $title,
      'size_label' => $sizeLabel,
      'description' => $description,
      'qty' => $qty,
      'unit_price_cents' => $unitCents,
      'line_total_cents' => $lineTotalCents,
    );
  }

  if (count($items) < 1 || $subtotalCents <= 0) {
    checkout_fail('Cart items are invalid or missing prices.', 400);
  }

  $storeSettings = checkout_store_settings();

  $shippingPayload = is_array($payload['shipping'] ?? null) ? $payload['shipping'] : array();
  $shippingMethod = strtolower(checkout_string($shippingPayload['method'] ?? 'standard', 24));
  $shippingCatalog = is_array($storeSettings['shipping_catalog'] ?? null)
    ? $storeSettings['shipping_catalog']
    : checkout_shipping_catalog();
  if (!array_key_exists($shippingMethod, $shippingCatalog)) {
    $shippingMethod = '';
  }
  if ($shippingMethod === '') {
    $shippingMethod = array_key_exists('standard', $shippingCatalog)
      ? 'standard'
      : checkout_first_key($shippingCatalog);
  }
  if ($shippingMethod === '' || !array_key_exists($shippingMethod, $shippingCatalog)) {
    $shippingCatalog = checkout_shipping_catalog();
    $shippingMethod = 'standard';
  }

  $freeShippingThresholdCents = max(
    0,
    checkout_int($storeSettings['free_shipping_threshold_cents'] ?? 10000, 10000)
  );
  $baseShippingCents = max(0, checkout_int($shippingCatalog[$shippingMethod]['price_cents'] ?? 0, 0));
  $shippingCents = $subtotalCents >= $freeShippingThresholdCents ? 0 : $baseShippingCents;
  $totalCents = $subtotalCents + $shippingCents;

  if ($totalCents <= 0) {
    checkout_fail('Order total must be greater than zero.', 400);
  }

  $customerPayload = is_array($payload['customer'] ?? null) ? $payload['customer'] : array();

  $customer = array(
    'name' => checkout_string($customerPayload['name'] ?? '', 120),
    'email' => checkout_string($customerPayload['email'] ?? '', 180),
    'phone' => checkout_string($customerPayload['phone'] ?? '', 40),
  );

  $country = strtoupper(checkout_string($shippingPayload['country'] ?? 'US', 2));
  if ($country === '') $country = 'US';

  $shipping = array(
    'method' => $shippingMethod,
    'method_label' => checkout_string($shippingCatalog[$shippingMethod]['label'] ?? 'Shipping', 80),
    'address1' => checkout_string($shippingPayload['address1'] ?? '', 200),
    'address2' => checkout_string($shippingPayload['address2'] ?? '', 200),
    'city' => checkout_string($shippingPayload['city'] ?? '', 120),
    'state' => strtoupper(checkout_string($shippingPayload['state'] ?? '', 10)),
    'zip' => checkout_string($shippingPayload['zip'] ?? '', 20),
    'country' => $country,
  );

  $origin = checkout_get_origin();
  $orderId = checkout_build_order_id();

  return array(
    'order_id' => $orderId,
    'currency' => 'usd',
    'items' => $items,
    'customer' => $customer,
    'shipping' => $shipping,
    'subtotal_cents' => $subtotalCents,
    'shipping_cents' => $shippingCents,
    'total_cents' => $totalCents,
    'free_shipping_applied' => $shippingCents === 0 && $baseShippingCents > 0,
    'success_url' => $origin . '/checkout?status=success&session_id={CHECKOUT_SESSION_ID}',
    'cancel_url' => $origin . '/checkout?status=cancelled',
  );
}

function checkout_stripe_request(string $endpoint, array $params, string $secretKey): array {
  if (!function_exists('curl_init')) {
    checkout_fail('cURL is required to call Stripe from this server.', 500);
  }

  $ch = curl_init('https://api.stripe.com/v1/' . ltrim($endpoint, '/'));
  if ($ch === false) {
    checkout_fail('Unable to initialize Stripe request.', 500);
  }

  $body = http_build_query($params, '', '&', PHP_QUERY_RFC3986);

  curl_setopt($ch, CURLOPT_POST, true);
  curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
  curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
  curl_setopt($ch, CURLOPT_TIMEOUT, 30);
  curl_setopt($ch, CURLOPT_HTTPHEADER, array(
    'Authorization: Bearer ' . $secretKey,
    'Content-Type: application/x-www-form-urlencoded',
  ));

  $responseBody = curl_exec($ch);
  if ($responseBody === false) {
    $error = curl_error($ch) ?: 'Unknown cURL error';
    curl_close($ch);
    checkout_fail('Stripe connection failed: ' . $error, 502);
  }

  $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
  curl_close($ch);

  $parsed = json_decode((string) $responseBody, true);
  if (!is_array($parsed)) {
    $parsed = array('raw_body' => (string) $responseBody);
  }

  return array(
    'status' => $status,
    'body' => $parsed,
  );
}

function checkout_stripe_error_message(array $stripeBody, string $fallback): string {
  $message = checkout_string($stripeBody['error']['message'] ?? '', 280);
  if ($message !== '') {
    return $message;
  }
  return $fallback;
}
