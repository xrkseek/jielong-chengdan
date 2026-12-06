/* 接龙成单 · 解析引擎（纯前端，不联网，不存数据）
 *
 * 团长面对的是刷屏的微信群接龙，一行一人，长得像这样：
 *
 *   1. 王姐 五花肉2斤 大葱1把
 *   2. 老张+1
 *   3 李阿姨：排骨 1.5 斤，鸡蛋一板
 *   4. 小刘 土豆3斤 西红柿2斤 黄瓜1斤
 *
 * 四层结构，顺序不能反：
 *   ① 切行      —— 一行一人（接龙习惯），行首的「1.」「①」是序号不是数量
 *   ② 摘昵称    —— 行首到第一个「数字或商品词」之前，剩下的都算名字
 *   ③ 认商品    —— 词表最长优先占位，「五花肉」先占住，「肉」就不会再被当成别的
 *   ④ 配数字    —— 数字跟着它后面那个商品走；没数字的按 1 份，并标「按 1 份记」
 *
 * 取向：宁可标「没看懂」，也不猜。猜错的代价是团长自己贴钱。
 */
(function () {
  const CNY = { 零: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };

  /* ================= 中文数字 ================= */
  function cnNum(s) {
    if (!s) return NaN;
    if (s === '半') return 0.5;
    if (s.indexOf('点') >= 0) {
      const p = s.split('点');
      const ip = cnNum(p[0] || '零');
      if (!Number.isFinite(ip)) return NaN;
      let fp = 0, mul = 0.1;
      for (const ch of p[1]) {
        if (ch === '半') { fp += 0.5; break; }
        if (!(ch in CNY)) return NaN;
        fp += CNY[ch] * mul;
        mul /= 10;
      }
      return ip + fp;
    }
    if (s.indexOf('十') >= 0) {
      const p = s.split('十');
      const tens = p[0] ? (p[0] in CNY ? CNY[p[0]] : NaN) : 1;
      const ones = p[1] ? (p[1] === '半' ? 0.5 : (p[1] in CNY ? CNY[p[1]] : NaN)) : 0;
      return tens * 10 + ones;
    }
    if (s.length === 1) return s in CNY ? CNY[s] : NaN;
    return NaN;
  }

  const CN_CHUNK = '([零一二三四五六七八九十两半]+(?:点[零一二三四五六七八九半]+)?)';

  /* ================= 词表 ================= */
  function buildLex() {
    const lex = [];
    for (const g of window.GOODS) for (const w of g.words) lex.push({ id: g.id, w });
    lex.sort((a, b) => b.w.length - a.w.length);   // 最长优先
    return lex;
  }
  const LEX = buildLex();
  const GOODS_BY_ID = {};
  for (const g of window.GOODS) GOODS_BY_ID[g.id] = g;

  /* ================= ① 切行 ================= */
  /* 微信接龙的序号有 1. / 1、/ ① / 1） / -  几种，删掉它们，别当数量 */
  function splitLines(text) {
    return text
      .split(/\r?\n/)
      .map(s => s.trim())
      .filter(Boolean)
      .map(s => s.replace(/^\s*(?:\d{1,3}\s*[.、）)．]|[-*·•]|[①-⑳])\s*/, '').trim())
      .filter(Boolean);
  }

  /* ================= ③ 认商品（最长优先占位） ================= */
  function scanGoods(s) {
    const taken = new Array(s.length).fill(false);
    const hits = [];
    for (const e of LEX) {
      let from = 0;
      for (;;) {
        const i = s.indexOf(e.w, from);
        if (i < 0) break;
        let free = true;
        for (let k = i; k < i + e.w.length; k++) {
          if (taken[k]) { free = false; break; }
        }
        if (free) {
          for (let k = i; k < i + e.w.length; k++) taken[k] = true;
          hits.push({ id: e.id, w: e.w, at: i, end: i + e.w.length });
        }
        from = i + e.w.length;
      }
    }
    return hits.sort((a, b) => a.at - b.at);
  }

  /* ================= ② 摘昵称 ================= */
  /* 昵称 = 行首到「第一个商品词或第一个真数量」之间的文字。
     两个都要看，取更靠前的那个：
       「老张 2斤五花肉」——商品词在后面，但 2 斤已经属于他了
       「王姐 五花肉2斤」——商品词就在前面
     门牌数字（3号楼、5栋、2单元）不算数量，属于昵称。 */
  const ADDR_AFTER = /^(号楼|栋|单元|楼|室|门|岁)/;

  function firstRealNumber(line) {
    /* 阿拉伯数字 */
    const re = /\d+/g;
    let m;
    while ((m = re.exec(line)) !== null) {
      if (!ADDR_AFTER.test(line.slice(m.index + m[0].length))) return m.index;
    }
    /* 中文数字 */
    const reCn = new RegExp(CN_CHUNK, 'g');
    while ((m = reCn.exec(line)) !== null) {
      const after = line.slice(m.index + m[0].length);
      if (!ADDR_AFTER.test(after)) return m.index;
    }
    return -1;
  }

  function pickName(line, hits) {
    let cut = line.length;
    if (hits.length) cut = hits[0].at;

    const numAt = firstRealNumber(line);
    if (numAt >= 0 && numAt < cut) cut = numAt;

    const raw = line.slice(0, cut);
    const name = raw
      .replace(/[\s,，:：、+\-—~～.!！?？()（）[\]【】"'"'']/g, '')
      .replace(/^(?:报名|接龙|我要|来)/, '')
      .trim();
    return { name: name || '（没写名）', rest: line.slice(cut) };
  }

  /* ================= ④ 配数字 =================
   * 规则一句话：「每个数字，属于离它最近、且在它前面的那个商品」。
   *
   * 这条规则同时解决了三种写法：
   *   2斤五花肉      → 数字在前，最近的商品是五花肉
   *   五花肉2斤      → 数字在后，最近的（前面的）商品还是五花肉
   *   土豆3斤 西红柿 → 3 斤离土豆近、离西红柿远，归土豆；西红柿没数字，按 1 份
   *
   * 之前按「先后顺序逐段切」是错的：会把上一项的数量顺延给下一项。
   */
  const UNIT = '(斤|把|板|块|个|份|袋|盒)?';

  /* 找出该行所有「数量」的位置：阿拉伯数字 / 中文数字 + 可选单位。
     hits 是商品词占用的区间——落在里面的匹配必须丢掉，
     否则「五花肉」的「五」会被当成 5 斤。 */
  function findQuantities(seg, hits) {
    const out = [];
    const blocked = (at, end) => (hits || []).some(h => at < h.end && end > h.at);

    /* 阿拉伯数字（排除「3号楼」这种紧跟着楼/单元/室的） */
    const reNum = /(\d+(?:\.\d+)?)\s*(斤|把|板|块|个|份|袋|盒)?/g;
    let m;
    while ((m = reNum.exec(seg)) !== null) {
      const at = m.index, end = m.index + m[0].length;
      if (blocked(at, end)) continue;                        // 落在商品词里
      if (ADDR_AFTER.test(seg.slice(end))) continue;          // 门牌/年龄，不是数量
      out.push({
        at: m.index, end: m.index + m[0].length, raw: m[0].trim(),
        value: parseFloat(m[1]), unit: m[2] || null,
      });
    }

    /* 中文数字（避开已经落在阿拉伯数字区间里的） */
    const reCn = new RegExp(CN_CHUNK + '\\s*' + UNIT, 'g');
    while ((m = reCn.exec(seg)) !== null) {
      const at = m.index, end = m.index + m[0].length;
      if (out.some(q => at < q.end && end > q.at)) continue;
      if (blocked(at, end)) continue;                         // 「五花肉」的「五」
      if (ADDR_AFTER.test(seg.slice(end))) continue;
      const v = cnNum(m[1]);
      if (!Number.isFinite(v) || v <= 0) continue;
      out.push({ at, end, raw: m[0].trim(), value: v, unit: m[2] || null });
    }

    return out.sort((a, b) => a.at - b.at);
  }

  /* 把数量分配给商品：每个数量归「在它前面且离它最近」的商品；
     前面没有商品的，归「在它后面且离它最近」的商品（处理「2斤五花肉」）。
     一个商品最多拿一个数量，拿了之后从池子里删掉。 */
  function assignQuantities(hits, quants) {
    const bag = new Map();          // goodsIndex -> quantity
    const used = new Set();

    for (const q of quants) {
      /* 候选一：在我前面的最后一个商品（紧挨着更近） */
      let best = -1, bestGap = Infinity;
      for (let i = 0; i < hits.length; i++) {
        if (bag.has(i)) continue;
        const h = hits[i];
        if (h.end <= q.at) {
          const gap = q.at - h.end;
          if (gap < bestGap) { bestGap = gap; best = i; }
        }
      }
      /* 候选二：前面没有可用商品 → 找后面最近的 */
      if (best < 0) {
        bestGap = Infinity;
        for (let i = 0; i < hits.length; i++) {
          if (bag.has(i)) continue;
          const h = hits[i];
          if (h.at >= q.end) {
            const gap = h.at - q.end;
            if (gap < bestGap) { bestGap = gap; best = i; }
          }
        }
      }
      if (best >= 0 && !used.has(best)) {
        bag.set(best, q);
        used.add(best);
      }
    }
    return bag;
  }

  /* ================= 一行 → 若干项 ================= */
  function parseLine(line, nameHint) {
    const hits = scanGoods(line);
    const picked = pickName(line, hits);
    const name = picked.name !== '（没写名）' ? picked.name : (nameHint || '（没写名）');

    /* 昵称占掉的区间不能当数量来源：把那段涂成空格再找数字 */
    const nameEnd = line.length - picked.rest.length;
    const masked = ' '.repeat(nameEnd) + line.slice(nameEnd);

    const quants = findQuantities(masked, hits);
    const bag = assignQuantities(hits, quants);

    const items = hits.map((h, i) => {
      const goods = GOODS_BY_ID[h.id];
      const q = bag.get(i);
      const qty = q ? q.value : 1;
      const unit = (q && q.unit) || goods.unit;
      return {
        id: goods.id, name: goods.name, cat: goods.cat, unit,
        qty, price: goods.price,
        amount: Math.round(goods.price * qty * 100) / 100,
        explicit: !!q,
        source: q ? q.raw : '（没写数）',
        word: h.w, note: goods.note,
      };
    });

    return { name, items, raw: line, noGoods: hits.length === 0 };
  }

  /* ================= 主流程 ================= */
  function parseChain(text) {
    const lines = splitLines(text);
    const orders = [];
    const unknown = [];
    const refuse = [];

    let lastName = null;

    for (const line of lines) {
      /* 不接的品类先拦：宁可当面说做不了，也不开出去再赔 */
      let blocked = null;
      for (const rule of (window.REFUSE || [])) {
        if (rule.pattern.test(line)) { blocked = { reason: rule.reason, line }; break; }
      }
      if (blocked) { refuse.push(blocked); continue; }

      /* 「+1」「＋1」「加1」：追加到上一个人的单上，但要提醒人工确认 */
      const plus = line.match(/(?:^|\\s)[+＋加]\\s*(\\d+)\\s*$/);
      if (plus && orders.length) {
        const prev = orders[orders.length - 1];
        prev.more = (prev.more || 0) + parseInt(plus[1], 10);
        prev.needsCheck = true;
        continue;
      }

      const r = parseLine(line, lastName);
      if (r.noGoods) {
        unknown.push({ name: r.name, raw: line, why: '这一行没认出商品，价目表里对不上' });
        continue;
      }
      lastName = r.name;
      orders.push(r);
    }

  /* 汇总 */
    const rows = [];
    let total = 0;
    for (const o of orders) for (const it of o.items) { total += it.amount; }
    total = Math.round(total * 100) / 100;

    /* 按商品归并，出拣货清单 */
    const byGoods = new Map();
    for (const o of orders) {
      for (const it of o.items) {
        const cur = byGoods.get(it.id);
        if (cur) {
          cur.qty = Math.round((cur.qty + it.qty) * 100) / 100;
          cur.amount = Math.round((cur.amount + it.amount) * 100) / 100;
          cur.people.push(o.name);
        } else {
          byGoods.set(it.id, {
            id: it.id, name: it.name, unit: it.unit, qty: it.qty, price: it.price,
            amount: it.amount, people: [o.name], note: it.note,
          });
        }
      }
    }

    const vague = [];
    for (const o of orders) for (const it of o.items) if (!it.explicit) vague.push({ who: o.name, item: it });

    const count = orders.length;
    const itemCount = orders.reduce((a, o) => a + o.items.length, 0);

    return {
      raw: text,
      orders: orders.map(o => ({
        ...o,
        subtotal: Math.round(o.items.reduce((a, it) => a + it.amount, 0) * 100) / 100,
      })),
      rows: Array.from(byGoods.values()),
      unknown, refuse, vague,
      total,
      count, itemCount,
      avg: count ? Math.round(total / count * 100) / 100 : 0,
    };
  }

  /* ================= 对账：谁给了钱、谁还差 ================= */
  /* 团长最怕的是"钱对不上"。这里只算差额，不碰支付。 */
  function reconcile(result, paidMap) {
    const rows = result.orders.map(o => {
      const paid = (paidMap && paidMap[o.name]) || 0;
      return {
        name: o.name, due: o.subtotal, paid: Math.round(paid * 100) / 100,
        diff: Math.round((o.subtotal - paid) * 100) / 100,
      };
    });
    const due = Math.round(rows.reduce((a, r) => a + r.due, 0) * 100) / 100;
    const paid = Math.round(rows.reduce((a, r) => a + r.paid, 0) * 100) / 100;
    return {
      rows,
      due, paid,
      diff: Math.round((due - paid) * 100) / 100,
      short: rows.filter(r => r.diff > 0.009),
      over: rows.filter(r => r.diff < -0.009),
    };
  }

  window.JIELONG = {
    parseChain, parseLine, scanGoods, pickName, findQuantities, assignQuantities,
    cnNum, splitLines, reconcile,
  };
})();
