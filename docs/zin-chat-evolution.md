# Zin Chat — سجل التطور (Evolution Ledger)

> المنهج: المالك كيعطي تيكنيكات/مصادر/سكيسات → كنقتبس الدرس ديالهم (ماكانسخوهش) →
> كنكيّفو للبنية ديال Zin → **نتبث بالفحص** → commit → journal. أي درس ماتنقلش لـ
> كود إلا ما كان (أ) آمن (ماشي هجوم حي)، (ب) deterministic قدر الإمكان، (ج) مرتبط بمشكل حقيقي ديال Zin.
>
> ملاحظة على الحالة: المالك ما جاوبش على 3 أسئلة (طريقة تقديم المصادر / المحور الأول / واش نحتفظ بهاد الملف)
> — افترضنا: المصادر تتلقا يدويا هنا فالمحادثة، التنفيد بالتدريج من الأكثر أمانا، وهاد الملف مقبول كمtracker
> (ماشي وثيقة رسمية — مجرد سردين داخلي). كل حاجة هنا **متبثة بالكود** ماشي بالكلام.

> نشر prod (2026-12-09): luxora-studio-a409190ok-abdelkarim2.vercel.app → alias luxora-studio-blush.vercel.app — smoke 200/200/200 (/, /login, /api/health).
> نشر prod Reels Factory (2026-12-09): luxora-studio-98m498dtk-abdelkarim2.vercel.app → alias luxora-studio-blush.vercel.app — smoke 200 (/, /login, /api/health) · /admin/reels → 307→/login (sentinel guard كما متوقع).
> نشر prod كازا 3D (2026-12-09): luxora-studio-1yybismn0-abdelkarim2.vercel.app → alias luxora-studio-blush.vercel.app — smoke: / 200 · /casablanca 200 · /casablanca/3d **200** · /opengeoworld (=/index.html) 200 · /opengeoworld/world 200 · basis_transcoder.wasm 200 application/wasm · build-info.json 200 (v1.0.1 Casablanca-fork) · proxy whitelist `/opengeoworld/*`; tsc+preflight PASS (deploy 2: a594f55+proxy fix, smoke بعد كل push).
## مصدر جديد (2026-12-09): « Ai SideBar » (code.xr / Codexr — Instagram) — « Zin AI SideBar » في الشات
| الدرس | التكييف فـ Zin | الحالة |
|---|---|---|
| **لقطة Instagram ديال code.xr « Ai SideBar »**: rail جانبية icon-only + توسيع to panel (ask-AI pill « Ask Friday ⌘J » + chat flyout « Friday » + sections Main/Business/Team/Workspace + badges + avatar) + فندرة بحركة « kitharak » | مبنية نظيفة كـ `src/app-shell/ai-sidebar.tsx` + `.css` ومربوطة فـ `/chat` (الموقعين: signed-in manygpt وتجربة بدون حساب). **ماشي ديكور، كلشi حقيقي**: روابط كلها routes موجودة (`/`، `/chat`، `/atelier`، `/admin`، `/tarifs`، `/agents-gallery`، `/lead-catcher`، `/ad-studio`، `/agents`، `/agents-live`، `/agents-n8n`، `/code`، `/brain`، `/echelle`، `/casablanca`) · « Ask Zin » = نفس مِرور `/api/assistant` (grounded على معرفة الموقع، rate-limit 30/h/IP) مع Enter/زر ووضع typing + « كمل فالشات الكامل ← » · ⌘J يفتح/يطوي اللوحة · bell = آخر 5 أدوات من `/api/admin/audit` **admin فقط** · rail بـ tooltips + حالة محفوظة فـ localStorage (`zin-sidebar`) · mobile: FAB ⚡ + sheet كاملة · `prefers-reduced-motion` محترم | ✅ committed |
| حدود صادقة: ماشي Friday دcode.xr (ديالهم UI mockup)؛ بلاح metrics مخترعة، بلا notifications مزيفة (غير route حقيقي)، بلا ادعاءات | مذكور داخل الصفحة نفسها | ✅ |

- **2026-12-09 (ليل)**: المالك: « Dirha bi couleur noir adapté chat » — الـskin تبدل من plum/amber ديال reel إلى noir ManyGPT: surfaces #050505/#0d0d0d/#141414، borders rgba(255,255,255,.07-.12)، accent cyan→bleu (#67e8f9→#3b82f6) بحال شعار الشات والـrt-avatar، conversation النشطة pastille cyan، Ask pill وorb Zin بالcyan (نفس focus ring ManyGPT)، zsf noir. بلا تغيير فالـJSX ولا فالمنطق — commit `162a5ce`.

## 2026-12-09 (صباحاً) — Chat Zin: compétence + prompts « 3D Cutaway » (أسلوب reel godofprompt « GPT-6.2 Astra »)

- **الحدث**: المالك بعث لقطات Instagram ديال `godofprompt` (« GPT-6.2 Astra can now build a 3D city block you can look inside… Steal the 7 prompts »): يطلب الشات يدير بحالهم.
- **اختار المالك**: بجوج — (أ) skill تلقائية فالمحرك + (ب) 7 prompts فالـ︎Prompts Library — وبدلالت الديفولت **Casablanca** (Anfa / Casa-Port / درب السلطان).
- **لي تزاد**:
  1. `chat-skills.ts` — compétence locale `cutaway-3d` (« Maquette 3D interactive (Three.js) »): kw فرنسي/عربي/إنقليزي (cutaway, maquette 3d, مجسم ثلاثي الابعاد…)، عتبة ≥2 → تتفعل تلقائياً فـ Auto وSite mode، وتتدارج للمستخدم بإشعار 🧩. الـbody = خط أنابيب 7 أوقات (SCÉNARIO → BLOC → INSIDE → LIFE → CAMERA(4 أزرار Street/Station/Top/Bloc + Day/Night + Auto tour 30s) → REBUILD (للمشروع الحقيقي: vrais relatives + labels cliquables par étage) → OFFRE)، بقواعد أمان: **بلا inventions** (prix/surfaces/avis = [à remplir] ou « supposé » étiqueté)، **ما نعلمكش تبعث رسائل** (DRAFTS seulement).
  2. `chat-pro/library.ts` — 7 prompts builtin `/block1`…`/block7` « 🏙️ 3D Block — x/7 »: بلاطات {{lieu/the place/souterrain/pedestrians/project/marche/price}}، ديفولت **Casablanca**، مقالة القلم عمدية: web-search للفولكلورية حية، wait for OK، DRAFTS فقط، never invent contacts.
- **ماتنفذش ليه (ولا الوالو من اللي فالانستغرام حرفياً)**: نصوص الـreel أعدنا كتابتها بأسلوب الستوديو (Casablanca + الترام + grands taxis + bleu locale)، بلاح إقرار اتلفق ديال godofprompt، وبلا سرقة حرفية. ماكنش « GPT-6.2 Astra » — الميزة ديالنا فـ Auto/Site mode.
- **الثقة**: tsc ✅ preflight ✅ · build خاص يخرج من `/chat` (mode Site، « maquette 3D cutaway casablanca ») — سجل ونافد.

## 2026-12-09 (ليلاً) — `/openworld` صار « THE ONE » — prompt واحد فيه كلشي

- **الطلب**: المالك: « 3tini prompts wahda fiha kolchi ».
- **لي تبدّل**: builtin `/openworld` « 🎮 Casa Open-World — الكل في واحد » دابا هو THE ONE: Luxora art director + gameplay engineer — world كازا/ Anfa (أو 60×40m fallback)، GLTFLoader casablanca.glb أو placeholder مصرح، ACES/PCFSoft/fog #0A0C14، Day/Night، palette كازا الكاملة، canvas textures، third-person (WASD/Shift/orbit spring-arm)، ≥2 interiors (Café Anfa / Hôtel Zineb) بـ fade، ~60 NPC instanced، grands-taxis، tram كل 20s، M1 « وصّل قهوى » (+500) + M2 roof bonus (+300)، Auto tour 30s، 60fps + fps measured، HUD « DÉMONSTRATION »، ZERO Rockstar/trademark، DRAFTS، ` ```html ` واحد + ≤10-line report.
- `docs/casa-open-world-prompts.md` فيها THE ONE مكتوب بوضوح (برومبت دينا فاهو).
- **الثقة**: tsc ✅ preflight ✅ deploy + push.

## 2026-12-10 — /maquette v2 = « Casablanca Open-World » (OpenGeoWorld réel + HUD jeu)

- **الطلب**: المالك شاف الـplaceholder (« بنيات بسطاء على #0A0C14 »): « Baghi hadi li sawbna tkon bhal mdina li 3andna … hayd hdik 9dima o bdalha bi hadi … nfs qualité o style … khod ghir fikra dyal game ». اختار: حل Tag A (دمج فـ /maquette)، ارتفاعات متنوعة، مصدر Esri/OSM الحقيقي.
- **ليو تبدّل**: `src/app/maquette/maquette-client.tsx` تعاودو كتابتها بالكامل: **iframe `/opengeoworld` نفس-الأصل** (Same-origin, x-frame-options: SAMEORIGIN) + HUD اللعبة فوقها. placeholders procedural (île flottante/bâtiments canvas/néon/three.js OrbitControls) — حُذفت نهائياً.
- **لازمو كلشي**: زر « ابنّي كازا » → `contentWindow.opengeoworld.pick(33.5731, -7.5898)` + DOM `#next1` click (نفس ما يدير زر Build ديالهم: goStep(2)+build auto) → poll `state.model` (750ms × 240) → `goStep(3)` للوضع walk تلقائياً. إلى 10 ثواني والإطار ما وصلش → fallback واضح (« افتح كازا مباشرة » /casablanca/3d).
- **أدوات اللعبة (HUD)**: Mission 1 « وصّل قهوى Café Anfa → Hôtel Zineb »: 3 خطوات يدوية + عداد « CASA » (500/800)، drag/pinch zoom فالمدينة نفسها (civil)، Day/Night ماكينش فالفورك → ماكندعوش بزعم اليوم/الليل (ما ندعوش بيشة). أزرار: المشي (goStep 3) · جولة 30 ثاني flyTo متتابعة (8s × 4) · presets Street Anfa (z17 pitch 62) / Casa-Port (z16.4) / Top (z15 pitch 0) / Bloc (z13.8).
- **الـlabels honest**: « DÉMONSTRATION · Luxora × OpenGeoWorld (MIT) » فال·HUD HUD. OpenGeoWorld attribution محفوظة وملتزمة.
- **الوثائق**: `docs/maquette-3d-glb-pipeline.md` فيها correction note (GLB viewer مرفوض حسب طلب المالك). journals محدّثة. tsc ✅ preflight ✅.

## 2026-12-09 (ليل) — Casa Open-World (mini-game three.js) فالشات: prompt `/openworld` + doc

- **الحدث**: المالك: « Ghan 3ti chat dyalna hd les prompts o nchofo ach ghay 3tina » — غادي يجرب prompts فالchat ديانا بنفسها.
- **ليتزاد**: (1) prompt builtin جديد `/openworld` « 🎮 Casa Open-World — اللعبة (three.js) »: صفحة واحدة مستقلة، GLTFLoader لـ casablanca.glb (أو placeholder + تصريح)، third-person controller (WASD/Shift + drag orbit spring-arm)، ≥2 interiors (Café Anfa / Hôtel Zineb) بـ fade-to-black، NPC instances + grands-taxis + tram كل 20 ثانية، مهمة « وصّل قهوى » (+500 CASA)، Day/Night، Auto tour 30s للريكورد، أداء 60fps (instancing)، إشارات HUD « DÉMONSTRATION — Casablanca Open-World (Luxora) »، NO Rockstar (ماشي علامة، بلاح أصولهم)، أسماء brands مملوكة/fictives. (2) `docs/casa-open-world-prompts.md` — الأربعة prompts (Blender kit / three.js page / Luxora /chat / reel image) + قيود الصراحة.
- **الحدود**: بلاح GTA براند، بلا أصول Rockstar/موسيقى؛ virtual slice مش open-world تجاري؛ GTA تتعرض اسمها كتتم تستخدم علامة تجارية.
- **المسار الموعود**: المالك يدير /chat بـ /openworld → النتيجة (HTML أو صورة مشكلة) تعود إليّ للتدقيق؛ بمجرد ما تبان صدقية: ندمجها كـ mode فـ /maquette.
- **الثقة**: tsc ✅ preflight ✅ deploy + push.

## 2026-12-09 (ليل) — Maquette: « نجمع بينوهوم: Blender asset + three.js web viewer » — صفحة /maquette جاهزة (hybride)

- **القرار**: المالك اختار الطريق الهجين (Blender للأصول + three.js للصفحة) بدل code-only أو render PNG.
- **لي تبدل**: صفحة جديدة **/maquette** (`src/app/maquette/`) بصفحة Next + `maquette-client.tsx` (three 0.187 bundled):
  - GLB موجود؟ (`/maquettes/casablanca.glb` HEAD → GLTFLoader) → كايعرضو بعد auto-scale/ground+cast shadows، ويخبّي الـplacebo procédural.
  - ماكاينش؟ → placeholder procédural بكون signage « CAFE · ANFA » (CanvasTexture)، marké بوضوح **DÉMONSTRATION procédurale (à remplacer)**.
  - Controls: Street / Station / Top view / Bloc entier · Day/Night (ACES + fog #0A0C14 / يوم سما زرقاء دافئة) · Auto tour 30 s (ease cubic-in-out) · zoom-to-piéton بـ wheel · stop on pointerdown.
  - /maquette public (proxy.ts PUBLIC_PAGES) — بحال /casablanca/3d.
- **Skill `cutaway-3d`** تزاد فيها brique « HYBRIDE GLB »: GLB ما كيتحطش فـرسالة؛ هو فـ `public/maquettes/`؛ chat يدير payload ديال GLTFLoader+OrbitControls+كاميرا+Day/Night؛ Blender export: Y-up, apply transforms, ≤150k tris, textures ≤4K, Draco اختياري (غير مربوط فدابا).
- **doc حقيقي**: `docs/maquette-3d-glb-pipeline.md` — بنية، مواصفات تصدير Blender، déploiement، checklist تحقق، قواعد أمان (ماكانينش .glb = placeholder بصراحة DÉMONSTRATION).
- **الثقة**: tsc ✅ preflight ✅ · **المالك مازال مادارش export** — ملف `.glb` ماكينش فهذا الrepo. الحريّة: افتح Blender عندك، صدّر، حطو هنا، deploy، وشوف badge يولي « ✓ GLB Blender — الواقع ».

## 2026-12-09 (ليل) — الزبون: « Zid lih fi qualité dyal 3d bi les couleurs o kon kay ban ha9i9i » — Renfort qualité visuelle

- **الطلب**: الـmaquette 3D (skill cutaway-3d + /block1…7) تطلع واقعية، بالكويسم وبلألوان ديال ستادنة مراكشية.
- **لي تزاد**: الـskill `cutaway-3d` (chat-skills.ts) دابا فيها قسم كامل « QUALITÉ VISUELLE »: renderer ACESFilmic + sRGB + PCFSoft + exposure 1.05–1.2 + pixelRatio ≤2 · إضاءة (hémisphère ليل / key chaude / fill froide) · fenêtres emissive chaud متنوعة وخداخة وخداخة · façades = CanvasTexture procédurale (bruit plâtre + balcons) · palette Casablanca (whitewash #e8e0d0 / sable #cbb59a / terracotta #b0613a / ocre #c98a2e / cèdre #1f4d3a / bleu #1b4f72 / laiton #b08d3c / asphalt #2b2b30) · fog #0A0C14 + dôme ciel + étoiles + lune · étiquettes HTML overlay بـ vector.project · bloom subtil/vignette · InstancedMesh 60fps.
- و/block2 (« ابني الكتلة ») دابا تطلب نفس المتطلبات حرفياً (ACES، emissive پنجره، palette، canvas textures)، و/block5 دابا Day/Night بحال render حقيقي (نهار: سماء زرقاء دافئة/بيت مفتاح؛ الليل: #0A0C14 fog + lune + نوافذ ضوئية).
- **الثقة**: tsc ✅ preflight ✅ — مازال خاص تجربة chauffeur: /chat → Site mode → « maquette 3d cutaway casablanca »؛ sh3ra dyal الأقسام التقنية تطبق من الـstep 2 بوحدو.

## 2026-12-09 (مساءً) — تصحيح: Ai SideBar هي الآن drawer الشات نفسها (rt-side)

- **القرار**: المالك شاف /chat فالهاتف قال: « Ana baghi hadi ndirha f blast hadi » — حاب الوحدة ديال code.xr تحط فبلاصة الـ drawer القديم (Zin menu)، وماشي جنبو.
- **لي تبدل**: الـ rail اليمينية + زر الفايبر (ai-sidebar.tsx/.css) **تحيدات**؛ عوضها قمنا فـ `chat-client.tsx` نفسها: `<aside className="rt-side zxn">` بسكين Ai SideBar (orb amber + STUDIO WORKSPACE + Ask-Zin pill بـ orb بنفسجي + labels Main/Récents/Chats/Studio + item principal amber + الإخطارات (admin: آخر 5 أدوات من `/api/admin/audit` بضغطة، inline panel). كل شيء حقيقي محفوظ: Nouveau chat، CHATS (قائمة المحادثات + بحث)، Studio (Agents/Assistants/Prompts/Import/Backup/Récap/Réunion)، links ديال السيت، footer مع plan وlogout.
- **ZinAsk**: لوحة « Zin — المساعد » (`src/app-shell/zin-ask.tsx`) هي overlay كاملة تطرا بـ ⌘J (وحتى Escape يسدها) — نفس مِرور `/api/assistant` الحقيقي (grounded، rate-limit). بلا batch، بلا mockup.
- **الجرنال الصباحي فيها ادعاءات قديمة** (يمين/FAB) — دابا مبدلة بهاد الوثيقة.
- **الثقة**: TSC ✅ preflight ✅ النشر: luxora-studio-blush.vercel.app · `/chat`.

## مصدر جديد (2026-12-09): OpenGeoWorld (Urban Geo Analytics، MIT) — « كازا 3D الحقيقية » مكيّفة من Luxora
| الدرس | التكييف فـ Zin | الحالة |
|---|---|---|
| **لقطات Instagram @one_two.explainer**: OpenGeoWorld = full 3D city builder فالمتصفح، MIT، يبني مدينة كاملة من open data (IGN فرنسا / OSM / USGS / Esri / AWS Terrain) فـ 4–8 ثوان، exports GLB/GeoJSON/3D Tiles، labels Measured/Mapped/Estimated/Generated، moteur awe by oncyber (MIT) | بحث على GitHub: repo الحقيقي = **perezjoan/opengeoworld** (v1.0.1) → cloned, **كيّفناه ليفتح على كاسابلانكا** (center `[-7.5898, 33.5731]` zoom 13 بدل باريس) → build (`OGW_BASE_PATH=/opengeoworld pnpm build`) → `public/opengeoworld/` (232 ملف، 16 م، static — ماشي سيرفر، ماشي keys، الاتصالات direct من المتصفح لـ open data) | ✅ committed |
| **« mdina li kayna fi sit » = كازا** (BNI CASA في /casablanca) | (1) صفحة جديدة **`/casablanca/3d`**: iframe إلى `/opengeoworld/` + back-link + attribution كاملة (Urban Geo Analytics MIT · awe/oncyber MIT · OSM ODbL · Esri · AWS Terrain) + توضيح honest للماروك (ما كاينش IGN/USGS → Esri+AWS+OSM، دقة ماشي sub-meter بحال فرنسا). (2) زر-pill جديد في HUD ديال BNI CASA: « 🌆 كازا الحقيقية — 3D مفتوح المصدر ↗ » | ✅ committed |
| **OOM/tsc**: `public/opengeoworld` قاتل tsc (ملفات `.ts` المنشورة جوا world/_next) → `tsconfig.exclude += public/opengeoworld` | ✅ TSC_OK (memory bump 4GB) + preflight PASS — بدون ما نمسوا باقي الكود | ✅ |
| **تحذير دائم تكرر**: arena snapshot kernel-ish rule — كل roll كيمسح `.git/config` + `.gitconfig` + `.git/refs/` (tarj3 .git لـ batch-11-ish). **GitHub هو المرجع الوحيد الدائم** — كل deploy فيه push فوراً | ✅ observed ×2 — استرجعنا بالكامل من origin/main مرتيين اليوم | 📝موثق |

## مصدر جديد (2026-12-09): capture Instagram — « Claude Code + Reels Factory » (mihaill_artificial) — Zin Reels Factory مبني من الصفر
| الدرس | التكييف فـ Zin | الحالة |
|---|---|---|
| **"Reels Factory" cloud pipeline** (لقطة شاشة من المالك: montage UI + عنوان « GTA 6 ») — recherche: 5 projets GitHub public (Vasya1996 reels-factory Claude Code plugin [HeyGen+ElevenLabs, 1-2$/рил] · esb0205/ontrailai clipping [GTA : scout RSS/Twitch → score chat spikes×heatmap×audio → Claude judge frames → 3 clips/jour] · abhisirsat/gta6-cloud-clipper [GitHub Actions 24/7, faster-whisper CPU, Groq→OpenRouter→Gemini, .ass burned, Discord webhook] · StudioDecodeDiffusion/reels-factory [**Remotion** + nuit Claude + Instagram] · Mikhailmaga/reels-factory-skill [Codex skill: Remotion + whisper.cpp local]) — point commun: Whisper + LLM scorer + ffmpeg/Remotion + GitHub Actions, **ماشي Vercel serverless** | الرد: **`/admin/reels` + `/api/reels/analyze`**: تحليل اللقطات من sous-titres (.srt/transcript horodaté) — voie LLM chaîne studio (`routeChatComplete auto strong`) + validateur déterministe (`coerceMoments`: bornes 15–45s، ترتيب، dedup) → repli heuristique (`heuristicMoments`: débit parole + marqueurs excitation + densité répliques). Timeline SVG + moment cards (score /100، hook قابل للنسخ) + downloads: cuts.json · render.sh · captions.srt · README. **Admin-only**. ماكاينش نشر أوتوماتيكي | ✅ committed frais — TSC/preflight/fixture 16/16 |
| **الرندر 1080×1920** — الكلام كلو هنا مستحيل (browser/serverless/no GPU) — الدرس من الـ pipelines كلهم: الرندر كيدوز لـ ffmpeg محلياً أو runner (GHA ~2000 min/شهر مجاني) | **`tools/reels_factory/reels.py`**: probe · analyze (--srt / --whisper via OPENAI_API_KEY ≤25MB) · render (crop 9:16 ↔ blur pad · presets punchy/boxed/clean · ASS chunks 3 mots + HOOK 2.5s bandeau · −14 LUFS · +faststart) · verify (qa.json). اختبر هنا: 75s فيديو توليف → 3 ريلز 1080×1920 PASS (16–18s). الصور frame-extract: hook + captions مبينة ✓ | ✅ متبث بالفيديو |
| **حدود ماشي قابلة للتفاوض**: ماشي facecam auto-detect · ماشي chat-spike Twitch · captions phrase-level مو ماشي word-level · publication يدوية (Meta app = حساب pro) · ماشي HeyGen/ElevenLabs (ماشي مفاتيح) · scoring ماشي ضمانة viralité | موثقة في `docs/reels-factory.md` (شنو كاين/شنو لا) | ✅ موثق |

## المصادر المقروءة حتى الآن (جلسة 2026-12-07)

| المصدر (كما تلقا) | الدرس اللي ينتقل | الرد فـ Zin | الحالة |
|---|---|---|---|
| **RedMuse** (skill pack للpentest — mkazmıyorه) | skills معيارية + tiers (core vs lab) + بوابة تصريح (scope/auth مسجلة قبل أي فحص فعال) + validate-then-report + diff scans | Zin عندو `src/router/chat-skills.ts` (skill registry). **المنفذ دابا**: `agent_audit` table + `src/agent/audit.ts` — سجل لكل من السكايل side-effecting (make_tool/shell_setup/run_code/api_call/data_api/security_audit/reverse_*/linux_tools/skill_scan): who/ask/masked args (secrets→***)/refused?/ok/ms — refusal branches داخلين فالسجل حتى هما · `GET /api/admin/audit` (admin-only). **قرار تصميم**: ماشي hard block — رسالة الشات هي التصريح، false refusals كتكسر المنتج. Tiers core/lab مزال مخطط | ✅ 8cb659f (audit) · ⏳ tiers |
| **MuseFactory** (مصنع برمجيات بـ Erlang/OTP concepts) | ملفات/ماركون كـ queue دائمة · مهمة وحدة فكل cycle · mutex + checkpoint state machine · **crash-only idempotent recovery** (run-ids متتابعة) · supervisor منفصل عن workers · مراجعة بcontext جديد · liveness tick ضد "الموت الصامت" | Zin عندو steps/retry/fallback فـ engine + `/runs` history. **المفروض**: supervisor/watchdog pattern للـ agent runs + idempotency keys للأدوات ذات الأثر (charge/publish/make_tool) | مخطط — ماشي منفذ |
| **Muse-Glimmer 30B (ROCm / RTX 5090)** ("Qwen3.6/Meta" repos، hardware) | نماذج الـ reasoning تصرف ~256 token "تفكير" قبل أول مخرج · **max_tokens < 1024 = جواب خاوي** · prefix caching economics · slot/context budgeting · نشر النتايج "Not supported" كأرصدة | **منفذ**: `reasoningBudget()` فـ `src/router/engine.ts` — أي حد صريح < 1024 على موديل فئة thinking ترفع تلقائياً؛ محتواش | ✅ b290330 |
| **muse-spark-identity-substitution-repro** | envelope ديال الطلب يبدل stochastic argument values (ملف قريب بدل المطلوب — 80/80 نظيف neutral مقابل 12/12 غلط بـ OpenCode envelope)· validate tool args مستقلاً عن النموذج | **منفذ**: `src/agent/envelope.ts` — فحص deterministic للـ args ضد corpus الحقيقي (latin+عربي)، refusal قبل التنفيذ/الcharge؛ 13 فحص regression 🟢 | ✅ b7f52bb |
| **muse-sub-proxy / muse-stack** | Protocol translation لـ OpenAI-compatible · prefix caching economics (stable prefix = رخص) · **model masking بfloor لـ max_tokens** · ميزات modular · quota `/v1/usage` · **403 DataPolicyError على tier Contributor** (لازم opt-in صريح) | **منفذ**: نفس فكرة الـ floor فالـ engine؛ رسالة errorHint لـ 403/DataPolicy تشرح للمستخدم لازم يقبل الـ opt-in صراحة · quota/usage monitoring ماشي منفذ بعد | ✅ b290330 (hint+floor) · ⏳ usage ledger |
| **muse-code-sbx-kit** (Docker sandbox) | sandbox مع **allowlist للشبكة** (auth/update/API فقط) · persistence محدود (auth/session dirs) · kit validate قبل publish | Zin عندو sandbox جزئي فالـ DynamicTool/make_tool path (pre-exist). **المفروض**: network allowlist صريحة للأدوات dynamic | مخطط — ماشي منفذ |
| **Muse Glimmer ROCm/5090** جزئية الأجهزة | DFlash speculative decoding ~1.5–2.5×، acceptance 18–41%، preflight checks، reproducibility بالـ hashes | لا ينزل — ماشي عندنا GPU ولا model serving محلي · الدرس الوحيد القابل للنقل: "انشر النتايج السلبية" + preflight قبل deploy | ✅ مطبّق كممارسة (cap/notes) |

## مصدر جديد (2026-12-07): mattpocock/skills — المهارات الرسمية لهندسة الوكلاء
| الدرس | التكييف فـ Zin | الحالة |
|---|---|---|
| **Alignment قبل التنفيذ**: الوكيل يسول أولا، يوقتشي يبني حاجة غايطة | كود `/grill` جديد: أسئلة حادة (3–7) قبل أي شغل، ماشي code فنفس الجولة، ماشي بناء | ✅ ضمن batch 4 |
| **Spec قبل البناء** (/to-spec) | كود `/spec`: goal بجملة · المستخدم · القيود · **معايير قبول قابلة للفحص** · out-of-scope · أخطر رهان + كيفاش يتدحض | ✅ ضمن batch 4 |
| **TDD red-green-refactor مع تنفيذ** (/tdd) | كود `/tdd`: الاختبار كايتكتب أولا ويتخدم فعليا بـ `run_code` (أحمر ثم أخضر ثم refactor)؛ إلا تعذر — كتسلم الاختبار marki ملول كانش تشغّل | ✅ ضمن batch 4 |
| **Domain modeling / glossary** | `docs/zin-glossary.md` — المعجم المشترك ديال Zin/Luxora بمصطلحات حقيقية (Agent/Tool/Code/Skill/Proof/…) + جدول فصل **human-invoked codes** vs **agent-autonomous** | ✅ ضمن batch 4 |
| **فصل أدوار الإنسان عن الوكيل** | الجدول فالـglossary + قاعدة: skill جدية → code إلا الإنسان كيستدعيها؛ وإلا تبقى خلف الكواليس وتتسجل فالـaudit | ✅ موثق |
| استبدال «vibe coding» بحرص المنهج | 15 code بدل 12، بلا duplicates — selftest `/api/codes?selftest=1` (19 check، 0 فشل ✓) | ✅ متبث |

## مصدر جديد (2026-12-07): Autonomous code agent — l'owner: «qader yjib l-machaquil dyal code dyalk, y-patchi-ihom f github dyalk w y-testi-ihom b rassou. HDA TAHWA ANTEGRE FI CHAT»
| الدرس | التكييف فـ Zin | الحالة |
|---|---|---|
| **agent autonome للإصلاح** | Tool `repo_doctor` فالـchat (admin-only): `status` (صحة repo + CI present؟) · `read` (ملف واحد) · `patch` (الملف كامل content — ماشي diff) → branch → PR — **ما كيمرجش على main حتى كون، بال construction** | ✅ committed bef1f04 |
| **الوكيل يدير الاختبارات** | CI file `.github/workflows/ci.yml` (tsc + envelope 13/13 + preflight على كل PR/push) — **ماقدرتش نpushيو: token ديالنا مافيهش scope `workflow`** (GitHub رفض حتى الـpush). الملف باقي فالـworkspace، والخطوة الحقيقية للمالك: token بـ`workflow` scope | ⏳ blocé على token |
| **Proof pointer داخ PR** | كل PR من doctor: title/finding/verification/checklist مراجعة بشرية + ماشي merge — والـaudit trail (`agent_audit`) يسجل كل عملية | ✅ متبث |
| **Preuve vivante** | PR #2: `docs/repo-doctor.md` ouvert عبر نفس المسار prod (admin gate → branch → PR) — https://github.com/znadi953-commits/luxora-ma.surge.sh/pull/2 | ✅ ouvert |

## مصدر جديد (2026-12-07): l'owner: «Hado huma l-3oyob LI NA9SINA FI CHAT» — 4 claims تسويقية تُفحصed بصراحة
| الـclaim | فين فوقي (الواقع) | شنو زدنا دابا | الحكم |
|---|---|---|---|
| **1. Extended Context (ملايين tokens)** | مستحيل حرفي — حتى مدل ما يقرأش 1M tokens ديالنا. الموجود قبل: `compactHistory` (جدل الـfolding) · `ctx_docs`/`ctx_chunks` (كتب 300k حرف تُقرأ بـ 8k window مع coverage reported) · knowledge-graph | **جديد**: `repo_doctor index` (action=index) — خريطة كاملة للريبو (1563 ملف نصي · 27 MB — مفلترة binaries/locks) + hits مسلسلة بالسكور للـquery (ex: «envelope fidelity» لقط `src/agent/envelope.ts` ✓) + المالك يقرا files action=read؛ map-first/on-demand windows ماشي 1M — coverage مصرّح | ✅ مفيد حقيقي · ❌ ماشي كما الحلم |
| **2. 20-step CoT / Zero-Shot Bug-Free** | «Zero-Shot Bug-Free» **مستحيل** — لا كود بلا bugs. الموجود قبل: `/deep` (phases مرئية) · `task_plan` (multi-turn steps) · `reason_deep` (tensions) · `critic` + `aegis` proof + `verifyClaims` (لا «Done» بلا فحص على الأثر) | الانضباط الموجود ربطناه: `/grill` → `/spec` → `/tdd` (tests تُنفذ) — **المنعطف = process ماشي promise**؛ ما زدتش planner مزور لنفسو | ✅ موجود + مقوّى بالـcodes · ❌ عبارة «bug-free» مرفوضة |
| **3. Artifacts & Live Sandbox** | `run_code` sandbox حقيقي مقفل (no network, 4s, no env) · sessions (notebook عبر الأيام) · artifacts (site/image/video تُعاين فـchat) · `/p/<id>` publish · films | ماشي ناقص حيت كاينة، منعتهاش باش نبان productive بلا جدوى | ✅ موجود · ماكاينش prior missing |
| **4. Browser navigation** | serverless prod ماكايطلعش Playwright لكل request (لا binaries على Vercel، ولا budget). الموجود: `read_url` (صفحة حية كاملة) · `web_search` · `api_call`/`data_api` (APIs حقيقية بزمن حقيقي + results فالـanswer) — هادشي = «يشوف docs جداد ويجرب APIs لحظيا» بصدق | ماشي زدنا browser automation — **لا يمكن** فهاد البنية؛ الموعود بصراحة: عبر tools حقيقية ماشي DOM automation | ✅ بأدوات حقيقية · ❌ scraping/automation SD بقراء |

**الخلاصة للمالك**: من لويبان 4= total، ~3 موجودة فالسيت بصُور متكيفة (موثقة فوقها بلا زيادات مفتعلة)؛ الجديد الوحيد = whole-repo mode (`index`). أي واحد كيقولك «1M tokens / bug-free / browser agent» بلا prefixes ⟹ marketing.

## مصدر جديد (2026-12-07): كتيب Claude Code-style — «terminal · loop · memory · tools · HITL · swarm · AST»
| الـclaim | الموجود ديالنا (متبث) | الجديد اليوم | الحكم |
|---|---|---|---|
| **1. Terminal وملفات مباشرة** | serverless Vercel — ماشي machine حقيقية: `run_code` (sandbox مقفل، no network، 4s) · `shell_setup` (kit للـmachine ديال المستخدم) · `linux_tools` | **repo_doctor = hands على الريبو**: `status`/`read`/`search`/`patch` (branch→PR) — ماشي merge للـmain | ✅ تكيّف صادق |
| **2. Loop (فكّر→نفذ→شوف→رجّع)** | موجودة بنيةً فالشات نفسو: كل tool result كايدخل للـmessages من جديد، retry ×2، answers من reality ماشي من خيال | — | ✅ موجود |
| **3. ذاكرة ضخمة** | compactHistory · ctx_docs · **index** (خريطة 1563 ملف) — يقرا الملفات action=read | — | ✅ موجود (متكيف) |
| **4. أدوات مستهدفة للبحث** | `repo_doctor search` — grep محلي فـrepo (fetch raw بالـchunks متوازية، line numbers): **"envelopeRefusal" → 4 matches / 2 files (1.75s)** · index/read | ✅ NEW |
| **5. HITL & Checkpoints** | `action-proposals`: أي فعل خارج (نشر/إرسال/شراء/ربط API) كيتسجل كاقتراح مرقم بـ **L1/L2/L3** والإنسان كيقبل/يرفض — **الأداة ما كتنفذش بزايد** + repo_doctor ما كيمرجش على main · `/api/action-proposals` | — | ✅ موجود + مقوّى |
| **6. Sub-agents متوازية (swarm)** | `runTeam` — 2–4 lenses فparallel (analyst/builder/critic + designer/lawyer حسب الحاجة) ويكتب المدير الجواب من notes | — (تكيّف موثق؛ ماشي processes معزولة — same router, نفس الجلسة) | ✅ موجود (متكيف، ماشي marketing) |
| **7. AST / embeddings** | `understand_repo` (buildGraph): **graph** ديال structure — files/packages/symbols · imports · cycles · orphans · hubs · entry points · reading order — **regex-based language-aware، ماشي tree-sitter، ولا embeddings** (البحث فالـbrain = keyword) | `search` (grep) كيملا الفراغ ديال البحث الحقيقي | ✅ بصيغة صادقة · ❌ «AST كامل + vectors» غايطة |

**النتيجة**: 7 من 7 لها نظير فالزين بصور متكيفة؛ الجديد الحقيقي = `search` (grep محلي) + توثيق التفاوت مع Claude-Code الحقيقي (لا machine، لا processes معزولة، لا embeddings — ولي؟ تվճر المنتج ماشي من يلاّو marketing).

## مصدر جديد (2026-12-07): Swarm Rebuild (Chrome extension, v1.1.0, Entertainment, repo `DhvanilPatel/swarm-cursors`) — «AI built this website? FAKE!»
**شكون هي**: ليس AI — deterministic «DOM snapshot → blueprint → fake cursors redraw as you scroll» (boxes بcrosshair+badge حجم، texts بtypewriter+caret، pen lines، Go live/Replay). لا agents لا LLM ولا network. tribute لـ Joel Califa's «Swarm». **الكود مالهاش license** — لا نسخ؛ أُعيد بناؤه clean-room.
| الدرس | التكييف فـ Zin | الحالة |
|---|---|---|
| **Theatre صريح > agency مزورة** | الزر **🎬 Replay** فالـpreview ديال الشات (rt-preview): الiframe يعيد srcDoc بـ replay player injected — يقري DOM الحقيقي للموقع المبني، يرسم viewport-by-viewport على canvas، ويختم «REPLAY — rebuilt from the real page · no AI agents» | ✅ منجز + متبث بصريا |
| **الوسم الصادق** | زر «↩️ الحي» للرجوع · Esc/تخطي ✕ · chip «no AI agents» دايما داخل الplayer · تلميح داخ الpanel يقولها صراحة | ✅ منجز |
| **Clean-room** | `src/replay/replay.ts` — صفر سطر من الملف الأصلي؛ البنية (snapshot→blueprint→replay) مِعاد بناؤها بالـcanvas: boxes (bg/border/radius/shadow كما نقراها) · texts (typewriter+caret) · 3 cursors palette · easing · skip/Escape | ✅ منجز |
| **Determinism** | seed من محتوى الصفحة (title+scrollH) — نفس الـreplay كل مرة | ✅ مقصود |
| **ماشي فالـ/p/ pages** | الـreplay اليوم كاينة وبالعكس فالـchat preview فقط؛ /p/<id> تقدر تاخود نفس الحقنة بعد (option لاحق) | ⏳ option |

**تحديث 2026-12-07 (batch 8-bis) «adaptive لكل الشاشات»**: طلبات المالك — Replay يخدم على **TV / mobile / PC / tablet**، وكل site/app/project لازم يكون متكيف. المنفذ:
- `replay.ts`: **re-snapshot + restart على resize/orientation** · dpr cap 2 · **unit scale** (0.72→1.5) تجبر حجم الـcursors/badges على الشاشة · skip button **min-height 36px + tap** · chip يلتف لسطرين على شاشات ضيقة · **prefers-reduced-motion ⇒ الreplay ما يبدأش** · الـbadge ماشي فالـfull-width bars (nav) باش ما يغطي التيكستس.
- **chat-client**: device modes جداد **⬜ tablet (768)** و **📺 TV (1920×1080 logical, مُصغّرة بـ ResizeObserver داخل اللوحة)** + الـpreview **تأخذ الشاشة كاملة كـoverlay على ≤1100px** (tablet) بدل الsqueeze 3-colonnes · barre الأزرار `overflow-x:auto` بدون scrollbar · note مخطية على ≤760px · boutons min-height 38px للمس.
- **المواقع المنشورة /p/<id>**: `injectReplayButton` — الصفحة للزوار **حية 100%**؛ زر عائم «🎬 شاهد البناء — replay» (≥44px) يشعل الreplay على الطلب؛ skip يرجع **الزر**. ماشي auto-play — الزبون المدفوع ما يتضايقش.
- **متبث بـPlaywright على 4 viewports** (390×844 · 834×1112 · 1280×800 · 1920×1080) × جوج modes (auto + fab): chip ظاهر ✓ · skip ⇒ canvas=0 والصفحة حية ✓ · fab يختفي/يرجع ✓ · **صفر console/pageerror** ✓ · `tsc` نظيف ✓.

**متبث حيا (Playwright, file:// fixture — صفحة yacht حقيقية)**: veil الداكن · badge «1280×60» على nav · typewriter caret على H1 · 3 cursors توهج · chip + «تخطي» · صفر console/pageerror · skip ⇒ canvas زال، **الصفحة رجعت حية 100%** (screenshot بعد).

## مصدر جديد (2026-12-07): صورة «Full-Stack Production Reality» (Instagram reel) — 13 طبقة
**شنو هي**: stack ديال production: Frontend · APIs & Backend · Database & Storage · Auth & Permissions · Hosting & Deployment · Cloud & Compute · CI/CD & Version Control · Security & RLS · Rate Limiting · Caching & CDN · Load Balancing & Scaling · Error Tracking & Logs · Availability & Recovery.
| الطبقة | واش Zin يخدم فعليا | الحالة |
|---|---|---|
| Frontend | ✓ (un fichier, responsive, a11y de base) — والتفويض لـbuilder | ✅ |
| APIs & Backend | **data_api** فعلا موجود: endpoint REST عام + key + JSON فPostgres (create/insert/query/list/drop/snippet، mode open/key) | ✅ wired عبر instruction |
| Database & Storage | records JSON par collection؛ **uploads للزبناء فالصفحة = غير ممكن** | ⚠️ صادق |
| Auth & Permissions | /p/<id> **pubblica**؛ password client-side = décor صرف؛ key-mode = كتابة محمية (key hors صفحة عامة) | ⚠️/❌ صادقين |
| Hosting & Deploy | /p/<id> Vercel + Publish + PWA | ✅ |
| Cloud & Compute | serverless Vercel (géré) | ✅/géré |
| CI/CD & Version Control | **❌ مزال — مشروع ما كاينش لكل app (ملف واحد)** | ❌ صادق |
| Security & RLS | CSP sandbox على /p/ (بلا domaine مهيأ) · noopener · escaped inputs · **❌ RLS par tenant (endpoint partagé open/key)** | ⚠️/❌ |
| Rate Limiting | debounce + disabled + honeypot client-side؛ **quota serveur par IP data_api = غير exposé** | ⚠️ |
| Caching & CDN | Vercel CDN + cache ≤300s + **service worker PWA = hors-ligne réel** | ✅/⚠️ |
| Load Balancing & Scaling | Vercel auto-scale (géré) | ✅/géré |
| Error Tracking & Logs | fire-and-forget POST collection="errors" (data_api) = **RÉEL**؛ Sentry dédié = ❌ | ⚠️/❌ |
| Availability & Recovery | PWA offline + repli localStorage | ⚠️ |
**كسيطال**: `src/router/production-reality.ts` — `PRODUCTION_REALITY_INSTRUCTIONS`: 13 طبقة بverdicts ✅/⚠️/❌ + **rapport إجباري** آخر كل livrable (13 سطر + سطر «Ce que je n'ai pas fourni»). **مقرون**: /api/router/chat (creation intent, مع DEV_CRAFT) + /api/agent (agent loop، wakha مع build_website). الفكرة: «متين» بلا maquillage — إذا شي طبقة ما خدماش، xhata ❌.
**مزال ما كاينش**: audit حتمي (production_audit tool بscore /100) — owner اختار «checklist + rapport» بلا audit تلقائي («checklist_prompt»).

## مصدر جديد (2026-12-07/08): طلبات جديد بالفيديو MAS («reunion virtuelle entre un humain & 4 agents IA») → MarocSolar
**الفيديو (MAS)**: Orchestration/Planner تقسّم الـtasks بين agents متخصصين (Email/Researcher/Strategist/Editor)، real-time voice/video (WebRTC/WS)، async workers — Zin فيه 48 agents بنفس الطريقة (طابور graph/atelier/bureau).
**الطلبات de owner**: (1) __data حقيقية على MarocSolar (client حقيقي)__؛ (2) Zin يبني الsite + الـagent؛ (3) leads تدخل فـ data_api/Postgres.
| القطعة | المنفذ | الحالة |
|---|---|---|
| **FACTORY: lead capture généric** | `store.ts` `extractMoroccanPhones` (06/07/+212/00212) + `saveCompanyAgentLead` → جدول جديد `company_agent_leads` (Neon, t-typed, idempotent). كل agent ديال شركة كيسجل الأرقام ديال الزبناء اللي كايحتاجو rappel — **chat فقط ولا POST JSON، بلا مفاتيح** | ✅ dev-verified (lead 0612345678 تبنا + تزرعا 3 SATELLITES) |
| **MarocSolar Agent (seed idempotent)** | `db/index.ts` seed statements (نمط live_agents): `company_agents` slug **`marocsolar`** (MarocSolar Assistant ☀️) + instructions 3 بعثات (commercial/SAV/marché) + SOP honnêtes (zero prix inventé, téléphone فقط demandé pour rappel) + **3 docs** (catalogue-2026: 3kW 24 900 / 6kW 42 000 10y garantie 48h · SAV & garantie · FAQ ONE/ONEE + production dépend). **هيا live dès ce deploy** | ✅ dev-verified (slug + 3 docs + ask citations) |
| **MarocSolar Site (`/home/user/marocsolar/index.html`)** | site كامل: hero (photo unsplash.com vérifiée `photo-1658298775754-5839ffd434cc`)، packs بـ252pointS visual، **simulateur** (conso/prod/couverture/ROI — hypothèses معروضة بلتاريح)، FAQ 6، **فورم leads** → `POST /api/company-agents/marocsolar/ask` بpayload structuré («LEAD MAROCSOLAR — ...») + honeypot + validation `0[67]XXXXXXXX` · **widget script** مكوّن على `company-agents/marocsolar/widget.js` | ✅ Playwright 1280/390 · صفر errors (widget 404 متوقع pre-deploy) |
|**وجب التأكد عليه فالـproduction بعد الـdeploy**: GET `/api/company-agents/marocsolar` → 200 + POST ask بلا رقم هاتف (ماشي leads مزيفة فـprod) | deploy | |

**الحدود**: ما كاينش UI admin تشوف منها الـleads (جدول Neon `dev/company_agent_leads` — الاستعلام لازم SQL أو نضيف صفحة لاحقة) · WhatsApp handoff **فاضي** فالـseed (ما عطاوش رقم — ما نختلقهو) · aucun prix/inventé · publishing الجمهور ديال الsite (/p/<id>) **بانتظار إذن المالك** (action publique) · photo installation Unsplash+ verification غير نهائية نقدر نبدل.

## batch 11 (2026-12-08): «photos adapté-les au site/app» (نفس سلوك agentes صناعة الصور)
**طلب المالك**: الـchat/الـagents لي كيسايبو sites/apps ما كيعطيوش photos adaptées للsujet؛ خاص Zin يعطي تصاور adaptées فعلاً فالجوج الحالات: (1) génération للsujet (2) adaptation ديال photos لي الزبون بعث.
| القطعة | المنفذ | الحالة |
|---|---|---|
| Photos للsujet | jetons `{{GEN: description إنجليزية مفصلة}}` (≤4/page) في `build_website` + `/api/router/chat` (creation intent) | ✅ dev-verified |
| Adaptation من عند الزبون | jetons `{{USER_PHOTO_1..4}}` (attachments) → sharp: rotate تلقائي + 2000px max + WebP q82 + EXIF/GPS خارجيين | ✅ dev-verified |
| Résolution côté serveur | `src/generation/site-photos.ts` `resolveSitePhotos()` — قبل flush فالـchat / قبل تخزين الـartifact فـbuild_website (ما يتسرب حتى token للعميل) | ✅ tsc + fixture أخضرين |
| Fallback صادق | GEN failure → placeholder SVG صريح («image non générée») — Unsplash بقيت فقط SECOURS (ماشي default) | ✅ |
| **PROMETTRE/PROMESSE** | فproduction: storeFreeMedia → Vercel Blob = absolute public URLs → كيبانو حتى فـ/p/<id> (luxora-sites.vercel.app) | ✅ project luxora-studio فيه BLOB_READ_WRITE_TOKEN (prod+preview+dev) — يتحقق عبر connector |

**متبث**: fixture real فيه jetons →GEN (~14 ثا، chain Gemini→FLUX→keyless بحال generate_image) وUSER (dataURL PNG→WebP) → صفحتي `img src="/api/free-media/site_*.webp"` فlocal ✓. **tsc clean**؛ preflight PASS.
**الحدود**: الـbuilder خاصو يكتب jetons (ماشي حتمي 100% — إلا نساها: Unsplash fallback باقية)؛ chain إلا نزلت لـpollinations keyless قد تختم بلogo فالـcorner مكايخباش (tracabilite بحال generate_image). **منشور**: prod `luxora-studio-7h3xdlco2` (alias blush، 2026-12-08) + push origin/main. prod smoke: / · /login · /c/marocsolar · /api/health → 200. live end-to-end site build ما تدارش (بلا owner credentials هاد الجلسة).

## batch 17 (2026-12-09): الإكمال التلقائي + «Project mode» — الشغل الكبير على مراحل
المالك اختار «both» بعد السؤال «wach ymkan lihom ydevlopawe m3a ktrat khdma».
**A — auto-continuation الكل** (engine.ts): الشرط كان `finish=="length" && openFence` — يعني النص الطويل بلا code block كان يتقطع بصمت؛ ولّا: `finish=="length" OR openFence` (MAX 3) — النص النثري كيتقاس ويكمل أوتوماتيك وكذلك الـnotice «continued automatically». ⚠️ ما زال غير قابل للكشف: الموديل اللي يسكت عند الـcap بـfinish="stop" (حالات Groq) — موثق بصراحة.
**B — Project mode** (reprenable، عدة أيام):
- جدول `agent_projects` (MIGRATIONS: id/title/steps jsonb [{label,done,note}]/status active|done|paused) — عبر ensureSchema فـprod؛ خطوة وحدة تتفعّل فـمرة.
- مكتبة `src/agent/projects.ts`: createProject (2–8 خطوات، dedupe، cap) · currentProject (active الأحدث) · currentStep · markStepDone · closeProject + parseurs déterministes (parseProjectMarker «PROJET: titre | étape 1 | …» · hasStepDoneMarker «✅ Étape terminée»).
- chat: كاين resume (kaml، batch 16) وassistant tools=true → الخطوة الحالية تندّد prompt آخر مرة (LIVRE UNIQUEMENT… + ligne «✅ Étape terminée» المطلوبة)؛ بعد الرد: تمّت ✓ تتقدم الخطوة عبر markStepDone + notice («Étape k/n terminée — kaml pour la suivante»)؛ إلا ماركانتش الligne، الخطوة ما تتقدمّاش + status يقول هكاك. بلا active project: تشجيع للـmarker PROJET: والخادم ينشئ المشروع آلياً.
- agent (/agent): tool جديد `project` (create|show|done|close؛ needs 0) — الأجنت يقدر يخطط ويدير chantier طويل حقيقي؛ تمت إضافة bullet فالـsystem prompt ديالو.
- **الصدق**: التقدم يدوي بالعلامة «✅ Étape terminée» — الموديل يقدر ما يكتبهاش، وقتها المشروع ما يتقدمّش (هكا بقصد؛ status يگو السبب)؛ ما تجرّباتش e2e؛ مشروع active واحد فقط.
**متبث**: tsc ✓ preflight ✓ · fixture على DB prod: markers ✓ · create→current→step1(active)→step2(done)→cleanup 1 row ✓ · validation bad-input ✓.
**منشور**: prod `luxora-studio-f2nbrv3vt-abdelkarim2.vercel.app` (alias blush، 2026-12-09) + push origin/main. smoke / · /login · /api/health → 200.

## مصدر جديد (2026-12-09): Rework AI Agent Blueprints (~200 صفحة) + @ai_spare « 50 Project Ideas » (11 صورة) + 32 Claude video skills — تحليل الفجوات
| الدرس | التكييف فـ Zin | الحالة |
|---|---|---|
| **Rework blueprints library** (resources.rework.com/libraries/ai-agents، بالإنجليزية، مصدر خارجي — studio ما كاينوش منتمي ليها) | مكتبة جديدة `src/router/agent-blueprints-library.ts` (5 نصوص: (1) الخريطة الكاملة ديال ~200 صفحة مقسمة على الفئات، (2) الأساسيات مقاطَّعة مع التنفيذ الحقيقي (function calling=TOOLS, multi-agent=Router→Planner→Supervisor→Worker/Critic, RAG=TF-IDF مو ماشي pgvector، memory=chat_memories/agent_memory/agent_projects)، (3) الحوكمة/السلامة مقاطععة مع الحراسات الحقيقية (Input/Output Scan, Approval node, audit)، صافي: ماشي red-team آلية، ماشي Langfuse/OTel، ماشي ISO/SOC2، (4) decision guide n8n/Make/Zapier/Lindy/Copilot Studio/CrewAI/LangGraph/Responses API vs code maison، (5) blueprints par fonction + أفكار @ai_spare (#1/#2/#5/#16/#24/#27/#29/#33/#34/#45 مع repos GitHub ديالهم) + 32 video skills كمرجع ستايل فقط لـ Zin Réalisateur) · مربوطة بالمحمّل فـ `chat-knowledge.ts` بعد AGENT_ARCHITECTURE_LIBRARY | ✅ TSC+preflight+fixture 5/5 HIT؛ دابا wired وغير ملتزم بعد الكتابة د هاد الدرس؟ لا — ملتزم بالـ commit لي جاي |
| **فالثغرات الحقيقية** (موثقة فـ `docs/gap-analysis-rework.md`): لا نوافذ تكلفة multi-tenant (Langfuse-like) · لا eval مستمر (exam cron) · لا reflection LLM (option « qualité max » فقط) · لا CRM/paiement/bancaire réel ( conseil + modèles فقط، وحاشى « تنفذت ») · TF-IDF مخلص مؤقت لحد embeddings · ما كاين غير agent واحد فبزمن · ما كاينش certs (SOC2/ISO) · AI Act Art.50 شفافية UI بلا conformité certifiée | الرد صادق دائما: «هادشي ماشي منفذ دابا؛ هذا لي عندنا... » | ✅ docs/gap-analysis-rework.md |
| **@ai_spare 50 ideas** — مباشرة قابلة للاسترجاع: #33 stripe-samples/accept-a-payment (صفحة CB ديال المواقع) · #45 altcha (anti-spam بلا CAPTCHA) · #24 changedetection.io (page-change/lead engine) · #29 uptime-kuma (monitor) · #16 nextjs-saas-starter + #34 medusajs (e-commerce clients) · #5 gpt-researcher (=اللي عندنا هنا) · #1 gpt4-pdf-chatbot (=bibliothèque chat) | فهرست فالمكتبة + gap doc | ✅ مذكور ماشي منفذ (إلا طلب المالك) |
| **omnibrain_mvp.py** (محمّل أوفلاين بالكلمات-المفتاحية + validate whitelist + confirm high-risk + تنفيذ قوالب convoyeur محاكاة) | درس معماري مفيد لـ «لغة الإشارة»/robot skills — لكن لا يربط هنا بلا قرار المالك (AD21 factory automation ماشي scope Zin) | موثق، ماشي منفذ |
| **Masail_Mathe_Jawaiz.pdf** (Millennium Prize + 1M$ Beal + Erdős + Collatz + Hilbert — بالدارجة، ديال الرياضيات) | لا علاقة بالمنتج — مصدر خارجي للمالك؛ حتى ادعاء «الحل ديال Riemann/Navier-Stokes» عنده يتشاف بحذر شديد (مراجعة مجلات + عامين تحقق + احتمال AI hallucination) | مقروء، غير مرتبط بالكود |

## batch 16 (2026-12-09): « Assistants kaml 3la khdma » — الوكيل يكمّل الشغل فعلاً
المالك: «hd les Assistants li 3andi fi chat khasni ... w9aft wast lkhdama m3a chat mni nzid chi assustants o ngolih kaml 3la khdma khaso kamlha 3la hsb computence dyalo fhmti».
**الجذر**: assistant custom = single completion؛ منين كاين customAssistant كل الـpipelines (agent modulaire / dev / web / installateur) كتطفا بالعقل — داكشي علاش المشروع كيوقف وسط الطريق و«kaml» ما كان غير يرد نص، بلا أدوات حقيقية.
**الحل**: RESUME_TRIGGER (creator.ts؛ Darija/FR/AR/EN: kaml/kemmel/…/كمّل/اكمل/واصل/compl…/termine…/continue…/finish…/reprend…) + فـchat route: `resumeWanted` = customAssistant && assistantTools(default true) && RESUME_TRIGGER && ≤200 حرف && ≥2 user turns. الPLANNER كياخد الطلب الجوهري من التاريخ (ماشي كلمة «kaml»), الpipeline ديال src/router/chat-agent.ts كيدوز (نفس ديال auto mode: site knowledge + web + 48/577 specialists + Critic), وللإجابة كتجي من المساعد بإرشاداته هو. notice مرئي: «🤝 Agents spécialistes consultés». tools=false (assistant chat pur) باقي بلا pipeline. إلا كان الassistant Sites (/sites/i) كتفاعل resolution تاع photos/vidéo (إلا حتوى الرد HTML ب{{GEN:}}).
**الحدود**: ما تمشاتش e2e (خص login+tokens)؛ الحكام IRREVERSIBLE مازال كتسنى confirmation ديالك؛ رسالة قصيرة فيها كلمة «continue» ممكن تطلق الـbridge (بقصد).
**متبث**: tsc نظيف · preflight PASS · fixture RESUME_TRIGGER (17 حالة positiva + 3 سلبية بـlength gate) ✓.
**منشور**: prod `luxora-studio-qtgplrg8u-abdelkarim2.vercel.app` (alias blush، 2026-12-09) + push origin/main. smoke / · /login · /api/health → 200.

## batch 15 (2026-12-09): الذاكرة طويلة المدى للوكلاء — agent_memory على Postgres
المالك: «ok kaml khdma» (بعد مقترح الذاكرة). **التفصيل الصادق للبناء**:
**الجدول** `agent_memory` (MIGRATIONS فـdb/index.ts؛ يتزاد ensureSchema عند أول query فـprod): kind ∈ (semantic/episodic/procedural) + scope + text + source + عمود `fts tsvector generated always (to_tsvector('simple', text)) stored` + GIN index — بحث plein texte عبر `websearch_to_tsquery('simple')` (FR/AR/EN بلا stemming؛ 'simple' تتجاهل اللغات).
**المكتبة** `src/agent/memory.ts`: saveAgentMemory / searchAgentMemory (ts_rank) / listAgentMemory / forgetAgentMemory — كلها never-throw + caps (نص 2000، limit 20).
**الربط**: tool جديد `memory` فـ`TOOLS` (needs 0) — الوكيل دابا يقدر بصدق يقول «记住» عبر save، search، list، forget (id)؛ مذكور فالـprompt عبر TOOLS قائمة.
**صدق إجباري**: **ماشي vector search** — حتى embedding provider مفعّل فـprod؛ هاد الشي tsvector. **Supabase ما تخدامش** (الـapp فيه Neon Postgres عبر DATABASE_URL؛ الـconnector ديال Supabase حاجة ديال الـchat session ماشي infra ديال الـapp). chat_memories (زوّار /chat) ما تبدلاتش — agent_memory هي ذاكرة الـSTUDIO+الأνages. fixture على prod DB: save→search(kind filter)→forget→0 rows بعدو ✓ (رجعت الجدول فارغ).
**متبث**: tsc نظيف · preflight PASS · fixture PASS.
**منشور**: prod `luxora-studio-mvyhksxtw-abdelkarim2.vercel.app` (alias blush، 2026-12-09) + push origin/main. smoke / · /login · /api/health → 200.

## batch 14 (2026-12-09): مصادر المالك — معمارية الوكلاء (10 صور) دخلت المعرفة + 📚 Prompts
المالك: «chof hdo 9rahom mzn ob jbad liya aya haja ghan develope liya chat o les agent o sit complet fhamti stakhrj ti9niyat afkar o fonction deploy» + 10 صور: (1-5) carrousel volkan.js «5 AI projects» (Mini Tesla Autopilot segmentation/IoU · comma dataset · Poker CFR Kuhn/Pluribus · ViT «Image is Worth 16x16 Words» CIFAR-10 · U-Net tumor Dice/233 patients · Text-to-Image latent diffusion Fashion-MNIST)؛ (6) LinkedIn Brij Kishor Pandey «One Architecture Diagram That Explains Every AI Agent» (Perception→Reasoning↔Planning↔Action + Memory + Guardrails + Observability)؛ (7) theagenticaiengineer «AI AGENT ARCHITECTURE — COMPLETE BREAKDOWN» (Claude/GPT/Gemini · ReAct/Plan-Execute/Reflection · LangGraph/CrewAI/Agents SDKs · Working/Episodic/Redis/PostgreSQL · MCP/A2A/Function Calling/Code Sandbox · LlamaIndex/LangChain/Qdrant/Supabase · LangSmith/Langfuse/Guardrails/LLM-as-Judge · Docker/K8s/Bedrock/Cloudflare/Modal)؛ (8-9) Lead Gen Man «How AI Agents Work» + «Types of Memory in AI Agents» (short/long-term · semantic/episodic/procedural · vector vs semantic DB)؛ (10) GoDrivv gridlock trafic — contenu marketing، تقنية صفر (موثقة بصراحة).
**اللي تدرى**: (1) مكتبة معرفة جديدة `src/router/agent-architecture-library.ts` (5 docs؛ كل وثيقة فيها «شنو خدام فالاستوديو دابا» بصراحة: Supervisor = losange «objectif atteint?» · Approval = human-in-the-loop · audit.ts + preflight = observabilité · RAG TF-IDF lexical مشي vecteurs · ما كاينش Redis/pgvector/Langfuse/LangSmith · Vercel serverless بلا containers)؛ مربوكة فـ`chat-knowledge.ts`. (2) 5 prompts builtin جداد (famille Projets ML) فـ📚 Prompts و/: `autopilot` · `pokercfr` · `vitscratch` · `tumorunet` (⚠️ éducatif jamais diagnostic) · `latentdiff` — كل واحد parcours PyTorch حقيقي (dataset مسمى + métrique مسماة).
**الصدق بالنسبة لـ«sit complet»**: حتى مصدر من هاد العشرة ما فيه technique ديال sites/Apps — التوظيف وقع فالchat+agents فقط.
**متبث**: tsc نظيف · preflight PASS · fixture: 4 queries HIT (context ≥16KB) · BUILTIN_PROMPTS 75 فريدة.
**منشور**: prod `luxora-studio-i34owbv7k-abdelkarim2.vercel.app` (alias blush، 2026-12-09) — مع batch 13 (14 launch-video prompts) اللي كان بانتظار go؛ push origin/main. smoke: / · /login · /api/health → 200 (health: commands 75).

## batch 13 (2026-12-09): «14 launch video presets» ديال الأنستagram دخلت للchat
المالك بعث screenshot من Instagram: «14 more launch video presets your AI can make» (card rush · AI prompt send · integration flow · expand & fill · snap board · chart morph · page tour · stack & build · ui unfold · spin cut · hover drop · desk reveal · horizon title · wheel reveal 🔥#14) وطلب: «دخل لي هاد لي prompts fi chat o blasa dyal prompts li kyna fi chat».
**اللي تدرى**: 14 prompt builtin جداد (`l-cardrush`…`l-wheelreveal`) فـ`src/chat-pro/library.ts` (BUILTIN_PROMPTS) — كيبانو أوتوماتيكيا فالـ📚 Prompts dialog وفالـ/ menu (tab «Lancement»), commands فريدة (cardrush…wheelreveal)، كل prompt كيخرج: (a) PROMPT VIDÉO prêt à coller en anglais (Kling/Veo/Sora/Runway)، (b) découpage plan par plan، (c) اتجاه موسيقي، (d) message unique + CTA — مع {{sujet}} + {{duree}} + {{format}} variables.
**الصدق**: هاد النصوص **adaptation du studio** باش تسميات الـpresets — ماشي الـcopy ديال صاحب الـpost الأصلي (ماعندناش). كل prompt فيه تذكير: صادق في الحقائق (لا أرقام/reviews مختلقة — dataset étiqueté « démonstration » si ماعندو metrics المالك).
**متبث**: tsc نظيف · preflight PASS · 0 commands مكررة · 14/14 entries.
**ماشي منشور**: commit محلي فقط؛ deploy/push بانتظار go ديال المالك.

## batch 12 (2026-12-08): «video fi sit kaykhdm adapté» — Option A+B ونشر الفيديو الحقيقي
**Option A** (upload مباشر): أي فيديو مرفق فـ Site/Auto mode → المbrowser يرفع مباشرة للـVercel Blob عبر `/api/blob` الموجود (video/mp4، device path، random suffix) — يتجاوز شبكة السيرفر وحدود اللامتى ؛ الURL يحسب`Video URL:` ligne داخل رسالة <<< >>>.
**Option B** (compression فالمتصفح): `src/media/transcode.ts` — ffmpeg.wasm يعيد ترميز لـ720p H.264+AAC faststart metadata-stripped (timeout 150s؛ fallback للاصلي إذا صغير (<8MB) أو فشل).
**Option C** (HLS): مش خدمت دابا — نحدرها: Vercel serverless ما فيه transcoder؛ browser wasm ladder ثقيل وغير مأخوذ; البديل الصادق: faststart MP4 ( دابا ) أو YouTube unlisted ( siblingAdapté réellement).
**الرزولوشن**: `extractVideoUrls()` يجمع الفيديو الواحد (order, cap 1) وmerge بـ `{{VIDEO_1}}` token؛ إلا ما كين → placeholder honest. `resolveSitePhotos(html, images, videoUrls)` — chat route + agent build_website context wired.
**متبث fixture**: extraction ✓ · token→Blob URL ✓ · about:blank→clean div ✓ · tsc clean · preflight PASS.
**لازم**: المالك يحمى يعيد الإرسال الفيديو فSite mode وpublish جديد — الروstorي immutable.
**منشور**: prod `luxora-studio-mx4d9clch-abdelkarim2.vercel.app` (alias blush، 2026-12-08) + push origin/main (`68f5e0b`)؛ smoke / → 200.

## batch 11f (2026-12-08): طلب «adaptééhad produits» (Site/App mode بصح) — الصاور طلعات، والمحتوى مختلق كامل
الصفحة /p/g3zj7nuwq69f: صور المالك دخلت بصح (zero picsum؛ absolute Blob؛ sizes picker + FAQ + deck gallery + sticky bar صحيحين).
لكن المحتوى ماشي قابل للنشر: (1) « Confirmer la Commande » = localStorage ديال المتصفح + toast «Nous vous contacterons dans 15min» — **ما يوصلش حتى حاجة للمالك** وكذبة على الزبون النهائي؛ (2) **212600000000** + «+212 6 00 00 00 00» + contact@kickslab.ma — أرقام faux؛ (3) **reviews مختلقة** (يوسف/الرباط/مراكش بشارة verified)؛ (4) **claims مختلقة** (890 MAD «-26%»، édition limitée، livraison gratuite، échange 7 jours…)؛ (5) **stock Unsplash « Angle 5/6/7/8 » للمنتج** = خرطومات موهمة بالمنتج مع «Pas d'images trompeuses !» فنفس الصفحة؛ (6) **الفيديو = 4 frames** بلا <video> فالـHTML، ويدعى « Extrait »؛ (7) **markdown leak** («**Dark Burgundy**»)؛ (8) خلّط الموديل 1906A/1906R.
**السبب الجذري**: pipeline الصور حُلّ ✓؛ **contenu الأعمال ما فيه حتى حاجز** — الموديل كيكمل الفراغات بالاختراع.
**الإصلاح (code)**: `BUSINESS_FACTS_RULES` (prompt = بروتوكول): prix/contacts/avis/claims/prétentions فقط ما الزبون عطاه؛ sinon `[à confirmer]` + قائمة فالتقرير؛ **ممنوع reviews مختلقة**؛ **ممنوع localStorage للطلبات** (wa.me/mailto/data_api مع الرقم الحقيقي)؛ **ممنوع «فيديو» بلا <video>**؛ **ممنوع Unsplash كصور منتج**؛ **ممنوع markdown فـHTML**؛ اسم الموديل exact. **متصِل فـcreation system prompt + build_website**.
حراس server-side: تجريد `**gras**` → `<strong>` فالـHTML fence؛ تعطيل wa.me/212[67]?0{7..10} (أرقام faux)؛ «+212 6/7 00 00 00 00» → «+212 [à confirmer]».
**متبث dev**: fixture → markdown cleaned ✓ · wa.me neutered ✓ · footer masked ✓ · tsc نظيف.
**ماشي إصلاح رجعي**: الصفحات القديمة باقية (3b2328…، lq77…، g3zj7…) — خاص إعادة توليد بعد deploy + المالك يعطي الحقائق (الثمن/الرقم/الموديل/التسليم). خاصة: الفيديو الحقيقي ماشي متاح (VID manifest+frames فقط).
**منشور**: prod `luxora-studio-bfxh5l1wu-abdelkarim2.vercel.app` (alias blush، 2026-12-08) + push origin/main (`3224d5a`)؛ prod smoke / · /login · /api/health · /c/marocsolar → 200؛ manifest blush → 200. **luxora-sites ماتحرّكش مضاعاً** (التغييرات/الروابط /api/pwa لپگعد تبقى 404) — يحتاج نقل الـalias لكيل خدام، قرار المالك.
## batch 11e (2026-12-08): صفحة المنشورة /p/lq77n0q4b8r3 فيها صاور الزبون بصح — لكن PWA ميتة
✓ پيج NB 1906R (`site_*.webp` ×3 من uploads ديالو، WebP ≈45–120KB؛ structure كاملة + #commande موجود؛ picsum = 0.
✗ ليه: `/api/pwa/<id>/manifest.webmanifest` → **404** على luxora-sites (SITES_HOST يُقفل /api/*) و**401** على blush (session gate؛ /api/pwa ماشي allowlisted) → الزر «Installer» فالصفحة مايقدرش يخدم فكل المتصفحات.
**الإصلاح**: proxy bypass لـ`/api/pwa/` (read-only Blob، فاقد أي user data؛ نفس منطق /p/)؛ CTA «Installer l'app» بدل «sur PC / Mac». التأثير يظهر حتى للصفحات المنشورة دابا (بلا re-publish).
**منشور**: طلعت مع release 11f (prod `luxora-studio-bfxh5l1wu-abdelkarim2.vercel.app`، alias blush، 2026-12-08؛ push `3224d5a`) — PWA manifest 200 على blush؛ luxora-sites باقي 404 (قرار المالك).
## batch 11d (2026-12-08): المنشور /p/3b2328sjlldt فيه picsum.photos random — 0 صور من الزبون
الصفحة المنشورة (NB 1906R « Boutique Officielle »): كل الصور `picsum.photos/seed/*`، صفر upload من الزبون، CTA « Commander » ← `#commander` غير موجود، claims تسويقية ماشي متحققة (« Boutique Officielle »، « Stock Limité »). المنشور نتاج build قبل ديال 11b/11c (+ الموديل ما سمع گاع قواعد الphotos).
**الإصلاح (آخر طبقة server-side)**: `resolveSitePhotos` يطوّ أي `<img>` من: picsum / source.unsplash / placekitten / placehold.co / dummyimage / loremflickr → **image générée للsujet** (من alt + باقي الـGEN budget) أو placeholder صادق. images.unsplash.com curated لا تتحذف.
**متبث dev**: fixture حقيقي (2 picsum + 1 unsplash curated) → التخليص كامل، curated باقٍ، picsum = 0 ✓. tsc نظيف.
**الحل الرجعي معدوم**: لازم يعاد توليد وre-publish؛ الموقع السالف يقدر المالك ينزلو من /admin (تاب « Sites publiés » — زر أوقف).
**منشور**: prod `luxora-studio-q9jlvamve-abdelkarim2.vercel.app` (alias blush، 2026-12-08) + push origin/main (`e48f2eb`)؛ prod smoke / · /login · /c/marocsolar · /api/health → 200.
## batch 11b (2026-12-08): مالك بلغ فشل «3tayto photo o galt lih adaptéhom fi sit ma adaptahomch» — إصلاح الجذور
3 أسباب: (1) SITE_PHOTO_RULES ما توصلتش للchat creation system prompt؛ (2) الرزولوشن كان يشوف last turn images فقط → photos فmessage سابق ما كيبقاوش؛ (3) الـbuilder نسي jetons → حتى رزولوشن ما كاين.
**الإصلاح**: `conversationImages()` (collect-all, cap 4) فchat + agent routes · SITE_PHOTO_RULES فsystem prompt ديال creation · `resolveSitePhotos` ولى يطوي أي `<img src="data:…">` inline → WebP مُحسّن (≤4) **+** إذا المستخدم عطا photos والصفحة النهائية فيها حتى photo من ديالو → gallery block مقروء قبل `</body>` (styled, lazy, grid responsive) — حتى photo ماتضيع.
**متبث dev**: fixture حقيقية — tokens→webp ✓ · HTML بلا jetons + client photo → gallery injected ✓ · inline data: URL → externalized ✓ · GEN ≈6s ✓ · tsc نظيف. **منشور**: prod `luxora-studio-f3mhkisfb` (alias blush، 2026-12-08) + push origin/main (`4ded66a`). prod smoke: / · /login · /c/marocsolar · /api/health → 200. live end-to-end ماشي متحقق.


