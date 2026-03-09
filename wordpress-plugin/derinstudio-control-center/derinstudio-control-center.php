<?php
/**
 * Plugin Name: DerinStudio Control Center
 * Description: Minimal WordPress control center and public bootstrap API for the DerinStudio static frontend.
 * Version: 1.2.0
 * Author: DerinStudio
 * License: GPL-2.0-or-later
 */

if (!defined('ABSPATH')) {
  exit;
}

final class DerinStudio_Control_Center {
  const PLUGIN_VERSION = '1.2.0';
  const ROLE_KEY = 'ds_client_editor';
  const CPT_KEY = 'ds_artwork';
  const INQUIRY_CPT_KEY = 'ds_inquiry';
  const BOOKING_CPT_KEY = 'ds_booking';
  const ROLE_SYNC_OPTION_KEY = 'ds_cc_role_sync_version';
  const IMPORT_NOTICE_TRANSIENT_PREFIX = 'ds_cc_import_notice_';
  const SITE_OPTION_KEY = 'ds_site_settings';
  const STORE_OPTION_KEY = 'ds_store_settings';
  const GALLERY_OPTION_KEY = 'ds_gallery_groups';
  const SITE_OPTION_GROUP = 'ds_site_settings_group';
  const STORE_OPTION_GROUP = 'ds_store_settings_group';

  public static function init() {
    add_action('init', array(__CLASS__, 'sync_roles'), 5);
    add_action('init', array(__CLASS__, 'register_post_type'));
    add_action('init', array(__CLASS__, 'register_post_meta_fields'));
    add_action('rest_api_init', array(__CLASS__, 'register_rest_routes'));
    add_action('admin_menu', array(__CLASS__, 'register_admin_pages'));
    add_action('admin_menu', array(__CLASS__, 'trim_admin_menu_for_client'), 99);
    add_action('admin_init', array(__CLASS__, 'register_settings'));
    add_action('admin_post_ds_import_prints', array(__CLASS__, 'handle_import_prints'));
    add_action('add_meta_boxes', array(__CLASS__, 'register_artwork_meta_boxes'));
    add_action('save_post_' . self::CPT_KEY, array(__CLASS__, 'save_artwork_meta'));
    add_filter('manage_' . self::CPT_KEY . '_posts_columns', array(__CLASS__, 'filter_artwork_columns'));
    add_action('manage_' . self::CPT_KEY . '_posts_custom_column', array(__CLASS__, 'render_artwork_column'), 10, 2);
    add_filter('manage_' . self::INQUIRY_CPT_KEY . '_posts_columns', array(__CLASS__, 'filter_inquiry_columns'));
    add_action('manage_' . self::INQUIRY_CPT_KEY . '_posts_custom_column', array(__CLASS__, 'render_inquiry_column'), 10, 2);
    add_filter('manage_' . self::BOOKING_CPT_KEY . '_posts_columns', array(__CLASS__, 'filter_booking_columns'));
    add_action('manage_' . self::BOOKING_CPT_KEY . '_posts_custom_column', array(__CLASS__, 'render_booking_column'), 10, 2);
    add_filter('option_page_capability_' . self::SITE_OPTION_GROUP, array(__CLASS__, 'settings_capability'));
    add_filter('option_page_capability_' . self::STORE_OPTION_GROUP, array(__CLASS__, 'settings_capability'));
  }

  public static function sync_roles() {
    $synced_version = get_option(self::ROLE_SYNC_OPTION_KEY, '');
    if ($synced_version === self::PLUGIN_VERSION) {
      return;
    }

    self::ensure_roles();
    update_option(self::ROLE_SYNC_OPTION_KEY, self::PLUGIN_VERSION, false);
  }

  public static function activate() {
    self::register_post_type();
    self::register_post_meta_fields();
    self::ensure_roles();
    update_option(self::ROLE_SYNC_OPTION_KEY, self::PLUGIN_VERSION, false);
    self::seed_default_options();
    flush_rewrite_rules(false);
  }

  public static function deactivate() {
    flush_rewrite_rules(false);
  }

  public static function register_post_type() {
    register_post_type(
      self::CPT_KEY,
      array(
        'labels' => array(
          'name' => __('Artworks', 'derinstudio-control-center'),
          'singular_name' => __('Artwork', 'derinstudio-control-center'),
          'add_new_item' => __('Add New Artwork', 'derinstudio-control-center'),
          'edit_item' => __('Edit Artwork', 'derinstudio-control-center'),
          'new_item' => __('New Artwork', 'derinstudio-control-center'),
          'view_item' => __('View Artwork', 'derinstudio-control-center'),
          'search_items' => __('Search Artworks', 'derinstudio-control-center'),
        ),
        'public' => false,
        'show_ui' => true,
        'show_in_menu' => false,
        'show_in_rest' => true,
        'menu_icon' => 'dashicons-format-image',
        'supports' => array('title', 'thumbnail'),
        'rewrite' => false,
        'has_archive' => false,
        'capability_type' => array('ds_artwork', 'ds_artworks'),
        'map_meta_cap' => true,
      )
    );

    register_post_type(
      self::INQUIRY_CPT_KEY,
      array(
        'labels' => array(
          'name' => __('Inquiries', 'derinstudio-control-center'),
          'singular_name' => __('Inquiry', 'derinstudio-control-center'),
          'edit_item' => __('View Inquiry', 'derinstudio-control-center'),
          'search_items' => __('Search Inquiries', 'derinstudio-control-center'),
        ),
        'public' => false,
        'show_ui' => true,
        'show_in_menu' => false,
        'show_in_rest' => false,
        'supports' => array('title', 'editor'),
        'rewrite' => false,
        'has_archive' => false,
        'capability_type' => array('ds_inquiry', 'ds_inquiries'),
        'capabilities' => array(
          'create_posts' => 'do_not_allow',
        ),
        'map_meta_cap' => true,
      )
    );

    register_post_type(
      self::BOOKING_CPT_KEY,
      array(
        'labels' => array(
          'name' => __('Bookings', 'derinstudio-control-center'),
          'singular_name' => __('Booking', 'derinstudio-control-center'),
          'edit_item' => __('View Booking', 'derinstudio-control-center'),
          'search_items' => __('Search Bookings', 'derinstudio-control-center'),
        ),
        'public' => false,
        'show_ui' => true,
        'show_in_menu' => false,
        'show_in_rest' => false,
        'supports' => array('title', 'editor'),
        'rewrite' => false,
        'has_archive' => false,
        'capability_type' => array('ds_booking', 'ds_bookings'),
        'capabilities' => array(
          'create_posts' => 'do_not_allow',
        ),
        'map_meta_cap' => true,
      )
    );
  }

  public static function register_post_meta_fields() {
    $fields = array(
      'ds_artwork_id' => array('type' => 'string'),
      'ds_artwork_src' => array('type' => 'string'),
      'ds_artwork_alt' => array('type' => 'string'),
      'ds_artwork_collection' => array('type' => 'string'),
      'ds_artwork_gallery_group' => array('type' => 'string'),
      'ds_artwork_featured' => array('type' => 'boolean'),
    );

    foreach ($fields as $key => $args) {
      register_post_meta(
        self::CPT_KEY,
        $key,
        array(
          'single' => true,
          'type' => $args['type'],
          'show_in_rest' => false,
          'auth_callback' => function () {
            return current_user_can('edit_ds_artworks');
          },
          'sanitize_callback' => array(__CLASS__, 'sanitize_meta_value'),
        )
      );
    }
  }

  public static function sanitize_meta_value($value) {
    if (is_bool($value)) {
      return (bool) $value;
    }

    return sanitize_text_field(wp_unslash((string) $value));
  }

  public static function register_rest_routes() {
    register_rest_route(
      'derinstudio/v1',
      '/bootstrap',
      array(
        'methods' => WP_REST_Server::READABLE,
        'permission_callback' => '__return_true',
        'callback' => array(__CLASS__, 'rest_bootstrap_payload'),
      )
    );

    register_rest_route(
      'derinstudio/v1',
      '/inquiries',
      array(
        'methods' => WP_REST_Server::CREATABLE,
        'permission_callback' => '__return_true',
        'callback' => array(__CLASS__, 'rest_create_inquiry'),
      )
    );

    register_rest_route(
      'derinstudio/v1',
      '/bookings',
      array(
        'methods' => WP_REST_Server::CREATABLE,
        'permission_callback' => '__return_true',
        'callback' => array(__CLASS__, 'rest_create_booking'),
      )
    );
  }

  public static function rest_bootstrap_payload() {
    $site_settings = wp_parse_args(self::get_site_settings_option(), self::default_site_settings());
    $store_settings = wp_parse_args(self::get_store_settings_option(), self::default_store_settings());
    $gallery_groups = self::get_gallery_groups_option();

    $payload = array(
      'ok' => true,
      'site_settings' => $site_settings,
      'store_settings' => $store_settings,
      'gallery_groups' => $gallery_groups,
      'artworks' => self::build_artworks_payload(),
    );

    return rest_ensure_response($payload);
  }

  public static function register_admin_pages() {
    add_menu_page(
      __('DerinStudio', 'derinstudio-control-center'),
      __('DerinStudio', 'derinstudio-control-center'),
      'edit_ds_artworks',
      'ds-control-center',
      array(__CLASS__, 'render_site_settings_page'),
      'dashicons-admin-generic',
      30
    );

    add_submenu_page(
      'ds-control-center',
      __('Site Settings', 'derinstudio-control-center'),
      __('Site Settings', 'derinstudio-control-center'),
      'edit_ds_artworks',
      'ds-control-center',
      array(__CLASS__, 'render_site_settings_page')
    );

    add_submenu_page(
      'ds-control-center',
      __('Store Settings', 'derinstudio-control-center'),
      __('Store Settings', 'derinstudio-control-center'),
      'edit_ds_artworks',
      'ds-store-settings',
      array(__CLASS__, 'render_store_settings_page')
    );

    add_submenu_page(
      'ds-control-center',
      __('Artworks', 'derinstudio-control-center'),
      __('Artworks', 'derinstudio-control-center'),
      'edit_ds_artworks',
      'edit.php?post_type=' . self::CPT_KEY
    );

    add_submenu_page(
      'ds-control-center',
      __('Import Prints', 'derinstudio-control-center'),
      __('Import Prints', 'derinstudio-control-center'),
      'edit_ds_artworks',
      'ds-import-prints',
      array(__CLASS__, 'render_import_prints_page')
    );

    add_submenu_page(
      'ds-control-center',
      __('Inquiries', 'derinstudio-control-center'),
      __('Inquiries', 'derinstudio-control-center'),
      'edit_ds_inquiries',
      'edit.php?post_type=' . self::INQUIRY_CPT_KEY
    );

    add_submenu_page(
      'ds-control-center',
      __('Bookings', 'derinstudio-control-center'),
      __('Bookings', 'derinstudio-control-center'),
      'edit_ds_bookings',
      'edit.php?post_type=' . self::BOOKING_CPT_KEY
    );
  }

  public static function trim_admin_menu_for_client() {
    if (!current_user_can('edit_ds_artworks')) {
      return;
    }

    if (current_user_can('manage_options')) {
      return;
    }

    remove_menu_page('index.php');
    remove_menu_page('edit.php');
    remove_menu_page('edit-comments.php');
    remove_menu_page('themes.php');
    remove_menu_page('plugins.php');
    remove_menu_page('users.php');
    remove_menu_page('tools.php');
    remove_menu_page('options-general.php');
  }

  public static function register_settings() {
    register_setting(
      self::SITE_OPTION_GROUP,
      self::SITE_OPTION_KEY,
      array(
        'type' => 'object',
        'sanitize_callback' => array(__CLASS__, 'sanitize_site_settings'),
        'default' => self::default_site_settings(),
      )
    );

    register_setting(
      self::STORE_OPTION_GROUP,
      self::STORE_OPTION_KEY,
      array(
        'type' => 'object',
        'sanitize_callback' => array(__CLASS__, 'sanitize_store_settings'),
        'default' => self::default_store_settings(),
      )
    );

    register_setting(
      self::STORE_OPTION_GROUP,
      self::GALLERY_OPTION_KEY,
      array(
        'type' => 'array',
        'sanitize_callback' => array(__CLASS__, 'sanitize_gallery_groups_textarea'),
        'default' => array(),
      )
    );
  }

  public static function settings_capability($default_cap = 'manage_options') {
    return 'edit_ds_artworks';
  }

  public static function render_site_settings_page() {
    if (!current_user_can('edit_ds_artworks')) {
      wp_die(esc_html__('You do not have permission to view this page.', 'derinstudio-control-center'));
    }

    $settings = wp_parse_args(self::get_site_settings_option(), self::default_site_settings());
    $hours_text = self::hours_to_text($settings['hours_by_day']);
    $preloader_images = self::urls_to_text($settings['preloader_images']);
    ?>
    <div class="wrap">
      <h1><?php esc_html_e('DerinStudio Site Settings', 'derinstudio-control-center'); ?></h1>
      <p><?php esc_html_e('These values feed your static website via /wordpress/wp-json/derinstudio/v1/bootstrap.', 'derinstudio-control-center'); ?></p>
      <form method="post" action="options.php">
        <?php settings_fields(self::SITE_OPTION_GROUP); ?>
        <table class="form-table" role="presentation">
          <tbody>
            <tr>
              <th scope="row"><label for="ds-studio-email"><?php esc_html_e('Studio Email', 'derinstudio-control-center'); ?></label></th>
              <td><input id="ds-studio-email" class="regular-text" type="email" name="<?php echo esc_attr(self::SITE_OPTION_KEY); ?>[studio_email]" value="<?php echo esc_attr($settings['studio_email']); ?>" /></td>
            </tr>
            <tr>
              <th scope="row"><label for="ds-phone"><?php esc_html_e('Phone', 'derinstudio-control-center'); ?></label></th>
              <td><input id="ds-phone" class="regular-text" type="text" name="<?php echo esc_attr(self::SITE_OPTION_KEY); ?>[phone]" value="<?php echo esc_attr($settings['phone']); ?>" /></td>
            </tr>
            <tr>
              <th scope="row"><label for="ds-location"><?php esc_html_e('Location', 'derinstudio-control-center'); ?></label></th>
              <td><input id="ds-location" class="regular-text" type="text" name="<?php echo esc_attr(self::SITE_OPTION_KEY); ?>[location]" value="<?php echo esc_attr($settings['location']); ?>" /></td>
            </tr>
            <tr>
              <th scope="row"><label for="ds-booking-cta"><?php esc_html_e('Booking Button Text', 'derinstudio-control-center'); ?></label></th>
              <td><input id="ds-booking-cta" class="regular-text" type="text" name="<?php echo esc_attr(self::SITE_OPTION_KEY); ?>[booking_cta]" value="<?php echo esc_attr($settings['booking_cta']); ?>" /></td>
            </tr>
            <tr>
              <th scope="row"><label for="ds-instagram-url"><?php esc_html_e('Instagram URL', 'derinstudio-control-center'); ?></label></th>
              <td><input id="ds-instagram-url" class="regular-text" type="url" name="<?php echo esc_attr(self::SITE_OPTION_KEY); ?>[instagram_url]" value="<?php echo esc_attr($settings['instagram_url']); ?>" /></td>
            </tr>
            <tr>
              <th scope="row"><label for="ds-footer-text"><?php esc_html_e('Footer Text', 'derinstudio-control-center'); ?></label></th>
              <td><input id="ds-footer-text" class="regular-text" type="text" name="<?php echo esc_attr(self::SITE_OPTION_KEY); ?>[footer_text]" value="<?php echo esc_attr($settings['footer_text']); ?>" /></td>
            </tr>
            <tr>
              <th scope="row"><label for="ds-privacy-text"><?php esc_html_e('Privacy Link Text (Optional)', 'derinstudio-control-center'); ?></label></th>
              <td><input id="ds-privacy-text" class="regular-text" type="text" name="<?php echo esc_attr(self::SITE_OPTION_KEY); ?>[privacy_text]" value="<?php echo esc_attr($settings['privacy_text']); ?>" /></td>
            </tr>
            <tr>
              <th scope="row"><label for="ds-legal-text"><?php esc_html_e('Legal Link Text (Optional)', 'derinstudio-control-center'); ?></label></th>
              <td><input id="ds-legal-text" class="regular-text" type="text" name="<?php echo esc_attr(self::SITE_OPTION_KEY); ?>[legal_text]" value="<?php echo esc_attr($settings['legal_text']); ?>" /></td>
            </tr>
            <tr>
              <th scope="row"><label for="ds-hours-by-day"><?php esc_html_e('Hours By Day', 'derinstudio-control-center'); ?></label></th>
              <td>
                <textarea id="ds-hours-by-day" class="large-text code" rows="8" name="<?php echo esc_attr(self::SITE_OPTION_KEY); ?>[hours_by_day]"><?php echo esc_textarea($hours_text); ?></textarea>
                <p class="description"><?php esc_html_e('One line per day in format: Day|Hours. Example: Monday|9am-5pm', 'derinstudio-control-center'); ?></p>
              </td>
            </tr>
            <tr>
              <th scope="row"><label for="ds-preloader-images"><?php esc_html_e('Preloader Images', 'derinstudio-control-center'); ?></label></th>
              <td>
                <textarea id="ds-preloader-images" class="large-text code" rows="6" name="<?php echo esc_attr(self::SITE_OPTION_KEY); ?>[preloader_images]"><?php echo esc_textarea($preloader_images); ?></textarea>
                <p class="description"><?php esc_html_e('One absolute image URL per line.', 'derinstudio-control-center'); ?></p>
              </td>
            </tr>
          </tbody>
        </table>
        <?php submit_button(__('Save Site Settings', 'derinstudio-control-center')); ?>
      </form>
    </div>
    <?php
  }

  public static function render_store_settings_page() {
    if (!current_user_can('edit_ds_artworks')) {
      wp_die(esc_html__('You do not have permission to view this page.', 'derinstudio-control-center'));
    }

    $settings = wp_parse_args(self::get_store_settings_option(), self::default_store_settings());
    $gallery_lines = self::gallery_groups_to_text(self::get_gallery_groups_option());
    ?>
    <div class="wrap">
      <h1><?php esc_html_e('DerinStudio Store Settings', 'derinstudio-control-center'); ?></h1>
      <p><?php esc_html_e('Only update values you actively use. Leave fields unchanged to keep defaults stable.', 'derinstudio-control-center'); ?></p>
      <form method="post" action="options.php">
        <?php settings_fields(self::STORE_OPTION_GROUP); ?>
        <table class="form-table" role="presentation">
          <tbody>
            <tr>
              <th scope="row"><label for="ds-rate-per-sqin"><?php esc_html_e('Rate Per Sq/In (cents)', 'derinstudio-control-center'); ?></label></th>
              <td><input id="ds-rate-per-sqin" class="small-text" type="number" min="1" step="1" name="<?php echo esc_attr(self::STORE_OPTION_KEY); ?>[rate_per_sq_in]" value="<?php echo esc_attr((string) $settings['rate_per_sq_in']); ?>" /></td>
            </tr>
            <tr>
              <th scope="row"><label for="ds-free-shipping"><?php esc_html_e('Free Shipping Threshold (cents)', 'derinstudio-control-center'); ?></label></th>
              <td><input id="ds-free-shipping" class="small-text" type="number" min="0" step="1" name="<?php echo esc_attr(self::STORE_OPTION_KEY); ?>[free_shipping_threshold]" value="<?php echo esc_attr((string) $settings['free_shipping_threshold']); ?>" /></td>
            </tr>
            <tr>
              <th scope="row"><label for="ds-standard-sizes"><?php esc_html_e('Standard Sizes', 'derinstudio-control-center'); ?></label></th>
              <td>
                <textarea id="ds-standard-sizes" class="large-text code" rows="6" name="<?php echo esc_attr(self::STORE_OPTION_KEY); ?>[size_presets][standard]"><?php echo esc_textarea(self::sizes_to_text($settings['size_presets']['standard'])); ?></textarea>
                <p class="description"><?php esc_html_e('One line per size: WIDTHxHEIGHT|LABEL. Example: 12x18|12x18', 'derinstudio-control-center'); ?></p>
              </td>
            </tr>
            <tr>
              <th scope="row"><label for="ds-portrait-sizes"><?php esc_html_e('Portrait Sizes', 'derinstudio-control-center'); ?></label></th>
              <td>
                <textarea id="ds-portrait-sizes" class="large-text code" rows="4" name="<?php echo esc_attr(self::STORE_OPTION_KEY); ?>[size_presets][portrait]"><?php echo esc_textarea(self::sizes_to_text($settings['size_presets']['portrait'])); ?></textarea>
              </td>
            </tr>
            <tr>
              <th scope="row"><label for="ds-pano-sizes"><?php esc_html_e('Panorama Sizes', 'derinstudio-control-center'); ?></label></th>
              <td>
                <textarea id="ds-pano-sizes" class="large-text code" rows="4" name="<?php echo esc_attr(self::STORE_OPTION_KEY); ?>[size_presets][pano]"><?php echo esc_textarea(self::sizes_to_text($settings['size_presets']['pano'])); ?></textarea>
              </td>
            </tr>
            <tr>
              <th scope="row"><label for="ds-shipping-methods"><?php esc_html_e('Shipping Methods', 'derinstudio-control-center'); ?></label></th>
              <td>
                <textarea id="ds-shipping-methods" class="large-text code" rows="6" name="<?php echo esc_attr(self::STORE_OPTION_KEY); ?>[shipping_methods]"><?php echo esc_textarea(self::shipping_methods_to_text($settings['shipping_methods'])); ?></textarea>
                <p class="description"><?php esc_html_e('One line: code|Label|price_cents. Example: standard|Standard Shipping|0', 'derinstudio-control-center'); ?></p>
              </td>
            </tr>
            <tr>
              <th scope="row"><label for="ds-gallery-groups"><?php esc_html_e('Gallery Groups (Optional)', 'derinstudio-control-center'); ?></label></th>
              <td>
                <textarea id="ds-gallery-groups" class="large-text code" rows="8" name="<?php echo esc_attr(self::GALLERY_OPTION_KEY); ?>"><?php echo esc_textarea($gallery_lines); ?></textarea>
                <p class="description"><?php esc_html_e('One line: CODE|Name|wallImageURL|overlayStart|overlayEnd|spotlightAlpha', 'derinstudio-control-center'); ?></p>
              </td>
            </tr>
          </tbody>
        </table>
        <?php submit_button(__('Save Store Settings', 'derinstudio-control-center')); ?>
      </form>
    </div>
    <?php
  }

  public static function render_import_prints_page() {
    if (!current_user_can('edit_ds_artworks')) {
      wp_die(esc_html__('You do not have permission to view this page.', 'derinstudio-control-center'));
    }

    $default_import_url = self::site_root_url('/prints.json');
    $notice = self::consume_import_notice();
    ?>
    <div class="wrap">
      <h1><?php esc_html_e('Import Prints', 'derinstudio-control-center'); ?></h1>
      <p><?php esc_html_e('Import prints.json records into DerinStudio Artworks. Existing items are updated by Artwork ID.', 'derinstudio-control-center'); ?></p>

      <?php if (is_array($notice)) : ?>
        <div class="notice <?php echo esc_attr($notice['type'] === 'error' ? 'notice-error' : 'notice-success'); ?> is-dismissible">
          <p><?php echo esc_html((string) $notice['message']); ?></p>
          <?php if (!empty($notice['details']) && is_array($notice['details'])) : ?>
            <ul style="margin-left:1.5em; list-style:disc;">
              <?php foreach ($notice['details'] as $detail) : ?>
                <li><?php echo esc_html((string) $detail); ?></li>
              <?php endforeach; ?>
            </ul>
          <?php endif; ?>
        </div>
      <?php endif; ?>

      <form method="post" action="<?php echo esc_url(admin_url('admin-post.php')); ?>">
        <?php wp_nonce_field('ds_import_prints_action', 'ds_import_prints_nonce'); ?>
        <input type="hidden" name="action" value="ds_import_prints" />

        <table class="form-table" role="presentation">
          <tbody>
            <tr>
              <th scope="row"><label for="ds-import-url"><?php esc_html_e('Remote prints.json URL', 'derinstudio-control-center'); ?></label></th>
              <td>
                <input id="ds-import-url" class="regular-text code" type="url" name="ds_import_url" value="<?php echo esc_attr($default_import_url); ?>" />
                <p class="description"><?php esc_html_e('Used when clicking "Import from URL".', 'derinstudio-control-center'); ?></p>
              </td>
            </tr>
            <tr>
              <th scope="row"><label for="ds-import-json"><?php esc_html_e('Paste JSON (Optional)', 'derinstudio-control-center'); ?></label></th>
              <td>
                <textarea id="ds-import-json" class="large-text code" rows="12" name="ds_import_json" placeholder="<?php echo esc_attr('[{"id":"print-01","title":"Print 01","src":"portfolio/print-01.jpg"}]'); ?>"></textarea>
                <p class="description"><?php esc_html_e('Used when clicking "Import from Pasted JSON".', 'derinstudio-control-center'); ?></p>
              </td>
            </tr>
          </tbody>
        </table>

        <p class="submit">
          <button class="button button-primary" type="submit" name="ds_import_mode" value="remote"><?php esc_html_e('Import from URL', 'derinstudio-control-center'); ?></button>
          <button class="button" type="submit" name="ds_import_mode" value="paste"><?php esc_html_e('Import from Pasted JSON', 'derinstudio-control-center'); ?></button>
        </p>
      </form>
    </div>
    <?php
  }

  public static function handle_import_prints() {
    if (!current_user_can('edit_ds_artworks')) {
      wp_die(esc_html__('You do not have permission to import prints.', 'derinstudio-control-center'));
    }

    if (!isset($_POST['ds_import_prints_nonce']) || !wp_verify_nonce(sanitize_text_field(wp_unslash($_POST['ds_import_prints_nonce'])), 'ds_import_prints_action')) {
      wp_die(esc_html__('Invalid import request.', 'derinstudio-control-center'));
    }

    $mode = isset($_POST['ds_import_mode']) ? sanitize_key(wp_unslash($_POST['ds_import_mode'])) : 'remote';
    $json_payload = '';

    if ($mode === 'paste') {
      $json_payload = isset($_POST['ds_import_json']) ? (string) wp_unslash($_POST['ds_import_json']) : '';
      if (trim($json_payload) === '') {
        self::set_import_notice(
          array(
            'type' => 'error',
            'message' => __('Pasted JSON is empty.', 'derinstudio-control-center'),
            'details' => array(),
          )
        );
        self::redirect_to_import_page();
      }
    } else {
      $import_url = isset($_POST['ds_import_url']) ? esc_url_raw(wp_unslash($_POST['ds_import_url'])) : self::site_root_url('/prints.json');
      if ($import_url === '') {
        $import_url = self::site_root_url('/prints.json');
      }

      $response = wp_remote_get(
        $import_url,
        array(
          'timeout' => 15,
          'redirection' => 3,
        )
      );

      if (is_wp_error($response)) {
        self::set_import_notice(
          array(
            'type' => 'error',
            'message' => __('Unable to fetch prints JSON from URL.', 'derinstudio-control-center'),
            'details' => array($response->get_error_message()),
          )
        );
        self::redirect_to_import_page();
      }

      $status_code = (int) wp_remote_retrieve_response_code($response);
      if ($status_code < 200 || $status_code >= 300) {
        self::set_import_notice(
          array(
            'type' => 'error',
            'message' => __('Remote prints JSON URL returned an unexpected status code.', 'derinstudio-control-center'),
            'details' => array('HTTP ' . $status_code),
          )
        );
        self::redirect_to_import_page();
      }

      $json_payload = (string) wp_remote_retrieve_body($response);
    }

    $rows = json_decode($json_payload, true);
    if (!is_array($rows)) {
      self::set_import_notice(
        array(
          'type' => 'error',
          'message' => __('JSON payload must be an array of print records.', 'derinstudio-control-center'),
          'details' => array(),
        )
      );
      self::redirect_to_import_page();
    }

    $result = self::import_print_rows($rows);
    $notice_details = array();
    if (!empty($result['errors'])) {
      $notice_details = array_slice($result['errors'], 0, 8);
    }

    $message = sprintf(
      /* translators: 1: imported rows, 2: created, 3: updated, 4: skipped */
      __('Import complete. Processed: %1$d. Created: %2$d. Updated: %3$d. Skipped: %4$d.', 'derinstudio-control-center'),
      (int) $result['processed'],
      (int) $result['created'],
      (int) $result['updated'],
      (int) $result['skipped']
    );

    self::set_import_notice(
      array(
        'type' => 'success',
        'message' => $message,
        'details' => $notice_details,
      )
    );

    self::redirect_to_import_page();
  }

  public static function register_artwork_meta_boxes() {
    add_meta_box(
      'ds-artwork-fields',
      __('Artwork Settings', 'derinstudio-control-center'),
      array(__CLASS__, 'render_artwork_meta_box'),
      self::CPT_KEY,
      'normal',
      'high'
    );

    add_meta_box(
      'ds-inquiry-fields',
      __('Inquiry Details', 'derinstudio-control-center'),
      array(__CLASS__, 'render_inquiry_meta_box'),
      self::INQUIRY_CPT_KEY,
      'normal',
      'high'
    );

    add_meta_box(
      'ds-booking-fields',
      __('Booking Details', 'derinstudio-control-center'),
      array(__CLASS__, 'render_booking_meta_box'),
      self::BOOKING_CPT_KEY,
      'normal',
      'high'
    );
  }

  public static function render_artwork_meta_box($post) {
    wp_nonce_field('ds_artwork_meta_nonce', 'ds_artwork_meta_nonce');
    $meta = array(
      'ds_artwork_id' => get_post_meta($post->ID, 'ds_artwork_id', true),
      'ds_artwork_src' => get_post_meta($post->ID, 'ds_artwork_src', true),
      'ds_artwork_alt' => get_post_meta($post->ID, 'ds_artwork_alt', true),
      'ds_artwork_collection' => get_post_meta($post->ID, 'ds_artwork_collection', true),
      'ds_artwork_gallery_group' => get_post_meta($post->ID, 'ds_artwork_gallery_group', true),
      'ds_artwork_featured' => get_post_meta($post->ID, 'ds_artwork_featured', true),
    );
    ?>
    <p>
      <label for="ds-artwork-id"><strong><?php esc_html_e('Artwork ID', 'derinstudio-control-center'); ?></strong></label><br />
      <input id="ds-artwork-id" class="regular-text" type="text" name="ds_artwork_id" value="<?php echo esc_attr((string) $meta['ds_artwork_id']); ?>" />
      <span class="description"><?php esc_html_e('Optional. Leave empty to use the post slug.', 'derinstudio-control-center'); ?></span>
    </p>
    <p>
      <label for="ds-artwork-src"><strong><?php esc_html_e('Image URL Override', 'derinstudio-control-center'); ?></strong></label><br />
      <input id="ds-artwork-src" class="large-text" type="url" name="ds_artwork_src" value="<?php echo esc_attr((string) $meta['ds_artwork_src']); ?>" />
      <span class="description"><?php esc_html_e('Optional. Leave empty to use Featured Image.', 'derinstudio-control-center'); ?></span>
    </p>
    <p>
      <label for="ds-artwork-alt"><strong><?php esc_html_e('Alt Text', 'derinstudio-control-center'); ?></strong></label><br />
      <input id="ds-artwork-alt" class="large-text" type="text" name="ds_artwork_alt" value="<?php echo esc_attr((string) $meta['ds_artwork_alt']); ?>" />
    </p>
    <p>
      <label for="ds-artwork-collection"><strong><?php esc_html_e('Collection', 'derinstudio-control-center'); ?></strong></label><br />
      <input id="ds-artwork-collection" class="regular-text" type="text" name="ds_artwork_collection" value="<?php echo esc_attr((string) $meta['ds_artwork_collection']); ?>" />
    </p>
    <p>
      <label for="ds-artwork-gallery-group"><strong><?php esc_html_e('Gallery Group Code', 'derinstudio-control-center'); ?></strong></label><br />
      <input id="ds-artwork-gallery-group" class="small-text" type="text" name="ds_artwork_gallery_group" value="<?php echo esc_attr((string) $meta['ds_artwork_gallery_group']); ?>" />
      <span class="description"><?php esc_html_e('Example: G1, G2, G3, G4', 'derinstudio-control-center'); ?></span>
    </p>
    <p>
      <label for="ds-artwork-featured">
        <input id="ds-artwork-featured" type="checkbox" name="ds_artwork_featured" value="1" <?php checked((string) $meta['ds_artwork_featured'], '1'); ?> />
        <strong><?php esc_html_e('Featured Artwork', 'derinstudio-control-center'); ?></strong>
      </label>
    </p>
    <?php
  }

  public static function render_inquiry_meta_box($post) {
    $email = sanitize_email((string) get_post_meta($post->ID, 'ds_inquiry_email', true));
    $phone = sanitize_text_field((string) get_post_meta($post->ID, 'ds_inquiry_phone', true));
    $inquiry_type = sanitize_text_field((string) get_post_meta($post->ID, 'ds_inquiry_type', true));
    ?>
    <table class="form-table" role="presentation">
      <tbody>
        <tr>
          <th scope="row"><?php esc_html_e('Type', 'derinstudio-control-center'); ?></th>
          <td><?php echo esc_html($inquiry_type !== '' ? ucfirst($inquiry_type) : '-'); ?></td>
        </tr>
        <tr>
          <th scope="row"><?php esc_html_e('Email', 'derinstudio-control-center'); ?></th>
          <td>
            <?php if ($email !== '') : ?>
              <a href="<?php echo esc_url('mailto:' . $email); ?>"><?php echo esc_html($email); ?></a>
            <?php else : ?>
              -
            <?php endif; ?>
          </td>
        </tr>
        <tr>
          <th scope="row"><?php esc_html_e('Phone', 'derinstudio-control-center'); ?></th>
          <td><?php echo esc_html($phone !== '' ? $phone : '-'); ?></td>
        </tr>
      </tbody>
    </table>
    <p class="description"><?php esc_html_e('The main message body appears in the editor below.', 'derinstudio-control-center'); ?></p>
    <?php
  }

  public static function render_booking_meta_box($post) {
    $email = sanitize_email((string) get_post_meta($post->ID, 'ds_booking_email', true));
    $phone = sanitize_text_field((string) get_post_meta($post->ID, 'ds_booking_phone', true));
    $shoot_type = sanitize_text_field((string) get_post_meta($post->ID, 'ds_booking_shoot_type', true));
    $preferred_date = sanitize_text_field((string) get_post_meta($post->ID, 'ds_booking_preferred_date', true));
    $preferred_time = sanitize_text_field((string) get_post_meta($post->ID, 'ds_booking_preferred_time', true));
    $location = sanitize_text_field((string) get_post_meta($post->ID, 'ds_booking_location', true));
    ?>
    <table class="form-table" role="presentation">
      <tbody>
        <tr>
          <th scope="row"><?php esc_html_e('Email', 'derinstudio-control-center'); ?></th>
          <td>
            <?php if ($email !== '') : ?>
              <a href="<?php echo esc_url('mailto:' . $email); ?>"><?php echo esc_html($email); ?></a>
            <?php else : ?>
              -
            <?php endif; ?>
          </td>
        </tr>
        <tr>
          <th scope="row"><?php esc_html_e('Phone', 'derinstudio-control-center'); ?></th>
          <td><?php echo esc_html($phone !== '' ? $phone : '-'); ?></td>
        </tr>
        <tr>
          <th scope="row"><?php esc_html_e('Shoot Type', 'derinstudio-control-center'); ?></th>
          <td><?php echo esc_html($shoot_type !== '' ? $shoot_type : '-'); ?></td>
        </tr>
        <tr>
          <th scope="row"><?php esc_html_e('Preferred Date', 'derinstudio-control-center'); ?></th>
          <td><?php echo esc_html($preferred_date !== '' ? $preferred_date : '-'); ?></td>
        </tr>
        <tr>
          <th scope="row"><?php esc_html_e('Preferred Time', 'derinstudio-control-center'); ?></th>
          <td><?php echo esc_html($preferred_time !== '' ? $preferred_time : '-'); ?></td>
        </tr>
        <tr>
          <th scope="row"><?php esc_html_e('Location', 'derinstudio-control-center'); ?></th>
          <td><?php echo esc_html($location !== '' ? $location : '-'); ?></td>
        </tr>
      </tbody>
    </table>
    <p class="description"><?php esc_html_e('Any additional notes appear in the editor below.', 'derinstudio-control-center'); ?></p>
    <?php
  }

  public static function save_artwork_meta($post_id) {
    if (!isset($_POST['ds_artwork_meta_nonce'])) {
      return;
    }

    if (!wp_verify_nonce(sanitize_text_field(wp_unslash($_POST['ds_artwork_meta_nonce'])), 'ds_artwork_meta_nonce')) {
      return;
    }

    if (defined('DOING_AUTOSAVE') && DOING_AUTOSAVE) {
      return;
    }

    if (!current_user_can('edit_post', $post_id)) {
      return;
    }

    $values = array(
      'ds_artwork_id' => isset($_POST['ds_artwork_id']) ? sanitize_text_field(wp_unslash($_POST['ds_artwork_id'])) : '',
      'ds_artwork_src' => isset($_POST['ds_artwork_src']) ? esc_url_raw(wp_unslash($_POST['ds_artwork_src'])) : '',
      'ds_artwork_alt' => isset($_POST['ds_artwork_alt']) ? sanitize_text_field(wp_unslash($_POST['ds_artwork_alt'])) : '',
      'ds_artwork_collection' => isset($_POST['ds_artwork_collection']) ? sanitize_text_field(wp_unslash($_POST['ds_artwork_collection'])) : '',
      'ds_artwork_gallery_group' => isset($_POST['ds_artwork_gallery_group']) ? strtoupper(sanitize_text_field(wp_unslash($_POST['ds_artwork_gallery_group']))) : '',
      'ds_artwork_featured' => isset($_POST['ds_artwork_featured']) ? '1' : '0',
    );

    foreach ($values as $key => $value) {
      if ($value === '') {
        delete_post_meta($post_id, $key);
      } else {
        update_post_meta($post_id, $key, $value);
      }
    }
  }

  public static function filter_artwork_columns($columns) {
    $columns['ds_group'] = __('Group', 'derinstudio-control-center');
    $columns['ds_featured'] = __('Featured', 'derinstudio-control-center');
    return $columns;
  }

  public static function render_artwork_column($column, $post_id) {
    if ($column === 'ds_group') {
      $group = get_post_meta($post_id, 'ds_artwork_gallery_group', true);
      echo esc_html($group ? strtoupper((string) $group) : '-');
      return;
    }

    if ($column === 'ds_featured') {
      $featured = get_post_meta($post_id, 'ds_artwork_featured', true);
      echo $featured === '1' ? esc_html__('Yes', 'derinstudio-control-center') : '-';
    }
  }

  public static function filter_inquiry_columns($columns) {
    $out = array(
      'cb' => isset($columns['cb']) ? $columns['cb'] : '<input type="checkbox" />',
      'title' => __('Name', 'derinstudio-control-center'),
      'ds_inquiry_type' => __('Type', 'derinstudio-control-center'),
      'ds_inquiry_email' => __('Email', 'derinstudio-control-center'),
      'ds_inquiry_phone' => __('Phone', 'derinstudio-control-center'),
      'date' => isset($columns['date']) ? $columns['date'] : __('Date', 'derinstudio-control-center'),
    );

    return $out;
  }

  public static function render_inquiry_column($column, $post_id) {
    if ($column === 'ds_inquiry_type') {
      $type = sanitize_text_field((string) get_post_meta($post_id, 'ds_inquiry_type', true));
      echo esc_html($type !== '' ? ucfirst($type) : '-');
      return;
    }

    if ($column === 'ds_inquiry_email') {
      $email = sanitize_email((string) get_post_meta($post_id, 'ds_inquiry_email', true));
      if ($email === '') {
        echo '-';
        return;
      }
      printf('<a href="%1$s">%2$s</a>', esc_url('mailto:' . $email), esc_html($email));
      return;
    }

    if ($column === 'ds_inquiry_phone') {
      $phone = sanitize_text_field((string) get_post_meta($post_id, 'ds_inquiry_phone', true));
      echo esc_html($phone !== '' ? $phone : '-');
    }
  }

  public static function filter_booking_columns($columns) {
    $out = array(
      'cb' => isset($columns['cb']) ? $columns['cb'] : '<input type="checkbox" />',
      'title' => __('Name', 'derinstudio-control-center'),
      'ds_booking_shoot_type' => __('Shoot Type', 'derinstudio-control-center'),
      'ds_booking_email' => __('Email', 'derinstudio-control-center'),
      'ds_booking_date' => __('Preferred Date', 'derinstudio-control-center'),
      'ds_booking_time' => __('Preferred Time', 'derinstudio-control-center'),
      'date' => isset($columns['date']) ? $columns['date'] : __('Date', 'derinstudio-control-center'),
    );

    return $out;
  }

  public static function render_booking_column($column, $post_id) {
    if ($column === 'ds_booking_shoot_type') {
      $shoot_type = sanitize_text_field((string) get_post_meta($post_id, 'ds_booking_shoot_type', true));
      echo esc_html($shoot_type !== '' ? $shoot_type : '-');
      return;
    }

    if ($column === 'ds_booking_email') {
      $email = sanitize_email((string) get_post_meta($post_id, 'ds_booking_email', true));
      if ($email === '') {
        echo '-';
        return;
      }
      printf('<a href="%1$s">%2$s</a>', esc_url('mailto:' . $email), esc_html($email));
      return;
    }

    if ($column === 'ds_booking_date') {
      $preferred_date = sanitize_text_field((string) get_post_meta($post_id, 'ds_booking_preferred_date', true));
      echo esc_html($preferred_date !== '' ? $preferred_date : '-');
      return;
    }

    if ($column === 'ds_booking_time') {
      $preferred_time = sanitize_text_field((string) get_post_meta($post_id, 'ds_booking_preferred_time', true));
      echo esc_html($preferred_time !== '' ? $preferred_time : '-');
    }
  }

  public static function rest_create_inquiry($request) {
    $data = self::get_rest_payload($request);
    $name = sanitize_text_field(isset($data['name']) ? wp_unslash((string) $data['name']) : '');
    $email = sanitize_email(isset($data['email']) ? wp_unslash((string) $data['email']) : '');
    $phone = self::sanitize_phone(isset($data['phone']) ? $data['phone'] : '');
    $inquiry_type = self::normalize_inquiry_type(isset($data['inquiry_type']) ? $data['inquiry_type'] : '');
    $message = sanitize_textarea_field(isset($data['message']) ? wp_unslash((string) $data['message']) : '');

    if ($name === '' || $message === '' || !is_email($email)) {
      return new WP_Error(
        'ds_invalid_inquiry',
        __('Please provide a valid name, email, and message.', 'derinstudio-control-center'),
        array('status' => 400)
      );
    }

    $post_id = wp_insert_post(
      array(
        'post_type' => self::INQUIRY_CPT_KEY,
        'post_status' => 'publish',
        'post_title' => $name,
        'post_content' => $message,
      ),
      true
    );

    if (is_wp_error($post_id)) {
      return new WP_Error(
        'ds_inquiry_save_failed',
        __('Unable to save inquiry right now.', 'derinstudio-control-center'),
        array('status' => 500)
      );
    }

    update_post_meta($post_id, 'ds_inquiry_email', $email);
    update_post_meta($post_id, 'ds_inquiry_phone', $phone);
    update_post_meta($post_id, 'ds_inquiry_type', $inquiry_type);

    return new WP_REST_Response(
      array(
        'ok' => true,
        'id' => (int) $post_id,
        'received_inbox' => true,
      ),
      201
    );
  }

  public static function rest_create_booking($request) {
    $data = self::get_rest_payload($request);
    $full_name = sanitize_text_field(isset($data['full_name']) ? wp_unslash((string) $data['full_name']) : '');
    $email = sanitize_email(isset($data['email']) ? wp_unslash((string) $data['email']) : '');
    $phone = self::sanitize_phone(isset($data['phone']) ? $data['phone'] : '');
    $shoot_type = sanitize_text_field(isset($data['shoot_type']) ? wp_unslash((string) $data['shoot_type']) : '');
    $preferred_date = self::sanitize_iso_date(isset($data['preferred_date']) ? $data['preferred_date'] : '');
    $preferred_time = sanitize_text_field(isset($data['preferred_time']) ? wp_unslash((string) $data['preferred_time']) : '');
    $location = sanitize_text_field(isset($data['location']) ? wp_unslash((string) $data['location']) : '');
    $notes = sanitize_textarea_field(isset($data['notes']) ? wp_unslash((string) $data['notes']) : '');

    if ($full_name === '' || !is_email($email)) {
      return new WP_Error(
        'ds_invalid_booking',
        __('Please provide a valid full name and email.', 'derinstudio-control-center'),
        array('status' => 400)
      );
    }

    $post_id = wp_insert_post(
      array(
        'post_type' => self::BOOKING_CPT_KEY,
        'post_status' => 'publish',
        'post_title' => $full_name,
        'post_content' => $notes,
      ),
      true
    );

    if (is_wp_error($post_id)) {
      return new WP_Error(
        'ds_booking_save_failed',
        __('Unable to save booking request right now.', 'derinstudio-control-center'),
        array('status' => 500)
      );
    }

    update_post_meta($post_id, 'ds_booking_email', $email);
    update_post_meta($post_id, 'ds_booking_phone', $phone);
    update_post_meta($post_id, 'ds_booking_shoot_type', $shoot_type);
    update_post_meta($post_id, 'ds_booking_preferred_date', $preferred_date);
    update_post_meta($post_id, 'ds_booking_preferred_time', $preferred_time);
    update_post_meta($post_id, 'ds_booking_location', $location);

    return new WP_REST_Response(
      array(
        'ok' => true,
        'id' => (int) $post_id,
      ),
      201
    );
  }

  private static function import_print_rows($rows) {
    $result = array(
      'processed' => 0,
      'created' => 0,
      'updated' => 0,
      'skipped' => 0,
      'errors' => array(),
    );

    foreach ($rows as $index => $row) {
      $row_number = (int) $index + 1;
      $result['processed']++;

      $normalized = self::normalize_import_row($row);
      if (!is_array($normalized)) {
        $result['skipped']++;
        $result['errors'][] = sprintf(
          /* translators: %d: row number */
          __('Row %d was invalid and skipped.', 'derinstudio-control-center'),
          $row_number
        );
        continue;
      }

      $existing_post_id = self::find_artwork_post_by_import_id($normalized['id']);
      $post_args = array(
        'post_type' => self::CPT_KEY,
        'post_status' => 'publish',
        'post_title' => $normalized['title'],
      );

      if ($existing_post_id > 0) {
        $post_args['ID'] = $existing_post_id;
      } else {
        $post_args['post_name'] = sanitize_title($normalized['id']);
        if ($normalized['created'] > 0) {
          $post_args['post_date_gmt'] = gmdate('Y-m-d H:i:s', $normalized['created']);
          $post_args['post_date'] = get_date_from_gmt($post_args['post_date_gmt']);
        }
      }

      $saved_post_id = wp_insert_post($post_args, true);
      if (is_wp_error($saved_post_id)) {
        $result['skipped']++;
        $result['errors'][] = sprintf(
          /* translators: 1: row number, 2: error */
          __('Row %1$d could not be imported: %2$s', 'derinstudio-control-center'),
          $row_number,
          $saved_post_id->get_error_message()
        );
        continue;
      }

      update_post_meta($saved_post_id, 'ds_artwork_id', $normalized['id']);
      update_post_meta($saved_post_id, 'ds_artwork_src', $normalized['src']);
      update_post_meta($saved_post_id, 'ds_artwork_alt', $normalized['alt']);
      update_post_meta($saved_post_id, 'ds_artwork_collection', $normalized['collection']);
      update_post_meta($saved_post_id, 'ds_artwork_featured', $normalized['featured'] ? '1' : '0');

      if ($normalized['gallery_group'] !== '') {
        update_post_meta($saved_post_id, 'ds_artwork_gallery_group', $normalized['gallery_group']);
      } else {
        delete_post_meta($saved_post_id, 'ds_artwork_gallery_group');
      }

      if ($existing_post_id > 0) {
        $result['updated']++;
      } else {
        $result['created']++;
      }
    }

    return $result;
  }

  private static function normalize_import_row($row) {
    if (!is_array($row)) {
      return null;
    }

    $id = sanitize_text_field(isset($row['id']) ? wp_unslash((string) $row['id']) : '');
    $title = sanitize_text_field(isset($row['title']) ? wp_unslash((string) $row['title']) : '');
    $src = isset($row['src']) ? wp_unslash((string) $row['src']) : '';
    $alt = sanitize_text_field(isset($row['alt']) ? wp_unslash((string) $row['alt']) : '');
    $collection = sanitize_text_field(isset($row['collection']) ? wp_unslash((string) $row['collection']) : '');
    $gallery_group = strtoupper(sanitize_text_field(isset($row['gallery_group']) ? wp_unslash((string) $row['gallery_group']) : ''));
    $created = isset($row['created']) ? absint($row['created']) : 0;
    $featured = false;
    if (isset($row['featured'])) {
      $parsed_featured = filter_var($row['featured'], FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE);
      $featured = $parsed_featured === null ? false : (bool) $parsed_featured;
    }

    if ($id === '' && $title !== '') {
      $id = sanitize_title($title);
    }

    if ($id === '') {
      return null;
    }

    if ($title === '') {
      $title = ucwords(str_replace(array('-', '_'), ' ', $id));
    }

    $normalized_src = self::normalize_import_src_url($src);
    if ($normalized_src === '') {
      return null;
    }

    if ($alt === '') {
      $alt = $title;
    }

    if ($collection === '') {
      $collection = 'Portfolio';
    }

    return array(
      'id' => $id,
      'title' => $title,
      'src' => $normalized_src,
      'alt' => $alt,
      'collection' => $collection,
      'featured' => $featured,
      'gallery_group' => $gallery_group,
      'created' => $created,
    );
  }

  private static function find_artwork_post_by_import_id($artwork_id) {
    $clean_id = sanitize_text_field((string) $artwork_id);
    if ($clean_id === '') {
      return 0;
    }

    $query = new WP_Query(
      array(
        'post_type' => self::CPT_KEY,
        'post_status' => array('publish', 'draft', 'pending', 'private'),
        'posts_per_page' => 1,
        'fields' => 'ids',
        'no_found_rows' => true,
        'meta_key' => 'ds_artwork_id',
        'meta_value' => $clean_id,
      )
    );

    if (!empty($query->posts[0])) {
      return (int) $query->posts[0];
    }

    $slug_query = new WP_Query(
      array(
        'post_type' => self::CPT_KEY,
        'post_status' => array('publish', 'draft', 'pending', 'private'),
        'posts_per_page' => 1,
        'fields' => 'ids',
        'no_found_rows' => true,
        'name' => sanitize_title($clean_id),
      )
    );

    if (!empty($slug_query->posts[0])) {
      return (int) $slug_query->posts[0];
    }

    return 0;
  }

  private static function normalize_import_src_url($src) {
    $raw = trim((string) $src);
    if ($raw === '') {
      return '';
    }

    if (preg_match('/^https?:\/\//i', $raw) === 1) {
      return esc_url_raw($raw);
    }

    if (substr($raw, 0, 2) === '//') {
      return esc_url_raw('https:' . $raw);
    }

    $base = self::site_root_base_url();
    if ($base === '') {
      return '';
    }

    return esc_url_raw($base . '/' . ltrim($raw, '/'));
  }

  private static function site_root_base_url() {
    $parts = wp_parse_url(home_url('/'));
    if (!is_array($parts) || empty($parts['host'])) {
      return '';
    }

    $scheme = !empty($parts['scheme']) ? $parts['scheme'] : 'https';
    $port = isset($parts['port']) ? ':' . absint($parts['port']) : '';

    return $scheme . '://' . $parts['host'] . $port;
  }

  private static function site_root_url($path = '/') {
    $base = self::site_root_base_url();
    if ($base === '') {
      return '';
    }

    return $base . '/' . ltrim((string) $path, '/');
  }

  private static function set_import_notice($notice) {
    set_transient(self::import_notice_transient_key(), $notice, 300);
  }

  private static function consume_import_notice() {
    $key = self::import_notice_transient_key();
    $notice = get_transient($key);
    delete_transient($key);
    return is_array($notice) ? $notice : null;
  }

  private static function import_notice_transient_key() {
    return self::IMPORT_NOTICE_TRANSIENT_PREFIX . get_current_user_id();
  }

  private static function redirect_to_import_page() {
    wp_safe_redirect(admin_url('admin.php?page=ds-import-prints'));
    exit;
  }

  private static function ensure_roles() {
    $caps = self::all_caps();
    $roles = array('administrator', 'editor');

    foreach ($roles as $role_key) {
      $role = get_role($role_key);
      if (!$role) {
        continue;
      }
      foreach ($caps as $cap) {
        $role->add_cap($cap);
      }
      $role->add_cap('upload_files');
    }

    if (!get_role(self::ROLE_KEY)) {
      add_role(
        self::ROLE_KEY,
        __('DerinStudio Editor', 'derinstudio-control-center'),
        array(
          'read' => true,
          'edit_posts' => true,
          'upload_files' => true,
        )
      );
    }

    $client_role = get_role(self::ROLE_KEY);
    if (!$client_role) {
      return;
    }

    foreach ($caps as $cap) {
      $client_role->add_cap($cap);
    }
  }

  private static function artwork_caps() {
    return array(
      'read',
      'read_ds_artwork',
      'read_private_ds_artworks',
      'edit_ds_artwork',
      'edit_ds_artworks',
      'edit_others_ds_artworks',
      'edit_published_ds_artworks',
      'publish_ds_artworks',
      'delete_ds_artwork',
      'delete_ds_artworks',
      'delete_others_ds_artworks',
      'delete_private_ds_artworks',
      'delete_published_ds_artworks',
    );
  }

  private static function inquiry_caps() {
    return array(
      'read',
      'read_ds_inquiry',
      'read_private_ds_inquiries',
      'edit_ds_inquiry',
      'edit_ds_inquiries',
      'edit_others_ds_inquiries',
      'edit_published_ds_inquiries',
      'publish_ds_inquiries',
      'delete_ds_inquiry',
      'delete_ds_inquiries',
      'delete_others_ds_inquiries',
      'delete_private_ds_inquiries',
      'delete_published_ds_inquiries',
    );
  }

  private static function booking_caps() {
    return array(
      'read',
      'read_ds_booking',
      'read_private_ds_bookings',
      'edit_ds_booking',
      'edit_ds_bookings',
      'edit_others_ds_bookings',
      'edit_published_ds_bookings',
      'publish_ds_bookings',
      'delete_ds_booking',
      'delete_ds_bookings',
      'delete_others_ds_bookings',
      'delete_private_ds_bookings',
      'delete_published_ds_bookings',
    );
  }

  private static function all_caps() {
    return array_values(array_unique(array_merge(self::artwork_caps(), self::inquiry_caps(), self::booking_caps())));
  }

  private static function seed_default_options() {
    if (get_option(self::SITE_OPTION_KEY, null) === null) {
      add_option(self::SITE_OPTION_KEY, self::default_site_settings());
    }

    if (get_option(self::STORE_OPTION_KEY, null) === null) {
      add_option(self::STORE_OPTION_KEY, self::default_store_settings());
    }

    if (get_option(self::GALLERY_OPTION_KEY, null) === null) {
      add_option(self::GALLERY_OPTION_KEY, array());
    }
  }

  private static function default_site_settings() {
    return array(
      'studio_email' => 'thederinstudio@gmail.com',
      'phone' => '',
      'location' => '',
      'booking_cta' => 'Book a Session',
      'instagram_url' => 'https://www.instagram.com/derincamera/',
      'footer_text' => '@2026 DerinStudio',
      'privacy_text' => '',
      'legal_text' => '',
      'hours_by_day' => array(),
      'preloader_images' => array(),
    );
  }

  private static function default_store_settings() {
    return array(
      'rate_per_sq_in' => 42,
      'free_shipping_threshold' => 10000,
      'size_presets' => array(
        'standard' => array(
          array('w' => 12, 'h' => 18, 'label' => '12x18'),
          array('w' => 16, 'h' => 20, 'label' => '16x20'),
          array('w' => 20, 'h' => 30, 'label' => '20x30'),
          array('w' => 24, 'h' => 36, 'label' => '24x36'),
        ),
        'portrait' => array(
          array('w' => 6, 'h' => 9, 'label' => '6x9'),
          array('w' => 8, 'h' => 12, 'label' => '8x12'),
        ),
        'pano' => array(
          array('w' => 5, 'h' => 15, 'label' => '5x15'),
          array('w' => 8, 'h' => 24, 'label' => '8x24'),
          array('w' => 12, 'h' => 36, 'label' => '12x36'),
        ),
      ),
      'shipping_methods' => array(),
    );
  }

  private static function get_site_settings_option() {
    $value = get_option(self::SITE_OPTION_KEY, array());
    return is_array($value) ? $value : array();
  }

  private static function get_store_settings_option() {
    $value = get_option(self::STORE_OPTION_KEY, array());
    return is_array($value) ? $value : array();
  }

  private static function get_gallery_groups_option() {
    $value = get_option(self::GALLERY_OPTION_KEY, array());
    return is_array($value) ? array_values($value) : array();
  }

  public static function sanitize_site_settings($input) {
    $raw = is_array($input) ? $input : array();
    $defaults = self::default_site_settings();

    return array(
      'studio_email' => sanitize_email(isset($raw['studio_email']) ? wp_unslash($raw['studio_email']) : $defaults['studio_email']),
      'phone' => sanitize_text_field(isset($raw['phone']) ? wp_unslash($raw['phone']) : ''),
      'location' => sanitize_text_field(isset($raw['location']) ? wp_unslash($raw['location']) : ''),
      'booking_cta' => sanitize_text_field(isset($raw['booking_cta']) ? wp_unslash($raw['booking_cta']) : $defaults['booking_cta']),
      'instagram_url' => esc_url_raw(isset($raw['instagram_url']) ? wp_unslash($raw['instagram_url']) : ''),
      'footer_text' => sanitize_text_field(isset($raw['footer_text']) ? wp_unslash($raw['footer_text']) : $defaults['footer_text']),
      'privacy_text' => sanitize_text_field(isset($raw['privacy_text']) ? wp_unslash($raw['privacy_text']) : ''),
      'legal_text' => sanitize_text_field(isset($raw['legal_text']) ? wp_unslash($raw['legal_text']) : ''),
      'hours_by_day' => self::parse_hours_text(isset($raw['hours_by_day']) ? $raw['hours_by_day'] : ''),
      'preloader_images' => self::parse_urls_text(isset($raw['preloader_images']) ? $raw['preloader_images'] : ''),
    );
  }

  public static function sanitize_store_settings($input) {
    $raw = is_array($input) ? $input : array();
    $defaults = self::default_store_settings();
    $size_presets = isset($raw['size_presets']) && is_array($raw['size_presets']) ? $raw['size_presets'] : array();

    return array(
      'rate_per_sq_in' => max(1, absint(isset($raw['rate_per_sq_in']) ? $raw['rate_per_sq_in'] : $defaults['rate_per_sq_in'])),
      'free_shipping_threshold' => max(0, absint(isset($raw['free_shipping_threshold']) ? $raw['free_shipping_threshold'] : $defaults['free_shipping_threshold'])),
      'size_presets' => array(
        'standard' => self::parse_sizes_text(isset($size_presets['standard']) ? $size_presets['standard'] : '', $defaults['size_presets']['standard']),
        'portrait' => self::parse_sizes_text(isset($size_presets['portrait']) ? $size_presets['portrait'] : '', $defaults['size_presets']['portrait']),
        'pano' => self::parse_sizes_text(isset($size_presets['pano']) ? $size_presets['pano'] : '', $defaults['size_presets']['pano']),
      ),
      'shipping_methods' => self::parse_shipping_methods_text(isset($raw['shipping_methods']) ? $raw['shipping_methods'] : ''),
    );
  }

  public static function sanitize_gallery_groups_textarea($input) {
    return self::parse_gallery_groups_text($input);
  }

  private static function get_rest_payload($request) {
    $payload = $request->get_json_params();
    if (!is_array($payload) || empty($payload)) {
      $payload = $request->get_body_params();
    }

    return is_array($payload) ? $payload : array();
  }

  private static function sanitize_phone($value) {
    $phone = sanitize_text_field(wp_unslash((string) $value));
    $sanitized = preg_replace('/[^0-9\+\-\(\)\.\s]/', '', $phone);
    return is_string($sanitized) ? trim($sanitized) : '';
  }

  private static function normalize_inquiry_type($value) {
    $type = sanitize_key(wp_unslash((string) $value));
    $allowed = array('general', 'commission', 'booking', 'store');
    if (!in_array($type, $allowed, true)) {
      return 'general';
    }

    return $type;
  }

  private static function sanitize_iso_date($value) {
    $date = sanitize_text_field(wp_unslash((string) $value));
    if ($date === '') {
      return '';
    }

    if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $date) !== 1) {
      return '';
    }

    return $date;
  }

  private static function parse_hours_text($value) {
    $lines = self::split_lines($value);
    $out = array();

    foreach ($lines as $line) {
      $parts = array_map('trim', explode('|', $line, 2));
      $day = isset($parts[0]) ? sanitize_text_field($parts[0]) : '';
      $hours = isset($parts[1]) ? sanitize_text_field($parts[1]) : '';

      if ($day === '' && $hours === '') {
        continue;
      }

      $out[] = array(
        'day' => $day,
        'hours' => $hours,
      );
    }

    return $out;
  }

  private static function parse_urls_text($value) {
    $lines = self::split_lines($value);
    $out = array();

    foreach ($lines as $line) {
      $url = esc_url_raw($line);
      if ($url === '') {
        continue;
      }
      $out[] = $url;
    }

    return $out;
  }

  private static function parse_sizes_text($value, $fallback) {
    $lines = self::split_lines($value);
    $out = array();

    foreach ($lines as $line) {
      $parts = array_map('trim', explode('|', $line, 2));
      $dims = isset($parts[0]) ? $parts[0] : '';
      $label = isset($parts[1]) ? sanitize_text_field($parts[1]) : '';

      if ($dims === '') {
        continue;
      }

      if (preg_match('/^\s*(\d+)\s*[xX]\s*(\d+)\s*$/', $dims, $matches) !== 1) {
        continue;
      }

      $w = absint($matches[1]);
      $h = absint($matches[2]);
      if ($w < 1 || $h < 1) {
        continue;
      }

      if ($label === '') {
        $label = $w . 'x' . $h;
      }

      $out[] = array(
        'w' => $w,
        'h' => $h,
        'label' => $label,
      );
    }

    if (empty($out)) {
      return $fallback;
    }

    return $out;
  }

  private static function parse_shipping_methods_text($value) {
    $lines = self::split_lines($value);
    $out = array();

    foreach ($lines as $line) {
      $parts = array_map('trim', explode('|', $line));
      $code = isset($parts[0]) ? sanitize_key($parts[0]) : '';
      $label = isset($parts[1]) ? sanitize_text_field($parts[1]) : '';
      $price = isset($parts[2]) ? max(0, absint($parts[2])) : 0;

      if ($code === '') {
        continue;
      }

      if ($label === '') {
        $label = ucfirst($code);
      }

      $out[] = array(
        'code' => $code,
        'label' => $label,
        'price_cents' => $price,
      );
    }

    return $out;
  }

  private static function parse_gallery_groups_text($value) {
    $lines = self::split_lines($value);
    $out = array();

    foreach ($lines as $line) {
      $parts = array_map('trim', explode('|', $line));
      $code = isset($parts[0]) ? strtoupper(sanitize_text_field($parts[0])) : '';
      $name = isset($parts[1]) ? sanitize_text_field($parts[1]) : '';
      $wall_image = isset($parts[2]) ? esc_url_raw($parts[2]) : '';
      $overlay_start = isset($parts[3]) ? sanitize_text_field($parts[3]) : '';
      $overlay_end = isset($parts[4]) ? sanitize_text_field($parts[4]) : '';
      $spotlight_alpha = isset($parts[5]) ? (float) $parts[5] : 0.26;

      if ($code === '' || $wall_image === '') {
        continue;
      }

      if ($name === '') {
        $name = $code;
      }

      if ($spotlight_alpha < 0) {
        $spotlight_alpha = 0;
      } elseif ($spotlight_alpha > 1) {
        $spotlight_alpha = 1;
      }

      $out[] = array(
        'code' => $code,
        'name' => $name,
        'wallImage' => $wall_image,
        'overlayStart' => $overlay_start !== '' ? $overlay_start : 'rgba(6, 10, 16, 0.08)',
        'overlayEnd' => $overlay_end !== '' ? $overlay_end : 'rgba(6, 10, 16, 0.34)',
        'spotlightAlpha' => $spotlight_alpha,
      );
    }

    return $out;
  }

  private static function split_lines($value) {
    $text = is_array($value) ? implode("\n", $value) : (string) $value;
    $text = wp_unslash($text);
    $raw_lines = preg_split('/\r\n|\r|\n/', $text);
    if (!is_array($raw_lines)) {
      return array();
    }

    $lines = array();
    foreach ($raw_lines as $raw_line) {
      $line = trim((string) $raw_line);
      if ($line === '') {
        continue;
      }
      $lines[] = $line;
    }

    return $lines;
  }

  private static function hours_to_text($hours) {
    if (!is_array($hours)) {
      return '';
    }

    $lines = array();
    foreach ($hours as $entry) {
      if (!is_array($entry)) {
        continue;
      }
      $day = isset($entry['day']) ? trim((string) $entry['day']) : '';
      $range = isset($entry['hours']) ? trim((string) $entry['hours']) : '';
      if ($day === '' && $range === '') {
        continue;
      }
      $lines[] = $day . '|' . $range;
    }

    return implode("\n", $lines);
  }

  private static function urls_to_text($urls) {
    if (!is_array($urls)) {
      return '';
    }

    $safe = array();
    foreach ($urls as $url) {
      $next = esc_url_raw((string) $url);
      if ($next === '') {
        continue;
      }
      $safe[] = $next;
    }
    return implode("\n", $safe);
  }

  private static function sizes_to_text($sizes) {
    if (!is_array($sizes)) {
      return '';
    }

    $lines = array();
    foreach ($sizes as $size) {
      if (!is_array($size)) {
        continue;
      }
      $w = absint(isset($size['w']) ? $size['w'] : 0);
      $h = absint(isset($size['h']) ? $size['h'] : 0);
      $label = sanitize_text_field(isset($size['label']) ? (string) $size['label'] : '');
      if ($w < 1 || $h < 1) {
        continue;
      }
      if ($label === '') {
        $label = $w . 'x' . $h;
      }
      $lines[] = $w . 'x' . $h . '|' . $label;
    }

    return implode("\n", $lines);
  }

  private static function shipping_methods_to_text($methods) {
    if (!is_array($methods)) {
      return '';
    }

    $lines = array();
    foreach ($methods as $method) {
      if (!is_array($method)) {
        continue;
      }
      $code = sanitize_key(isset($method['code']) ? (string) $method['code'] : '');
      $label = sanitize_text_field(isset($method['label']) ? (string) $method['label'] : '');
      $price = max(0, absint(isset($method['price_cents']) ? $method['price_cents'] : 0));
      if ($code === '') {
        continue;
      }
      if ($label === '') {
        $label = ucfirst($code);
      }
      $lines[] = $code . '|' . $label . '|' . $price;
    }

    return implode("\n", $lines);
  }

  private static function gallery_groups_to_text($groups) {
    if (!is_array($groups)) {
      return '';
    }

    $lines = array();
    foreach ($groups as $group) {
      if (!is_array($group)) {
        continue;
      }

      $code = isset($group['code']) ? strtoupper(sanitize_text_field((string) $group['code'])) : '';
      $name = isset($group['name']) ? sanitize_text_field((string) $group['name']) : '';
      $wall_image = isset($group['wallImage']) ? esc_url_raw((string) $group['wallImage']) : '';
      $overlay_start = isset($group['overlayStart']) ? sanitize_text_field((string) $group['overlayStart']) : '';
      $overlay_end = isset($group['overlayEnd']) ? sanitize_text_field((string) $group['overlayEnd']) : '';
      $spotlight_alpha = isset($group['spotlightAlpha']) ? (float) $group['spotlightAlpha'] : 0.26;

      if ($code === '' || $wall_image === '') {
        continue;
      }

      if ($name === '') {
        $name = $code;
      }

      $lines[] = implode(
        '|',
        array(
          $code,
          $name,
          $wall_image,
          $overlay_start !== '' ? $overlay_start : 'rgba(6, 10, 16, 0.08)',
          $overlay_end !== '' ? $overlay_end : 'rgba(6, 10, 16, 0.34)',
          (string) $spotlight_alpha,
        )
      );
    }

    return implode("\n", $lines);
  }

  private static function build_artworks_payload() {
    $query = new WP_Query(
      array(
        'post_type' => self::CPT_KEY,
        'post_status' => 'publish',
        'posts_per_page' => 500,
        'orderby' => 'date',
        'order' => 'DESC',
        'no_found_rows' => true,
      )
    );

    if (!$query->have_posts()) {
      return array();
    }

    $artworks = array();
    foreach ($query->posts as $post) {
      $post_id = (int) $post->ID;
      $slug = (string) $post->post_name;
      $custom_id = sanitize_text_field((string) get_post_meta($post_id, 'ds_artwork_id', true));
      $title = sanitize_text_field((string) get_the_title($post_id));
      $src_override = esc_url_raw((string) get_post_meta($post_id, 'ds_artwork_src', true));
      $featured_image = get_the_post_thumbnail_url($post_id, 'full');
      $src = $src_override !== '' ? $src_override : ($featured_image ? (string) $featured_image : '');

      if ($src === '') {
        continue;
      }

      $attachment_id = get_post_thumbnail_id($post_id);
      $attachment_alt = $attachment_id ? (string) get_post_meta($attachment_id, '_wp_attachment_image_alt', true) : '';
      $alt_meta = sanitize_text_field((string) get_post_meta($post_id, 'ds_artwork_alt', true));

      $collection = sanitize_text_field((string) get_post_meta($post_id, 'ds_artwork_collection', true));
      if ($collection === '') {
        $collection = 'Portfolio';
      }

      $created_at = get_post_time('U', true, $post_id);
      if (!is_numeric($created_at)) {
        $created_at = time();
      }

      $gallery_group = strtoupper(sanitize_text_field((string) get_post_meta($post_id, 'ds_artwork_gallery_group', true)));
      $featured = get_post_meta($post_id, 'ds_artwork_featured', true) === '1';

      $artworks[] = array(
        'id' => $custom_id !== '' ? $custom_id : ($slug !== '' ? $slug : ('artwork-' . $post_id)),
        'title' => $title !== '' ? $title : ('Artwork ' . $post_id),
        'src' => $src,
        'alt' => $alt_meta !== '' ? $alt_meta : ($attachment_alt !== '' ? $attachment_alt : $title),
        'collection' => $collection,
        'featured' => $featured,
        'created' => (int) $created_at,
        'gallery_group' => $gallery_group,
      );
    }

    wp_reset_postdata();
    return $artworks;
  }
}

register_activation_hook(__FILE__, array('DerinStudio_Control_Center', 'activate'));
register_deactivation_hook(__FILE__, array('DerinStudio_Control_Center', 'deactivate'));
DerinStudio_Control_Center::init();
