<div align="center">

# 🎮 Game Ratings — a Millennium plugin for Steam

**Ratings, awards, achievement guides, stats, prices, mods, maps and a lot more — right inside your Steam library.**

[English](#english) · [العربية](#العربية)

![Game page](docs/game-page.jpg)

</div>

---

## English

Game Ratings is a plugin for **[Millennium](https://steambrew.app)** (the Steam client modding framework). It adds the information you usually open five websites for straight into Steam's library, store and game pages — and every feature can be switched on or off.

> **Is it safe for my account?** Yes. The plugin only changes how the Steam *client* looks and reads public data (store info, ratings, Wikipedia, Wikidata…). It never touches game files, never trades, buys or clicks anything for you, and doesn't use your password. VAC only scans games while they run, not the Steam UI.

### ✨ Features

#### ⭐ Ratings everywhere
- **Under the game logo:** Steam review score, the SteamDB rating, Metacritic, and IGDB critic & player scores — with brand icons and colours.
- **On library covers:** Steam %, size on disk (or an estimated size for games you haven't installed) and your achievement progress.
- **Instant:** ratings are cached and quietly prepared in the background, so pages open with no waiting.

#### 🏆 Awards & nominations
- A gold line under the ratings: *“Game of the Year ×7 · 44 awards · 26 nominations”*.
- An **Awards** tab next to Store Page / DLC / Support, one card per ceremony with its logo (The Game Awards, D.I.C.E., GDC, Golden Joystick, BAFTA…).
- For every category: **“Beat”** with the covers of the games it beat, or **“Lost to”** with the winner. Filter **All / Won / Nominated**.
- Data from Wikipedia accolade tables, with Wikidata for the other nominees and IGDB for covers of non-Steam games.

![Awards](docs/awards.jpg)

#### 🎯 Achievements
- Click **any achievement** (also hidden ones after Steam reveals them) to open a guide.
- Pick the source next to *Compare to friends*: **YouTube** (videos), **Steam Guides** or **TrueSteamAchievements**.
- **Achievement hunter** (Discover page): your games closest to 100 % first; click one to see its easiest remaining achievements.
- Rare-achievement alert when you unlock something fewer than 5 % of players have.

#### 📊 Stats & Discover
- **Stats** button next to HOME: total hours, last 2 weeks, games played, average achievements, platinum games, most played, almost platinum, this month, your lists, and your **library value** (with or without sales, in any currency).
- **Discover:** a random pick, free Epic games of the week, wishlist games on sale (also in your currency), games to uninstall to free space.

![Stats](docs/stats.jpg)

#### 🎲 Buttons next to HOME
- **🎲 Random game** — shuffles through your library with a little animation, *All games* or *Not played*.
- **⬇ Update all** — shows how many games wait for an update and starts them all.

![Random game](docs/random-game.jpg)

#### 🖼️ Images (Easy SteamGrid)
- **SG** button on every game page: change images, reset to Steam's originals, or go **back to the images you had before your changes** (per cover / background / logo / wide cover).
- Includes a fixed build of Easy SteamGrid: big images are scaled down instead of failing, multi-part downloads no longer break, quick double clicks no longer race.

![SG menu](docs/sg-menu.jpg)

#### 🗺️ 🧩 🎵 Tabs and buttons on game pages
- **🗺 Map** — the game's interactive map (usually MapGenie).
- **🧩 Mods** tab — Nexus Mods or GameBanana.
- **🎵 Soundtrack** tab — Spotify, YouTube or YouTube Music.
- Coloured icons for every tab; edition words like *Remastered* / *Enhanced* are dropped from searches.

#### 🕹️ Non-Steam games & emulators
- Non-Steam games get ratings and an **About this game** panel (description, developer, genres, screenshots, trailer).
- Emulators (PCSX2, RPCS3, DuckStation, Switch emulators, Cemu, Dolphin…) get **About this console** and one-click console artwork.

![Emulator page](docs/emulator-console.jpg)

#### 🏷️ Store
- Every price also shown in **your currency** (~40 currencies, store currency detected automatically).
- **Prices in other stores** with the **lowest price ever** and a 🔥 badge when today's price is the lowest.

#### 💾 Save backups
- Backs up the saves of your games (Steam, emulators, non-Steam) with **[Ludusavi](https://github.com/mtkennerly/ludusavi)** — on demand or automatically every week.

#### 🎨 Look
- Theme colours: 36 presets (single colours and duos), custom colours, **OLED black**, *Dim* and *Tinted* backgrounds, or **match the colours of the game you open**.
- Optional hiding: wallet balance, What's New, game-page activity, live broadcasts.
- *My order* shelf on Home — your own row of games, drag to reorder.

### 📥 Install

**Before you start:** Windows, Steam installed in the normal place (`C:\Program Files (x86)\Steam`). Takes about 5 minutes.

**Step 1 — Millennium**
1. Go to **[steambrew.app](https://steambrew.app)** and download the Millennium installer.
2. Close Steam completely (right-click the Steam icon near the clock → **Exit**).
3. Run the installer and follow it. Open Steam again: you'll now see **Millennium** in Steam's settings.

**Step 2 — download this plugin**
1. On this page click the green **Code** button → **Download ZIP**
   (or use this direct link: **[game-ratings-main.zip](https://github.com/moahmmed597/game-ratings/archive/refs/heads/main.zip)**).
2. Unzip it anywhere (right-click → *Extract All*).

**Step 3 — copy it into Steam**
1. Close Steam completely again.
2. From the unzipped folder, copy the folder `plugins\game-ratings`
3. Paste it into `C:\Program Files (x86)\Steam\millennium\plugins\`
   → you should end up with `...\millennium\plugins\game-ratings\plugin.json`

**Step 4 — turn it on**
1. Open Steam → **Steam → Settings → Millennium → Plugins** → enable **Game Ratings** → restart Steam when asked.
2. Its settings are in **Millennium → Game Ratings**. Every feature has its own switch.

**Optional extras**
- **SG button / custom images:** install the **[Easy SteamGrid](https://github.com/luthor112/steam-easygrid)** plugin first, then copy `plugins\steam-easygrid-fix\*` *over* its folder (`...\millennium\plugins\steam-easygrid\`) and put your free [SteamGridDB API key](https://www.steamgriddb.com/profile/preferences/api) in its settings.
- **IGDB scores:** in `...\plugins\game-ratings\backend\` rename `igdb.example.json` to `igdb.json` and put a free Twitch *Client ID / Secret* in it ([how to get one](https://api-docs.igdb.com/#account-creation)).
- **Save backups:** download [Ludusavi](https://github.com/mtkennerly/ludusavi/releases), unzip it, and set the path to `ludusavi.exe` in **Game Ratings → Save backups**.

**Update:** download the ZIP again and copy `plugins\game-ratings` over the old one (your settings are kept). **Remove:** delete the `game-ratings` folder.

### 🤖 Install it with an AI assistant

Not comfortable copying folders? Copy the text below (the copy button is at the top-right of the box) and paste it into an AI assistant.
- Assistants that can use your computer (**Claude Code, Antigravity, Cursor, Copilot agent**…) will do the steps for you and ask before each one.
- Chat assistants (**ChatGPT, Claude, Gemini**…) will walk you through it one step at a time.

```text
Help me install the "Game Ratings" Millennium plugin for Steam on Windows.
Repository: https://github.com/moahmmed597/game-ratings

Rules:
- Only download from steambrew.app and the GitHub repository above. Nothing else.
- Never ask for, read or touch my Steam password, Steam Guard codes, login files
  (config\loginusers.vdf, ssfn* files) or anything in my Steam account.
- Ask me before every step that changes something, and tell me what it will do.
- If you cannot run commands on my PC, guide me one step at a time and wait for me.

Steps:
1. Check whether Millennium is already installed: the folder
   "C:\Program Files (x86)\Steam\millennium" exists (Steam might be installed elsewhere,
   check with me). If not, have me download and run the installer from https://steambrew.app
2. Download https://github.com/moahmmed597/game-ratings/archive/refs/heads/main.zip
   and extract it to a temporary folder.
3. Make sure Steam is fully closed (no steam.exe running).
4. Copy the folder "plugins\game-ratings" from the extracted files into
   "<Steam folder>\millennium\plugins\" (if an old copy exists, overwrite its files
   but keep any .json files in its "backend" folder - those are my settings).
5. Start Steam, then tell me to open Steam > Settings > Millennium > Plugins,
   enable "Game Ratings" and restart Steam.
6. Optional, only if I say yes: Easy SteamGrid + the "steam-easygrid-fix" files
   from the same ZIP, IGDB keys (backend\igdb.example.json -> igdb.json),
   and Ludusavi for save backups. Explain each one before doing it.
7. Delete the temporary download folder and tell me what was installed.
```

### 🧰 Tools (`tools/steam-art-filler`)
Python scripts that fill missing library art from SteamGridDB, give non-Steam shortcuts art and icons, and give emulators their console art. Each script explains its usage at the top.

### 🙏 Credits
- [Millennium](https://github.com/SteamClientHomebrew/Millennium) · [Easy SteamGrid](https://github.com/luthor112/steam-easygrid) by luthor112 (MIT) · [SteamGridDB](https://www.steamgriddb.com) · [IGDB](https://www.igdb.com) · [CheapShark](https://www.cheapshark.com) · Wikipedia & Wikidata · [Ludusavi](https://github.com/mtkennerly/ludusavi)
- Works best with the [SpaceTheme Custom](https://github.com/moahmmed597/spacetheme-custom) and [Cinema](https://github.com/moahmmed597/cinema-theme) themes.

---

## العربية

<div dir="rtl">

**Game Ratings** إضافة لـ **[Millennium](https://steambrew.app)** (أداة تعديل واجهة ستيم). تجيب لك المعلومات اللي عادة تفتح لها خمس مواقع، داخل مكتبة ستيم وصفحات الألعاب والمتجر مباشرة، وكل ميزة لها مفتاح تشغيل وإيقاف.

> **هل هي آمنة على حسابي؟** نعم. الإضافة تغيّر شكل برنامج ستيم بس، وتقرأ بيانات عامة (معلومات المتجر، التقييمات، ويكيبيديا…). ما تلمس ملفات الألعاب، وما تبيع ولا تشتري ولا تضغط أي شي بدالك، وما تستخدم كلمة سرك. ونظام VAC يفحص الألعاب وهي شغالة، مو واجهة ستيم.

### ✨ المزايا

#### ⭐ التقييمات في كل مكان
- **تحت شعار اللعبة:** تقييم ستيم، وتقييم SteamDB، وMetacritic، وتقييم النقاد واللاعبين من IGDB، بشعاراتهم وألوانهم.
- **على أغلفة المكتبة:** نسبة ستيم، وحجم اللعبة (أو حجم تقريبي للألعاب غير المثبتة)، ونسبة الأتشيفمنت.
- **فورية:** التقييمات تنحفظ وتتجهز بالخلفية، فالصفحات تفتح بدون انتظار.

#### 🏆 الجوائز والترشيحات
- سطر ذهبي تحت التقييمات مثل: *«لعبة السنة ×7 · 44 جائزة · 26 ترشيح»*.
- تبويب **Awards** جنب Store Page وDLC وSupport، فيه بطاقة لكل حفل مع شعاره (The Game Awards وD.I.C.E. وGDC وGolden Joystick وBAFTA…).
- لكل فئة: **«Beat»** وأغلفة الألعاب اللي غلبتها، أو **«Lost to»** واللعبة اللي فازت. وفيه فلتر: الكل / الفوز / الترشيحات.

#### 🎯 الأتشيفمنت
- اضغط **أي أتشيفمنت**، حتى المخفية بعد ما يكشفها ستيم، ويفتح لك شرح طريقته.
- تختار المصدر جنب *Compare to friends*: **يوتيوب** (فيديوهات) أو **Steam Guides** أو **TrueSteamAchievements**.
- **صياد الأتشيفمنت** (صفحة Discover): ألعابك من الأقرب للبلاتينيوم، وتضغط اللعبة يطلع لك أسهل الأتشيفمنتات الباقية.
- تنبيه لما تفتح أتشيفمنت نادر (أقل من 5% من اللاعبين).

#### 📊 الإحصائيات وDiscover
- زر **Stats** جنب HOME: ساعات اللعب، آخر أسبوعين، الألعاب اللي لعبتها، متوسط الأتشيفمنت، ألعاب البلاتينيوم، الأكثر لعباً، القريبة من البلاتينيوم، هذا الشهر، قوائمك، و**قيمة مكتبتك** (بالتخفيضات أو بدونها، وبأي عملة).
- **Discover:** لعبة عشوائية، ألعاب Epic المجانية هذا الأسبوع، ألعاب الـWishlist المخفضة (بعملتك بعد)، وألعاب تقدر تحذفها عشان توفر مساحة.

#### 🎲 أزرار جنب HOME
- **🎲 لعبة عشوائية:** يقلّب بين ألعابك بحركة سريعة ويختار لك وحدة. فيه وضعين: كل الألعاب، أو اللي ما لعبتها.
- **⬇ حدّث الكل:** يوريك كم لعبة تنتظر تحديث ويحدّثها كلها بضغطة.

#### 🖼️ الصور (Easy SteamGrid)
- زر **SG** في كل صفحة لعبة: غيّر الصور، أو رجّعها لصور ستيم الأصلية، أو **رجّعها للصور اللي كانت قبل تعديلك** (الغلاف أو الخلفية أو الشعار أو الغلاف العريض).
- معها نسخة مصلّحة من Easy SteamGrid: الصور الكبيرة تتصغر بدل ما تفشل، والتحميلات الكبيرة ما تخرب، والضغط السريع ما يلخبط الصور.

#### 🗺️ 🧩 🎵 تبويبات وأزرار في صفحة اللعبة
- **🗺 خريطة:** الخريطة التفاعلية للعبة (غالباً MapGenie).
- تبويب **🧩 Mods:** على Nexus Mods أو GameBanana.
- تبويب **🎵 Soundtrack:** على سبوتيفاي أو يوتيوب أو YouTube Music.
- أيقونات ملونة لكل التبويبات، والبحث يشيل كلمات مثل *Remastered* و*Enhanced*.

#### 🕹️ الألعاب اللي برا ستيم والمحاكيات
- الألعاب اللي برا ستيم يطلع لها تقييمات وقسم **About this game** (الوصف، المطور، الأنواع، الصور، التريلر).
- المحاكيات (PCSX2 وRPCS3 وDuckStation ومحاكيات سويتش وCemu وDolphin…) يطلع لها قسم **About this console**، وصور الجهاز بضغطة.

#### 🏷️ المتجر
- كل سعر يطلع **بعملتك** بعد (حوالي 40 عملة، وعملة المتجر تنعرف تلقائياً).
- **أسعار المتاجر الثانية** مع **أقل سعر في التاريخ**، وشارة 🔥 لما يكون السعر الحالي هو الأقل.

#### 💾 نسخ احتياطي للسيفات
- ينسخ سيفات ألعابك (ستيم والمحاكيات والألعاب اللي برا ستيم) باستخدام **[Ludusavi](https://github.com/mtkennerly/ludusavi)**، بضغطة أو تلقائياً كل أسبوع.

#### 🎨 الشكل
- ألوان الثيم: 36 لون جاهز (لون واحد أو لونين)، أو ألوان من اختيارك، وخلفية **أسود OLED** أو *Dim* أو *Tinted*، أو **ألوان من صورة اللعبة اللي تفتحها**.
- إخفاء اختياري: رصيد المحفظة، What's New، قسم Activity، البث المباشر.
- رف *My order* في الصفحة الرئيسية: ألعابك بترتيبك أنت، ترتبها بالسحب.

### 📥 التثبيت

**قبل لا تبدأ:** تحتاج ويندوز، وستيم مثبت في مكانه العادي (`C:\Program Files (x86)\Steam`). يأخذ حوالي ٥ دقايق.

**الخطوة ١: ثبّت Millennium**
1. ادخل **[steambrew.app](https://steambrew.app)** وحمّل برنامج تثبيت Millennium.
2. سكّر ستيم كامل: كليك يمين على أيقونة ستيم جنب الساعة ← **Exit**.
3. شغّل برنامج التثبيت وكمّل خطواته، وبعدها افتح ستيم. بيطلع لك قسم **Millennium** في إعدادات ستيم.

**الخطوة ٢: حمّل الإضافة**
1. في هذي الصفحة اضغط الزر الأخضر **Code** ← **Download ZIP**،
   أو حمّلها من الرابط المباشر: **[game-ratings-main.zip](https://github.com/moahmmed597/game-ratings/archive/refs/heads/main.zip)**.
2. فك الضغط في أي مكان: كليك يمين ← *Extract All*.

**الخطوة ٣: انسخها داخل ستيم**
1. سكّر ستيم كامل مرة ثانية.
2. من المجلد اللي فكيته، انسخ مجلد `plugins\game-ratings`
3. والصقه في `C:\Program Files (x86)\Steam\millennium\plugins\`
   ← لازم يصير عندك الملف `...\millennium\plugins\game-ratings\plugin.json`

**الخطوة ٤: شغّلها**
1. افتح ستيم ← **Steam ← Settings ← Millennium ← Plugins** ← فعّل **Game Ratings** ← وأعد تشغيل ستيم لما يطلب منك.
2. إعداداتها في **Millennium ← Game Ratings**، وكل ميزة لها مفتاح تشغيل وإيقاف.

**إضافات اختيارية**
- **زر SG وتغيير الصور:** ثبّت إضافة **[Easy SteamGrid](https://github.com/luthor112/steam-easygrid)** أول، بعدين انسخ محتويات `plugins\steam-easygrid-fix` *فوق* مجلدها (`...\millennium\plugins\steam-easygrid\`)، وحط [مفتاح SteamGridDB](https://www.steamgriddb.com/profile/preferences/api) المجاني في إعداداتها.
- **تقييمات IGDB:** في المجلد `...\plugins\game-ratings\backend\` غيّر اسم `igdb.example.json` إلى `igdb.json`، وحط فيه Client ID وSecret من حساب Twitch مجاني ([طريقة الحصول عليها](https://api-docs.igdb.com/#account-creation)).
- **النسخ الاحتياطي للسيفات:** حمّل [Ludusavi](https://github.com/mtkennerly/ludusavi/releases) وفك ضغطه، وحط مسار `ludusavi.exe` في **Game Ratings ← Save backups**.

**التحديث:** حمّل الـZIP من جديد وانسخ `plugins\game-ratings` فوق القديم، وإعداداتك تبقى. **الحذف:** احذف مجلد `game-ratings`.

### 🤖 ثبّتها بمساعدة الذكاء الاصطناعي

ما تبي تتعب بنسخ المجلدات؟ انسخ النص اللي تحت (زر النسخ فوق يمين المربع) والصقه عند أي مساعد ذكاء اصطناعي.
- المساعدات اللي تقدر تشتغل على جهازك (**Claude Code وAntigravity وCursor وCopilot**…) تسوي الخطوات عنك وتستأذنك قبل كل خطوة.
- مساعدات المحادثة (**ChatGPT وClaude وGemini**…) تمشي معك خطوة خطوة.

النص بالإنقليزي عشان كل المساعدات تفهمه بدقة، واكتب بعده *«كلمني بالعربي»* لو تبيه يرد عليك بالعربي.

<div dir="ltr">

```text
Help me install the "Game Ratings" Millennium plugin for Steam on Windows.
Repository: https://github.com/moahmmed597/game-ratings

Rules:
- Only download from steambrew.app and the GitHub repository above. Nothing else.
- Never ask for, read or touch my Steam password, Steam Guard codes, login files
  (config\loginusers.vdf, ssfn* files) or anything in my Steam account.
- Ask me before every step that changes something, and tell me what it will do.
- If you cannot run commands on my PC, guide me one step at a time and wait for me.

Steps:
1. Check whether Millennium is already installed: the folder
   "C:\Program Files (x86)\Steam\millennium" exists (Steam might be installed elsewhere,
   check with me). If not, have me download and run the installer from https://steambrew.app
2. Download https://github.com/moahmmed597/game-ratings/archive/refs/heads/main.zip
   and extract it to a temporary folder.
3. Make sure Steam is fully closed (no steam.exe running).
4. Copy the folder "plugins\game-ratings" from the extracted files into
   "<Steam folder>\millennium\plugins\" (if an old copy exists, overwrite its files
   but keep any .json files in its "backend" folder - those are my settings).
5. Start Steam, then tell me to open Steam > Settings > Millennium > Plugins,
   enable "Game Ratings" and restart Steam.
6. Optional, only if I say yes: Easy SteamGrid + the "steam-easygrid-fix" files
   from the same ZIP, IGDB keys (backend\igdb.example.json -> igdb.json),
   and Ludusavi for save backups. Explain each one before doing it.
7. Delete the temporary download folder and tell me what was installed.
```

</div>

### 🧰 الأدوات (`tools/steam-art-filler`)
سكربتات بايثون تعبّي صور المكتبة الناقصة من SteamGridDB، وتعطي الألعاب اللي برا ستيم صور وأيقونات، وتعطي المحاكيات صور الأجهزة. طريقة استخدام كل سكربت مكتوبة في أوله.

</div>

---

<div align="center">

Made for personal use and shared as-is · MIT License

</div>
