/* Состояние демо: гость, бариста, журнал, правила.
   Хранится в localStorage и синхронизируется между вкладками — можно открыть «гостя» и «бариста» в разных окнах.
   Логика проверок (QR меняется каждые 30 секунд, пауза между штампами, PIN) такая же, как будет на сервере в рабочей версии. */
(function () {
  "use strict";

  var CFG = window.DEMO_CONFIG;
  var SCAN_TTL = 3 * 60 * 1000; // сколько бариста «держит» отсканированного гостя открытым
  var GRACE_MS = 5000;          // предыдущий QR принимаем только первые 5 секунд после смены
  var MIN = 60 * 1000;

  // Ключ хранилища зависит от настроек: поменяли config.js — демо начинается с чистого листа
  function hashText(text) {
    var h = 0x811c9dc5;
    for (var i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(36);
  }
  var KEY = "archa-loyalty-demo-v2-" + hashText(JSON.stringify([CFG.brand, CFG.settings, CFG.baristas, CFG.seed]));

  var listeners = [];
  var channel = null;
  try { channel = new BroadcastChannel("archa-loyalty-demo"); } catch (e) { channel = null; }

  function clone(value) { return JSON.parse(JSON.stringify(value)); }

  // Короткая подпись токена (FNV-1a). На сервере здесь будет HMAC с секретом гостя.
  function sign(text) { return ("000000" + hashText(text)).slice(-6); }

  function randomId(length) {
    var abc = "abcdefghjkmnpqrstuvwxyz23456789";
    var out = "";
    for (var i = 0; i < length; i++) out += abc[Math.floor(Math.random() * abc.length)];
    return out;
  }

  function maskPhone(phone) {
    // 555123456 → +996 555 **-**-56 (как в маске ввода 555 12-34-56)
    var digits = String(phone || "").replace(/\D/g, "");
    return "+996 " + digits.slice(0, 3) + " **-**-" + digits.slice(-2);
  }

  function agoText(ms) {
    if (ms < MIN) return "только что";
    return "через " + Math.floor(ms / MIN) + " мин";
  }

  // Журнал «до демо»: так выглядят обычные будни кофейни
  function seedJournal(t) {
    var a = CFG.baristas[0] ? CFG.baristas[0].name : "Бариста";
    var b = CFG.baristas[1] ? CFG.baristas[1].name : a;
    var n = CFG.settings.stampsToGift;
    var rows = [
      [118, "Система", "join", "Новый гость: Эрмек · +996 700 **-**-31", "ok"],
      [96, a, "stamp", "Алина · +996 555 **-**-92 — +2 штампа, заказ на двоих", null],
      [74, a, "manual", "Бакыт · +996 777 **-**-55 — +1 штамп", "warn"],
      [52, b, "blocked", "Нурлан: повторный штамп через 3 мин", "warn"],
      [33, a, "gift", "Мээрим · +996 550 **-**-07 — выдан подарок", "ok"],
      [12, b, "stamp", "Нурлан · +996 700 **-**-18 — +1 штамп (" + Math.min(4, n - 1) + " из " + n + ")", null]
    ];
    return rows.map(function (r, i) {
      return { id: "s" + i, t: t - r[0] * MIN, who: r[1], action: r[2], text: r[3], flag: r[4] };
    }).reverse(); // новые сверху
  }

  function fresh() {
    var t = Date.now();
    return {
      v: 2,
      settings: clone(CFG.settings),
      guest: null,
      session: null,          // id бариста, который вошёл по PIN
      scan: null,             // { at, manual } — какого гостя бариста сейчас обслуживает
      journal: seedJournal(t),
      live: { stamps: 0, gifts: 0 },
      clockOffset: 0          // «перемотка» времени в демо
    };
  }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && parsed.v === 2) return parsed;
      }
    } catch (e) { /* приватный режим или битые данные — начинаем заново */ }
    return fresh();
  }

  var state = load();
  var lastJson = JSON.stringify(state);

  function now() { return Date.now() + (state.clockOffset || 0); }

  function emit(prev) {
    var snapshot = state;
    listeners.forEach(function (fn) {
      try { fn(snapshot, prev); } catch (e) { setTimeout(function () { throw e; }); }
    });
  }

  function commit(mutator) {
    var prev = clone(state);
    var result = mutator(state);
    var json = JSON.stringify(state);
    if (json === lastJson) return result; // ничего не изменилось — не шумим
    lastJson = json;
    try { localStorage.setItem(KEY, json); } catch (e) { /* без хранилища демо работает в одной вкладке */ }
    if (channel) channel.postMessage({ type: "sync" });
    emit(prev);
    return result;
  }

  function syncFromStorage() {
    var next = load();
    var json = JSON.stringify(next);
    if (json === lastJson) return;
    var prev = clone(state);
    state = next;
    lastJson = json;
    emit(prev);
  }

  if (channel) channel.onmessage = syncFromStorage;
  else window.addEventListener("storage", function (event) { if (event.key === KEY) syncFromStorage(); });

  function log(s, who, action, text, flag) {
    s.journal.unshift({ id: randomId(8), t: now(), who: who, action: action, text: text, flag: flag || null });
    if (s.journal.length > 60) s.journal.length = 60;
  }

  function barista(s) {
    return CFG.baristas.filter(function (b) { return b.id === s.session; })[0] || null;
  }

  function scanAlive(s) { return !!(s.scan && s.guest && now() - s.scan.at < SCAN_TTL); }

  // ===== QR =====
  function ttlMs() { return state.settings.qrTtlSec * 1000; }
  function windowAt(t) { return Math.floor(t / ttlMs()); }

  function tokenFor(win) {
    var g = state.guest;
    if (!g) return "";
    return g.id + "." + win + "." + sign(g.secret + ":" + win);
  }

  function verify(token) {
    var g = state.guest;
    var parts = String(token || "").split(".");
    if (!g || parts.length !== 3 || parts[0] !== g.id) return { ok: false, reason: "unknown" };
    var win = Number(parts[1]);
    if (sign(g.secret + ":" + win) !== parts[2]) return { ok: false, reason: "forged" };
    var current = windowAt(now());
    if (win === current) return { ok: true };
    // Гость мог показать код в последнюю секунду — предыдущий принимаем только первые 5 секунд
    if (win === current - 1 && now() % ttlMs() < GRACE_MS) return { ok: true };
    return { ok: false, reason: "expired", ageSec: Math.max(0, (current - win) * state.settings.qrTtlSec) };
  }

  // ===== Действия =====
  var api = {
    get: function () { return state; },
    now: now,
    maskPhone: maskPhone,
    baristas: CFG.baristas,

    subscribe: function (fn) {
      listeners.push(fn);
      return function () { listeners = listeners.filter(function (f) { return f !== fn; }); };
    },

    currentBarista: function () { return barista(state); },

    msToNextQr: function () { return ttlMs() - (now() % ttlMs()); },
    currentToken: function () { return tokenFor(windowAt(now())); },
    // Токен «со скриншота», снятого minutesAgo минут назад
    staleToken: function (minutesAgo) { return tokenFor(windowAt(now() - minutesAgo * MIN)); },

    join: function (name, phone) {
      return commit(function (s) {
        s.guest = {
          id: randomId(6),
          secret: randomId(16),
          name: name,
          phone: phone,
          joinedAt: now(),
          stamps: 0,
          gifts: 0,
          lastStampAt: null,
          history: [{ t: now(), type: "join" }]
        };
        s.scan = null;
        log(s, "Система", "join", "Новый гость: " + name + " · " + maskPhone(phone), "ok");
        return s.guest;
      });
    },

    leaveCard: function () {
      return commit(function (s) { s.guest = null; s.scan = null; });
    },

    login: function (pin) {
      var found = CFG.baristas.filter(function (b) { return b.pin === pin; })[0];
      return commit(function (s) {
        if (!found) {
          log(s, "Телефон бариста", "blocked", "Неверный PIN бариста", "warn");
          return null;
        }
        s.session = found.id;
        s.scan = null;
        return found;
      });
    },

    logout: function () {
      return commit(function (s) { s.session = null; s.scan = null; });
    },

    scan: function (token) {
      return commit(function (s) {
        var b = barista(s);
        if (!b) return { ok: false, reason: "no-session" };
        if (!s.guest) return { ok: false, reason: "no-guest" };
        var check = verify(token);
        if (!check.ok) {
          var age = check.ageSec >= 60 ? Math.floor(check.ageSec / 60) + " мин" : check.ageSec + " с";
          log(s, b.name, "blocked", check.reason === "expired" ? "Устаревший QR (снят " + age + " назад)" : "Поддельный QR", "warn");
          s.scan = null;
          return check;
        }
        s.scan = { at: now(), manual: false };
        return { ok: true };
      });
    },

    findByPhone: function (lastDigits) {
      return commit(function (s) {
        var b = barista(s);
        if (!b) return { ok: false, reason: "no-session" };
        var digits = String(lastDigits || "").replace(/\D/g, "");
        if (!s.guest || digits.length < 4 || s.guest.phone.slice(-digits.length) !== digits) {
          return { ok: false, reason: "not-found" };
        }
        s.scan = { at: now(), manual: true };
        return { ok: true };
      });
    },

    closeScan: function () {
      return commit(function (s) { s.scan = null; });
    },

    scanActive: function () { return scanAlive(state); },

    cooldownLeftMin: function () {
      var g = state.guest;
      if (!g || !g.lastStampAt) return 0;
      var left = state.settings.cooldownMin * MIN - (now() - g.lastStampAt);
      return left > 0 ? Math.ceil(left / MIN) : 0;
    },

    stamp: function (count) {
      count = Math.max(1, Math.min(3, count | 0));
      return commit(function (s) {
        var b = barista(s);
        var g = s.guest;
        if (!b) return { ok: false, reason: "no-session" };
        if (!scanAlive(s)) return { ok: false, reason: "no-scan" };
        var sinceMs = g.lastStampAt ? now() - g.lastStampAt : Infinity;
        var leftMs = s.settings.cooldownMin * MIN - sinceMs;
        if (leftMs > 0) {
          log(s, b.name, "blocked", g.name + ": повторный штамп " + agoText(sinceMs), "warn");
          return { ok: false, reason: "cooldown", waitMin: Math.ceil(leftMs / MIN), sinceMs: sinceMs };
        }
        var manual = s.scan.manual;
        g.stamps += count;
        g.lastStampAt = now();
        g.history.unshift({ t: now(), type: "stamp", count: count, by: b.name });
        if (g.history.length > 30) g.history.length = 30;
        s.live.stamps += count;
        var shown = Math.min(g.stamps, s.settings.stampsToGift);
        log(s, b.name, manual ? "manual" : "stamp",
          g.name + " · " + maskPhone(g.phone) + " — +" + count + " " + (count === 1 ? "штамп" : "штампа") +
          " (" + shown + " из " + s.settings.stampsToGift + ")",
          manual ? "warn" : null);
        return { ok: true, count: count, stamps: g.stamps };
      });
    },

    redeem: function () {
      return commit(function (s) {
        var b = barista(s);
        var g = s.guest;
        if (!b) return { ok: false, reason: "no-session" };
        if (!scanAlive(s)) return { ok: false, reason: "no-scan" };
        if (g.stamps < s.settings.stampsToGift) return { ok: false, reason: "not-ready" };
        g.stamps -= s.settings.stampsToGift;
        g.gifts += 1;
        g.history.unshift({ t: now(), type: "gift", by: b.name });
        s.live.gifts += 1;
        log(s, b.name, "gift", g.name + " · " + maskPhone(g.phone) + " — выдан подарок", "ok");
        return { ok: true, carry: g.stamps };
      });
    },

    setSetting: function (key, value) {
      return commit(function (s) { s.settings[key] = value; });
    },

    // Перемотка времени: чтобы не ждать паузу или показать визиты в разные дни
    advance: function (ms) {
      return commit(function (s) {
        s.clockOffset = (s.clockOffset || 0) + ms;
        if (s.scan) s.scan.at = now(); // бариста продолжает обслуживать того же гостя
      });
    },

    reset: function (keepSettings) {
      return commit(function (s) {
        var f = fresh();
        if (keepSettings) f.settings = clone(s.settings);
        Object.keys(s).forEach(function (k) { delete s[k]; });
        Object.assign(s, f);
      });
    }
  };

  window.Store = api;
})();
