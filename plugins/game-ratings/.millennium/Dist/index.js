const MILLENNIUM_IS_CLIENT_MODULE = true;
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
function __wrapped_callable__(name) {
    return MILLENNIUM_API.callable(__call_server_method__, name);
}

let PluginEntryPointMain = function () {
    return (function (exports, M, ReactDOM, React) {
        "use strict";
        const LOG = "[game-ratings]";
        const FEAT_DEFAULT = {
            heroRatings: true, srcSteam: true, srcSteamDB: true, srcMetacritic: true, srcIgdbCritics: true, srcIgdbPlayers: true,
            coverRatings: true, coverSizes: true, estSizes: true, nonSteamInfo: true, prefetch: true,
            trailers: true, epicFree: true, storeDeals: true,
            coverAchievements: true, myRating: true, statsPage: true,
            randomPick: true, updateAll: true, awards: true, achGuides: true, mapButton: true, modsButton: true, musicButton: true, autoBackup: true, achHunter: true, monthRecap: true, libValue: true, cleanup: true, wishSales: true, rareAlert: true, sgButton: true,
            hideWallet: false, hideWhatsNew: false, hideBroadcast: false, hideFriendsActivity: false, myOrder: true, tuckHome: true, cinemaHome: true
        };
        let FEAT = { ...FEAT_DEFAULT };
        const getFeatures = __wrapped_callable__("get_features");
        const setFeatures = __wrapped_callable__("set_features");
        async function loadFeatures() {
            try {
                let v = unquote(await getFeatures({}));
                if (typeof v === "string") v = JSON.parse(v || "{}");
                FEAT = { ...FEAT_DEFAULT, ...(v || {}) };
            } catch { FEAT = { ...FEAT_DEFAULT }; }
        }
        const getRatings = __wrapped_callable__("get_ratings");
        const getSteamScore = __wrapped_callable__("get_steam_score");
        const CACHE_KEY = "game-ratings:cache:v3";
        const TTL = 7 * 24 * 60 * 60 * 1000;   // ratings change slowly; refresh weekly in the background

        // ---------- data ----------
        const unquote = (r) => {
            if (typeof r === "string" && r.length > 1 && r[0] === '"') { try { return JSON.parse(r); } catch { } }
            return r;
        };
        function readCache() { try { return JSON.parse(localStorage.getItem(CACHE_KEY) || "{}"); } catch { return {}; } }
        function writeCache(c) { try { localStorage.setItem(CACHE_KEY, JSON.stringify(c)); } catch { } }

        function steamLabel(p, t) {
            if (t < 10) return "Few reviews";
            if (p >= 80) return p >= 95 && t >= 500 ? "Overwhelmingly Positive" : (t >= 50 ? "Very Positive" : "Positive");
            if (p >= 70) return "Mostly Positive";
            if (p >= 40) return "Mixed";
            if (p >= 20) return "Mostly Negative";
            return t >= 500 ? "Overwhelmingly Negative" : (t >= 50 ? "Very Negative" : "Negative");
        }

        const inflight = {};
        async function loadRatings(appid) {
            const cache = readCache();
            const hit = cache[appid];
            if (hit && Date.now() - hit.t < TTL) return hit.d;
            if (inflight[appid]) return inflight[appid];
            inflight[appid] = (async () => {
                let raw;
                try { raw = unquote(await getRatings({ a_appid: appid })); } catch (e) { console.error(LOG, e); return null; }
                let j; try { j = typeof raw === "string" ? JSON.parse(raw) : raw; } catch (e) { console.error(LOG, "parse", e); return null; }
                const d = {};
                const rolls = j?.histogram?.results?.rollups;
                if (Array.isArray(rolls)) {
                    let up = 0, dn = 0;
                    for (const r of rolls) { up += r.recommendations_up || 0; dn += r.recommendations_down || 0; }
                    const t = up + dn;
                    if (t > 0) {
                        const p = Math.round(100 * up / t);
                        d.steam = { p, t, label: steamLabel(p, t) };
                        // SteamDB rating: pulls the raw % toward 50% when there are few reviews
                        const avg = up / t;
                        const score = avg - (avg - 0.5) * Math.pow(2, -Math.log10(t + 1));
                        d.steamdb = Math.round(score * 1000) / 10;
                    }
                }
                const mc = j?.details?.[appid]?.data?.metacritic;
                if (mc && mc.score) d.metacritic = { score: mc.score, url: mc.url };
                else {
                    // Steam keeps a local copy of the Metacritic score for owned apps
                    const local = appStore?.GetAppOverviewByAppID?.(appid)?.metacritic_score;
                    if (local) d.metacritic = { score: local, url: `https://www.metacritic.com/search/${encodeURIComponent(appStore.GetAppOverviewByAppID(appid).display_name || "")}/` };
                }
                const g = Array.isArray(j?.igdb) ? j.igdb[0]?.game : null;
                if (g) {
                    if (g.aggregated_rating && (g.aggregated_rating_count || 0) >= 1) d.igdbCritics = { score: Math.round(g.aggregated_rating), n: g.aggregated_rating_count };
                    if (g.rating && (g.rating_count || 0) >= 5) d.igdbPlayers = { score: Math.round(g.rating), n: g.rating_count };
                    if (g.slug) d.igdbUrl = "https://www.igdb.com/games/" + g.slug;
                }
                const c = readCache(); c[appid] = { t: Date.now(), d }; writeCache(c);
                return d;
            })();
            try { return await inflight[appid]; } finally { delete inflight[appid]; }
        }

        // ---------- rendering ----------
        // Small self-drawn marks for each source; the number takes the source's brand colour.
        const ICON = {
            steam: '<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#1b2838" stroke="#66c0f4" stroke-width="1.6"/><circle cx="15.2" cy="9" r="3.2" fill="none" stroke="#66c0f4" stroke-width="1.8"/><circle cx="8.6" cy="15.6" r="2.2" fill="#66c0f4"/><path d="M8.6 15.6 L15.2 9" stroke="#66c0f4" stroke-width="1.8" stroke-linecap="round"/></svg>',
            steamdb: '<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><rect x="1" y="1" width="22" height="22" rx="5" fill="#0f2b3d" stroke="#4fc3f7" stroke-width="1.6"/><ellipse cx="12" cy="7.5" rx="6" ry="2.4" fill="none" stroke="#4fc3f7" stroke-width="1.6"/><path d="M6 7.5v9c0 1.3 2.7 2.4 6 2.4s6-1.1 6-2.4v-9M6 12c0 1.3 2.7 2.4 6 2.4s6-1.1 6-2.4" fill="none" stroke="#4fc3f7" stroke-width="1.6"/></svg>',
            metacritic: '<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#ffcc34"/><path d="M6.5 16.5V8.2l3.2 5.2 2.3-3.6 2.3 3.6 3.2-5.2v8.3" fill="none" stroke="#111" stroke-width="2.1" stroke-linejoin="round" stroke-linecap="round"/></svg>',
            igdb: '<svg width="34" height="24" viewBox="0 0 34 24" aria-hidden="true"><rect x="0.8" y="2" width="32.4" height="20" rx="4" fill="#9147ff"/><text x="17" y="16.4" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="10.5" font-weight="900" fill="#fff">IGDB</text></svg>',
            players: '<svg width="26" height="24" viewBox="0 0 26 24" aria-hidden="true"><circle cx="8" cy="8" r="3.4" fill="#b48cff"/><circle cx="18" cy="8" r="3.4" fill="#b48cff"/><circle cx="13" cy="10.5" r="3.8" fill="#d2b8ff"/><path d="M1.5 20c.7-3.4 3.2-5.2 6.5-5.2 1.3 0 2.4.3 3.4.8M24.5 20c-.7-3.4-3.2-5.2-6.5-5.2-1.3 0-2.4.3-3.4.8" fill="none" stroke="#b48cff" stroke-width="2.2" stroke-linecap="round"/><path d="M5.8 22.5c.8-3.6 3.8-5.6 7.2-5.6s6.4 2 7.2 5.6" fill="#d2b8ff"/></svg>'
        };
        const BRAND = { steam: "#66c0f4", steamdb: "#4fc3f7", metacritic: "#ffcc34", igdb: "#b48cff", players: "#b48cff" };

        const STYLE = `
.gr-badges{position:absolute;left:3%;bottom:20px;z-index:20;display:flex;align-items:center;flex-wrap:nowrap;white-space:nowrap;gap:20px;
  font-family:inherit;pointer-events:auto;user-select:none;transition:opacity .15s}
.gr-badge{display:flex;align-items:center;gap:7px;padding:0;background:transparent;font-weight:800;font-size:21px;line-height:1;
  text-shadow:0 1px 2px rgba(0,0,0,.95),0 0 10px rgba(0,0,0,.7)}
.gr-badge svg{flex:none;filter:drop-shadow(0 1px 3px rgba(0,0,0,.8))}
.gr-badge small{font-size:14px;font-weight:700;opacity:.95;margin-left:2px}
.gr-badge small.igdbl{color:#d2b8ff}.gr-badge small.pos{color:#66c0f4}.gr-badge small.mix{color:#e2c37e}.gr-badge small.neg{color:#ff7a50}
.gr-badge[data-link]{cursor:pointer}
.gr-size{pointer-events:none}
.gr-cover,.gr-ach,.gr-estpill{contain:layout paint style}
.gr-badges{flex-wrap:wrap;row-gap:12px}
.gr-awardpill{flex-basis:100%;display:flex;align-items:center;gap:8px;font-size:15px;font-weight:700;color:#dfe3e8;cursor:pointer;
  text-shadow:0 1px 3px rgba(0,0,0,.85);letter-spacing:.2px}
.gr-awardpill b{color:#f5c542}.gr-awardpill i{width:4px;height:4px;border-radius:50%;background:#aeb6bf}
.gr-awardpill span{color:#c7cdd4;font-weight:600}.gr-awardpill:hover span{color:#fff;text-decoration:underline}
.gr-awards{margin:12px 0;padding:12px 14px;border-radius:var(--st-border-radius,8px);background:rgba(var(--st-color-4,24,24,24),1);font-family:inherit;color:#c7cdd4;transition:box-shadow .3s}
.gr-awards.gr-flash{box-shadow:0 0 0 2px #f5c542}
.gr-aw-head{display:flex;align-items:center;gap:14px;margin-bottom:12px;flex-wrap:wrap}
.gr-aw-title{font-size:14px;font-weight:600;letter-spacing:1px;text-transform:uppercase;color:#dfe3e8}
.gr-aw-sum{font-size:13px;color:#8b949e}.gr-aw-sum b{color:#f5c542;font-weight:700}
.gr-aw-tg{margin-left:auto}
.gr-ac{display:grid;grid-template-columns:150px 1fr;gap:14px;padding:10px 0;border-top:1px solid rgba(255,255,255,.06)}
.gr-ac.gr-aw-hide{display:none}.gr-aw-open .gr-ac.gr-aw-hide{display:grid}
.gr-ac-side{display:flex;flex-direction:column;align-items:flex-start;gap:3px;padding-top:4px;font-size:13px;font-weight:700;color:#dfe3e8;line-height:1.3}
.gr-ac-side em{font-style:normal;font-weight:500;color:#7d8590;font-size:12px}.gr-ac-side small{font-size:11px;font-weight:600;color:#8b949e}
.gr-ac-lines{display:flex;flex-direction:column;min-width:0}
.gr-al{display:flex;align-items:center;gap:12px;min-height:34px;padding:4px 8px;border-radius:6px}
.gr-al:hover{background:rgba(255,255,255,.03)}
.gr-al-hide{display:none}.gr-al-open .gr-al-hide{display:flex}
.gr-al-res{flex:none;width:84px;font-size:10px;font-weight:800;letter-spacing:.6px;text-transform:uppercase;color:#7d8590}
.gr-al.won .gr-al-res{color:#c9a43a}
.gr-al-cat{flex:none;width:260px;font-size:13px;font-weight:600;color:#c7cdd4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gr-al.goty{background:linear-gradient(90deg,rgba(245,197,66,.13),rgba(245,197,66,0) 70%);padding:8px;margin:2px 0}
.gr-al.goty .gr-al-cat{font-size:15px;font-weight:800;color:#fff}
.gr-al.goty.won .gr-al-res{color:#f5c542}
.gr-al-more{align-self:flex-start;margin:4px 8px 0;font-size:12px;font-weight:700;color:#66c0f4;cursor:pointer}
.gr-rv{display:flex;align-items:center;gap:5px;min-width:0;overflow:hidden}
.gr-rv em{font-style:normal;font-size:10px;font-weight:800;letter-spacing:.5px;text-transform:uppercase;color:#6b7280;margin-right:3px}
.gr-rv .gr-rv-also{margin-left:8px}
.gr-rv i{font-style:normal;font-size:11px;color:#7d8590;margin-left:2px}
.gr-rv-name{font-size:12px;font-weight:700;color:#dfe3e8;margin:0 2px 0 4px;white-space:nowrap}
.gr-mc{position:relative;flex:none;width:30px;height:45px;border-radius:4px;overflow:hidden;background:#2a2f38;cursor:default}
.gr-mc.big{width:44px;height:66px}
.gr-mc[data-steam]{cursor:pointer}
.gr-mc img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.gr-mc span{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;font-size:7px;font-weight:700;color:#aeb6bf;padding:2px;line-height:1.1;overflow:hidden}
.gr-mc img+span{display:none}
.gr-mc.won{box-shadow:0 0 0 2px #f5c542}
.gr-mc:hover{transform:translateY(-1px);box-shadow:0 0 0 2px rgba(102,192,244,.8)}
.gr-aw-row{display:grid;grid-template-columns:160px 1fr;gap:12px;padding:8px 0;align-items:center!important;border-top:1px solid rgba(255,255,255,.06);align-items:start}
.gr-aw-hide{display:none}.gr-aw-open .gr-aw-hide{display:grid}
.gr-aw-cer{font-size:13px;font-weight:700;color:#dfe3e8;line-height:1.35;display:flex;flex-direction:column;align-items:flex-start;gap:4px}
.gr-aw-logo{max-width:120px;max-height:30px;object-fit:contain;filter:brightness(0) invert(.92)}
.gr-aw-logo+.gr-aw-alt{display:none}.gr-aw-cer em{display:block;font-style:normal;font-weight:500;color:#7d8590;font-size:12px}
.gr-aw-chips{display:flex;flex-wrap:wrap;gap:6px}
.gr-aw-main{display:flex;flex-direction:column;gap:8px;min-width:0}
.gr-awtab-on, .gr-awtab-on *{color:#fff!important}
.gr-achsrc{display:flex;align-items:center;gap:8px;margin-left:auto;margin-right:10px;font-size:13px;color:#8b949e;white-space:nowrap}
.gr-achsrc select{height:36px;padding:0 10px;border-radius:4px;border:none;background:rgba(255,255,255,.08);color:#dfe3e8;font-family:inherit;font-size:13px;cursor:pointer}
.gr-achsrc select:hover{background:rgba(255,255,255,.14)}
.gr-achsrc option{background:#1b1e25;color:#dfe3e8}
.gr-awtab-on{box-shadow:inset 0 -2px 0 #f5c542}
.gr-aw-chip{cursor:pointer;transition:background .12s,border-color .12s}
.gr-aw-chip:hover{background:rgba(255,255,255,.12)}
.gr-aw-chip.sel{border-color:rgba(102,192,244,.8);background:rgba(102,192,244,.18);color:#fff}
.gr-aw-chip.gold.sel{border-color:#f5c542;background:rgba(245,197,66,.3);color:#ffe08a}
.gr-noms{display:flex;gap:10px;overflow-x:auto;padding:2px 2px 6px}
.gr-noms::-webkit-scrollbar{height:6px}.gr-noms::-webkit-scrollbar-thumb{background:rgba(255,255,255,.15);border-radius:3px}
.gr-nom{flex:none;width:64px;cursor:default;display:flex;flex-direction:column;gap:4px}
.gr-nom[data-steam]{cursor:pointer}
.gr-nom-img{position:relative;width:64px;height:96px;border-radius:6px;overflow:hidden;background:#2a2f38;border:2px solid transparent;opacity:.72;transition:opacity .15s,transform .15s}
.gr-nom:hover .gr-nom-img{opacity:1;transform:translateY(-2px)}
.gr-nom-img img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.gr-nom-fallback{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;padding:6px;font-size:11px;font-weight:700;color:#c7cdd4;line-height:1.25}
.gr-nom.won .gr-nom-img{border-color:#f5c542;opacity:1;box-shadow:0 0 14px rgba(245,197,66,.35)}
.gr-nom.me .gr-nom-img{opacity:1}
.gr-nom.me:not(.won) .gr-nom-img{border-color:rgba(102,192,244,.8)}
.gr-nom-win{position:absolute;left:0;right:0;bottom:0;padding:3px 0;font-size:9px!important;text-align:center;font-style:normal;font-size:10px;font-weight:800;letter-spacing:.4px;color:#1b1500;background:#f5c542}
.gr-nom-cap{font-size:11px;color:#aeb6bf;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gr-noms-empty{font-size:12px;color:#7d8590;padding:4px 0}
.gr-aw-chip{padding:3px 9px;border-radius:999px;font-size:11px;font-weight:600;background:rgba(255,255,255,.06);color:#c7cdd4;border:1px solid rgba(255,255,255,.06)}
.gr-aw-chip.gold{background:rgba(245,197,66,.16);border-color:rgba(245,197,66,.45);color:#f5c542}
.gr-aw-more{margin-top:8px;padding:7px 0;text-align:center;font-size:12px;font-weight:700;color:#66c0f4;cursor:pointer;border-top:1px solid rgba(255,255,255,.06)}
.gr-aw-more:hover{color:#8fd3ff}
.gr-aw-empty{padding:10px 0;font-size:13px;color:#7d8590}
.gr-about{margin:0 0 16px 0;padding:16px 18px;border-radius:var(--st-border-radius,8px);background:rgba(var(--st-color-4,24,24,24),1);font-family:inherit;color:#c7cdd4}
.gr-about-h{font-size:14px;font-weight:600;letter-spacing:1px;text-transform:uppercase;color:#dfe3e8;margin-bottom:10px}
.gr-about-desc{font-size:14px;line-height:1.55;color:#c7cdd4;margin-bottom:12px;white-space:pre-line}
.gr-about-meta{display:grid;grid-template-columns:max-content 1fr;gap:4px 16px;font-size:13px;margin-bottom:12px}
.gr-about-meta>div{display:contents}.gr-about-meta .k{color:#7d8590;text-transform:uppercase;font-size:11px;letter-spacing:.6px;padding-top:2px}.gr-about-meta .v{color:#c7cdd4}
.gr-about-shots{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:10px}
.gr-about-shots img{width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:6px;background:#111}
.gr-about-src{font-size:11px;color:#6b7280}
.gr-sgbtn,.gr-mapbtn,.gr-modsbtn,.gr-musicbtn{cursor:pointer}
.gr-iconbtn{display:flex;align-items:center;justify-content:center;flex:none;cursor:pointer;box-sizing:border-box;transition:filter .12s}
.gr-iconbtn:hover{filter:brightness(1.35)}.gr-iconbtn svg{width:17px;height:17px}
.gr-tabic{flex:none;margin-right:6px;vertical-align:-2px}
.gr-flexrow{display:flex!important;flex-wrap:wrap;height:auto!important;column-gap:24px;row-gap:6px}
.gr-flexrow>[class*="LinkInner"]{position:static!important}.gr-sglabel{font-weight:900;font-size:13px;letter-spacing:.5px}
.gr-sgmenu{position:fixed;z-index:10001;min-width:230px;padding:6px;border-radius:10px;background:#1d2027;border:1px solid rgba(255,255,255,.1);
  box-shadow:0 10px 30px rgba(0,0,0,.6);font-family:inherit}
.gr-sgitem{padding:9px 12px;border-radius:8px;color:#dfe3e8;font-size:13px;cursor:pointer;white-space:nowrap;transition:background .12s}
.gr-sgbig{display:flex;align-items:center;gap:12px;padding:8px 10px}
.gr-sgbig span{display:flex;flex-direction:column;gap:2px;flex:1}.gr-sgbig span b{font-weight:600;font-size:13px}
.gr-sgbig small{font-size:11px;color:#7d8590}.gr-sgbig:hover small,.gr-sgbig.open small{color:#aeb6bf}
.gr-sgic{width:30px;height:30px;border-radius:8px;display:flex;align-items:center;justify-content:center;font-style:normal;font-size:15px;
  background:rgba(255,255,255,.06);color:#c7cdd4;flex:none}
.gr-sgbig:hover .gr-sgic,.gr-sgbig.open .gr-sgic{background:rgba(102,192,244,.25);color:#fff}
.gr-sgtitle{padding:6px 10px 8px;font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#7d8590;max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gr-sgmenu{backdrop-filter:blur(10px);background:rgba(24,27,34,.96)!important;border-radius:12px!important}
.gr-sgitem:hover,.gr-sgitem.open{background:rgba(102,192,244,.18);color:#fff}
.gr-sghas{display:flex;align-items:center;gap:18px}.gr-sghas span{flex:1}
.gr-sgarrow{font-size:18px;line-height:1;color:#8b949e}.gr-sgitem.open .gr-sgarrow{color:#fff}
.gr-sgsub{min-width:170px}
.gr-sgsep{height:1px;margin:4px 6px;background:rgba(255,255,255,.08)}
.gr-toast{position:fixed;left:50%;bottom:40px;transform:translateX(-50%);z-index:10002;padding:10px 18px;border-radius:999px;background:rgba(20,24,32,.95);
  border:1px solid rgba(102,192,244,.4);color:#fff;font-family:inherit;font-size:13px;font-weight:600}
.gr-statsbtn{display:flex;align-items:center;gap:10px;padding:12px 16px;background:rgba(var(--st-color-2,30,30,30),1);color:#dfe3e8;font-family:inherit;
  font-size:14px;font-weight:700;letter-spacing:.5px;cursor:pointer;user-select:none}
.gr-statsbtn svg{width:16px;height:16px;color:currentColor;opacity:.85}
.gr-bpm-stats{position:fixed;right:28px;bottom:96px;z-index:9000;display:flex;align-items:center;gap:10px;padding:12px 20px;border-radius:999px;
  background:rgba(20,24,32,.85);border:1px solid rgba(226,195,126,.5);color:#fff;font-family:inherit;font-size:16px;font-weight:800;letter-spacing:1px;cursor:pointer;
  box-shadow:0 6px 20px rgba(0,0,0,.5)}
.gr-bpm-stats svg{width:22px;height:22px;color:#e2c37e}.gr-bpm-stats:hover{background:rgba(226,195,126,.2)}
.gr-statsbtn:hover{filter:brightness(1.25)}
.gr-compact span{display:none}
.gr-updbtn svg{width:18px;height:18px}
.gr-updn{position:absolute;top:-5px;right:-5px;min-width:18px;height:18px;padding:0 4px;box-sizing:border-box;border-radius:999px;background:#66c0f4;color:#0b1020;
  font-size:11px;font-weight:800;line-height:18px;text-align:center;letter-spacing:0}
.gr-updn:empty{display:none}
.gr-upd-none{opacity:.45}
.gr-dicebtn svg{width:18px;height:18px;opacity:.9}
.gr-bpm-dice{bottom:164px}
.gr-dice-pop{position:fixed;z-index:10003;width:380px;padding:10px;border-radius:14px;background:#1b1e25;border:1px solid rgba(255,255,255,.1);
  box-shadow:0 14px 40px rgba(0,0,0,.65);font-family:inherit;color:#dfe3e8}
.gr-dice-tabs{margin:0 0 10px 0;width:max-content}
.gr-dice-card{position:relative;height:178px;border-radius:10px;overflow:hidden;background:#0e1015}
.gr-dice-card img{width:100%;height:100%;object-fit:cover}
.gr-dice-shade{position:absolute;inset:0;background:linear-gradient(to top,rgba(0,0,0,.85),rgba(0,0,0,0) 65%)}
.gr-dice-txt{position:absolute;left:14px;right:14px;bottom:12px}
.gr-dice-kick{font-size:11px;font-weight:800;letter-spacing:1px;color:#66c0f4}
.gr-dice-name{font-size:20px;font-weight:800;color:#fff;line-height:1.2;margin:2px 0}
.gr-dice-sub{font-size:12px;color:#b9c0c8}
.gr-dice-foot{display:flex;align-items:center;gap:8px;margin-top:10px}
.gr-dice-foot span{flex:1;font-size:11px;color:#7d8590}
.gr-dice-btn{padding:7px 14px;border-radius:999px;font-size:12px;font-weight:700;cursor:pointer;background:rgba(255,255,255,.08)}
.gr-dice-btn:hover{background:rgba(255,255,255,.16)}
.gr-dice-open{background:#66c0f4;color:#0b1020}.gr-dice-open:hover{background:#8fd3ff}
.gr-dice-card img{transition:filter .15s}
.gr-spinning img{filter:blur(2px) brightness(.8)}
.gr-spinning .gr-dice-name{opacity:.85}
.gr-landed{animation:grLand .4s ease-out}
@keyframes grLand{0%{transform:scale(.96)}60%{transform:scale(1.02)}100%{transform:scale(1)}}
.gr-dice-empty{padding:30px;text-align:center;color:#aeb6bf}
.gs-pick-tabs{position:absolute;top:14px;right:14px;z-index:2;background:rgba(0,0,0,.5)}
.gs-page{position:fixed;inset:0;z-index:9999;background:rgba(6,8,12,.82);backdrop-filter:blur(10px);overflow-y:auto;font-family:inherit;color:#c7cdd4}
.gs-inner{max-width:1180px;margin:32px auto 60px;padding:0 24px}
.gs-hero{position:relative;height:230px;border-radius:14px;overflow:hidden;background:#111}
.gs-hero>img{width:100%;height:100%;object-fit:cover;filter:saturate(1.1)}
.gs-hero-shade{position:absolute;inset:0;background:linear-gradient(90deg,rgba(8,10,14,.95) 0%,rgba(8,10,14,.6) 45%,rgba(8,10,14,.1) 100%)}
.gs-hero-txt{position:absolute;left:32px;bottom:28px}
.gs-kicker{font-size:12px;font-weight:800;letter-spacing:3px;color:#66c0f4}
.gs-title{font-size:44px;font-weight:800;color:#fff;line-height:1.1;margin:4px 0}
.gs-subtitle{font-size:14px;color:#aeb6bf}
.gs-close{position:absolute;top:14px;right:16px;width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;
  background:rgba(0,0,0,.5);color:#fff;cursor:pointer;font-size:16px}
.gs-close:hover{background:rgba(255,255,255,.15)}
.gs-cards{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin:16px 0}
.gs-card{display:flex;align-items:center;gap:14px;padding:16px;border-radius:12px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.05)}
.gs-ic{width:48px;height:48px;border-radius:12px;display:flex;align-items:center;justify-content:center;flex:none}
.gs-cv{flex:1}.gs-big{font-size:26px;font-weight:800;color:#fff;line-height:1.1}.gs-big small{font-size:15px;color:#8f98a0;font-weight:600}
.gs-small{font-size:12px;color:#8f98a0;text-transform:uppercase;letter-spacing:.6px;margin-top:2px}
.gs-sec{margin-top:18px;padding:18px;border-radius:12px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.05)}
.gs-h{display:flex;align-items:center;gap:10px;font-size:15px;font-weight:800;letter-spacing:.8px;text-transform:uppercase;color:#fff;margin-bottom:12px}
.gs-h svg{width:20px;height:20px;color:#e2c37e}.gs-h em{font-style:normal;font-size:12px;color:#8f98a0;text-transform:none;letter-spacing:0;font-weight:500}
.gs-covers{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:12px}
.gs-cover{position:relative;cursor:pointer;border-radius:8px;overflow:hidden;background:#111;aspect-ratio:2/3;transition:transform .15s}
.gs-cover:hover{transform:translateY(-3px)}
.gs-cover img{width:100%;height:100%;object-fit:cover}
.gs-cname{position:absolute;left:0;right:0;bottom:0;padding:18px 8px 6px;font-size:12px;font-weight:700;color:#fff;background:linear-gradient(transparent,rgba(0,0,0,.85));white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gs-plat{position:absolute;top:6px;left:6px;display:flex;align-items:center;gap:4px;padding:3px 7px;border-radius:999px;font-size:10px;font-weight:900;letter-spacing:1px;
  color:#0b1020;background:linear-gradient(135deg,#f4f7ff,#b9c6e6 45%,#ffffff 55%,#9fb0d8);box-shadow:0 2px 8px rgba(160,190,255,.5)}
.gs-plat svg{width:12px;height:12px}
.gs-stars{position:absolute;top:6px;left:6px;padding:2px 6px;border-radius:999px;background:rgba(0,0,0,.6);color:#ffcc34;font-size:12px}
.gs-cols{display:grid;grid-template-columns:1.3fr 1fr;gap:16px}
.gs-cols>div>.gs-sec:first-child,.gs-cols>.gs-sec{margin-top:0}
.gs-row{display:flex;align-items:center;gap:12px;padding:7px 6px;border-radius:8px;cursor:pointer}
.gs-row:hover{background:rgba(255,255,255,.05)}
.gs-rank{width:22px;text-align:center;font-weight:800;color:#66c0f4}
.gs-thumb{width:110px;height:36px;object-fit:cover;border-radius:5px;background:#111}
.gs-icon{width:32px;height:32px;border-radius:6px;background:#111}
.gs-rmain{flex:1;min-width:0}.gs-rname{font-size:13px;font-weight:600;color:#e6ebf0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gs-bar{height:6px;margin-top:5px;border-radius:99px;background:rgba(255,255,255,.07);overflow:hidden}
.gs-bar span{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#3a7bd5,#66c0f4)}
.gs-bar.gold span{background:linear-gradient(90deg,#b8860b,#ffcc34)}
.gs-rval{font-size:13px;font-weight:800;color:#fff;min-width:56px;text-align:right}.gs-rval.gold{color:#ffcc34}
.gs-sub{margin:12px 0 8px;font-size:13px;font-weight:700;color:#dfe3e8}
.gs-empty{font-size:13px;color:#6b7280;padding:6px}
.gs-pickbtn{position:absolute;right:62px;top:14px;padding:8px 14px;border-radius:999px;background:rgba(102,192,244,.2);border:1px solid rgba(102,192,244,.45);
  color:#fff;font-weight:700;font-size:13px;cursor:pointer}
.gs-pickbtn:hover{background:rgba(102,192,244,.35)}
.gs-pick{position:relative;height:170px;padding:0;overflow:hidden;margin-top:16px}
.gs-hero-sm{height:170px}
.gs-toggle{margin-left:auto;display:flex;padding:3px;border-radius:999px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.08)}
.gs-tg{padding:5px 12px;border-radius:999px;font-size:12px;font-weight:700;letter-spacing:.3px;text-transform:none;color:#aeb6bf;cursor:pointer}
.gs-tg.on{background:#66c0f4;color:#0b1020}
.gs-hero-value{position:absolute;right:20px;top:64px;display:flex;flex-direction:column;gap:8px;text-align:right}
.gs-hero-value div{padding:8px 14px;border-radius:10px;background:rgba(0,0,0,.45);backdrop-filter:blur(6px)}
.gs-hero-value span{display:block;font-size:11px;letter-spacing:.8px;text-transform:uppercase;color:#aeb6bf}
.gs-hero-value b{font-size:20px;color:#fff}.gs-hero-value .gs-hv-full{font-size:15px;color:#c7cdd4}
.gs-pick-img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.gs-pick-shade{position:absolute;inset:0;background:linear-gradient(90deg,rgba(8,10,14,.95),rgba(8,10,14,.35))}
.gs-pick-txt{position:absolute;left:24px;top:22px}
.gs-pick-name{font-size:30px;font-weight:800;color:#fff;margin:4px 0}
.gs-pick-btns{display:flex;gap:8px;margin-top:10px}
.gs-pick-open,.gs-pick-again{padding:8px 14px;border-radius:8px;font-weight:700;font-size:13px;cursor:pointer}
.gs-pick-open{background:#5fb832;color:#fff}.gs-pick-again{background:rgba(255,255,255,.12);color:#fff}
.gs-mgrid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:10px}
.gs-mbig{padding:12px;border-radius:10px;background:rgba(255,255,255,.04)}
.gs-mbig b{display:block;font-size:22px;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gs-mbig span{font-size:12px;color:#8f98a0;text-transform:uppercase;letter-spacing:.5px}
.gs-rsub{font-size:11px;color:#8f98a0}
.gs-sales{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.gs-sale{display:block;cursor:pointer;border-radius:8px;overflow:hidden;background:rgba(255,255,255,.04);text-decoration:none!important;color:#c7d5e0}
.gs-sale:hover{background:rgba(255,255,255,.08)}
.gs-sale img{width:100%;aspect-ratio:460/215;object-fit:cover;display:block}
.gs-sale-b{padding:8px 10px;font-size:12px}.gs-sale-b b{color:#beee11}.gs-sale-b s{opacity:.6}
.gs-sale-pct{padding:2px 6px;border-radius:3px;background:#4c6b22;color:#beee11;font-weight:800}
.gr-rare{position:fixed;right:24px;bottom:24px;z-index:10000;display:flex;align-items:center;gap:12px;padding:14px 18px;border-radius:12px;
  background:linear-gradient(135deg,#1b2333,#2a1f45);border:1px solid #b48cff;box-shadow:0 8px 30px rgba(120,80,255,.45);font-family:inherit;color:#e6ebf0;max-width:380px}
.gr-rare-ic{font-size:30px}.gr-rare b{display:block;color:#fff;font-size:15px}.gr-rare span{font-size:13px;color:#c7cdd4}.gs-empty b{color:#c7d5e0}
.gs-hide{display:none!important}
.gs-ctrl{display:flex;gap:8px;margin-top:10px}
.gs-more,.gs-less{flex:1;padding:9px;border-radius:8px;text-align:center;cursor:pointer;font-size:13px;font-weight:700;color:#66c0f4;
  background:rgba(102,192,244,.08);border:1px solid rgba(102,192,244,.18)}
.gs-less{color:#aeb6bf;background:rgba(255,255,255,.04);border-color:rgba(255,255,255,.1)}
.gs-more:hover{background:rgba(102,192,244,.16)}
.gs-hunt-row .gs-rmain{min-width:0;flex:1}
.gs-hunt-sub{font-size:12px;color:#8b949e;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gs-hunt-row:hover{background:rgba(255,255,255,.05)}
html.gr-cine-mode .gr-cine-on>:not(.gr-cine){display:none!important}
html.gr-cine-mode ._3xRRJfD2xy95i9NhJxLTp0>._3BFcmjAaMyP6GTPwc0VyWi>:not(.gr-cine){display:none!important}
html.gr-cine-mode .gr-cine-on{overflow:hidden!important;position:relative}
html.gr-cine-mode .gr-cine-on>.gr-cine{position:absolute;inset:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;scroll-behavior:smooth}
.gr-cine{--gr-a:rgb(var(--st-accent-1,102,108,255));font-family:inherit;color:#f3f4f6;padding-bottom:40px;animation:grFade .5s ease}
@keyframes grFade{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
.gr-chero{position:relative;height:min(62vh,640px);min-height:380px;overflow:hidden;border-radius:0 0 18px 18px}
.gr-hslide{position:absolute;inset:0;opacity:0;transition:opacity 1.1s ease;pointer-events:none}
.gr-hslide.on{opacity:1;pointer-events:auto}
.gr-hbg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform:scale(1.12);transition:transform 10s linear}
.gr-hslide.on .gr-hbg{transform:scale(1.0)}
.gr-hshade{position:absolute;inset:0;background:linear-gradient(90deg,rgba(0,0,0,.92) 0%,rgba(0,0,0,.6) 38%,rgba(0,0,0,0) 70%),linear-gradient(0deg,rgba(var(--st-background,10,10,10),1) 0%,rgba(0,0,0,0) 35%)}
.gr-hinfo{position:absolute;left:56px;bottom:56px;max-width:min(620px,52%);transform:translateY(14px);opacity:0;transition:all .8s ease .25s}
.gr-hslide.on .gr-hinfo{transform:none;opacity:1}
.gr-hlogo{display:block;max-width:440px;max-height:150px;object-fit:contain;object-position:left bottom;margin-bottom:16px;filter:drop-shadow(0 4px 18px rgba(0,0,0,.6))}
.gr-htitle{display:none;font-size:46px;font-weight:900;margin:0 0 12px;line-height:1.05}
.gr-hinfo:not(.has-logo) .gr-htitle{display:block}
.gr-hmeta{font-size:14px;font-weight:600;color:#d1d5db;margin-bottom:10px}
.gr-hbadges{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}
.gr-cb{padding:3px 9px;border-radius:6px;font-size:12px;font-weight:800;background:rgba(255,255,255,.12);backdrop-filter:blur(6px)}
.gr-cb.s{color:#66c0f4}.gr-cb.m{color:#facc15}.gr-cb.a{color:#f5c542}.gr-cb.t{color:#e5e7eb}
.gr-hdesc{font-size:15px;line-height:1.55;color:#e5e7eb;margin:0 0 20px;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.gr-hbtns{display:flex;gap:12px}
.gr-hb{padding:12px 26px;border-radius:999px;font-weight:800;font-size:15px;cursor:pointer;background:rgba(255,255,255,.14);backdrop-filter:blur(8px);transition:transform .15s,background .15s}
.gr-hb:hover{transform:scale(1.05);background:rgba(255,255,255,.24)}
.gr-hb.play{background:#fff;color:#0b0b0b}.gr-hb.play:hover{background:var(--gr-a);color:#fff}
.gr-hdots{position:absolute;right:48px;bottom:40px;display:flex;gap:7px}
.gr-hdots i{width:8px;height:8px;border-radius:999px;background:rgba(255,255,255,.45);cursor:pointer;transition:all .3s}
.gr-hdots i.on{width:30px;background:#fff}
.gr-crow{margin:30px 0 0;padding:0 40px}
.gr-crow-h{display:flex;align-items:baseline;gap:12px;margin-bottom:12px}
.gr-crow-h h3{margin:0;font-size:20px;font-weight:800}
.gr-crow-h em{font-style:normal;font-size:13px;color:#9ca3af}
.gr-crow-wrap{position:relative}
.gr-crow-list{display:flex;gap:14px;overflow-x:auto;scroll-behavior:smooth;padding:6px 2px 14px;scrollbar-width:none}
.gr-crow-list::-webkit-scrollbar{display:none}
.gr-arr{position:absolute;top:0;bottom:14px;width:46px;z-index:5;display:flex;align-items:center;justify-content:center;font-style:normal;font-size:34px;color:#fff;cursor:pointer;opacity:0;transition:opacity .2s}
.gr-arr.l{left:-40px;background:linear-gradient(90deg,rgba(0,0,0,.85),transparent)}.gr-arr.r{right:-40px;background:linear-gradient(270deg,rgba(0,0,0,.85),transparent)}
.gr-crow-wrap:hover .gr-arr{opacity:1}
.gr-crow-wrap.at-start .gr-arr.l,.gr-crow-wrap.no-scroll .gr-arr{opacity:0!important;pointer-events:none}
.gr-crow-wrap.at-end .gr-arr.r{font-size:0}
.gr-crow-wrap.at-end .gr-arr.r::after{content:"↺";font-size:26px;width:44px;height:44px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.14);backdrop-filter:blur(8px)}
.gr-cwide,.gr-ctile,.gr-cposter{position:relative;flex:none;border-radius:12px;overflow:hidden;cursor:pointer;background:#16181d;transition:transform .22s ease,box-shadow .22s ease}
.gr-cwide:hover,.gr-ctile:hover,.gr-ctop:hover .gr-cposter,.gr-cgrid .gr-cposter:hover{transform:scale(1.045);box-shadow:0 10px 30px rgba(0,0,0,.6),0 0 0 2px var(--gr-a);z-index:2}
.gr-cwide{width:340px;height:192px}
.gr-cwide img,.gr-ctile>img,.gr-cposter img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.gr-noimg{visibility:hidden}
.gr-cwide-shade{position:absolute;inset:0;background:linear-gradient(0deg,rgba(0,0,0,.88),rgba(0,0,0,0) 60%)}
.gr-ctag{position:absolute;top:10px;right:10px;padding:3px 8px;border-radius:6px;font-size:11px;font-weight:800;background:rgba(0,0,0,.7)}
.gr-cwide-txt{position:absolute;left:14px;right:14px;bottom:16px}
.gr-cwide-txt b{display:block;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gr-cwide-txt small{font-size:12px;color:#cbd5e1}
.gr-cbar{position:absolute;left:14px;right:14px;bottom:7px;height:3px;border-radius:3px;background:rgba(255,255,255,.2)}
.gr-cbar i{display:block;height:100%;border-radius:3px;background:var(--gr-a)}
.gr-ctop{flex:none;display:flex;align-items:flex-end;cursor:pointer}
.gr-cnum{font-size:150px;font-weight:900;line-height:.8;color:transparent;-webkit-text-stroke:3px rgba(255,255,255,.55);margin-right:-26px;letter-spacing:-8px;z-index:0}
.gr-cposter{width:150px;height:225px;z-index:1}
.gr-cposter span,.gr-ctile.gr-plat b{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;padding:10px;font-weight:800}
.gr-cposter img+span{display:none}.gr-cposter .gr-noimg+span{display:flex}
.gr-ctile{width:300px;height:170px}
.gr-plat{background:linear-gradient(135deg,var(--c1),var(--c2))}
.gr-plat b{font-size:30px;letter-spacing:2px}
.gr-ctile>img.gr-plogo{position:absolute;inset:auto;left:50%;top:44%;width:auto;height:auto;transform:translate(-50%,-50%);max-width:70%;max-height:46%;object-fit:contain;filter:brightness(0) invert(1);z-index:1}
.gr-plat:has(.gr-plogo) b{display:none}
.gr-plat small{position:absolute;left:0;right:0;bottom:14px;text-align:center;font-size:12px;color:#cbd5e1}
.gr-ccol{position:absolute;inset:0;display:flex}
.gr-ccol img{flex:1;min-width:0;height:100%;object-fit:cover;filter:saturate(.85) brightness(.6)}
.gr-ccol img:nth-child(2){flex:1.3;filter:none;box-shadow:0 0 30px rgba(0,0,0,.8);z-index:1}
.gr-cstudio-txt,.gr-cgenre-txt{position:absolute;left:0;right:0;bottom:0;padding:22px 16px 12px;background:linear-gradient(0deg,rgba(0,0,0,.92),transparent);z-index:2}
.gr-cstudio-txt b{display:block;font-size:16px;font-weight:900;text-transform:uppercase;letter-spacing:.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gr-cstudio-txt small,.gr-cgenre-txt small{font-size:11px;font-weight:700;letter-spacing:.6px;text-transform:uppercase;color:#cbd5e1}
.gr-cgenre>img{filter:brightness(.75)}
.gr-cgenre-txt b{display:block;font-size:24px;font-weight:900;letter-spacing:1px;border-left:4px solid var(--gr-a);padding-left:10px;margin-bottom:2px}
.gr-cload{margin:30px 40px;color:#9ca3af;font-size:13px}
.gr-cgrid{position:fixed;inset:0;z-index:9500;background:rgba(0,0,0,.78);backdrop-filter:blur(8px);display:flex;justify-content:center;animation:grFade .25s ease}
.gr-cgrid-in{width:min(1400px,92vw);margin:50px 0;overflow:auto;padding:0 10px 30px}
.gr-cgrid-h{display:flex;align-items:baseline;gap:12px;margin:0 0 18px;color:#fff;position:sticky;top:0;padding:10px 0;background:linear-gradient(rgba(0,0,0,.9),rgba(0,0,0,0));z-index:3}
.gr-cgrid-h span{font-size:28px;font-weight:900}.gr-cgrid-h em{font-style:normal;color:#9ca3af}
.gr-cgrid-x{margin-left:auto;font-style:normal;font-size:22px;cursor:pointer;color:#e5e7eb}
.gr-cgrid-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:16px}
.gr-cgrid .gr-cposter{width:auto;height:auto;aspect-ratio:2/3}
/* ---- Cinema theme: dock replaces the top tabs; everything eases ---- */
html.gr-cinema-theme [class*="SuperNavBar"]{display:none!important}
html.gr-cinema-theme [class*="BottomBarContainer"]{display:none!important}
.gr-dock{position:fixed;left:50%;bottom:14px;transform:translate(-50%,8px);z-index:9400;display:flex;align-items:center;gap:4px;padding:7px 10px;
  border-radius:22px;background:rgba(14,15,19,.62);backdrop-filter:blur(18px) saturate(1.4);border:1px solid rgba(255,255,255,.07);
  box-shadow:0 18px 50px rgba(0,0,0,.55);opacity:.32;transition:opacity .45s cubic-bezier(.2,.8,.2,1),transform .45s cubic-bezier(.2,.8,.2,1),background .45s}
.gr-dock:hover{opacity:1;transform:translate(-50%,0);background:rgba(18,19,24,.86)}
.gr-dock a{position:relative;display:flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:14px;color:#d1d5db;cursor:pointer;
  transition:transform .35s cubic-bezier(.2,.8,.2,1),background .25s,color .25s}
.gr-dock a svg{width:21px;height:21px}
.gr-dock a span{position:absolute;bottom:56px;left:50%;transform:translate(-50%,6px);padding:4px 10px;border-radius:8px;background:rgba(0,0,0,.85);color:#fff;
  font-size:12px;font-weight:700;white-space:nowrap;opacity:0;pointer-events:none;transition:all .25s cubic-bezier(.2,.8,.2,1)}
.gr-dock a:hover{transform:translateY(-6px) scale(1.22);background:rgba(255,255,255,.1);color:#fff}
.gr-dock a:hover span{opacity:1;transform:translate(-50%,0)}
.gr-dock a:has(+ a:hover),.gr-dock a:hover + a{transform:translateY(-2px) scale(1.08)}
.gr-dock a.on{color:#fff}
.gr-dock a.on::after{content:"";position:absolute;bottom:2px;left:50%;width:5px;height:5px;border-radius:50%;transform:translateX(-50%);background:rgb(var(--st-accent-1,102,108,255))}
.gr-dock-sep{width:1px;height:26px;margin:0 6px;background:rgba(255,255,255,.12)}
.gr-cine{padding-bottom:110px}
.gr-crow{opacity:0;transform:translateY(26px);transition:opacity .7s cubic-bezier(.2,.8,.2,1),transform .7s cubic-bezier(.2,.8,.2,1)}
.gr-crow.in{opacity:1;transform:none}
.gr-cwide,.gr-ctile,.gr-cposter{transition:transform .45s cubic-bezier(.2,.8,.2,1),box-shadow .45s cubic-bezier(.2,.8,.2,1)!important}
.gr-crow-list{scroll-snap-type:x proximity}.gr-crow-list>*{scroll-snap-align:start}


html.gr-home ._3xRRJfD2xy95i9NhJxLTp0>._9sPoVBFyE_vE87mnZJ5aB{width:14px!important;min-width:14px!important;max-width:14px!important;flex:0 0 14px!important;overflow:hidden!important;
  transition:all .2s ease-in-out;box-shadow:inset -2px 0 0 rgba(var(--st-accent-1,102,108,255),.55);border-radius:6px}
html.gr-home ._3xRRJfD2xy95i9NhJxLTp0>._9sPoVBFyE_vE87mnZJ5aB:hover{width:272px!important;min-width:272px!important;max-width:272px!important;flex-basis:272px!important;box-shadow:none}
html.gr-home ._3xRRJfD2xy95i9NhJxLTp0>._276E6ijBpjMA2_iTxNhhjc{display:none!important}
html.gr-home ._3xRRJfD2xy95i9NhJxLTp0>._9sPoVBFyE_vE87mnZJ5aB{position:relative}
html.gr-home ._3cykd-VfN_xBxf3Qxriccm{transition:opacity .2s ease-in-out}
html.gr-home ._1_yS5UP7el0aN4vntx3dx{transition:opacity .2s ease-in-out}
html.gr-home body:not(:has(._9sPoVBFyE_vE87mnZJ5aB:hover)) ._1_yS5UP7el0aN4vntx3dx:not(:hover){opacity:0!important;visibility:hidden!important;pointer-events:none!important}
html.gr-home body:not(:has(._9sPoVBFyE_vE87mnZJ5aB:hover)) ._3cykd-VfN_xBxf3Qxriccm:not(:hover){opacity:0!important;visibility:hidden!important}
html.gr-home body:has(._9sPoVBFyE_vE87mnZJ5aB:hover) ._3cykd-VfN_xBxf3Qxriccm,html.gr-home ._3cykd-VfN_xBxf3Qxriccm:hover{width:256px!important;opacity:1!important;visibility:visible!important}
html.gr-home ._3xRRJfD2xy95i9NhJxLTp0>._9sPoVBFyE_vE87mnZJ5aB:not(:hover) *{visibility:hidden!important}
html.gr-home ._3xRRJfD2xy95i9NhJxLTp0>._9sPoVBFyE_vE87mnZJ5aB:not(:hover)::after{content:"›";position:absolute;inset:0;display:flex;align-items:center;justify-content:center;
  font-size:18px;font-weight:800;color:rgba(var(--st-accent-1,102,108,255),.9);background:rgba(255,255,255,.03);border-radius:6px;pointer-events:none}
html.gr-home ._3xRRJfD2xy95i9NhJxLTp0>._3BFcmjAaMyP6GTPwc0VyWi{min-width:0!important;flex:1 1 auto!important}
._2sssIwe0duyIrFvat2oXzH{min-width:0!important}
.MillenniumSettings .st-millennium-cards{grid-template-columns:repeat(auto-fill,minmax(min(420px,100%),1fr))!important}
.RGNMWtyj73_-WdhflrmuY[style*="display: none;"]:not(:hover)~._2sssIwe0duyIrFvat2oXzH ._2kwFFHckg8jvnwJfg9-la8{padding-left:150px}
._1rDh5rXSFZJOqCa4UpnI4z>._2sssIwe0duyIrFvat2oXzH{min-width:0!important;flex:1 1 0!important}
.gr-myshelf{margin:0 0 16px;padding:12px 14px 14px;border-radius:var(--st-border-radius,10px);background:rgba(var(--st-color-4,24,24,24),1);font-family:inherit;color:#dfe3e8}
.gr-ms-h{display:flex;align-items:center;gap:10px;margin-bottom:10px}
.gr-ms-h span{font-size:14px;font-weight:700;letter-spacing:.8px;text-transform:uppercase}
.gr-ms-h em{font-style:normal;font-size:12px;color:#8b949e}
.gr-ms-btn{margin-left:auto;padding:5px 14px;border-radius:999px;background:rgba(255,255,255,.08);font-size:12px;font-weight:700;cursor:pointer}
.gr-ms-btn:hover{background:rgba(255,255,255,.16)}
.gr-myshelf.editing .gr-ms-btn{background:rgb(var(--st-accent-1,102,108,255));color:#fff}
.gr-ms-row{display:flex;gap:12px;overflow-x:auto;padding-bottom:6px}
.gr-ms-c{position:relative;flex:none;width:120px;height:180px;border-radius:8px;overflow:hidden;background:#2a2f38;cursor:pointer;transition:transform .12s,box-shadow .12s}
.gr-ms-c:hover{transform:translateY(-3px);box-shadow:0 6px 18px rgba(0,0,0,.5)}
.gr-ms-c img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.gr-ms-c span{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;padding:8px;font-size:12px;font-weight:700}
.gr-ms-c img+span{display:none}
.gr-ms-c.drag{opacity:.4}.gr-ms-c.over{box-shadow:0 0 0 3px rgb(var(--st-accent-1,102,108,255))}
.gr-ms-x{position:absolute;top:6px;right:6px;width:22px;height:22px;border-radius:50%;background:rgba(0,0,0,.75);color:#fff;font-style:normal;font-weight:800;display:flex;align-items:center;justify-content:center}
.gr-myshelf.editing .gr-ms-c{animation:grWiggle .3s ease-in-out infinite alternate}
@keyframes grWiggle{from{transform:rotate(-.6deg)}to{transform:rotate(.6deg)}}
.gr-ms-add{position:relative;flex:none;width:200px;height:180px;border-radius:8px;border:2px dashed rgba(255,255,255,.18);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:10px;box-sizing:border-box}
.gr-ms-plus{font-size:28px;color:#8b949e}
.gr-ms-add input{width:100%;padding:6px 8px;border-radius:6px;border:1px solid rgba(255,255,255,.15);background:rgba(0,0,0,.3);color:#fff;font-family:inherit}
.gr-ms-res{position:absolute;left:0;right:0;top:100%;z-index:50;background:#1b1e25;border-radius:6px;box-shadow:0 8px 24px rgba(0,0,0,.6);max-height:240px;overflow:auto}
.gr-ms-res div{padding:7px 10px;font-size:12px;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gr-ms-res div:hover{background:rgba(102,192,244,.2)}
.gs-vcur{margin-left:auto;margin-right:8px;height:30px;padding:0 8px;border-radius:999px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.06);
  color:#dfe3e8;font-family:inherit;font-size:12px;font-weight:700;cursor:pointer}
.gs-vcur option{background:#1b1e25}
.gs-vcur+.gs-toggle{margin-left:0!important}
.gs-hgwrap{display:block!important;padding:0!important;cursor:default!important}
.gs-hgwrap.gs-hide{display:none!important}
.gs-hg{display:flex;align-items:center;gap:12px;padding:7px 6px;border-radius:8px;cursor:pointer}
.gs-hg:hover{background:rgba(255,255,255,.05)}
.gs-hbar{height:5px;margin-top:5px;border-radius:3px;background:rgba(255,255,255,.08);overflow:hidden}
.gs-hbar i{display:block;height:100%;border-radius:3px;background:linear-gradient(90deg,#66c0f4,#a78bfa)}
.gs-harrow{width:18px;text-align:center;color:#7d8590;transition:transform .15s}
.gs-hgwrap.open .gs-harrow{transform:rotate(180deg);color:#fff}
.gs-hlist{display:none;margin:2px 0 10px 44px;padding-left:12px;border-left:2px solid rgba(102,192,244,.35)}
.gs-hgwrap.open .gs-hlist{display:block}
.gs-hhead,.gs-hload{font-size:12px;color:#8b949e;padding:6px 6px 4px}
.gs-sale-conv{color:#66c0f4;font-weight:700;margin-left:4px}.gs-less:hover{background:rgba(255,255,255,.09)}.gs-more span{opacity:.7;font-weight:600}
.gs-heart{color:#ff5c7a;font-size:18px;line-height:1}
.gs-fav{position:absolute;top:6px;right:6px;width:24px;height:24px;border-radius:50%;display:flex;align-items:center;justify-content:center;
  background:rgba(0,0,0,.6);color:#ff5c7a;font-size:13px}

.gr-mine{position:absolute;top:16px;left:16px;z-index:21;display:flex;align-items:center;gap:10px;padding:5px 10px;border-radius:999px;
  background:rgba(0,0,0,.45);backdrop-filter:blur(6px);font-family:inherit;user-select:none}
.gr-stars span{cursor:pointer;font-size:19px;color:rgba(255,255,255,.55);padding:0 1px;text-shadow:0 1px 3px rgba(0,0,0,.8)}
.gr-stars span.on{color:#ffcc34}
.gr-stars span:hover{color:#ffe28a}
.gr-status{cursor:pointer;font-size:12px;font-weight:700;letter-spacing:.4px;text-transform:uppercase;color:#c7d5e0;padding:3px 8px;border-radius:999px;border:1px solid rgba(255,255,255,.3)}
.gr-ach{position:absolute;top:6px;left:6px;z-index:5;padding:3px 6px;border-radius:6px;background:rgba(10,12,16,.86);
  font-family:inherit;font-size:12px;font-weight:700;line-height:1;color:#e2c37e;pointer-events:none;box-shadow:0 1px 4px rgba(0,0,0,.5)}
.gr-ach.full{color:#1a1a1a;background:#ffcc34}
.gr-trailer{position:relative;cursor:pointer;border-radius:6px;overflow:hidden}
.gr-trailer img{width:100%;aspect-ratio:16/9;object-fit:cover;display:block;filter:brightness(.8)}
.gr-trailer:hover img{filter:brightness(1)}
.gr-play{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:30px;color:#fff;text-shadow:0 2px 10px rgba(0,0,0,.8)}
.gr-epic{display:flex;align-items:center;gap:14px;margin:0 0 14px;padding:10px 14px;border-radius:var(--st-border-radius,8px);
  background:rgba(var(--st-color-4,24,24,24),1);font-family:inherit;overflow-x:auto}
.gr-epic-h{font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#dfe3e8;white-space:nowrap}
.gr-epic-h small{display:block;font-weight:500;letter-spacing:0;text-transform:none;color:#8f98a0}
.gr-epic-g{display:flex;align-items:center;gap:10px;padding:4px 10px 4px 4px;border-radius:6px;background:rgba(255,255,255,.05);cursor:pointer;white-space:nowrap}
.gr-epic-g:hover{background:rgba(255,255,255,.1)}
.gr-epic-g img{width:96px;height:54px;object-fit:cover;border-radius:4px}
.gr-epic-g b{display:block;color:#fff;font-size:13px}
.gr-epic-g span{color:#8f98a0;font-size:11px}
.gr-badges.gr-withdesc{flex-direction:column;align-items:flex-start;gap:10px;white-space:normal}
.gr-row{display:flex;align-items:center;gap:20px;white-space:nowrap}
.gr-desc{max-width:620px;font-size:15px;font-weight:500;line-height:1.4;color:#e6ebf0;text-shadow:0 1px 3px rgba(0,0,0,.95),0 0 12px rgba(0,0,0,.8);
  display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.gr-estpill{position:absolute;top:6px;left:6px;z-index:5;padding:3px 6px;border-radius:6px;background:rgba(10,12,16,.86);
  font-family:inherit;font-size:12px;font-weight:700;line-height:1;color:#c7d5e0;pointer-events:none;box-shadow:0 1px 4px rgba(0,0,0,.5)}
.gr-cover{position:absolute;top:6px;right:6px;z-index:5;display:flex;align-items:center;gap:4px;padding:3px 6px 3px 4px;border-radius:6px;
  background:rgba(10,12,16,.86);font-family:inherit;font-size:12px;font-weight:800;line-height:1;
  color:#66c0f4;pointer-events:none;box-shadow:0 1px 4px rgba(0,0,0,.5)}
.gr-cover svg{height:14px;width:14px;flex:none}
`;

        function ensureStyle(doc) {
            if (doc.getElementById("game-ratings-style")) return;
            const s = doc.createElement("style");
            s.id = "game-ratings-style";
            s.textContent = STYLE;
            doc.head.appendChild(s);
        }

        function openLink(url) {
            try { SteamClient.System.OpenInSystemBrowser(url); } catch { window.open(url, "_blank"); }
        }

        function badge(doc, kind, value, title, link, label, labelCls) {
            const b = doc.createElement("div");
            b.className = "gr-badge gr-" + kind;
            b.style.color = BRAND[kind];
            b.title = title;
            b.innerHTML = `${ICON[kind]}<span>${value}</span>` + (label ? `<small class="${labelCls || ""}">${label}</small>` : "");
            if (link) { b.dataset.link = "1"; b.addEventListener("click", () => openLink(link)); }
            return b;
        }

        function buildBadges(doc, appid, d) {
            const box = doc.createElement("div");
            box.className = "gr-badges";
            box.dataset.appid = String(appid);
            const store = `https://store.steampowered.com/app/${d?.steamAppId || appid}/`;
            if (d?.steam && FEAT.srcSteam) box.appendChild(badge(doc, "steam", d.steam.p + "%",
                `Steam: ${d.steam.label} (${d.steam.p}% of ${d.steam.t.toLocaleString()} reviews)`, store,
                d.steam.label, d.steam.p >= 70 ? "pos" : (d.steam.p >= 40 ? "mix" : "neg")));
            if (typeof d?.steamdb === "number" && FEAT.srcSteamDB) box.appendChild(badge(doc, "steamdb", d.steamdb.toFixed(1) + "%",
                "SteamDB rating (Steam reviews adjusted for how many people reviewed)", `https://steamdb.info/app/${appid}/charts/`));
            if (d?.metacritic && FEAT.srcMetacritic) box.appendChild(badge(doc, "metacritic", d.metacritic.score,
                "Metacritic critic score", d.metacritic.url));
            if (d?.igdbCritics && FEAT.srcIgdbCritics) box.appendChild(badge(doc, "igdb", d.igdbCritics.score,
                `IGDB critics: ${d.igdbCritics.score}/100 from ${d.igdbCritics.n} critic reviews`, d.igdbUrl, "Critics", "igdbl"));
            if (d?.igdbPlayers && FEAT.srcIgdbPlayers) box.appendChild(badge(doc, "players", d.igdbPlayers.score,
                `IGDB players: ${d.igdbPlayers.score}/100 from ${d.igdbPlayers.n.toLocaleString()} player ratings`, d.igdbUrl, "Players", "igdbl"));
            if (d?.desc) {
                // non-Steam games: badges on one row, the game's description under them
                const row = doc.createElement("div");
                row.className = "gr-row";
                while (box.firstChild) row.appendChild(box.firstChild);
                box.appendChild(row);
                const p = doc.createElement("div");
                p.className = "gr-desc";
                p.textContent = d.desc;
                box.appendChild(p);
                box.classList.add("gr-withdesc");
            }
            return box.childElementCount ? box : null;
        }

        const findEl = async (sel, doc) => {
            const now = doc.querySelector(sel);
            if (now) return now;
            const found = await Promise.race([
                M.Millennium.findElement(doc, sel).then((x) => [...x][0]),
                new Promise((r) => setTimeout(() => r(null), 8000))
            ]);
            return found || null;
        };

        function steamFromCounts(up, dn) {
            const t = up + dn;
            if (t <= 0) return {};
            const p = Math.round(100 * up / t);
            const avg = up / t;
            const score = avg - (avg - 0.5) * Math.pow(2, -Math.log10(t + 1));
            return { steam: { p, t, label: steamLabel(p, t) }, steamdb: Math.round(score * 1000) / 10 };
        }

        // Fast path: one request (or the cover cache) so the Steam rating shows right away.
        function localMeta(appid) {
            const ov = appStore?.GetAppOverviewByAppID?.(appid);
            if (!ov?.metacritic_score) return null;
            return { metacritic: { score: ov.metacritic_score, url: `https://www.metacritic.com/search/${encodeURIComponent(ov.display_name || "")}/` } };
        }

        // ---------- quiet prefetch of the whole library (so every game page is instant) ----------
        let prefetchList = null, prefetchBusy = false, lastAwardPrefetch = 0;
        const prefetchSkip = new Set();
        function libraryAppIds() {
            const ids = new Set();
            try { for (const a of collectionStore.allGamesCollection?.allApps || []) ids.add(a.appid); } catch { }
            try { for (const c of collectionStore.userCollections || []) for (const a of c.allApps || []) ids.add(a.appid); } catch { }
            return [...ids].filter((id) => id > 0 && id < 0x7fffffff);
        }
        async function prefetchTick() {
            if (prefetchBusy || !FEAT.prefetch) return;
            let path = uiPath().replace(/^\/routes/, "");
            let hidden = false;
            try { hidden = g_PopupManager.GetExistingPopup("SP Desktop_uid0")?.m_popup?.document?.visibilityState === "hidden"; } catch { }
            if (!hidden && path && !path.startsWith("/library")) return;   // never while you are looking at the store / community
            // non-Steam games first: find them by name and load their ratings, so their pages open instantly
            try {
                let sc = {}; try { sc = JSON.parse(localStorage.getItem(SC_KEY) || "{}"); } catch { }
                const cache = readCache();
                const todo = (collectionStore.allGamesCollection?.allApps || []).filter((a) => a.appid > 0x7fffffff &&
                    (!sc[a.appid] || sc[a.appid].name !== a.display_name || (consoleFor(a.display_name) && !sc[a.appid].console) || (sc[a.appid].steam && !cache[sc[a.appid].steam])) && !prefetchSkip.has(a.appid));
                if (todo.length) {
                    const a = todo[0];
                    prefetchBusy = true;
                    try {
                        const info = await shortcutInfo(a.appid);
                        if (info.steam && !readCache()[info.steam]) { if (!(await loadRatings(info.steam))) prefetchSkip.add(a.appid); }
                    } catch { prefetchSkip.add(a.appid); } finally { prefetchBusy = false; }
                    return;
                }
            } catch { }
            if (!prefetchList || !prefetchList.length) {
                const cache = readCache();
                prefetchList = libraryAppIds().filter((id) => !cache[id] || Date.now() - cache[id].t >= TTL || (FEAT.awards && !awRead()[id]));
                if (!prefetchList.length) return;
            }
            const id = prefetchList.shift();
            prefetchBusy = true;
            try {
                await loadRatings(id);
                // Wikidata blocks fast callers (HTTP 429): at most one awards lookup every 20 s in the background
                if (FEAT.awards && !awRead()[id] && Date.now() - lastAwardPrefetch > 20000) { lastAwardPrefetch = Date.now(); await loadAwards(id); }
            } catch { } finally { prefetchBusy = false; }
        }

        async function quickSteam(appid) {
            const hit = coverRead()[appid];
            if (hit && hit.up != null && Date.now() - hit.t < COVER_TTL) return steamFromCounts(hit.up, hit.dn);
            try {
                const raw = unquote(await getSteamScore({ a_appid: appid }));
                const j = typeof raw === "string" ? JSON.parse(raw) : raw;
                let up = 0, dn = 0;
                for (const r of j?.results?.rollups || []) { up += r.recommendations_up || 0; dn += r.recommendations_down || 0; }
                coverRead()[appid] = { t: Date.now(), p: up + dn >= 10 ? Math.round(100 * up / (up + dn)) : null, up, dn };
                coverSave();
                return steamFromCounts(up, dn);
            } catch { return {}; }
        }

        // ---------- 🏆 awards & nominations (Wikidata, by Steam app id) ----------
        const getAwards = __wrapped_callable__("get_awards");
        const AW_KEY = "game-ratings:awards:v6", AW_TTL = 30 * 24 * 3600 * 1000;
        let awCache = null;
        const awRead = () => { if (!awCache) { try { awCache = JSON.parse(localStorage.getItem(AW_KEY) || "{}"); } catch { awCache = {}; } } return awCache; };
        const awSave = () => { try { localStorage.setItem(AW_KEY, JSON.stringify(awCache)); } catch { } };
        const isGoty = (cat) => /^(ultimate |overall )?game of the year( award)?$|^best game$|^best video game$|^game$/i.test(cat.trim());   // the main prize only, not "RPG of the Year"
        const TOP_CER = ["The Game Awards", "British Academy Games Awards", "D.I.C.E. Awards", "Game Developers Choice Awards", "Golden Joystick Awards", "The Steam Awards"];
        function splitAward(label, part) {
            let cer = part || "", cat = label;
            const sep = [" − ", " – ", " — ", " - "].find((x) => label.includes(x));
            if (sep) { const i = label.indexOf(sep); cat = label.slice(i + sep.length); cer = cer || label.slice(0, i); }
            else {
                const m = label.match(/^(.*?)\s+(?:Awards?|Prize)\s+(?:for|-)\s+(.*)$/i);
                if (m) { cat = m[2]; cer = cer || m[1] + " Awards"; }
            }
            cat = cat.replace(/^(the\s)?best\s/i, "Best ").trim();
            return [cer || "Other awards", cat.charAt(0).toUpperCase() + cat.slice(1)];
        }
        // Steam app id to look up (non-Steam games use the Steam game they were matched to)
        function awardsId(appid) {
            if (appid < 0x7fffffff) return appid;
            try { const sc = JSON.parse(localStorage.getItem(SC_KEY) || "{}")[appid]; return sc?.steam || null; } catch { return null; }
        }
        // Wikipedia: the game's "Accolades" table (or its "List of accolades received by …" page)
        function parseAccolades(doc) {
            const clean = (t) => String(t || "").replace(/\[[^\]]*\]/g, "").replace(/\s+/g, " ").trim();
            const out = [];
            for (const table of doc.querySelectorAll("table.wikitable")) {
                // expand rowspan / colspan into a plain grid
                const grid = [];
                [...table.rows].forEach((row, i) => {
                    grid[i] = grid[i] || [];
                    let col = 0;
                    for (const cell of row.cells) {
                        while (grid[i][col] !== undefined) col++;
                        const rs = Math.min(+cell.rowSpan || 1, 60), cs = Math.min(+cell.colSpan || 1, 10);
                        const v = { text: clean(cell.textContent), th: cell.tagName === "TH" };
                        for (let r = 0; r < rs; r++) for (let c = 0; c < cs; c++) { grid[i + r] = grid[i + r] || []; grid[i + r][col + c] = v; }
                        col += cs;
                    }
                });
                const hi = grid.findIndex((r) => r && r.filter((c) => c && c.th).length >= 2);
                if (hi < 0) continue;
                const head = grid[hi].map((c) => (c ? c.text.toLowerCase() : ""));
                const find = (re, not) => head.findIndex((h) => re.test(h) && !(not && not.test(h)));
                const iRes = find(/result|outcome/), iCat = find(/categor/), iCer = find(/award|ceremony|event|organi[sz]ation|festival/, /categor|result/), iYear = find(/year|date/);
                if (iRes < 0 || iCat < 0 || iCer < 0) continue;
                for (let r = hi + 1; r < grid.length; r++) {
                    const row = grid[r];
                    if (!row || !row[iRes] || row[iRes].th) continue;
                    const res = row[iRes].text;
                    const won = /^(won|win|winner)/i.test(res);
                    if (!won && !/nominat|shortlist|runner|finalist|longlist/i.test(res)) continue;
                    let cer = row[iCer]?.text || "", cat = row[iCat]?.text || "";
                    if (!cer || !cat) continue;
                    const ym = ((iYear >= 0 ? row[iYear]?.text : "") + " " + cer).match(/(19|20)\d{2}/);
                    cer = cer.replace(/^\d+(st|nd|rd|th)\s+(annual\s+)?/i, "").replace(/\s*\(?\b(19|20)\d{2}\)?\s*$/, "").replace(/^(19|20)\d{2}\s+/, "").trim();
                    out.push({ cer, cat, year: ym ? ym[0] : "", won });
                }
            }
            // one entry per ceremony+category+year (won beats nominated)
            const m = new Map();
            for (const e of out) { const k = (e.cer + "|" + e.cat + "|" + e.year).toLowerCase(); if (!m.has(k) || e.won) m.set(k, e); }
            return [...m.values()];
        }
        // names match when equal, or one contains the other and they are of similar length ("Games" ≠ "British Academy Games")
        const near = (a, b) => a === b || (Math.min(a.length, b.length) >= 6 && (a.includes(b) || b.includes(a)) && Math.min(a.length, b.length) / Math.max(a.length, b.length) >= 0.6);
        const catKey = (x) => anorm(x).replace(/outstandingachievementin|best|game|award/g, "");
        const sameCat = (a, b) => anorm(a) === anorm(b) || (catKey(a).length >= 4 && catKey(a) === catKey(b));
        const anorm = (x) => String(x || "").toLowerCase().replace(/\(.*?\)/g, "").replace(/\bthe\b|\bawards?\b|\bannual\b/g, "").replace(/[^a-z0-9]/g, "");
        async function wikiTitle(sid) {
            try {
                const q = `SELECT ?art WHERE { ?g wdt:P1733 "${Number(sid)}". ?art schema:about ?g; schema:isPartOf <https://en.wikipedia.org/> } LIMIT 1`;
                const j = await (await fetch("https://query.wikidata.org/sparql?format=json&query=" + encodeURIComponent(q))).json();
                const u = j?.results?.bindings?.[0]?.art?.value;
                if (u) return decodeURIComponent(u.split("/wiki/").pop());
            } catch { }
            // no Wikidata link: search Wikipedia, accept only an exact title match
            try {
                const name = (appStore.GetAppOverviewByAppID(Number(sid))?.display_name || "").replace(/[™®©]/g, "")
                    .replace(/\b(?:the complete edition|complete edition|game of the year edition|goty edition|definitive edition|deluxe edition|anniversary edition|director'?s cut|enhanced edition|enhanced|legacy|remastered)\b/gi, "")
                    .replace(/[\s:\-–—]+$/, "").trim();
                if (!name) return null;
                const j = await (await fetch(`https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&origin=*&srlimit=3&srsearch=${encodeURIComponent(name + " video game")}`)).json();
                const hit = (j?.query?.search || []).find((x) => norm(x.title.replace(/\s*\(.*?\)\s*$/, "")) === norm(name));
                return hit ? hit.title.replace(/ /g, "_") : null;
            } catch { return null; }
        }
        async function wikiAccolades(sid) {
            const title = await wikiTitle(sid);
            if (!title) return null;
            const page = async (t) => new DOMParser().parseFromString(await (await fetch("https://en.wikipedia.org/api/rest_v1/page/html/" + encodeURIComponent(t))).text(), "text/html");
            const d = await page(title);
            let list = parseAccolades(d);
            const more = [...d.querySelectorAll('a[href*="List_of_accolades"]')].map((a) => a.getAttribute("href")).find(Boolean);
            if (more) { try { const l2 = parseAccolades(await page(decodeURIComponent(more.replace(/^\.\//, "").split("#")[0]))); if (l2.length > list.length) list = l2; } catch { } }
            return list;
        }
        // use Wikipedia's list when it is richer; keep Wikidata's ids (for the other nominees) where the two match
        async function enrichFromWikipedia(sid, rec, pre) {
            let list = null;
            try { list = await (pre || wikiAccolades(sid)); } catch { }
            if (!list || list.length <= rec.w.length + rec.n.length) return rec;
            const wd = [...rec.w, ...rec.n];
            const yr = (x, e) => Math.abs((+x[2] || 0) - (+e.year || 0)) <= 1;
            const qidFor = (e) => (wd.find((x) => anorm(x[0]) === anorm(e.cer) && anorm(x[1]) === anorm(e.cat) && yr(x, e))
                || wd.find((x) => near(anorm(x[0]), anorm(e.cer)) && sameCat(x[1], e.cat) && yr(x, e)))?.[3] || "";
            const logos = {};
            for (const e of list) { const k = Object.keys(rec.logos || {}).find((c) => near(anorm(c), anorm(e.cer))); if (k) logos[e.cer] = rec.logos[k]; }
            return { ...rec, src: "wikipedia", logos: { ...rec.logos, ...logos },
                w: list.filter((e) => e.won).map((e) => [e.cer, e.cat, e.year, qidFor(e)]),
                n: list.filter((e) => !e.won).map((e) => [e.cer, e.cat, e.year, qidFor(e)]) };
        }
        const awLoading = new Map();
        function loadAwards(sid) {
            if (!sid) return Promise.resolve(null);
            const hit = awRead()[sid];
            if (hit && Date.now() - hit.t < AW_TTL) return Promise.resolve(hit);
            if (awLoading.has(sid)) return awLoading.get(sid);
            const pr = (async () => {
                const wp = wikiAccolades(sid).catch(() => null);   // in parallel with Wikidata
                const j = parseRaw(await getAwards({ a_appid: sid }).catch(() => null));
                const rowsOk = Array.isArray(j?.results?.bindings);
                if (!rowsOk && hit) return hit;
                const rows = rowsOk ? j.results.bindings : [];
                const seen = new Set(), w = [], n = [], logos = {};
                for (const b of rows) {
                    const label = b.awardLabel?.value || "";
                    if (!label || /^Q\d+$/.test(label)) continue;
                    const [cer, cat] = splitAward(label, b.partLabel?.value);
                    const year = (b.time?.value || "").slice(0, 4);
                    const lg = b.plogo?.value || b.blogo?.value;
                    if (lg && (!logos[cer] || b.plogo?.value)) logos[cer] = lg.replace(/^http:/, "https:") + "?width=320";
                    const key = b.kind.value + "|" + cer + "|" + cat + "|" + year;
                    if (seen.has(key)) continue;
                    seen.add(key);
                    (b.kind.value === "w" ? w : n).push([cer, cat, year, (b.award?.value || "").split("/").pop()]);
                }
                const won = new Set(w.map((x) => x.slice(0, 3).join("|")));
                let rec = { t: Date.now(), w, n: n.filter((x) => !won.has(x.slice(0, 3).join("|"))), logos };
                rec = await enrichFromWikipedia(sid, rec, wp);
                if (!rowsOk && !rec.src) return null;              // nothing reliable: try again next time
                if (!rec.w.length && !rec.n.length) rec.t = Date.now() - AW_TTL + 24 * 3600 * 1000;   // empty: re-check tomorrow
                awRead()[sid] = rec; awSave();
                return rec;
            })().catch(() => hit || null).finally(() => awLoading.delete(sid));
            awLoading.set(sid, pr);
            return pr;
        }
        const LOGO_FALLBACK = { "The Steam Awards": "https://commons.wikimedia.org/wiki/Special:FilePath/Steam%202016%20logo%20black.svg?width=320" };
        // one card per ceremony+year: its categories, Game of the Year first, then wins, then nominations
        function awardCards(rec) {
            const g = new Map();
            for (const [list, won] of [[rec.w, true], [rec.n, false]]) for (const [cer, cat, year, qid] of list) {
                const k = cer + "|" + year;
                if (!g.has(k)) g.set(k, { cer, year, items: [] });
                g.get(k).items.push({ cat, won, qid: qid || "", goty: isGoty(cat) });
            }
            const rank = (x) => { const i = TOP_CER.findIndex((c) => anorm(c) === anorm(x.cer)); return i < 0 ? 99 : i; };
            const cards = [...g.values()];
            for (const c of cards) {
                c.items.sort((a, b) => (b.goty - a.goty) || (b.won - a.won));
                c.wins = c.items.filter((i) => i.won).length;
                c.gotyWin = c.items.some((i) => i.goty && i.won);
            }
            return cards.sort((a, b) => (b.gotyWin - a.gotyWin) || (rank(a) - rank(b)) || (b.wins - a.wins) || (b.year - a.year));
        }
        function awardPillHtml(rec) {
            if (!rec || (!rec.w.length && !rec.n.length)) return "";
            const goty = rec.w.filter((x) => isGoty(x[1])).length;
            if (rec.w.length) return `<div class="gr-awardpill${goty ? " gold" : ""}">🏆 ${goty ? `<b>Game of the Year${goty > 1 ? " ×" + goty : ""}</b><i></i>` : ""}<span>${rec.w.length} award${rec.w.length > 1 ? "s" : ""}${rec.n.length ? ` · ${rec.n.length} nomination${rec.n.length > 1 ? "s" : ""}` : ""}</span></div>`;
            return `<div class="gr-awardpill"><span>🏅 ${rec.n.length} nomination${rec.n.length > 1 ? "s" : ""}</span></div>`;
        }
        function addAwardPill(doc, el, appid) {
            if (!FEAT.awards || !el) return;
            const rec = awRead()[awardsId(appid)];
            el.querySelector(".gr-awardpill")?.remove();
            const html = awardPillHtml(rec);
            if (!html) return;
            el.insertAdjacentHTML("beforeend", html);
            el.querySelector(".gr-awardpill").addEventListener("click", (e) => {
                e.stopPropagation();
                toggleAwards(doc, appid, true);
            });
        }
        const getNominees = __wrapped_callable__("get_award_nominees");
        const getIgdbCovers = __wrapped_callable__("get_igdb_covers");
        const searchIgdbCover = __wrapped_callable__("search_igdb_cover");
        const NOM_KEY = "game-ratings:nominees:v3";
        let nomCache = null;
        const nomRead = () => { if (!nomCache) { try { nomCache = JSON.parse(localStorage.getItem(NOM_KEY) || "{}"); } catch { nomCache = {}; } } return nomCache; };
        const nomSave = () => { try { localStorage.setItem(NOM_KEY, JSON.stringify(nomCache)); } catch { } };
        const nomLoading = new Map();
        const steamCover = (id) => `https://cdn.cloudflare.steamstatic.com/steam/apps/${id}/library_600x900.jpg`;
        function loadNominees(sid, rec) {
            const hit = nomRead()[sid];
            if (hit && Date.now() - hit.t < AW_TTL) return Promise.resolve(hit);
            if (nomLoading.has(sid)) return nomLoading.get(sid);
            const pr = (async () => {
                const pairs = [...new Set([...rec.w, ...rec.n].filter((x) => /^Q\d+$/.test(x[3] || "") && /^\d{4}$/.test(x[2])).map((x) => `(wd:${x[3]} ${x[2]})`))];
                if (!pairs.length) return null;
                const map = {};
                for (let i = 0; i < pairs.length; i += 40) {
                    const j = parseRaw(await getNominees({ a_values: pairs.slice(i, i + 40).join(" ") }));
                    for (const b of j?.results?.bindings || []) {
                        const key = b.award.value.split("/").pop() + "|" + b.year.value;
                        const person = !!b.work || b.human?.value === "true";
                        const name = b.ol?.value || "";
                        const game = person ? (b.wl?.value || "") : name;
                        const steam = person ? (b.wsteam?.value || null) : (b.steam?.value || null);
                        if (!game && !name) continue;
                        const list = (map[key] = map[key] || []);
                        const id = (person ? name + "@" : "") + (game || name);
                        const ex = list.find((e) => e.id === id);
                        if (ex) { ex.won = ex.won || b.won.value === "1"; continue; }
                        list.push({ id, name: person ? name : game, game, steam, won: b.won.value === "1", person });
                    }
                }
                // covers for games that are not on Steam
                const need = [...new Set(Object.values(map).flat().filter((e) => !e.steam && e.game).map((e) => e.game))];
                const covers = {};
                if (need.length) {
                    try {
                        const j = parseRaw(await getIgdbCovers({ a_names: need.join("\n") }));
                        for (const g of (Array.isArray(j) ? j : []).sort((a, b) => (a.total_rating_count || 0) - (b.total_rating_count || 0)))
                            if (g.cover?.image_id) covers[g.name] = `https://images.igdb.com/igdb/image/upload/t_cover_big/${g.cover.image_id}.jpg`;
                    } catch { }
                    // names IGDB spells differently: one search each
                    for (const name of need.filter((x) => !covers[x]).slice(0, 12)) {
                        try {
                            const j = parseRaw(await searchIgdbCover({ a_name: name }));
                            const g = Array.isArray(j) ? j[0] : null;
                            if (g?.cover?.image_id) covers[name] = `https://images.igdb.com/igdb/image/upload/t_cover_big/${g.cover.image_id}.jpg`;
                        } catch { }
                    }
                }
                // a game listed both on its own and through a person: acting awards keep the people, others keep the games
                for (const [key, list] of Object.entries(map)) {
                    const people = list.filter((e) => e.person);
                    if (!people.length) continue;
                    const acting = people.length >= list.length / 2;
                    map[key] = acting
                        ? list.filter((e) => e.person || !people.some((p) => p.game === e.game)).filter((e, i, arr) => !(!e.person && arr.some((p) => p.person && p.game === e.game)))
                        : list.filter((e) => !e.person || !list.some((g) => !g.person && g.game === e.game));
                    for (const e of [...map[key]]) {
                        const twin = !e.person && map[key].find((x) => x.person && x.name === e.name);
                        if (twin) { twin.won = twin.won || e.won; map[key] = map[key].filter((x) => x !== e); }
                    }
                    // the same person entered twice (with and without the game)
                    map[key] = map[key].filter((e) => !(e.person && !e.game && map[key].some((x) => x !== e && x.person && x.name === e.name && x.game)));
                }
                const out = { t: Date.now(), map, covers };
                nomRead()[sid] = out; nomSave();
                return out;
            })().catch(() => hit || null).finally(() => nomLoading.delete(sid));
            nomLoading.set(sid, pr);
            return pr;
        }
        function coverOf(noms, e) { return e.steam ? steamCover(e.steam) : (noms?.covers?.[e.game] || ""); }
        function miniCover(noms, e, big) {
            const img = coverOf(noms, e);
            return `<div class="gr-mc${big ? " big" : ""}${e.won ? " won" : ""}" ${e.steam ? `data-steam="${e.steam}"` : ""} title="${esc(e.person ? `${e.name} — ${e.game}` : e.game || e.name)}">
                ${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : ""}<span>${esc(e.game || e.name)}</span></div>`;
        }
        // "Beat: …" for a win, "Lost to …" for a nomination (from the list of nominees, when we have it)
        function rivalsHtml(noms, it, year, selfSteam) {
            const list = noms?.map?.[it.qid + "|" + year];
            if (!it.qid || !list) return "";
            const self = (e) => e.steam && String(e.steam) === String(selfSteam);
            const others = list.filter((e) => !self(e));
            if (!others.length) return "";
            const big = it.goty;
            if (it.won) return `<div class="gr-rv"><em>Beat</em>${others.slice(0, big ? 6 : 5).map((e) => miniCover(noms, e, big)).join("")}${others.length > (big ? 6 : 5) ? `<i>+${others.length - (big ? 6 : 5)}</i>` : ""}</div>`;
            const winner = others.find((e) => e.won);
            const rest = others.filter((e) => e !== winner);
            return `<div class="gr-rv">${winner ? `<em>Lost to</em>${miniCover(noms, winner, big)}<b class="gr-rv-name">${esc(winner.person ? `${winner.name} (${winner.game})` : winner.game)}</b>` : ""}
                ${rest.length ? `<em class="gr-rv-also">${winner ? "also" : "with"}</em>${rest.slice(0, 4).map((e) => miniCover(noms, e, false)).join("")}` : ""}</div>`;
        }
        function buildAwardsPanel(doc, appid, rec) {
            const box = doc.createElement("div");
            box.className = "gr-awards";
            box.dataset.appid = String(appid);
            const sid = awardsId(appid);
            const noms = nomRead()[sid];
            let fmode = "all";
            try { fmode = localStorage.getItem("game-ratings:awards-filter") || "all"; } catch { }
            const cards = awardCards(rec).map((c) => ({ ...c, items: c.items.filter((i) => fmode === "all" || (fmode === "won" ? i.won : !i.won)) })).filter((c) => c.items.length);
            const goty = rec.w.filter((x) => isGoty(x[1])).length;
            const logoOf = (cer) => rec.logos?.[cer] || LOGO_FALLBACK[cer] || Object.entries(LOGO_FALLBACK).find(([k]) => anorm(k) === anorm(cer))?.[1];
            const line = (it, year) => `<div class="gr-al${it.goty ? " goty" : ""}${it.won ? " won" : ""}">
                <span class="gr-al-res">${it.won ? "🏆 Won" : "Nominated"}</span><span class="gr-al-cat">${esc(it.cat)}</span>${rivalsHtml(noms, it, year, sid)}</div>`;
            const card = (c, i) => `<div class="gr-ac${i >= 4 ? " gr-aw-hide" : ""}">
                <div class="gr-ac-side">${logoOf(c.cer) ? `<img class="gr-aw-logo" src="${esc(logoOf(c.cer))}" alt=""><span class="gr-aw-name gr-aw-alt">${esc(c.cer)}</span>` : `<span class="gr-aw-name">${esc(c.cer)}</span>`}
                    <em>${esc(c.year)}</em><small>${c.wins ? `${c.wins} win${c.wins > 1 ? "s" : ""}` : ""}${c.wins && c.items.length > c.wins ? " · " : ""}${c.items.length > c.wins ? `${c.items.length - c.wins} nom.` : ""}</small></div>
                <div class="gr-ac-lines">${c.items.map((it, k) => line(it, c.year).replace('class="gr-al', `class="gr-al${k >= 4 ? " gr-al-hide" : ""}`)).join("")}
                    ${c.items.length > 4 ? `<div class="gr-al-more">+${c.items.length - 4} more</div>` : ""}</div></div>`;
            box.innerHTML = `<div class="gr-aw-head"><span class="gr-aw-title">🏆 Awards</span>
                <span class="gr-aw-sum">${rec.w.length} win${rec.w.length === 1 ? "" : "s"} · ${rec.n.length} nomination${rec.n.length === 1 ? "" : "s"}${goty ? ` · <b>Game of the Year ×${goty}</b>` : ""}</span>
                <div class="gs-toggle gr-aw-tg">${[["all", "All"], ["won", "Won"], ["nom", "Nominated"]].map(([k, l]) => `<div class="gs-tg${fmode === k ? " on" : ""}" data-f="${k}">${l}</div>`).join("")}</div></div>
                ${cards.length ? "" : `<div class="gr-aw-empty">${fmode === "won" ? "No wins" : "No other nominations"}</div>`}
                ${cards.map(card).join("")}
                ${cards.length > 4 ? `<div class="gr-aw-more">Show all ${cards.length} ceremonies</div>` : ""}
                <div class="gr-about-src">Data from ${rec.src === "wikipedia" ? "Wikipedia · nominees from Wikidata" : "Wikidata"}</div>`;
            const wire = (root) => {
                root.querySelectorAll(".gr-mc img").forEach((im) => im.addEventListener("error", () => im.remove(), { once: true }));
                root.querySelectorAll(".gr-mc[data-steam]").forEach((n) => n.addEventListener("click", (e) => {
                    e.stopPropagation();
                    const id = Number(n.dataset.steam);
                    if (appStore.GetAppOverviewByAppID(id)) SteamUIStore.Navigate(`/library/app/${id}`);
                    else openLink(`https://store.steampowered.com/app/${id}/`);
                }));
            };
            wire(box);
            box.querySelectorAll("[data-f]").forEach((t) => t.addEventListener("click", (e) => {
                e.stopPropagation();
                try { localStorage.setItem("game-ratings:awards-filter", t.dataset.f); } catch { }
                const fresh = buildAwardsPanel(doc, appid, rec);
                fresh.style.display = box.style.display;
                box.replaceWith(fresh);
            }));
            box.querySelectorAll(".gr-aw-logo").forEach((im) => im.addEventListener("error", () => { im.remove(); }, { once: true }));
            box.querySelectorAll(".gr-al-more").forEach((m) => m.addEventListener("click", (e) => {
                e.stopPropagation();
                const open = m.parentElement.classList.toggle("gr-al-open");
                m.textContent = open ? "Show less" : `+${m.parentElement.querySelectorAll(".gr-al").length - 4} more`;
            }));
            box.querySelector(".gr-aw-more")?.addEventListener("click", (e) => {
                e.stopPropagation();
                const open = box.classList.toggle("gr-aw-open");
                e.currentTarget.textContent = open ? "Show less" : `Show all ${cards.length} ceremonies`;
            });
            if (!noms && sid) loadNominees(sid, rec).then((r) => {
                if (!r || !box.isConnected) return;
                const fresh = buildAwardsPanel(doc, appid, rec);
                fresh.style.display = box.style.display;
                if (box.classList.contains("gr-aw-open")) { fresh.classList.add("gr-aw-open"); const b = fresh.querySelector(".gr-aw-more"); if (b) b.textContent = "Show less"; }
                box.replaceWith(fresh);
            });
            return box;
        }
        function ensureAwards(doc, appid) {
            const cur = doc.querySelector(".gr-awards");
            if (!FEAT.awards) { cur?.remove(); return; }
            const sid = awardsId(appid);
            const rec = sid ? awRead()[sid] : null;
            if (!rec || Date.now() - rec.t >= AW_TTL) {
                if (sid) loadAwards(sid).then((r) => {
                    if (r && currentAppId() === appid) { const b = doc.querySelector(".gr-badges"); if (b && !b.querySelector(".gr-awardpill")) addAwardPill(doc, b, appid); }
                });
                if (!rec) { cur?.remove(); return; }
            }
            if (!rec.w.length && !rec.n.length) { cur?.remove(); doc.querySelector(".gr-awtab")?.remove(); return; }
            // the game's tab row (Store Page, DLC, Community Hub, ..., Support)
            const links = [...doc.querySelectorAll('[class*="Links"]')].find((e) => [...e.children].some((c) => /LinkInner/.test(c.className)) && /support/i.test(e.textContent || ""));
            if (!links) return;
            let tab = links.querySelector(".gr-awtab");
            if (!tab || tab.dataset.appid !== String(appid)) {
                tab?.remove();
                awardsOpen = null;
                const sample = [...links.children].find((c) => /LinkInner/.test(c.className));
                if (!sample) return;
                tab = sample.cloneNode(true);
                tab.classList.add("gr-awtab");
                tab.dataset.appid = String(appid);
                const txt = [...tab.querySelectorAll("*")].filter((e) => !e.children.length).pop() || tab;
                txt.textContent = `Awards (${rec.w.length})`;
                tab.addEventListener("click", (e) => { e.stopPropagation(); e.preventDefault(); toggleAwards(doc, appid); }, true);
                links.appendChild(tab);
                const mus = links.querySelector(".gr-tab-music");
                if (mus) tab.insertAdjacentElement("beforebegin", mus);
            }
            if (cur && cur.dataset.appid === String(appid) && cur.isConnected) return;
            cur?.remove();
            // panel sits right under the tab row, closed until the tab is clicked
            let row = links;
            while (row.parentElement && /flex/.test(getComputedStyle(row.parentElement).display) && getComputedStyle(row.parentElement).flexDirection.startsWith("row")) row = row.parentElement;
            const panel = buildAwardsPanel(doc, appid, rec);
            panel.style.display = awardsOpen === appid ? "" : "none";
            row.insertAdjacentElement("afterend", panel);
            tab.classList.toggle("gr-awtab-on", awardsOpen === appid);
        }
        const TAB_SVG = (d, c) => `<svg class="gr-tabic" viewBox="0 0 24 24" width="14" height="14" fill="${c || "currentColor"}"><path d="${d}"/></svg>`;
        const TAB_ICONS = [
            [/^store page/i, "M21.4 11.6l-9-9A2 2 0 0 0 11 2H4a2 2 0 0 0-2 2v7c0 .55.22 1.05.59 1.42l9 9a2 2 0 0 0 2.82 0l7-7a2 2 0 0 0 0-2.82zM6.5 8A1.5 1.5 0 1 1 6.5 5a1.5 1.5 0 0 1 0 3z", "#66c0f4"],
            [/^dlc/i, "M21 7.5 12 2 3 7.5v9L12 22l9-5.5v-9zM12 4.3l6.2 3.7L12 11.7 5.8 8 12 4.3zM5 9.7l6 3.6v6.3l-6-3.7V9.7zm8 9.9v-6.3l6-3.6v6.2l-6 3.7z", "#a78bfa"],
            [/^community/i, "M16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm-8 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm0 2c-2.7 0-8 1.3-8 4v3h16v-3c0-2.7-5.3-4-8-4zm8 0c-.3 0-.7 0-1.1.1 1.2.9 2.1 2.1 2.1 3.9v3h7v-3c0-2.7-5.3-4-8-4z", "#4ade80"],
            [/^points/i, "M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z", "#fbbf24"],
            [/^discussions/i, "M20 2H4a2 2 0 0 0-2 2v18l4-4h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2z", "#2dd4bf"],
            [/^guides/i, "M18 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2zM6 4h5v8l-2.5-1.5L6 12V4z", "#fb923c"],
            [/^workshop/i, "M22.7 19l-9.1-9.1c.9-2.3.4-5-1.5-6.9-2-2-5-2.4-7.4-1.3L9 6 6 9 1.6 4.7C.4 7.1.9 10.1 2.9 12.1c1.9 1.9 4.6 2.4 6.9 1.5l9.1 9.1c.4.4 1 .4 1.4 0l2.3-2.3c.5-.4.5-1.1.1-1.4z", "#94a3b8"],
            [/^support/i, "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 17h-2v-2h2v2zm2.1-7.8-.9.9C13.5 12.8 13 13.5 13 15h-2v-.5c0-1.1.5-2.1 1.2-2.8l1.2-1.3A2 2 0 1 0 10 9H8a4 4 0 1 1 7.1 2.2z", "#60a5fa"],
            [/^(market|broadcasts?|news)/i, "M4 4h16v12H5.2L4 17.2V4zm0-2a2 2 0 0 0-2 2v18l4-4h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H4z", "#f472b6"],
            [/^mods/i, "M20.5 11H19V7a2 2 0 0 0-2-2h-4V3.5a2.5 2.5 0 0 0-5 0V5H4a2 2 0 0 0-2 2v3.8h1.5a2.7 2.7 0 0 1 0 5.4H2V20a2 2 0 0 0 2 2h3.8v-1.5a2.7 2.7 0 0 1 5.4 0V22H17a2 2 0 0 0 2-2v-4h1.5a2.5 2.5 0 0 0 0-5z", "#f97316"],
            [/^soundtrack/i, "M9 3v11.3A3.5 3.5 0 1 0 11 17.5V8.2l8-1.8v5.9A3.5 3.5 0 1 0 21 15.5V2L9 3z", "#1db954"],
            [/^awards/i, "M7 3h10v2h3v3a4 4 0 0 1-4 4h-.3A5 5 0 0 1 13 14.9V18h3v3H8v-3h3v-3.1A5 5 0 0 1 8.3 12H8a4 4 0 0 1-4-4V5h3V3zm0 4H6v1a2 2 0 0 0 1 1.7V7zm10 0v2.7A2 2 0 0 0 18 8V7h-1z", "#f5c542"],
        ];
        const tabLeaf = (tab) => [...tab.querySelectorAll("*")].filter((e) => !e.children.length && (e.textContent || "").trim()).pop();
        function decorateTabs(links) {
            for (const tab of links.children) {
                if (!/LinkInner/.test(tab.className) || tab.querySelector(".gr-tabic")) continue;
                const leaf = tabLeaf(tab);
                const hit = leaf && TAB_ICONS.find(([re]) => re.test(leaf.textContent.trim()));
                if (hit) leaf.insertAdjacentHTML("beforebegin", TAB_SVG(hit[1], hit[2]));
            }
        }
        function linkTab(doc, links, appid, kind, label, place) {
            const cls = "gr-tab-" + kind;
            let tab = links.querySelector("." + cls);
            if (tab && tab.dataset.appid === String(appid)) return tab;
            tab?.remove();
            const sample = [...links.children].find((c) => /LinkInner/.test(c.className) && !/gr-/.test(c.className));
            if (!sample) return null;
            tab = sample.cloneNode(true);
            tab.querySelectorAll(".gr-tabic").forEach((x) => x.remove());
            tab.classList.add(cls);
            tab.dataset.appid = String(appid);
            const leaf = tabLeaf(tab) || tab;
            leaf.textContent = label;
            tab.addEventListener("click", (e) => { e.stopPropagation(); e.preventDefault(); openLinkMenu(doc, tab, appid, kind); }, true);
            place(tab);
            return tab;
        }
        function ensureLinkTabs(doc, appid) {
            const links = [...doc.querySelectorAll('[class*="Links"]')].find((e) => [...e.children].some((c) => /LinkInner/.test(c.className)) && /support/i.test(e.textContent || ""));
            if (!links) return;
            // Steam's default theme places each tab at fixed coordinates: let the row flow instead, so added tabs line up
            const first = [...links.children].find((c) => /LinkInner/.test(c.className) && !/gr-/.test(c.className));
            if (first && getComputedStyle(first).position === "absolute") links.classList.add("gr-flexrow");
            const byText = (re) => [...links.children].find((c) => /LinkInner/.test(c.className) && re.test((tabLeaf(c)?.textContent || "").trim()));
            if (FEAT.modsButton) linkTab(doc, links, appid, "mods", "Mods", (t) => {
                const anchor = byText(/^workshop/i) || byText(/^guides/i) || byText(/^discussions/i);
                if (anchor) anchor.insertAdjacentElement("afterend", t); else links.appendChild(t);
            }); else links.querySelector(".gr-tab-mods")?.remove();
            if (FEAT.musicButton) linkTab(doc, links, appid, "music", "Soundtrack", (t) => {
                const aw = links.querySelector(".gr-awtab");
                if (aw) aw.insertAdjacentElement("beforebegin", t); else links.appendChild(t);
            }); else links.querySelector(".gr-tab-music")?.remove();
            decorateTabs(links);
        }
        // name used for web searches: drop edition words that don't change the game ("— Remastered", "Enhanced", "GOTY"…)
        // but keep ones that do (Royal, Golden, Remake…)
        function searchName(n) {
            return String(n || "").replace(/[™®©]/g, "").replace(/\s*\((?!\d{4}\))[^)]*\)\s*$/, "")
                .replace(/\s*[-–—:]?\s*\b(?:the complete edition|complete edition|game of the year edition|goty edition|goty|definitive edition|enhanced edition|enhanced|remastered|director'?s cut|anniversary edition|deluxe edition|ultimate edition|gold edition|special edition|legacy)\b\s*$/i, "")
                .replace(/[\s:\-–—]+$/, "").trim() || String(n || "").trim();
        }
        // ---------- hide toggles ----------
        function applyHides(doc) {
            if (!doc?.body) return;
            // wallet: any small text that is exactly your balance
            const bal = (() => { try { return String(App.m_CurrentUser.strAccountBalance || "").trim(); } catch { return ""; } })();
            if (bal) {
                for (const el of doc.querySelectorAll("[data-gr-wallet]")) if (!FEAT.hideWallet) { el.style.visibility = ""; el.removeAttribute("data-gr-wallet"); }
                if (FEAT.hideWallet) {
                    const walk = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
                    for (let n = walk.nextNode(), k = 0; n && k < 5000; n = walk.nextNode(), k++) {
                        const t = (n.nodeValue || "").trim();
                        if (t && t.length < 40 && t.includes(bal) && n.parentElement && !n.parentElement.closest(".gs-page")) {
                            n.parentElement.style.visibility = "hidden"; n.parentElement.setAttribute("data-gr-wallet", "1");
                        }
                    }
                }
            }
            // a library-home section found by its title ("What's New"), or the Activity block on game pages
            const hideByTitle = (re, on, attr, sectionSel) => {
                for (const el of doc.querySelectorAll(`[${attr}]`)) if (!on) { el.style.display = ""; el.removeAttribute(attr); }
                if (!on) return;
                const title = [...doc.querySelectorAll("div,span,h2,h3")].find((e) => !e.children.length && re.test((e.textContent || "").trim()));
                if (!title) return;
                if (sectionSel) {   // a known section wrapper: hide exactly that, never more
                    const sec = title.closest(sectionSel);
                    if (sec) { sec.style.display = "none"; sec.setAttribute(attr, "1"); }
                    return;
                }
                // climb to the block that holds this section (stop before the page's main column)
                let el = title;
                for (let i = 0; i < 8 && el.parentElement; i++) {
                    const p = el.parentElement;
                    if (p.children.length > 2 && el.getBoundingClientRect().height > 60) break;
                    el = p;
                }
                if (el.getBoundingClientRect().height < 1600) { el.style.display = "none"; el.setAttribute(attr, "1"); }
            };
            hideByTitle(/^what'?s new$/i, FEAT.hideWhatsNew, "data-gr-hidenew", '[class~="UpdatesContainer"]');
            hideByTitle(/^activity$/i, FEAT.hideFriendsActivity && !!currentAppId(), "data-gr-hideact", '[class~="AppDetailsSection"]');
        }
        let awardsOpen = null;
        const ACH_IMG = /\/apps\/(\d+)\/[0-9a-f]{40}\.(jpg|png)/i;
        // where an achievement click takes you (picker next to "Compare to friends…")
        const ACH_SOURCES = [["youtube", "▶ YouTube"], ["steam", "Steam Guides"], ["tsa", "TrueSteamAchievements"]];
        const achSource = () => { try { const v = localStorage.getItem("game-ratings:ach-source"); return ACH_SOURCES.some((x) => x[0] === v) ? v : "youtube"; } catch { return "youtube"; } };
        function achGuideUrl(game, ach, appid) {
            const src = achSource();
            if (src === "steam") return `https://steamcommunity.com/app/${appid}/guides/?searchText=${encodeURIComponent(ach)}&browsefilter=trend&requiredtags%5B%5D=-1`;
            if (src === "tsa") return "https://duckduckgo.com/?q=" + encodeURIComponent(`\\ site:truesteamachievements.com ${game} "${ach}" achievement`);
            return "https://www.youtube.com/results?search_query=" + encodeURIComponent(`${game} ${ach} achievement`);
        }
        // the icon itself, or a row/card that holds exactly one achievement icon (also hidden ones once Steam reveals them)
        function achImgFrom(t) {
            if (t?.tagName === "IMG" && t.alt && ACH_IMG.test(t.src)) return t;
            if (t?.closest?.(".gr-achsrc, button, select, input, a")) return null;
            if (/reveal|click to view/i.test(t?.textContent || "") && (t?.textContent || "").length < 60) return null;   // Steam's own reveal buttons
            let el = t;
            for (let i = 0; i < 6 && el && el !== el.ownerDocument.body; i++, el = el.parentElement) {
                const imgs = [...el.querySelectorAll("img[alt]")].filter((x) => x.alt && ACH_IMG.test(x.src));
                if (imgs.length === 1) return el.getBoundingClientRect().height < 140 ? imgs[0] : null;
                if (imgs.length > 1) return null;
            }
            return null;
        }
        function installAchGuides(doc) {
            if (doc.__grAch) return;
            doc.__grAch = true;
            doc.addEventListener("click", (e) => {
                if (!FEAT.achGuides) return;
                const im = achImgFrom(e.target);
                if (!im) return;
                e.stopPropagation(); e.preventDefault();
                const id = Number(ACH_IMG.exec(im.src)[1]);
                const game = searchName(appStore.GetAppOverviewByAppID(id)?.display_name || "");
                const url = achGuideUrl(game, im.alt, id);
                window.__grAchLast = url;
                openLink(url);
            }, true);
            doc.addEventListener("mouseover", (e) => {
                if (!FEAT.achGuides) return;
                const im = achImgFrom(e.target);
                if (im && !im.dataset.grAch) { im.dataset.grAch = "1"; im.title = `${im.alt} — click for a guide`; im.style.cursor = "help"; }
            }, true);
        }
        function ensureAchSourcePicker(doc) {
            if (!FEAT.achGuides) { doc.querySelector(".gr-achsrc")?.remove(); return; }
            if (doc.querySelector(".gr-achsrc")?.isConnected) return;
            const cmp = [...doc.querySelectorAll("div")].filter((e) => /^compare to friends/i.test((e.textContent || "").trim()) && e.getBoundingClientRect().width > 0)
                .sort((a, b) => a.childElementCount - b.childElementCount || a.textContent.length - b.textContent.length)[0];
            if (!cmp) return;
            let box = cmp;   // the picker's own block inside the row (the row holds the friends text and the picker)
            while (box.parentElement && box.parentElement.children.length < 2) box = box.parentElement;
            const wrap = doc.createElement("div");
            wrap.className = "gr-achsrc";
            wrap.innerHTML = `<span>Guides:</span><select>${ACH_SOURCES.map(([k, l]) => `<option value="${k}"${achSource() === k ? " selected" : ""}>${l}</option>`).join("")}</select>`;
            const sel = wrap.querySelector("select");
            sel.addEventListener("change", () => { try { localStorage.setItem("game-ratings:ach-source", sel.value); } catch { } });
            ["click", "mousedown"].forEach((ev) => wrap.addEventListener(ev, (e) => e.stopPropagation()));
            box.insertAdjacentElement("beforebegin", wrap);
        }
        function toggleAwards(doc, appid, forceOpen) {
            const p = doc.querySelector(".gr-awards");
            const open = forceOpen || awardsOpen !== appid;
            awardsOpen = open ? appid : null;
            if (p) p.style.display = open ? "" : "none";
            doc.querySelector(".gr-awtab")?.classList.toggle("gr-awtab-on", open);
            if (open && p) setTimeout(() => p.scrollIntoView({ behavior: "smooth", block: "start" }), 30);
        }

        function show(doc, top, appid, d) {
            const old = top.querySelector(".gr-badges");
            const el = buildBadges(doc, appid, d);
            if (!el) return;
            addAwardPill(doc, el, appid);
            if (old && old.dataset.appid === String(appid) && old.innerHTML === el.innerHTML) return;
            if (getComputedStyle(top).position === "static") top.style.position = "relative";
            el.style.opacity = "0";          // stay invisible until it sits under the logo
            el.__grBorn = old?.__grBorn || Date.now();
            if (old) old.remove();
            top.appendChild(el);
            placeUnderLogo(top, el);
        }

        // ---------- non-Steam games: find them by name ----------
        const findGame = __wrapped_callable__("find_game");
        const SC_KEY = "game-ratings:shortcuts:v3";
        const norm = (x) => String(x || "").toLowerCase().replace(/[^a-z0-9]/g, "");
        const stripHtml = (h) => { const t = document.createElement("div"); t.innerHTML = String(h || "").replace(/<br\s*\/?>/gi, "\n"); return (t.textContent || "").trim(); };
        // emulator shortcut -> the console it plays (emulator names anywhere in the name, console words only as the whole name)
        const CONSOLES = [
            ["pcsx2", "ps2|playstation ?2", { name: "PlayStation 2", wiki: "PlayStation_2", maker: "Sony", released: "4 March 2000", gen: "Sixth generation", type: "Home console", sold: "~160 million (best-selling console ever)" }],
            ["rpcs3", "ps3|playstation ?3", { name: "PlayStation 3", wiki: "PlayStation_3", maker: "Sony", released: "11 November 2006", gen: "Seventh generation", type: "Home console", sold: "~87 million" }],
            ["shadps4", "ps4|playstation ?4", { name: "PlayStation 4", wiki: "PlayStation_4", maker: "Sony", released: "15 November 2013", gen: "Eighth generation", type: "Home console", sold: "~117 million" }],
            ["duckstation|epsxe|pcsx-?r", "ps1|psx|playstation ?1?", { name: "PlayStation", wiki: "PlayStation_(console)", maker: "Sony", released: "3 December 1994", gen: "Fifth generation", type: "Home console", sold: "~102 million" }],
            ["ppsspp", "psp", { name: "PlayStation Portable", wiki: "PlayStation_Portable", maker: "Sony", released: "12 December 2004", gen: "Seventh generation", type: "Handheld", sold: "~80 million" }],
            ["vita3k", "ps ?vita|vita", { name: "PlayStation Vita", wiki: "PlayStation_Vita", maker: "Sony", released: "17 December 2011", gen: "Eighth generation", type: "Handheld", sold: "~15 million" }],
            ["sudachi|yuzu|ryujinx|suyu|citron", "switch|nintendo switch", { name: "Nintendo Switch", wiki: "Nintendo_Switch", maker: "Nintendo", released: "3 March 2017", gen: "Eighth generation", type: "Hybrid console", sold: "~150 million" }],
            ["cemu", "wii ?u", { name: "Wii U", wiki: "Wii_U", maker: "Nintendo", released: "18 November 2012", gen: "Eighth generation", type: "Home console", sold: "~13.6 million" }],
            ["dolphin", "gamecube|gc", { name: "GameCube", wiki: "GameCube", maker: "Nintendo", released: "14 September 2001", gen: "Sixth generation", type: "Home console", sold: "~21.7 million" }],
            ["citra|azahar|lime3ds", "3ds", { name: "Nintendo 3DS", wiki: "Nintendo_3DS", maker: "Nintendo", released: "26 February 2011", gen: "Eighth generation", type: "Handheld", sold: "~76 million" }],
            ["melonds|desmume", "nds|ds", { name: "Nintendo DS", wiki: "Nintendo_DS", maker: "Nintendo", released: "21 November 2004", gen: "Seventh generation", type: "Handheld", sold: "~154 million" }],
            ["xenia", "xbox ?360", { name: "Xbox 360", wiki: "Xbox_360", maker: "Microsoft", released: "22 November 2005", gen: "Seventh generation", type: "Home console", sold: "~84 million" }],
            ["xemu|cxbx", "xbox", { name: "Xbox", wiki: "Xbox_(console)", maker: "Microsoft", released: "15 November 2001", gen: "Sixth generation", type: "Home console", sold: "~24 million" }],
        ];
        function consoleFor(name) {
            const t = String(name || "").toLowerCase();
            const bare = t.replace(/\(.*?\)|emulator|emu/g, "").replace(/^[\s\-_]+|[\s\-_]+$/g, "");
            for (const [emu, words, c] of CONSOLES) if (new RegExp(emu).test(t) || new RegExp(`^(?:${words})$`).test(bare)) return c;
            return null;
        }
        async function consoleAbout(c) {
            const a = { title: "About this console", source: "Wikipedia", url: `https://en.wikipedia.org/wiki/${c.wiki}`, desc: "", shots: [],
                meta: [["Console", `${c.maker} ${c.name}`], ["Released", c.released], ["Type", c.type], ["Generation", c.gen], ["Units sold", c.sold]] };
            try {
                const r = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(c.wiki)}`);
                const j = await r.json();
                a.desc = j.extract || "";
                const img = j.originalimage?.source || j.thumbnail?.source;
                if (img) a.shots = [img];
            } catch (e) { console.warn(LOG, "console info", e); }
            return a;
        }
        async function shortcutInfo(appid) {
            let all = {}; try { all = JSON.parse(localStorage.getItem(SC_KEY) || "{}"); } catch { }
            const name = appStore?.GetAppOverviewByAppID?.(appid)?.display_name || "";
            const con = consoleFor(name);
            if (con) {
                if (all[appid] && all[appid].name === name && all[appid].console && all[appid].about?.desc) return all[appid];
                const info = { name, console: con.name, steam: null, igdb: null, about: await consoleAbout(con) };
                all[appid] = info;
                try { localStorage.setItem(SC_KEY, JSON.stringify(all)); } catch { }
                return info;
            }
            if (all[appid] && all[appid].name === name) return all[appid];
            const info = { name, steam: null, igdb: null, about: null };
            try {
                const raw = unquote(await findGame({ a_name: name }));
                const j = typeof raw === "string" ? JSON.parse(raw) : raw;
                if (j?.steam) {
                    info.steam = j.steam;
                    const dd = j.details?.[j.steam]?.data;
                    if (dd) info.about = {
                        source: "Steam", url: `https://store.steampowered.com/app/${j.steam}/`,
                        desc: stripHtml(dd.short_description),
                        release: dd.release_date?.date || "",
                        developer: (dd.developers || []).join(", "),
                        publisher: (dd.publishers || []).join(", "),
                        genres: (dd.genres || []).map((g) => g.description),
                        shots: (dd.screenshots || []).slice(0, 4).map((x) => x.path_thumbnail),
                        trailer: (dd.movies && dd.movies[0]) ? {
                            thumb: dd.movies[0].thumbnail,
                            url: dd.movies[0].mp4?.max || dd.movies[0].webm?.max || `https://store.steampowered.com/app/${j.steam}/`
                        } : null
                    };
                } else {
                    const list = Array.isArray(j?.igdb) ? j.igdb : [];
                    const clean = norm(name.replace(/\(.*?\)/g, ""));
                    const g = list.find((x) => norm(x.name) === clean) || list[0];
                    if (g) {
                        info.igdb = {
                            critics: g.aggregated_rating && g.aggregated_rating_count ? { score: Math.round(g.aggregated_rating), n: g.aggregated_rating_count } : null,
                            players: g.rating && (g.rating_count || 0) >= 5 ? { score: Math.round(g.rating), n: g.rating_count } : null,
                            url: g.slug ? "https://www.igdb.com/games/" + g.slug : null
                        };
                        const comp = g.involved_companies || [];
                        info.about = {
                            source: "IGDB", url: info.igdb.url,
                            desc: g.summary || "",
                            release: g.first_release_date ? new Date(g.first_release_date * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "",
                            developer: comp.filter((c) => c.developer).map((c) => c.company?.name).filter(Boolean).join(", "),
                            publisher: comp.filter((c) => c.publisher).map((c) => c.company?.name).filter(Boolean).join(", "),
                            genres: (g.genres || []).map((x) => x.name),
                            platforms: (g.platforms || []).map((x) => x.abbreviation).filter(Boolean),
                            shots: (g.screenshots || []).slice(0, 4).map((x) => `https://images.igdb.com/igdb/image/upload/t_screenshot_med/${x.image_id}.jpg`),
                            trailer: (g.videos && g.videos[0]?.video_id) ? {
                                thumb: `https://img.youtube.com/vi/${g.videos[0].video_id}/hqdefault.jpg`,
                                url: `https://www.youtube.com/watch?v=${g.videos[0].video_id}`
                            } : null
                        };
                    }
                }
            } catch (e) { console.error(LOG, "shortcut lookup", e); }
            all[appid] = info;
            try { localStorage.setItem(SC_KEY, JSON.stringify(all)); } catch { }
            return info;
        }

        // Steam's own "information unavailable" box for non-Steam games: hide it and put our panel there.
        function findUnavailableBox(doc) {
            const hits = [...doc.querySelectorAll("div")].filter((e) => e.childElementCount <= 2 && /non-Steam game or mod/i.test(e.textContent || ""));
            if (!hits.length) return null;
            let el = hits.sort((x, y) => (x.textContent.length - y.textContent.length))[0];
            while (el.parentElement && (el.parentElement.textContent || "").trim() === (el.textContent || "").trim()) el = el.parentElement;
            return el;
        }

        function buildAbout(doc, appid, a) {
            const box = doc.createElement("div");
            box.className = "gr-about";
            box.dataset.appid = String(appid);
            const h = doc.createElement("div"); h.className = "gr-about-h"; h.textContent = a.title || "About this game"; box.appendChild(h);
            if (a.desc) { const p = doc.createElement("div"); p.className = "gr-about-desc"; p.textContent = a.desc; box.appendChild(p); }
            const meta = (a.meta || [["Release date", a.release], ["Developer", a.developer], ["Publisher", a.publisher],
                ["Genres", (a.genres || []).join(", ")], ["Platforms", (a.platforms || []).join(", ")]]).filter((x) => x[1]);
            if (meta.length) {
                const m = doc.createElement("div"); m.className = "gr-about-meta";
                for (const [k, v] of meta) {
                    const row = doc.createElement("div");
                    const kk = doc.createElement("span"); kk.className = "k"; kk.textContent = k;
                    const vv = doc.createElement("span"); vv.className = "v"; vv.textContent = v;
                    row.append(kk, vv); m.appendChild(row);
                }
                box.appendChild(m);
            }
            if ((a.shots && a.shots.length) || (a.trailer && FEAT.trailers)) {
                const g = doc.createElement("div"); g.className = "gr-about-shots";
                if (a.trailer && FEAT.trailers) {
                    const t = doc.createElement("div"); t.className = "gr-trailer"; t.title = "Watch the trailer";
                    const im = doc.createElement("img"); im.src = a.trailer.thumb; im.alt = "";
                    const play = doc.createElement("div"); play.className = "gr-play"; play.textContent = "▶";
                    t.append(im, play);
                    t.addEventListener("click", () => openLink(a.trailer.url));
                    g.appendChild(t);
                }
                for (const src of (a.shots || []).slice(0, a.trailer && FEAT.trailers ? 3 : 4)) { const im = doc.createElement("img"); im.src = src; im.loading = "lazy"; im.alt = ""; g.appendChild(im); }
                box.appendChild(g);
            }
            const f = doc.createElement("div"); f.className = "gr-about-src";
            f.textContent = `Info from ${a.source}`;
            if (a.url) { f.textContent += " — open page"; f.style.cursor = "pointer"; f.addEventListener("click", () => openLink(a.url)); }
            box.appendChild(f);
            return box;
        }

        function placeAbout(doc, appid, a) {
            if (!a || (!a.desc && !(a.shots && a.shots.length))) return;
            const cur = doc.querySelector(".gr-about");
            if (cur && cur.dataset.appid === String(appid) && cur.isConnected) return;
            if (cur) cur.remove();
            const target = findUnavailableBox(doc);
            if (!target || !target.parentElement) return;
            target.style.display = "none";
            target.parentElement.insertBefore(buildAbout(doc, appid, a), target.nextSibling);
        }

        async function renderShortcut(doc, top, appid) {
            const info = await shortcutInfo(appid);
            if (currentAppId() !== appid) return;
            let d = {};
            if (info.steam) {
                const c = readCache()[info.steam];
                if (c) {
                    d = { ...c.d, steamAppId: info.steam };
                    if (Date.now() - c.t >= TTL) loadRatings(info.steam).then((f) => { if (f && currentAppId() === appid) { const t2 = doc.querySelector(".gr-badges"); t2?.remove(); show(doc, top, appid, { ...f, steamAppId: info.steam }); } }).catch(() => { });
                } else d = { ...(await loadRatings(info.steam) || {}), steamAppId: info.steam };
            }
            else if (info.igdb) d = { igdbCritics: info.igdb.critics, igdbPlayers: info.igdb.players, igdbUrl: info.igdb.url };
            if (currentAppId() !== appid) return;
            show(doc, top, appid, d);
            placeAbout(doc, appid, info.about);
            const cur = top.querySelector(".gr-badges");
            if (cur) cur.dataset.full = "1";
            else if (!info.about) shortcutsWithNothing.add(appid);
        }
        const shortcutsWithNothing = new Set();
        const shortcutAbout = (doc, appid) => {
            try { const all = JSON.parse(localStorage.getItem(SC_KEY) || "{}"); if (all[appid] && all[appid].about) placeAbout(doc, appid, all[appid].about); } catch { }
        };

        async function render(popup, appid) {
            const doc = popup.m_popup.document;
            ensureStyle(doc);
            const modTop = M.findModule((e) => e.TopCapsule);
            if (!modTop) return;
            const top = await findEl(`div.${modTop.TopCapsule}`, doc);
            if (!top) return;
            const existing = top.querySelector(".gr-badges");
            if (existing && existing.dataset.appid === String(appid) && existing.dataset.full === "1") return;
            if (appid > 0x7fffffff) { await renderShortcut(doc, top, appid); return; }
            const full = readCache()[appid];
            if (full) {
                // show what we have immediately (even if old), refresh quietly when it is stale
                show(doc, top, appid, full.d);
                if (Date.now() - full.t >= TTL) {
                    const fresh = await loadRatings(appid);
                    if (currentAppId() === appid && fresh) show(doc, top, appid, fresh);
                }
            } else {
                // nothing saved yet: Metacritic from Steam's local data shows instantly
                const local = localMeta(appid);
                if (local) show(doc, top, appid, local);
                // 1) Steam rating first, 2) then Metacritic + IGDB when they arrive
                const q = await quickSteam(appid);
                if (currentAppId() !== appid) return;
                show(doc, top, appid, { ...local, ...q });
                const d = await loadRatings(appid);
                if (currentAppId() !== appid || !d) return;
                show(doc, top, appid, { ...q, ...d });
            }
            const cur = top.querySelector(".gr-badges");
            if (cur) cur.dataset.full = "1";
        }

        // Put the badges right under the game logo (custom or Steam's own), like a title line.
        function findLogo(top) {
            const imgs = [...top.querySelectorAll("img")].filter((i) => i.offsetWidth > 0);
            return imgs.find((i) => /logo/i.test(i.src) || /logo/i.test(i.className)) || null;
        }
        function placeUnderLogo(top, el) {
            const logo = findLogo(top);
            const tr = top.getBoundingClientRect();
            if (!logo || !logo.complete || !logo.naturalWidth) {
                // No logo yet: wait (the 500 ms tick retries). Games that truly have no logo
                // get a fixed bottom-left spot after 3 s so they still show their rating.
                if (Date.now() - (el.__grBorn || 0) > 3000) {
                    el.style.top = ""; el.style.bottom = "24px"; el.style.left = "3%";
                    el.style.opacity = "1";
                }
                return;
            }
            const lr = logo.getBoundingClientRect();
            // the logo image box can be wider than the drawn logo (object-fit: contain), so measure the drawn area
            let drawnLeft = lr.left, drawnBottom = lr.bottom, drawnW = lr.width;
            if (logo.naturalWidth && logo.naturalHeight) {
                const scale = Math.min(lr.width / logo.naturalWidth, lr.height / logo.naturalHeight);
                const w = logo.naturalWidth * scale, h = logo.naturalHeight * scale;
                const pos = getComputedStyle(logo).objectPosition || "50% 50%";
                const [px, py] = pos.split(" ").map((v) => v.endsWith("%") ? parseFloat(v) / 100 : 0.5);
                drawnLeft = lr.left + (lr.width - w) * px;
                drawnBottom = lr.top + (lr.height - h) * py + h;
                drawnW = w;
            }
            const logoLeft = drawnLeft - tr.left;
            if (logoLeft + drawnW / 2 > tr.width * 0.42) {
                // logo sits in the middle/right: use one fixed spot bottom-left instead of chasing it
                el.style.top = ""; el.style.bottom = "26px"; el.style.left = "24px";
            } else {
                const topPx = Math.min(drawnBottom - tr.top + 14, tr.height - el.offsetHeight - 12);
                el.style.bottom = "";
                el.style.top = Math.max(8, topPx) + "px";
                el.style.left = "24px";
            }
            el.style.opacity = "1";
        }

        const BPM = "SP BPM_uid0", DESK = "SP Desktop_uid0";
        function inBigPicture() { try { return SteamUIStore?.MainInstanceUIMode === 4; } catch { return false; } }
        // the page path of whichever UI is in use (Big Picture keeps its own history)
        function uiPath() {
            try {
                if (inBigPicture()) {
                    const w = SteamUIStore.GetFocusedWindowInstance?.();
                    const pth = w?.m_history?.location?.pathname;
                    if (pth) return pth;
                }
                return MainWindowBrowserManager?.m_lastLocation?.pathname || "";
            } catch { return ""; }
        }
        // the popup (window) of whichever UI is in use
        function uiPopup() { try { return g_PopupManager.GetExistingPopup(inBigPicture() ? BPM : DESK); } catch { return null; } }
        function currentAppId() {
            const m = /^\/(?:routes\/)?library\/app\/(\d+)/.exec(uiPath());
            return m ? Number(m[1]) : null;
        }

        // ---------- size on disk under library covers ----------
        function formatBytes(n) {
            const GB = 1024 ** 3, MB = 1024 ** 2;
            if (n >= GB) return (n / GB).toFixed(n >= 100 * GB ? 0 : 1) + " GB";
            if (n >= MB) return Math.round(n / MB) + " MB";
            return "< 1 MB";
        }

        function appFromElement(el) {
            const key = Object.keys(el).find((k) => k.startsWith("__reactFiber$") || k.startsWith("__reactInternalInstance$"));
            let f = key ? el[key] : null;
            for (let i = 0; f && i < 25; i++, f = f.return) {
                const a = f.memoizedProps?.app;
                if (a && typeof a.appid === "number") return a;
            }
            return null;
        }

        // ---------- Steam rating on library covers ----------
        const COVER_KEY = "game-ratings:covers:v1";
        const COVER_TTL = 7 * 24 * 60 * 60 * 1000;
        let coverCache = null;
        function coverRead() { if (!coverCache) { try { coverCache = JSON.parse(localStorage.getItem(COVER_KEY) || "{}"); } catch { coverCache = {}; } } return coverCache; }
        let coverSaveTimer = null;
        function coverSave() { clearTimeout(coverSaveTimer); coverSaveTimer = setTimeout(() => { try { localStorage.setItem(COVER_KEY, JSON.stringify(coverCache)); } catch { } }, 4000); }
        const coverQueue = [], coverQueued = new Set();
        let coverActive = 0, rerunCovers = null;
        function pumpCovers() {
            const path = uiPath().replace(/^\/routes/, "");
            if (currentAppId() || !path.startsWith("/library")) { setTimeout(pumpCovers, 2000); return; }   // game page first; nothing in store
            while (coverActive < 1 && coverQueue.length) {
                const id = coverQueue.shift();
                coverActive++;
                (async () => {
                    let p = null;
                    try {
                        const raw = unquote(await getSteamScore({ a_appid: id }));
                        const j = typeof raw === "string" ? JSON.parse(raw) : raw;
                        let up = 0, dn = 0;
                        for (const r of j?.results?.rollups || []) { up += r.recommendations_up || 0; dn += r.recommendations_down || 0; }
                        if (up + dn >= 10) p = Math.round(100 * up / (up + dn));
                        coverRead()[id] = { t: Date.now(), p, up, dn };
                    } catch { }
                    if (!coverRead()[id] || coverRead()[id].t < Date.now() - 5000) coverRead()[id] = { t: Date.now(), p };
                    coverSave();
                })().finally(() => { coverActive--; coverQueued.delete(id); coverVer++; if (rerunCovers) rerunCovers(); pumpCovers(); });
            }
        }
        function coverScore(appid) {
            const hit = coverRead()[appid];
            if (hit && Date.now() - hit.t < COVER_TTL) return hit;
            if (!coverQueued.has(appid)) { coverQueued.add(appid); coverQueue.push(appid); pumpCovers(); }
            return null;
        }
        function decorateScore(doc, box, app) {
            if (!FEAT.coverRatings) { const e = box.querySelector(":scope > .gr-cover"); if (e) e.remove(); return; }
            const existing = box.querySelector(":scope > .gr-cover");
            if (!app || app.appid > 0x7fffffff) { if (existing) existing.remove(); return; } // skip non-Steam shortcuts
            const sc = coverScore(app.appid);
            if (!sc || sc.p == null) { if (existing) existing.remove(); return; }
            if (existing && existing.dataset.appid === String(app.appid)) return;
            if (existing) existing.remove();
            const tag = doc.createElement("div");
            tag.className = "gr-cover";
            tag.dataset.appid = String(app.appid);
            tag.title = `Steam reviews: ${sc.p}% positive`;
            tag.innerHTML = `${ICON.steam}<span>${sc.p}%</span>`;
            makeRel(box);
            box.appendChild(tag);
        }

        // ---------- estimated size for games that are not installed ----------
        const getSizeEstimate = __wrapped_callable__("get_size_estimate");
        const EST_KEY = "game-ratings:sizes:v1";
        let estCache = null;
        function estRead() { if (!estCache) { try { estCache = JSON.parse(localStorage.getItem(EST_KEY) || "{}"); } catch { estCache = {}; } } return estCache; }
        let estSaveTimer = null;
        function estSave() { clearTimeout(estSaveTimer); estSaveTimer = setTimeout(() => { try { localStorage.setItem(EST_KEY, JSON.stringify(estCache)); } catch { } }, 1000); }
        const estQueue = [], estQueued = new Set();
        let estBusy = false, rerunEst = null;
        function pumpEst() {
            if (estBusy || !estQueue.length) return;
            let path = uiPath().replace(/^\/routes/, "");
            if (currentAppId() || !path.startsWith("/library")) { setTimeout(pumpEst, 2500); return; }
            const id = estQueue.shift();
            estBusy = true;
            (async () => {
                let v = "";
                try { v = unquote(await getSizeEstimate({ a_appid: id })) || ""; } catch { }
                estRead()[id] = v;   // "" = store lists no size; remembered so we never ask again
                estSave();
            })().finally(() => { estBusy = false; estQueued.delete(id); coverVer++; if (rerunEst) rerunEst(); setTimeout(pumpEst, 400); });
        }
        function sizeEstimate(appid) {
            const c = estRead();
            if (appid in c) return c[appid];
            if (!estQueued.has(appid)) { estQueued.add(appid); estQueue.push(appid); pumpEst(); }
            return null;
        }

        const relBoxes = new WeakSet();
        function makeRel(box) { if (relBoxes.has(box)) return; relBoxes.add(box); if (getComputedStyle(box).position === "static") box.style.position = "relative"; }
        const boxSig = new WeakMap();
        let coverVer = 0;   // bumped when new scores / sizes arrive or settings change
        const sigOf = (box, holder, app) => (app ? app.appid + ":" + (app.installed ? 1 : 0) + ":" + (app.size_on_disk || 0) : "-") + "|" + coverVer + "|" + box.childElementCount + "|" + holder.childElementCount;
        function decorateCovers(doc, mod) {
            const boxes = doc.querySelectorAll(`.${mod.LibraryItemBox}`);
            for (const box of boxes) {
                const holder = box.parentElement;
                if (!holder) continue;
                const app = appFromElement(box);
                if (boxSig.get(box) === sigOf(box, holder, app)) continue;   // nothing changed for this cover
                try { decorateBox(doc, mod, box, holder, app); } catch (e) { }
                boxSig.set(box, sigOf(box, holder, app));
            }
        }
        function decorateBox(doc, mod, box, holder, app) {
            try { decorateScore(doc, box, app); } catch (e) { }
            try { decorateAchievements(doc, box, app); } catch (e) { }
            const existing = holder.querySelector(":scope > .gr-size");
            if (!app) { if (existing) existing.remove(); return; }
            // Steam already shows the size itself when sorting by size: don't duplicate it.
            const steamTag = [...holder.querySelectorAll(`:scope > .${mod.LibraryItemBoxSubscript}`)].find((e) => !e.classList.contains("gr-size"));
            if (steamTag) { if (existing) existing.remove(); return; }
            let text = null, est = false;
            const pill = box.querySelector(":scope > .gr-estpill");
            if (pill && (app.installed || !FEAT.estSizes)) pill.remove();
            if (app.installed && app.size_on_disk && Number(app.size_on_disk) > 0 && FEAT.coverSizes) {
                text = formatBytes(Number(app.size_on_disk));
                if (pill) pill.remove();
            } else if (!app.installed && app.appid > 0 && app.appid < 0x7fffffff && FEAT.estSizes) {
                // not installed: Steam's own download button sits in the bottom bar, so put the
                // estimate in a small pill at the top-left of the cover instead
                const e = sizeEstimate(app.appid);
                if (existing) existing.remove();
                if (!e) { if (pill) pill.remove(); return; }
                if (pill && pill.dataset.appid === String(app.appid)) return;
                if (pill) pill.remove();
                const t = doc.createElement("div");
                t.className = "gr-estpill";
                t.dataset.appid = String(app.appid);
                t.title = `Not installed — needs about ${e} (from the store's requirements)`;
                t.textContent = "~" + e;
                makeRel(box);
                box.appendChild(t);
                return;
            }
            if (!text) { if (existing) existing.remove(); return; }
            if (existing && existing.dataset.appid === String(app.appid) && existing.textContent === text) return;
            if (existing) existing.remove();
            const tag = doc.createElement("div");
            tag.className = `${mod.LibraryItemBoxSubscript} gr-size` + (est ? " gr-est" : "");
            tag.dataset.appid = String(app.appid);
            tag.title = est ? `Not installed — needs about ${text.slice(1)} (from the store's requirements)` : `Size on disk: ${text}`;
            tag.textContent = text;
            holder.appendChild(tag);

        }

        function startCoverSizes(popup) {
            const doc = popup.m_popup.document;
            ensureStyle(doc);
            const mod = M.findModule((e) => e.LibraryItemBox && e.LibraryItemBoxSubscript);
            if (!mod) { console.warn(LOG, "capsule module not found; size labels disabled"); return; }
            let queued = false, lastScroll = 0;
            doc.addEventListener("scroll", () => { lastScroll = performance.now(); }, { capture: true, passive: true });
            doc.addEventListener("wheel", () => { lastScroll = performance.now(); }, { capture: true, passive: true });
            const run = () => {
                // never touch the DOM while the user is scrolling: wait until the grid settles
                if (performance.now() - lastScroll < 220) { setTimeout(run, 160); return; }
                queued = false;
                let path = uiPath().replace(/^\/routes/, "");
                if (!path.startsWith("/library")) return;   // stay idle in the store / community
                try { decorateCovers(doc, mod); } catch (e) { console.error(LOG, "covers", e); }
                rerunCovers = () => { if (!queued) { queued = true; setTimeout(() => (window.requestIdleCallback || setTimeout)(run, { timeout: 600 }), 300); } };
                rerunEst = rerunCovers;
            };
            const obs = new MutationObserver((muts) => {
                if (queued) return;
                // ignore mutations caused only by our own labels
                if (muts.every((m) => [...m.addedNodes, ...m.removedNodes].every((n) => n.classList?.contains?.("gr-size") || n.classList?.contains?.("gr-cover") || n.classList?.contains?.("gr-estpill") || n.classList?.contains?.("gr-ach")))) return;
                queued = true;
                setTimeout(run, 250);
            });
            obs.observe(doc.body, { subtree: true, childList: true });
            run();
        }

        async function onWindowCreated(popup) {
            if (popup.m_strName !== DESK && popup.m_strName !== BPM) return;
            const isBpm = popup.m_strName === BPM;
            try { startCoverSizes(popup); } catch (e) { console.error(LOG, e); }
            // Steam swaps MainWindowBrowserManager's browser object after login, so event
            // listeners registered at startup get lost. Watch the location instead.
            // Self-healing loop: every 500 ms make sure the current game page has its badges,
            // and that they still sit under the logo (Steam re-renders the header a lot).
            console.log(LOG, "registered");
            let busy = false;
            setTimeout(() => setInterval(prefetchTick, 3000), 20000);   // start 20 s after launch, one game every 3 s
            const nothingToShow = new Set();   // games with no Steam reviews and no Metacritic score
            setInterval(async () => {
                if (busy) return;
                if (isBpm !== inBigPicture()) return;   // the other UI is in use
                let id;
                try { id = currentAppId(); } catch { return; }
                {
                    const dd = popup.m_popup?.document;
                    if (dd) {
                        const inLib = libPath().startsWith("/library");
                        if (!inLib) dd.querySelector(".gs-page")?.remove();
                        if (isBpm) { try { ensureBpmStatsButton(dd); } catch { } try { ensureBpmDice(dd); } catch { } }
                        else if (inLib && Date.now() - (window.__grBtnCheck || 0) > 2000) {
                            window.__grBtnCheck = Date.now();
                            try { ensureStatsButton(dd); } catch { }
                            try { ensureDiceButton(dd); } catch { }
                            try { ensureUpdateButton(dd); } catch { }
                            try { fitHomeRow(dd); } catch { }
                        }
                    }
                }
                { const dd = popup.m_popup?.document; if (dd) { try { ensureStyle(dd); } catch { } try { ensureCinema(dd); } catch (e) { console.warn(LOG, "cinema", e); } dd.documentElement.classList.toggle("gr-home", !!FEAT.tuckHome && !id && !isCinema(dd) && uiPath().replace(/^\/routes/, "") === "/library/home"); updateAutoColour(dd, id).catch(() => { }); if (Date.now() - (dd.__grHideAt || 0) > 1500) { dd.__grHideAt = Date.now(); try { applyHides(dd); } catch { } } } }
                if (!id) { const dd = popup.m_popup?.document; if (dd && !isCinema(dd)) { epicStrip(dd).catch(() => { }); try { ensureMyShelf(dd); } catch (e) { console.warn(LOG, "shelf", e); } } else if (dd) { dd.querySelectorAll(".gr-epic,.gr-myshelf").forEach((x) => x.remove()); } return; }
                { const dd = popup.m_popup?.document; if (dd) { try { ensureSgButton(dd, id); } catch { } } }   // every game page, even with no ratings
                try { if (FEAT.sgButton) snapshotArt(id); } catch { }
                { const dd = popup.m_popup?.document; if (dd) { try { ensureAwards(dd, id); } catch (e) { console.warn(LOG, "awards", e); } try { ensureLinkTabs(dd, id); } catch (e) { console.warn(LOG, "tabs", e); } try { installAchGuides(dd); } catch { } try { if (/\/achievements/.test(uiPath())) ensureAchSourcePicker(dd); } catch { } } }
                {
                    const d0 = popup.m_popup?.document;
                    const isShortcut = id > 0x7fffffff;
                    if (d0 && (!FEAT.heroRatings || (isShortcut && !FEAT.nonSteamInfo))) {
                        d0.querySelectorAll(".gr-badges").forEach((e) => e.remove());
                        if (isShortcut && !FEAT.nonSteamInfo) {
                            d0.querySelectorAll(".gr-about").forEach((e) => e.remove());
                            const hidden = findUnavailableBox(d0); if (hidden) hidden.style.display = "";
                        }
                        return;
                    }
                }
                if (nothingToShow.has(id) || shortcutsWithNothing.has(id)) return;
                const doc = popup.m_popup?.document;
                if (!doc) return;
                const cur = doc.querySelector(".gr-badges");
                if (cur && cur.dataset.appid === String(id) && cur.parentElement) {
                    placeUnderLogo(cur.parentElement, cur);
                    if (id > 0x7fffffff) shortcutAbout(doc, id);
                    refreshMine(doc, id);
                    try { ensureSgButton(doc, id); } catch { }
                    return;
                }
                if (cur) cur.remove();
                busy = true;
                try {
                    await render(popup, id);
                    const c = readCache()[id];
                    if (c && !c.d?.steam && !c.d?.metacritic && typeof c.d?.steamdb !== "number" && !c.d?.igdbCritics && !c.d?.igdbPlayers) nothingToShow.add(id);
                } catch (e) { console.error(LOG, e); }
                finally { busy = false; }
            }, 500);
        }

        const CURRENCY_NAMES = {
            SAR: "Saudi Riyal", AED: "UAE Dirham", OMR: "Omani Rial", KWD: "Kuwaiti Dinar", QAR: "Qatari Riyal", BHD: "Bahraini Dinar",
            EGP: "Egyptian Pound", JOD: "Jordanian Dinar", USD: "US Dollar", EUR: "Euro", GBP: "British Pound", UAH: "Ukrainian Hryvnia",
            TRY: "Turkish Lira", RUB: "Russian Ruble", CNY: "Chinese Yuan", JPY: "Japanese Yen", KRW: "South Korean Won", INR: "Indian Rupee",
            CAD: "Canadian Dollar", AUD: "Australian Dollar", NZD: "New Zealand Dollar", CHF: "Swiss Franc", PLN: "Polish Zloty",
            BRL: "Brazilian Real", MXN: "Mexican Peso", ARS: "Argentine Peso", CLP: "Chilean Peso", COP: "Colombian Peso", PEN: "Peruvian Sol",
            UYU: "Uruguayan Peso", CRC: "Costa Rican Colon", ZAR: "South African Rand", HKD: "Hong Kong Dollar", TWD: "Taiwan Dollar",
            SGD: "Singapore Dollar", MYR: "Malaysian Ringgit", IDR: "Indonesian Rupiah", PHP: "Philippine Peso", THB: "Thai Baht",
            VND: "Vietnamese Dong", ILS: "Israeli Shekel", KZT: "Kazakhstani Tenge", NOK: "Norwegian Krone"
        };
        // currencies Steam stores can be priced in (what "store currency" can be)
        const STORE_CODES = ["UAH", "USD", "EUR", "GBP", "TRY", "RUB", "CNY", "JPY", "KRW", "INR", "CAD", "AUD", "NZD", "CHF", "PLN", "BRL",
            "MXN", "ARS", "CLP", "COP", "PEN", "UYU", "CRC", "ZAR", "HKD", "TWD", "SGD", "MYR", "IDR", "PHP", "THB", "VND", "ILS", "KZT",
            "NOK", "SAR", "AED", "KWD", "QAR"];
        const getCur = __wrapped_callable__("get_currency_settings");
        const setCur = __wrapped_callable__("set_currency_settings");

        const selStyle = { width: "100%", padding: "8px 10px", marginTop: 6, background: "rgba(255,255,255,.06)", color: "#e6ebf0",
            border: "1px solid rgba(255,255,255,.12)", borderRadius: 6, fontSize: 14, fontFamily: "inherit" };
        const label = (t, sub) => React.createElement("div", { style: { marginTop: 18 } },
            React.createElement("div", { style: { fontWeight: 600 } }, t),
            sub ? React.createElement("div", { style: { opacity: .65, fontSize: 12 } }, sub) : null);

        const FEATURE_GROUPS = [
            ["Game page", [
                ["heroRatings", "Ratings under the game logo", "The row of ratings on every game's background"],
                ["srcSteam", "— Steam rating", "e.g. 94% Very Positive"],
                ["srcSteamDB", "— SteamDB rating", "Steam reviews adjusted for how many people reviewed"],
                ["srcMetacritic", "— Metacritic", "Critic score"],
                ["srcIgdbCritics", "— IGDB critics", "Needs your IGDB keys"],
                ["srcIgdbPlayers", "— IGDB players", "Needs your IGDB keys"],
            ]],
            ["Library covers", [
                ["coverRatings", "Steam rating on covers", "Small % in the top-right corner of each cover"],
                ["coverSizes", "Size under installed games", "Real size on disk"],
                ["coverAchievements", "Achievement progress on covers", "🏆 45% — how far you are in each game's achievements"],
                ["estSizes", "Estimated size for games not installed", "“~50 GB” in the top-left corner, from the store's requirements"],
            ]],
            ["Your games", [
                ["statsPage", "Stats page", "A STATS button under HOME in the library with your full gaming stats"],
                ["updateAll", "⬇ Update-all button", "Button next to HOME / STATS with the number of games waiting for an update; click to update them all"],
                ["randomPick", "🎲 Random game button", "Dice button next to HOME / STATS (and in Discover, the LIBRARY menu and Big Picture): picks a game from all your games or only the ones you never played"],
                ["monthRecap", "— This month", "Hours and top games this month (tracking starts the day you install the plugin)"],
                ["libValue", "— Library value", "What your games cost today and how much each hour of play cost you"],
                ["cleanup", "— Free up space", "Installed games you haven't played in 2+ months, biggest first"],
                ["wishSales", "— Wishlist on sale", "Games from your wishlist that are discounted right now"],
                ["rareAlert", "Rare achievement alert", "A special pop-up when you unlock an achievement fewer than 5% of players have"],
                ["autoBackup", "💾 Weekly save backup", "Backs up your game saves with Ludusavi once a week, quietly in the background (needs Ludusavi set in Save backups below)"],
                ["achHunter", "🎯 Achievement hunter (Discover)", "Your games closest to 100% first; click one to see its easiest achievements left"],
                ["modsButton", "🧩 Mods tab on game pages", "A Mods tab next to Workshop: Nexus Mods or GameBanana"],
                ["musicButton", "🎵 Soundtrack tab on game pages", "A Soundtrack tab next to Awards: Spotify, YouTube or YouTube Music"],
                ["mapButton", "🗺 Map button on game pages", "Opens the game's interactive map (MapGenie or the best one found) with every chest, collectible and activity"],
                ["achGuides", "▶ Achievement videos", "Click an achievement icon to see YouTube videos on how to get it"],
                ["awards", "🏆 Awards on game pages", "Awards and nominations (The Game Awards, BAFTA, D.I.C.E., Golden Joystick…) from Wikidata: a badge under the ratings and a list under the Play button"],
                ["tuckHome", "Tuck the game list on Home", "On the library Home the game list hides at the left edge and slides out when you point at it, like in the store"],
                ["myOrder", "⭐ \"My order\" shelf on Home", "Your own row of games in the order you choose: add, drag to reorder, remove"],
                ["hideWallet", "🙈 Hide wallet balance", "Hides your Steam wallet balance (handy when streaming)"],
                ["hideWhatsNew", "🙈 Hide What's New", "Hides the What's New section on the library home"],
                ["hideFriendsActivity", "🙈 Hide game-page activity", "Hides the Activity feed on game pages"],
                ["hideBroadcast", "🙈 Hide live broadcasts", "Hides live-stream videos on store pages"],
                ["sgButton", "SG button on game pages", "Change images with Easy SteamGrid, or reset them to Steam's originals"],
                ["myRating", "My rating & status", "Give games 1–5 stars and a status (Playing, Finished…) at the top-left of the game page"],
            ]],
            ["Non-Steam games", [
                ["nonSteamInfo", "Info for non-Steam games", "Ratings + “About this game” for games added from outside Steam"],
            ]],
            ["Store & extras", [
                ["storeDeals", "Prices in other stores", "On store game pages: GOG, Epic, Humble… and the lowest price ever, in your currency"],
                ["epicFree", "Free Epic games of the week", "A small strip at the top of your library home"],
                ["trailers", "Trailers for non-Steam games", "A trailer in “About this game” (opens in your browser)"],
            ]],
            ["Speed", [
                ["prefetch", "Prepare ratings in the background", "Loads your library's ratings quietly so every page opens instantly"],
            ]],
        ];

        // ---------- "Your stats" (like GOG Galaxy) ----------
        function computeStats() {
            let apps = [];
            try { apps = collectionStore.allGamesCollection?.allApps || []; } catch { }
            const ach = window.appAchievementProgressCache;
            let total = 0, recent = 0, played = 0, perfect = 0, achSum = 0, achN = 0;
            for (const a of apps) {
                const m = a.minutes_playtime_forever || 0;
                total += m; recent += a.minutes_playtime_last_two_weeks || 0;
                if (m > 0) played++;
                try {
                    if (ach?.BGameHasAchievements?.(a.appid)) {
                        const v = ach.GetAchievementProgress(a.appid);
                        if (typeof v === "number" && v > 0) { achSum += v; achN++; if (v >= 100) perfect++; }
                    }
                } catch { }
            }
            const top = apps.filter((a) => (a.minutes_playtime_forever || 0) > 0)
                .sort((x, y) => y.minutes_playtime_forever - x.minutes_playtime_forever).slice(0, 5)
                .map((a) => [a.display_name, Math.round(a.minutes_playtime_forever / 60)]);
            const st = {};
            for (const v of Object.values(MINE)) if (v && v.status) st[v.status] = (st[v.status] || 0) + 1;
            return { owned: apps.length, played, total: Math.round(total / 60), recent: Math.round(recent / 60), top,
                achAvg: achN ? Math.round(achSum / achN) : 0, perfect, st };
        }
        const Stats = () => {
            const [s, setS] = React.useState(null);
            React.useEffect(() => { setS(computeStats()); }, []);
            if (!s) return null;
            const card = (big, small) => React.createElement("div", { style: { padding: "10px 12px", borderRadius: 8, background: "rgba(255,255,255,.05)", minWidth: 110 } },
                React.createElement("div", { style: { fontSize: 22, fontWeight: 800, color: "#fff" } }, big),
                React.createElement("div", { style: { fontSize: 12, opacity: .65 } }, small));
            return React.createElement("div", { style: { marginTop: 22 } },
                React.createElement("div", { style: { fontSize: 13, fontWeight: 700, letterSpacing: 1, textTransform: "uppercase", opacity: .85, marginBottom: 8 } }, "Your stats"),
                React.createElement("div", { style: { display: "flex", flexWrap: "wrap", gap: 8 } },
                    card(s.total.toLocaleString() + " h", "total play time"),
                    card(s.recent + " h", "last 2 weeks"),
                    card(`${s.played} / ${s.owned}`, "games played"),
                    card(s.achAvg + "%", "avg. achievements"),
                    card(s.perfect, "games at 100%"),
                    card((s.st.finished || 0) + (s.st.completed || 0), "finished (your status)")),
                s.top.length ? React.createElement("div", { style: { marginTop: 10 } },
                    React.createElement("div", { style: { fontSize: 12, opacity: .65, marginBottom: 4 } }, "Most played"),
                    s.top.map(([n, h], i) => React.createElement("div", { key: i, style: { display: "flex", justifyContent: "space-between", padding: "3px 0", borderBottom: "1px solid rgba(255,255,255,.06)" } },
                        React.createElement("span", null, `${i + 1}. ${n}`), React.createElement("span", { style: { opacity: .75 } }, h.toLocaleString() + " h")))) : null);
        };

        // an icon in front of every setting
        const FEAT_ICONS = { heroRatings: "⭐", srcSteam: "🎮", srcSteamDB: "📊", srcMetacritic: "📰", srcIgdbCritics: "🧐", srcIgdbPlayers: "👥",
            coverRatings: "👍", coverSizes: "💽", coverAchievements: "🏅", estSizes: "📦", nonSteamInfo: "ℹ️", prefetch: "⚡", trailers: "🎬",
            epicFree: "🎁", storeDeals: "🏷️", myRating: "💖", statsPage: "📈", updateAll: "⬇️", randomPick: "🎲", monthRecap: "🗓️", libValue: "💰",
            cleanup: "🧹", wishSales: "🛒", rareAlert: "💎", autoBackup: "💾", achHunter: "🎯", modsButton: "🧩", musicButton: "🎵", mapButton: "🗺️",
            achGuides: "▶️", awards: "🏆", myOrder: "📌", tuckHome: "↔️", cinemaHome: "🎬", hideWallet: "👛", hideWhatsNew: "🗞️", hideFriendsActivity: "💬", hideBroadcast: "📺", sgButton: "🖼️" };
        const stripIcon = (t) => t.replace(/^(?:\p{Extended_Pictographic}|️|‍)+\s*/u, "");
        const FeatureToggles = () => {
            const [f, setF] = React.useState({ ...FEAT });
            const toggle = async (key, val) => {
                const next = { ...FEAT, [key]: val };
                FEAT = next; setF(next);
                try { await setFeatures({ a_json: JSON.stringify(next) }); } catch { }
                applyFeatures();
            };
            return React.createElement("div", null, FEATURE_GROUPS.map(([group, items]) =>
                React.createElement("div", { key: group, style: { marginTop: 22 } },
                    React.createElement("div", { style: { fontSize: 13, fontWeight: 700, letterSpacing: 1, textTransform: "uppercase", opacity: .85, marginBottom: 6 } }, group),
                    items.map(([key, title, sub]) => {
                        const child = title.startsWith("—");
                        const disabled = child && !f.heroRatings;
                        return React.createElement("label", {
                            key, style: { display: "flex", alignItems: "flex-start", gap: 10, padding: "6px 0", paddingLeft: child ? 22 : 0,
                                cursor: disabled ? "default" : "pointer", opacity: disabled ? .45 : 1 }
                        },
                            React.createElement("input", { type: "checkbox", checked: !!f[key], disabled, style: { marginTop: 8 },
                                onChange: (e) => toggle(key, e.target.checked) }),
                            React.createElement("div", { style: { flex: "none", width: 30, height: 30, borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center",
                                fontSize: 16, background: "rgba(255,255,255,.06)" } }, FEAT_ICONS[key] || "•"),
                            React.createElement("div", null,
                                React.createElement("div", { style: { fontWeight: child ? 500 : 600 } }, stripIcon(child ? title.slice(2) : title)),
                                React.createElement("div", { style: { opacity: .6, fontSize: 12 } }, sub)));
                    }))));
        };

        const Settings = () => {
            const [cfg, setCfg] = React.useState(null);
            const [saved, setSaved] = React.useState("");
            React.useEffect(() => {
                (async () => {
                    try { const raw = unquote(await getCur({})); setCfg(typeof raw === "string" ? JSON.parse(raw) : raw); }
                    catch { setCfg({ from: "AUTO", to: "SAR", enabled: true }); }
                })();
            }, []);
            const save = async (next) => {
                setCfg(next);
                await setCur({ a_from: next.from, b_to: next.to, c_enabled: next.enabled });
                setSaved("Saved — reload the store page to see it");
                setTimeout(() => setSaved(""), 3000);
            };
            const opt = (code) => React.createElement("option", { key: code, value: code }, `${code} — ${CURRENCY_NAMES[code] || code}`);
            const allTargets = Object.keys(CURRENCY_NAMES);
            return React.createElement("div", { style: { padding: "8px 0", lineHeight: 1.6, maxWidth: 560 } },
                React.createElement("div", null, "Ratings under the game logo, ratings and sizes on library covers, full info for non-Steam games, and store prices in your own currency."),
                React.createElement("div", { style: { opacity: .7, fontSize: 13 } }, "Ratings refresh weekly in the background. Data comes from Steam, SteamDB's formula, Metacritic and IGDB."),

                React.createElement(Stats, null),
                React.createElement(ThemeColors, null),
                React.createElement(FeatureToggles, null),
                React.createElement(EmulatorArt, null),
                React.createElement(SaveBackups, null),
                React.createElement("div", { style: { fontSize: 13, fontWeight: 700, letterSpacing: 1, textTransform: "uppercase", marginTop: 26, opacity: .85 } }, "Store prices"),
                !cfg ? React.createElement("div", { style: { opacity: .6, marginTop: 8 } }, "Loading…") : React.createElement(React.Fragment, null,
                    React.createElement("label", { style: { display: "flex", alignItems: "center", gap: 8, marginTop: 10, cursor: "pointer" } },
                        React.createElement("input", { type: "checkbox", checked: !!cfg.enabled, onChange: (e) => save({ ...cfg, enabled: e.target.checked }) }),
                        "Show prices in a second currency"),
                    label("Show prices in", "The currency you think in — shown next to every store price as “≈ …”"),
                    React.createElement("select", { style: selStyle, value: cfg.to, disabled: !cfg.enabled, onChange: (e) => save({ ...cfg, to: e.target.value }) },
                        allTargets.map(opt)),
                    label("My store's currency", "Auto works for any country's store; pick one only if a price isn't recognised"),
                    React.createElement("select", { style: selStyle, value: cfg.from, disabled: !cfg.enabled, onChange: (e) => save({ ...cfg, from: e.target.value }) },
                        [React.createElement("option", { key: "AUTO", value: "AUTO" }, "Auto-detect (recommended)")].concat(STORE_CODES.map(opt))),
                    saved ? React.createElement("div", { style: { color: "#66c0f4", fontSize: 12, marginTop: 8 } }, saved) : null
                ),

                React.createElement(M.DialogButton, {
                    style: { marginTop: 26, width: 220 },
                    onClick: () => { localStorage.removeItem(CACHE_KEY); console.log(LOG, "cache cleared"); }
                }, "Clear ratings cache"));
        };

        // ---------- emulators: give every emulator shortcut its console's art (cover, wide, background, logo, icon) ----------
        const SGDB_CONSOLE = { "PlayStation 2": "Sony PlayStation 2", "PlayStation 3": "Sony PlayStation 3", "PlayStation 4": "Sony PlayStation 4",
            "PlayStation": "Sony PlayStation", "PlayStation Portable": "Sony PSP (PlayStation Portable)", "PlayStation Vita": "Sony PSVita (PlayStation Vita)",
            "Nintendo Switch": "Nintendo Switch", "Wii U": "Nintendo Wii U", "GameCube": "Nintendo GameCube", "Nintendo 3DS": "Nintendo 3DS",
            "Nintendo DS": "Nintendo DS", "Xbox 360": "Microsoft Xbox 360", "Xbox": "Microsoft Xbox" };
        async function fillEmulatorArt(onStatus) {
            const eg = (m, a) => Millennium.callServerMethod("steam-easygrid", m, a);
            let key = "";
            try { key = JSON.parse(localStorage.getItem("luthor112.steam-easygrid.config") || "{}").api_key || ""; } catch { }
            if (!key) return onStatus("Add your SteamGridDB API key in Easy SteamGrid's settings first.");
            const emus = (collectionStore.allGamesCollection?.allApps || []).filter((a) => a.appid > 0x7fffffff && consoleFor(a.display_name));
            if (!emus.length) return onStatus("No emulators found (name the shortcut after the emulator, e.g. pcsx2, or the console, e.g. PS2).");
            const api = async (ep) => parseRaw(await eg("call_api_backend", { a_bearer: key, b_endpoint: ep }));
            const download = async (url, type) => {
                const size = Number(unquote(await eg("download_image", { a_img_url: url })));
                if (!size) return null;
                let b64 = "";
                for (let i = 0; i < Math.ceil(size / 3145728); i++) b64 += String(unquote(await eg("get_image_chunk", { a_img_url: url, b_chunk_index: i })) || "").replace(/^"|"$/g, "");
                await eg("cleanup_image", { a_img_url: url });
                let ext = /\.jpe?g(\?|$)/i.test(url) ? "jpg" : "png";
                if (size > 6e6) ({ b64, ext } = await shrinkB64(b64, ext, type));
                return b64 ? { b64, ext } : null;
            };
            const Q = "nsfw=any&humor=any&epilepsy=any&types=static";
            const kinds = [[0, `grids/game/%ID%?${Q}&dimensions=600x900,342x482,660x930`], [1, `heroes/game/%ID%?${Q}`], [2, `logos/game/%ID%?${Q}&mimes=image/png`], [3, `grids/game/%ID%?${Q}&dimensions=460x215,920x430`]];
            let done = 0;
            for (const a of emus) {
                const con = consoleFor(a.display_name);
                const want = SGDB_CONSOLE[con.name] || con.name;
                onStatus(`${a.display_name} → ${want}…`);
                const hits = (await api("search/autocomplete/" + encodeURIComponent(want)))?.data || [];
                const g = hits.find((h) => h.name.toLowerCase() === want.toLowerCase()) || hits[0];
                if (!g) continue;
                for (const [type, ep] of kinds) {
                    const list = (await api(ep.replace("%ID%", g.id)))?.data || [];
                    for (const img of list.slice(0, 3)) {
                        const d = await download(img.url, type).catch(() => null);
                        if (!d) continue;
                        try { await SteamClient.Apps.ClearCustomArtworkForApp(a.appid, type); await SteamClient.Apps.SetCustomArtworkForApp(a.appid, d.b64, d.ext, type); } catch (e) { console.warn(LOG, "emu art", e); }
                        break;
                    }
                }
                // icon (Easy SteamGrid writes it into the shortcut)
                const icons = (await api(`icons/game/${g.id}?${Q}&mimes=image/png`))?.data || [];
                if (icons[0]) { try { if (await eg("download_image", { a_img_url: icons[0].url })) await eg("set_icon_from_url", { a_appid: a.appid, b_img_url: icons[0].url, c_extension: "png" }); } catch { } }
                done++;
            }
            onStatus(`Done: ${done} emulator${done === 1 ? "" : "s"} got their console's art.`);
        }
        const EmulatorArt = () => {
            const [msg, setMsg] = React.useState("");
            const [busy, setBusy] = React.useState(false);
            const emus = (() => { try { return (collectionStore.allGamesCollection?.allApps || []).filter((a) => a.appid > 0x7fffffff && consoleFor(a.display_name)); } catch { return []; } })();
            return React.createElement("div", { style: { marginTop: 26 } },
                React.createElement("div", { style: { fontSize: 13, fontWeight: 700, letterSpacing: 1, textTransform: "uppercase", opacity: .85 } }, "Emulators"),
                React.createElement("div", { style: { opacity: .7, fontSize: 13, marginTop: 6 } },
                    emus.length ? `Found: ${emus.map((a) => `${a.display_name} (${consoleFor(a.display_name).name})`).join(", ")}` : "No emulator shortcuts found yet."),
                React.createElement(M.DialogButton, {
                    style: { marginTop: 10, width: 300 }, disabled: busy,
                    onClick: async () => { setBusy(true); try { await fillEmulatorArt(setMsg); } catch (e) { setMsg("Failed: " + e); } setBusy(false); }
                }, busy ? "Working…" : "Set console art for emulators"),
                msg ? React.createElement("div", { style: { color: "#66c0f4", fontSize: 12, marginTop: 8 } }, msg) : null);
        };

        const savesCall = (m, a) => Millennium.callServerMethod("game-ratings", m, a || {}).then(parseRaw).catch(() => null);
        const fmtBytes = (n) => n > 1e9 ? (n / 1e9).toFixed(1) + " GB" : n > 1e6 ? Math.round(n / 1e6) + " MB" : Math.round((n || 0) / 1e3) + " KB";
        const SaveBackups = () => {
            const [st, setSt] = React.useState(null);
            const [exe, setExe] = React.useState("");
            const [dir, setDir] = React.useState("");
            const load = async () => { const j = await savesCall("saves_status"); if (j) { setSt(j); setExe((v) => v || j.exe || ""); setDir((v) => v || j.path || ""); } return j; };
            React.useEffect(() => { load(); }, []);
            React.useEffect(() => {
                if (!st?.running) return;
                const t = setInterval(async () => { const j = await load(); if (j && !j.running) clearInterval(t); }, 2000);
                return () => clearInterval(t);
            }, [st?.running]);
            const inp = { width: "100%", padding: "6px 8px", marginTop: 4, background: "rgba(255,255,255,.06)", border: "1px solid rgba(255,255,255,.12)", borderRadius: 4, color: "inherit", fontFamily: "inherit" };
            const o = st?.overall;
            return React.createElement("div", { style: { marginTop: 26 } },
                React.createElement("div", { style: { fontSize: 13, fontWeight: 700, letterSpacing: 1, textTransform: "uppercase", opacity: .85 } }, "Save backups (Ludusavi)"),
                React.createElement("div", { style: { opacity: .7, fontSize: 13, marginTop: 6 } }, "Copies the save files of your games (Steam, emulators and non-Steam games) into one folder, so nothing is lost if Windows or an emulator is reinstalled."),
                React.createElement("div", { style: { fontSize: 12, marginTop: 10, opacity: .8 } }, "ludusavi.exe"),
                React.createElement("input", { style: inp, value: exe, onChange: (e) => setExe(e.target.value) }),
                React.createElement("div", { style: { fontSize: 12, marginTop: 8, opacity: .8 } }, "Backup folder"),
                React.createElement("input", { style: inp, value: dir, onChange: (e) => setDir(e.target.value) }),
                React.createElement("div", { style: { display: "flex", gap: 10, marginTop: 10 } },
                    React.createElement(M.DialogButton, { style: { width: 200 }, disabled: !!st?.running,
                        onClick: async () => { await savesCall("saves_set", { a_exe: exe, b_path: dir }); const j = await savesCall("saves_backup"); setSt({ ...(st || {}), running: true, msg: j?.error }); } },
                        st?.running ? "Backing up…" : "Back up now"),
                    React.createElement(M.DialogButton, { style: { width: 200 }, onClick: () => savesCall("saves_open_gui") }, "Restore… (opens Ludusavi)")),
                st?.msg ? React.createElement("div", { style: { color: "#e5534b", fontSize: 12, marginTop: 8 } }, st.msg) : null,
                o && !st.running ? React.createElement("div", { style: { color: "#66c0f4", fontSize: 12, marginTop: 8 } },
                    `Last backup ${st.last || ""}: ${o.processedGames ?? o.totalGames} games, ${fmtBytes(o.processedBytes ?? o.totalBytes)}` +
                    (o.changedGames ? ` (${o.changedGames.new || 0} new, ${o.changedGames.different || 0} updated)` : "")) : null,
                st?.errors ? React.createElement("div", { style: { color: "#e5a54b", fontSize: 12, marginTop: 4 } }, st.errors) : null);
        };

        // ---------- 🎨 theme colours (SpaceTheme variables) + OLED black ----------
        const PRESETS = [
            ["Default", "102,108,255", "135,140,255"], ["Steam", "26,159,255", "102,192,244"], ["Cyan", "0,200,230", "90,225,245"],
            ["Teal", "20,184,166", "94,234,212"], ["Green", "34,197,94", "134,239,172"], ["Lime", "132,204,22", "190,242,100"],
            ["Gold", "245,197,66", "252,224,130"], ["Orange", "249,115,22", "253,186,116"], ["Red", "239,68,68", "252,165,165"],
            ["Rose", "244,63,94", "253,164,175"], ["Pink", "236,72,153", "249,168,212"], ["Purple", "168,85,247", "216,180,254"],
            ["Sunset", "249,115,22", "236,72,153"], ["Ocean", "14,165,233", "20,184,166"], ["Aurora", "34,197,94", "168,85,247"],
            ["Neon", "236,72,153", "34,211,238"], ["Fire", "239,68,68", "245,197,66"], ["Royal", "99,102,241", "245,197,66"],
            ["Mint", "52,211,153", "167,243,208"], ["Sky", "56,189,248", "186,230,253"], ["Coral", "251,113,133", "254,205,211"],
            ["Lavender", "167,139,250", "221,214,254"], ["Amber", "245,158,11", "253,230,138"], ["Ice", "148,163,184", "226,232,240"],
            ["Synthwave", "217,70,239", "56,189,248"], ["Tropical", "16,185,129", "250,204,21"], ["Candy", "244,114,182", "129,140,248"],
            ["Galaxy", "99,102,241", "236,72,153"], ["Ember", "234,88,12", "220,38,38"], ["Forest", "21,128,61", "132,204,22"],
            ["Ocean Night", "30,64,175", "6,182,212"], ["Rose Gold", "251,146,160", "251,191,36"], ["Mono", "229,231,235", "156,163,175"],
        ];
        const BG_MODES = [
            ["oled", "OLED black", "Pure black, best on OLED screens"],
            ["dark", "Dark", "Your theme's normal dark greys"],
            ["tinted", "Tinted", "Dark, with a touch of your colour"],
            ["dim", "Dim", "Softer, lighter greys"],
        ];
        const BG_BASE = {
            oled: { bg: [0, 0, 0], c: [[0, 0, 0], [16, 16, 16], [0, 0, 0], [8, 8, 8], [24, 24, 26], [22, 22, 24]] },
            dark: { bg: [10, 10, 10], c: [[17, 17, 17], [30, 30, 30], [20, 20, 20], [24, 24, 24], [38, 41, 44], [38, 38, 41]] },
            dim: { bg: [26, 27, 30], c: [[33, 34, 38], [48, 50, 55], [38, 39, 43], [42, 44, 48], [58, 61, 66], [56, 58, 63]] },
        };
        // ---------- 🌈 colours from the game you open ----------
        let autoAccent = null, autoFor = null;
        const autoCache = new Map();
        function hsl(r, g, b) {
            r /= 255; g /= 255; b /= 255;
            const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
            if (mx === mn) return [0, 0, l];
            const d = mx - mn, s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn);
            let h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
            return [h * 60, s, l];
        }
        function fromHsl(h, s, l) {
            const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
            const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
            return [f(0), f(8), f(4)].map((x) => Math.round(x * 255)).join(",");
        }
        function loadImg(src) {
            return new Promise((res) => { const im = new Image(); im.crossOrigin = "anonymous"; im.onload = () => res(im); im.onerror = () => res(null); im.src = src; setTimeout(() => res(null), 6000); });
        }
        async function gameColours(appid, doc) {
            if (autoCache.has(appid)) return autoCache.get(appid);
            const a = appStore.GetAppOverviewByAppID(appid);
            const heroEl = [...doc.querySelectorAll(`div.${M.findModule((e) => e.TopCapsule)?.TopCapsule} img`)].sort((x, y) => y.naturalWidth - x.naturalWidth)[0];
            // only trust the page's image if it belongs to this game (right after switching games the old one can still be showing)
            const pageHero = heroEl && heroEl.src.includes(String(appid)) ? heroEl.src : null;
            const srcs = [pageHero, (() => { try { const v = appStore.GetCustomHeroImageURLs(a); return Array.isArray(v) ? v[0] : v; } catch { return null; } })(),
                appid < 0x7fffffff ? `https://cdn.cloudflare.steamstatic.com/steam/apps/${appid}/library_hero.jpg` : null].filter(Boolean);
            for (const src of srcs) {
                const im = await loadImg(src);
                if (!im) continue;
                try {
                    const c = document.createElement("canvas"); c.width = 48; c.height = 24;
                    const g = c.getContext("2d"); g.drawImage(im, 0, 0, 48, 24);
                    const px = g.getImageData(0, 0, 48, 24).data;
                    const buckets = Array.from({ length: 18 }, () => ({ w: 0, h: 0, s: 0 }));
                    for (let i = 0; i < px.length; i += 4) {
                        const [h, sat, l] = hsl(px[i], px[i + 1], px[i + 2]);
                        if (sat < .3 || l < .18 || l > .82) continue;
                        const b = buckets[Math.floor(h / 20) % 18], w = sat * (1 - Math.abs(l - .5));
                        b.w += w; b.h += h * w; b.s += sat * w;
                    }
                    const ranked = buckets.map((b, i) => ({ ...b, i })).filter((b) => b.w > 0).sort((x, y) => y.w - x.w);
                    if (!ranked.length || ranked[0].w < 4) continue;
                    const top = ranked[0], h1 = top.h / top.w;
                    const sec = ranked.find((b) => { const d = Math.abs(b.h / b.w - h1); return Math.min(d, 360 - d) >= 30 && b.w > top.w * .15; });
                    const h2 = sec ? sec.h / sec.w : (h1 + 24) % 360;
                    const out = { a1: fromHsl(h1, Math.max(.6, top.s / top.w), .58), a2: fromHsl(h2, .65, .66) };
                    autoCache.set(appid, out);
                    return out;
                } catch { /* image not readable here, try the next one */ }
            }
            autoCache.set(appid, null);
            return null;
        }
        async function updateAutoColour(doc, appid) {
            if (!themeCfg?.auto) { if (autoAccent) { autoAccent = null; autoFor = null; applyThemeColorsEverywhere(); } return; }
            if (autoFor === (appid || 0)) return;
            autoFor = appid || 0;
            const c = appid ? await gameColours(appid, doc).catch(() => null) : null;
            if (autoFor !== (appid || 0)) return;
            autoAccent = c;
            applyThemeColorsEverywhere();
        }
        let themeCfg = null;
        const rgb = (str) => String(str || "").split(",").map((x) => parseInt(x, 10) || 0);
        const hex2rgb = (h) => { const n = parseInt(String(h).replace("#", ""), 16); return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`; };
        const rgb2hex = (str) => "#" + rgb(str).map((v) => v.toString(16).padStart(2, "0")).join("");
        function themeVars(cfg) {
            if (cfg?.auto && autoAccent) cfg = { ...cfg, a1: autoAccent.a1, a2: autoAccent.a2 };
            if (!cfg || (!cfg.a1 && !cfg.bg)) return "";
            const v = {};
            if (cfg.a1) { v["--st-accent-1"] = cfg.a1; v["--st-accent-2"] = cfg.a2 || cfg.a1; }
            const mode = cfg.bg || "dark";
            const base = BG_BASE[mode === "tinted" ? "dark" : mode] || BG_BASE.dark;
            const tint = (c) => {
                if (mode !== "tinted") return c.join(", ");
                const a = rgb(cfg.a1 || "102,108,255");
                return c.map((x, i) => Math.round(x * 0.86 + a[i] * 0.14 * (x + 12) / 60)).join(", ");
            };
            if (cfg.bg) {
                v["--st-background"] = tint(base.bg);
                base.c.forEach((c, i) => { v[`--st-color-${i + 1}`] = tint(c); });
            }
            let css = ":root{" + Object.entries(v).map(([k, x]) => `${k}:${x}!important`).join(";") + "}";
            if (mode === "oled") css += "body,#root,.SteamUIPopupHTML{background-color:#000!important}";
            return css;
        }
        function applyThemeColors(doc) {
            if (!doc?.head) return;
            let st = doc.getElementById("gr-themecolors");
            const css = themeVars(themeCfg);
            if (!css) { st?.remove(); return; }
            if (!st) { st = doc.createElement("style"); st.id = "gr-themecolors"; }
            if (st.textContent !== css) st.textContent = css;
            if (st.parentNode !== doc.head || doc.head.lastElementChild !== st) doc.head.appendChild(st);   // stay after the theme's own colours
        }
        function applyThemeColorsEverywhere() {
            try { for (const pp of g_PopupManager.GetPopups?.() || []) applyThemeColors(pp.m_popup?.document); } catch { }
        }
        async function loadThemeColors() {
            try { themeCfg = parseRaw(await Millennium.callServerMethod("game-ratings", "get_theme_colors", {})) || {}; } catch { themeCfg = {}; }
            applyThemeColorsEverywhere();
        }
        function saveThemeColors(cfg) {
            themeCfg = cfg;
            applyThemeColorsEverywhere();
            Millennium.callServerMethod("game-ratings", "set_theme_colors", { a_json: JSON.stringify(cfg) }).catch(() => { });
        }
        const ThemeColors = () => {
            const [cfg, setCfg] = React.useState(themeCfg || {});
            const set = (patch) => { const c = { ...cfg, ...patch }; setCfg(c); saveThemeColors(c); };
            const cur1 = cfg.a1 || PRESETS[0][1], cur2 = cfg.a2 || PRESETS[0][2];
            const sw = (name, a1, a2) => React.createElement("div", {
                key: name, title: name, onClick: () => set({ a1, a2, preset: name }),
                style: { display: "flex", flexDirection: "column", alignItems: "center", gap: 4, cursor: "pointer", width: 54 } },
                React.createElement("div", { style: { width: 34, height: 34, borderRadius: "50%", background: `linear-gradient(135deg, rgb(${a1}) 45%, rgb(${a2}) 55%)`,
                    boxShadow: cfg.preset === name || (!cfg.preset && name === "Default") ? "0 0 0 3px #fff" : "0 0 0 1px rgba(255,255,255,.15)" } }),
                React.createElement("div", { style: { fontSize: 11, opacity: .8 } }, name));
            const head = (t) => React.createElement("div", { style: { fontSize: 13, fontWeight: 700, letterSpacing: 1, textTransform: "uppercase", opacity: .85, marginTop: 18 } }, t);
            return React.createElement("div", { style: { marginTop: 26 } },
                React.createElement("div", { style: { fontSize: 13, fontWeight: 700, letterSpacing: 1, textTransform: "uppercase", opacity: .85 } }, "Theme colours"),
                React.createElement("div", { style: { opacity: .7, fontSize: 13, marginTop: 6 } }, "Changes apply instantly in every Steam window (made for SpaceTheme)."),
                React.createElement("label", { style: { display: "flex", alignItems: "center", gap: 10, marginTop: 14, cursor: "pointer", fontSize: 14, fontWeight: 600 } },
                    React.createElement("input", { type: "checkbox", checked: !!cfg.auto, onChange: (e) => set({ auto: e.target.checked }) }),
                    "🌈 Match the game you open",
                    React.createElement("span", { style: { opacity: .6, fontSize: 12, fontWeight: 400 } }, "colours taken from each game's art; your colour below is used everywhere else")),
                head("Accent"),
                React.createElement("div", { style: { display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 } }, PRESETS.map(([n, a, b]) => sw(n, a, b))),
                React.createElement("div", { style: { display: "flex", alignItems: "center", gap: 12, marginTop: 12, fontSize: 13 } },
                    "Custom:",
                    React.createElement("input", { type: "color", value: rgb2hex(cur1), onChange: (e) => set({ a1: hex2rgb(e.target.value), preset: "Custom" }), style: { width: 42, height: 28, border: "none", background: "none", cursor: "pointer" } }),
                    React.createElement("input", { type: "color", value: rgb2hex(cur2), onChange: (e) => set({ a2: hex2rgb(e.target.value), preset: "Custom" }), style: { width: 42, height: 28, border: "none", background: "none", cursor: "pointer" } }),
                    React.createElement("span", { style: { opacity: .6, fontSize: 12 } }, "main colour · second colour")),
                head("Background"),
                React.createElement("div", { style: { display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 } }, BG_MODES.map(([k, label, tip]) =>
                    React.createElement("div", { key: k, title: tip, onClick: () => set({ bg: k }), style: { padding: "8px 14px", borderRadius: 8, cursor: "pointer", fontSize: 13, fontWeight: 600,
                        background: k === "oled" ? "#000" : k === "dim" ? "#2a2c31" : k === "tinted" ? `rgb(${rgb(cur1).map((x) => Math.round(x * .18)).join(",")})` : "#141414",
                        border: (cfg.bg || "dark") === k ? "2px solid #fff" : "2px solid rgba(255,255,255,.12)" } }, label))),
                React.createElement(M.DialogButton, { style: { marginTop: 14, width: 220 }, onClick: () => { setCfg({}); saveThemeColors({}); } }, "Back to theme default"));
        };

        window.__gameRatingsDebug = { render, loadRatings, currentAppId, saveThemeColors, loadFeatures, feat: () => FEAT };
        // ---------- free Epic games of the week (library home) ----------
        const getEpicFree = __wrapped_callable__("get_epic_free");
        let epicData = null, epicAt = 0, epicBusy = false;
        async function epicGames() {
            if (epicData && Date.now() - epicAt < 3 * 3600 * 1000) return epicData;
            if (epicBusy) return epicData;
            epicBusy = true;
            try {
                let raw = unquote(await getEpicFree({}));
                const j = typeof raw === "string" ? JSON.parse(raw) : raw;
                const els = j?.data?.Catalog?.searchStore?.elements || [];
                const out = [];
                for (const e of els) {
                    const offers = (e.promotions?.promotionalOffers || []).flatMap((g) => g.promotionalOffers || []);
                    if (!offers.length || e.price?.totalPrice?.discountPrice !== 0) continue;
                    const img = (e.keyImages || []).find((k) => /Wide|Landscape/i.test(k.type)) || (e.keyImages || [])[0];
                    const slug = e.offerMappings?.[0]?.pageSlug || e.catalogNs?.mappings?.[0]?.pageSlug || e.productSlug || e.urlSlug;
                    out.push({ title: e.title, img: img?.url, until: offers[0].endDate, url: slug ? `https://store.epicgames.com/en-US/p/${slug}` : "https://store.epicgames.com/en-US/free-games" });
                }
                epicData = out; epicAt = Date.now();
            } catch (e) { console.warn(LOG, "epic", e); }
            finally { epicBusy = false; }
            return epicData;
        }
        function findHomeTop(doc) {
            // the "What's New" section is the first block of the library home
            const hits = [...doc.querySelectorAll("div")].filter((e) => e.childElementCount <= 3 && /^What's New/.test((e.textContent || "").trim()) && (e.textContent || "").length < 40);
            if (!hits.length) return null;
            let el = hits[hits.length - 1];
            for (let i = 0; i < 8 && el.parentElement; i++) {
                const p = el.parentElement;
                if (p.childElementCount > 1 && p.getBoundingClientRect().height > el.getBoundingClientRect().height + 40) break;
                el = p;
            }
            return el;
        }
        async function epicStrip(doc) {
            let path = uiPath().replace(/^\/routes/, "");
            const cur = doc.querySelector(".gr-epic");
            if (!FEAT.epicFree || path !== "/library/home" || inBigPicture()) { if (cur) cur.remove(); return; }
            if (cur && cur.isConnected) return;
            const games = await epicGames();
            if (!games || !games.length || doc.querySelector(".gr-epic")) return;
            const top = findHomeTop(doc);
            if (!top || !top.parentElement) return;
            const box = doc.createElement("div");
            box.className = "gr-epic";
            const h = doc.createElement("div"); h.className = "gr-epic-h";
            h.innerHTML = "Free on Epic<small>this week</small>";
            box.appendChild(h);
            for (const g of games) {
                const c = doc.createElement("div"); c.className = "gr-epic-g"; c.title = "Open in Epic Games Store";
                const until = g.until ? new Date(g.until).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "";
                c.innerHTML = `${g.img ? `<img src="${g.img}" alt="">` : ""}<div><b></b><span>Free until ${until}</span></div>`;
                c.querySelector("b").textContent = g.title;
                c.addEventListener("click", () => openLink(g.url));
                box.appendChild(c);
            }
            top.parentElement.insertBefore(box, top);
        }

        // ---------- ⭐ "My order": your own row of games, in the order you drag them ----------
        const ORDER_KEY = "game-ratings:myorder";
        const myOrder = () => { try { return JSON.parse(localStorage.getItem(ORDER_KEY) || "[]").filter((id) => appStore.GetAppOverviewByAppID(id)); } catch { return []; } };
        const saveOrder = (a) => { try { localStorage.setItem(ORDER_KEY, JSON.stringify(a)); } catch { } };
        let shelfEdit = false;
        function renderMyShelf(doc, box) {
            const ids = myOrder();
            box.classList.toggle("editing", shelfEdit);
            box.innerHTML = `<div class="gr-ms-h"><span>⭐ My order</span><em>${ids.length ? (shelfEdit ? "drag to reorder · × to remove" : "drag covers to reorder") : "add the games you want here, in your own order"}</em>
                <div class="gr-ms-btn">${shelfEdit ? "Done" : "Edit"}</div></div><div class="gr-ms-row"></div>`;
            const row = box.querySelector(".gr-ms-row");
            ids.forEach((id, i) => {
                const a = appStore.GetAppOverviewByAppID(id);
                const c = doc.createElement("div");
                c.className = "gr-ms-c"; c.draggable = true; c.dataset.i = String(i); c.title = a.display_name;
                const img = gameImages(a).cover;
                c.innerHTML = `${img ? `<img src="${esc(img)}" alt="">` : ""}<span>${esc(a.display_name)}</span>${shelfEdit ? '<i class="gr-ms-x">×</i>' : ""}`;
                c.querySelector("img")?.addEventListener("error", (e) => e.target.remove(), { once: true });
                c.addEventListener("click", (e) => {
                    e.stopPropagation();
                    if (e.target.closest(".gr-ms-x")) { const v = myOrder(); v.splice(i, 1); saveOrder(v); renderMyShelf(doc, box); return; }
                    if (!shelfEdit) SteamUIStore.Navigate(`/library/app/${id}`);
                });
                c.addEventListener("dragstart", (e) => { e.dataTransfer.setData("text/plain", String(i)); c.classList.add("drag"); });
                c.addEventListener("dragend", () => c.classList.remove("drag"));
                c.addEventListener("dragover", (e) => { e.preventDefault(); c.classList.add("over"); });
                c.addEventListener("dragleave", () => c.classList.remove("over"));
                c.addEventListener("drop", (e) => {
                    e.preventDefault(); c.classList.remove("over");
                    const from = Number(e.dataTransfer.getData("text/plain")), to = i;
                    if (isNaN(from) || from === to) return;
                    const v = myOrder(); const [m] = v.splice(from, 1); v.splice(to, 0, m); saveOrder(v); renderMyShelf(doc, box);
                });
                row.appendChild(c);
            });
            if (shelfEdit || !ids.length) {
                const add = doc.createElement("div");
                add.className = "gr-ms-add";
                add.innerHTML = `<div class="gr-ms-plus">+</div><input placeholder="Add a game…"><div class="gr-ms-res"></div>`;
                const inp = add.querySelector("input"), res = add.querySelector(".gr-ms-res");
                inp.addEventListener("click", (e) => e.stopPropagation());
                inp.addEventListener("keydown", (e) => e.stopPropagation());
                inp.addEventListener("input", () => {
                    const q = inp.value.trim().toLowerCase(), have = new Set(myOrder());
                    let all = []; try { all = collectionStore.allGamesCollection?.allApps || []; } catch { }
                    const hits = q ? all.filter((a) => !have.has(a.appid) && (a.display_name || "").toLowerCase().includes(q)).slice(0, 8) : [];
                    res.innerHTML = hits.map((a) => `<div data-add="${a.appid}">${esc(a.display_name)}</div>`).join("");
                    res.querySelectorAll("[data-add]").forEach((r) => r.addEventListener("click", (e) => {
                        e.stopPropagation(); const v = myOrder(); v.push(Number(r.dataset.add)); saveOrder(v); renderMyShelf(doc, box);
                        setTimeout(() => box.querySelector(".gr-ms-add input")?.focus(), 0);
                    }));
                });
                row.appendChild(add);
            }
            box.querySelector(".gr-ms-btn").addEventListener("click", (e) => { e.stopPropagation(); shelfEdit = !shelfEdit; renderMyShelf(doc, box); });
        }
        function ensureMyShelf(doc) {
            const path = uiPath().replace(/^\/routes/, "");
            const cur = doc.querySelector(".gr-myshelf");
            if (!FEAT.myOrder || path !== "/library/home" || inBigPicture()) { cur?.remove(); return; }
            if (cur?.isConnected) return;
            const top = findHomeTop(doc);
            if (!top?.parentElement) return;
            const box = doc.createElement("div");
            box.className = "gr-myshelf";
            renderMyShelf(doc, box);
            const epic = doc.querySelector(".gr-epic");
            (epic && epic.parentElement === top.parentElement ? epic : top).insertAdjacentElement("beforebegin", box);
        }

        // ---------- 🎬 Cinema home ----------
        try { ["game-ratings:awards:v1", "game-ratings:awards:v2", "game-ratings:awards:v3", "game-ratings:awards:v4", "game-ratings:awards:v5",
            "game-ratings:nominees:v1", "game-ratings:nominees:v2", "game-ratings:shortcuts:v2"].forEach((k) => localStorage.removeItem(k)); } catch { }
        const getItemsMeta = __wrapped_callable__("get_items_meta");
        const getTagNames = __wrapped_callable__("get_tag_names");
        const META_KEY = "game-ratings:meta:v1", TAGS_KEY = "game-ratings:tags:v1";
        let metaCache = null, tagNames = null, metaLoading = null;
        const metaRead = () => { if (!metaCache) { try { metaCache = JSON.parse(localStorage.getItem(META_KEY) || "{}"); } catch { metaCache = {}; } } return metaCache; };
        async function ensureMeta() {
            if (metaLoading) return metaLoading;
            metaLoading = (async () => {
                const m = metaRead();
                if (!tagNames) { try { tagNames = JSON.parse(localStorage.getItem(TAGS_KEY) || "null"); } catch { } }
                if (!tagNames) {
                    const j = parseRaw(await getTagNames({}).catch(() => null));
                    tagNames = {};
                    for (const t of j?.response?.tags || []) tagNames[t.tagid] = t.name;
                    if (Object.keys(tagNames).length) try { localStorage.setItem(TAGS_KEY, JSON.stringify(tagNames)); } catch { }
                }
                const need = ownedApps().map((a) => a.appid).filter((id) => !m[id] || Date.now() - m[id].t > 30 * 864e5);
                for (let i = 0; i < need.length; i += 50) {
                    const chunk = need.slice(i, i + 50);
                    const j = parseRaw(await getItemsMeta({ a_ids: chunk.join(",") }).catch(() => null));
                    const items = j?.response?.store_items || [];
                    for (const it of items) {
                        const b = it.basic_info || {};
                        m[it.appid] = { t: Date.now(), dev: (b.developers || []).map((x) => x.name), pub: (b.publishers || []).map((x) => x.name),
                            fr: (b.franchises || []).map((x) => x.name), tags: it.tagids || [], desc: b.short_description || "",
                            y: it.release?.original_steam_release_date || it.release?.steam_release_date ? new Date(1000 * (it.release.original_steam_release_date || it.release.steam_release_date)).getFullYear() : null };
                    }
                    for (const id of chunk) if (!m[id]) m[id] = { t: Date.now(), dev: [], pub: [], fr: [], tags: [], desc: "", y: null };
                }
                try { localStorage.setItem(META_KEY, JSON.stringify(m)); } catch { }
                return m;
            })().finally(() => { setTimeout(() => { metaLoading = null; }, 1000); });
            return metaLoading;
        }
        const heroUrl = (a) => { try { const v = appStore.GetCustomHeroImageURLs(a); const u = Array.isArray(v) ? v[0] : v; if (u) return u; } catch { }
            return a.appid < 0x7fffffff ? `https://cdn.cloudflare.steamstatic.com/steam/apps/${a.appid}/library_hero.jpg` : ""; };
        const logoUrl = (a) => { try { const v = appStore.GetCustomLogoImageURLs(a); const u = Array.isArray(v) ? v[0] : v; if (u) return u; } catch { }
            return a.appid < 0x7fffffff ? `https://cdn.cloudflare.steamstatic.com/steam/apps/${a.appid}/logo.png` : ""; };
        const coverUrl = (a) => gameImages(a).cover || (a.appid < 0x7fffffff ? `https://cdn.cloudflare.steamstatic.com/steam/apps/${a.appid}/library_600x900.jpg` : "");
        const ago = (t) => { if (!t) return "never played"; const d = (Date.now() / 1000 - t) / 86400;
            return d < 1 ? "played today" : d < 2 ? "played yesterday" : d < 30 ? `played ${Math.round(d)} days ago` : d < 365 ? `played ${Math.round(d / 30)} months ago` : `played ${Math.round(d / 365)} years ago`; };
        const achPct = (a) => { try { const c = window.appAchievementProgressCache; return c?.BGameHasAchievements?.(a.appid) ? Math.round(Number(c.GetAchievementProgress(a.appid)) || 0) : null; } catch { return null; } };
        const allGames = () => { try { return (collectionStore.allGamesCollection?.allApps || []).filter((a) => a.appid > 0); } catch { return []; } };
        const GENRES = [["Action", "Fast and loud"], ["Adventure", "Worlds to explore"], ["RPG", "Build your hero"], ["Souls-like", "Die, learn, win"], ["Roguelike", "One more run"],
            ["Open World", "Go anywhere"], ["Horror", "Lights off"], ["Strategy", "Think ahead"], ["Simulation", "Live another life"], ["Puzzle", "Brain teasers"],
            ["Platformer", "Jump and run"], ["Metroidvania", "Map it all"], ["Shooter", "Lock and load"], ["Survival", "Stay alive"], ["Racing", "Full throttle"],
            ["Sports", "Game day"], ["Co-op", "Better together"], ["Anime", "Straight from Japan"], ["Story Rich", "Stories that stay"], ["Indie", "Small teams, big ideas"]];
        function cineGroups(m) {
            const games = ownedApps();
            const by = (key) => { const g = new Map(); for (const a of games) for (const n of (m[a.appid]?.[key] || [])) { if (!g.has(n)) g.set(n, []); g.get(n).push(a); } return g; };
            const top = (g, min) => [...g.entries()].filter(([, l]) => l.length >= min).sort((x, y) => y[1].length - x[1].length);
            const tagIdOf = {}; for (const [id, n] of Object.entries(tagNames || {})) tagIdOf[n.toLowerCase()] = Number(id);
            const genres = GENRES.map(([n, sub]) => { const id = tagIdOf[n.toLowerCase()] || tagIdOf[n.toLowerCase().replace("-", "")];
                return [n, sub, games.filter((a) => (m[a.appid]?.tags || []).includes(id))]; }).filter((g) => g[2].length >= 2);
            const dec = new Map(); for (const a of games) { const y = m[a.appid]?.y; if (!y) continue; const k = y >= 2020 ? "2020s" : y >= 2010 ? "2010s" : y >= 2000 ? "2000s" : "Classics"; if (!dec.has(k)) dec.set(k, []); dec.get(k).push(a); }
            return { studios: top(by("dev"), 2).slice(0, 16), publishers: top(by("pub"), 3).slice(0, 12), franchises: top(by("fr"), 2).filter(([n]) => !/^(ea play|ubisoft\+|game pass|xbox game pass)$/i.test(String(n).trim())).slice(0, 14), genres,
                decades: ["2020s", "2010s", "2000s", "Classics"].filter((k) => dec.has(k)).map((k) => [k, dec.get(k)]) };
        }
        const sortPlayed = (l) => [...l].sort((x, y) => (y.minutes_playtime_forever || 0) - (x.minutes_playtime_forever || 0));
        function cineGrid(doc, title, list) {
            doc.querySelector(".gr-cgrid")?.remove();
            const g = doc.createElement("div"); g.className = "gr-cgrid";
            g.innerHTML = `<div class="gr-cgrid-in"><div class="gr-cgrid-h"><span>${esc(title)}</span><em>${list.length} games</em><i class="gr-cgrid-x">✕</i></div>
                <div class="gr-cgrid-list">${sortPlayed(list).map((a) => `<div class="gr-cposter" data-app="${a.appid}" title="${esc(a.display_name)}"><img src="${esc(coverUrl(a))}" alt=""><span>${esc(a.display_name)}</span></div>`).join("")}</div></div>`;
            g.addEventListener("click", (e) => { if (e.target === g || e.target.closest(".gr-cgrid-x")) g.remove(); });
            doc.body.appendChild(g);
            wireCine(g);
        }
        function wireCine(root) {
            root.querySelectorAll("img").forEach((im) => im.addEventListener("error", function fail() {
                const fb = (im.dataset.fb || "").split("|").filter((u) => u && u !== im.src);
                if (fb.length) { im.dataset.fb = fb.slice(1).join("|"); im.src = fb[0]; im.addEventListener("error", fail, { once: true }); }
                else { im.classList.add("gr-noimg"); if (im.classList.contains("gr-plogo")) im.remove(); }
            }, { once: true }));
            root.querySelectorAll("[data-app]").forEach((el) => el.addEventListener("click", (e) => {
                if (e.target.closest("[data-play]")) return;
                e.stopPropagation(); root.ownerDocument.querySelector(".gr-cgrid")?.remove(); SteamUIStore.Navigate(`/library/app/${el.dataset.app}`);
            }));
        }
        function rowHtml(title, sub, cards, cls) {
            if (!cards.length) return "";
            return `<section class="gr-crow ${cls || ""}"><div class="gr-crow-h"><h3>${title}</h3>${sub ? `<em>${sub}</em>` : ""}</div>
                <div class="gr-crow-wrap"><i class="gr-arr l">‹</i><div class="gr-crow-list">${cards.join("")}</div><i class="gr-arr r">›</i></div></section>`;
        }
        function collage(list) { return sortPlayed(list).slice(0, 3).map((a) => `<img src="${esc(coverUrl(a))}" alt="">`).join(""); }
        let cineHeroTimer = null;
        function buildCinema(doc) {
            const m = metaRead();
            if (!tagNames) { try { tagNames = JSON.parse(localStorage.getItem(TAGS_KEY) || "null"); } catch { } }
            const games = allGames();
            const recent = [...games].filter((a) => a.rt_last_time_played).sort((x, y) => y.rt_last_time_played - x.rt_last_time_played);
            const heroes = recent.filter((a) => heroUrl(a)).slice(0, 7);
            const box = doc.createElement("div"); box.className = "gr-cine";
            const metaLine = (a) => { const d = m[a.appid] || {}; const parts = [d.dev?.[0], (d.tags || []).map((t) => tagNames?.[t]).filter(Boolean).slice(0, 2).join(" · "), d.y].filter(Boolean); return parts.join("  •  "); };
            const badges = (a) => { const c = readCache()[a.appid]?.d || {}; const out = [];
                if (c.steam?.p != null) out.push(`<b class="gr-cb s">Steam ${c.steam.p}%${c.steam.label ? " · " + esc(c.steam.label) : ""}</b>`);
                if (c.metacritic?.score) out.push(`<b class="gr-cb m">Metacritic ${c.metacritic.score}</b>`);
                const ap = achPct(a); if (ap != null) out.push(`<b class="gr-cb a">🏆 ${ap}%</b>`);
                const h = Math.round((a.minutes_playtime_forever || 0) / 60); if (h) out.push(`<b class="gr-cb t">${h} h played</b>`);
                return out.join(""); };
            const heroSlides = heroes.map((a, i) => `<div class="gr-hslide${i ? "" : " on"}" data-i="${i}"><img class="gr-hbg" src="${esc(heroUrl(a))}" alt="">
                <div class="gr-hshade"></div><div class="gr-hinfo">${logoUrl(a) ? `<img class="gr-hlogo" src="${esc(logoUrl(a))}" alt="">` : ""}<h1 class="gr-htitle">${esc(a.display_name)}</h1>
                <div class="gr-hmeta">${esc(metaLine(a))}</div><div class="gr-hbadges">${badges(a)}</div>
                <p class="gr-hdesc">${esc((m[a.appid]?.desc || "").slice(0, 260))}</p>
                <div class="gr-hbtns">${a.installed ? `<div class="gr-hb play" data-play="${a.appid}">▶ Play</div>` : ""}<div class="gr-hb" data-app="${a.appid}">View details</div></div></div></div>`).join("");
            const dots = heroes.map((_, i) => `<i data-d="${i}" class="${i ? "" : "on"}"></i>`).join("");
            const G = cineGroups(m);
            const cont = recent.slice(0, 14).map((a) => { const ap = achPct(a); const fb = [gameImages(a).wide, a.appid < 0x7fffffff ? `https://cdn.cloudflare.steamstatic.com/steam/apps/${a.appid}/header.jpg` : "", coverUrl(a)].filter(Boolean).join("|");
                return `<div class="gr-cwide" data-app="${a.appid}"><img src="${esc(heroUrl(a) || fb.split("|")[0] || "")}" data-fb="${esc(fb)}" alt="">
                <div class="gr-cwide-shade"></div>${ap != null ? `<span class="gr-ctag">${ap}% achievements</span>` : ""}<div class="gr-cwide-txt"><b>${esc(a.display_name)}</b><small>${ago(a.rt_last_time_played)}</small></div>
                ${ap != null ? `<div class="gr-cbar"><i style="width:${Math.max(3, ap)}%"></i></div>` : ""}</div>`; });
            const top10 = sortPlayed(ownedApps()).slice(0, 10).map((a, i) => `<div class="gr-ctop" data-app="${a.appid}"><span class="gr-cnum">${i + 1}</span><div class="gr-cposter"><img src="${esc(coverUrl(a))}" alt=""><span>${esc(a.display_name)}</span></div></div>`);
            const steamCount = ownedApps().length, shortcuts = games.filter((a) => a.appid > 0x7fffffff);
            const STEAM_LOGO = "https://commons.wikimedia.org/wiki/Special:FilePath/Steam%202016%20logo%20black.svg?width=400";
            const plat = [`<div class="gr-ctile gr-plat" data-grp="steam" style="--c1:#1b2838;--c2:#2a475e"><img class="gr-plogo" src="${STEAM_LOGO}" alt=""><b>STEAM</b><small>${steamCount} games</small></div>`];
            const consoles = new Map(); for (const a of shortcuts) { const c = consoleFor(a.display_name); if (c) consoles.set(c.name, a); }
            const CON_COL = { "PlayStation 2": ["#0b1d4a", "#1e3a8a"], "PlayStation 3": ["#111111", "#3f3f46"], "PlayStation": ["#1f2937", "#6b7280"], "Nintendo Switch": ["#7f1d1d", "#dc2626"],
                "Wii U": ["#0c4a6e", "#0ea5e9"], "GameCube": ["#3b0764", "#7c3aed"], "Xbox 360": ["#14532d", "#22c55e"], "Xbox": ["#14532d", "#16a34a"] };
            for (const [name, a] of consoles) { const [c1, c2] = CON_COL[name] || ["#111827", "#374151"]; const lg = logoUrl(a);
                plat.push(`<div class="gr-ctile gr-plat" data-app="${a.appid}" style="--c1:${c1};--c2:${c2}">${lg ? `<img class="gr-plogo" src="${esc(lg)}" alt="">` : ""}<b>${esc(name.toUpperCase())}</b><small>emulator</small></div>`); }
            if (shortcuts.length) plat.push(`<div class="gr-ctile gr-plat" data-grp="nonsteam" style="--c1:#1f1235;--c2:#4c1d95"><b>NON-STEAM</b><small>${shortcuts.length} games</small></div>`);
            const groupTile = (kind, name, list) => `<div class="gr-ctile gr-cstudio" data-grp="${kind}" data-name="${esc(name)}"><div class="gr-ccol">${collage(list)}</div><div class="gr-cstudio-txt"><b>${esc(name)}</b><small>${list.length} games</small></div></div>`;
            const studios = G.studios.map(([n, l]) => groupTile("dev", n, l));
            const fr = G.franchises.map(([n, l]) => groupTile("fr", n, l));
            const pubs = G.publishers.map(([n, l]) => groupTile("pub", n, l));
            const usedPic = new Set();
            const pickPic = (l) => { const s = sortPlayed(l); const a = s.find((x) => !usedPic.has(x.appid) && heroUrl(x)) || s[0]; usedPic.add(a.appid); return a; };
            const genre = G.genres.map(([n, sub, l]) => { const a = pickPic(l); return `<div class="gr-ctile gr-cgenre" data-grp="genre" data-name="${esc(n)}"><img src="${esc(heroUrl(a) || coverUrl(a))}" alt=""><div class="gr-cgenre-txt"><b>${esc(n.toUpperCase())}</b><small>${esc(sub)} · ${l.length}</small></div></div>`; });
            const dec = G.decades.map(([n, l]) => { const a = pickPic(l); return `<div class="gr-ctile gr-cgenre" data-grp="dec" data-name="${esc(n)}"><img src="${esc(heroUrl(a) || coverUrl(a))}" alt=""><div class="gr-cgenre-txt"><b>${esc(n.toUpperCase())}</b><small>${l.length} games</small></div></div>`; });
            box.innerHTML = `${heroes.length ? `<div class="gr-chero">${heroSlides}<div class="gr-hdots">${dots}</div></div>` : ""}
                ${rowHtml("Continue Playing", "", cont, "wide")}
                ${rowHtml("Your Top 10", "most played", top10, "top")}
                ${rowHtml("Platforms", "", plat, "plat")}
                ${rowHtml("Studios", "developers you play the most", studios, "studio")}
                ${rowHtml("Franchises", "", fr, "studio")}
                ${rowHtml("Genres", "", genre, "genre")}
                ${rowHtml("Decades", "", dec, "genre")}
                ${rowHtml("Publishers", "", pubs, "studio")}
                ${Object.keys(m).length < 5 ? '<div class="gr-cload">Loading studios, genres and years from the Steam store…</div>' : ""}`;
            // groups → grid
            const groupList = (kind, name) => kind === "steam" ? ownedApps() : kind === "nonsteam" ? shortcuts
                : kind === "dev" ? G.studios.find((x) => x[0] === name)?.[1] : kind === "fr" ? G.franchises.find((x) => x[0] === name)?.[1]
                : kind === "pub" ? G.publishers.find((x) => x[0] === name)?.[1] : kind === "genre" ? G.genres.find((x) => x[0] === name)?.[2]
                : kind === "dec" ? G.decades.find((x) => x[0] === name)?.[1] : [];
            box.querySelectorAll("[data-grp]").forEach((t) => t.addEventListener("click", (e) => { e.stopPropagation();
                const k = t.dataset.grp, n = t.dataset.name || (k === "steam" ? "Steam" : "Non-Steam"); cineGrid(doc, n, groupList(k, n) || []); }));
            box.querySelectorAll("[data-play]").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation();
                try { SteamClient.Apps.RunGame(String(b.dataset.play), "", -1, 100); } catch { SteamUIStore.Navigate(`/library/app/${b.dataset.play}`); } }));
            box.querySelectorAll(".gr-arr").forEach((ar) => ar.addEventListener("click", (e) => { e.stopPropagation();
                const l = ar.parentElement.querySelector(".gr-crow-list");
                if (ar.classList.contains("r") && l.scrollLeft + l.clientWidth >= l.scrollWidth - 4) { l.scrollTo({ left: 0, behavior: "smooth" }); return; }
                l.scrollBy({ left: (ar.classList.contains("l") ? -1 : 1) * l.clientWidth * .85, behavior: "smooth" }); }));
            box.querySelectorAll(".gr-crow-list").forEach((l) => {
                const wrap = l.parentElement;
                const upd = () => { wrap.classList.toggle("at-start", l.scrollLeft < 4); wrap.classList.toggle("at-end", l.scrollLeft + l.clientWidth >= l.scrollWidth - 4); wrap.classList.toggle("no-scroll", l.scrollWidth <= l.clientWidth + 4); };
                l.addEventListener("scroll", upd, { passive: true }); setTimeout(upd, 300);
            });
            box.querySelectorAll(".gr-hlogo").forEach((im) => im.addEventListener("error", () => { im.remove(); }, { once: true }));
            box.querySelectorAll(".gr-hlogo").forEach((im) => im.addEventListener("load", () => { im.parentElement.classList.add("has-logo"); }, { once: true }));
            wireCine(box);
            try {
                const io = new IntersectionObserver((ents) => ents.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } }), { root: box, threshold: .12 });
                box.querySelectorAll(".gr-crow").forEach((r) => io.observe(r));
            } catch { box.querySelectorAll(".gr-crow").forEach((r) => r.classList.add("in")); }
            // hero: slow zoom + crossfade, dots, pause on hover
            let cur = 0, paused = false;
            // a game without a big background image is dropped from the hero
            box.querySelectorAll(".gr-hbg").forEach((im) => im.addEventListener("error", () => {
                const sl = im.closest(".gr-hslide"), i = sl.dataset.i;
                sl.remove(); box.querySelector(`.gr-hdots i[data-d="${i}"]`)?.remove();
                const all = box.querySelectorAll(".gr-hslide");
                all.forEach((x, k) => { x.dataset.i = k; }); box.querySelectorAll(".gr-hdots i").forEach((x, k) => { x.dataset.d = k; });
                if (sl.classList.contains("on")) go(0);
            }, { once: true }));
            const go = (i) => { const sl = box.querySelectorAll(".gr-hslide"), dt = box.querySelectorAll(".gr-hdots i"); if (!sl.length) return;
                cur = (i + sl.length) % sl.length; sl.forEach((x, k) => x.classList.toggle("on", k === cur)); dt.forEach((x, k) => x.classList.toggle("on", k === cur)); };
            box.querySelectorAll(".gr-hdots i").forEach((d) => d.addEventListener("click", (e) => { e.stopPropagation(); go(Number(d.dataset.d)); }));
            const hero = box.querySelector(".gr-chero");
            hero?.addEventListener("mouseenter", () => { paused = true; }); hero?.addEventListener("mouseleave", () => { paused = false; });
            clearInterval(cineHeroTimer);
            cineHeroTimer = setInterval(() => { if (!box.isConnected) { clearInterval(cineHeroTimer); return; } if (!paused) go(cur + 1); }, 9000);
            return box;
        }
        // ---------- 🎛️ Cinema dock: one bar at the bottom for the whole app (dim until you point at it) ----------
        const DOCK_SVG = {
            home: "M12 3 2 11h3v9h6v-6h2v6h6v-9h3z",
            library: "M4 4h4v16H4zm6 0h4v16h-4zm6.5 1.2 3.9-1 3.6 15.5-3.9 1z",
            store: "M7 4V3a5 5 0 0 1 10 0v1h3l-1 17H5L4 4h3zm2 0h6V3a3 3 0 0 0-6 0v1z",
            community: "M16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm-8 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm0 2c-2.7 0-8 1.3-8 4v3h16v-3c0-2.7-5.3-4-8-4zm8 0h-1c1.2.9 2 2.1 2 4v3h7v-3c0-2.7-5.3-4-8-4z",
            downloads: "M11 3h2v9.2l3.3-3.3 1.4 1.4L12 16l-5.7-5.7 1.4-1.4 3.3 3.3V3zM5 18h14v2H5z",
            stats: "M4 20V10h3v10H4zm6.5 0V4h3v16h-3zM17 20v-7h3v7h-3z",
            discover: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm4.5 5.5-3 6-6 3 3-6 6-3zM12 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2z",
            friends: "M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10zm0 2c-3.3 0-10 1.7-10 5v3h20v-3c0-3.3-6.7-5-10-5z",
            add: "M11 4h2v7h7v2h-7v7h-2v-7H4v-2h7z",
            settings: "M19.4 13a7.5 7.5 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.4 7.4 0 0 0-1.7-1L15 3h-4l-.4 2.9a7.4 7.4 0 0 0-1.7 1l-2.5-1-2 3.5L6.6 11a7.5 7.5 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1c.5.4 1.1.7 1.7 1L11 21h4l.4-2.9c.6-.3 1.2-.6 1.7-1l2.5 1 2-3.5-2.2-1.6zM13 15a3 3 0 1 1 0-6 3 3 0 0 1 0 6z",
        };
        const steamUrl = (u) => { try { SteamClient.URL.ExecuteSteamURL(u); } catch { } };
        const DOCK_ITEMS = [
            ["home", "Home", (doc) => SteamUIStore.Navigate("/library/home"), (p) => p === "/library/home"],
            ["library", "Library", (doc) => SteamUIStore.Navigate("/library/collections"), (p) => /^\/library\/(collection|app)/.test(p)],
            ["store", "Store", () => steamUrl("steam://store"), (p) => /^\/browser|store/.test(p)],
            ["community", "Community", () => steamUrl("steam://url/CommunityHome/"), () => false],
            ["downloads", "Downloads", (doc) => SteamUIStore.Navigate("/library/downloads"), (p) => p === "/library/downloads"],
            ["sep"],
            ["stats", "Stats", (doc) => openStats(doc, "stats"), () => false],
            ["discover", "Discover", (doc) => openStats(doc, "discover"), () => false],
            ["friends", "Friends", () => steamUrl("steam://open/friends"), () => false],
            ["add", "Add a game", (doc) => doc.querySelector('[class*="AddGameButton"]')?.click(), () => false],
            ["settings", "Settings", () => steamUrl("steam://open/settings"), () => false],
        ];
        function ensureDock(doc, cinema) {
            let d = doc.querySelector(".gr-dock");
            doc.documentElement.classList.toggle("gr-cinema-theme", !!cinema);
            // the store/community pages draw their own dock: never show two at once
            if (!cinema || inBigPicture() || /^\/browser/.test(uiPath().replace(/^\/routes/, ""))) { d?.remove(); return; }
            if (!d) {
                d = doc.createElement("nav");
                d.className = "gr-dock";
                d.innerHTML = DOCK_ITEMS.map(([k, label]) => k === "sep" ? '<i class="gr-dock-sep"></i>'
                    : `<a data-k="${k}" title="${label}"><svg viewBox="0 0 24 24" fill="currentColor"><path d="${DOCK_SVG[k]}"/></svg><span>${label}</span></a>`).join("");
                d.querySelectorAll("a").forEach((a) => a.addEventListener("click", (e) => {
                    e.stopPropagation();
                    const it = DOCK_ITEMS.find((x) => x[0] === a.dataset.k);
                    doc.querySelector(".gs-page")?.remove();
                    try { it[2](doc); } catch (err) { console.warn(LOG, "dock", err); }
                }));
                doc.body.appendChild(d);
            }
            const path = uiPath().replace(/^\/routes/, "");
            d.querySelectorAll("a").forEach((a) => { const it = DOCK_ITEMS.find((x) => x[0] === a.dataset.k); a.classList.toggle("on", !!it?.[3]?.(path)); });
        }

        let cineBuiltAt = 0, activeTheme = "", themeCheckedAt = 0;
        async function refreshActiveTheme() {
            if (Date.now() - themeCheckedAt < 8000) return;
            themeCheckedAt = Date.now();
            try { activeTheme = String(unquote(await Millennium.callServerMethod("game-ratings", "get_active_theme", {})) || ""); } catch { }
        }
        const isCinema = (doc) => { try { return getComputedStyle(doc.documentElement).getPropertyValue("--cinema-theme").trim() === "1"; } catch { return false; } };
        let cineKept = null, cineKeptAt = 0;
        function ensureCinema(doc) {
            const cinema = isCinema(doc);
            try { ensureDock(doc, cinema); } catch (e) { console.warn(LOG, "dock", e); }
            const onHome = uiPath().replace(/^\/routes/, "") === "/library/home";
            const on = cinema && onHome && !inBigPicture();
            const panel = doc.querySelector("._3xRRJfD2xy95i9NhJxLTp0>._3BFcmjAaMyP6GTPwc0VyWi");
            doc.documentElement.classList.toggle("gr-cine-mode", on);
            if (!on) { const c = doc.querySelector(".gr-cine"); if (c) { c.remove(); } panel?.classList.remove("gr-cine-on"); return; }
            if (!panel) return;
            panel.classList.add("gr-cine-on");
            const cur = panel.querySelector(":scope > .gr-cine");
            const metaReady = Object.keys(metaRead()).length >= 5;
            if (cur && cur.dataset.stale !== "1" && (cur.dataset.full === "1" || !metaReady)) return;
            // coming back to Home: put the page we already built back at once (rebuilt quietly when it gets old)
            if (!cur && cineKept && cineKept.ownerDocument === doc && Date.now() - cineKeptAt < 10 * 60 * 1000 && cineKept.dataset.stale !== "1") {
                panel.insertBefore(cineKept, panel.firstChild); cineKept.scrollTop = 0; return;
            }
            const box = buildCinema(doc);
            box.dataset.full = metaReady ? "1" : "0";
            cineKept = box; cineKeptAt = Date.now();
            if (cur) cur.replaceWith(box); else panel.insertBefore(box, panel.firstChild);
            if (!metaReady) ensureMeta().then(() => { const c = panel.querySelector(":scope > .gr-cine"); if (c) { c.dataset.full = "0"; c.dataset.stale = "1"; } if (cineKept) cineKept.dataset.stale = "1"; }).catch(() => { });
        }
        // switch the moment Steam changes page (before it draws the old Home)
        let cineHooked = false;
        function hookCineHistory() {
            if (cineHooked) return;
            const hs = [];
            try { if (MainWindowBrowserManager?.m_history?.listen) hs.push(MainWindowBrowserManager.m_history); } catch { }
            try { for (const w of SteamUIStore.WindowStore?.SteamUIWindows || []) if (w?.m_history?.listen && !hs.includes(w.m_history)) hs.push(w.m_history); } catch { }
            if (!hs.length) return;
            cineHooked = true;
            for (const h of hs) h.listen(() => {
                try { const d = uiPopup()?.m_popup?.document; if (d) { cineLastPath = uiPath(); ensureCinema(d); } } catch { }
            });
        }
        setInterval(hookCineHistory, 1000);
        // react to page changes within 0.1 s instead of waiting for the slow loop
        let cineLastPath = "";
        setInterval(() => {
            try {
                const p = uiPath();
                if (p === cineLastPath) return;
                cineLastPath = p;
                const d = uiPopup()?.m_popup?.document;
                if (d) { try { ensureStyle(d); } catch { } ensureCinema(d); }
            } catch { }
        }, 100);

        // ---------- your own rating + status ----------
        const getPersonal = __wrapped_callable__("get_personal");
        const setPersonal = __wrapped_callable__("set_personal");
        let MINE = {};
        async function loadPersonal() {
            try { let v = unquote(await getPersonal({})); MINE = typeof v === "string" ? JSON.parse(v || "{}") : (v || {}); } catch { MINE = {}; }
        }
        let mineSave = null;
        function savePersonal() {
            clearTimeout(mineSave);
            mineSave = setTimeout(() => { setPersonal({ a_json: JSON.stringify(MINE) }).catch(() => { }); }, 400);
        }
        const STATUSES = [["", "No status"], ["playing", "Playing"], ["finished", "Finished"], ["completed", "100% done"], ["dropped", "Dropped"], ["backlog", "Want to play"]];
        const STATUS_COLOR = { playing: "#66c0f4", finished: "#5fb832", completed: "#ffcc34", dropped: "#e0643c", backlog: "#b48cff" };

        function mineWidget(doc, appid) {
            const box = doc.createElement("div");
            box.className = "gr-mine";
            box.dataset.appid = String(appid);
            const cur = MINE[appid] || {};
            const stars = doc.createElement("div"); stars.className = "gr-stars";
            for (let i = 1; i <= 5; i++) {
                const st = doc.createElement("span");
                st.textContent = i <= (cur.stars || 0) ? "★" : "☆";
                st.className = i <= (cur.stars || 0) ? "on" : "";
                st.title = `${i} star${i > 1 ? "s" : ""}`;
                st.addEventListener("click", (e) => {
                    e.stopPropagation();
                    const m = MINE[appid] || {};
                    m.stars = m.stars === i ? 0 : i;     // click the same star again to clear
                    MINE[appid] = m; savePersonal(); refreshMine(doc, appid);
                });
                stars.appendChild(st);
            }
            const status = doc.createElement("div"); status.className = "gr-status";
            const sv = cur.status || "";
            status.textContent = (STATUSES.find((x) => x[0] === sv) || STATUSES[0])[1];
            if (sv) { status.style.color = STATUS_COLOR[sv]; status.style.borderColor = STATUS_COLOR[sv]; }
            status.title = "Click to change status";
            status.addEventListener("click", (e) => {
                e.stopPropagation();
                const m = MINE[appid] || {};
                const idx = STATUSES.findIndex((x) => x[0] === (m.status || ""));
                m.status = STATUSES[(idx + 1) % STATUSES.length][0];
                MINE[appid] = m; savePersonal(); refreshMine(doc, appid);
            });
            box.append(stars, status);
            return box;
        }
        function refreshMine(doc, appid) {
            const top = doc.querySelector(`div.${M.findModule((e) => e.TopCapsule)?.TopCapsule}`);
            if (!top) return;
            const old = top.querySelector(".gr-mine");
            if (!FEAT.myRating) { if (old) old.remove(); return; }
            const w = mineWidget(doc, appid);
            if (old && old.dataset.appid === String(appid) && old.innerHTML === w.innerHTML) return;
            if (old) old.remove();
            if (getComputedStyle(top).position === "static") top.style.position = "relative";
            top.appendChild(w);
        }

        // ---------- SG button (Easy SteamGrid) next to the game's buttons ----------
        const ART = [[0, "Cover"], [1, "Background"], [2, "Logo"], [3, "Wide cover"]];
        function closeSgMenu(doc) { doc.querySelectorAll(".gr-sgmenu, .gr-sgsub").forEach((e) => e.remove()); }

        // ---- "before my changes": the plugin keeps a copy of each game's images the first time its page opens ----
        const artSnapshot = __wrapped_callable__("art_snapshot");
        const artPrevInfo = __wrapped_callable__("art_previous_info");
        const artPrevChunk = __wrapped_callable__("art_previous_chunk");
        const accountId = () => { try { return String(BigInt(App.m_CurrentUser.strSteamID) - 76561197960265728n); } catch { return null; } };
        const snapped = new Set();
        function snapshotArt(appid) {
            if (snapped.has(appid)) return;
            snapped.add(appid);
            const acc = accountId();
            if (acc) artSnapshot({ a_account: acc, b_appid: appid }).catch(() => { });
        }
        // Steam cuts images over ~6 MB: shrink those (logos stay PNG for transparency)
        function shrinkB64(b64, ext, type) {
            return new Promise((resolve) => {
                const im = new Image();
                im.onload = () => {
                    let scale = Math.min(1, Math.sqrt(5.0e6 / (b64.length * 0.75)));
                    const out = type === 2 ? "image/png" : "image/jpeg";
                    for (let i = 0; i < 6; i++) {
                        const c = document.createElement("canvas");
                        c.width = Math.max(1, Math.round(im.naturalWidth * scale)); c.height = Math.max(1, Math.round(im.naturalHeight * scale));
                        c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
                        const data = c.toDataURL(out, 0.92).split(",")[1];
                        if (data.length * 0.75 < 5.5e6 || i === 5) return resolve({ b64: data, ext: type === 2 ? "png" : "jpg" });
                        scale *= 0.8;
                    }
                };
                im.onerror = () => resolve({ b64, ext });
                im.src = `data:image/${ext === "jpg" ? "jpeg" : ext};base64,${b64}`;
            });
        }
        async function restorePrevious(appid, types) {
            const acc = accountId();
            const info = parseRaw(await artPrevInfo({ a_account: acc, b_appid: appid })) || {};
            let restored = 0;
            for (const t of types) {
                const it = info[t];
                try {
                    if (!it) { await SteamClient.Apps.ClearCustomArtworkForApp(appid, t); continue; }
                    let b64 = "";
                    for (let i = 0; i < Math.ceil(it.size / 3145728); i++) b64 += unquote(await artPrevChunk({ a_account: acc, b_appid: appid, c_type: t, d_index: i })) || "";
                    let ext = it.ext === "jpeg" ? "jpg" : it.ext;
                    if (it.size > 6e6 || ext === "webp") ({ b64, ext } = await shrinkB64(b64, ext, t));
                    await SteamClient.Apps.ClearCustomArtworkForApp(appid, t);
                    await SteamClient.Apps.SetCustomArtworkForApp(appid, b64, ext, t);
                    restored++;
                } catch (e) { console.warn(LOG, "restore", appid, t, e); }
            }
            return restored;
        }

        const ART_PARTS = [[[0, 1, 2, 3], "All images"], [[0], "Cover"], [[1], "Background"], [[2], "Logo"], [[3], "Wide cover"]];
        function openSgSub(doc, menu, row, onPick) {
            doc.querySelectorAll(".gr-sgsub").forEach((e) => e.remove());
            menu.querySelectorAll(".gr-sgitem.open").forEach((e) => e.classList.remove("open"));
            row.classList.add("open");
            const sub = doc.createElement("div");
            sub.className = "gr-sgmenu gr-sgsub";
            for (const [types, label] of ART_PARTS) {
                const it = doc.createElement("div"); it.className = "gr-sgitem"; it.textContent = label;
                it.addEventListener("click", (e) => { e.stopPropagation(); closeSgMenu(doc); onPick(types, label); });
                sub.appendChild(it);
                if (types.length > 1) { const sp = doc.createElement("div"); sp.className = "gr-sgsep"; sub.appendChild(sp); }
            }
            sub.addEventListener("click", (e) => e.stopPropagation());
            doc.body.appendChild(sub);
            const mr = menu.getBoundingClientRect(), rr = row.getBoundingClientRect(), w = sub.offsetWidth, vw = doc.defaultView.innerWidth;
            sub.style.left = (mr.right + 6 + w <= vw ? mr.right + 6 : Math.max(8, mr.left - w - 6)) + "px";   // to the right when it fits
            sub.style.top = Math.max(8, rr.top - 6) + "px";
        }
        function openSgMenu(doc, btn, appid) {
            closeSgMenu(doc);
            const r = btn.getBoundingClientRect();
            const m = doc.createElement("div");
            m.className = "gr-sgmenu";
            const item = (label, fn, sub, desc, icon) => {
                const it = doc.createElement("div"); it.className = "gr-sgitem gr-sgbig" + (sub ? " gr-sghas" : "");
                it.innerHTML = `<i class="gr-sgic">${icon || ""}</i><span><b></b><small></small></span>${sub ? '<b class="gr-sgarrow">›</b>' : ""}`;
                it.querySelector("span b").textContent = label;
                it.querySelector("small").textContent = desc || "";
                if (sub) {
                    it.addEventListener("mouseenter", () => openSgSub(doc, m, it, sub));
                    it.addEventListener("click", (e) => { e.stopPropagation(); openSgSub(doc, m, it, sub); });
                } else {
                    it.addEventListener("mouseenter", () => { doc.querySelectorAll(".gr-sgsub").forEach((e) => e.remove()); m.querySelectorAll(".open").forEach((e) => e.classList.remove("open")); });
                    it.addEventListener("click", (e) => { e.stopPropagation(); closeSgMenu(doc); fn(); });
                }
                m.appendChild(it);
            };
            const header = () => doc.querySelector(`div.${M.findModule((e) => e.TopCapsule)?.TopCapsule}`);
            const title = doc.createElement("div"); title.className = "gr-sgtitle";
            title.textContent = appStore.GetAppOverviewByAppID(appid)?.display_name || "Images"; m.appendChild(title);
            item("Change images…", () => {
                snapshotArt(appid);
                // Easy SteamGrid opens its picker when the game's header is double-clicked
                const h = header(); if (h) h.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
            }, null, "Pick new art from SteamGridDB", "🎨");
            const sep = doc.createElement("div"); sep.className = "gr-sgsep"; m.appendChild(sep);
            item("Steam's original", null, async (types, label) => {
                for (const t of types) { try { await SteamClient.Apps.ClearCustomArtworkForApp(appid, t); } catch { } }
                toast(doc, `${label} → Steam's original`);
            }, "Remove custom art", "↺");
            item("Before my changes", null, async (types, label) => {
                toast(doc, "Restoring…");
                const n = await restorePrevious(appid, types);
                toast(doc, n ? `${label} restored` : `${label}: no earlier image saved, used Steam's original`);
            }, "The art you had before editing", "↶");
            m.addEventListener("click", (e) => e.stopPropagation());
            doc.body.appendChild(m);
            // leave room on the right for the submenu
            m.style.left = Math.max(8, Math.min(r.right - m.offsetWidth, doc.defaultView.innerWidth - m.offsetWidth - 200)) + "px";
            m.style.top = (r.bottom + 6) + "px";
            const off = (e) => { if (!e.target.closest?.(".gr-sgmenu")) { closeSgMenu(doc); doc.removeEventListener("mousedown", off, true); } };
            setTimeout(() => doc.addEventListener("mousedown", off, true), 0);
        }
        function toast(doc, text) {
            doc.querySelectorAll(".gr-toast").forEach((e) => e.remove());
            const t = doc.createElement("div"); t.className = "gr-toast"; t.textContent = text;
            doc.body.appendChild(t); setTimeout(() => t.remove(), 2500);
        }
        function ensureSgButton(doc, appid) {
            if (!FEAT.sgButton) { doc.querySelectorAll(".gr-sgbtn").forEach((e) => e.remove()); return; }
            const modBtns = M.findModule((e) => e.AppButtonsContainer);
            if (!modBtns) return;
            for (const wrap of doc.querySelectorAll(`div.${modBtns.AppButtonsContainer}`)) { addSgTo(doc, wrap, appid); try { addMapTo(doc, wrap, appid); wrap.querySelectorAll(":scope > .gr-modsbtn, :scope > .gr-musicbtn").forEach((x) => x.remove()); } catch (e) { console.warn(LOG, "map button", e); } }
        }
        const MAP_ICON = '<svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor"><path d="M15 5.1 9 3 3 5v16l6-2.1 6 2.1 6-2V3l-6 2.1zM10 5.4l4 1.4v11.8l-4-1.4V5.4zM5 6.4l3-1v11.8l-3 1V6.4zm14 11.2-3 1V6.8l3-1v11.8z"/></svg>';
        // a round button that copies the size/colour of Steam's own buttons but carries only our icon
        function iconButton(doc, wrap, icon, cls) {
            const modMenu = M.findModule((e) => e.MenuButtonContainer);
            const sample = modMenu && [...wrap.querySelectorAll(`div.${modMenu.MenuButtonContainer}`)].find((x) => !/gr-/.test(x.className) && x.getBoundingClientRect().width > 0);
            const inner = sample?.querySelector('[class*="MenuButton"]:not([class*="Container"])') || sample?.firstElementChild || sample;
            const cs = inner ? getComputedStyle(inner) : null, r = inner?.getBoundingClientRect();
            const b = doc.createElement("div");
            b.className = "gr-iconbtn " + cls;
            const bg = cs && cs.backgroundColor !== "rgba(0, 0, 0, 0)" ? cs.backgroundColor : "rgba(255,255,255,.08)";
            const ss = sample ? getComputedStyle(sample) : null;
            Object.assign(b.style, { width: (r?.width || 32) + "px", height: (r?.height || 32) + "px", borderRadius: cs?.borderRadius || "6px",
                background: bg, color: cs?.color || "#dfe3e8", marginLeft: ss?.marginLeft || "0", marginRight: ss && ss.marginRight !== "0px" ? ss.marginRight : "8px" });
            b.innerHTML = icon;
            return b;
        }
        function addMapTo(doc, wrap, appid) {
            const old = wrap.querySelector(":scope > .gr-mapbtn");
            if (!FEAT.mapButton) { old?.remove(); return; }
            if (old && old.dataset.appid === String(appid)) return;
            old?.remove();
            const b = iconButton(doc, wrap, MAP_ICON, "gr-mapbtn");
            b.dataset.appid = String(appid);
            b.title = "Interactive map";
            b.addEventListener("click", (e) => {
                e.stopPropagation(); e.preventDefault();
                const name = searchName(appStore.GetAppOverviewByAppID(appid)?.display_name || "");
                openLink("https://duckduckgo.com/?q=" + encodeURIComponent(`\\ ${name} interactive map`));   // first result: usually MapGenie
            }, true);
            const sg = wrap.querySelector(":scope > .gr-sgbtn");
            if (sg) sg.insertAdjacentElement("afterend", b); else wrap.insertBefore(b, wrap.firstChild);
        }
        // ---------- Mods / Soundtrack buttons: click = your default site, right-click = choose another ----------
        const MODS_ICON = '<svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor"><path d="M20.5 11H19V7a2 2 0 0 0-2-2h-4V3.5a2.5 2.5 0 0 0-5 0V5H4a2 2 0 0 0-2 2v3.8h1.5a2.7 2.7 0 0 1 0 5.4H2V20a2 2 0 0 0 2 2h3.8v-1.5a2.7 2.7 0 0 1 5.4 0V22H17a2 2 0 0 0 2-2v-4h1.5a2.5 2.5 0 0 0 0-5z"/></svg>';
        const MUSIC_ICON = '<svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor"><path d="M12 3v10.6A4 4 0 1 0 14 17V7h4V3h-6z"/></svg>';
        const ddgFirst = (q) => "https://duckduckgo.com/?q=" + encodeURIComponent("\\ " + q);   // jumps to the first result
        const LINK_SOURCES = {
            mods: { cls: "gr-modsbtn", feat: "modsButton", key: "game-ratings:mods-source", title: "Mods", icon: MODS_ICON, list: [
                ["nexus", "Nexus Mods", (g) => `https://www.nexusmods.com/search?keyword=${encodeURIComponent(g)}`],
                ["gamebanana", "GameBanana", (g) => ddgFirst(`site:gamebanana.com ${g}`)]] },
            music: { cls: "gr-musicbtn", feat: "musicButton", key: "game-ratings:music-source", title: "Soundtrack", icon: MUSIC_ICON, list: [
                ["spotify", "Spotify", (g) => `https://open.spotify.com/search/${encodeURIComponent(g + " soundtrack")}`],
                ["youtube", "YouTube", (g) => `https://www.youtube.com/results?search_query=${encodeURIComponent(g + " full soundtrack")}`],
                ["ytmusic", "YouTube Music", (g) => `https://music.youtube.com/search?q=${encodeURIComponent(g + " soundtrack")}`]] },
        };
        const gameName = (appid) => searchName(appStore.GetAppOverviewByAppID(appid)?.display_name || "");
        const linkSrc = (kind) => { const S = LINK_SOURCES[kind]; let v = null; try { v = localStorage.getItem(S.key); } catch { } return S.list.find((x) => x[0] === v) || S.list[0]; };
        function openLinkMenu(doc, btn, appid, kind) {
            closeSgMenu(doc);
            const S = LINK_SOURCES[kind], cur = linkSrc(kind)[0], name = gameName(appid);
            const r = btn.getBoundingClientRect();
            const m = doc.createElement("div");
            m.className = "gr-sgmenu";
            const t = doc.createElement("div"); t.className = "gr-sgtitle"; t.textContent = `${S.title} — open on`; m.appendChild(t);
            for (const [k, label, url] of S.list) {
                const it = doc.createElement("div");
                it.className = "gr-sgitem";
                it.textContent = (k === cur ? "✓  " : "      ") + label + (k === cur ? "  (default)" : "");
                it.addEventListener("click", (e) => { e.stopPropagation(); try { localStorage.setItem(S.key, k); } catch { } closeSgMenu(doc); openLink(url(name)); });
                m.appendChild(it);
            }
            m.addEventListener("click", (e) => e.stopPropagation());
            doc.body.appendChild(m);
            m.style.left = Math.max(8, Math.min(r.left, doc.defaultView.innerWidth - m.offsetWidth - 8)) + "px";
            m.style.top = (r.bottom + 6) + "px";
            const off = (e) => { if (!e.target.closest?.(".gr-sgmenu")) { closeSgMenu(doc); doc.removeEventListener("mousedown", off, true); } };
            setTimeout(() => doc.addEventListener("mousedown", off, true), 0);
        }
        function addKindBtn(doc, wrap, appid, kind) {
            const S = LINK_SOURCES[kind];
            const old = wrap.querySelector(`:scope > .${S.cls}`);
            if (!FEAT[S.feat]) { old?.remove(); return; }
            if (old && old.dataset.appid === String(appid)) return;
            old?.remove();
            const modMenu = M.findModule((e) => e.MenuButtonContainer);
            const sample = modMenu && wrap.querySelector(`div.${modMenu.MenuButtonContainer}:not(.gr-sgbtn):not(.gr-mapbtn):not(.gr-modsbtn):not(.gr-musicbtn)`);
            const b = sample ? sample.cloneNode(true) : doc.createElement("div");
            b.classList.add(S.cls);
            b.dataset.appid = String(appid);
            b.removeAttribute("role");
            const svgs = b.querySelectorAll("svg");
            if (svgs.length) { svgs[0].outerHTML = S.icon; for (const x of [...b.querySelectorAll("svg")].slice(1)) x.remove(); }
            else (b.firstElementChild || b).innerHTML = S.icon;
            b.addEventListener("mouseenter", () => { b.title = `${S.title}: ${linkSrc(kind)[1]} — right-click to change`; });
            b.addEventListener("click", (e) => { e.stopPropagation(); e.preventDefault(); openLink(linkSrc(kind)[2](gameName(appid))); }, true);
            b.addEventListener("contextmenu", (e) => { e.stopPropagation(); e.preventDefault(); openLinkMenu(doc, b, appid, kind); }, true);
            const prev = [...wrap.querySelectorAll(":scope > .gr-sgbtn, :scope > .gr-mapbtn, :scope > .gr-modsbtn, :scope > .gr-musicbtn")].pop();
            if (prev) prev.insertAdjacentElement("afterend", b); else wrap.insertBefore(b, wrap.firstChild);
        }
        function addSgTo(doc, wrap, appid) {
            const modMenu = M.findModule((e) => e.MenuButtonContainer);
            const old = wrap.querySelector(":scope > .gr-sgbtn");
            if (old && old.dataset.appid === String(appid)) return;
            if (old) old.remove();
            // look like the theme's own round buttons (gear / info / heart) by copying one
            const sample = modMenu && wrap.querySelector(`div.${modMenu.MenuButtonContainer}`);
            const b = sample ? sample.cloneNode(true) : doc.createElement("div");
            b.classList.add("gr-sgbtn");
            b.dataset.appid = String(appid);
            b.removeAttribute("role");
            const inner = b.firstElementChild || b;
            inner.innerHTML = '<span class="gr-sglabel">SG</span>';
            b.title = "SteamGrid images";
            b.addEventListener("click", (e) => { e.stopPropagation(); e.preventDefault(); openSgMenu(doc, b, appid); }, true);
            wrap.insertBefore(b, wrap.firstChild);
        }

        // ---------- achievement progress on covers ----------
        function decorateAchievements(doc, box, app) {
            const old = box.querySelector(":scope > .gr-ach");
            let pct = null;
            try {
                const c = window.appAchievementProgressCache;
                if (FEAT.coverAchievements && app && app.appid < 0x7fffffff && c?.BGameHasAchievements?.(app.appid)) {
                    const v = c.GetAchievementProgress(app.appid);
                    if (typeof v === "number" && v > 0) pct = Math.floor(v);
                }
            } catch { }
            if (pct == null) { if (old) old.remove(); return; }
            const text = `🏆 ${pct}%`;
            if (old && old.textContent === text) return;
            if (old) old.remove();
            const t = doc.createElement("div");
            t.className = "gr-ach" + (pct >= 100 ? " full" : "");
            t.title = `Achievements: ${pct}% unlocked`;
            t.textContent = text;
            // sit under the size pill when the game isn't installed
            if (box.querySelector(":scope > .gr-estpill")) t.style.top = "30px";
            makeRel(box);
            box.appendChild(t);
        }

        // ---------- STATS page (button under HOME in the library) ----------
        const ICONS = {
            update: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M11 3h2v9.2l3.3-3.3 1.4 1.4L12 16l-5.7-5.7 1.4-1.4 3.3 3.3V3zM5 18h14v2H5z"/></svg>',
            dice: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm2.5 3a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm9 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM12 10.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM7.5 15a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm9 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z"/></svg>',
            clock: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
            fire: '<svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor"><path d="M13.5 2s.9 3.1-1.4 5.9C10.4 10 9 11.4 9 13.6 9 15.5 10.4 17 12 17s3-1.4 3-3.2c0-1-.4-1.9-.9-2.6 2.3.9 4.4 3.3 4.4 6.1C18.5 20.5 15.6 23 12 23s-6.5-2.5-6.5-6c0-5.4 6.2-7.6 8-15z"/></svg>',
            pad: '<svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor"><path d="M7 7h10a5 5 0 0 1 4.9 6l-.9 4.2a2.3 2.3 0 0 1-3.9 1.1L14.7 16H9.3l-2.4 2.3A2.3 2.3 0 0 1 3 17.2L2.1 13A5 5 0 0 1 7 7zm1 3v1.5H6.5V13H8v1.5h1.5V13H11v-1.5H9.5V10H8zm7.5.5a1 1 0 1 0 0 2 1 1 0 0 0 0-2zm2 2a1 1 0 1 0 0 2 1 1 0 0 0 0-2z"/></svg>',
            trophy: '<svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor"><path d="M7 3h10v2h3v3a4 4 0 0 1-4 4h-.3A5 5 0 0 1 13 14.9V18h3v3H8v-3h3v-3.1A5 5 0 0 1 8.3 12H8a4 4 0 0 1-4-4V5h3V3zm0 4H6v1a2 2 0 0 0 1 1.7V7zm10 0v2.7A2 2 0 0 0 18 8V7h-1z"/></svg>',
            gem: '<svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor"><path d="M6 3h12l4 6-10 12L2 9l4-6zm1.2 2L4.8 8.6h4.1L10.3 5H7.2zm5.4 0l1.4 3.6h-4L11.4 5h1.2zm3.2 0l1.4 3.6h4.1L16.8 5h-1zM4.9 10.6l5.6 6.7-2.6-6.7H4.9zm5.2 0l1.9 5 1.9-5h-3.8zm6 0l-2.6 6.7 5.6-6.7h-3z"/></svg>',
            check: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.5"/></svg>'
        };
        const STATUS_LABEL = { playing: "Playing", finished: "Finished", completed: "100% done", dropped: "Dropped", backlog: "Want to play" };

        function gameImages(a) {
            const pick = (f) => { try { const v = f(); return Array.isArray(v) ? v[0] : v; } catch { return null; } };
            return {
                cover: pick(() => appStore.GetCustomVerticalCapsuleURLs(a)) || pick(() => appStore.GetVerticalCapsuleURLForApp(a)),
                wide: pick(() => appStore.GetCustomHeroImageURLs(a)) || pick(() => appStore.GetCustomLandcapeImageURLs(a)) || pick(() => appStore.GetVerticalCapsuleURLForApp(a)),
                icon: pick(() => appStore.GetIconURLForApp(a))
            };
        }

        // ---------- extras for the stats page ----------
        const getHistory = __wrapped_callable__("get_history");
        const setHistory = __wrapped_callable__("set_history");
        const getPrices = __wrapped_callable__("get_prices");
        const getStoreItems = __wrapped_callable__("get_store_items");
        const getAchRarity = __wrapped_callable__("get_ach_rarity");
        const getCurSettings = __wrapped_callable__("get_currency_settings");
        const getRateLib = __wrapped_callable__("get_rate");
        const parseRaw = (raw) => { let v = unquote(raw); if (typeof v === "string") { try { v = JSON.parse(v); } catch { v = null; } } return v; };
        const ownedApps = () => { try { return (collectionStore.allGamesCollection?.allApps || []).filter((a) => a.appid > 0 && a.appid < 0x7fffffff); } catch { return []; } };
        const todayKey = () => new Date().toISOString().slice(0, 10);

        // one snapshot of play time per day, so we can tell what you played this month
        let HISTORY = {};
        async function snapshotPlaytime() {
            try {
                HISTORY = parseRaw(await getHistory({})) || {};
                const k = todayKey();
                if (HISTORY[k]) return;   // keep the first snapshot of each day as that day's starting point
                const snap = {};
                for (const a of ownedApps()) if (a.minutes_playtime_forever > 0) snap[a.appid] = a.minutes_playtime_forever;
                if (!Object.keys(snap).length) return;
                HISTORY[k] = snap;
                const keys = Object.keys(HISTORY).sort();
                while (keys.length > 400) delete HISTORY[keys.shift()];
                await setHistory({ a_json: JSON.stringify(HISTORY) });
            } catch (e) { console.warn(LOG, "history", e); }
        }

        // the user's store country, from the wallet currency symbol (e.g. ₴ -> UA)
        function storeCountry() {
            const b = String(App?.m_CurrentUser?.strAccountBalance || "");
            const map = [["₴", "UA"], ["₺", "TR"], ["₽", "RU"], ["₹", "IN"], ["£", "GB"], ["€", "DE"], ["R$", "BR"], ["zł", "PL"], ["₸", "KZ"],
                ["₩", "KR"], ["¥", "CN"], ["SR", "SA"], ["AED", "AE"], ["KD", "KW"], ["QR", "QA"], ["CHF", "CH"], ["Rp", "ID"], ["RM", "MY"],
                ["₱", "PH"], ["฿", "TH"], ["₫", "VN"], ["₪", "IL"], ["CDN$", "CA"], ["A$", "AU"], ["NZ$", "NZ"], ["Mex$", "MX"], ["$", "US"]];
            for (const [sym, cc] of map) if (b.includes(sym)) return cc;
            return "US";
        }

        async function targetCurrency() {
            const c = parseRaw(await getCurSettings({})) || {};
            return c.to || "SAR";
        }
        async function rateTo(from, to) {
            if (from === to) return 1;
            const r = parseFloat(unquote(await getRateLib({ a_from: from, b_to: to })));
            return r > 0 ? r : null;
        }

        function monthRecap() {
            const keys = Object.keys(HISTORY).sort();
            if (!keys.length) return null;
            const monthStart = todayKey().slice(0, 8) + "01";
            // baseline = last snapshot before this month, else the first one this month
            const before = keys.filter((k) => k < monthStart);
            const baseKey = before.length ? before[before.length - 1] : keys[0];
            const base = HISTORY[baseKey] || {};
            const gains = [];
            for (const a of ownedApps()) {
                const d = (a.minutes_playtime_forever || 0) - (base[a.appid] || 0);
                if (d > 0) gains.push({ a, m: d });
            }
            gains.sort((x, y) => y.m - x.m);
            return { since: baseKey, partial: !before.length, total: gains.reduce((s, x) => s + x.m, 0), gains };
        }

        function cleanupList() {
            const cutoff = Date.now() / 1000 - 60 * 24 * 3600;
            return ownedApps().filter((a) => a.installed && Number(a.size_on_disk) > 0 && (a.rt_last_time_played || 0) < cutoff)
                .sort((x, y) => Number(y.size_on_disk) - Number(x.size_on_disk));
        }

        // easiest locked achievements (most players have them) in the games you play
        let huntCache = (() => { try { return JSON.parse(localStorage.getItem("game-ratings:hunt:v1") || "null"); } catch { return null; } })();
        const withTimeout = (pr, ms) => Promise.race([Promise.resolve(pr).catch(() => null), new Promise((r) => setTimeout(() => r(null), ms))]);
        // every game with achievements, closest to 100% first; click a game -> its remaining achievements, easiest first
        const huntGameCache = new Map();
        async function lockedAchievements(appid) {
            const hit = huntGameCache.get(appid);
            if (hit && Date.now() - hit.t < 30 * 60 * 1000) return hit.list;
            const r = await withTimeout(SteamClient.Apps.GetMyAchievementsForApp(String(appid)), 6000);
            if (!r) return null;
            const d = typeof r === "string" ? JSON.parse(r) : r;
            const locked = ((d?.data || d)?.rgAchievements || []).filter((x) => !x.bAchieved);
            if (locked.length && locked.every((x) => !x.flAchieved)) {
                let rc = {}; try { rc = JSON.parse(localStorage.getItem("game-ratings:rarity:v1") || "{}"); } catch { }
                let map = rc[appid]?.t > Date.now() - 7 * 864e5 ? rc[appid].m : null;
                if (!map) {
                    const j = parseRaw(await withTimeout(getAchRarity({ a_appid: appid }), 8000));
                    map = {};
                    for (const g of j?.achievementpercentages?.achievements || []) map[g.name] = parseFloat(g.percent) || 0;
                    rc[appid] = { t: Date.now(), m: map };
                    try { localStorage.setItem("game-ratings:rarity:v1", JSON.stringify(rc)); } catch { }
                }
                for (const x of locked) x.flAchieved = map[x.strID] || 0;
            }
            locked.sort((p, q) => (q.flAchieved || 0) - (p.flAchieved || 0));
            huntGameCache.set(appid, { t: Date.now(), list: locked });
            return locked;
        }
        async function fillHunt(page) {
            const sec = page.querySelector(".gs-hunt");
            try { installAchGuides(page.ownerDocument); } catch { }
            const ach = window.appAchievementProgressCache;
            const games = ownedApps().map((a) => {
                try { return ach?.BGameHasAchievements?.(a.appid) ? { a, p: Number(ach.GetAchievementProgress(a.appid)) || 0 } : null; } catch { return null; }
            }).filter((g) => g && g.p < 100).sort((x, y) => (y.p - x.p) || ((y.a.rt_last_time_played || 0) - (x.a.rt_last_time_played || 0)));
            const pct = (v) => v >= 10 || v === 0 ? Math.round(v) : v.toFixed(1);
            const rows = games.map(({ a, p }) => `<div class="gs-row gs-hgwrap" data-hg="${a.appid}">
                <div class="gs-hg"><img class="gs-icon" src="${esc(gameImages(a).icon || "")}" alt="">
                <div class="gs-rmain"><div class="gs-rname">${esc(a.display_name)}</div><div class="gs-hbar"><i style="width:${Math.max(2, p)}%"></i></div></div>
                <div class="gs-rval">${pct(p)}%</div><span class="gs-harrow">▾</span></div><div class="gs-hlist"></div></div>`);
            sec.innerHTML = `<div class="gs-h"><span class="gs-heart">🎯</span><span>Achievement hunter</span><em>${games.length} games · closest to 100% first · click a game for its easiest achievements left</em></div>
                ${rows.length ? more(rows, 3) : '<div class="gs-empty">Every game is at 100%! 🏆</div>'}`;
            sec.querySelectorAll(".gs-hg img").forEach((im) => im.addEventListener("error", () => { im.style.visibility = "hidden"; }, { once: true }));
            sec.querySelectorAll(".gs-hg").forEach((hg) => hg.addEventListener("click", async (e) => {
                e.stopPropagation();
                const wrap = hg.parentElement, list = wrap.querySelector(".gs-hlist"), appid = Number(wrap.dataset.hg);
                if (wrap.classList.toggle("open") === false) return;
                if (list.dataset.done) return;
                list.innerHTML = '<div class="gs-hload">loading…</div>';
                const locked = await lockedAchievements(appid).catch(() => null);
                if (!locked) { list.innerHTML = '<div class="gs-hload">Steam didn’t answer, click again in a moment</div>'; wrap.classList.remove("open"); return; }
                list.dataset.done = "1";
                const a = appStore.GetAppOverviewByAppID(appid);
                const img = (x) => /^https?:/.test(x.strImage || "") ? x.strImage : `https://cdn.cloudflare.steamstatic.com/steamcommunity/public/images/apps/${appid}/${x.strImage}`;
                const items = locked.map((x) => `<div class="gs-row gs-hunt-row" title="Click for a video guide"><img class="gs-icon" src="${esc(img(x))}" alt="${esc(x.strName)}">
                    <div class="gs-rmain"><div class="gs-rname">${x.bHidden ? "👁 " : ""}${esc(x.strName)}</div><div class="gs-hunt-sub">${esc(x.strDescription || "")}</div></div>
                    <div class="gs-rval">${x.flAchieved ? pct(x.flAchieved) + "%" : "—"}</div></div>`);
                list.innerHTML = `<div class="gs-hhead">${locked.length} left in ${esc(a?.display_name || "")} · easiest first · % of players who have it</div>${more(items, 3)}`;
                list.querySelectorAll("img").forEach((im) => im.addEventListener("error", () => { im.style.visibility = "hidden"; }, { once: true }));
            }));
        }
        function gatherStats() {
            let apps = [];
            try { apps = (collectionStore.allGamesCollection?.allApps || []).filter((a) => a.appid > 0 && a.appid < 0x7fffffff); } catch { }
            const ach = window.appAchievementProgressCache;
            const achOf = (a) => { try { if (ach?.BGameHasAchievements?.(a.appid)) { const v = ach.GetAchievementProgress(a.appid); return typeof v === "number" ? v : null; } } catch { } return null; };
            let total = 0, recent = 0, played = 0, achSum = 0, achN = 0;
            const rows = apps.map((a) => {
                const m = a.minutes_playtime_forever || 0, r = a.minutes_playtime_last_two_weeks || 0, p = achOf(a);
                total += m; recent += r; if (m > 0) played++;
                if (p != null && p > 0) { achSum += p; achN++; }
                return { a, m, r, p };
            });
            const platinum = rows.filter((x) => x.p != null && x.p >= 100).sort((x, y) => y.m - x.m);
            const almost = rows.filter((x) => x.p != null && x.p > 0 && x.p < 100).sort((x, y) => y.p - x.p);
            const top = rows.filter((x) => x.m > 0).sort((x, y) => y.m - x.m);
            const recentRows = rows.filter((x) => x.r > 0).sort((x, y) => y.r - x.r);
            let favorites = [];
            try {
                const fav = (collectionStore.userCollections || []).find((c) => c.m_strId === "favorite" || /^favou?rites$/i.test(c.m_strName || ""));
                favorites = (fav?.allApps || []).slice().sort((x, y) => (y.minutes_playtime_forever || 0) - (x.minutes_playtime_forever || 0));
            } catch { }
            const byStatus = {};
            for (const [id, v] of Object.entries(MINE)) {
                if (!v?.status) continue;
                const a = appStore.GetAppOverviewByAppID(Number(id));
                if (a) (byStatus[v.status] = byStatus[v.status] || []).push({ a, stars: v.stars || 0 });
            }
            return { owned: apps.length, played, total: total / 60, recent: recent / 60, achAvg: achN ? achSum / achN : 0,
                platinum, almost, top, recentRows, byStatus, favorites, never: apps.length - played };
        }

        function ring(pct, color) {
            const r = 22, c = 2 * Math.PI * r, off = c * (1 - Math.max(0, Math.min(1, pct / 100)));
            return `<svg width="56" height="56" viewBox="0 0 56 56"><circle cx="28" cy="28" r="${r}" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="6"/>
                <circle cx="28" cy="28" r="${r}" fill="none" stroke="${color}" stroke-width="6" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${off}" transform="rotate(-90 28 28)"/>
                <text x="28" y="32" text-anchor="middle" font-size="12" font-weight="800" fill="#fff">${Math.round(pct)}%</text></svg>`;
        }
        const esc = (t) => String(t || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
        const hrs = (h) => h >= 100 ? Math.round(h).toLocaleString() : (Math.round(h * 10) / 10).toLocaleString();

        function buildStatsPage(doc, mode) {
            const isStats = mode !== "discover";
            const S = gatherStats();
            const topGame = S.top[0]?.a;
            const heroImg = topGame ? gameImages(topGame).wide : "";
            const cards = [
                [ICONS.clock, "#66c0f4", hrs(S.total) + " h", "Total play time", ""],
                [ICONS.fire, "#ff7a50", hrs(S.recent) + " h", "Last 2 weeks", ""],
                [ICONS.pad, "#b48cff", `${S.played}<small> / ${S.owned}</small>`, "Games played", ring(S.owned ? 100 * S.played / S.owned : 0, "#b48cff")],
                [ICONS.trophy, "#e2c37e", Math.round(S.achAvg) + "%", "Avg. achievements", ring(S.achAvg, "#e2c37e")],
                [ICONS.gem, "#d6e4ff", S.platinum.length, "Platinum (100%)", ""],
                [ICONS.check, "#5fb832", (S.byStatus.finished?.length || 0) + (S.byStatus.completed?.length || 0), "Finished (your status)", ""],
            ].map(([ic, col, big, small, extra]) => `<div class="gs-card"><div class="gs-ic" style="color:${col};background:${col}1f">${ic}</div>
                <div class="gs-cv"><div class="gs-big">${big}</div><div class="gs-small">${small}</div></div>${extra ? `<div class="gs-ring">${extra}</div>` : ""}</div>`).join("");

            function monthHtml() {
                let R = monthRecap();
                const steam14 = rows14();
                if (!R || (R.partial && R.total < steam14.total)) {
                    // tracking only started this month: Steam's own "last two weeks" is the best number we have
                    R = { since: null, partial: true, fallback: true, total: steam14.total, gains: steam14.gains };
                }
                const monthName = new Date().toLocaleDateString("en-GB", { month: "long" });
                const top3 = R.gains.slice(0, 5).map((x) => `<div class="gs-row" data-appid="${x.a.appid}"><img class="gs-icon" src="${esc(gameImages(x.a).icon)}" alt="">
                    <div class="gs-rmain"><div class="gs-rname">${esc(x.a.display_name)}</div></div><div class="gs-rval">${x.m < 60 ? x.m + " min" : hrs(x.m / 60) + " h"}</div></div>`).join("");
                const label = R.fallback ? "Last 14 days" : `${monthName} so far`;
                const note = R.fallback ? `from Steam · full ${monthName} tracking began today, next month will be exact` : (R.partial ? "tracking since " + R.since : "");
                return `<div class="gs-sec gs-month"><div class="gs-h">${ICONS.clock}<span>${label}</span><em>${note}</em></div>
                    <div class="gs-mgrid"><div class="gs-mbig"><b>${hrs(R.total / 60)}</b><span>hours ${R.fallback ? "in 14 days" : "this month"}</span></div>
                    <div class="gs-mbig"><b>${R.gains.length}</b><span>games played</span></div>
                    <div class="gs-mbig"><b>${R.gains[0] ? esc(R.gains[0].a.display_name) : "—"}</b><span>your top game</span></div></div>
                    ${top3 || '<div class="gs-empty">Play something — this fills in as the month goes on.</div>'}</div>`;
            }
            function rows14() {
                const gains = ownedApps().filter((a) => (a.minutes_playtime_last_two_weeks || 0) > 0)
                    .map((a) => ({ a, m: a.minutes_playtime_last_two_weeks })).sort((x, y) => y.m - x.m);
                return { gains, total: gains.reduce((t, x) => t + x.m, 0) };
            }
            function cleanupHtml() {
                const list = cleanupList();
                const GB = 1024 ** 3;
                const total = list.reduce((s, a) => s + Number(a.size_on_disk), 0);
                const rows = list.map((a) => { const last = a.rt_last_time_played ? new Date(a.rt_last_time_played * 1000).toLocaleDateString("en-GB", { month: "short", year: "numeric" }) : "never";
                    return `<div class="gs-row" data-appid="${a.appid}"><img class="gs-icon" src="${esc(gameImages(a).icon)}" alt=""><div class="gs-rmain"><div class="gs-rname">${esc(a.display_name)}</div>
                    <div class="gs-rsub">last played: ${last}</div></div><div class="gs-rval">${(Number(a.size_on_disk) / GB).toFixed(1)} GB</div></div>`; });
                return `<div class="gs-sec"><div class="gs-h">🧹<span>Free up space</span><em>${list.length ? (total / GB).toFixed(0) + " GB in games you haven't played for 2+ months" : ""}</em></div>
                    ${more(rows, 5) || '<div class="gs-empty">Nothing to clean — you play everything you have installed 👍</div>'}</div>`;
            }
            const cover = (a, badge) => { const im = gameImages(a); return `<div class="gs-cover" data-appid="${a.appid}" title="${esc(a.display_name)}">
                <img src="${esc(im.cover)}" alt="">${badge || ""}<div class="gs-cname">${esc(a.display_name)}</div></div>`; };
            const platBadge = `<div class="gs-plat">${ICONS.trophy}<span>PLATINUM</span></div>`;
            const maxM = S.top[0]?.m || 1;
            const topRows = S.top.map((x, i) => { const im = gameImages(x.a); return `<div class="gs-row" data-appid="${x.a.appid}">
                <div class="gs-rank">${i + 1}</div><img class="gs-thumb" src="${esc(im.wide)}" alt="">
                <div class="gs-rmain"><div class="gs-rname">${esc(x.a.display_name)}</div><div class="gs-bar"><span style="width:${Math.max(3, 100 * x.m / maxM)}%"></span></div></div>
                <div class="gs-rval">${hrs(x.m / 60)} h</div></div>`; });
            const almostRows = S.almost.map((x) => { const im = gameImages(x.a); return `<div class="gs-row" data-appid="${x.a.appid}">
                <img class="gs-icon" src="${esc(im.icon)}" alt=""><div class="gs-rmain"><div class="gs-rname">${esc(x.a.display_name)}</div>
                <div class="gs-bar gold"><span style="width:${x.p}%"></span></div></div><div class="gs-rval gold">${Math.floor(x.p)}%</div></div>`; });
            const recentRows = S.recentRows.map((x) => { const im = gameImages(x.a); return `<div class="gs-row" data-appid="${x.a.appid}">
                <img class="gs-icon" src="${esc(im.icon)}" alt=""><div class="gs-rmain"><div class="gs-rname">${esc(x.a.display_name)}</div></div>
                <div class="gs-rval">${x.r < 60 ? x.r + " min" : hrs(x.r / 60) + " h"}</div></div>`; });
            // show the first N, then a "Show more" button that reveals the rest in steps
            const more = (arr, n, cls) => {
                if (!arr.length) return "";
                const html = arr.map((h, i) => i < n ? h : h.replace(/^<div class="(gs-row|gs-cover)/, '<div class="$1 gs-hide')).join("");
                return `<div class="${cls || ""}">${html}</div>` + (arr.length > n ? `<div class="gs-ctrl" data-step="${n}">
                    <div class="gs-more">Show more <span>(${arr.length - n})</span></div><div class="gs-less gs-hide">Show less</div></div>` : "");
            };
            const favBadge = `<div class="gs-fav">❤</div>`;
            const statusBlocks = Object.entries(STATUS_LABEL).filter(([k]) => S.byStatus[k]?.length).map(([k, label]) =>
                `<div class="gs-sub">${label} <b style="color:${STATUS_COLOR[k]}">${S.byStatus[k].length}</b></div><div class="gs-covers">${S.byStatus[k].map((x) =>
                    cover(x.a, x.stars ? `<div class="gs-stars">${"★".repeat(x.stars)}</div>` : "")).join("")}</div>`).join("");

            const page = doc.createElement("div");
            page.className = "gs-page";
            const heroStats = `<div class="gs-hero">${heroImg ? `<img src="${esc(heroImg)}" alt="">` : ""}<div class="gs-hero-shade"></div>
                    <div class="gs-hero-txt"><div class="gs-kicker">YOUR GAMING STATS</div><div class="gs-title">${hrs(S.total)} hours played</div>
                    <div class="gs-subtitle">${S.played} games played · ${S.platinum.length} platinum · ${S.never} still waiting in your library</div></div>
                    <div class="gs-pickbtn" data-go="discover">🧭 Discover</div>

                    <div class="gs-close" title="Close">✕</div></div>`;
            const discImg = (S.recentRows[0] && gameImages(S.recentRows[0].a).wide) || heroImg;
            const heroDisc = `<div class="gs-hero gs-hero-sm">${discImg ? `<img src="${esc(discImg)}" alt="">` : ""}<div class="gs-hero-shade"></div>
                    <div class="gs-hero-txt"><div class="gs-kicker">DISCOVER</div><div class="gs-title">What's next?</div>
                    <div class="gs-subtitle">Something to play tonight, free games, deals on your wishlist and space to free up</div></div>
                    <div class="gs-pickbtn" data-go="stats">📊 Stats</div>
                    <div class="gs-close" title="Close">✕</div></div>`;
            page.innerHTML = `<div class="gs-inner">
                ${isStats ? heroStats : heroDisc}
                ${isStats ? `<div class="gs-cards">${cards}</div>` : ""}
                ${!isStats && FEAT.randomPick ? '<div class="gs-pick-slot"></div>' : ""}
                ${isStats && FEAT.monthRecap ? monthHtml() : ""}
                ${!isStats && FEAT.epicFree ? '<div class="gs-sec gs-async" data-kind="epic"><div class="gs-h"><span class="gs-heart">🎁</span><span>Free on Epic this week</span><em>loading…</em></div></div>' : ""}
                ${!isStats && FEAT.wishSales ? '<div class="gs-sec gs-async" data-kind="wish"><div class="gs-h"><span class="gs-heart">🏷️</span><span>Wishlist on sale</span><em>loading…</em></div></div>' : ""}
                ${!isStats && FEAT.achHunter ? '<div class="gs-sec gs-hunt"><div class="gs-h"><span class="gs-heart">🎯</span><span>Achievement hunter</span><em>loading…</em></div></div>' : ""}
                ${!isStats && FEAT.cleanup ? cleanupHtml() : ""}
                ${isStats ? statsBody() : ""}
                ${isStats && FEAT.libValue ? '<div class="gs-sec gs-async" data-kind="value"><div class="gs-h">' + ICONS.gem + '<span>Library value</span><em>loading…</em></div></div>' : ""}
            </div>`;
            function statsBody() { return `
                ${S.platinum.length ? `<div class="gs-sec"><div class="gs-h">${ICONS.gem}<span>Platinum games</span><em>${S.platinum.length} · 100% achievements</em></div>${more(S.platinum.map((x) => cover(x.a, platBadge)), 14, "gs-covers")}</div>` : ""}
                <div class="gs-sec"><div class="gs-h"><span class="gs-heart">❤</span><span>Favorites</span><em>${S.favorites.length ? S.favorites.length + " games" : ""}</em></div>${S.favorites.length
                    ? more(S.favorites.map((a) => cover(a, favBadge)), 14, "gs-covers")
                    : '<div class="gs-empty">No favorites yet — right-click any game in your library → <b>Add to Favorites</b>.</div>'}</div>
                <div class="gs-cols">
                    <div class="gs-sec"><div class="gs-h">${ICONS.fire}<span>Most played</span><em>${topRows.length} games</em></div>${more(topRows, 10) || '<div class="gs-empty">No play time yet</div>'}</div>
                    <div>
                        <div class="gs-sec"><div class="gs-h">${ICONS.trophy}<span>Almost platinum</span><em>${almostRows.length} games · closest to 100% first</em></div>${more(almostRows, 5) || '<div class="gs-empty">No games close to 100% yet</div>'}</div>
                        <div class="gs-sec"><div class="gs-h">${ICONS.clock}<span>Last 2 weeks</span></div>${more(recentRows, 3) || '<div class="gs-empty">Nothing played in the last 2 weeks</div>'}</div>
                    </div>
                </div>
                ${statusBlocks ? `<div class="gs-sec"><div class="gs-h">${ICONS.check}<span>Your lists</span><em>from the ★ and status on game pages</em></div>${statusBlocks}</div>` : ""}`; }
            const onKey = (e) => { if (e.key === "Escape") close(); };
            const close = () => { page.remove(); doc.removeEventListener("keydown", onKey); };
            fillAsync(page).catch((e) => console.warn(LOG, "stats extras", e));
            page.querySelector(".gs-pickbtn")?.addEventListener("click", (e) => { e.stopPropagation(); close(); openStats(doc, e.currentTarget.dataset.go); });
            if (!isStats && page.querySelector(".gs-pick-slot")) showPick(page, S);
            if (!isStats && page.querySelector(".gs-hunt")) fillHunt(page).catch((e) => console.warn(LOG, "hunter", e));
            page.querySelector(".gs-close").addEventListener("click", close);
            page.addEventListener("click", (e) => {
                if (e.target === page) return close();
                const btn = e.target.closest(".gs-more, .gs-less");
                if (btn) {
                    const ctrl = btn.parentElement, list = ctrl.previousElementSibling;
                    const step = Number(ctrl.dataset.step) || 10;
                    const reveal = ctrl.dataset.reveal === "all" ? Infinity : step;   // some lists open everything at once
                    const items = [...list.children];
                    const moreBtn = ctrl.querySelector(".gs-more"), lessBtn = ctrl.querySelector(".gs-less");
                    if (btn.classList.contains("gs-more")) {
                        items.filter((el) => el.classList.contains("gs-hide")).slice(0, reveal).forEach((el) => el.classList.remove("gs-hide"));
                    } else {
                        items.forEach((el, i) => el.classList.toggle("gs-hide", i >= step));
                        ctrl.scrollIntoView({ block: "nearest", behavior: "smooth" });
                    }
                    const left = items.filter((el) => el.classList.contains("gs-hide")).length;
                    moreBtn.classList.toggle("gs-hide", left === 0);
                    moreBtn.querySelector("span").textContent = `(${left})`;
                    lessBtn.classList.toggle("gs-hide", items.length - left <= step);
                    return;
                }
                const ep = e.target.closest("[data-epic]");
                if (ep) { openLink(ep.dataset.epic); return; }
                const st = e.target.closest("[data-store]");
                if (st) {
                    close();
                    try { SteamClient.URL.ExecuteSteamURL("steam://store/" + st.dataset.store); }
                    catch { openLink("https://store.steampowered.com/app/" + st.dataset.store + "/"); }
                    return;
                }
                const g = e.target.closest("[data-appid]");
                if (g) { close(); try { SteamUIStore.Navigate(`${inBigPicture() ? "/routes" : ""}/library/app/${g.dataset.appid}`); } catch { } }
            });
            doc.addEventListener("keydown", onKey);
            page.querySelectorAll("img").forEach((im) => im.addEventListener("error", () => { im.style.visibility = "hidden"; }, { once: true }));
            return page;
        }

        const libPath = () => uiPath().replace(/^\/routes/, "");
        function showPick(page, S) {
            const slot = page.querySelector(".gs-pick-slot");
            const mode = diceMode();
            const { pool, a } = diceRoll(mode);
            const why = diceInfo(a || {});
            const tabs = `<div class="gs-toggle gs-pick-tabs"><div class="gs-tg${mode === "all" ? " on" : ""}" data-dm="all">All games</div><div class="gs-tg${mode === "unplayed" ? " on" : ""}" data-dm="unplayed">Not played</div></div>`;
            const wire = () => slot.querySelectorAll("[data-dm]").forEach((t) => t.addEventListener("click", (e) => { e.stopPropagation(); setDiceMode(t.dataset.dm); showPick(page, S); }));
            if (!a) { slot.innerHTML = `<div class="gs-sec">${tabs}<div class="gs-empty">You have played everything! 🏆</div></div>`; wire(); return; }
            const im = gameImages(a);
            slot.innerHTML = `<div class="gs-sec gs-pick"><img class="gs-pick-img" src="${esc(im.wide)}" alt=""><div class="gs-pick-shade"></div>
                <div class="gs-pick-txt"><div class="gs-kicker">🎲 TONIGHT, PLAY…</div><div class="gs-pick-name">${esc(a.display_name)}</div>
                <div class="gs-subtitle">${why} · ${pool.length} games to choose from</div>
                <div class="gs-pick-btns"><div class="gs-pick-open" data-appid="${a.appid}">Open game</div><div class="gs-pick-again">Pick again</div></div></div>${tabs}</div>`;
            wire();
            slot.querySelector(".gs-pick-again").addEventListener("click", (e) => { e.stopPropagation(); showPick(page, S); });
        }

        const more = (arr, n, cls) => {
            if (!arr.length) return "";
            const html = arr.map((h, i) => i < n ? h : h.replace(/^<(div|a) class="(gs-row|gs-cover|gs-sale)/, '<$1 class="$2 gs-hide')).join("");
            return `<div class="${cls || ""}">${html}</div>` + (arr.length > n ? `<div class="gs-ctrl" data-step="${n}">
                <div class="gs-more">Show more <span>(${arr.length - n})</span></div><div class="gs-less gs-hide">Show less</div></div>` : "");
        };
        async function fillAsync(page) {
            const cur = await targetCurrency();
            const fmtMoney = (v) => `${v >= 100 ? Math.round(v).toLocaleString() : v.toFixed(2)} ${cur}`;
            // library value (Saudi store prices, converted to your currency)
            const valSec = page.querySelector('.gs-async[data-kind="value"]');
            if (valSec) {
                let cache = null; try { cache = JSON.parse(localStorage.getItem("game-ratings:libvalue:v3") || "null"); } catch { }
                if (!cache || Date.now() - cache.t > 7 * 24 * 3600 * 1000) {
                    const ids = ownedApps().map((a) => a.appid);
                    let sum = 0, count = 0, full = 0; const per = {}, perFull = {};
                    for (let i = 0; i < ids.length; i += 90) {
                        const j = parseRaw(await getPrices({ a_ids: ids.slice(i, i + 90).join(","), b_cc: "sa" }));
                        for (const [id, v] of Object.entries(j || {})) {
                            const po = v?.data?.price_overview;
                            if (po?.final) { sum += po.final / 100; count++; per[id] = po.final / 100; perFull[id] = (po.initial || po.final) / 100; full += perFull[id]; }
                        }
                    }
                    cache = { t: Date.now(), sum, count, per, perFull, full };
                    try { localStorage.setItem("game-ratings:libvalue:v3", JSON.stringify(cache)); } catch { }
                }
                // currency of this section: your chosen one, or another picked right here (remembered)
                let vcur = cur;
                try { vcur = localStorage.getItem("game-ratings:libvalue-cur") || cur; } catch { }
                let rate = (await rateTo("SAR", vcur)) || 1;
                if (rate === 1 && vcur !== "SAR") vcur = "SAR";
                const vMoney = (v) => `${v >= 100 ? Math.round(v).toLocaleString() : v.toFixed(2)} ${vcur}`;
                const CURS = [...new Set([cur, "SAR", "USD", "EUR", "GBP", "AED", "KWD", "QAR", "BHD", "OMR", "EGP", "UAH", "TRY", "JPY"])];
                let vmode = "sale";
                const hours = ownedApps().reduce((t, a) => t + (a.minutes_playtime_forever || 0), 0) / 60;
                const draw = (mode) => {
                    vmode = mode;
                    const fmtMoney = vMoney;
                    const full = mode === "full";
                    const prices = full ? (cache.perFull || cache.per) : cache.per;
                    const value = (full ? (cache.full || cache.sum) : cache.sum) * rate;
                    const rowsArr = Object.entries(prices).sort((x, y) => y[1] - x[1])
                        .map(([id, v]) => { const a = appStore.GetAppOverviewByAppID(Number(id)); return a ? `<div class="gs-row" data-appid="${id}"><img class="gs-icon" src="${esc(gameImages(a).icon)}" alt="">
                            <div class="gs-rmain"><div class="gs-rname">${esc(a.display_name)}</div></div><div class="gs-rval">${fmtMoney(v * rate)}</div></div>` : ""; }).filter(Boolean);
                    valSec.innerHTML = `<div class="gs-h">${ICONS.gem}<span>Library value</span><em>approximate · Saudi store · ${cache.count} paid games</em>
                        <select class="gs-vcur" title="Show the value in another currency">${CURS.map((c) => `<option value="${c}"${c === vcur ? " selected" : ""}>${c}</option>`).join("")}</select>
                        <div class="gs-toggle"><div class="gs-tg${full ? "" : " on"}" data-vmode="sale">With sales</div><div class="gs-tg${full ? " on" : ""}" data-vmode="full">Full price</div></div></div>
                        <div class="gs-mgrid"><div class="gs-mbig"><b>${fmtMoney(value)}</b><span>your library is worth ${full ? "at full price" : "today"}</span></div>
                        <div class="gs-mbig"><b>${hours ? fmtMoney(value / hours) : "—"}</b><span>per hour played</span></div>
                        <div class="gs-mbig"><b>${fmtMoney(cache.count ? value / cache.count : 0)}</b><span>average game</span></div></div>
                        <div class="gs-sub">All your paid games, most expensive first (${full ? "full price" : "today's price"})</div>${more(rowsArr, 5)}`;
                    valSec.querySelectorAll("[data-vmode]").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); draw(b.dataset.vmode); }));
                    const sel = valSec.querySelector(".gs-vcur");
                    sel.addEventListener("click", (e) => e.stopPropagation());
                    sel.addEventListener("change", async () => {
                        const want = sel.value, r = await rateTo("SAR", want);
                        if (!r) { sel.value = vcur; return; }
                        vcur = want; rate = r;
                        try { localStorage.setItem("game-ratings:libvalue-cur", want); } catch { }
                        draw(vmode);
                    });
                    valSec.querySelectorAll("img").forEach((im) => im.addEventListener("error", () => { im.style.visibility = "hidden"; }, { once: true }));
                };
                draw("sale");
            }
            // free Epic games this week
            const eSec = page.querySelector('.gs-async[data-kind="epic"]');
            if (eSec) {
                const games = (await epicGames()) || [];
                const cards = games.map((g) => {
                    const until = g.until ? new Date(g.until).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "";
                    return `<a class="gs-sale" data-epic="${esc(g.url)}"><img src="${esc(g.img || "")}" alt=""><div class="gs-sale-b"><div class="gs-rname">${esc(g.title)}</div>
                        <div><span class="gs-sale-pct">FREE</span> until ${until}</div></div></a>`;
                });
                eSec.innerHTML = `<div class="gs-h"><span class="gs-heart">🎁</span><span>Free on Epic this week</span><em>click to claim in the Epic Games Store</em></div>
                    ${cards.length ? `<div class="gs-sales">${cards.join("")}</div>` : '<div class="gs-empty">No free games found right now.</div>'}`;
            }
            // wishlist on sale (your store's prices)
            const wSec = page.querySelector('.gs-async[data-kind="wish"]');
            if (wSec) {
                let ids = [];
                try { const r = await fetch("https://store.steampowered.com/dynamicstore/userdata/", { credentials: "include" }); ids = (await r.json()).rgWishlist || []; } catch { }
                const cc = storeCountry();
                const items = [];
                for (let i = 0; i < ids.length; i += 50) {
                    const j = parseRaw(await getStoreItems({ a_ids: ids.slice(i, i + 50).join(","), b_cc: cc }));
                    for (const it of j?.response?.store_items || []) {
                        const bp = it.best_purchase_option;
                        if (bp?.discount_pct > 0) items.push({ id: it.appid, name: it.name, pct: bp.discount_pct, price: bp.formatted_final_price, orig: bp.formatted_original_price, cents: Number(bp.final_price_in_cents) || 0,
                            img: it.assets?.header ? `https://shared.steamstatic.com/store_item_assets/steam/apps/${it.appid}/${it.assets.header}` : "" });
                    }
                }
                items.sort((x, y) => y.pct - x.pct);
                const CC_CUR = { UA: "UAH", RU: "RUB", IN: "INR", GB: "GBP", DE: "EUR", BR: "BRL", PL: "PLN", KZ: "KZT", KR: "KRW", CN: "CNY", SA: "SAR", AE: "AED",
                    KW: "KWD", QA: "QAR", CH: "CHF", ID: "IDR", MY: "MYR", PH: "PHP", TH: "THB", VN: "VND", IL: "ILS", CA: "CAD", AU: "AUD", NZ: "NZD", MX: "MXN", US: "USD", TR: "USD" };
                const from = CC_CUR[cc] || "USD", to = await targetCurrency();
                const r = from === to ? null : await rateTo(from, to).catch(() => null);
                const conv = (c) => r && c ? `<span class="gs-sale-conv">≈ ${(c / 100 * r) >= 100 ? Math.round(c / 100 * r) : (c / 100 * r).toFixed(2)} ${to}</span>` : "";
                const cards = items.map((x) => `<a class="gs-sale" data-store="${x.id}"><img src="${esc(x.img)}" alt=""><div class="gs-sale-b">
                    <div class="gs-rname">${esc(x.name)}</div><div><span class="gs-sale-pct">-${x.pct}%</span> <s>${esc(x.orig || "")}</s> <b>${esc(x.price || "")}</b> ${conv(x.cents)}</div></div></a>`);
                wSec.innerHTML = `<div class="gs-h"><span class="gs-heart">🏷️</span><span>Wishlist on sale</span><em>${ids.length ? items.length + " of " + ids.length + " wishlist games discounted" : "wishlist not available"}</em></div>
                    ${items.length ? more(cards, 6, "gs-sales") : '<div class="gs-empty">Nothing from your wishlist is on sale right now.</div>'}`;
                wSec.querySelectorAll("img").forEach((im) => im.addEventListener("error", () => { im.style.visibility = "hidden"; }, { once: true }));
            }
        }

        async function openStats(doc, mode) {
            ensureStyle(doc);
            doc.querySelector(".gs-page")?.remove();
            if (!libPath().startsWith("/library")) {
                // the store/community are drawn above the library: go to the library first
                try { SteamUIStore.Navigate(inBigPicture() ? "/routes/library/home" : "/library/home"); } catch { }
                for (let i = 0; i < 20 && !libPath().startsWith("/library"); i++) await new Promise((r) => setTimeout(r, 100));
                await new Promise((r) => setTimeout(r, 250));
            }
            doc.body.appendChild(buildStatsPage(doc, mode || "stats"));
        }

        function addStatsToLibraryMenu() {
            if (!FEAT.statsPage) return;
            let pops = [];
            try { pops = [...(g_PopupManager.GetPopups?.() || [])]; } catch { return; }
            for (const pp of pops) {
                if (!/^contextmenu/.test(pp.m_strName || "")) continue;
                const d = pp.m_popup?.document;
                const box = d?.querySelector(".contextMenuContents");
                if (!box || box.querySelector(".gr-stats-mi")) continue;
                const items = [...box.children];
                const names = items.map((e) => (e.textContent || "").trim().toLowerCase());
                if (!(names.includes("home") && names.includes("collections") && names.includes("downloads"))) continue;
                const src = items[names.indexOf("downloads")];
                const mk = (label, mode) => {
                    const el = src.cloneNode(true);
                    el.classList.add("gr-stats-mi");
                    el.textContent = label;
                    el.addEventListener("click", (e) => {
                        e.stopPropagation();
                        try {
                            const main = uiPopup();
                            openStats(main.m_popup.document, mode);
                            main.m_popup.focus();   // the hover menu closes when it loses focus
                        } catch (err) { console.error(LOG, err); }
                    });
                    return el;
                };
                box.appendChild(mk("Stats", "stats"));
                box.appendChild(mk("Discover", "discover"));
            }
        }
        setInterval(() => { try { addStatsToLibraryMenu(); } catch { } }, 200);

        // ---------- 🎲 random game (two modes: all my games / games I never played) ----------
        const DICE_KEY = "game-ratings:dice-mode";
        const diceMode = () => { try { return localStorage.getItem(DICE_KEY) === "unplayed" ? "unplayed" : "all"; } catch { return "all"; } };
        const setDiceMode = (m) => { try { localStorage.setItem(DICE_KEY, m); } catch { } };
        function dicePool(mode) {
            let all = [];
            try { all = (collectionStore.allGamesCollection?.allApps || []).filter((a) => a.appid > 0); } catch { }
            if (mode === "unplayed") return all.filter((a) => a.appid < 0x7fffffff && !a.minutes_playtime_forever);
            return all;
        }
        let diceLast = 0;
        function diceRoll(mode) {
            const pool = dicePool(mode);
            if (!pool.length) return { pool, a: null };
            let a = pool[Math.floor(Math.random() * pool.length)];
            if (pool.length > 1 && a.appid === diceLast) a = pool[(pool.indexOf(a) + 1) % pool.length];
            diceLast = a.appid;
            return { pool, a };
        }
        const diceInfo = (a) => {
            const m = a.minutes_playtime_forever || 0;
            if (!m) return a.appid > 0x7fffffff ? "Non-Steam game" : "Never played";
            const h = m >= 60 ? `${Math.round(m / 60)} h played` : `${m} min played`;
            const last = a.rt_last_time_played ? " · last played " + new Date(a.rt_last_time_played * 1000).toLocaleDateString("en-GB", { month: "short", year: "numeric" }) : "";
            return h + last;
        };
        function closeDice(doc) { doc.querySelector(".gr-dice-pop")?.remove(); }
        function openDice(doc, anchor) {
            closeDice(doc);
            ensureStyle(doc);
            const pop = doc.createElement("div");
            pop.className = "gr-dice-pop";
            const r = anchor?.getBoundingClientRect?.();
            if (r) { pop.style.left = Math.max(8, r.left) + "px"; pop.style.top = (r.bottom + 8) + "px"; }
            else { pop.style.left = "50%"; pop.style.top = "120px"; pop.style.transform = "translateX(-50%)"; }
            let spinTimer = null;
            const draw = (spin) => {
                clearTimeout(spinTimer);
                const mode = diceMode();
                const { pool, a } = diceRoll(mode);
                const tabs = `<div class="gs-toggle gr-dice-tabs"><div class="gs-tg${mode === "all" ? " on" : ""}" data-dm="all">All games</div><div class="gs-tg${mode === "unplayed" ? " on" : ""}" data-dm="unplayed">Not played</div></div>`;
                if (!a) { pop.innerHTML = `${tabs}<div class="gr-dice-empty">${mode === "unplayed" ? "You have played everything! 🏆" : "No games found"}</div>`; }
                else {
                    const im = gameImages(a);
                    pop.innerHTML = `${tabs}<div class="gr-dice-card"><img src="${esc(im.wide || im.hero || "")}" alt=""><div class="gr-dice-shade"></div>
                        <div class="gr-dice-txt"><div class="gr-dice-kick">🎲 PLAY THIS</div><div class="gr-dice-name">${esc(a.display_name)}</div>
                        <div class="gr-dice-sub">${esc(diceInfo(a))}${a.installed ? " · installed" : ""}</div></div></div>
                        <div class="gr-dice-foot"><span>${pool.length} games in this mode</span><div class="gr-dice-btn gr-dice-again">🎲 Again</div><div class="gr-dice-btn gr-dice-open">Open game</div></div>`;
                    pop.querySelector("img").addEventListener("error", (e) => { e.target.style.visibility = "hidden"; }, { once: true });
                    pop.querySelector(".gr-dice-open").addEventListener("click", (e) => {
                        e.stopPropagation(); closeDice(doc);
                        doc.querySelector(".gs-page")?.remove();
                        SteamUIStore.Navigate(`/library/app/${a.appid}`);
                    });
                    pop.querySelector(".gr-dice-again").addEventListener("click", (e) => { e.stopPropagation(); draw(true); });
                    if (spin && pool.length > 1) {
                        // flick through random games, slowing down, then land on the pick (only text + one image swap per frame)
                        const card = pop.querySelector(".gr-dice-card"), img = card.querySelector("img");
                        const nm = card.querySelector(".gr-dice-name"), sub = card.querySelector(".gr-dice-sub"), kick = card.querySelector(".gr-dice-kick");
                        const final = { src: img.src, name: nm.textContent, sub: sub.textContent };
                        card.classList.add("gr-spinning"); kick.textContent = "🎲 SHUFFLING…";
                        const delays = [45, 45, 50, 55, 60, 70, 80, 95, 115, 140, 170, 210];
                        let i = 0;
                        const frame = () => {
                            if (!pop.isConnected) return;
                            if (i >= delays.length) {
                                img.style.visibility = ""; img.src = final.src; nm.textContent = final.name; sub.textContent = final.sub;
                                kick.textContent = "🎲 PLAY THIS"; card.classList.remove("gr-spinning"); card.classList.add("gr-landed");
                                setTimeout(() => card.classList.remove("gr-landed"), 400);
                                return;
                            }
                            const r = pool[Math.floor(Math.random() * pool.length)];
                            const ri = gameImages(r);
                            img.style.visibility = ""; img.src = ri.wide || ""; nm.textContent = r.display_name; sub.textContent = diceInfo(r);
                            spinTimer = setTimeout(frame, delays[i++]);
                        };
                        spinTimer = setTimeout(frame, 30);   // after the card is on the page
                    }
                }
                pop.querySelectorAll("[data-dm]").forEach((t) => t.addEventListener("click", (e) => { e.stopPropagation(); setDiceMode(t.dataset.dm); draw(true); }));
            };
            draw(true);
            pop.addEventListener("click", (e) => e.stopPropagation());
            doc.body.appendChild(pop);
            const off = (e) => { if (!pop.contains(e.target)) { closeDice(doc); doc.removeEventListener("mousedown", off, true); doc.removeEventListener("keydown", esc2, true); } };
            const esc2 = (e) => { if (e.key === "Escape") off({ target: doc.body }); };
            setTimeout(() => { doc.addEventListener("mousedown", off, true); doc.addEventListener("keydown", esc2, true); }, 0);
        }
        function homeLook(doc) {
            const home = [...doc.querySelectorAll("div")].find((e) => e.childElementCount === 0 && /^home$/i.test((e.textContent || "").trim()));
            if (!home) return null;
            let row = home.closest('[class*="HomeBox"]');
            if (!row) { row = home; for (let i = 0; i < 6 && row.parentElement; i++) { if (row.getBoundingClientRect().height >= 36) break; row = row.parentElement; } }
            const cs = getComputedStyle(row), bar = home.parentElement || home;
            const bs = getComputedStyle(bar), ls = getComputedStyle(home);
            const bg = bs.backgroundColor && bs.backgroundColor !== "rgba(0, 0, 0, 0)" ? bs.backgroundColor : cs.backgroundColor;
            return { row, style: { borderRadius: bs.borderRadius || cs.borderRadius, background: bg, color: ls.color,
                fontFamily: ls.fontFamily, fontSize: ls.fontSize, fontWeight: ls.fontWeight, letterSpacing: ls.letterSpacing,
                textTransform: ls.textTransform, height: bar.getBoundingClientRect().height + "px",
                boxSizing: "border-box", alignSelf: "flex-start", marginTop: "0" } };
        }
        function ensureDiceButton(doc) {
            const old = doc.querySelector(".gr-dicebtn");
            if (!FEAT.randomPick) { if (old) old.remove(); return; }
            if (old && old.isConnected) return;
            const L = homeLook(doc);
            if (!L) return;
            const btn = doc.createElement("div");
            btn.className = "gr-statsbtn gr-dicebtn";
            btn.title = "Pick a random game for me";
            btn.innerHTML = ICONS.dice;
            Object.assign(btn.style, L.style, { width: L.style.height, padding: "0", justifyContent: "center" });
            btn.addEventListener("click", (e) => { e.stopPropagation(); doc.querySelector(".gr-dice-pop") ? closeDice(doc) : openDice(doc, btn); });
            const after = doc.querySelector(".gr-statsbtn:not(.gr-dicebtn):not(.gr-updbtn)") || L.row;
            after.insertAdjacentElement("afterend", btn);
        }
        // ---------- ⬇ update every game that has an update waiting ----------
        const UPDATE_STATES = [17, 18, 19, 38];   // update paused / queued / required / failed
        const pendingUpdates = () => { try { return (collectionStore.allGamesCollection?.allApps || []).filter((a) => a.installed && UPDATE_STATES.includes(a.display_status)); } catch { return []; } };
        async function updateAll(doc) {
            const list = pendingUpdates();
            if (!list.length) { toast(doc, "All your games are up to date ✓"); return; }
            const cid = (() => { try { return downloadsStore.CurrentViewingRemoteClientID ?? "0"; } catch { return "0"; } })();
            for (const a of list) {
                try {
                    if (a.display_status === 17) await SteamClient.Downloads.ResumeAppUpdate(a.appid, cid);   // paused
                    else await SteamClient.Downloads.QueueAppUpdate(a.appid, cid);                            // scheduled / required / failed
                } catch (e) { console.warn(LOG, "queue update", a.appid, e); }
            }
            toast(doc, `Updating ${list.length} game${list.length > 1 ? "s" : ""}…`);
            try { SteamUIStore.Navigate("/library/downloads"); } catch { }
        }
        function ensureUpdateButton(doc) {
            let btn = doc.querySelector(".gr-updbtn");
            if (!FEAT.updateAll) { if (btn) btn.remove(); return; }
            const n = pendingUpdates().length;
            if (!btn || !btn.isConnected) {
                const L = homeLook(doc);
                if (!L) return;
                btn = doc.createElement("div");
                btn.className = "gr-statsbtn gr-updbtn";
                btn.innerHTML = `${ICONS.update}<b class="gr-updn"></b>`;
                Object.assign(btn.style, L.style, { width: L.style.height, padding: "0", justifyContent: "center", position: "relative" });
                btn.addEventListener("click", (e) => { e.stopPropagation(); updateAll(doc); });
                const after = doc.querySelector(".gr-dicebtn") || doc.querySelector(".gr-statsbtn:not(.gr-updbtn)") || L.row;
                after.insertAdjacentElement("afterend", btn);
            }
            if (btn.dataset.n !== String(n)) {
                btn.dataset.n = String(n);
                btn.querySelector(".gr-updn").textContent = n ? String(n) : "";
                btn.classList.toggle("gr-upd-none", !n);
                btn.title = n ? `Update all (${n}): ` + pendingUpdates().map((a) => a.display_name).join(", ") : "All games are up to date";
            }
        }
        // narrow sidebar (smaller window): STATS becomes an icon so HOME keeps its room
        function fitHomeRow(doc) {
            const st = doc.querySelector(".gr-statsbtn:not(.gr-dicebtn):not(.gr-updbtn)");
            const row = st?.parentElement;
            if (!row) return;
            const hb = row.querySelector('[class*="HomeBox"]');
            if (hb && hb.style.minWidth !== "64px") { hb.style.minWidth = "64px"; }
            const narrow = row.clientWidth < 360;
            if (st.classList.contains("gr-compact") === narrow) return;
            st.classList.toggle("gr-compact", narrow);
            st.title = narrow ? "Stats" : "";
            Object.assign(st.style, narrow ? { width: st.style.height, padding: "0", justifyContent: "center" } : { width: "", padding: "0 14px", justifyContent: "" });
        }
        function ensureBpmDice(doc) {
            const old = doc.querySelector(".gr-bpm-dice");
            const show = FEAT.randomPick && /^\/(routes\/)?library/.test(uiPath()) && !currentAppId();
            if (!show) { if (old) old.remove(); return; }
            if (old) return;
            ensureStyle(doc);
            const b = doc.createElement("div");
            b.className = "gr-bpm-stats gr-bpm-dice";
            b.innerHTML = `${ICONS.dice}<span>RANDOM</span>`;
            b.addEventListener("click", () => { const { a } = diceRoll(diceMode()); if (a) SteamUIStore.Navigate(`/library/app/${a.appid}`); });
            doc.body.appendChild(b);
        }

        function ensureBpmStatsButton(doc) {
            const old = doc.querySelector(".gr-bpm-stats:not(.gr-bpm-dice)");
            const show = FEAT.statsPage && /^\/(routes\/)?library/.test(uiPath()) && !currentAppId();
            if (!show) { if (old) old.remove(); return; }
            if (old) return;
            ensureStyle(doc);
            const b = doc.createElement("div");
            b.className = "gr-bpm-stats";
            b.innerHTML = `${ICONS.trophy}<span>STATS</span>`;
            b.addEventListener("click", () => openStats(doc));
            doc.body.appendChild(b);
        }
        function ensureStatsButton(doc) {
            const old = doc.querySelector(".gr-statsbtn:not(.gr-dicebtn):not(.gr-updbtn)");
            if (!FEAT.statsPage) { if (old) old.remove(); return; }
            if (old && old.isConnected) return;
            const L = homeLook(doc);
            if (!L) return;
            const row = L.row;
            const btn = doc.createElement("div");
            btn.className = "gr-statsbtn";
            btn.innerHTML = `${ICONS.trophy}<span>STATS</span>`;
            // same look as HOME: background, font, size and corners come from the theme's own HOME button
            Object.assign(btn.style, L.style, { padding: "0 14px" });
            btn.addEventListener("click", () => openStats(doc));
            row.insertAdjacentElement("afterend", btn);
        }

        // apply a change right away: rebuild hero badges and covers
        function applyFeatures() {
            try {
                const doc = uiPopup()?.m_popup?.document;
                if (doc) doc.querySelectorAll(".gr-badges").forEach((e) => e.remove());
                coverVer++; if (rerunCovers) rerunCovers();
            } catch { }
        }

        exports.default = M.definePlugin(async () => {
            await loadFeatures();
            await loadPersonal();
            setTimeout(() => snapshotPlaytime(), 30000);
            const autoBackup = async () => {
                try {
                    if (!FEAT.autoBackup) return;
                    let st = parseRaw(await Millennium.callServerMethod("game-ratings", "saves_status", {}));
                    if (!st || st.running) return;
                    const last = st.last ? new Date(st.last.replace(" ", "T")) : null;
                    if (last && !isNaN(last) && Date.now() - last.getTime() < 7 * 24 * 3600 * 1000) return;
                    console.log(LOG, "weekly save backup");
                    await Millennium.callServerMethod("game-ratings", "saves_backup", {});
                } catch (e) { console.warn(LOG, "auto backup", e); }
            };
            setTimeout(autoBackup, 3 * 60 * 1000);          // a few minutes after Steam starts
            setInterval(autoBackup, 6 * 3600 * 1000);       // and checked again every 6 hours
            try {
                SteamClient.GameSessions.RegisterForAchievementNotification(async (n) => {
                    try {
                        if (!FEAT.rareAlert) return;
                        console.log(LOG, "achievement notification", JSON.stringify(n).slice(0, 300));
                        const appid = n?.unAppID ?? n?.nAppID ?? n?.appid;
                        const names = Object.values(n || {}).filter((v) => typeof v === "string");
                        if (!appid) return;
                        const j = parseRaw(await getAchRarity({ a_appid: appid }));
                        const list = j?.achievementpercentages?.achievements || [];
                        const hit = list.find((x) => names.includes(x.name));
                        if (!hit || parseFloat(hit.percent) >= 5) return;
                        const doc = uiPopup()?.m_popup?.document;
                        if (!doc) return;
                        ensureStyle(doc);
                        const t = doc.createElement("div");
                        t.className = "gr-rare";
                        const game = appStore.GetAppOverviewByAppID(appid)?.display_name || "";
                        t.innerHTML = `<div class="gr-rare-ic">💎</div><div><b>Rare achievement!</b><span></span></div>`;
                        t.querySelector("span").textContent = `${game} — only ${parseFloat(hit.percent).toFixed(1)}% of players have it`;
                        doc.body.appendChild(t);
                        setTimeout(() => t.remove(), 9000);
                    } catch (e) { console.warn(LOG, "rare", e); }
                });
            } catch (e) { console.warn(LOG, "achievement hook", e); }
            console.log(LOG, "frontend startup");
            M.Millennium.AddWindowCreateHook(onWindowCreated);
            loadThemeColors();
            setInterval(applyThemeColorsEverywhere, 1500);   // new windows and menus get the colours too
            return {
                title: "Game Ratings",
                icon: React.createElement(M.IconsModule.Settings, null),
                content: React.createElement(Settings, null)
            };
        });
        Object.defineProperty(exports, "__esModule", { value: true });
        return exports;
    })({}, window.MILLENNIUM_API, window.SP_REACTDOM, window.SP_REACT);
};

async function ExecutePluginModule() {
    const mod = PluginEntryPointMain();
    Object.assign(window.PLUGIN_LIST[pluginName], { ...mod, __millennium_internal_plugin_name_do_not_use_or_change__: pluginName });
    const panel = await mod.default();
    if (panel && panel.title !== undefined && panel.icon !== undefined && panel.content !== undefined) {
        window.MILLENNIUM_SIDEBAR_NAVIGATION_PANELS[pluginName] = panel;
    }
    MILLENNIUM_BACKEND_IPC.postMessage(1, { pluginName: pluginName });
}
ExecutePluginModule();
