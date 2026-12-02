/* Houston places: helpers shared by places.js (directory) and place.js (detail).
   Exposes one global, window.PLACES_UI. Reads window.HOUSTON_PLACES (assets/data/places.js). */
(function () {
  'use strict';

  /* ---------- map tiles ----------
     CARTO basemaps, as in the Directory theme. Free for non-commercial sites, but
     CARTO now asks for a free API key: request one at https://carto.com/basemaps/apikey,
     lock it to joncarrasco.com, and paste it here. Attribution must stay visible. */
  var CARTO_KEY = '';
  var TILE_STYLE = 'light_all'; // 'light_all' (Positron, matches Sparrow), 'voyager' (Directory default), 'dark_all'
  var OSM_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
  // Without a key, CARTO watermarks its tiles, so fall back to the standard OpenStreetMap
  // tiles, shown in grayscale (see .pl-tiles--mono) to sit quietly behind the markers.
  var TILES = CARTO_KEY ? {
    url: 'https://{s}.basemaps.cartocdn.com/rastertiles/' + TILE_STYLE + '/{z}/{x}/{y}{r}.png?key=' + encodeURIComponent(CARTO_KEY),
    options: { subdomains: 'abcd', maxZoom: 19, attribution: OSM_ATTR + ' &copy; <a href="https://carto.com/attributions">CARTO</a>' }
  } : {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    options: { maxZoom: 19, attribution: OSM_ATTR, className: 'pl-tiles--mono' }
  };

  /* ---------- categories ---------- */
  var CATEGORIES = [
    { name: 'Restaurant', label: 'restaurants', icon: 'utensils', verb: 'what to order' },
    { name: 'Bar', label: 'bars', icon: 'martini-glass-citrus', verb: 'what to order' },
    { name: 'Coffee', label: 'coffee & bakery', icon: 'mug-saucer', verb: 'what to order' },
    { name: 'Music & Venues', label: 'music & venues', icon: 'music', verb: "don't miss" },
    { name: 'Museums & Art', label: 'museums & art', icon: 'building-columns', verb: "don't miss" },
    { name: 'Outdoors', label: 'outdoors', icon: 'tree', verb: "don't miss" }
  ];
  function slug(s) {
    return String(s).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }
  var CAT_BY_SLUG = {};
  CATEGORIES.forEach(function (c) { c.slug = slug(c.name); CAT_BY_SLUG[c.slug] = c; });
  function cat(name) { return CAT_BY_SLUG[slug(name)] || { name: name, label: String(name).toLowerCase(), slug: 'other', icon: 'location-dot', verb: "don't miss" }; }

  /* ---------- text ---------- */
  var ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return ESC[c]; }); }
  function safeUrl(u) { return /^https?:\/\//i.test(u || '') ? u : null; }
  function fold(s) { return String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  function icon(name, cls) { return '<i class="fa-solid fa-' + name + (cls ? ' ' + cls : '') + '" aria-hidden="true"></i>'; }

  function stars(r) {
    if (r == null) return '';
    var out = '';
    for (var i = 1; i <= 5; i++) {
      if (r >= i) out += icon('star', 'pl-star');
      else if (r >= i - 0.5) out += icon('star-half-stroke', 'pl-star');
      else out += icon('star', 'pl-star pl-star--off');
    }
    return '<span class="pl-stars" role="img" aria-label="My rating: ' + r + ' out of 5">' + out + '</span>';
  }
  function price(p) {
    if (!p) return '';
    return '<span class="pl-price" aria-label="Price ' + p + ' of 4">' + '$$$$'.slice(0, p) + '<span class="pl-price__off">' + '$$$$'.slice(p) + '</span></span>';
  }
  function locs(p) {
    return (p.locations && p.locations.length) ? p.locations : [{ label: null, address: p.address, lat: p.lat, lng: p.lng }];
  }
  function detailUrl(p) { return p.detail ? 'place.html?id=' + encodeURIComponent(p.id) : null; }
  function directionsUrl(p, loc) {
    return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(p.name + ', ' + ((loc && loc.address) || p.address));
  }

  /* ---------- image tile (photo, or a stand-in in the category color) ---------- */
  function tile(p, base, extraCls) {
    var c = cat(p.category);
    var inner = p.image
      ? '<img src="' + esc(base + p.image) + '" alt="" loading="lazy" decoding="async" width="800" height="600" />'
      : '<span class="pl-tile__icon">' + icon(c.icon) + '</span>';
    var credit = p.image && p.imageCredit ? '<span class="pl-tile__credit">' + esc(p.imageCredit) + '</span>' : '';
    return '<div class="pl-tile' + (p.image ? '' : ' pl-tile--standin') + (extraCls ? ' ' + extraCls : '') + '" data-cat="' + c.slug + '">' + inner + credit + '</div>';
  }

  /* ---------- directory card (Directory theme card, rebuilt on Sparrow) ---------- */
  function card(p, base) {
    var c = cat(p.category);
    var href = detailUrl(p);
    var title = href
      ? '<a class="pl-card__title-link stretched-link" href="' + href + '">' + esc(p.name) + '</a>'
      : '<button class="pl-card__title-link pl-card__locate stretched-link" type="button" data-locate="' + esc(p.id) + '">' + esc(p.name) + '</button>';
    return '' +
      '<div class="col"><article class="pl-card h-100" data-id="' + esc(p.id) + '" data-cat="' + c.slug + '">' +
        '<div class="pl-card__media">' + tile(p, base) +
          '<div class="pl-card__overlay-bottom"><span class="pl-avatar">' + icon(c.icon) + '</span><span class="pl-card__hood">' + esc(p.neighborhood) +
            (locs(p).length > 1 ? '<span class="pl-card__branches">+' + (locs(p).length - 1) + ' more</span>' : '') + '</span></div>' +
          (p.fav ? '<div class="pl-card__overlay-top"><span class="pl-fav" title="Top pick">' + icon('heart') + '<span class="visually-hidden">Top pick</span></span></div>' : '') +
        '</div>' +
        '<div class="pl-card__body">' +
          '<h3 class="pl-card__title">' + title + '</h3>' +
          '<div class="pl-card__sub"><span class="pl-card__kind">' + esc(p.kind) + '</span>' + stars(p.rating) + '</div>' +
          ((p.price || p.goTo) ? '<p class="pl-card__goto">' + price(p.price) + (p.goTo ? '<span class="pl-card__goto-text">' + esc(p.goTo) + '</span>' : '') + '</p>' : '') +
          (href ? '<span class="pl-card__more" aria-hidden="true">details ' + icon('arrow-right') + '</span>' : '') +
        '</div>' +
      '</article></div>';
  }

  /* ---------- map pieces ---------- */
  function markerIcon(p) {
    var c = cat(p.category);
    return L.divIcon({
      className: 'pl-marker-wrap',
      html: '<span class="pl-marker' + (p.fav ? ' pl-marker--fav' : '') + '" data-cat="' + c.slug + '">' + icon(c.icon) + '</span>',
      iconSize: [28, 28], iconAnchor: [14, 14], popupAnchor: [0, -18]
    });
  }
  function popup(p, base, loc) {
    var href = detailUrl(p), all = locs(p);
    return '<div class="pl-pop">' + tile(p, base, 'pl-pop__tile') +
      '<div class="pl-pop__body">' +
        '<div class="pl-pop__kicker">' + esc(p.kind) + ' &middot; ' + esc((loc && loc.label) || p.neighborhood) + '</div>' +
        '<div class="pl-pop__title">' + esc(p.name) + '</div>' +
        '<div class="pl-pop__meta">' + stars(p.rating) + price(p.price) + '</div>' +
        (p.take ? '<p class="pl-pop__take">' + esc(p.take) + '</p>' : '') +
        '<p class="pl-pop__addr">' + esc((loc && loc.address) || p.address) + (all.length > 1 ? ' <span class="pl-pop__more">(' + all.length + ' locations)</span>' : '') + '</p>' +
        '<div class="pl-pop__links">' +
          (href ? '<a class="pl-textlink" href="' + href + '">details &rarr;</a>' : '') +
          '<a class="pl-textlink pl-textlink--muted" href="' + directionsUrl(p, loc) + '" target="_blank" rel="noopener">directions</a>' +
        '</div>' +
      '</div></div>';
  }
  function tileLayer() { return L.tileLayer(TILES.url, TILES.options); }

  function distanceKm(a, b) {
    var R = 6371, toRad = Math.PI / 180;
    var dLat = (b.lat - a.lat) * toRad, dLng = (b.lng - a.lng) * toRad;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a.lat * toRad) * Math.cos(b.lat * toRad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  /* The fixed Sparrow nav: how far sticky things must sit below the top of the viewport. */
  function navHeight() {
    var nav = document.querySelector('.fancynavbar');
    if (nav && getComputedStyle(nav).position === 'fixed' && nav.getBoundingClientRect().top <= 0) {
      var bar = nav.querySelector('.fancynavbar-togglerbar');
      return (bar || nav).offsetHeight;
    }
    return 0;
  }

  window.PLACES_UI = {
    PLACES: (window.HOUSTON_PLACES || []).filter(function (p) { return p && p.id && p.name && isFinite(p.lat) && isFinite(p.lng); }),
    UPDATED: window.HOUSTON_PLACES_UPDATED || null,
    SAMPLE: !!window.HOUSTON_PLACES_SAMPLE,
    CATEGORIES: CATEGORIES, cat: cat, slug: slug, esc: esc, safeUrl: safeUrl, fold: fold, icon: icon,
    stars: stars, price: price, tile: tile, card: card, locs: locs, markerIcon: markerIcon, popup: popup,
    tileLayer: tileLayer, detailUrl: detailUrl, directionsUrl: directionsUrl, distanceKm: distanceKm, navHeight: navHeight
  };
})();
