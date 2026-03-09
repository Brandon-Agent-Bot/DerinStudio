<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/_common.php';

checkout_require_post();

$payload = checkout_read_payload();
$order = checkout_build_order($payload);
$secretKey = checkout_get_secret_key();

$params = array(
  'amount' => $order['total_cents'],
  'currency' => $order['currency'],
  'payment_method_types' => array('card'),
  'description' => 'DerinStudio order ' . $order['order_id'],
  'metadata' => array(
    'order_id' => $order['order_id'],
    'shipping_method' => $order['shipping']['method'],
    'subtotal_cents' => (string) $order['subtotal_cents'],
    'shipping_cents' => (string) $order['shipping_cents'],
    'total_cents' => (string) $order['total_cents'],
  ),
);

if ($order['customer']['email'] !== '') {
  $params['receipt_email'] = $order['customer']['email'];
}

$hasShippingAddress =
  $order['shipping']['address1'] !== '' ||
  $order['shipping']['city'] !== '' ||
  $order['shipping']['state'] !== '' ||
  $order['shipping']['zip'] !== '';

if ($hasShippingAddress) {
  $params['shipping'] = array(
    'name' => $order['customer']['name'] !== '' ? $order['customer']['name'] : 'DerinStudio Customer',
    'phone' => $order['customer']['phone'],
    'address' => array(
      'line1' => $order['shipping']['address1'],
      'line2' => $order['shipping']['address2'],
      'city' => $order['shipping']['city'],
      'state' => $order['shipping']['state'],
      'postal_code' => $order['shipping']['zip'],
      'country' => $order['shipping']['country'],
    ),
  );
}

$stripeResponse = checkout_stripe_request('payment_intents', $params, $secretKey);
$status = (int) ($stripeResponse['status'] ?? 0);
$body = is_array($stripeResponse['body'] ?? null) ? $stripeResponse['body'] : array();

if ($status < 200 || $status >= 300) {
  checkout_fail(checkout_stripe_error_message($body, 'Unable to create payment intent.'), 502);
}

$clientSecret = checkout_string($body['client_secret'] ?? '', 1024);
if ($clientSecret === '') {
  checkout_fail('Payment intent did not return a client secret.', 502);
}

checkout_json_response(array(
  'ok' => true,
  'client_secret' => $clientSecret,
  'order_id' => $order['order_id'],
  'amount_cents' => $order['total_cents'],
  'currency' => strtoupper($order['currency']),
));

