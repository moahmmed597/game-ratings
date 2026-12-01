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

1. Install **[Millennium](https://steambrew.app)**.
2. Copy `plugins/game-ratings` (and, if you use Easy SteamGrid, `plugins/steam-easygrid-fix` over your `steam-easygrid` folder) into
   `C:\Program Files (x86)\Steam\millennium\plugins\`
3. Restart Steam → **Millennium → Plugins** → enable **Game Ratings**.
4. Settings: **Millennium → Game Ratings** (every feature has its own switch and icon).

**Optional**
- IGDB scores: rename `backend/igdb.example.json` to `igdb.json` and put your free Twitch *Client ID / Secret* in it.
- Save backups: download Ludusavi and set its path in **Save backups**.
- SteamGridDB images: put your SteamGridDB API key in Easy SteamGrid's settings.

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
1. ثبّت **[Millennium](https://steambrew.app)**.
2. انسخ مجلد `plugins/game-ratings` (ولو تستخدم Easy SteamGrid انسخ `plugins/steam-easygrid-fix` فوق مجلد `steam-easygrid`) إلى:
   `C:\Program Files (x86)\Steam\millennium\plugins\`
3. أعد تشغيل ستيم ← **Millennium ← Plugins** ← فعّل **Game Ratings**.
4. الإعدادات: **Millennium ← Game Ratings**، وكل ميزة لها مفتاحها وأيقونتها.

**اختياري**
- تقييمات IGDB: غيّر اسم `backend/igdb.example.json` إلى `igdb.json` وحط فيه Client ID وSecret من حساب Twitch مجاني.
- النسخ الاحتياطي: حمّل Ludusavi وحط مساره في قسم **Save backups**.
- صور SteamGridDB: حط مفتاح SteamGridDB في إعدادات Easy SteamGrid.

### 🧰 الأدوات (`tools/steam-art-filler`)
سكربتات بايثون تعبّي صور المكتبة الناقصة من SteamGridDB، وتعطي الألعاب اللي برا ستيم صور وأيقونات، وتعطي المحاكيات صور الأجهزة. طريقة استخدام كل سكربت مكتوبة في أوله.

</div>

---

<div align="center">

Made for personal use and shared as-is · MIT License

</div>
