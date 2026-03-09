<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/_common.php';

checkout_require_post();

$payload = checkout_read_payload();
$order = checkout_build_order($payload);
$secretKey = checkout_get_secret_key();

$lineItems = array();
foreach ($order['items'] as $item) {
  $productData = array(
    'name' => $item['title'],
  );
  if ($item['description'] !== '') {
    $productData['description'] = $item['description'];
  }

  $lineItems[] = array(
    'price_data' => array(
      'currency' => $order['currency'],
      'unit_amount' => $item['unit_price_cents'],
      'product_data' => $productData,
    ),
    'quantity' => $item['qty'],
  );
}

if ($order['shipping_cents'] > 0) {
  $lineItems[] = array(
    'price_data' => array(
      'currency' => $order['currency'],
      'unit_amount' => $order['shipping_cents'],
      'product_data' => array(
        'name' => $order['shipping']['method_label'],
      ),
    ),
    'quantity' => 1,
  );
}

$params = array(
  'mode' => 'payment',
  'success_url' => $order['success_url'],
  'cancel_url' => $order['cancel_url'],
  'payment_method_types' => array('card'),
  'line_items' => $lineItems,
  'client_reference_id' => $order['order_id'],
  'metadata' => array(
    'order_id' => $order['order_id'],
    'shipping_method' => $order['shipping']['method'],
    'subtotal_cents' => (string) $order['subtotal_cents'],
    'shipping_cents' => (string) $order['shipping_cents'],
    'total_cents' => (string) $order['total_cents'],
  ),
);

if ($order['customer']['email'] !== '') {
  $params['customer_email'] = $order['customer']['email'];
}

$stripeResponse = checkout_stripe_request('checkout/sessions', $params, $secretKey);
$status = (int) ($stripeResponse['status'] ?? 0);
$body = is_array($stripeResponse['body'] ?? null) ? $stripeResponse['body'] : array();

if ($status < 200 || $status >= 300) {
  checkout_fail(checkout_stripe_error_message($body, 'Unable to create checkout session.'), 502);
}

$sessionUrl = checkout_string($body['url'] ?? '', 2048);
if ($sessionUrl === '') {
  checkout_fail('Checkout session did not return a redirect URL.', 502);
}

checkout_json_response(array(
  'ok' => true,
  'id' => checkout_string($body['id'] ?? '', 120),
  'url' => $sessionUrl,
  'order_id' => $order['order_id'],
));

