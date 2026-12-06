/**
 * Campaign tokens and GA4 for skinwellai.com.
 *
 * The measurement ID and the Apple provider token are injected by the site
 * build into window.SKINWELL_ANALYTICS (see web/legal/build.mjs):
 *
 *   GA4_MEASUREMENT_ID   — GA4 measurement ID. Unset keeps the property already
 *                          on the site (DEFAULT_GA4_MEASUREMENT_ID). Empty
 *                          string disables analytics: no gtag, no collect hit.
 *   APPLE_PROVIDER_TOKEN — App Store Connect provider token, the `pt` parameter.
 *                          There is no provider token in this repo. Empty omits
 *                          `pt`. App Store Connect → App Analytics → Campaigns.
 *
 * /get sends page_view and app_store_click with navigator.sendBeacon and
 * redirects within MAX_REDIRECT_MS. It does not wait for gtag.js.
 */
(function (root) {
  'use strict';

  var APP_STORE_URL = 'https://apps.apple.com/app/id6775651757';
  var DEFAULT_GA4_MEASUREMENT_ID = 'G-04FVQYXVSF';
  var MAX_REDIRECT_MS = 300;
  var BEACON_FLUSH_MS = 250;
  var CT_MAX = 40;
  var SOCIAL_CT = { ig_bio: 1, x: 1, threads: 1, tiktok: 1, yt: 1 };
  var QUERY_KEYS = ['src', 'utm_source', 'utm_medium', 'utm_campaign'];

  var pageId = String(Math.floor(Math.random() * 1e9));
  var hitCount = 0;

  function siteConfigFromEnv(env) {
    env = env || {};
    var hasGa = Object.prototype.hasOwnProperty.call(env, 'GA4_MEASUREMENT_ID');
    var measurementId = hasGa ? String(env.GA4_MEASUREMENT_ID || '').trim() : DEFAULT_GA4_MEASUREMENT_ID;
    if (measurementId && !/^G-[A-Z0-9]+$/.test(measurementId)) {
      throw new Error('GA4_MEASUREMENT_ID must be empty or look like G-XXXXXXXX');
    }
    var hasPt = Object.prototype.hasOwnProperty.call(env, 'APPLE_PROVIDER_TOKEN');
    var providerToken = hasPt ? String(env.APPLE_PROVIDER_TOKEN || '').trim() : '';
    if (providerToken && !/^[A-Za-z0-9]+$/.test(providerToken)) {
      throw new Error('APPLE_PROVIDER_TOKEN must be alphanumeric');
    }
    return { measurementId: measurementId, providerToken: providerToken };
  }

  function sanitizeCt(raw) {
    var s = String(raw == null ? '' : raw).trim().toLowerCase();
    s = s.replace(/\s+/g, '_').replace(/[^a-z0-9._-]/g, '').replace(/_+/g, '_').replace(/^[._-]+|[._-]+$/g, '');
    if (s.length > CT_MAX) s = s.slice(0, CT_MAX).replace(/[._-]+$/g, '');
    return s || 'web';
  }

  function readQuery(search) {
    if (search && typeof search.get === 'function') return search;
    var s = String(search || '');
    if (s.charAt(0) === '?') s = s.slice(1);
    return new URLSearchParams(s);
  }

  function inferMedium(source, ct) {
    var key = ct || source || '';
    if (key === 'web') return 'website';
    if (SOCIAL_CT[key]) return 'social';
    if (key === 'meta' || key.indexOf('meta_') === 0) return 'paid';
    if (source === 'web') return 'website';
    return 'referral';
  }

  /**
   * ct is src, otherwise utm_campaign, otherwise utm_source, otherwise web.
   * src wins when both src and utm_* are present. The GA campaign parameter
   * matches ct. source prefers utm_source, then src. medium prefers utm_medium.
   */
  function resolveAttribution(search) {
    var q = readQuery(search);
    var src = (q.get('src') || '').trim();
    var utmSource = (q.get('utm_source') || '').trim();
    var utmMedium = (q.get('utm_medium') || '').trim();
    var utmCampaign = (q.get('utm_campaign') || '').trim();
    var ct = sanitizeCt(src || utmCampaign || utmSource || 'web');
    var source = sanitizeCt(utmSource || src || 'web');
    var medium = utmMedium ? sanitizeCt(utmMedium) : inferMedium(source, ct);
    return { source: source, medium: medium, campaign: ct, ct: ct };
  }

  function buildAppStoreUrl(providerToken, ct, base) {
    var url = new URL(base || APP_STORE_URL);
    var pt = String(providerToken || '').trim();
    if (/^[A-Za-z0-9]+$/.test(pt)) url.searchParams.set('pt', pt);
    url.searchParams.set('ct', sanitizeCt(ct));
    url.searchParams.set('mt', '8');
    return url.toString();
  }

  function buildCollectUrl(options) {
    options = options || {};
    if (!options.measurementId) return '';
    var q = new URLSearchParams();
    q.set('v', '2');
    q.set('tid', options.measurementId);
    q.set('cid', options.clientId || '0.0');
    q.set('_p', options.pageId || pageId);
    if (options.language) q.set('ul', options.language);
    if (options.sessionId) q.set('sid', String(options.sessionId));
    if (options.sessionNumber) q.set('sct', String(options.sessionNumber));
    q.set('seg', '1');
    q.set('_s', String(options.hitIndex || 1));
    q.set('en', options.eventName || 'page_view');
    if (options.pageLocation) q.set('dl', options.pageLocation);
    if (options.pageTitle) q.set('dt', options.pageTitle);
    var params = options.params || {};
    Object.keys(params).forEach(function (key) {
      if (params[key] != null && params[key] !== '') q.set('ep.' + key, String(params[key]));
    });
    if (params.source) q.set('cs', String(params.source));
    if (params.medium) q.set('cm', String(params.medium));
    if (params.campaign) q.set('cn', String(params.campaign));
    if (options.debug) {
      q.set('_dbg', '1');
      q.set('ep.debug_mode', '1');
    }
    return 'https://www.google-analytics.com/g/collect?' + q.toString();
  }

  function redirectDelay(analyticsOn, elapsed) {
    if (!analyticsOn) return 0;
    var wait = BEACON_FLUSH_MS - (elapsed || 0);
    if (wait < 0) wait = 0;
    if (wait > MAX_REDIRECT_MS) wait = MAX_REDIRECT_MS;
    return wait;
  }

  function readRuntimeConfig() {
    var cfg = root.SKINWELL_ANALYTICS || {};
    var id = String(cfg.measurementId || '').trim();
    if (!/^G-[A-Z0-9]+$/.test(id)) id = '';
    var pt = String(cfg.providerToken || '').trim();
    if (!/^[A-Za-z0-9]+$/.test(pt)) pt = '';
    return { measurementId: id, providerToken: pt };
  }

  function isDebug() {
    var search = (root.location && root.location.search) || '';
    return /(?:^|[?&])ga_debug=1(?:&|$)/.test(search);
  }

  function storageGet(store, key) {
    try { return store ? store.getItem(key) : null; } catch (e) { return null; }
  }

  function storageSet(store, key, value) {
    try { if (store) store.setItem(key, value); } catch (e) { /* private mode */ }
  }

  function clientId() {
    var existing = storageGet(root.localStorage, 'sw_ga_cid');
    if (existing && /^\d+\.\d+$/.test(existing)) return existing;
    var cid = String(Math.floor(Math.random() * 1e10)) + '.' + String(Math.floor(Date.now() / 1000));
    storageSet(root.localStorage, 'sw_ga_cid', cid);
    try {
      if (root.document) {
        root.document.cookie = '_ga=GA1.1.' + cid + '; path=/; max-age=63072000; samesite=lax';
      }
    } catch (e) { /* ignore */ }
    return cid;
  }

  function sessionInfo() {
    var sid = storageGet(root.sessionStorage, 'sw_ga_sid');
    var sct = storageGet(root.localStorage, 'sw_ga_sct') || '0';
    if (!sid) {
      sid = String(Math.floor(Date.now() / 1000));
      storageSet(root.sessionStorage, 'sw_ga_sid', sid);
      sct = String((parseInt(sct, 10) || 0) + 1);
      storageSet(root.localStorage, 'sw_ga_sct', sct);
    }
    return { sid: sid, sct: sct };
  }

  function beacon(url) {
    if (!url) return false;
    try {
      if (root.navigator && typeof root.navigator.sendBeacon === 'function') {
        if (root.navigator.sendBeacon(url)) return true;
      }
    } catch (e) { /* fall through */ }
    try {
      var img = new Image();
      img.src = url;
      return true;
    } catch (e2) { return false; }
  }

  function track(eventName, attr) {
    var cfg = readRuntimeConfig();
    if (!cfg.measurementId) return false;
    hitCount += 1;
    var session = sessionInfo();
    var loc = root.location || { href: '' };
    var title = root.document && root.document.title ? root.document.title : '';
    var language = (root.navigator && root.navigator.language ? root.navigator.language : 'en').toLowerCase();
    var url = buildCollectUrl({
      measurementId: cfg.measurementId,
      clientId: clientId(),
      eventName: eventName,
      params: { source: attr.source, medium: attr.medium, campaign: attr.campaign },
      pageLocation: loc.href || '',
      pageTitle: title,
      language: language,
      sessionId: session.sid,
      sessionNumber: session.sct,
      hitIndex: hitCount,
      pageId: pageId,
      debug: isDebug(),
    });
    return beacon(url);
  }

  function isGetPage() {
    var path = (root.location && root.location.pathname) || '/';
    if (/\/get\/index\.html$/.test(path) || /\/get\.html$/.test(path)) return true;
    path = path.replace(/\/+$/, '') || '/';
    return path === '/get';
  }

  function isStoreAnchor(anchor) {
    if (!anchor || String(anchor.tagName || '').toUpperCase() !== 'A') return false;
    var href = anchor.getAttribute('data-sw-original-href') || anchor.getAttribute('href') || '';
    if (anchor.hasAttribute('data-app-store')) return true;
    if (href === '/get' || href.indexOf('/get?') === 0 || href.indexOf('/get#') === 0) return true;
    try {
      var u = new URL(href, 'https://skinwellai.com');
      return u.hostname === 'apps.apple.com' || u.hostname === 'itunes.apple.com';
    } catch (e) { return false; }
  }

  function mergedQuery(anchor) {
    var page = readQuery((root.location && root.location.search) || '');
    var original = anchor.getAttribute('data-sw-original-href') || anchor.getAttribute('href') || '';
    var linkParams;
    try {
      linkParams = new URL(original, 'https://skinwellai.com').searchParams;
    } catch (e) {
      linkParams = new URLSearchParams();
    }
    var out = new URLSearchParams();
    QUERY_KEYS.forEach(function (key) {
      var value = linkParams.get(key) || page.get(key);
      if (value) out.set(key, value);
    });
    return out;
  }

  function decorateAnchor(anchor) {
    if (!anchor.getAttribute('data-sw-original-href')) {
      anchor.setAttribute('data-sw-original-href', anchor.getAttribute('href') || '');
    }
    var attr = resolveAttribution(mergedQuery(anchor));
    var cfg = readRuntimeConfig();
    anchor.href = buildAppStoreUrl(cfg.providerToken, attr.ct);
    anchor.setAttribute('data-sw-source', attr.source);
    anchor.setAttribute('data-sw-medium', attr.medium);
    anchor.setAttribute('data-sw-campaign', attr.campaign);
    return attr;
  }

  function decorateAnchors() {
    if (!root.document || !root.document.getElementsByTagName) return;
    var nodes = root.document.getElementsByTagName('a');
    for (var i = 0; i < nodes.length; i++) {
      if (isStoreAnchor(nodes[i])) decorateAnchor(nodes[i]);
    }
  }

  function anchorFromEvent(event) {
    var node = event.target;
    while (node && node.nodeType === 3) node = node.parentNode;
    while (node && String(node.tagName || '').toUpperCase() !== 'A') node = node.parentNode;
    return node;
  }

  function onStoreClick(event) {
    var anchor = anchorFromEvent(event);
    if (!anchor || !isStoreAnchor(anchor)) return;
    var attr = decorateAnchor(anchor);
    var plain = event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
    if (!plain || event.defaultPrevented) {
      track('app_store_click', attr);
      return;
    }
    if (event.preventDefault) event.preventDefault();
    var url = anchor.href;
    var wait = redirectDelay(!!readRuntimeConfig().measurementId, 0);
    track('app_store_click', attr);
    root.setTimeout(function () {
      if (root.location) root.location.href = url;
    }, wait);
  }

  function loadGtag(measurementId, attr) {
    clientId();
    root.dataLayer = root.dataLayer || [];
    root.gtag = function () { root.dataLayer.push(arguments); };
    root.gtag('js', new Date());
    var config = {
      send_page_view: false,
      campaign_source: attr.source,
      campaign_medium: attr.medium,
      campaign_name: attr.campaign,
    };
    if (isDebug()) config.debug_mode = true;
    root.gtag('config', measurementId, config);
    root.gtag('event', 'page_view', {
      source: attr.source,
      medium: attr.medium,
      campaign: attr.campaign,
    });
    var script = root.document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(measurementId);
    root.document.head.appendChild(script);
  }

  function startRedirect() {
    var cfg = readRuntimeConfig();
    var attr = resolveAttribution((root.location && root.location.search) || '');
    var url = buildAppStoreUrl(cfg.providerToken, attr.ct);
    var started = Date.now();
    var link = root.document && root.document.getElementById ? root.document.getElementById('store-link') : null;
    if (link) link.href = url;
    if (root.document && root.document.documentElement) {
      root.document.documentElement.setAttribute('data-redirect-ms', '0');
    }
    var sent = false;
    if (cfg.measurementId) {
      var pageSent = track('page_view', attr);
      var clickSent = track('app_store_click', attr);
      sent = pageSent || clickSent;
    }
    var wait = redirectDelay(!!cfg.measurementId, Date.now() - started);
    if (root.document && root.document.documentElement) {
      root.document.documentElement.setAttribute('data-redirect-ms', String(wait));
    }
    root.setTimeout(function () {
      if (root.location && root.location.replace) root.location.replace(url);
    }, wait);
    return { url: url, wait: wait, sent: !!sent, attr: attr };
  }

  function install() {
    if (isGetPage()) {
      startRedirect();
      return;
    }
    decorateAnchors();
    if (root.document && root.document.addEventListener) {
      root.document.addEventListener('click', onStoreClick, true);
    }
    var cfg = readRuntimeConfig();
    if (!cfg.measurementId || !root.document || !root.document.head) return;
    loadGtag(cfg.measurementId, resolveAttribution((root.location && root.location.search) || ''));
  }

  var api = {
    APP_STORE_URL: APP_STORE_URL,
    DEFAULT_GA4_MEASUREMENT_ID: DEFAULT_GA4_MEASUREMENT_ID,
    MAX_REDIRECT_MS: MAX_REDIRECT_MS,
    siteConfigFromEnv: siteConfigFromEnv,
    sanitizeCt: sanitizeCt,
    resolveAttribution: resolveAttribution,
    buildAppStoreUrl: buildAppStoreUrl,
    buildCollectUrl: buildCollectUrl,
    redirectDelay: redirectDelay,
    readRuntimeConfig: readRuntimeConfig,
    startRedirect: startRedirect,
    decorateAnchors: decorateAnchors,
    install: install,
  };
  root.SkinwellAttribution = api;

  if (root.document && !root.__SKINWELL_NO_BOOT__) {
    if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', install);
    else install();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
