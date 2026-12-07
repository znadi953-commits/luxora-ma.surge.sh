# Zin / Luxora Studio — المعجم المشترك

مصدر واحد للحقيقة حول المصطلحات المهنية ديال السيت وهاد الـrepo — باش الوكيل (وحتى المطوّر) ياخد المعنى الصحيح ماشي تخمين. متكيّف من mattpocock/skills (domain modeling): التوثيق ديال اللغة ديال المجال أهم من التوثيق ديال الكود.

| المصطلح | المعنى فهاد السيت (ماشي المعنى العام) |
|---|---|
| **Agent / Zin Agent** | الوكيل اللي كيدير المحادثة تاع `/api/agent`: كيسول، يختار الأداة، ينفذ خطوات، يجاوب. ماشي chatbot بالمنى العام — عندو loop حقيقي step-by-step مع charges. |
| **Tool** | وحدة تنفيذ فـ `src/agent/tools.ts`: name + signature + run() حقيقي. فشلها = التكلفة تتراجع (giveBack). ماشي "ميزة ادّعائية". |
| **Code** (`/brief` حتى `/tdd`) | كلمة فالأول د الرسالة كتغيّر طريقة التنفيد لهاد الجولة فقط. 15 code — الإنسان يكتبو، ماشي الوكيل يختارهم. ما كاينش "synonym" مموّه لنفس القوة. |
| **Skill** (chat-skills.generated) | طريقة شغل مُحقنة فالـsystem prompt وقت الطلب يطابقها — الوكيل ينفذها فنفس المحادثة، ماشي استدعاء أداة. **Agent-side**، ماشي slash code. |
| **Learned skill** | إجراء كتبلولو Zin لنفسو بعد مهمة نجحت (learned_skills) — عندو uses/wins، وماشي حقيقة حتى يثبت. |
| **Envelope fidelity** | تحقق أن arguments ديال الـtool忠实ة للمحادثة (ماشي مستبدلة احتماليا) قبل التنفيذ — `src/agent/envelope.ts`. قريب = refused؛ ملفق = مسموح بـ note. |
| **Proof (Aegis)** | لا "Done" بلا تحقق على الأثر نفسو: بنية، accessibility، روابط، فراغات — `src/agent/aegis.ts`. |
| **Taint / guard** | بوابة الـingress (inspectInbound) والـegress (screenToolCall/Result) — تعامل مع الخارجي كـdata ماشي instructions. |
| **Charge / giveBack** | الخصم من الرصيد ذاري قبل التنفيذ؛ الفشل = رجيعتو. admin = مجاني دايما. |
| **Audit trail** | سجل `agent_audit`: اللي شغال + واش اتمنع + واش نجح — **بوابة تدقيق ماشي hard block**. |
| **`/live` (Zin Live)** | الحلقة العامة: 4 orbs (Ops/Researcher/Strategist/Editor) كيقراو show مبني من أرقام حقيقية د DB (730 مستخدم دابا). Or دخلو بقرعة. |
| **Public/dev schema** | DB عندها نشاط dev و prod؛ أي اختبار محلي لازم DB_SCHEMA=dev — الكتابة فـpublic محظورة بلا إذن. |
| **`/p/<id>`** | موقع تنشر عبر السيت — `published_sites` tracked، يمكن يتوقف (404) من /admin. |
| **Darija-first** | لغة التصميم والواجهة — Arabic فـMorocco + French. User writes Latin Darija → Latin answers (script-guard). |
| **Preflight** | `npm run preflight` — بوابة قبل build/deploy (tsc + envelope 13/13 + scan المفاتيح + LIVE=1). |
| **Tracker** | `docs/zin-chat-evolution.md` — سجل source → lesson → status. أي مصدر جديد ينكتب هنا أولا. |

## لفصل الإنسان/الوكيل (ماخاصش يتخلط)

| يكتبه الإنسان (codes وجرّوه يدويا) | ينفذه الوكيل فالخلفية (ماشي codes) |
|---|---|
| `/brief /deep /pitch /devil /compare /scout /build /sources /eli5 /teach /check /ghost /grill /spec /tdd` | chat-skills (selectSkill) · learned skills · envelope gate · audit trail · preflight |

قاعدة: أي skill جدية للنزين تدخل كـ**code** إلا إذا كان الإنسان هو اللي كيستدعيها؛ غير هيك خاصها تبقى خلف الكواليس وتتسجل فالـaudit.
