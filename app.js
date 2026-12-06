/* 接龙成单 · 界面逻辑（无框架、无依赖） */
(function () {
  const $ = s => document.querySelector(s);
  const $$ = s => Array.prototype.slice.call(document.querySelectorAll(s));

  const TODAY = new Date(2026, 10, 30);   /* 固定演示日，截图可复现 */

  /* ---------------- 标签页 ---------------- */
  function tab(name) {
    $$('nav button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === name)));
    ['split', 'price', 'about'].forEach(k => { $('#tab-' + k).hidden = (k !== name); });
    window.scrollTo(0, 0);
  }
  $$('nav button').forEach(b => b.addEventListener('click', () => tab(b.dataset.tab)));

  /* ---------------- 样例 ---------------- */
  const SAMPLES = [
    '1. 王姐 五花肉2斤 大葱1把\n2. 老张 排骨1.5斤\n3. 李阿姨：鸡蛋一板，西红柿3斤',
    '1. 3号楼王姐 五花肉2斤\n2. 老张+1\n3. 小刘 土豆3斤 黄瓜1斤',
    '1. 陈姐 五花肉2斤，大葱1把，鸡蛋1板\n2. 赵哥 土豆三斤\n3. 刘姐 生姜半斤',
  ];
  SAMPLES.forEach((s, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = ['三个人的日常', '带 +1 追加', '一行三样'][i];
    b.title = s;
    b.addEventListener('click', () => { $('#q').value = s; render(); });
    $('#samples').appendChild(b);
  });

  /* ---------------- 小工具 ---------------- */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const money = n => {
    const v = Math.round(n * 100) / 100;
    return Number.isInteger(v) ? String(v) : v.toFixed(2);
  };
  const ICON = {
    warn: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M8 2.6 14.4 13.4H1.6z" stroke-linejoin="round"/><path d="M8 6.4v3M8 11.2v.8" stroke-linecap="round"/></svg>',
    bad: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="8" cy="8" r="6.4"/><path d="M8 4.8v3.6M8 10.4v.9" stroke-linecap="round"/></svg>',
    ok: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="m3 8.4 3.2 3.2L13 4.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    info: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="8" cy="8" r="6.4"/><path d="M8 7.2v4M8 5.1v.9" stroke-linecap="round"/></svg>',
  };

  /* ---------------- 空单 ---------------- */
  function emptySlip() {
    return `
      <div class="slip-top">
        <div><h3>分货单</h3><div class="meta">no. — ｜ 11月30日 周一</div></div>
        <div class="seal" style="border-color:#c3d0c5;color:#a8b6ab">待分货<b>v1.0</b></div>
      </div>
      <div class="three">
        <div><div class="k">① 谁买</div><div class="v">—</div></div>
        <div><div class="k">② 多少样</div><div class="v">—</div></div>
        <div><div class="k">③ 合计</div><div class="v">—</div></div>
      </div>
      <div class="rows"><div class="row"><div class="n" style="font-weight:400;color:#8b9a8f">左边把群里的接龙粘进来，这里出单。</div></div></div>`;
  }

  /* ---------------- 主渲染 ---------------- */
  function render() {
    const raw = $('#q').value.trim();
    const slip = $('#slip');
    const alerts = $('#alerts');
    const pick = $('#pick');
    const stamp = $('#stamp');

    if (!raw) {
      slip.innerHTML = emptySlip();
      alerts.innerHTML = '';
      pick.innerHTML = `<tr><td colspan="4" style="padding:18px 16px;color:#99a89c">还没有接龙。</td></tr>`;
      stamp.textContent = '—';
      return;
    }

    const R = window.JIELONG.parseChain(raw);

    /* 一条都没认出来 */
    if (!R.orders.length) {
      slip.innerHTML = `
        <div class="slip-top">
          <div><h3>分货单</h3><div class="meta">no. — ｜ 11月30日 周一</div></div>
          <div class="seal" style="border-color:#b9a9a4;color:#9d8f8a">未识别<b>待补</b></div>
        </div>
        <div class="three">
          <div><div class="k">① 谁买</div><div class="v">没看懂</div></div>
          <div><div class="k">② 多少样</div><div class="v">—</div></div>
          <div><div class="k">③ 合计</div><div class="v">—</div></div>
        </div>
        <div class="rows"><div class="row"><div class="n" style="font-weight:400;color:#8b9a8f">
          这段里没找到价目表上的商品。回头看看群里是怎么写的，或者让他补一句「几斤什么」。</div></div></div>`;
      pick.innerHTML = `<tr><td colspan="4" style="padding:18px 16px;color:#99a89c">没有可拣的货。</td></tr>`;
      stamp.textContent = '未识别';
      alerts.innerHTML = R.unknown.length
        ? `<div class="alert bad">${ICON.bad}<div><span class="t">这几行没看懂：</span><ul>${
            R.unknown.map(u => `<li>「${esc(u.raw)}」—— ${esc(u.why)}</li>`).join('')}</ul></div></div>`
        : '';
      return;
    }

    /* ---- 单子主体 ---- */
    const rowsHtml = R.orders.map((o, i) => `
      <div class="row">
        <div class="p">${money(o.subtotal)} 元</div>
        <div class="n">${i + 1}. ${esc(o.name)}${o.needsCheck ? '<small>含 +1 追加，需确认</small>' : ''}</div>
        <div class="items">${o.items.map(it =>
          `<span>${esc(it.name)} <b>${it.qty}${esc(it.unit)}</b>${
            it.explicit ? '' : '<i>（没写数）</i>'}</span>`).join('')}</div>
      </div>`).join('');

    slip.innerHTML = `
      <div class="slip-top">
        <div>
          <h3>分货单</h3>
          <div class="meta">no. 1130-${String(R.count).padStart(2, '0')}${String(R.itemCount).padStart(2, '0')} ｜ 11月30日 周一</div>
        </div>
        <div class="seal">已拆单<b>按单分装</b></div>
      </div>
      <div class="three">
        <div><div class="k">① 谁买</div><div class="v">${R.count} 人</div></div>
        <div><div class="k">② 多少样</div><div class="v">${R.itemCount} 项</div></div>
        <div><div class="k">③ 合计</div><div class="v">${money(R.total)} 元</div></div>
      </div>
      <div class="rows">${rowsHtml}</div>
      <div class="sum">
        <span class="lab">应收合计</span>
        <span class="big">${money(R.total)}</span><span class="cur">元</span>
      </div>
      <div class="slip-foot">
        <span>人均 ${money(R.avg)} 元</span>
        <span>${R.rows.length} 样货</span>
        <span>${R.vague.length ? R.vague.length + ' 项待确认' : '数量齐全'}</span>
      </div>`;

    stamp.textContent = `${R.count} 人 · ${money(R.total)} 元`;

    /* ---- 拣货清单 ---- */
    pick.innerHTML = R.rows.map(r => `
      <tr>
        <td class="nm">${esc(r.name)}</td>
        <td class="q">${r.qty}${esc(r.unit)}</td>
        <td class="q">${money(r.amount)}</td>
        <td class="who">${r.people.map(esc).join('、')}</td>
      </tr>`).join('') || `<tr><td colspan="4" style="padding:18px 16px;color:#99a89c">没有可拣的货。</td></tr>`;

    /* ---- 提示 ---- */
    let html = '';

    if (R.vague.length) {
      const items = R.vague.map(v => `「${esc(v.who)}」的${esc(v.item.name)}`).join('、');
      html += `<div class="alert warn">${ICON.warn}<div><span class="t">${R.vague.length} 项没写数量，暂按 1 份算。</span>
        ${items}。截单前在群里问一句，改了我再下单。</div></div>`;
    }

    if (R.unknown.length) {
      html += `<div class="alert bad">${ICON.bad}<div><span class="t">下面几行没认出来，钱没算进去：</span>
        <ul>${R.unknown.map(u => `<li>「${esc(u.raw)}」—— ${esc(u.why)}</li>`).join('')}</ul></div></div>`;
    }

    if (R.refuse.length) {
      html += `<div class="alert bad">${ICON.bad}<div><span class="t">有一行碰到不接的东西了，给拦下来了：</span>
        <ul>${R.refuse.map(r => `<li>「${esc(r.line)}」—— ${esc(r.reason)}</li>`).join('')}</ul></div></div>`;
    }

    if (R.orders.some(o => o.needsCheck)) {
      html += `<div class="alert info">${ICON.info}<div><span class="t">有人接龙只写了「+1」。</span>
        份数先挂在上面那个人身上了，但加的是哪一样真看不出来，分货前得问一句。</div></div>`;
    }

    if (!R.vague.length && !R.unknown.length && !R.refuse.length) {
      html += `<div class="alert ok">${ICON.ok}<div><span class="t">这单没毛病，照着拿货就行。</span>
        数量都写了，商品也都对上了。</div></div>`;
    }

    alerts.innerHTML = html;
  }

  /* ---------------- 打印 / 复制 ---------------- */
  var btnPrint = $('#btn-print');
  if (btnPrint) btnPrint.addEventListener('click', function () { window.print(); });

  var btnCopy = $('#btn-copy');
  if (btnCopy) btnCopy.addEventListener('click', function () {
    var raw = $('#q').value.trim();
    if (!raw) return;
    var R = window.JIELONG.parseChain(raw);
    if (!R.orders.length) return;
    var lines = ['分货单 · 11月30日 周一'];
    R.orders.forEach(function (o, i) {
      lines.push((i + 1) + '. ' + o.name + '：' + o.items.map(function (it) {
        return it.name + ' ' + it.qty + it.unit;
      }).join('、') + '（' + money(o.subtotal) + ' 元）');
    });
    lines.push('合计 ' + money(R.total) + ' 元，' + R.count + ' 人 ' + R.itemCount + ' 项');
    if (R.vague.length) lines.push('⚠ ' + R.vague.length + ' 项没写数量，按 1 份记，需确认');
    var text = lines.join('\n');
    var done = function () {
      btnCopy.textContent = '已复制';
      setTimeout(function () { btnCopy.textContent = '复制文字版'; }, 1400);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { window.prompt('复制下面的文字', text); });
    } else {
      window.prompt('复制下面的文字', text);
    }
  });


  /* ---------------- 价目表 ---------------- */
  let filterKw = '';
  function renderTable(kw) {
    filterKw = kw === undefined ? filterKw : kw;
    const q = filterKw.trim().toLowerCase();
    const cats = [];
    for (const g of window.GOODS) if (cats.indexOf(g.cat) < 0) cats.push(g.cat);

    let total = 0;
    const groups = cats.map(cat => {
      const cells = window.GOODS.filter(g => g.cat === cat).filter(g => {
        const line = `${g.name} ${g.cat} ${g.price} ${g.note} ${g.words.join(' ')}`.toLowerCase();
        return !q || line.indexOf(q) >= 0;
      });
      total += cells.length;
      return { cat, cells };
    }).filter(x => x.cells.length);

    $('#cnt').textContent = `${total} 样 / ${groups.length} 类`;

    if (!total) {
      $('#tb').innerHTML = `<tr><td colspan="4" style="padding:26px;text-align:center;color:#99a89c">
        价目表里没有这一样。那就先不报价，问清再定。</td></tr>`;
      return;
    }

    $('#tb').innerHTML = groups.map(x => `
      <tr class="grp"><td colspan="4">${esc(x.cat)}<span class="badge">${x.cells.length} 样</span></td></tr>
      ${x.cells.map(g => `
        <tr>
          <td class="nm">${esc(g.name)}</td>
          <td style="color:#77887c;font-size:12.5px">${esc(g.cat)}</td>
          <td class="pr">${money(g.price)} 元 / ${esc(g.unit)}</td>
          <td class="note">${esc(g.note)}</td>
        </tr>`).join('')}`).join('');
  }

  $('#filt').addEventListener('input', e => renderTable(e.target.value));

  /* ---------------- 不接 + 话术 ---------------- */
  function renderRefuse() {
    const rows = (window.REFUSE || []).map(r => `
      <tr><td class="nm">${esc(labelOf(r.id))}</td><td class="note">${esc(r.reason)}</td></tr>`);
    $('#refuse').innerHTML = rows.join('');
  }
  function labelOf(id) {
    return ({ seafood: '活鲜', cold_frozen: '速冻食品', medicine: '药品保健', bulk: '大宗米面油', custom: '定制现宰' })[id] || id;
  }

  function renderTalk() {
    $('#talk').innerHTML = (window.TALK || []).map(t => `
      <tr><td class="nm">${esc(t.when)}</td><td class="note" style="color:var(--ink2)">${esc(t.say)}</td></tr>`).join('');
  }

  /* ---------------- 启动 ---------------- */
  renderTable('');
  renderRefuse();
  renderTalk();
  $('#q').value = SAMPLES[0];
  render();

  /* 输入去抖 */
  let timer = null;
  $('#q').addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(render, 90);
  });
})();
