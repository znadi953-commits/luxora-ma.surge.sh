#!/usr/bin/env python3
"""M2 — darija dataset v1: seed AUTHORED by the studio (100% owned/licensed).
Combinatorial generation from hand-written Moroccan templates: every record
carries provenance, license and consent metadata. Expansion to 10k comes
from the owner's licensed sources through the same cleaning pipeline
(clean_dataset.py) — never scraped conversations without consent."""
import itertools, json, random, re, hashlib, pathlib

OUT = pathlib.Path(__file__).parent / "darija_seed_v1.jsonl"
random.seed(42)

CITIES = ["كازا", "الرباط", "مراكش", "أكادير", "طنجة", "فاس", "وجدة", "العيون"]
PRODUCTS = ["هاد السلعة", "هاد المنتج", "هاد العرض", "هاد الخدمة", "هاد التيشورت", "هاد الصباط", "هاد الهاتف", "هاد الكوسميتيك"]
PRICES = ["99 درهم", "149 درهم", "199 درهم", "249 درهم", "299 درهم", "399 درهم", "499 درهم"]
DELAYS = ["نهارين", "3 أيام", "أسبوع", "24 ساعة", "5 أيام"]

TEMPLATES = [
    ("commerce_prix", "شحال ثمن {p}؟", "ثمن {p} هو {price}، والتوصيل متوفر فـ {city}. الدفع عند الاستلام ممكن."),
    ("commerce_prix", "بشحال كتبيعو {p}؟", "{p} كيدير {price} فـ {city}، والكمية محدودة هاد الأسبوع."),
    ("commerce_livraison", "واش كتوصلو لـ {city}؟", "نعم، كنوصلو لـ {city} فـ {delay}، والدفع عند الاستلام."),
    ("commerce_livraison", "شحال كتاخد التوصيل لـ {city}؟", "التوصيل لـ {city} كياخد {delay} فالغالب، وكنأكدو معاك قبل الإرسال."),
    ("commerce_stock", "واش مازال متوفر {p}؟", "نعم، {p} مازال متوفر دابا. ثمنو {price} ونقدر نحجز ليك واحد."),
    ("support_probleme", "وصلني {p} مكسّر، شنو ندير؟", "سمح لينا بزاف. صيفط لينا تصويرة ديال الضرر وغادي نعاوضو ليك ولا نرجعو ليك فلوسك حسب اختيارك."),
    ("support_suivi", "فين وصلات الكوموند ديالي؟", "عطيني رقم الكوموند وغادي نتحققو من الحالة ديالها دابا ونقول ليك فين وصلات."),
    ("support_retour", "بغيت نرجع {p}، واش ممكن؟", "ممكن فـ 7 أيام إلا كانت السلعة فحالها الأصلية. التبديل كيتم فـ {city} ولا عبر شركة التوصيل."),
    ("rendez_vous", "بغيت نحجز موعد غدا فالصباح", "ممكن. غادي نأكد ليك الموعد ديال غدا فالصباح ونصيفط ليك تذكير قبل بساعة."),
    ("rendez_vous", "واش عندكم بلاصة هاد السيمانة فـ {city}؟", "غادي نشوف الأجندة ديال {city} هاد السيمانة ونرجع ليك بالتواريخ المتوفرة."),
    ("facture", "بغيت الفاتورة ديال {p}", "ممكن. غادي نولد ليك الفاتورة بـ {price} ونصيفطها ليك PDF."),
    ("facture", "واش الثمن فيه TVA؟", "نعم، {price} هو الثمن النهائي شامل الضريبة، والتفاصيل كتبان فالفاتورة."),
    ("admin_horaires", "إمتى كتحلو فـ {city}؟", "كنحلو من الاثنين للسبت، من 9 دالصباح حتى 7 دالعشية فـ {city}."),
    ("admin_horaires", "واش خدامين نهار الأحد؟", "نهار الأحد كنكونو مسدودين، ولكن كنقدرو نجاوبو على الرسائل ونأكدو الطلبات."),
    ("paiement", "واش نقدر نخلص عند الاستلام؟", "نعم، الدفع عند الاستلام متوفر فـ {city} ومدن أخرى. تقدر تخلص كاش ملي توصلك السلعة."),
    ("paiement", "واش كتقبلو CMI؟", "نعم، كنقبلو الدفع بـ CMI وبالتحويل البنكي. الدفع عند الاستلام حتى هو متوفر."),
    ("promo", "واش كاينة شي برومو هاد الأسبوع؟", "كاينة تخفيضات هاد الأسبوع: {p} بـ {price} بدل الثمن العادي، حتى تسالي الكمية."),
    ("promo", "عندكم شي كود تخفيض؟", "تقدر تستعمل كود الترحيب فأول كوموند، وغادي يبان ليك التخفيض قبل ما تأكد."),
    ("conseil_achat", "شنو الفرق بين هاد الموديل والآخر؟", "الفرق الأساسي فالجودة والضمان. إلا كانت الميزانية ديالك محدودة، خود الأساسي؛ إلا بغيتي يدوم، خود الموديل الأعلى."),
    ("conseil_achat", "شنو تنصحني ناخد بـ {price}؟", "بـ {price} أنصحك بـ {p} حيت عندو أحسن توازن بين الثمن والجودة، ومراجعات الزبناء عليه مزيانة."),
    ("commerce_prix", "واش الثمن ديال {p} قابل للتفاوض؟", "الثمن المعروض هو {price}. إلا خديتي جوج، نقدرو نديرو ليك تخفيض صغير ونتفاهمو."),
    ("commerce_prix", "بشحال {p} عندكم فـ {city}؟", "فـ {city}، {p} كيدير {price}، والتوصيل داخل المدينة سريع."),
    ("commerce_livraison", "واش التوصيل مجاني إلا فوتت {price}؟", "نعم، التوصيل كيولي مجاني فوق {price} فـ {city} والمدن القريبة."),
    ("commerce_livraison", "قدّاش كياخد التوصيل خارج {city}؟", "خارج {city} كنحتاجو {delay} إضافية تقريباً، وكنعلموك بالرقم ديال التتبع."),
    ("commerce_stock", "إمتى غادي يرجع {p} للستوك؟", "غادي يوصلنا مخزون جديد هاد الأسبوع. نخلي ليك واحد محجوز بـ {price} إلا بغيتي."),
    ("support_suivi", "الكوموند ديالي تأخرات، فين المشكل؟", "كنعتاذرو على التأخير. غادي نتحققو من الناقل دابا ونرجعو ليك بالسبب والموعد الجديد."),
    ("support_retour", "واش نقدر نبدل اللون ديال {p}؟", "ممكن تبدل اللون فـ 7 أيام إلا كان المنتج ما تستعملش، والتبديل كيتم فـ {city}."),
    ("facture", "صيفط ليا الفاتورة باسم الشركة", "ممكن. عطينا الاسم القانوني ورقم التعريف الضريبي وغادي نخرجو ليك فاتورة بـ {price}."),
    ("paiement", "واش نقدر نخلص بالتقسيط؟", "التقسيط متوفر على الطلبات فوق {price} عبر الشريك المالي، والدفعة الأولى عند التأكيد."),
    ("paiement", "خلصت بالتحويل، كيفاش تأكدو؟", "صيفط لينا وصل التحويل وغادي نأكدو الاستلام ونفعلو الطلب ديالك نيت."),
    ("promo", "إمتى آخر أجل ديال هاد العرض؟", "العرض ساري حتى نهاية الأسبوع ولا حتى تسالي الكمية: {p} بـ {price}."),
    ("rendez_vous", "واش نقدر نبدل الموعد ديالي؟", "ممكن تبدلو قبل 24 ساعة. قولي الوقت الجديد وغادي نأكدوه ليك فـ {city}."),
    ("admin_horaires", "واش كتخدمو فالأعياد؟", "فالأعياد كنخدمو بتوقيت مخفف، وكنعلنو عليه قبل. التوصيل كيتأجل لـ {delay}."),
    ("conseil_achat", "واش {p} مناسب كهدية؟", "مناسب بزاف كهدية: الجودة مزيانة والثمن {price}، ونقدرو نغلفوه ليك."),
    ("support_probleme", "{p} ما خدامش ملي وصلني", "سمح لينا. جرّب إعادة التشغيل، وإلا بقى المشكل صيفط فيديو قصير وغادي نعاوضوه ليك."),
    ("support_suivi", "فين وصلات الكوموند ديالي لـ {city}؟", "الكوموند ديالك فالطريق لـ {city}، والوصول متوقع فـ {delay}. غادي نأكدو مع الناقل."),
    ("support_suivi", "واش الكوموند ديالي خرجات من {city}؟", "نعم، خرجات من {city} وغادي توصلك فـ {delay} فالغالب. رقم التتبع غادي يوصلك بالرسائل."),
    ("support_probleme", "وصلني {p} ناقص، شنو الحل؟", "سمح لينا على هاد الخطأ. غادي نصيفطو ليك الجزء الناقص فـ {delay} ولا نعاوضوك، حسب اختيارك."),
    ("rendez_vous", "بغيت موعد فـ {city} هاد الأسبوع", "ممكن. عندنا بلايص هاد الأسبوع فـ {city}، وغادي نأكدو ليك الموعد ونصيفطو تذكير."),
    ("rendez_vous", "واش الموعد ديالي فـ {city} مأكد؟", "نعم، الموعد ديالك فـ {city} مأكد. وصّل قبل بربع ساعة وخلي معاك بطاقة التعريف."),
    ("paiement", "واش الدفع عند الاستلام متوفر فـ {city}؟", "نعم، متوفر فـ {city}: كتخلص ملي توصلك السلعة، كاش ولا بالبطاقة عند الموزع."),
    ("paiement", "شحال خاصني نخلص دابا باش نحجز {p}؟", "باش تحجز {p} كتخلص عربون صغير، والباقي عند الاستلام. الثمن الكلي {price}."),
    ("admin_horaires", "واش عندكم فرع فـ {city}؟", "نعم، الفرع ديالنا فـ {city} خدام من الاثنين للسبت من 9 حتى 7، والتوصيل متوفر فالمدينة كلها."),
    ("admin_horaires", "واش نقدر نجمع الكوموند من المحل فـ {city}؟", "ممكن. ملي تجهز الكوموند غادي نعلموك، وتقدر تجمعها من محل {city} فـ {delay}."),
    ("rendez_vous", "بغيت نأجل الموعد ديالي فـ {city}", "ممكن تأجلو. غادي نقترحو عليك مواعيد جديدة فـ {city} هاد الأسبوع ونأكدو اللي يناسبك."),
    ("rendez_vous", "شحال كياخد الموعد الأول فـ {city}؟", "الموعد الأول فـ {city} كياخد تقريباً ساعة، ومن بعد كنحددو المتابعة حسب الحاجة."),
    ("support_probleme", "{p} فيه عيب من المصنع، شنو الضمان؟", "الضمان كيغطي عيوب المصنع. صيفط لينا {p} وغادي نصلحوه ولا نعوضوه فـ {delay}."),
    ("support_probleme", "الثمن تزاد عليّ فـ {city} بلا ما تعلموني", "سمح لينا على هاد اللبس. غادي نراجعو الفاتورة ديالك وإلا كان خطأ من عندنا كنصححوه وكنرجعو الفرق."),
    ("rendez_vous", "واش تقدرو تذكّروني بالموعد ديالي فـ {city}؟", "نعم، غادي نصيفطو ليك تذكير قبل الموعد ديالك فـ {city} بـ {delay}، وتقدر تأكدو ولا تبدلو."),
]

def fill_pair(q_tpl, a_tpl):
    slots = {"{p}": random.choice(PRODUCTS), "{price}": random.choice(PRICES), "{city}": random.choice(CITIES), "{delay}": random.choice(DELAYS)}
    for k, v in slots.items():
        q_tpl = q_tpl.replace(k, v); a_tpl = a_tpl.replace(k, v)
    return q_tpl, a_tpl

records, seen = [], set()
for intent, q_tpl, a_tpl in TEMPLATES:
    for _ in range(60):
        q, a = fill_pair(q_tpl, a_tpl)
        key = hashlib.md5((q + "|" + a).encode()).hexdigest()
        if key in seen:
            continue
        seen.add(key)
        records.append({
            "id": f"dz-seed-{len(records)+1:05d}",
            "instruction": q,
            "response": a,
            "intent": intent,
            "language": "ary (darija, Arabic script)",
            "source": "authored-seed-v1 (studio templates)",
            "license": "internal-authored — owned by the project",
            "consent": "n/a — synthetic authored content, no personal data",
        })

# Gate qualité M7 : aucun intent > 24 % du corpus (downsample déterministe).
from collections import Counter as _C
_cap = int(len(records) * 0.24)
_kept, _counts = [], _C()
for _r in records:
    if _counts[_r["intent"]] < _cap:
        _kept.append(_r); _counts[_r["intent"]] += 1
records = _kept
for _i, _r in enumerate(records):
    _r["id"] = f"dz-seed-{_i+1:05d}"
random.shuffle(records)
with OUT.open("w", encoding="utf-8") as f:
    for r in records:
        f.write(json.dumps(r, ensure_ascii=False) + "\n")

from collections import Counter
print(f"records: {len(records)}")
print(Counter(r["intent"] for r in records))
print("file:", OUT)
