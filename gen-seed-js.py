#!/usr/bin/env python3
"""MasrGuide Admin — generate seed-data.js for the admin site.

Reads:
  ../masrguide-v2/data-v2.json   (290 places, 98 services, categories, meta)
  ../masrguide-v2/i18n-v2.js     (window.MG_LANGS + window.MG_I18N, 153 keys x 11 langs)

Writes:
  seed-data.js  ->  window.MG_SEED = { places, services, categories,
                                        translations, languages, settings }

Notes:
- Translations seed: every key for every language, status 'approved'
  (the i18n file is the reviewed source of truth).
- Languages seed: from MG_LANGS, all enabled, order = list order.
- Languages are stored in Firestore under mg_settings/languages
  (there is no mg_languages collection in the security rules).
- Settings seed: site name/tagline, payment mode 'free', homepage
  sections, theme. These are DEFAULTS only — editable from the admin.
- Run ONLY after ../masrguide-v2/photos-report.json exists, so the
  seed places carry their verified photos.
"""
import json, os, re, subprocess, sys

BASE = '/home/hatch/workspace/masrguide-v2'
OUT = '/home/hatch/workspace/masrguide-admin/seed-data.js'

def main():
    report = os.path.join(BASE, 'photos-report.json')
    if not os.path.exists(report):
        print('PENDING: photos-report.json not found yet — photos step still running.')
        print('Run this script again after the photo verification finishes.')
        sys.exit(2)
    data = json.load(open(os.path.join(BASE, 'data-v2.json')))

    # Extract MG_LANGS + MG_I18N via node (the file uses single-quoted
    # JS literals, so plain json.loads cannot parse it).
    node_js = """
const fs = require('fs');
const vm = require('vm');
const sandbox = { window: {} };
const ctx = vm.createContext(sandbox);
vm.runInContext(fs.readFileSync('/home/hatch/workspace/masrguide-v2/i18n-v2.js', 'utf8'), ctx);
fs.writeFileSync('/tmp/i18n-extract.json', JSON.stringify({
  langs: sandbox.window.MG_LANGS, i18n: sandbox.window.MG_I18N }));
"""
    subprocess.run(['node', '-e', node_js], check=True)
    extracted = json.load(open('/tmp/i18n-extract.json'))
    langs = extracted.get('langs', [])
    i18n = extracted.get('i18n', {})

    translations = {}
    for lang in langs:
        code = lang['code']
        values = {}
        for key, per_lang in i18n.items():
            if code in per_lang:
                values[key] = {'text': per_lang[code], 'status': 'approved'}
        translations[code] = {
            'code': code, 'name': lang.get('name', code),
            'native': lang.get('native', code), 'dir': lang.get('dir', 'ltr'),
            'enabled': True, 'order': langs.index(lang),
            'values': values,
        }

    languages = [{
        'code': lang['code'], 'name': lang.get('name', lang['code']),
        'native': lang.get('native', lang['code']), 'dir': lang.get('dir', 'ltr'),
        'enabled': True, 'order': i,
    } for i, lang in enumerate(langs)]

    # Bot defaults mirror DEFAULT_BOT in app.js (rule-based trip planner).
    bot = {
        'welcome': {
            'ar': 'أهلاً بك في مصر جايد! سأساعدك أخطط رحلتك خطوة بخطوة. لنبدأ:',
            'en': 'Welcome to MasrGuide! I will help you plan your trip step by step. Let’s start:',
            'fr': 'Bienvenue sur MasrGuide ! Je vais vous aider à planifier votre voyage étape par étape. Commençons :',
            'de': 'Willkommen bei MasrGuide! Ich helfe dir, deine Reise Schritt für Schritt zu planen. Los geht’s:',
            'es': '¡Bienvenido a MasrGuide! Te ayudaré a planificar tu viaje paso a paso. Empecemos:',
            'it': 'Benvenuto su MasrGuide! Ti aiuterò a pianificare il tuo viaggio passo dopo passo. Iniziamo:',
            'ru': 'Добро пожаловать в MasrGuide! Я помогу спланировать вашу поездку шаг за шагом. Начнём:',
            'zh': '欢迎使用 MasrGuide！我会一步步帮你规划行程。开始吧：',
            'ja': 'MasrGuideへようこそ！ステップごとに旅行プランをお手伝いします。始めましょう：',
            'tr': 'MasrGuide’a hoş geldiniz! Gezinizi adım adım planlamanıza yardımcı olacağım. Başlayalım:',
            'pt': 'Bem-vindo ao MasrGuide! Vou ajudar você a planejar sua viagem passo a passo. Vamos começar:',
        },
        'questions': {
            'days': {'ar': 'كم عدد أيام رحلتك؟', 'en': 'How many days is your trip?', 'fr': 'Combien de jours dure votre voyage ?', 'de': 'Wie viele Tage dauert deine Reise?', 'es': '¿Cuántos días dura tu viaje?', 'it': 'Quanti giorni dura il tuo viaggio?', 'ru': 'Сколько дней продлится ваша поездка?', 'zh': '你的行程一共几天？', 'ja': '旅行は何日間ですか？', 'tr': 'Geziniz kaç gün sürecek?', 'pt': 'Quantos dias dura a sua viagem?'},
            'budget': {'ar': 'ما ميزانيتك اليومية للشخص؟', 'en': 'What is your daily budget per person?', 'fr': 'Quel est votre budget quotidien par personne ?', 'de': 'Wie hoch ist dein Tagesbudget pro Person?', 'es': '¿Cuál es tu presupuesto diario por persona?', 'it': 'Qual è il tuo budget giornaliero a persona?', 'ru': 'Какой у вас дневной бюджет на человека?', 'zh': '每人每天的预算是多少？', 'ja': '1人あたりの1日の予算は？', 'tr': 'Kişi başı günlük bütçeniz nedir?', 'pt': 'Qual é o seu orçamento diário por pessoa?'},
            'interests': {'ar': 'ما أنواع السياحة التي تهمك؟ (يمكنك اختيار أكثر من نوع)', 'en': 'Which tourism types interest you? (you can choose more than one)', 'fr': 'Quels types de tourisme vous intéressent ? (plusieurs choix possibles)', 'de': 'Welche Tourismusarten interessieren dich? (Mehrfachauswahl möglich)', 'es': '¿Qué tipos de turismo te interesan? (puedes elegir más de uno)', 'it': 'Quali tipi di turismo ti interessano? (puoi sceglierne più di uno)', 'ru': 'Какие виды туризма вам интересны? (можно выбрать несколько)', 'zh': '你对哪些旅游类型感兴趣？（可多选）', 'ja': '興味のある観光タイプは？（複数選択可）', 'tr': 'Hangi turizm türleri ilginizi çekiyor? (birden fazla seçebilirsiniz)', 'pt': 'Quais tipos de turismo interessam a você? (pode escolher mais de um)'},
            'city': {'ar': 'من أي مدينة ستبدأ رحلتك؟', 'en': 'Which city will you start your trip from?', 'fr': 'De quelle ville commencerez-vous votre voyage ?', 'de': 'In welcher Stadt startest du deine Reise?', 'es': '¿Desde qué ciudad comenzarás tu viaje?', 'it': 'Da quale città inizierai il tuo viaggio?', 'ru': 'Из какого города вы начнёте поездку?', 'zh': '你将从哪个城市开始行程？', 'ja': 'どの都市から旅行を始めますか？', 'tr': 'Gezinize hangi şehirden başlayacaksınız?', 'pt': 'De qual cidade você começará sua viagem?'},
            'group': {'ar': 'من معك في الرحلة؟', 'en': 'Who is travelling with you?', 'fr': 'Qui voyage avec vous ?', 'de': 'Wer reist mit dir?', 'es': '¿Quién viaja contigo?', 'it': 'Chi viaggia con te?', 'ru': 'Кто путешествует с вами?', 'zh': '谁和你一起旅行？', 'ja': '誰と旅行しますか？', 'tr': 'Sizinle kim seyahat ediyor?', 'pt': 'Quem viaja com você?'},
            'language': {'ar': 'بأي لغة تفضل المتابعة؟', 'en': 'Which language do you prefer?', 'fr': 'Quelle langue préférez-vous ?', 'de': 'Welche Sprache bevorzugst du?', 'es': '¿Qué idioma prefieres?', 'it': 'Quale lingua preferisci?', 'ru': 'Какой язык вы предпочитаете?', 'zh': '你更喜欢用哪种语言？', 'ja': '希望の言語は？', 'tr': 'Hangi dili tercih edersiniz?', 'pt': 'Qual idioma você prefere?'},
        },
        'replies': {
            'noResults': {'ar': 'لم أجد أماكن مطابقة لاختياراتك — جرّب توسيع الميزانية أو إضافة نوع سياحة آخر.', 'en': 'I found no places matching your choices — try a bigger budget or another tourism type.', 'fr': 'Aucun lieu ne correspond à vos choix — essayez un budget plus large ou un autre type de tourisme.', 'de': 'Ich habe keine passenden Orte gefunden — versuche ein höheres Budget oder eine andere Tourismusart.', 'es': 'No encontré lugares que coincidan con tus elecciones; prueba con un presupuesto mayor u otro tipo de turismo.', 'it': 'Non ho trovato luoghi corrispondenti alle tue scelte: prova un budget più alto o un altro tipo di turismo.', 'ru': 'Подходящих мест не найдено — попробуйте увеличить бюджет или выбрать другой вид туризма.', 'zh': '没有找到符合你选择的地方——请尝试提高预算或选择其他旅游类型。', 'ja': '条件に合う場所が見つかりませんでした。予算を上げるか、別の観光タイプをお試しください。', 'tr': 'Seçimlerinize uyan yer bulunamadı — bütçeyi artırmayı veya başka bir turizm türü seçmeyi deneyin.', 'pt': 'Não encontrei lugares correspondentes às suas escolhas — tente um orçamento maior ou outro tipo de turismo.'},
            'done': {'ar': 'خطتك جاهزة! إليك برنامجك اليومي والتكلفة التقديرية وقائمة التجهيزات.', 'en': 'Your plan is ready! Here is your daily itinerary, estimated cost and packing list.', 'fr': 'Votre itinéraire est prêt ! Voici votre programme quotidien, le coût estimé et la liste de bagages.', 'de': 'Dein Plan ist fertig! Hier sind dein Tagesprogramm, die geschätzten Kosten und die Packliste.', 'es': '¡Tu plan está listo! Aquí tienes tu itinerario diario, el costo estimado y la lista de equipaje.', 'it': 'Il tuo piano è pronto! Ecco il tuo itinerario giornaliero, il costo stimato e la lista dei bagagli.', 'ru': 'Ваш план готов! Вот программа по дням, примерная стоимость и список вещей.', 'zh': '你的计划已就绪！以下是每日行程、预估费用和打包清单。', 'ja': 'プランが完成しました！日程、概算費用、持ち物リストはこちらです。', 'tr': 'Planınız hazır! İşte günlük programınız, tahmini maliyet ve hazırlık listeniz.', 'pt': 'Seu plano está pronto! Aqui está seu itinerário diário, o custo estimado e a lista de bagagem.'},
            'askAgain': {'ar': 'هل تريد تعديل أي شيء في الخطة؟', 'en': 'Would you like to change anything in the plan?', 'fr': 'Voulez-vous modifier quelque chose dans le plan ?', 'de': 'Möchtest du etwas am Plan ändern?', 'es': '¿Quieres cambiar algo del plan?', 'it': 'Vuoi modificare qualcosa nel piano?', 'ru': 'Хотите что-то изменить в плане?', 'zh': '想修改计划中的任何内容吗？', 'ja': 'プランを変更しますか？', 'tr': 'Planda bir şey değiştirmek ister misiniz?', 'pt': 'Quer alterar algo no plano?'},
            'tooExpensive': {'ar': 'التكلفة التقديرية أعلى من ميزانيتك — قلّلت عدد الأماكن المدفوعة واخترت بدائل مجانية.', 'en': 'The estimated cost is above your budget — I reduced paid places and picked free alternatives.', 'fr': 'Le coût estimé dépasse votre budget — j’ai réduit les lieux payants et choisi des alternatives gratuites.', 'de': 'Die geschätzten Kosten liegen über deinem Budget — ich habe kostenpflichtige Orte reduziert und kostenlose Alternativen gewählt.', 'es': 'El costo estimado supera tu presupuesto: reduje los lugares de pago y elegí alternativas gratuitas.', 'it': 'Il costo stimato supera il tuo budget: ho ridotto i luoghi a pagamento e scelto alternative gratuite.', 'ru': 'Примерная стоимость превышает бюджет — я сократил платные места и выбрал бесплатные альтернативы.', 'zh': '预估费用超出你的预算——我减少了付费景点并选择了免费替代方案。', 'ja': '概算費用が予算を超えています。有料スポットを減らし、無料の代替案を選びました。', 'tr': 'Tahmini maliyet bütçenizi aşıyor — ücretli yerleri azalttım ve ücretsiz alternatifler seçtim.', 'pt': 'O custo estimado está acima do seu orçamento — reduzi os lugares pagos e escolhi alternativas gratuitas.'},
        },
        'rules': {
            'interestWeights': {'religious': 1, 'cultural': 1, 'historical': 1, 'entertainment': 1, 'therapeutic': 1, 'sports': 1, 'safari': 1},
            'budgetCaps': {'economical': 500, 'medium': 2000, 'luxury': 10000},
            'placesPerDay': 3,
            'pace': {'solo': 'fast', 'couple': 'medium', 'family': 'slow', 'friends': 'medium'},
        },
        'packing': {
            'historical': {'ar': ['حذاء مريح للمشي الطويل', 'كتاب أو دليل عن الآثار', 'نظارة شمس', 'قبعة شمس', 'زجاجة ماء', 'كاميرا'], 'en': ['Comfortable walking shoes', 'A guidebook about the monuments', 'Sunglasses', 'Sun hat', 'Water bottle', 'Camera']},
            'religious': {'ar': ['ملابس محتشمة', 'غطاء رأس للزيارة', 'حذاء مريح للمشي', 'زجاجة ماء', 'كاميرا'], 'en': ['Modest clothing', 'Head covering for visits', 'Comfortable walking shoes', 'Water bottle', 'Camera']},
            'cultural': {'ar': ['حذاء مريح', 'كاميرا', 'دليل سياحي أو تطبيق', 'قبعة شمس', 'زجاجة ماء'], 'en': ['Comfortable shoes', 'Camera', 'Guidebook or app', 'Sun hat', 'Water bottle']},
            'entertainment': {'ar': ['ملابس مريحة', 'نظارة شمس', 'واقي شمس', 'كاميرا', 'نقود للتذاكر'], 'en': ['Comfortable clothes', 'Sunglasses', 'Sunscreen', 'Camera', 'Cash for tickets']},
            'therapeutic': {'ar': ['ملابس سباحة', 'منشفة', 'واقي شمس', 'ملابس قطنية خفيفة', 'زجاجة ماء'], 'en': ['Swimwear', 'Towel', 'Sunscreen', 'Light cotton clothes', 'Water bottle']},
            'sports': {'ar': ['ملابس رياضية', 'حذاء رياضي', 'زجاجة ماء', 'واقي شمس', 'حقيبة صغيرة'], 'en': ['Sports clothes', 'Sports shoes', 'Water bottle', 'Sunscreen', 'Small backpack']},
            'safari': {'ar': ['حذاء صحراوي', 'قبعة شمس', 'واقي شمس', 'زجاجة ماء', 'بطارية احتياطية', 'جاكيت خفيف لليل'], 'en': ['Desert boots', 'Sun hat', 'Sunscreen', 'Water bottle', 'Power bank', 'Light jacket for the night']},
        },
    }

    settings = {
        'bot': bot,
        'site': {
            'name': {'ar': 'MasrGuide | مصر جايد', 'en': 'MasrGuide'},
            'tagline': {'ar': 'منصة سياحية ذكية لمصر', 'en': 'Smart Tourism Platform for Egypt'},
            'dataUpdated': data.get('meta', {}).get('dataUpdated', '2026-11-28'),
            'dataSource': 'Ministry of Tourism and Antiquities / Egyptian Tourism Authority',
        },
        'payment': {'mode': 'free'},
        'booking': {'dailyCap': 5, 'enabled': False, 'texts': {'bkDate': {'ar': 'التاريخ', 'en': 'Date'}, 'bkFailed': {'ar': 'تعذّر إرسال الطلب — حاول مجدداً.', 'en': 'Could not send the request — please try again.'}, 'bkLimit': {'ar': 'وصلت للحد اليومي للطلبات من هذا الجهاز — حاول غداً.', 'en': 'You reached today’s request limit for this device — try again tomorrow.'}, 'bkName': {'ar': 'الاسم', 'en': 'Name'}, 'bkOffline': {'ar': 'الحجز غير متاح حالياً — تحقق من الاتصال وحاول مجدداً.', 'en': 'Booking is unavailable right now — check your connection and try again.'}, 'bkPhone': {'ar': 'رقم التليفون', 'en': 'Phone number'}, 'bkSend': {'ar': 'إرسال الطلب', 'en': 'Send request'}, 'bkSuccess': {'ar': 'تم إرسال طلبك بنجاح — سيؤكده المالك قريباً.', 'en': 'Your request was sent — the owner will confirm it soon.'}, 'bookingSub': {'ar': 'أرسل طلبك وسيؤكده المالك. بدون دفع — الطلب مجرد حجز.', 'en': 'Send your request and the owner will confirm it. No payment — the request is only a booking.'}, 'bookingTitle': {'ar': 'احجز زيارتك', 'en': 'Book your visit'}, 'errDate': {'ar': 'اختر تاريخاً صحيحاً.', 'en': 'Choose a valid date.'}, 'errDatePast': {'ar': 'التاريخ لا يمكن أن يكون في الماضي.', 'en': 'The date cannot be in the past.'}, 'errName': {'ar': 'اكتب الاسم (حرفان على الأقل).', 'en': 'Enter your name (at least 2 characters).'}, 'errPhone': {'ar': 'اكتب رقم تليفون صحيح (6–20 رقماً).', 'en': 'Enter a valid phone number (6–20 digits).'}}},
        'access': {'mode': 'public', 'hideForgotPassword': False, 'sessionTimeoutMin': 30},
        'navigation': {'menus': {
            'main': [
                {'id': 'home', 'label': {'ar': 'الرئيسية', 'en': 'Home'}, 'target': '#/home', 'order': 0, 'visible': True},
                {'id': 'explore', 'label': {'ar': 'استكشف', 'en': 'Explore'}, 'target': '#/category/all', 'order': 1, 'visible': True},
                {'id': 'trips', 'label': {'ar': 'رحلتي', 'en': 'My trips'}, 'target': '#/trips', 'order': 2, 'visible': True},
                {'id': 'favorites', 'label': {'ar': 'المفضلة', 'en': 'Favorites'}, 'target': '#/favorites', 'order': 3, 'visible': True},
                {'id': 'account', 'label': {'ar': 'حسابي', 'en': 'My account'}, 'target': '#/account', 'order': 4, 'visible': True},
            ],
            'footer': [
                {'id': 'credits', 'label': {'ar': 'حقوق الصور', 'en': 'Photo credits'}, 'target': '#/credits', 'order': 0, 'visible': True},
            ],
            'bottomNav': [
                {'id': 'home', 'label': {'ar': 'الرئيسية', 'en': 'Home'}, 'target': '#/home', 'icon': '⌂', 'order': 0, 'visible': True},
                {'id': 'explore', 'label': {'ar': 'استكشف', 'en': 'Explore'}, 'target': '#/category/all', 'icon': '◎', 'order': 1, 'visible': True},
                {'id': 'trips', 'label': {'ar': 'رحلتي', 'en': 'My trips'}, 'target': '#/trips', 'icon': '✈', 'order': 2, 'visible': True},
                {'id': 'favorites', 'label': {'ar': 'المفضلة', 'en': 'Favorites'}, 'target': '#/favorites', 'icon': '♥', 'order': 3, 'visible': True},
                {'id': 'account', 'label': {'ar': 'حسابي', 'en': 'My account'}, 'target': '#/account', 'icon': '👤', 'order': 4, 'visible': True},
            ],
        }},
        'features': {'bot': True, 'planner': True, 'ratings': True, 'favorites': True, 'trips': True, 'ads': True},
        'homepage': {
            'sections': [
                {'id': 'hero', 'visible': True, 'order': 0},
                {'id': 'categories', 'visible': True, 'order': 1},
                {'id': 'featured', 'visible': True, 'order': 2},
                {'id': 'places', 'visible': True, 'order': 3},
                {'id': 'planner', 'visible': True, 'order': 4},
                {'id': 'ads', 'visible': True, 'order': 5},
                {'id': 'footer', 'visible': True, 'order': 6},
            ],
            'hero': {
                'title': {'ar': 'اكتشف مصر بطريقتك الخاصة',
                          'en': 'Discover Egypt your own way'},
                'subtitle': {'ar': 'أماكن تستحق الزيارة، وتجارب لا تُنسى.',
                             'en': 'Places worth visiting, experiences never to forget.'},
                # v2.2 hero photo: Giza pyramids + camel (Unsplash, no attribution).
                'image': 'https://images.unsplash.com/photo-1707665472964-dc28345c5eb8?q=80&w=1200&auto=format&fit=crop',
            },
        },
        'theme': {'primary': '#0e7490', 'accent': '#b45309', 'logo': ''},
    }

    # Starter home page (DRAFT — the public site keeps its built-in sections
    # until the owner publishes this page from the admin).
    pages = [{
        'id': 'home',
        'slug': 'home',
        'title': {'ar': 'الصفحة الرئيسية', 'en': 'Home'},
        'status': 'draft',
        'order': 0,
        'visible': True,
        'blocks': [
            {'id': 'b-hero', 'type': 'hero', 'props': {
                'title': {'ar': 'اكتشف مصر بطريقتك الخاصة', 'en': 'Discover Egypt your own way'},
                'subtitle': {'ar': 'أماكن تستحق الزيارة، وتجارب لا تُنسى.', 'en': 'Places worth visiting, experiences never to forget.'},
                'image': 'https://images.unsplash.com/photo-1707665472964-dc28345c5eb8?q=80&w=1200&auto=format&fit=crop', 'bg': '', 'color': '', 'link': '#/planner', 'linkText': {'ar': 'خطط رحلتك', 'en': 'Plan your trip'}}},
            {'id': 'b-cats', 'type': 'categoriesGrid', 'props': {
                'title': {'ar': 'استكشف حسب النوع', 'en': 'Explore by type'}}},
            {'id': 'b-feat', 'type': 'featuredPlaces', 'props': {
                'title': {'ar': 'أماكن مميزة', 'en': 'Featured places'}}},
            {'id': 'b-plan', 'type': 'banner', 'props': {
                'title': {'ar': 'خطط رحلتك', 'en': 'Plan your trip'},
                'subtitle': {'ar': 'برنامج يومي وتكلفة تقديرية وقائمة تجهيزات.', 'en': 'Daily itinerary, estimated cost and packing list.'},
                'link': '#/planner', 'linkText': {'ar': 'ابدأ التخطيط', 'en': 'Start planning'}}},
        ],
        'updatedAt': '2026-11-28T00:00:00Z',
        'updatedBy': 'seed',
    }]

    seed = {
        'places': data['places'],
        'services': data['services'],
        'categories': data['categories'],
        'translations': translations,
        'languages': languages,
        'settings': settings,
        'pages': pages,
        'meta': data.get('meta', {}),
    }
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write('/* MasrGuide Admin — bundled seed data (generated by gen-seed-js.py).\n')
        f.write('   Defaults only: every value is editable from the admin panel and\n')
        f.write('   stored in Firestore (mg_places, mg_services, mg_categories,\n')
        f.write('   mg_translations, mg_settings). Do not edit by hand — regenerate. */\n')
        f.write('window.MG_SEED = ')
        json.dump(seed, f, ensure_ascii=False, indent=1)
        f.write(';\n')
    print(f"seed-data.js written: {len(seed['places'])} places, "
          f"{len(seed['services'])} services, {len(seed['categories'])} categories, "
          f"{len(translations)} languages, {sum(len(t['values']) for t in translations.values())} translation values.")

if __name__ == '__main__':
    main()
