local logger = require("logger")
local millennium = require("millennium")
local http = require("http")
local utils = require("utils")

local UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) GameRatings/1.1"

local function backend_dir()
    local ok, p = pcall(utils.get_backend_path)
    if ok and p then return p end
    return "."
end

local function read_json_file(path)
    local f = io.open(path, "r")
    if not f then return nil end
    local s = f:read("*a")
    f:close()
    return s
end

local function fetch(url)
    local res, err = http.get(url, { timeout = 15, user_agent = UA, headers = { ["Accept"] = "application/json" } })
    if not res then
        logger:error("request failed: " .. tostring(err))
        return "null"
    end
    if res.status ~= 200 or not res.body or res.body:sub(1, 1) ~= "{" then
        logger:error(string.format("HTTP %s for %s", tostring(res.status), url))
        return "null"
    end
    return res.body
end

-- ---------- IGDB (keys live only in backend\igdb.json on this PC) ----------
local igdb_token, igdb_token_expiry = nil, 0

local function igdb_keys()
    local s = read_json_file(backend_dir() .. "\\igdb.json")
    if not s then return nil end
    local id = s:match('"client_id"%s*:%s*"([^"]+)"')
    local secret = s:match('"client_secret"%s*:%s*"([^"]+)"')
    if id and secret then return id, secret end
    return nil
end

local function igdb_get_token(id, secret)
    if igdb_token and os.time() < igdb_token_expiry - 3600 then return igdb_token end
    local body = "client_id=" .. id .. "&client_secret=" .. secret .. "&grant_type=client_credentials"
    local res, err = http.request("https://id.twitch.tv/oauth2/token?" .. body, {
        method = "POST", data = body, timeout = 15, user_agent = UA,
        headers = { ["Content-Type"] = "application/x-www-form-urlencoded" }
    })
    if res and res.status ~= 200 then logger:error("token body: " .. tostring(res.body):sub(1, 200)) end
    if not res or res.status ~= 200 or not res.body then
        logger:error("IGDB token request failed: " .. tostring(err or (res and res.status)))
        return nil
    end
    local tok = res.body:match('"access_token"%s*:%s*"([^"]+)"')
    local exp = tonumber(res.body:match('"expires_in"%s*:%s*(%d+)')) or 3600
    if not tok then return nil end
    igdb_token, igdb_token_expiry = tok, os.time() + exp
    logger:info("IGDB token refreshed")
    return tok
end

local function igdb_lookup(appid)
    local id, secret = igdb_keys()
    if not id then return "null" end
    local tok = igdb_get_token(id, secret)
    if not tok then return "null" end
    local q = 'fields game.aggregated_rating,game.aggregated_rating_count,game.rating,game.rating_count,game.slug; where uid = "'
        .. appid .. '" & external_game_source = 1; limit 1;'
    local res, err = http.request("https://api.igdb.com/v4/external_games", {
        method = "POST", data = q, timeout = 15, user_agent = UA,
        headers = { ["Client-ID"] = id, ["Authorization"] = "Bearer " .. tok, ["Accept"] = "application/json" }
    })
    if not res or not res.body then
        logger:error("IGDB request failed: " .. tostring(err))
        return "null"
    end
    if res.status == 401 then igdb_token = nil end
    if res.status ~= 200 or res.body:sub(1, 1) ~= "[" then
        logger:error("IGDB HTTP " .. tostring(res.status))
        return "null"
    end
    return res.body
end

-- Returns raw JSON from Steam store endpoints (+ IGDB if keys exist); the frontend does the math.
function get_ratings(a_appid)
    local id = tostring(math.floor(tonumber(a_appid) or 0))
    if id == "0" then return "{}" end
    logger:info("Fetching ratings for " .. id)
    local hist = fetch("https://store.steampowered.com/appreviewhistogram/" .. id .. "?l=english&review_score_preference=0")
    local meta = fetch("https://store.steampowered.com/api/appdetails?appids=" .. id .. "&filters=metacritic")
    local okI, igdb = pcall(igdb_lookup, id)
    if not okI then
        logger:error("IGDB error: " .. tostring(igdb))
        igdb = "null"
    end
    return '{"histogram":' .. hist .. ',"details":' .. meta .. ',"igdb":' .. igdb .. '}'
end

-- ---------- non-Steam games (shortcuts): look the game up by its name ----------
local function norm(s) return ((s or ""):lower():gsub("[^%w]", "")) end

local function clean_name(s)
    s = tostring(s or ""):gsub("%b()", ""):gsub("%s+", " ")
    return (s:gsub("^%s+", ""):gsub("%s+$", ""))
end

local function igdb_query(endpoint, q)
    local id, secret = igdb_keys()
    if not id then return nil end
    local tok = igdb_get_token(id, secret)
    if not tok then return nil end
    local res = http.request("https://api.igdb.com/v4/" .. endpoint, {
        method = "POST", data = q, timeout = 15, user_agent = UA,
        headers = { ["Client-ID"] = id, ["Authorization"] = "Bearer " .. tok, ["Accept"] = "application/json" }
    })
    if res and res.status == 401 then igdb_token = nil end
    if not res or res.status ~= 200 or not res.body or res.body:sub(1, 1) ~= "[" then return nil end
    return res.body
end

-- Returns {"steam": <appid or null>, "details": <Steam appdetails JSON or null>, "igdb": [ ...candidates... ] or null}
function find_game(a_name)
    local name = clean_name(a_name)
    if name == "" then return '{"steam":null,"details":null,"igdb":null}' end
    logger:info("Looking up non-Steam game: " .. name)
    local steam_id = nil
    local s = http.get("https://store.steampowered.com/api/storesearch/?term=" .. utils.url_encode(name) .. "&l=english&cc=US",
        { timeout = 15, user_agent = UA })
    if s and s.status == 200 and s.body then
        for nm, id in s.body:gmatch('"name":"(.-)","id":(%d+)') do
            if norm(nm) == norm(name) then steam_id = id; break end
        end
    end
    if steam_id then
        local d = http.get("https://store.steampowered.com/api/appdetails?appids=" .. steam_id .. "&l=english",
            { timeout = 20, user_agent = UA })
        local details = (d and d.status == 200 and d.body and d.body:sub(1, 1) == "{") and d.body or "null"
        return '{"steam":' .. steam_id .. ',"details":' .. details .. ',"igdb":null}'
    end
    local q = name:gsub('"', "")
    local fields = "fields name,summary,first_release_date,aggregated_rating,aggregated_rating_count,rating,rating_count,slug,"
        .. "genres.name,involved_companies.company.name,involved_companies.developer,involved_companies.publisher,"
        .. "screenshots.image_id,platforms.abbreviation,videos.video_id,videos.name; "
    local body = igdb_query("games", fields .. 'where name ~ "' .. q .. '" & game_type = (0,8,9,10) & version_parent = null; limit 3;')
    if not body or body:match("^%[%s*%]$") then
        body = igdb_query("games", 'search "' .. q .. '"; ' .. fields .. 'where game_type = (0,8,9,10) & version_parent = null; limit 10;')
    end
    return '{"steam":null,"details":null,"igdb":' .. (body or "null") .. '}'
end

-- ---------- currency: rate for showing a second currency next to store prices ----------
local rate_cache = {}   -- key "UAH>SAR" -> { rate, fetched_at }

-- Returns the rate as a plain number string ("0.083228"), or "" on failure. Cached for 6 hours.
function get_rate(a_from, b_to)
    local from = tostring(a_from or "UAH"):upper():gsub("[^A-Z]", "")
    local to = tostring(b_to or "SAR"):upper():gsub("[^A-Z]", "")
    local key = from .. ">" .. to
    local c = rate_cache[key]
    if c and os.time() - c.t < 6 * 3600 then return c.rate end
    local res = http.get("https://open.er-api.com/v6/latest/" .. from, { timeout = 15, user_agent = UA })
    if not res or res.status ~= 200 or not res.body then return c and c.rate or "" end
    local r = res.body:match('"' .. to .. '"%s*:%s*([%d%.eE%-]+)')
    if not r then return c and c.rate or "" end
    rate_cache[key] = { rate = r, t = os.time() }
    logger:info("Rate " .. key .. " = " .. r)
    return r
end

-- Currency choice shared by the library settings page and the store pages.
-- Stored in backend\currency.json as {"from":"AUTO","to":"SAR"}.
local function currency_file() return backend_dir() .. "\\currency.json" end

function get_currency_settings()
    local s = read_json_file(currency_file())
    local from = s and s:match('"from"%s*:%s*"([A-Z]+)"') or "AUTO"
    local to = s and s:match('"to"%s*:%s*"([A-Z]+)"') or "SAR"
    local enabled = not (s and s:match('"enabled"%s*:%s*false'))
    return '{"from":"' .. from .. '","to":"' .. to .. '","enabled":' .. tostring(enabled) .. '}'
end

function set_currency_settings(a_from, b_to, c_enabled)
    local from = tostring(a_from or "AUTO"):upper():gsub("[^A-Z]", "")
    local to = tostring(b_to or "SAR"):upper():gsub("[^A-Z]", "")
    local enabled = not (c_enabled == false or c_enabled == "false")
    local f = io.open(currency_file(), "w")
    if not f then return "false" end
    f:write('{"from":"' .. from .. '","to":"' .. to .. '","enabled":' .. tostring(enabled) .. '}')
    f:close()
    logger:info("Currency settings: " .. from .. " -> " .. to .. " enabled=" .. tostring(enabled))
    return "true"
end

-- ---------- prices in other stores (CheapShark, no key) ----------
local CS_UA = "GameRatings-SteamPlugin/1.0"
local deals_cache = {}

-- Returns CheapShark's game JSON ({"info":..,"cheapestPriceEver":..,"deals":[..]}) for a Steam appid, or "null".
function get_deals(a_appid)
    local id = tostring(math.floor(tonumber(a_appid) or 0))
    if id == "0" then return "null" end
    local c = deals_cache[id]
    if c and os.time() - c.t < 3 * 3600 then return c.body end
    local s = http.get("https://www.cheapshark.com/api/1.0/games?steamAppID=" .. id, { timeout = 15, user_agent = CS_UA })
    local gid = s and s.status == 200 and s.body and s.body:match('"gameID"%s*:%s*"(%d+)"')
    local body = "null"
    if gid then
        local g = http.get("https://www.cheapshark.com/api/1.0/games?id=" .. gid, { timeout = 15, user_agent = CS_UA })
        if g and g.status == 200 and g.body and g.body:sub(1, 1) == "{" then body = g.body end
    end
    deals_cache[id] = { body = body, t = os.time() }
    return body
end

-- ---------- Epic Games free games of the week ----------
local epic_cache = nil

function get_epic_free()
    if epic_cache and os.time() - epic_cache.t < 3 * 3600 then return epic_cache.body end
    local r = http.get("https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions?locale=en-US&country=US",
        { timeout = 20, user_agent = UA })
    if not r or r.status ~= 200 or not r.body or r.body:sub(1, 1) ~= "{" then
        return epic_cache and epic_cache.body or "null"
    end
    epic_cache = { body = r.body, t = os.time() }
    return r.body
end

-- Your own ratings / play status per game, kept in backend\personal.json so they survive cache clears.
function get_personal()
    local s = read_json_file(backend_dir() .. "\\personal.json")
    if s and s:match("^%s*{") then return s end
    return "{}"
end

function set_personal(a_json)
    local s = tostring(a_json or "")
    if not s:match("^%s*{.*}%s*$") then return "false" end
    local f = io.open(backend_dir() .. "\\personal.json", "w")
    if not f then return "false" end
    f:write(s)
    f:close()
    return "true"
end

-- ---------- prices for many games at once (library value / wishlist sales) ----------
-- a_ids: "1,2,3" (max ~100), b_cc: store country ("sa", "ua"...). Returns Steam's JSON or "null".
function get_prices(a_ids, b_cc)
    local ids = tostring(a_ids or ""):gsub("[^%d,]", "")
    local cc = tostring(b_cc or "sa"):lower():gsub("[^a-z]", "")
    if ids == "" then return "null" end
    local r = http.get("https://store.steampowered.com/api/appdetails?appids=" .. ids .. "&filters=price_overview&cc=" .. cc,
        { timeout = 25, user_agent = UA })
    if not r or r.status ~= 200 or not r.body or r.body:sub(1, 1) ~= "{" then return "null" end
    return r.body
end

-- Names, header images and current price/discount for a list of apps in a given country.
-- developers / publishers / franchises / genres (tags) / release date for library games, 50 at a time
function get_items_meta(a_ids)
    local ids = {}
    for id in tostring(a_ids or ""):gmatch("%d+") do ids[#ids + 1] = '{"appid":' .. id .. '}' end
    if #ids == 0 then return "null" end
    local input = '{"ids":[' .. table.concat(ids, ",") .. '],"context":{"language":"english","country_code":"US"},'
        .. '"data_request":{"include_basic_info":true,"include_tag_count":12,"include_release":true}}'
    local r = http.get("https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=" .. utils.url_encode(input),
        { timeout = 30, user_agent = UA })
    if not r or r.status ~= 200 or not r.body or r.body:sub(1, 1) ~= "{" then return "null" end
    return r.body
end

-- name of the theme picked in Millennium -> Themes (the Cinema home belongs to the "Cinema" theme)
function get_active_theme()
    local f = io.open(millennium.steam_path() .. "/millennium/config/config.json", "r")
    if not f then return "" end
    local s = f:read("*a"); f:close()
    return s:match('"activeTheme"%s*:%s*"([^"]*)"') or ""
end

function get_tag_names()
    local r = http.get("https://api.steampowered.com/IStoreService/GetTagList/v1/?language=english", { timeout = 20, user_agent = UA })
    if not r or r.status ~= 200 or not r.body or r.body:sub(1, 1) ~= "{" then return "null" end
    return r.body
end

function get_store_items(a_ids, b_cc)
    local ids = {}
    for id in tostring(a_ids or ""):gmatch("%d+") do ids[#ids + 1] = '{"appid":' .. id .. '}' end
    if #ids == 0 then return "null" end
    local cc = tostring(b_cc or "US"):upper():gsub("[^A-Z]", "")
    local input = '{"ids":[' .. table.concat(ids, ",") .. '],"context":{"language":"english","country_code":"' .. cc
        .. '"},"data_request":{"include_basic_info":true,"include_assets":true}}'
    local r = http.get("https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=" .. utils.url_encode(input),
        { timeout = 25, user_agent = UA })
    if not r or r.status ~= 200 or not r.body or r.body:sub(1, 1) ~= "{" then return "null" end
    return r.body
end

-- Your wishlist (public profile data). Returns Steam's JSON or "null".
function get_wishlist(a_steamid)
    local id = tostring(a_steamid or ""):gsub("%D", "")
    if id == "" then return "null" end
    local r = http.get("https://api.steampowered.com/IWishlistService/GetWishlist/v1/?steamid=" .. id, { timeout = 20, user_agent = UA })
    if not r or r.status ~= 200 or not r.body or r.body:sub(1, 1) ~= "{" then return "null" end
    return r.body
end

-- How rare each achievement of a game is (percent of players).
local ach_cache = {}
function get_ach_rarity(a_appid)
    local id = tostring(math.floor(tonumber(a_appid) or 0))
    if id == "0" then return "null" end
    if ach_cache[id] and os.time() - ach_cache[id].t < 24 * 3600 then return ach_cache[id].body end
    local r = http.get("https://api.steampowered.com/ISteamUserStats/GetGlobalAchievementPercentagesForApp/v2/?gameid=" .. id,
        { timeout = 15, user_agent = UA })
    if not r or r.status ~= 200 or not r.body or r.body:sub(1, 1) ~= "{" then return "null" end
    ach_cache[id] = { body = r.body, t = os.time() }
    return r.body
end

-- Daily play-time snapshots, for the monthly recap. Stored in backend\history.json.
function get_history()
    local s = read_json_file(backend_dir() .. "\\history.json")
    if s and s:match("^%s*{") then return s end
    return "{}"
end

function set_history(a_json)
    local s = tostring(a_json or "")
    if not s:match("^%s*{.*}%s*$") then return "false" end
    local f = io.open(backend_dir() .. "\\history.json", "w")
    if not f then return "false" end
    f:write(s)
    f:close()
    return "true"
end

-- Feature switches (which parts of the plugin are on). Stored in backend\features.json.
function get_features()
    local s = read_json_file(backend_dir() .. "\\features.json")
    if s and s:match("^%s*{") then return s end
    return "{}"
end

function get_theme_colors()
    local f = io.open(backend_dir() .. "\\themecolors.json", "r")
    if not f then return "{}" end
    local s = f:read("*a"); f:close()
    return s
end

function set_theme_colors(a_json)
    local s = tostring(a_json or "")
    if not s:match("^%s*{.*}%s*$") then return "false" end
    local f = io.open(backend_dir() .. "\\themecolors.json", "w")
    if not f then return "false" end
    f:write(s); f:close()
    return "true"
end

function set_features(a_json)
    local s = tostring(a_json or "")
    if not s:match("^%s*{.*}%s*$") then return "false" end
    local f = io.open(backend_dir() .. "\\features.json", "w")
    if not f then return "false" end
    f:write(s)
    f:close()
    return "true"
end

-- Estimated install size for games that are not installed, read from the store's
-- system requirements ("Storage: 150 GB available space"). Returns e.g. "150 GB" or "".
function get_size_estimate(a_appid)
    local id = tostring(math.floor(tonumber(a_appid) or 0))
    if id == "0" then return "" end
    local res = http.get("https://store.steampowered.com/api/appdetails?appids=" .. id .. "&l=english",
        { timeout = 20, user_agent = UA, headers = { ["Accept"] = "application/json" } })
    if not res or res.status ~= 200 or not res.body then return "" end
    local b = res.body
    for _, label in ipairs({ "Storage", "Hard Drive", "Hard Disk Space", "Hard Disk", "Disk Space" }) do
        local num, unit = b:match(label .. ":?%s*<\\?/strong>%s*([%d%.,]+)%s*([GMT]B)")
        if num then return num:gsub(",", ".") .. " " .. unit end
    end
    return ""
end

-- Light version for library covers: only the Steam review histogram (one request).
function get_steam_score(a_appid)
    local id = tostring(math.floor(tonumber(a_appid) or 0))
    if id == "0" then return "null" end
    return fetch("https://store.steampowered.com/appreviewhistogram/" .. id .. "?l=english&review_score_preference=0")
end

-- ---------- artwork "before my changes": a copy of each game's images, taken the first time its page opens ----------
local fs = require("fs")
local ART_SUFFIX = { [0] = "p", [1] = "_hero", [2] = "_logo", [3] = "" }
local ART_EXTS = { ".png", ".jpg", ".jpeg", ".webp" }
local ART_CHUNK = 3 * 1024 * 1024   -- multiple of 3, so base64 chunks join cleanly

local function grid_dir(account)
    return fs.join(millennium.steam_path(), "userdata", tostring(account), "config", "grid")
end
local function snap_dir(account, appid)
    return fs.join(grid_dir(account), "_gr_previous", tostring(appid))
end
local function find_art(dir, base)
    for _, ext in ipairs(ART_EXTS) do
        local path = fs.join(dir, base .. ext)
        if fs.exists(path) then return path, ext end
    end
    return nil
end

-- copy the game's current custom images once; never overwrite an earlier copy
function art_snapshot(a_account, b_appid)
    local ok, res = pcall(function()
        local dir = snap_dir(a_account, b_appid)
        if fs.exists(dir) then return "exists" end
        fs.create_directories(dir)
        local n = 0
        for t, suffix in pairs(ART_SUFFIX) do
            local src, ext = find_art(grid_dir(a_account), tostring(b_appid) .. suffix)
            if src then fs.copy(src, fs.join(dir, "t" .. t .. ext)); n = n + 1 end
        end
        return "saved " .. n
    end)
    return ok and res or ("error " .. tostring(res))
end

-- which types have a saved copy: {"0":{"ext":"png","size":123}, ...}
function art_previous_info(a_account, b_appid)
    local dir = snap_dir(a_account, b_appid)
    local out = {}
    for t = 0, 3 do
        local path, ext = find_art(dir, "t" .. t)
        if path then out[#out + 1] = string.format('"%d":{"ext":"%s","size":%d}', t, ext:sub(2), fs.file_size(path)) end
    end
    return "{" .. table.concat(out, ",") .. "}"
end

function art_previous_chunk(a_account, b_appid, c_type, d_index)
    local path = find_art(snap_dir(a_account, b_appid), "t" .. tostring(c_type))
    if not path then return "" end
    local f = io.open(path, "rb")
    if not f then return "" end
    f:seek("set", tonumber(d_index) * ART_CHUNK)
    local data = f:read(ART_CHUNK)
    f:close()
    if not data or #data == 0 then return "" end
    return utils.base64_encode(data) or ""
end

-- ---------- awards and nominations from Wikidata (free, no key), found by the Steam app id ----------
local function urlencode(str)
    return (str:gsub("[^%w%-_%.~]", function(c) return string.format("%%%02X", string.byte(c)) end))
end
function get_awards(a_appid)
    local id = tostring(math.floor(tonumber(a_appid) or 0))
    if id == "0" then return "null" end
    local q = 'SELECT ?kind ?award ?awardLabel ?partLabel ?time ?plogo ?blogo WHERE { ?g wdt:P1733 "' .. id .. '". '
        .. '{ ?g p:P166 ?s. ?s ps:P166 ?award. BIND("w" AS ?kind) } UNION { ?g p:P1411 ?s. ?s ps:P1411 ?award. BIND("n" AS ?kind) } '
        .. 'OPTIONAL { ?s pq:P585 ?time } OPTIONAL { ?award wdt:P361 ?part OPTIONAL { ?part wdt:P154 ?plogo } } '
        .. 'OPTIONAL { ?award wdt:P1027 ?by. ?by wdt:P154 ?blogo } '
        .. 'SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }'
    local res, err = http.get("https://query.wikidata.org/sparql?format=json&query=" .. urlencode(q),
        { timeout = 20, user_agent = "GameRatings-SteamPlugin/1.0 (Millennium plugin)", headers = { ["Accept"] = "application/sparql-results+json" } })
    if not res then logger:error("wikidata: " .. tostring(err)); return "null" end
    if res.status ~= 200 or not res.body then logger:error("wikidata HTTP " .. tostring(res.status)); return "null" end
    return res.body
end

local function wikidata(q)
    local res, err = http.get("https://query.wikidata.org/sparql?format=json&query=" .. urlencode(q),
        { timeout = 25, user_agent = "GameRatings-SteamPlugin/1.0 (Millennium plugin)", headers = { ["Accept"] = "application/sparql-results+json" } })
    if not res then logger:error("wikidata: " .. tostring(err)); return "null" end
    if res.status ~= 200 or not res.body then logger:error("wikidata HTTP " .. tostring(res.status)); return "null" end
    return res.body
end

-- every nominee (and winner) of the given awards in the given years; a_values = "(wd:Q123 2024) (wd:Q456 2023) ..."
-- people (acting awards) come with the game they were nominated for (P1686)
function get_award_nominees(a_values)
    local v = tostring(a_values or "")
    if v == "" or not v:match("^[%(%)wdQ%d%s:]+$") then return "null" end
    local q = 'SELECT ?award ?year ?o ?ol ?steam ?won ?work ?wl ?wsteam ?human WHERE { hint:Query hint:optimizer "None". '
        .. 'VALUES (?award ?year) { ' .. v .. ' } '
        .. '{ ?s2 ps:P166 ?award. ?o p:P166 ?s2. BIND(1 AS ?won) } UNION { ?s2 ps:P1411 ?award. ?o p:P1411 ?s2. BIND(0 AS ?won) } '
        .. '?s2 pq:P585 ?t2. FILTER(YEAR(?t2) = ?year) '
        .. 'BIND(EXISTS { ?o wdt:P31 wd:Q5 } AS ?human) OPTIONAL { ?o rdfs:label ?ol. FILTER(LANG(?ol) = "en" || LANG(?ol) = "mul") } OPTIONAL { ?o wdt:P1733 ?steam } '
        .. 'OPTIONAL { ?s2 pq:P1686 ?work. OPTIONAL { ?work rdfs:label ?wl. FILTER(LANG(?wl) = "en" || LANG(?wl) = "mul") } OPTIONAL { ?work wdt:P1733 ?wsteam } } }'
    return wikidata(q)
end

-- covers for games that are not on Steam (IGDB); a_names = names separated by new lines
function get_igdb_covers(a_names)
    local list = {}
    for name in tostring(a_names or ""):gmatch("[^\n]+") do
        name = name:gsub('[\\"]', "")
        if #name > 0 and #list < 60 then list[#list + 1] = '"' .. name .. '"' end
    end
    if #list == 0 then return "null" end
    return igdb_query("games", "fields name,cover.image_id,total_rating_count; where name = (" .. table.concat(list, ",") .. ") & cover != null; limit 200;") or "null"
end

-- one game by search (for names that differ slightly, e.g. "Alan Wake 2" vs "Alan Wake II")
function search_igdb_cover(a_name)
    local name = tostring(a_name or ""):gsub('[\\"]', "")
    if name == "" then return "null" end
    return igdb_query("games", 'search "' .. name .. '"; fields name,cover.image_id; where cover != null & version_parent = null; limit 1;') or "null"
end

-- ---------- save backups with Ludusavi (runs hidden, never blocks the plugin) ----------
local ok_ffi, ffi = pcall(require, "ffi")
local shell32 = nil
if ok_ffi then
    pcall(ffi.cdef, [[ void* ShellExecuteA(void* hwnd, const char* op, const char* file, const char* params, const char* dir, int show); ]])
    local ok, lib = pcall(ffi.load, "shell32")
    if ok then shell32 = lib end
end
local function shell_run(file, params, show)
    if shell32 then shell32.ShellExecuteA(nil, "open", file, params, nil, show); return true end
    os.execute('start "" /min "' .. file .. '" ' .. (params or ""))
    return true
end
local function saves_file() return backend_dir() .. "\\saves.json" end
local function saves_cfg()
    local raw = read_json_file(saves_file()) or ""
    local function field(k) local v = raw:match('"' .. k .. '"%s*:%s*"([^"]*)"'); if not v or v == "" then return nil end; return (v:gsub("\\\\", "\\")) end
    local c = { exe = field("exe"), path = field("path"), last = field("last") }
    c.exe = c.exe or "C:\\Tools\\ludusavi\\ludusavi.exe"
    c.path = c.path or "C:\\Game Save Backups"
    return c
end
local function jstr(v) return '"' .. tostring(v or ""):gsub("\\", "\\\\"):gsub('"', '\\"') .. '"' end
local function write_saves(c)
    local f = io.open(saves_file(), "w")
    if f then f:write("{" .. '"exe":' .. jstr(c.exe) .. ',"path":' .. jstr(c.path) .. ',"last":' .. jstr(c.last) .. "}"); f:close() end
end
local function file_exists(p) local f = io.open(p, "rb"); if f then f:close(); return true end; return false end

function saves_set(a_exe, b_path)
    local c = saves_cfg()
    if a_exe and a_exe ~= "" then c.exe = a_exe end
    if b_path and b_path ~= "" then c.path = b_path end
    write_saves(c)
    return "ok"
end

function saves_backup()
    local c = saves_cfg()
    if not file_exists(c.exe) then return '{"error":"ludusavi.exe not found at that path"}' end
    local out, flag = backend_dir() .. "\\saves-last.json", backend_dir() .. "\\saves-running.flag"
    local fl = io.open(flag, "w"); if fl then fl:write("1"); fl:close() end
    local cmd = '/s /c ""' .. c.exe .. '" backup --force --api --path "' .. c.path .. '" > "' .. out .. '" 2>&1 & del "' .. flag .. '""'
    shell_run("cmd.exe", cmd, 0)
    c.last = os.date("%Y-%m-%d %H:%M")
    write_saves(c)
    return '{"started":true}'
end

function saves_status()
    local c = saves_cfg()
    local running = file_exists(backend_dir() .. "\\saves-running.flag")
    local overall, errors = "null", ""
    local f = io.open(backend_dir() .. "\\saves-last.json", "rb")
    if f then
        local txt = f:read("*a") or ""; f:close()
        overall = txt:match('"overall"%s*:%s*(%b{})') or "null"
        local n = 0
        for _ in txt:gmatch('"failed"%s*:%s*true') do n = n + 1 end
        if n > 0 then errors = n .. " files could not be copied" end
    end
    return '{"exe":' .. jstr(c.exe) .. ',"path":' .. jstr(c.path) .. ',"last":' .. jstr(c.last) .. ',"running":' .. tostring(running) ..
        ',"overall":' .. overall .. ',"errors":' .. jstr(errors) .. '}'
end

function saves_open_gui()
    local c = saves_cfg()
    if not file_exists(c.exe) then return "missing" end
    shell_run(c.exe, "", 1)
    return "ok"
end

local function on_load()
    logger:info("Backend loaded (IGDB keys: " .. tostring(igdb_keys() ~= nil) .. ")")
    millennium.ready()
end

local function on_frontend_loaded()
    logger:info("Frontend loaded")
end

local function on_unload()
    logger:info("Backend unloaded")
end

return {
    on_load = on_load,
    on_frontend_loaded = on_frontend_loaded,
    on_unload = on_unload
}
