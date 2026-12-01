// Game Ratings — store side: shows every price again in the currency you choose
// (Millennium settings → Game Ratings). The store's own currency is detected automatically.
const MILLENNIUM_IS_CLIENT_MODULE = false;
const pluginName = "game-ratings";

function InitializePlugins() {
    const list = window.PLUGIN_LIST || (window.PLUGIN_LIST = {});
    if (!list[pluginName]) list[pluginName] = {};
    const store = window.MILLENNIUM_PLUGIN_SETTINGS_STORE || (window.MILLENNIUM_PLUGIN_SETTINGS_STORE = {});
    if (!store[pluginName]) store[pluginName] = { settingsStore: {} };
    if (!window.MILLENNIUM_SIDEBAR_NAVIGATION_PANELS) window.MILLENNIUM_SIDEBAR_NAVIGATION_PANELS = {};
}
InitializePlugins();

const __call_server_method__ = (name, args) => Millennium.callServerMethod(pluginName, name, args);

let PluginEntryPointMain = function () {
    return (function (exports) {
        "use strict";
        const LOG = "[game-ratings/store]";
        const RATE_KEY = "game-ratings:rate:v2";
        const DETECT_KEY = "game-ratings:store-currency";
        const RATE_TTL = 6 * 60 * 60 * 1000;

        // Steam's currency ids (g_rgWalletInfo.wallet_currency) and how each currency is written on store pages.
        // sym = regexes that identify a price in that currency (most specific first).
        const CUR = {
            USD: { id: 1, sym: [/(^|[^A-Z$])\$\s?\d|\d\s?USD/] },
            GBP: { id: 2, sym: [/£/] },
            EUR: { id: 3, sym: [/€/] },
            CHF: { id: 4, sym: [/CHF/] },
            RUB: { id: 5, sym: [/₽|руб/] },
            PLN: { id: 6, sym: [/zł/] },
            BRL: { id: 7, sym: [/R\$/] },
            JPY: { id: 8, sym: [/¥|￥/] },
            NOK: { id: 9, sym: [/\bkr\b/] },
            IDR: { id: 10, sym: [/Rp/] },
            MYR: { id: 11, sym: [/RM/] },
            PHP: { id: 12, sym: [/₱|P\d/] },
            SGD: { id: 13, sym: [/S\$/] },
            THB: { id: 14, sym: [/฿/] },
            VND: { id: 15, sym: [/₫/] },
            KRW: { id: 16, sym: [/₩/] },
            TRY: { id: 17, sym: [/₺|\bTL\b/] },
            UAH: { id: 18, sym: [/₴|\bUAH\b/] },
            MXN: { id: 19, sym: [/Mex\$/] },
            CAD: { id: 20, sym: [/CDN\$/] },
            AUD: { id: 21, sym: [/A\$/] },
            NZD: { id: 22, sym: [/NZ\$/] },
            CNY: { id: 23, sym: [/¥|￥/] },
            INR: { id: 24, sym: [/₹/] },
            CLP: { id: 25, sym: [/CLP\$/] },
            PEN: { id: 26, sym: [/S\/\./] },
            COP: { id: 27, sym: [/COL\$/] },
            ZAR: { id: 28, sym: [/\bR\s?\d/] },
            HKD: { id: 29, sym: [/HK\$/] },
            TWD: { id: 30, sym: [/NT\$/] },
            SAR: { id: 31, sym: [/\bSR\b|ر\.س|\bSAR\b/] },
            AED: { id: 32, sym: [/\bAED\b|د\.إ/] },
            ARS: { id: 34, sym: [/ARS\$/] },
            ILS: { id: 35, sym: [/₪/] },
            KZT: { id: 37, sym: [/₸/] },
            KWD: { id: 38, sym: [/\bKD\b/] },
            QAR: { id: 39, sym: [/\bQR\b/] },
            CRC: { id: 40, sym: [/₡/] },
            UYU: { id: 41, sym: [/\$U/] },
        };
        const BY_ID = Object.fromEntries(Object.entries(CUR).map(([k, v]) => [v.id, k]));

        const unquote = (r) => {
            if (typeof r === "string" && r.length > 1 && r[0] === '"') { try { return JSON.parse(r); } catch { } }
            return r;
        };

        // 1) the currency this store shows (auto), 2) the currency the user wants to see
        function detectStoreCurrency() {
            try {
                const w = window.g_rgWalletInfo;
                if (w && BY_ID[w.wallet_currency]) return BY_ID[w.wallet_currency];
            } catch { }
            const meta = document.querySelector('meta[itemprop="priceCurrency"]');
            if (meta && CUR[meta.content]) return meta.content;
            try { const saved = localStorage.getItem(DETECT_KEY); if (saved && CUR[saved]) return saved; } catch { }
            return null;
        }

        const rates = {};
        async function getRate(from, to) {
            if (from === to) return 1;
            const key = from + ">" + to;
            if (rates[key]) return rates[key];
            try {
                const all = JSON.parse(localStorage.getItem(RATE_KEY) || "{}");
                const hit = all[key];
                if (hit && Date.now() - hit.t < RATE_TTL) { rates[key] = hit.r; return hit.r; }
            } catch { }
            try {
                const r = parseFloat(unquote(await __call_server_method__("get_rate", { a_from: from, b_to: to })));
                if (r > 0) {
                    rates[key] = r;
                    const all = JSON.parse(localStorage.getItem(RATE_KEY) || "{}");
                    all[key] = { r, t: Date.now() };
                    localStorage.setItem(RATE_KEY, JSON.stringify(all));
                    return r;
                }
            } catch (e) { console.warn(LOG, "rate", e); }
            return null;
        }

        // "1 299,99₴" / "₴1,299.99" / "1299₴" / "¥ 98.00" -> number
        function parseAmount(text) {
            const m = text.match(/(\d[\d\s  .,']*)/);
            if (!m) return null;
            let n = m[1].replace(/[\s  ']/g, "").replace(/[.,]$/, "");
            const lastSep = Math.max(n.lastIndexOf(","), n.lastIndexOf("."));
            if (lastSep >= 0 && n.length - lastSep - 1 <= 2) {
                n = n.slice(0, lastSep).replace(/[.,]/g, "") + "." + n.slice(lastSep + 1);
            } else {
                n = n.replace(/[.,]/g, "");
            }
            const v = parseFloat(n);
            return isFinite(v) ? v : null;
        }

        function fmt(v) {
            if (v >= 100) return Math.round(v).toLocaleString("en-US");
            if (v >= 10) return v.toFixed(1);
            return v.toFixed(2);
        }

        const STYLE = `.gr-sar{margin-left:5px;font-size:.82em;font-weight:500;color:#8fc8e8;opacity:.9;white-space:nowrap}
.gr-sar-strike{text-decoration:line-through;opacity:.6}`;
        function ensureStyle() {
            if (document.getElementById("gr-sar-style")) return;
            const s = document.createElement("style");
            s.id = "gr-sar-style"; s.textContent = STYLE + DEALS_STYLE;
            (document.head || document.documentElement).appendChild(s);
        }

        const SKIP = /^(SCRIPT|STYLE|TEXTAREA|INPUT|SELECT|OPTION|NOSCRIPT|A)$/;
        // short text, mostly digits, plus the store currency's mark
        const looksLikePrice = (t, re) => t.length <= 24 && /\d/.test(t) && re.some((r) => r.test(t)) &&
            (t.replace(/[^\d]/g, "").length >= t.replace(/\s/g, "").length * 0.3);

        async function convertAll(from, to) {
            ensureStyle();
            const re = CUR[from].sym;
            const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
                acceptNode(n) {
                    const t = (n.nodeValue || "").trim();
                    const p = n.parentElement;
                    if (!t || !p || SKIP.test(p.tagName) || p.closest(".gr-sar")) return NodeFilter.FILTER_REJECT;
                    return looksLikePrice(t, re) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
                }
            });
            const nodes = [];
            for (let n = walker.nextNode(); n; n = walker.nextNode()) nodes.push(n);
            if (!nodes.length) return;
            const rate = await getRate(from, to);
            if (!rate) return;
            for (const node of nodes) {
                const text = node.nodeValue.trim();
                const p = node.parentElement;
                if (!p) continue;
                if (p.dataset.grSarFor === text + to && p.nextElementSibling?.classList?.contains("gr-sar")) continue;
                const amount = parseAmount(text);
                if (amount == null || amount <= 0) continue;
                const old = p.nextElementSibling;
                if (old && old.classList.contains("gr-sar")) old.remove();
                const tag = document.createElement("span");
                tag.className = "gr-sar";
                if (getComputedStyle(p).textDecorationLine.includes("line-through")) tag.classList.add("gr-sar-strike");
                tag.textContent = `≈ ${fmt(amount * rate)} ${to}`;
                tag.title = `${text} ≈ ${fmt(amount * rate)} ${to}  (1 ${from} = ${rate < 0.01 ? rate.toPrecision(3) : rate.toFixed(4)} ${to})`;
                p.dataset.grSarFor = text + to;
                p.insertAdjacentElement("afterend", tag);
            }
        }

        let settings = null;
        async function loadSettings() {
            try {
                const raw = unquote(await __call_server_method__("get_currency_settings", {}));
                settings = typeof raw === "string" ? JSON.parse(raw) : raw;
            } catch { settings = { from: "AUTO", to: "SAR", enabled: true }; }
        }

        let timer = null, running = false;
        function schedule() {
            clearTimeout(timer);
            timer = setTimeout(async () => {
                if (running) { schedule(); return; }
                running = true;
                try {
                    if (!settings) await loadSettings();
                    ensureStyle();
                    dealsPanel().catch((e) => console.warn(LOG, "deals", e));
                    try { achGuideLinks(); } catch (e) { console.warn(LOG, "ach", e); }
                    try { if (features && features.hideBroadcast === true && !document.getElementById("gr-hide-bc")) { const st = document.createElement("style"); st.id = "gr-hide-bc";
                        st.textContent = "#broadcast,#broadcast_container,.broadcast_live_stream_ctn,.game_page_broadcast,[id^='broadcast_'],[class*='broadcast_ctn'],[class*='BroadcastWidget']{display:none!important}"; document.head.appendChild(st); } } catch { }
                    themeColors().catch(() => { });
                    if (!settings.enabled) return;
                    const from = settings.from && settings.from !== "AUTO" ? settings.from : detectStoreCurrency();
                    if (!from || !CUR[from]) return;
                    try { localStorage.setItem(DETECT_KEY, from); } catch { }
                    if (from === settings.to) return;   // already the currency you want
                    await convertAll(from, settings.to);
                } catch (e) { console.warn(LOG, e); }
                finally { running = false; }
            }, 500);
        }

        // ---------- "Prices in other stores" panel on store game pages (CheapShark, prices in USD) ----------
        const STORE_NAMES = { 1: "Steam", 2: "GamersGate", 3: "Green Man Gaming", 7: "GOG", 11: "Humble Store", 13: "Ubisoft Store",
            15: "Fanatical", 21: "WinGameStore", 23: "GameBillet", 25: "Epic Games Store", 27: "Gamesplanet", 30: "IndieGala", 35: "DreamGame" };
        let features = null;
        async function loadFeatures() {
            try {
                let v = unquote(await __call_server_method__("get_features", {}));
                features = typeof v === "string" ? JSON.parse(v || "{}") : (v || {});
            } catch { features = {}; }
        }
        const on = (k) => !features || features[k] !== false;

        // ---------- achievements page (community): a "Guide" button on every achievement ----------
        function achGuideLinks() {
            if (!/steamcommunity\.com/.test(location.hostname) || !on("achGuides")) return;
            const rows = document.querySelectorAll(".achieveRow:not([data-gr-guide])");
            if (!rows.length) return;
            const game = (document.querySelector(".profile_small_header_location")?.textContent
                || document.querySelector(".gameLogo img")?.alt
                || document.title.split("::").pop() || "").replace(/[™®©]/g, "").trim();
            if (!document.getElementById("gr-ach-css")) {
                const st = document.createElement("style"); st.id = "gr-ach-css";
                st.textContent = `.gr-guide{display:inline-block;margin-top:6px;padding:3px 10px;border-radius:999px;background:rgba(102,192,244,.15);border:1px solid rgba(102,192,244,.45);
                    color:#66c0f4!important;font-size:12px;font-weight:600;text-decoration:none!important}.gr-guide:hover{background:rgba(102,192,244,.3);color:#fff!important}`;
                document.head.appendChild(st);
            }
            for (const row of rows) {
                row.dataset.grGuide = "1";
                const name = row.querySelector("h3")?.textContent?.trim();
                if (!name) continue;
                const url = "https://www.youtube.com/results?search_query=" + encodeURIComponent(`${game} ${name} achievement`);
                const a = document.createElement("a");
                a.className = "gr-guide"; a.textContent = "▶ Video"; a.title = "YouTube videos: how to get it";
                a.href = "steam://openurl_external/" + url;
                (row.querySelector(".achieveTxt") || row).appendChild(a);
            }
        }

        // same colours as the library (saved by the plugin settings)
        let themeDone = false;
        async function themeColors() {
            if (themeDone) return;
            themeDone = true;
            let cfg = {};
            try { const v = unquote(await __call_server_method__("get_theme_colors", {})); cfg = typeof v === "string" ? JSON.parse(v || "{}") : (v || {}); } catch { }
            if (!cfg.a1 && !cfg.bg) return;
            const v = {};
            if (cfg.a1) { v["--st-accent-1"] = cfg.a1; v["--st-accent-2"] = cfg.a2 || cfg.a1; }
            if (cfg.bg === "oled") { v["--st-background"] = "0, 0, 0"; v["--st-color-1"] = "0, 0, 0"; v["--st-color-3"] = "0, 0, 0"; }
            const st = document.createElement("style");
            st.id = "gr-themecolors";
            st.textContent = ":root{" + Object.entries(v).map(([k, x]) => `${k}:${x}!important`).join(";") + "}";
            document.head.appendChild(st);
        }

        async function dealsPanel() {
            const m = /\/app\/(\d+)/.exec(location.pathname);
            if (!m || !location.hostname.includes("steampowered.com")) return;
            if (document.getElementById("gr-deals")) return;
            if (!features) await loadFeatures();
            if (!on("storeDeals")) return;
            const anchor = document.querySelector("#game_area_purchase") || document.querySelector(".game_area_purchase_game_wrapper");
            if (!anchor) return;
            let j;
            try {
                const raw = unquote(await __call_server_method__("get_deals", { a_appid: m[1] }));
                j = typeof raw === "string" ? JSON.parse(raw) : raw;
            } catch { return; }
            if (!j || !Array.isArray(j.deals) || !j.deals.length || document.getElementById("gr-deals")) return;
            if (!settings) await loadSettings();
            const to = (settings && settings.to) || "USD";
            const rate = (await getRate("USD", to)) || 1;
            const cur = rate === 1 && to !== "USD" ? "USD" : to;
            const money = (usd) => `${fmt(parseFloat(usd) * (cur === "USD" ? 1 : rate))} ${cur}`;
            const deals = j.deals.slice().sort((a, b) => parseFloat(a.price) - parseFloat(b.price)).slice(0, 6);
            const box = document.createElement("div");
            box.id = "gr-deals";
            // open each store's own page in your normal browser (CheapShark's redirect shows a Cloudflare check that hangs inside Steam)
            const title = (j.info && j.info.title) || document.querySelector(".apphub_AppName")?.textContent || "";
            const q = encodeURIComponent(title);
            const STORE_URL = {
                2: `https://www.gamersgate.com/games?query=${q}`, 3: `https://www.greenmangaming.com/search/?query=${q}`,
                7: `https://www.gog.com/en/games?query=${q}`, 11: `https://www.humblebundle.com/store/search?search=${q}`,
                13: `https://store.ubisoft.com/search?q=${q}`, 15: `https://www.fanatical.com/en/search?search=${q}`,
                21: `https://www.wingamestore.com/search/?SearchWord=${q}`, 23: `https://www.gamebillet.com/search?q=${q}`,
                25: `https://store.epicgames.com/en-US/browse?q=${q}&sortBy=relevancy&sortDir=DESC&count=40`,
                27: `https://us.gamesplanet.com/search?query=${q}`, 30: `https://www.indiegala.com/search/query?q=${q}`,
                35: `https://www.dreamgame.com/en/search?q=${q}`
            };
            const linkFor = (d) => {
                if (String(d.storeID) === "1") return `https://store.steampowered.com/app/${m[1]}/`;
                const url = STORE_URL[d.storeID] || `https://www.cheapshark.com/redirect?dealID=${encodeURIComponent(d.dealID)}`;
                return "steam://openurl_external/" + url;
            };
            const rows = deals.map((d) => {
                const name = STORE_NAMES[d.storeID] || ("Store " + d.storeID);
                const pct = Math.round(parseFloat(d.savings || 0));
                return `<a class="gr-deal" href="${linkFor(d)}" title="Open in ${STORE_NAMES[d.storeID] || "the store"}">
                    <span class="gr-deal-store">${name}</span>
                    ${pct > 0 ? `<span class="gr-deal-pct">-${pct}%</span>` : ""}
                    <span class="gr-deal-price">${money(d.price)}</span></a>`;
            }).join("");
            const low = j.cheapestPriceEver;
            const lowTxt = low && low.price ? `Lowest price ever: <b>${money(low.price)}</b>` + (low.date ? ` (${new Date(low.date * 1000).toLocaleDateString("en-GB", { month: "short", year: "numeric" })})` : "") : "";
            const best = Math.min(...j.deals.map((d) => parseFloat(d.price) || Infinity));
            const atLow = low && low.price && best <= parseFloat(low.price) + 0.01;
            box.innerHTML = `<div class="gr-deals-h">Prices in other stores${atLow ? '<span class="gr-low-badge">🔥 Lowest price ever right now</span>' : ""}</div><div class="gr-deals-list">${rows}</div>
                <div class="gr-deals-foot">${lowTxt}<span>US prices from CheapShark${cur !== "USD" ? `, shown in ${cur}` : ""} — your region's Steam price may be lower</span></div>`;
            anchor.parentElement.insertBefore(box, anchor);
        }
        const DEALS_STYLE = `#gr-deals{margin:0 0 16px;padding:14px 16px;border-radius:6px;background:rgba(0,0,0,.25);font-family:inherit}
.gr-deals-h{font-size:14px;font-weight:600;letter-spacing:1px;text-transform:uppercase;color:#dfe3e8;margin-bottom:10px}
.gr-low-badge{margin-left:10px;padding:2px 8px;border-radius:999px;background:rgba(245,197,66,.18);border:1px solid rgba(245,197,66,.5);color:#f5c542;font-size:11px;letter-spacing:.3px;text-transform:none;vertical-align:1px}
.gr-deals-list{display:flex;flex-direction:column;gap:6px}
.gr-deal{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:4px;background:rgba(255,255,255,.04);text-decoration:none!important;color:#c7d5e0}
.gr-deal:hover{background:rgba(255,255,255,.09)}
.gr-deal-store{flex:1;font-weight:600}
.gr-deal-pct{padding:2px 6px;border-radius:3px;background:#4c6b22;color:#beee11;font-weight:700;font-size:12px}
.gr-deal-price{font-weight:700;color:#fff}
.gr-deals-foot{display:flex;flex-direction:column;gap:2px;margin-top:10px;font-size:12px;color:#8f98a0}
.gr-deals-foot b{color:#c7d5e0}`;

        function start() {
            if (!/steampowered\.com|steamcommunity\.com/.test(location.hostname)) return;
            schedule();
            new MutationObserver((muts) => {
                if (muts.every((m) => [...m.addedNodes].every((n) => n.classList?.contains?.("gr-sar")))) return;
                schedule();
            }).observe(document.documentElement, { subtree: true, childList: true, characterData: true });
        }

        exports.default = async function () {
            if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
            else start();
        };
        Object.defineProperty(exports, "__esModule", { value: true });
        return exports;
    })({});
};

async function ExecutePluginModule() {
    const mod = PluginEntryPointMain();
    Object.assign(window.PLUGIN_LIST[pluginName], { ...mod, __millennium_internal_plugin_name_do_not_use_or_change__: pluginName });
    await mod.default();
}
ExecutePluginModule();
