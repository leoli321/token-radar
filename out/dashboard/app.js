// Token Radar's plain dashboard, radar-2. It reads window.RADAR (written beside dashboard/ by main.ts)
// and renders the ranked board, a filterable table, a per-protocol detail drawer with the model's own
// inputs, a why-this-rank line and the protocol's farm plan, plus a model panel that states the
// category medians and lets the reader re-price the top five. No network: every byte it shows is in data.js.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var state = { q: '', category: 'all', tab: 'pre-token', sort: 'implied', dir: -1, selected: null };
  var sandbox = { weight: 1, cap: 2.5, ran: false };

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  // The category's raw market price for TVL, from the snapshot's own tokenised peers: its own median
  // when it has enough peers, else the global median. The cap is applied by the caller, never here.
  // `peers` is the count behind the ratio used; `ownPeers` is the category's own peer count.
  function medianFor(row) {
    var medians = DATA.category_medians;
    var key = row.category || 'Other';
    var entry = medians.by_category[key];
    var ownPeers = entry ? entry.peers : 0;
    if (entry && entry.peers >= DATA.model.min_peers) return { ratio: entry.median, peers: entry.peers, ownPeers: ownPeers, fallback: false };
    return { ratio: medians.global_median, peers: medians.global_peers, ownPeers: ownPeers, fallback: true };
  }
  // The model in one function: the page recomputes a row from the snapshot figures and checks the
  // number board.json carries, so the page's code and the board's data are visibly the same arithmetic.
  // opts lets the sandbox re-price the board: weight scales the growth tilt, cap bounds the ratio.
  function impliedOf(row, model, opts) {
    var o = opts || { weight: 1, cap: model.ratio_cap };
    var med = medianFor(row);
    var ratio = Math.min(med.ratio, o.cap);
    var growth = Math.min(model.growth_cap_pct, Math.max(model.growth_floor_pct, row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d));
    var tilt = 1 + (o.weight * growth) / 100;
    return Math.max(1, Math.round(row.tvl_usd * ratio * tilt));
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  // The farm plan is the same derivation main.ts writes to board.json: category, chains, TVL and age
  // decide the action, the capital, the hold and every cost and time. No name is special-cased.
  function chainOf(p) { return p.chains && p.chains.length > 0 ? p.chains[0] : 'its main chain'; }
  function capitalFor(p) {
    if (p.tvl_usd >= 5e9) return 250;
    if (p.tvl_usd >= 1e9) return 150;
    if (p.tvl_usd >= 1e8) return 100;
    return 50;
  }
  function holdDaysFor(age) {
    if (age === null || age === undefined) return 30;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }
  function actionFor(p, capital, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Supply $' + capital + ' of USDC to ' + name + ' on ' + chain + ' and keep the position open.';
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0) return 'Provide $' + capital + ' of liquidity to ' + name + "'s main pool on " + chain + ' and keep the position open.';
    if (c.indexOf('bridge') >= 0) return 'Bridge $' + capital + ' of USDC to ' + chain + ' through ' + name + ' and use the bridged funds in its app.';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return "Stake $" + capital + " of the chain's staking asset through " + name + ' and keep the receipt.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) return 'Deposit $' + capital + ' of USDC as margin on ' + name + ' and open one small hedge.';
    if (c.indexOf('prediction') >= 0) return 'Fund $' + capital + ' and place one market position on ' + name + '.';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0) return 'Deposit $' + capital + ' into a ' + name + ' vault on ' + chain + ' and keep the shares.';
    if (c.indexOf('stable') >= 0) return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + ' on ' + chain + '.';
    if (c.indexOf('rwa') >= 0) return "Mint $" + capital + " of the protocol's yield asset on " + chain + ' and hold it.';
    if (c.indexOf('insurance') >= 0) return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' and keep the policy.';
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open.';
  }
  function stepText(step) {
    var s = step.text + ' Cost: ' + step.cost + '. Time: ' + step.time + '.';
    if (s.length > 600) s = s.slice(0, 596) + '...';
    if (s.length < 20) s = s + " Hold the position and check the protocol's own page.";
    return s;
  }
  function farmSteps(p) {
    var chain = chainOf(p);
    var capital = capitalFor(p);
    var hold = holdDaysFor(p.age_days);
    return [
      { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
      { text: "Check " + p.name + "'s own docs and its official X account for a token announcement: if a token already trades, the farm is over, so do not deposit.", cost: 'nothing to check', time: '5 minutes' },
      { text: actionFor(p, capital, chain), cost: '$' + capital + ' of capital and about $' + (capital >= 150 ? 8 : 4) + ' of gas', time: '15 minutes to set up' },
      { text: 'Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.', cost: 'about $2 of gas a week', time: '10 minutes a week' },
      { text: 'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' },
      { text: "Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.", cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
      { text: 'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.', cost: 'nothing but the log', time: '5 minutes' }
    ].map(stepText);
  }

  // One row's rank, in plain words: the market price for its TVL, the growth tilt, and the arithmetic.
  function whyRank(row) {
    var med = medianFor(row);
    var cat = row.category || 'Other';
    var price = med.fallback
      ? (med.ownPeers === 0
        ? cat + ' has no tokenised peers in this snapshot, so the model uses the global median of ' + med.ratio.toFixed(2) + 'x from ' + DATA.category_medians.global_peers + ' tokenised protocols.'
        : cat + ' has only ' + med.ownPeers + ' tokenised peer' + (med.ownPeers === 1 ? '' : 's') + ' in this snapshot, too few to price on its own, so the model uses the global median of ' + med.ratio.toFixed(2) + 'x from ' + DATA.category_medians.global_peers + ' tokenised protocols.')
      : 'Tokenised ' + cat + ' protocols trade at a median ' + med.ratio.toFixed(2) + 'x their TVL (' + med.peers + ' peers), so the market prices this category at ' + med.ratio.toFixed(2) + 'x.';
    var growth = row.change_7d === null
      ? 'No seven-day change is recorded, so the growth tilt is 1.00.'
      : 'Seven-day TVL growth of ' + fmtPct(row.change_7d) + ' gives a growth tilt of ' + row.growth_tilt.toFixed(2) + '.';
    var capNote = med.ratio > DATA.model.ratio_cap ? ' The ratio is capped at ' + DATA.model.ratio_cap + 'x.' : '';
    return row.name + ' holds ' + fmtUsd(row.tvl_usd) + ' of TVL. ' + price + ' ' + growth + capNote + ' ' + fmtUsd(row.tvl_usd) + ' x ' + row.category_median.toFixed(2) + ' x ' + row.growth_tilt.toFixed(2) + ' = ' + fmtUsd(row.implied_value_usd) + ' of implied value.';
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('p')) state.selected = params.get('p');
    if (params.get('category')) state.category = params.get('category');
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.selected) params.set('p', state.selected);
    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function rows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' }, el('span', { class: 'mark' }), el('span', { class: 'brand-name', text: 'Token Radar' })),
      el('div', { class: 'top-meta' },
        el('span', { text: 'Snapshot ' + DATA.as_of }),
        el('span', { text: 'DefiLlama protocol index' }),
        el('span', { text: DATA.model_version + ' model' })
      )
    );
  }

  function lede() {
    return el('section', { class: 'lede' },
      el('div', null,
        el('h1', { text: DATA.watchlist_size + ' watchlist protocols, ranked by implied value' }),
        el('p', { text: 'The watchlist is the floor: every protocol with at least $' + Math.round(DATA.floor_usd / 1e6) + 'M of TVL and no token on record. The early radar adds ' + DATA.early_size + ' pre-token protocols below that floor. Implied value is a model, not a promise.' })
      ),
      el('div', { class: 'facts' },
        el('div', { class: 'fact' }, el('span', { text: 'Watchlist covered' }), el('b', { text: DATA.watchlist_size + ' / ' + DATA.watchlist_size })),
        el('div', { class: 'fact' }, el('span', { text: 'Pre-token rows scored' }), el('b', { text: String(DATA.board_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Early rows below the floor' }), el('b', { text: String(DATA.early_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Live-token protocols set aside' }), el('b', { text: String(DATA.live_size) }))
      )
    );
  }

  function controls() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, category or chain', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); render(); });
    var select = el('select', { id: 'category', 'aria-label': 'Filter by category' },
      el('option', { value: 'all', text: 'All categories' }),
      categories.map(function (c) { return el('option', { value: c, text: c, selected: c === state.category ? 'selected' : null }); })
    );
    select.addEventListener('change', function () { state.category = select.value; writeHash(); render(); });
    var pre = el('button', { type: 'button', 'aria-pressed': state.tab === 'pre-token' ? 'true' : 'false', text: 'Pre-token', onclick: function () { state.tab = 'pre-token'; render(); } });
    var live = el('button', { type: 'button', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', text: 'Live token', onclick: function () { state.tab = 'live'; render(); } });
    return el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), search),
      el('div', { class: 'field' }, el('label', { for: 'category', text: 'Category' }), select),
      el('div', { class: 'field' }, el('span', { class: 'sub', text: 'Token status' }), el('div', { class: 'tabs' }, pre, live)),
      el('span', { class: 'count', text: state.tab === 'pre-token' ? rows().length + ' rows shown' : DATA.live.length + ' live-token protocols' })
    );
  }

  function sortHeader(key, label) {
    return el('th', { scope: 'col' },
      el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; } render(); } },
        label,
        state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' v' : ' ^' }) : null
      )
    );
  }

  function boardTable() {
    var list = sortedRows(rows());
    if (list.length === 0) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search or pick another category to see the board again.' }),
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; writeHash(); render(); } })
      ));
    }
    var max = list[0].implied_value_usd || 1;
    var tbody = el('tbody');
    list.forEach(function (r) {
      var growth = r.change_7d === null ? 'n/a' : fmtPct(r.change_7d);
      var growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      var tr = el('tr', {
        'data-selected': state.selected === r.slug ? 'true' : 'false',
        tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', { class: 'num', text: String(r.rank) }),
        el('td', null, el('div', { class: 'name' },
          el('b', { text: r.name }),
          el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') })
        )),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + growthClass, text: growth }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', null, el('div', { class: 'implied' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((r.implied_value_usd / max) * 100)) + '%' })),
          el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) })
        )),
        el('td', null, el('span', { class: 'status', text: 'no token' }))
      );
      tbody.appendChild(tr);
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Pre-token protocols, strongest implied value first. Select a row for its model and farm plan.' }),
          el('thead', null, el('tr', null,
            sortHeader('implied', 'Rank'),
            sortHeader('name', 'Protocol'),
            sortHeader('tvl', 'TVL'),
            sortHeader('growth', '7d'),
            sortHeader('age', 'Age'),
            sortHeader('implied', 'Implied value'),
            el('th', { scope: 'col', text: 'Token' })
          )),
          tbody
        )
      )
    );
  }

  function liveTable() {
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', { class: 'num', text: 'live' }),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', null, el('span', { class: 'status', text: 'already trades' }))
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Token live: these protocols already trade, so their market cap is a fact, not a model. They are set aside from the pre-token ranking.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Status' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Token' }))),
          tbody
        )
      )
    );
  }

  // The categories this board prices, dearest first: each row is the market's own median for that
  // category, with the peer count behind it. A category with too few peers is priced at the global median.
  function mediansTable() {
    var cats = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; })));
    var entries = cats.map(function (c) {
      var e = DATA.category_medians.by_category[c];
      if (e && e.peers >= DATA.model.min_peers) return { category: c, median: e.median, peers: e.peers, fallback: false };
      return { category: c, median: DATA.category_medians.global_median, peers: DATA.category_medians.global_peers, fallback: true };
    });
    entries.sort(function (a, b) { return b.median - a.median || (a.category < b.category ? -1 : 1); });
    var tbody = el('tbody');
    entries.forEach(function (e) {
      tbody.appendChild(el('tr', null,
        el('td', null, el('b', { text: e.category })),
        el('td', { class: 'num', text: e.median.toFixed(2) + 'x' }),
        el('td', { class: 'num', text: String(e.peers) }),
        el('td', null, el('span', { class: 'sub', text: e.fallback ? 'global median' : 'own median' }))
      ));
    });
    return el('table', { class: 'medians' },
      el('caption', { class: 'sub', text: 'What the market pays for a dollar of TVL, by category. Global median ' + DATA.category_medians.global_median.toFixed(2) + 'x from ' + DATA.category_medians.global_peers + ' tokenised protocols.' }),
      el('thead', null, el('tr', null,
        el('th', { scope: 'col', text: 'Category' }),
        el('th', { scope: 'col', text: 'Median mcap / TVL' }),
        el('th', { scope: 'col', text: 'Peers' }),
        el('th', { scope: 'col', text: 'Priced by' })
      )),
      tbody
    );
  }

  // The sandbox: change the growth weight or the ratio cap and re-price the top five on the spot.
  // It runs the same impliedOf as the detail drawer, so a reader can see the model is a function,
  // not a list of names, and how much each choice moves the board.
  function sandboxPanel() {
    var results = el('div', { class: 'sandbox-results', id: 'sandbox-results' });
    function recompute() {
      var scored = DATA.rows.map(function (r) {
        return { name: r.name, rank: r.rank, value: impliedOf(r, DATA.model, { weight: sandbox.weight, cap: sandbox.cap }) };
      });
      scored.sort(function (a, b) { return b.value - a.value || (a.name < b.name ? -1 : 1); });
      results.textContent = '';
      scored.slice(0, 5).forEach(function (s, i) {
        results.appendChild(el('div', { class: 'sandbox-row' },
          el('span', { class: 'num', text: String(i + 1) }),
          el('b', { text: s.name }),
          el('span', { class: 'num', text: fmtUsd(s.value) }),
          el('span', { class: 'sub', text: 'board rank ' + s.rank })
        ));
      });
    }
    function reset() {
      sandbox.weight = 1;
      sandbox.cap = DATA.model.ratio_cap;
      sandbox.ran = false;
      render();
    }
    var weight = el('input', { type: 'range', id: 'sandbox-weight', min: '0', max: '2', step: '0.05', value: String(sandbox.weight), 'aria-label': 'Growth weight' });
    var weightOut = el('output', { for: 'sandbox-weight', text: sandbox.weight.toFixed(2) });
    weight.addEventListener('input', function () { sandbox.weight = parseFloat(weight.value); weightOut.textContent = sandbox.weight.toFixed(2); });
    var cap = el('input', { type: 'range', id: 'sandbox-cap', min: '0.5', max: '5', step: '0.1', value: String(sandbox.cap), 'aria-label': 'Ratio cap' });
    var capOut = el('output', { for: 'sandbox-cap', text: sandbox.cap.toFixed(1) + 'x' });
    cap.addEventListener('input', function () { sandbox.cap = parseFloat(cap.value); capOut.textContent = sandbox.cap.toFixed(1) + 'x'; });
    var panel = el('div', { class: 'sandbox' },
      el('h3', { text: 'Try the model yourself' }),
      el('p', { class: 'sub', text: 'Change the growth weight or the ratio cap and re-price the top five. The board above does not move: this is a what-if, not a new ranking.' }),
      el('div', { class: 'sandbox-controls' },
        el('div', { class: 'field' }, el('label', { for: 'sandbox-weight', text: 'Growth weight' }), weight, weightOut),
        el('div', { class: 'field' }, el('label', { for: 'sandbox-cap', text: 'Ratio cap' }), cap, capOut)
      ),
      el('div', { class: 'sandbox-actions' },
        el('button', { class: 'button primary', type: 'button', text: 'Recompute top 5', onclick: function () { sandbox.ran = true; recompute(); } }),
        el('button', { class: 'button', type: 'button', text: 'Reset', onclick: reset })
      ),
      results
    );
    if (sandbox.ran) recompute();
    return panel;
  }

  function modelPanel() {
    var m = DATA.model;
    return el('section', { class: 'panel model' },
      el('h2', { text: 'How implied value is computed' }),
      el('p', { class: 'sub', text: 'Every row is scored by one function of the snapshot figures. No protocol name is special-cased, and no row is hand-picked.' }),
      el('div', { class: 'formula' },
        'implied = round( tvl_usd x min(category median mcap / TVL, ' + m.ratio_cap + ') x (1 + clamp(change_7d, ' + m.growth_floor_pct + ', ' + m.growth_cap_pct + ') / 100) )'
      ),
      el('p', { class: 'sub', text: 'The medians are computed from the snapshot at run time, from the ' + DATA.category_medians.global_peers + ' tokenised protocols in it (global median ' + DATA.category_medians.global_median.toFixed(2) + 'x). A category with fewer than ' + m.min_peers + ' tokenised peers is priced at the global median. Age is shown for every row but does not enter the price: the market ratios already price seasoned protocols, and age is a weak proxy for value next to what the market actually pays for TVL in the category. The early radar is every pre-token protocol below the watchlist floor, by TVL, and the live-token protocols are set aside with their market caps shown.' }),
      mediansTable(),
      sandboxPanel()
    );
  }

  var dialog = el('dialog', { class: 'detail', id: 'detail', 'aria-labelledby': 'detail-title' });
  dialog.addEventListener('close', function () { state.selected = null; writeHash(); });

  function openDetail(slug) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    state.selected = slug;
    writeHash();
    dialog.textContent = '';
    var steps = farmSteps(row);
    var med = medianFor(row);
    dialog.appendChild(el('div', { class: 'detail-head' },
      el('div', null,
        el('span', { class: 'brand-name', text: 'Rank ' + row.rank + ' of ' + DATA.board_size }),
        el('h2', { id: 'detail-title', text: row.name }),
        el('p', { class: 'sub', text: (row.category || 'Other') + ' on ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'an unnamed chain') })
      ),
      el('button', { class: 'close', type: 'button', 'aria-label': 'Close details', text: 'Close', onclick: function () { dialog.close(); } })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Why this rank' }),
      el('p', { class: 'why', text: whyRank(row) })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Implied value' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'TVL' }), el('b', { class: 'num', text: fmtUsd(row.tvl_usd) })),
        el('div', null, el('span', { text: 'Category median mcap / TVL' }), el('b', { class: 'num', text: row.category_median.toFixed(2) + 'x (' + row.category_peers + ' peers' + (med.fallback ? ', global' : '') + ')' })),
        el('div', null, el('span', { text: 'Seven-day growth' }), el('b', { class: 'num', text: fmtPct(row.change_7d) })),
        el('div', null, el('span', { text: 'Growth tilt' }), el('b', { class: 'num', text: String(row.growth_tilt) })),
        el('div', null, el('span', { text: 'Age with no token' }), el('b', { class: 'num', text: fmtAge(row.age_days) })),
        el('div', null, el('span', { text: 'Implied value' }), el('b', { class: 'num', text: fmtUsd(row.implied_value_usd) }))
      ),
      el('p', { class: 'sub', text: 'Model ' + DATA.model_version + ': the same function scores every protocol. The page recomputes this row as ' + fmtUsd(impliedOf(row, DATA.model)) + (impliedOf(row, DATA.model) === row.implied_value_usd ? ', the same number board.json carries.' : ', which differs from the board: the data would be stale.') + ' This is an estimate, not a price.' })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm plan' }),
      el('ol', { class: 'steps' }, steps.map(function (s) {
        var at = s.indexOf(' Cost: ');
        var action = at >= 0 ? s.slice(0, at) : s;
        var tail = at >= 0 ? s.slice(at + 1) : '';
        return el('li', null, el('b', { text: action }), el('span', { class: 'cost', text: tail }));
      }))
    ));
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }

  function render() {
    app.textContent = '';
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    shell.appendChild(lede());
    shell.appendChild(controls());
    shell.appendChild(state.tab === 'pre-token' ? boardTable() : liveTable());
    if (state.tab === 'pre-token') shell.appendChild(modelPanel());
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
    if (!dialog.isConnected) app.appendChild(dialog);
    if (state.selected) openDetail(state.selected);
  }

  readHash();
  render();
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && dialog.open) dialog.close();
  });
})();
