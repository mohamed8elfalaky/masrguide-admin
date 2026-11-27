/* MasrGuide Admin — single-page admin app
   Auth: Firebase Auth (email + password) only. NO password is stored here.
   Data: Firestore mg_* collections (see firestore-mg-rules.txt). When
   Firestore is unreachable the app runs in LOCAL mode on the bundled
   seed (window.MG_SEED) — edits stay in memory and are NOT saved.
   Test hook: window.MGADMIN_TEST_SEED (jsdom smoke tests only) forces
   local mode with the given seed and skips the login screen. */
(function(){
"use strict";
var $ = function(s){ return document.querySelector(s); };
var $$ = function(s){ return Array.prototype.slice.call(document.querySelectorAll(s)); };
var esc = function(s){ return String(s==null?"":s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];}); };
var OWNER_EMAIL = window.MG_OWNER_EMAIL || 'mo.elfalaky7@gmail.com';
var FB = { app:null, auth:null, db:null, mod:null, ready:false };
var COLLS = { places:'mg_places', services:'mg_services', categories:'mg_categories',
  partners:'mg_partners', ads:'mg_ads', sponsored:'mg_sponsored', advertisers:'mg_advertisers',
  plans:'mg_plans', subscriptions:'mg_subscriptions', ratings:'mg_ratings',
  bookings:'mg_bookings', trips:'mg_trips', users:'mg_users', admins:'mg_admins',
  adStats:'mg_ad_stats', audit:'mg_audit', settings:'mg_settings', translations:'mg_translations' };

/* ---------- admin UI strings (ar/en) ---------- */
var AI = {
  adminLogin:{ar:'لوحة تحكم الإدارة',en:'Admin Dashboard'},
  loginHint:{ar:'سجّل الدخول بحساب المالك عبر Firebase Auth.',en:'Sign in with the owner account via Firebase Auth.'},
  email:{ar:'البريد الإلكتروني',en:'Email'}, password:{ar:'كلمة المرور',en:'Password'},
  login:{ar:'دخول',en:'Sign in'}, forgotPass:{ar:'نسيت كلمة المرور / إنشاء كلمة مرور',en:'Forgot password / create password'},
  loginNote:{ar:'لا توجد كلمة مرور تجريبية. كلمة المرور يحددها المالك بنفسه، ويمكن إعادة تعيينها بالإيميل من الزر أعلاه.',en:'There is no demo password. The owner sets the password; it can be reset by email from the button above.'},
  adminPanel:{ar:'لوحة الإدارة',en:'Admin'}, logout:{ar:'تسجيل الخروج',en:'Sign out'},
  viewPublic:{ar:'عرض الموقع العام ↗',en:'View public site ↗'},
  navDashboard:{ar:'لوحة المعلومات',en:'Dashboard'}, navPlaces:{ar:'الأماكن',en:'Places'},
  navImport:{ar:'استيراد / تصدير',en:'Import / Export'}, navCategories:{ar:'الأقسام والمحافظات',en:'Categories & Governorates'},
  navServices:{ar:'الخدمات والفنادق',en:'Services & Hotels'}, navPartners:{ar:'الشراكات',en:'Partnerships'},
  navAds:{ar:'الإعلانات',en:'Ads'}, navSponsored:{ar:'الرعاية',en:'Sponsored'},
  navPayment:{ar:'وضع الدفع',en:'Payment mode'}, navLanguages:{ar:'اللغات والترجمات',en:'Languages & Translations'},
  navHomepage:{ar:'الصفحة الرئيسية',en:'Homepage'}, navSettings:{ar:'الإعدادات',en:'Settings'},
  navUsers:{ar:'المستخدمون والمديرون',en:'Users & Managers'}, navRatings:{ar:'التقييمات',en:'Ratings'},
  navTrips:{ar:'رحلات المستخدمين',en:'User trips'}, navAudit:{ar:'سجل التعديلات',en:'Audit log'},
  navSeed:{ar:'البيانات الافتراضية',en:'Seed data'},
  navBot:{ar:'بوت مخطط الرحلات',en:'Trip-planner bot'},
  botConfig:{ar:'إعدادات البوت',en:'Bot configuration'},
  botWelcome:{ar:'رسالة الترحيب',en:'Welcome message'},
  botQuestions:{ar:'أسئلة البوت (خطوة بخطوة)',en:'Bot questions (step by step)'},
  botReplies:{ar:'ردود البوت',en:'Bot replies'},
  botRules:{ar:'قواعد التخطيط',en:'Planning rules'},
  interestWeights:{ar:'أوزان الاهتمام لكل قسم',en:'Interest weights per category'},
  budgetLimits:{ar:'حدود الميزانية (ج.م / شخص / يوم)',en:'Budget limits (EGP / person / day)'},
  budgetEconomical:{ar:'اقتصادية',en:'Economical'}, budgetMedium:{ar:'متوسطة',en:'Medium'}, budgetLuxury:{ar:'فاخرة',en:'Luxury'},
  placesPerDay:{ar:'أماكن في اليوم',en:'Places per day'},
  pace:{ar:'إيقاع الرحلة حسب نوع المجموعة',en:'Pace by group type'},
  paceSolo:{ar:'منفرد',en:'Solo'}, paceCouple:{ar:'زوجان',en:'Couple'},
  paceFamily:{ar:'عائلة',en:'Family'}, paceFriends:{ar:'أصدقاء',en:'Friends'},
  paceSlow:{ar:'هادئ',en:'Slow'}, paceMedium:{ar:'متوسط',en:'Medium'}, paceFast:{ar:'سريع',en:'Fast'},
  packingLists:{ar:'قوائم التجهيزات لكل قسم',en:'Packing lists per category'},
  packingNote:{ar:'قائمة تجهيزات ذكية لكل نوع سياحة — تُقرأ أنواع السياحة من الأقسام تلقائياً، وأي قسم جديد يأخذ قائمة افتراضية قابلة للتعديل. اكتب عنصراً في كل سطر.',en:'A smart packing list per tourism type — types are read from the categories automatically, and any new category gets an editable default list. One item per line.'},
  qDays:{ar:'سؤال عدد الأيام',en:'Days question'}, qBudget:{ar:'سؤال الميزانية',en:'Budget question'},
  qInterests:{ar:'سؤال أنواع السياحة',en:'Tourism types question'}, qCity:{ar:'سؤال المدينة / نقطة الوصول',en:'City / arrival point question'},
  qGroup:{ar:'سؤال نوع المجموعة',en:'Group type question'}, qLanguage:{ar:'سؤال اللغة',en:'Language question'},
  replyNoResults:{ar:'رد: لا توجد نتائج',en:'Reply: no results'},
  replyDone:{ar:'رد: الخطة جاهزة',en:'Reply: plan ready'},
  replyAskAgain:{ar:'رد: هل تريد تعديلاً؟',en:'Reply: want changes?'},
  replyTooExpensive:{ar:'رد: فوق الميزانية',en:'Reply: over budget'},
  effectiveConfig:{ar:'الإعداد الفعّال (كما يراه البوت)',en:'Effective config (as the bot sees it)'},
  botNote:{ar:'البوت يعمل بقواعد فقط على بيانات الموقع — بدون أي API مدفوع وبدون تكلفة. يقرأ هذا الإعداد من Firestore (mg_settings/bot) مع قيم افتراضية مضمّنة كاحتياطي.',en:'The bot is rule-based over the site’s own data — no paid API, zero cost. It reads this config from Firestore (mg_settings/bot) with bundled defaults as fallback.'},
  save:{ar:'حفظ',en:'Save'}, cancel:{ar:'إلغاء',en:'Cancel'}, edit:{ar:'تعديل',en:'Edit'},
  del:{ar:'حذف',en:'Delete'}, add:{ar:'إضافة',en:'Add'}, search:{ar:'بحث…',en:'Search…'},
  confirm:{ar:'تأكيد',en:'Confirm'}, back:{ar:'رجوع',en:'Back'}, yes:{ar:'نعم',en:'Yes'}, no:{ar:'لا',en:'No'},
  name:{ar:'الاسم',en:'Name'}, actions:{ar:'إجراءات',en:'Actions'}, all:{ar:'الكل',en:'All'},
  totalPlaces:{ar:'إجمالي الأماكن',en:'Total places'}, totalServices:{ar:'إجمالي الخدمات',en:'Total services'},
  totalRatings:{ar:'التقييمات',en:'Ratings'}, totalBookings:{ar:'حجوزات التذاكر',en:'Ticket bookings'},
  adViews:{ar:'مشاهدات الإعلانات',en:'Ad views'}, adClicks:{ar:'نقرات الإعلانات',en:'Ad clicks'},
  subscriptions:{ar:'الاشتراكات',en:'Subscriptions'}, recentAudit:{ar:'أحدث التعديلات',en:'Recent changes'},
  byGov:{ar:'الأماكن لكل محافظة',en:'Places per governorate'}, byCat:{ar:'الأماكن لكل قسم',en:'Places per category'},
  placeId:{ar:'المعرّف (id)',en:'ID'}, category:{ar:'القسم',en:'Category'},
  gov:{ar:'المحافظة',en:'Governorate'}, city:{ar:'المدينة',en:'City'},
  nameAr:{ar:'الاسم (عربي)',en:'Name (Arabic)'}, nameEn:{ar:'الاسم (English)',en:'Name (English)'},
  descAr:{ar:'الوصف (عربي)',en:'Description (Arabic)'}, descEn:{ar:'الوصف (English)',en:'Description (English)'},
  rating:{ar:'التقييم',en:'Rating'}, reviews:{ar:'عدد التقييمات',en:'Reviews count'},
  priceEg:{ar:'سعر مصري (ج.م)',en:'Egyptian price (EGP)'}, priceForeign:{ar:'سعر أجنبي (ج.م)',en:'Foreign price (EGP)'},
  priceStudent:{ar:'سعر طالب (ج.م)',en:'Student price (EGP)'}, priceChild:{ar:'سعر طفل (ج.م)',en:'Child price (EGP)'},
  hours:{ar:'مواعيد العمل',en:'Opening hours'}, duration:{ar:'مدة الزيارة',en:'Visit duration'},
  season:{ar:'أفضل موسم',en:'Best season'}, transport:{ar:'المواصلات',en:'Transport'},
  nearby:{ar:'أماكن قريبة (افصل بفاصلة)',en:'Nearby places (comma separated)'},
  lat:{ar:'خط العرض (lat)',en:'Latitude'}, lng:{ar:'خط الطول (lng)',en:'Longitude'},
  source:{ar:'المصدر',en:'Source'}, photoQuery:{ar:'عبارة البحث عن الصورة',en:'Photo search phrase'},
  featured:{ar:'مكان مميز / مدفوع ⭐',en:'Featured / paid ⭐'},
  photos:{ar:'معرض الصور',en:'Photo gallery'}, photoUrl:{ar:'رابط الصورة',en:'Photo URL'},
  photoAuthor:{ar:'اسم المصور',en:'Photographer'}, photoLicense:{ar:'الترخيص',en:'License'},
  photoSource:{ar:'مصدر الصورة',en:'Photo source'}, addPhoto:{ar:'إضافة صورة',en:'Add photo'},
  confirmDelete:{ar:'هل أنت متأكد من حذف هذا العنصر؟ لا يمكن التراجع إلا من سجل التعديلات.',en:'Are you sure you want to delete this item? It can only be restored from the audit log.'},
  saved:{ar:'تم الحفظ',en:'Saved'}, deleted:{ar:'تم الحذف',en:'Deleted'},
  noData:{ar:'لا توجد بيانات بعد.',en:'No data yet.'},
  localMode:{ar:'وضع محلي — Firebase غير متاح، التعديلات لن تُحفظ',en:'Local mode — Firebase unavailable, changes will not be saved'},
  onlineMode:{ar:'متصل بـ Firestore',en:'Connected to Firestore'},
  testMode:{ar:'وضع الاختبار',en:'Test mode'},
  accessDenied:{ar:'هذا الحساب ليس مديراً. أرسل المعرّف التالي للمالك ليضيفك كمدير:',en:'This account is not a manager. Send the following ID to the owner so they can add you as a manager:'},
  wrongCreds:{ar:'البريد أو كلمة المرور غير صحيحة.',en:'Wrong email or password.'},
  resetSent:{ar:'تم إرسال إيميل إعادة تعيين كلمة المرور. تحقق من بريدك.',en:'Password reset email sent. Check your inbox.'},
  resetFail:{ar:'تعذّر إرسال إيميل إعادة التعيين. تأكد من البريد وحاول مجدداً.',en:'Could not send the reset email. Check the address and try again.'},
  fbUnavailable:{ar:'Firebase غير متاح حالياً — تحقق من الاتصال بالإنترنت.',en:'Firebase is unavailable right now — check your connection.'},
  readOnly:{ar:'صلاحية عرض فقط — لا يمكنك الحفظ.',en:'View-only permission — you cannot save.'},
  ownerOnly:{ar:'هذه العملية للمالك فقط.',en:'Owner only.'},
  uploadFile:{ar:'رفع ملف',en:'Upload file'}, chooseFile:{ar:'اختر ملف CSV / JSON / Excel',en:'Choose a CSV / JSON / Excel file'},
  preview:{ar:'معاينة قبل الحفظ',en:'Preview before saving'}, importNow:{ar:'استيراد وتأكيد الحفظ',en:'Import & confirm save'},
  downloadTemplateCsv:{ar:'تحميل قالب CSV',en:'Download CSV template'}, downloadTemplateJson:{ar:'تحميل قالب JSON',en:'Download JSON template'},
  exportCsv:{ar:'تصدير CSV',en:'Export CSV'}, exportJson:{ar:'تصدير JSON',en:'Export JSON'},
  rowsOk:{ar:'صفوف سليمة',en:'Valid rows'}, rowsBad:{ar:'صفوف بها أخطاء',en:'Rows with errors'},
  errMissingId:{ar:'معرّف مفقود',en:'Missing id'}, errDupId:{ar:'معرّف مكرر',en:'Duplicate id'},
  errBadCat:{ar:'قسم غير معروف',en:'Unknown category'}, errBadPrice:{ar:'سعر غير صحيح',en:'Invalid price'},
  errBadCoords:{ar:'إحداثيات خارج مصر',en:'Coordinates outside Egypt'}, errBadRating:{ar:'تقييم غير صحيح (0–5)',en:'Invalid rating (0–5)'},
  type:{ar:'النوع',en:'Type'}, restaurant:{ar:'مطعم',en:'Restaurant'}, market:{ar:'سوبر ماركت',en:'Supermarket'},
  pharmacy:{ar:'صيدلية',en:'Pharmacy'}, hotel:{ar:'فندق',en:'Hotel'}, dist:{ar:'المسافة',en:'Distance'},
  partnerType:{ar:'نوع الشريك',en:'Partner type'}, contact:{ar:'التواصل',en:'Contact'}, link:{ar:'الرابط',en:'Link'},
  title:{ar:'العنوان',en:'Title'}, text:{ar:'النص',en:'Text'}, imageUrl:{ar:'رابط الصورة',en:'Image URL'},
  videoUrl:{ar:'رابط الفيديو (mp4 / YouTube)',en:'Video URL (mp4 / YouTube)'},
  destLink:{ar:'رابط الوجهة',en:'Destination link'}, startDate:{ar:'تاريخ البداية',en:'Start date'},
  endDate:{ar:'تاريخ النهاية',en:'End date'}, enabled:{ar:'مفعّل',en:'Enabled'},
  order:{ar:'ترتيب الظهور',en:'Display order'}, advertiser:{ar:'المعلن',en:'Advertiser'},
  placement:{ar:'مكان الظهور',en:'Placement'}, duplicate:{ar:'تكرار',en:'Duplicate'},
  home:{ar:'الرئيسية',en:'Home'}, lists:{ar:'القوائم',en:'Lists'}, placePage:{ar:'صفحة المكان',en:'Place page'},
  categoryResults:{ar:'نتائج قسم',en:'Category results'}, nearServices:{ar:'جنب الخدمات القريبة',en:'Near nearby-services'},
  views:{ar:'المشاهدات',en:'Views'}, clicks:{ar:'النقرات',en:'Clicks'},
  budget:{ar:'الميزانية',en:'Budget'}, priority:{ar:'الأولوية',en:'Priority'},
  logo:{ar:'الشعار (رابط)',en:'Logo (URL)'}, location:{ar:'الموقع',en:'Location'},
  paymentMode:{ar:'وضع الدفع',en:'Payment mode'}, free:{ar:'مجاني',en:'Free'}, paid:{ar:'مدفوع',en:'Paid'},
  paywallNote:{ar:'لا توجد بوابة دفع مربوطة ولا أي أموال فعلية. هذا مفتاح وهيكل جاهز فقط؛ أي ربط دفع حقيقي يحتاج موافقة المالك.',en:'No payment provider is connected and no real money is involved. This is a switch and ready structure only; any real payment integration needs the owner’s approval.'},
  plans:{ar:'خطط الاشتراك',en:'Subscription plans'}, planPrice:{ar:'السعر (ج.م)',en:'Price (EGP)'},
  durationDays:{ar:'المدة (أيام)',en:'Duration (days)'}, features:{ar:'المميزات',en:'Features'},
  paidAccess:{ar:'صلاحية المحتوى المدفوع',en:'Paid-content access'}, plan:{ar:'الخطة',en:'Plan'},
  status:{ar:'الحالة',en:'Status'}, user:{ar:'المستخدم',en:'User'},
  languages:{ar:'اللغات',en:'Languages'}, translations:{ar:'الترجمات',en:'Translations'},
  addLanguage:{ar:'إضافة لغة',en:'Add language'},
  code:{ar:'الكود',en:'Code'}, direction:{ar:'الاتجاه',en:'Direction'}, rtl:{ar:'يمين ← يسار (RTL)',en:'Right-to-left (RTL)'},
  ltr:{ar:'يسار → يمين (LTR)',en:'Left-to-right (LTR)'}, show:{ar:'إظهار',en:'Show'}, hide:{ar:'إخفاء',en:'Hide'},
  completion:{ar:'نسبة الاكتمال',en:'Completion'}, missingOnly:{ar:'الناقص فقط',en:'Missing only'},
  draft:{ar:'مسودة',en:'Draft'}, approved:{ar:'معتمدة',en:'Approved'},
  approve:{ar:'اعتماد',en:'Approve'}, approveAllDrafts:{ar:'اعتماد كل المسودات',en:'Approve all drafts'},
  autoTranslate:{ar:'مساعد الترجمة التلقائية',en:'Auto-translation assistant'},
  autoTranslateNote:{ar:'غير مفعّل: لا توجد مفاتيح مدفوعة مهيأة، وأي خدمة مدفوعة تحتاج موافقة المالك. عند التفعيل تُحفظ الترجمات المولّدة كمسودات للمراجعة والاعتماد قبل النشر.',en:'Not enabled: no paid keys are configured, and any paid service needs the owner’s approval. When enabled, generated translations are saved as drafts for review and approval before publishing.'},
  sections:{ar:'أقسام الصفحة الرئيسية',en:'Homepage sections'}, heroTitle:{ar:'عنوان الواجهة',en:'Hero title'},
  heroSubtitle:{ar:'نص الواجهة',en:'Hero subtitle'}, theme:{ar:'الألوان والشعار',en:'Theme & logo'},
  primaryColor:{ar:'اللون الرئيسي',en:'Primary color'}, accentColor:{ar:'لون التمييز',en:'Accent color'},
  siteName:{ar:'اسم الموقع',en:'Site name'}, tagline:{ar:'الوصف المختصر',en:'Tagline'},
  dataSource:{ar:'مصدر البيانات',en:'Data source'}, lastUpdated:{ar:'آخر تحديث للبيانات',en:'Data last updated'},
  managers:{ar:'المديرون',en:'Managers'}, addManager:{ar:'إضافة مدير',en:'Add manager'},
  uid:{ar:'معرّف المستخدم (UID)',en:'User ID (UID)'}, role:{ar:'الدور',en:'Role'},
  permissions:{ar:'الصلاحيات',en:'Permissions'}, remove:{ar:'إزالة',en:'Remove'},
  inviteNote:{ar:'لإضافة مدير: اطلب منه تسجيل الدخول مرة واحدة (ستظهر رسالة رفض فيها معرّفه UID)، ثم الصق الـ UID هنا مع الدور. المالك فقط من يضيف المديرين.',en:'To add a manager: ask them to sign in once (the denial screen shows their UID), then paste the UID here with the role. Only the owner adds managers.'},
  stars:{ar:'النجوم',en:'Stars'}, comment:{ar:'التعليق',en:'Comment'}, hidden:{ar:'مخفي',en:'Hidden'},
  place:{ar:'المكان',en:'Place'}, items:{ar:'العناصر',en:'Items'}, date:{ar:'التاريخ',en:'Date'},
  action:{ar:'الإجراء',en:'Action'}, target:{ar:'الهدف',en:'Target'}, by:{ar:'بواسطة',en:'By'},
  undo:{ar:'تراجع',en:'Undo'}, undone:{ar:'تم التراجع',en:'Undone'},
  seedTitle:{ar:'استيراد البيانات الافتراضية',en:'Import default data'},
  seedDesc:{ar:'يكتب بيانات البداية (الأماكن، الخدمات، الأقسام، الترجمات، اللغات، الإعدادات) في Firestore. إذا كانت المجموعات غير فارغة سيُطلب تأكيد الاستبدال أولاً.',en:'Writes the starter data (places, services, categories, translations, languages, settings) to Firestore. If the collections are not empty you will be asked to confirm overwrite first.'},
  seedRun:{ar:'استيراد البيانات الافتراضية الآن',en:'Import default data now'},
  seedDone:{ar:'تم استيراد البيانات الافتراضية.',en:'Default data imported.'},
  seedEmpty:{ar:'ملف البيانات الافتراضية غير موجود بعد — ولّده أولاً من gen-seed-js.py.',en:'Seed data file is not present yet — generate it first with gen-seed-js.py.'},
  inFirestore:{ar:'في Firestore',en:'In Firestore'}, inSeed:{ar:'في الملف الافتراضي',en:'In seed file'},
  selectAll:{ar:'تحديد الكل',en:'Select all'}, deleteSelected:{ar:'حذف المحدد',en:'Delete selected'},
  bulkDeleteConfirm:{ar:'هل أنت متأكد من حذف العناصر المحددة؟',en:'Are you sure you want to delete the selected items?'},
  exportAll:{ar:'تصدير كامل',en:'Full export'}, importMode:{ar:'وضع الاستيراد',en:'Import mode'},
  upsert:{ar:'إضافة أو تحديث',en:'Add or update'}, photoCreditsNote:{ar:'اسم المصور والترخيص والمصدر يُحفظان هنا ويظهران في لوحة الإدارة فقط؛ الموقع العام يعرض صفحة «حقوق الصور» فقط ولا يكتب الأسماء على الكروت.',en:'Photographer, license and source are stored here and shown in the admin panel only; the public site shows only the “Photo credits” page and never writes names on place cards.'}
};
var uiLang = 'ar';
function T(k){ var e = AI[k]; if(!e) return k; return e[uiLang] || e.ar || k; }

/* ---------- state ---------- */
var S = {
  user:null, role:null, isOwner:false, isAdmin:false, online:false, testMode:false,
  sec:'dashboard', data:null, editing:null, importRows:null, langFilter:'all',
  ratingsFilter:'all', auditFilter:'all', trLang:'ar', trMissingOnly:false
};
var D = null; // data container, see emptyData()
function emptyData(){
  return { places:[], services:[], categories:[], partners:[], ads:[], sponsored:[],
    advertisers:[], plans:[], subscriptions:[], users:[], admins:[], ratings:[],
    bookings:[], trips:[], audit:[], adStats:[], settings:{}, translations:{}, languages:[] };
}
function L(o){ if(!o) return ''; if(typeof o === 'string') return o; return o.ar || o.en || ''; }
function fmt(n){ return Number(n||0).toLocaleString('en-US'); }
function todayStr(){ return new Date().toISOString().slice(0,10); }
function escAttr(s){ return esc(s); }
function download(name, content, type){
  var blob = new Blob([content], {type: type || 'application/octet-stream'});
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(function(){ URL.revokeObjectURL(a.href); }, 1000);
}
function toast(msg){
  var t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(t._h); t._h = setTimeout(function(){ t.hidden = true; }, 3500);
}
function showMsg(el, msg, kind){
  el.textContent = msg; el.hidden = false;
  el.className = 'msg' + (kind ? ' ' + kind : '');
}
function canEdit(){ return S.role === 'owner' || S.role === 'admin' || S.role === 'editor'; }
function isViewer(){ return S.role === 'viewer'; }

/* ---------- Firebase ---------- */
function fbMod(){ return FB.mod; }
function fdoc(coll, id){ return FB.mod.doc(FB.db, coll, id); }
function fcoll(coll){ return FB.mod.collection(FB.db, coll); }

function initFirebase(){
  if(window.MGADMIN_TEST_SEED){ S.testMode = true; return Promise.resolve(false); }
  if(!window.MG_FIREBASE_CONFIG) return Promise.resolve(false);
  return Promise.all([
    import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js'),
    import('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js'),
    import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js')
  ]).then(function(mods){
    var appMod = mods[0], authMod = mods[1], fsMod = mods[2];
    FB.app = appMod.initializeApp(window.MG_FIREBASE_CONFIG);
    FB.auth = authMod.getAuth(FB.app);
    FB.db = fsMod.getFirestore(FB.app);
    FB.mod = Object.assign({}, appMod, authMod, fsMod);
    FB.ready = true;
    return true;
  }).catch(function(){ FB.ready = false; return false; });
}

function checkAdmin(user){
  // Owner email always passes; otherwise mg_admins/{uid} must exist.
  if(user.email === OWNER_EMAIL) return Promise.resolve({role:'owner', isOwner:true});
  if(!FB.ready) return Promise.resolve(null);
  return FB.mod.getDoc(fdoc(COLLS.admins, user.uid)).then(function(snap){
    if(!snap.exists()) return null;
    var d = snap.data();
    return {role: d.role || 'admin', isOwner:false, perms: d.permissions || {}};
  }).catch(function(){ return null; });
}

function ensureOwnerAdminDoc(user){
  if(user.email !== OWNER_EMAIL || !FB.ready) return Promise.resolve();
  return FB.mod.getDoc(fdoc(COLLS.admins, user.uid)).then(function(snap){
    if(!snap.exists()){
      return FB.mod.setDoc(fdoc(COLLS.admins, user.uid), {
        email: user.email, role: 'owner', permissions: {all:true},
        createdAt: new Date().toISOString(), createdBy: 'bootstrap'
      });
    }
  }).catch(function(){});
}

/* ---------- data layer (Firestore or local) ---------- */
function seedData(){
  if(window.MGADMIN_TEST_SEED) return window.MGADMIN_TEST_SEED;
  if(window.MG_SEED) return window.MG_SEED;
  return null;
}
function loadAll(){
  var seed = seedData();
  if(!FB.ready){
    D = emptyData();
    if(seed){
      D.places = (seed.places||[]).map(function(p){ return Object.assign({}, p); });
      D.services = (seed.services||[]).map(function(p){ return Object.assign({}, p); });
      D.categories = (seed.categories||[]).map(function(p){ return Object.assign({}, p); });
      D.translations = seed.translations || {};
      D.languages = seed.languages || [];
      D.settings = seed.settings || {};
    }
    return Promise.resolve();
  }
  var jobs = [];
  ['places','services','categories','partners','ads','sponsored','advertisers','plans',
   'subscriptions','ratings','bookings','trips','users','admins','adStats','audit'
  ].forEach(function(key){
    jobs.push(FB.mod.getDocs(fcoll(COLLS[key])).then(function(qs){
      var arr = [];
      qs.forEach(function(d){ var o = d.data(); o.id = d.id; arr.push(o); });
      return [key, arr];
    }).catch(function(){ return [key, []]; }));
  });
  jobs.push(FB.mod.getDocs(fcoll(COLLS.settings)).then(function(qs){
    var o = {}; qs.forEach(function(d){ o[d.id] = d.data(); }); return ['settings', o];
  }).catch(function(){ return ['settings', {}]; }));
  jobs.push(FB.mod.getDocs(fcoll(COLLS.translations)).then(function(qs){
    var o = {}; qs.forEach(function(d){ o[d.id] = d.data(); }); return ['translations', o];
  }).catch(function(){ return ['translations', {}]; }));
  return Promise.all(jobs).then(function(results){
    D = emptyData();
    results.forEach(function(pair){ D[pair[0]] = pair[1]; });
    D.languages = (D.settings.languages && D.settings.languages.languages) || [];
    if(!D.languages.length && seed && seed.languages) D.languages = seed.languages;
    if(!D.categories.length && seed && seed.categories) D.categories = seed.categories;
  });
}

function collArr(key){ return D[key] || []; }
function findIn(key, id){
  var c = D[key];
  if(!c) return undefined;
  if(Array.isArray(c)) return c.find(function(x){ return x.id === id; });
  return c[id];
}

/* Write with audit. `before` is captured from local data; Firestore write
   uses setDoc (upsert) / deleteDoc. Audit entries are append-only. */
function writeDoc(key, id, data, action){
  if(!canEdit()){ toast(T('readOnly')); return Promise.reject(new Error('read-only')); }
  var before = findIn(key, id) ? JSON.parse(JSON.stringify(findIn(key, id))) : null;
  var apply = function(){
    if(Array.isArray(D[key])){
      var arr = D[key], i = arr.findIndex(function(x){ return x.id === id; });
      var rec = Object.assign({id:id}, data);
      if(i >= 0) arr[i] = rec; else arr.push(rec);
    } else {
      D[key][id] = data;
    }
  };
  var job;
  if(FB.ready){
    job = FB.mod.setDoc(fdoc(COLLS[key], id), data, {merge:false}).then(apply);
  } else { apply(); job = Promise.resolve(); }
  return job.then(function(){
    return writeAudit(action || 'update', COLLS[key] + '/' + id, before, data);
  });
}
function deleteDoc(key, id, action){
  if(!canEdit()){ toast(T('readOnly')); return Promise.reject(new Error('read-only')); }
  var before = findIn(key, id) ? JSON.parse(JSON.stringify(findIn(key, id))) : null;
  var apply = function(){
    if(Array.isArray(D[key])){
      var arr = D[key], i = arr.findIndex(function(x){ return x.id === id; });
      if(i >= 0) arr.splice(i, 1);
    } else {
      delete D[key][id];
    }
  };
  var job;
  if(FB.ready){
    job = FB.mod.deleteDoc(fdoc(COLLS[key], id)).then(apply);
  } else { apply(); job = Promise.resolve(); }
  return job.then(function(){
    return writeAudit(action || 'delete', COLLS[key] + '/' + id, before, null);
  });
}
function writeAudit(action, target, before, after){
  var entry = {
    by: S.user ? S.user.uid : 'local', byEmail: S.user ? S.user.email : 'local',
    action: action, target: target,
    before: before === undefined ? null : before,
    after: after === undefined ? null : after,
    at: new Date().toISOString()
  };
  D.audit.unshift(entry);
  if(!FB.ready) return Promise.resolve(entry);
  return FB.mod.addDoc(fcoll(COLLS.audit), entry).then(function(ref){
    entry.id = ref.id; return entry;
  }).catch(function(){ return entry; });
}
function undoAudit(entry){
  if(!canEdit()){ toast(T('readOnly')); return Promise.resolve(); }
  var parts = String(entry.target || '').split('/');
  if(parts.length < 2) return Promise.resolve();
  var coll = parts[0], id = parts.slice(1).join('/');
  var key = Object.keys(COLLS).find(function(k){ return COLLS[k] === coll; });
  if(!key) return Promise.resolve();
  var before = entry.before;
  var job;
  if(before === null){
    job = deleteDoc(key, id, 'undo-delete');
  } else {
    job = writeDoc(key, id, stripId(before), 'undo-restore');
  }
  return job.then(function(){ toast(T('undone')); renderSection(S.sec); });
}
function stripId(o){ var c = Object.assign({}, o); delete c.id; return c; }

/* ---------- navigation / i18n ---------- */
function applyI18n(){
  document.documentElement.lang = uiLang;
  document.documentElement.dir = uiLang === 'ar' ? 'rtl' : 'ltr';
  $$('[data-i18n]').forEach(function(el){
    var k = el.getAttribute('data-i18n');
    if(AI[k]) el.textContent = T(k);
  });
  $('#btn-lang-toggle').textContent = uiLang === 'ar' ? 'English' : 'العربية';
}
function showSection(sec){
  S.sec = sec;
  $$('#nav button').forEach(function(b){ b.classList.toggle('active', b.getAttribute('data-sec') === sec); });
  $$('.sec').forEach(function(s){ s.hidden = s.id !== 'sec-' + sec; });
  var titles = { dashboard:'📊', places:'📍', import:'📥', categories:'🗂️', services:'🍽️',
    partners:'🤝', ads:'📣', sponsored:'⭐', payment:'💳', languages:'🌍', homepage:'🏠',
    settings:'⚙️', users:'👥', ratings:'💬', trips:'🧳', audit:'📜', bot:'🤖', seed:'🌱' };
  $('#sec-title').textContent = (titles[sec] || '') + ' ' + T('nav' + sec.charAt(0).toUpperCase() + sec.slice(1));
  $('#sidebar').classList.remove('open');
  renderSection(sec);
}
function renderSection(sec){
  var fn = { dashboard:renderDashboard, places:renderPlaces, import:renderImport,
    categories:renderCategories, services:renderServices, partners:renderPartners,
    ads:renderAds, sponsored:renderSponsored, payment:renderPayment,
    languages:renderLanguages, homepage:renderHomepage, settings:renderSettings,
    users:renderUsers, ratings:renderRatings, trips:renderTrips, audit:renderAudit,
    bot:renderBot, seed:renderSeed }[sec];
  if(fn) fn();
}
function setModeBadge(){
  var b = $('#mode-badge');
  if(S.testMode){ b.hidden = false; b.textContent = T('testMode'); }
  else if(!FB.ready){ b.hidden = false; b.textContent = T('localMode'); }
  else { b.hidden = false; b.textContent = T('onlineMode'); b.className = 'badge ok'; }
}
function enterApp(){
  $('#login-view').hidden = true;
  $('#app-view').hidden = false;
  $('#user-email').textContent = S.user ? S.user.email : 'local';
  $('#user-role').textContent = S.role || '—';
  setModeBadge();
  showSection('dashboard');
}

/* ---------- auth UI ---------- */
function bindAuth(){
  $('#btn-login').addEventListener('click', function(){
    var email = $('#login-email').value.trim();
    var pass = $('#login-pass').value;
    var msg = $('#login-msg');
    if(!FB.ready){ showMsg(msg, T('fbUnavailable'), 'err'); return; }
    FB.mod.signInWithEmailAndPassword(FB.auth, email, pass).then(function(cred){
      return checkAdmin(cred.user).then(function(res){
        if(!res){
          var uid = cred.user.uid;
          FB.mod.signOut(FB.auth);
          showMsg(msg, T('accessDenied') + ' ' + uid, 'err');
          return;
        }
        S.user = cred.user; S.role = res.role; S.isOwner = !!res.isOwner; S.isAdmin = true;
        return ensureOwnerAdminDoc(cred.user).then(function(){ return loadAll(); }).then(enterApp);
      });
    }).catch(function(){
      showMsg(msg, T('wrongCreds'), 'err');
    });
  });
  $('#btn-forgot').addEventListener('click', function(){
    var email = $('#login-email').value.trim();
    var msg = $('#login-msg');
    if(!email){ showMsg(msg, T('email'), 'err'); return; }
    if(!FB.ready){ showMsg(msg, T('fbUnavailable'), 'err'); return; }
    FB.mod.sendPasswordResetEmail(FB.auth, email).then(function(){
      showMsg(msg, T('resetSent'), 'ok');
    }).catch(function(){ showMsg(msg, T('resetFail'), 'err'); });
  });
  $('#btn-logout').addEventListener('click', function(){
    if(FB.ready && FB.auth) FB.mod.signOut(FB.auth);
    location.reload();
  });
}

/* ---------- dashboard ---------- */
function renderDashboard(){
  var el = $('#sec-dashboard');
  var places = D.places, byCat = {}, byGov = {};
  places.forEach(function(p){
    byCat[p.cat] = (byCat[p.cat]||0)+1;
    var g = (p.gov && p.gov.ar) || '—';
    byGov[g] = (byGov[g]||0)+1;
  });
  var views = 0, clicks = 0;
  D.adStats.forEach(function(s){ if(s.type === 'view') views++; else if(s.type === 'click') clicks++; });
  var cats = D.categories.length ? D.categories : [{id:'religious'},{id:'cultural'},{id:'entertainment'},{id:'therapeutic'},{id:'sports'},{id:'safari'}];
  var recent = (D.audit||[]).slice(0,8);
  el.innerHTML =
    '<div class="grid c4">' +
    '<div class="stat"><b>'+places.length+'</b><span>'+esc(T('totalPlaces'))+'</span></div>' +
    '<div class="stat"><b>'+D.services.length+'</b><span>'+esc(T('totalServices'))+'</span></div>' +
    '<div class="stat"><b>'+D.ratings.length+'</b><span>'+esc(T('totalRatings'))+'</span></div>' +
    '<div class="stat"><b>'+D.bookings.length+'</b><span>'+esc(T('totalBookings'))+'</span></div>' +
    '<div class="stat"><b>'+views+'</b><span>'+esc(T('adViews'))+'</span></div>' +
    '<div class="stat"><b>'+clicks+'</b><span>'+esc(T('adClicks'))+'</span></div>' +
    '<div class="stat"><b>'+D.subscriptions.length+'</b><span>'+esc(T('subscriptions'))+'</span></div>' +
    '<div class="stat"><b>'+D.places.filter(function(p){return p.featured;}).length+'</b><span>'+esc(T('featured'))+'</span></div>' +
    '</div>' +
    '<div class="grid c2"><div class="card"><h3>'+esc(T('byCat'))+'</h3>' +
      cats.map(function(c){ return '<div class="row" style="justify-content:space-between"><span>'+esc(L(c.name)||c.id)+'</span><b>'+(byCat[c.id]||0)+'</b></div>'; }).join('') +
    '</div><div class="card"><h3>'+esc(T('byGov'))+'</h3>' +
      Object.keys(byGov).sort(function(a,b){return byGov[b]-byGov[a];}).slice(0,12).map(function(g){
        return '<div class="row" style="justify-content:space-between"><span>'+esc(g)+'</span><b>'+byGov[g]+'</b></div>';
      }).join('') +
    '</div></div>' +
    '<div class="card"><h3>'+esc(T('recentAudit'))+'</h3>' +
      (recent.length ? '<table><tr><th>'+esc(T('date'))+'</th><th>'+esc(T('by'))+'</th><th>'+esc(T('action'))+'</th><th>'+esc(T('target'))+'</th></tr>' +
        recent.map(function(a){ return '<tr><td>'+esc((a.at||'').slice(0,16).replace('T',' '))+'</td><td>'+esc(a.byEmail||a.by||'')+'</td><td>'+esc(a.action||'')+'</td><td dir="ltr">'+esc(a.target||'')+'</td></tr>'; }).join('') + '</table>'
      : '<p class="muted">'+esc(T('noData'))+'</p>') +
    '</div>';
}

/* ---------- places ---------- */
function placeFormHTML(p){
  p = p || {};
  function bi(label, base){
    var v = p[base] || {};
    return '<div><label>'+esc(label)+' (ar)</label><input data-f="'+base+'.ar" value="'+escAttr(v.ar||'')+'"></div>' +
           '<div><label>'+esc(label)+' (en)</label><input data-f="'+base+'.en" value="'+escAttr(v.en||'')+'"></div>';
  }
  function tx(label, key, type){
    return '<div><label>'+esc(label)+'</label><input type="'+(type||'text')+'" data-f="'+key+'" value="'+escAttr(p[key]==null?'':p[key])+'"></div>';
  }
  function ta(label, key){
    return '<div class="full"><label>'+esc(label)+'</label><textarea data-f="'+key+'">'+esc(p[key]||'')+'</textarea></div>';
  }
  var catOpts = D.categories.map(function(c){ return '<option value="'+c.id+'"'+(p.cat===c.id?' selected':'')+'>'+esc(L(c.name)||c.id)+'</option>'; }).join('');
  var photos = (p.photos||[]).map(function(ph, i){
    return '<div class="card" style="padding:10px"><div class="row">' +
      (ph.url ? '<img class="thumb" src="'+escAttr(ph.url)+'" alt="">' : '') +
      '<div style="flex:1"><input data-ph="'+i+'.url" value="'+escAttr(ph.url||'')+'" placeholder="'+esc(T('photoUrl'))+'">' +
      '<input data-ph="'+i+'.author" value="'+escAttr(ph.author||'')+'" placeholder="'+esc(T('photoAuthor'))+'">' +
      '<input data-ph="'+i+'.license" value="'+escAttr(ph.license||'')+'" placeholder="'+esc(T('photoLicense'))+'">' +
      '<input data-ph="'+i+'.source" value="'+escAttr(ph.source||'')+'" placeholder="'+esc(T('photoSource'))+'"></div>' +
      '<button type="button" class="btn danger small" data-del-photo="'+i+'">✕</button></div></div>';
  }).join('');
  return '<div class="form-grid">' +
    tx(T('placeId'), 'id') +
    '<div><label>'+esc(T('category'))+'</label><select data-f="cat">'+catOpts+'</select></div>' +
    bi(T('gov'), 'gov') + bi(T('city'), 'city') + bi(T('name'), 'name') + bi(T('desc'), 'desc') +
    tx(T('rating'), 'rating', 'number') + tx(T('reviews'), 'reviews', 'number') +
    tx(T('priceEg'), 'priceEg', 'number') + tx(T('priceForeign'), 'priceForeign', 'number') +
    tx(T('priceStudent'), 'priceStudent', 'number') + tx(T('priceChild'), 'priceChild', 'number') +
    bi(T('hours'), 'hours') + bi(T('duration'), 'duration') + bi(T('season'), 'season') + bi(T('transport'), 'transport') +
    '<div><label>'+esc(T('nearby'))+' (ar)</label><input data-f="nearby.ar" value="'+escAttr(((p.nearby||{}).ar||[]).join(', '))+'"></div>' +
    '<div><label>'+esc(T('nearby'))+' (en)</label><input data-f="nearby.en" value="'+escAttr(((p.nearby||{}).en||[]).join(', '))+'"></div>' +
    tx(T('lat'), 'lat', 'number') + tx(T('lng'), 'lng', 'number') +
    tx(T('source'), 'source') + tx(T('photoQuery'), 'photoQuery') +
    '<div><label><input type="checkbox" data-f="featured" '+(p.featured?'checked':'')+'> '+esc(T('featured'))+'</label></div>' +
    '</div>' +
    '<div class="card"><h3>'+esc(T('photos'))+'</h3><p class="tiny muted">'+esc(T('photoCreditsNote'))+'</p>' +
    '<div id="photo-list">'+photos+'</div>' +
    '<button type="button" class="btn small" id="btn-add-photo">+ '+esc(T('addPhoto'))+'</button></div>';
}
function readPlaceForm(formEl){
  var o = { name:{}, city:{}, gov:{}, hours:{}, duration:{}, season:{}, transport:{}, desc:{}, nearby:{ar:[],en:[]} };
  formEl.querySelectorAll('[data-f]').forEach(function(inp){
    var key = inp.getAttribute('data-f');
    var val = inp.type === 'checkbox' ? inp.checked : inp.value;
    if(key.indexOf('.') > -1){
      var parts = key.split('.');
      if(parts[0] === 'nearby'){ o.nearby[parts[1]] = val ? val.split(',').map(function(s){return s.trim();}).filter(Boolean) : []; }
      else { o[parts[0]] = o[parts[0]] || {}; o[parts[0]][parts[1]] = val; }
    } else {
      if(['rating','reviews','priceEg','priceForeign','priceStudent','priceChild','lat','lng'].indexOf(key) > -1){
        o[key] = val === '' || val === null ? null : Number(val);
      } else o[key] = val;
    }
  });
  o.photos = [];
  formEl.querySelectorAll('[data-ph]').forEach(function(inp){
    var m = inp.getAttribute('data-ph').split('.');
    var i = Number(m[0]);
    o.photos[i] = o.photos[i] || {};
    o.photos[i][m[1]] = inp.value;
  });
  o.photos = o.photos.filter(function(ph){ return ph && ph.url; });
  if(o.photos.length) o.photo = o.photos[0].url;
  if(!o.id) o.id = '';
  return o;
}
function renderPlaces(){
  var el = $('#sec-places');
  if(S.editing){
    var p = S.editing === 'new' ? {} : findIn('places', S.editing);
    el.innerHTML = '<div class="card"><h3>'+(S.editing==='new'?esc(T('add')):esc(T('edit')))+' — '+esc(T('navPlaces'))+'</h3>' +
      '<form id="place-form">' + placeFormHTML(p) + '</form>' +
      '<div class="row"><button class="btn primary" id="btn-save-place" '+(canEdit()?'':'disabled')+'>'+esc(T('save'))+'</button>' +
      '<button class="btn" id="btn-cancel-place">'+esc(T('cancel'))+'</button></div></div>';
    $('#btn-cancel-place').onclick = function(){ S.editing = null; renderPlaces(); };
    var addPh = $('#btn-add-photo');
    if(addPh) addPh.onclick = function(){
      var list = $('#photo-list');
      var i = list.querySelectorAll('.card').length;
      var div = document.createElement('div');
      div.className = 'card'; div.style.padding = '10px';
      div.innerHTML = '<div class="row"><div style="flex:1">' +
        '<input data-ph="'+i+'.url" placeholder="'+esc(T('photoUrl'))+'">' +
        '<input data-ph="'+i+'.author" placeholder="'+esc(T('photoAuthor'))+'">' +
        '<input data-ph="'+i+'.license" placeholder="'+esc(T('photoLicense'))+'">' +
        '<input data-ph="'+i+'.source" placeholder="'+esc(T('photoSource'))+'"></div>' +
        '<button type="button" class="btn danger small" data-del-photo="'+i+'">✕</button></div>';
      list.appendChild(div);
      bindPhotoDel(list);
    };
    bindPhotoDel($('#photo-list'));
    $('#btn-save-place').onclick = function(){
      var obj = readPlaceForm($('#place-form'));
      if(!obj.id){ toast(T('errMissingId')); return; }
      var isNew = S.editing === 'new';
      writeDoc('places', obj.id, stripId(obj), isNew ? 'create' : 'update').then(function(){
        toast(T('saved')); S.editing = null; renderPlaces();
      }).catch(function(){});
    };
    return;
  }
  var q = (S.placesQ||'').toLowerCase();
  var catF = S.placesCat || 'all', govF = S.placesGov || 'all';
  var govs = [];
  D.places.forEach(function(p){ var g=(p.gov&&p.gov.ar)||''; if(g && govs.indexOf(g)<0) govs.push(g); });
  var rows = D.places.filter(function(p){
    if(catF !== 'all' && p.cat !== catF) return false;
    if(govF !== 'all' && (p.gov&&p.gov.ar) !== govF) return false;
    if(q && (L(p.name)+' '+L(p.city)+' '+p.id).toLowerCase().indexOf(q) < 0) return false;
    return true;
  });
  var catOpts = '<option value="all">'+esc(T('all'))+'</option>' + D.categories.map(function(c){
    return '<option value="'+c.id+'"'+(catF===c.id?' selected':'')+'>'+esc(L(c.name)||c.id)+'</option>';
  }).join('');
  var govOpts = '<option value="all">'+esc(T('all'))+'</option>' + govs.map(function(g){
    return '<option'+(govF===g?' selected':'')+'>'+esc(g)+'</option>';
  }).join('');
  el.innerHTML =
    '<div class="toolbar"><input id="pq" placeholder="'+esc(T('search'))+'" value="'+escAttr(S.placesQ||'')+'">' +
    '<select id="pcat">'+catOpts+'</select><select id="pgov">'+govOpts+'</select>' +
    '<button class="btn primary" id="btn-add-place" '+(canEdit()?'':'disabled')+'>+ '+esc(T('add'))+'</button>' +
    '<button class="btn danger" id="btn-del-sel" '+(canEdit()?'':'disabled')+'>'+esc(T('deleteSelected'))+'</button></div>' +
    '<div class="table-wrap"><table><tr><th><input type="checkbox" id="sel-all"></th><th>'+esc(T('placeId'))+'</th><th>'+esc(T('name'))+'</th><th>'+esc(T('gov'))+'</th><th>'+esc(T('category'))+'</th><th>'+esc(T('priceEg'))+'</th><th>'+esc(T('featured'))+'</th><th>'+esc(T('actions'))+'</th></tr>' +
    rows.map(function(p){
      return '<tr><td><input type="checkbox" class="sel" value="'+escAttr(p.id)+'"></td>' +
        '<td dir="ltr">'+esc(p.id)+'</td><td>'+esc(L(p.name))+'</td><td>'+esc(p.gov&&p.gov.ar||'')+'</td>' +
        '<td>'+esc(p.cat||'')+'</td><td>'+(p.priceEg==null?'—':fmt(p.priceEg))+'</td>' +
        '<td>'+(p.featured?'⭐':'')+'</td>' +
        '<td><button class="btn small" data-edit-place="'+escAttr(p.id)+'">'+esc(T('edit'))+'</button> ' +
        '<button class="btn small danger" data-del-place="'+escAttr(p.id)+'" '+(canEdit()?'':'disabled')+'>'+esc(T('del'))+'</button></td></tr>';
    }).join('') + '</table></div>' +
    '<p class="muted small">'+rows.length+' / '+D.places.length+'</p>';
  $('#pq').oninput = function(e){ S.placesQ = e.target.value; var pos = e.target.selectionStart; renderPlaces(); var n = $('#pq'); n.focus(); n.setSelectionRange(pos, pos); };
  $('#pcat').onchange = function(e){ S.placesCat = e.target.value; renderPlaces(); };
  $('#pgov').onchange = function(e){ S.placesGov = e.target.value; renderPlaces(); };
  $('#btn-add-place').onclick = function(){ S.editing = 'new'; renderPlaces(); };
  $('#sel-all').onchange = function(e){ $$('.sel').forEach(function(c){ c.checked = e.target.checked; }); };
  $('#btn-del-sel').onclick = function(){
    var ids = $$('.sel:checked').map(function(c){ return c.value; });
    if(!ids.length) return;
    if(!window.confirm(T('bulkDeleteConfirm'))) return;
    var chain = Promise.resolve();
    ids.forEach(function(id){ chain = chain.then(function(){ return deleteDoc('places', id); }); });
    chain.then(function(){ toast(T('deleted')); renderPlaces(); });
  };
  el.querySelectorAll('[data-edit-place]').forEach(function(b){
    b.onclick = function(){ S.editing = b.getAttribute('data-edit-place'); renderPlaces(); };
  });
  el.querySelectorAll('[data-del-place]').forEach(function(b){
    b.onclick = function(){
      if(!window.confirm(T('confirmDelete'))) return;
      deleteDoc('places', b.getAttribute('data-del-place')).then(function(){ toast(T('deleted')); renderPlaces(); });
    };
  });
}
function bindPhotoDel(listEl){
  if(!listEl) return;
  listEl.querySelectorAll('[data-del-photo]').forEach(function(b){
    b.onclick = function(){ b.closest('.card').remove(); };
  });
}

/* ---------- bulk import / export ---------- */
function parseCSV(text){
  var rows = [], cur = [''], inQ = false, field = '';
  // simpler robust parser
  var lines = [], row = [], val = '', quoted = false;
  for(var i=0;i<text.length;i++){
    var ch = text[i];
    if(quoted){
      if(ch === '"'){ if(text[i+1] === '"'){ val += '"'; i++; } else quoted = false; }
      else val += ch;
    } else if(ch === '"'){ quoted = true; }
    else if(ch === ','){ row.push(val); val = ''; }
    else if(ch === '\n' || ch === '\r'){ if(ch === '\r' && text[i+1] === '\n') i++; row.push(val); val=''; lines.push(row); row=[]; }
    else val += ch;
  }
  if(val !== '' || row.length){ row.push(val); lines.push(row); }
  return lines.filter(function(r){ return r.some(function(c){ return String(c).trim() !== ''; }); });
}
function validatePlaceRow(r, existingIds, fileIds){
  var errs = [];
  if(!r.id) errs.push(T('errMissingId'));
  else if(existingIds.has(r.id) && r._mode !== 'update') { /* upsert: duplicates allowed */ }
  if(r.id && fileIds.has(r.id)) errs.push(T('errDupId'));
  if(r.cat && !D.categories.some(function(c){ return c.id === r.cat; })) errs.push(T('errBadCat'));
  ['priceEg','priceForeign','priceStudent','priceChild'].forEach(function(f){
    if(r[f] !== '' && r[f] != null && (isNaN(Number(r[f])) || Number(r[f]) < 0)) errs.push(T('errBadPrice')+': '+f);
  });
  if(r.rating !== '' && r.rating != null && (isNaN(Number(r.rating)) || Number(r.rating) < 0 || Number(r.rating) > 5)) errs.push(T('errBadRating'));
  if(r.lat !== '' && r.lat != null && (isNaN(Number(r.lat)) || Number(r.lat) < 22 || Number(r.lat) > 31.7)) errs.push(T('errBadCoords')+': lat');
  if(r.lng !== '' && r.lng != null && (isNaN(Number(r.lng)) || Number(r.lng) < 25 || Number(r.lng) > 36)) errs.push(T('errBadCoords')+': lng');
  return errs;
}
function rowToPlace(r){
  function num(v){ return v === '' || v == null ? null : Number(v); }
  function bi(ar, en){ return {ar: ar||'', en: en||''}; }
  return {
    id: String(r.id||'').trim(), cat: r.cat||'cultural',
    gov: bi(r.gov_ar, r.gov_en), city: bi(r.city_ar, r.city_en),
    name: bi(r.name_ar, r.name_en), desc: bi(r.desc_ar, r.desc_en),
    rating: num(r.rating), reviews: num(r.reviews),
    priceEg: num(r.priceEg), priceForeign: num(r.priceForeign),
    priceStudent: num(r.priceStudent), priceChild: num(r.priceChild),
    hours: bi(r.hours_ar, r.hours_en), duration: bi(r.duration_ar, r.duration_en),
    season: bi(r.season_ar, r.season_en), transport: bi(r.transport_ar, r.transport_en),
    nearby: { ar: r.nearby_ar ? String(r.nearby_ar).split('|').map(function(s){return s.trim();}).filter(Boolean) : [],
              en: r.nearby_en ? String(r.nearby_en).split('|').map(function(s){return s.trim();}).filter(Boolean) : [] },
    lat: num(r.lat), lng: num(r.lng), source: r.source||'', photoQuery: r.photoQuery||'',
    featured: String(r.featured||'').toLowerCase() === 'true' || r.featured === true,
    photo: r.photo||'', photos: r.photo ? [{url:r.photo, author:r.photoAuthor||'', license:r.photoLicense||'', source:r.photoSource||''}] : []
  };
}
function renderImport(){
  var el = $('#sec-import');
  var rows = S.importRows;
  var ok = rows ? rows.filter(function(r){ return !r._errs.length; }) : [];
  var bad = rows ? rows.filter(function(r){ return r._errs.length; }) : [];
  el.innerHTML =
    '<div class="card"><h3>'+esc(T('navImport'))+'</h3>' +
    '<p class="muted">'+esc(T('importMode'))+': '+esc(T('upsert'))+'</p>' +
    '<input type="file" id="imp-file" accept=".csv,.json,.xlsx,.xls">' +
    '<div class="row" style="margin-top:10px">' +
    '<button class="btn" id="btn-tpl-csv">'+esc(T('downloadTemplateCsv'))+'</button>' +
    '<button class="btn" id="btn-tpl-json">'+esc(T('downloadTemplateJson'))+'</button>' +
    '<button class="btn" id="btn-exp-csv">'+esc(T('exportCsv'))+'</button>' +
    '<button class="btn" id="btn-exp-json">'+esc(T('exportJson'))+'</button></div></div>' +
    (rows ? '<div class="card"><h3>'+esc(T('preview'))+' — '+esc(T('rowsOk'))+': '+ok.length+' • '+esc(T('rowsBad'))+': '+bad.length+'</h3>' +
      '<div class="table-wrap"><table><tr><th>#</th><th>'+esc(T('placeId'))+'</th><th>'+esc(T('name'))+'</th><th>'+esc(T('category'))+'</th><th>'+esc(T('status'))+'</th></tr>' +
      rows.slice(0, 100).map(function(r, i){
        return '<tr'+(r._errs.length?' class="err-row"':'')+'><td>'+(i+1)+'</td><td dir="ltr">'+esc(r.id||'')+'</td><td>'+esc(r.name_ar||r.name_en||'')+'</td><td>'+esc(r.cat||'')+'</td><td>'+(r._errs.length?esc(r._errs.join('؛ ')):'✓')+'</td></tr>';
      }).join('') + '</table></div>' +
      (rows.length > 100 ? '<p class="muted small">… '+rows.length+' rows total</p>' : '') +
      '<div class="row" style="margin-top:10px"><button class="btn primary" id="btn-do-import" '+(canEdit() && ok.length ? '' : 'disabled')+'>'+esc(T('importNow'))+' ('+ok.length+')</button>' +
      '<button class="btn" id="btn-clear-import">'+esc(T('cancel'))+'</button></div></div>' : '');
  $('#btn-tpl-csv').onclick = function(){
    var header = 'id,cat,gov_ar,gov_en,city_ar,city_en,name_ar,name_en,desc_ar,desc_en,rating,reviews,priceEg,priceForeign,priceStudent,priceChild,hours_ar,hours_en,duration_ar,duration_en,season_ar,season_en,transport_ar,transport_en,lat,lng,source,photoQuery,featured,photo,photoAuthor,photoLicense,photoSource';
    var ex = 'giza-pyramids,cultural,الجيزة,Giza,الجيزة,Giza,أهرامات الجيزة,Giza Pyramids,أشهر معالم مصر,The most famous landmark of Egypt,4.9,52000,60,600,300,0,يومياً 8 ص – 5 م,Daily 8 AM – 5 PM,3 ساعات,3 hours,أكتوبر – أبريل,October – April,مترو الجيزة ثم تاكسي,Metro to Giza then taxi,29.9792,31.1342,Ministry of Tourism and Antiquities,Giza Pyramids Egypt,false,,,';
    download('masrguide-template.csv', '\ufeff' + header + '\n' + ex + '\n', 'text/csv;charset=utf-8');
  };
  $('#btn-tpl-json').onclick = function(){
    download('masrguide-template.json', JSON.stringify([{id:'giza-pyramids',cat:'cultural',gov_ar:'الجيزة',gov_en:'Giza',city_ar:'الجيزة',city_en:'Giza',name_ar:'أهرامات الجيزة',name_en:'Giza Pyramids',priceEg:60,priceForeign:600,lat:29.9792,lng:31.1342}], null, 1), 'application/json');
  };
  $('#btn-exp-csv').onclick = function(){ exportPlacesCSV(); };
  $('#btn-exp-json').onclick = function(){ download('masrguide-places.json', JSON.stringify(D.places, null, 1), 'application/json'); };
  var fileInput = $('#imp-file');
  fileInput.onchange = function(){
    var f = fileInput.files[0]; if(!f) return;
    var name = f.name.toLowerCase();
    if(name.endsWith('.json')){
      var r = new FileReader();
      r.onload = function(){ handleImportRows(parseImportJSON(r.result)); };
      r.readAsText(f);
    } else if(name.endsWith('.csv')){
      var r2 = new FileReader();
      r2.onload = function(){ handleImportRows(parseImportCSV(r2.result)); };
      r2.readAsText(f);
    } else if(name.endsWith('.xlsx') || name.endsWith('.xls')){
      if(!window.XLSX){ toast('SheetJS not loaded'); return; }
      var r3 = new FileReader();
      r3.onload = function(){
        var wb = XLSX.read(r3.result, {type:'array'});
        var ws = wb.Sheets[wb.SheetNames[0]];
        handleImportRows(XLSX.utils.sheet_to_json(ws, {defval:''}));
      };
      r3.readAsArrayBuffer(f);
    }
  };
  var clr = $('#btn-clear-import');
  if(clr) clr.onclick = function(){ S.importRows = null; renderImport(); };
  var go = $('#btn-do-import');
  if(go) go.onclick = function(){
    var valid = S.importRows.filter(function(r){ return !r._errs.length; });
    var chain = Promise.resolve();
    valid.forEach(function(r){
      var p = rowToPlace(r);
      chain = chain.then(function(){ return writeDoc('places', p.id, stripId(p), 'import'); });
    });
    chain.then(function(){
      writeAudit('import', 'mg_places/bulk', null, {count: valid.length, at: new Date().toISOString()});
      toast(T('saved') + ' (' + valid.length + ')');
      S.importRows = null; renderImport();
    });
  };
}
function parseImportJSON(text){
  try{
    var arr = JSON.parse(text);
    if(!Array.isArray(arr)) arr = [arr];
    return arr;
  }catch(e){ return [{_parseError: String(e)}]; }
}
function parseImportCSV(text){
  var lines = parseCSV(text);
  if(!lines.length) return [];
  var headers = lines[0].map(function(h){ return String(h).trim(); });
  return lines.slice(1).map(function(line){
    var o = {};
    headers.forEach(function(h, i){ o[h] = line[i] == null ? '' : line[i]; });
    return o;
  });
}
function handleImportRows(arr){
  var existingIds = new Set(D.places.map(function(p){ return p.id; }));
  var fileIds = new Set();
  S.importRows = arr.map(function(r){
    if(r._parseError){ r._errs = [r._parseError]; return r; }
    r._errs = validatePlaceRow(r, existingIds, fileIds);
    if(r.id) fileIds.add(r.id);
    return r;
  });
  renderImport();
}
function exportPlacesCSV(){
  var headers = ['id','cat','gov_ar','gov_en','city_ar','city_en','name_ar','name_en','desc_ar','desc_en','rating','reviews','priceEg','priceForeign','priceStudent','priceChild','hours_ar','hours_en','duration_ar','duration_en','season_ar','season_en','transport_ar','transport_en','lat','lng','source','photoQuery','featured','photo'];
  function q(v){
    v = v == null ? '' : String(v);
    return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  }
  var lines = [headers.join(',')];
  D.places.forEach(function(p){
    var row = { id:p.id, cat:p.cat, gov_ar:p.gov&&p.gov.ar, gov_en:p.gov&&p.gov.en,
      city_ar:p.city&&p.city.ar, city_en:p.city&&p.city.en, name_ar:p.name&&p.name.ar, name_en:p.name&&p.name.en,
      desc_ar:p.desc&&p.desc.ar, desc_en:p.desc&&p.desc.en, rating:p.rating, reviews:p.reviews,
      priceEg:p.priceEg, priceForeign:p.priceForeign, priceStudent:p.priceStudent, priceChild:p.priceChild,
      hours_ar:p.hours&&p.hours.ar, hours_en:p.hours&&p.hours.en, duration_ar:p.duration&&p.duration.ar,
      duration_en:p.duration&&p.duration.en, season_ar:p.season&&p.season.ar, season_en:p.season&&p.season.en,
      transport_ar:p.transport&&p.transport.ar, transport_en:p.transport&&p.transport.en,
      lat:p.lat, lng:p.lng, source:p.source, photoQuery:p.photoQuery, featured:p.featured?'true':'false', photo:p.photo||'' };
    lines.push(headers.map(function(h){ return q(row[h]); }).join(','));
  });
  download('masrguide-places.csv', '\ufeff' + lines.join('\n'), 'text/csv;charset=utf-8');
}

/* ---------- generic small CRUD ---------- */
/* field: {k, label, type:'text'|'number'|'textarea'|'select'|'checkbox'|'date'|'color'|'bi'|'bilist', options:[{v,l}], ph} */
function fieldHTML(f, obj){
  obj = obj || {};
  function val(k){ var v = obj[k]; return v == null ? '' : v; }
  if(f.type === 'bi'){
    var v = obj[f.k] || {};
    return '<div><label>'+esc(f.label)+' (ar)</label><input data-f="'+f.k+'.ar" value="'+escAttr(v.ar||'')+'"></div>' +
           '<div><label>'+esc(f.label)+' (en)</label><input data-f="'+f.k+'.en" value="'+escAttr(v.en||'')+'"></div>';
  }
  if(f.type === 'textarea'){
    return '<div class="full"><label>'+esc(f.label)+'</label><textarea data-f="'+f.k+'">'+esc(val(f.k))+'</textarea></div>';
  }
  if(f.type === 'select'){
    var opts = (f.options||[]).map(function(o){
      return '<option value="'+escAttr(o.v)+'"'+(String(val(f.k))===String(o.v)?' selected':'')+'>'+esc(o.l)+'</option>';
    }).join('');
    return '<div><label>'+esc(f.label)+'</label><select data-f="'+f.k+'">'+opts+'</select></div>';
  }
  if(f.type === 'checkbox'){
    return '<div><label><input type="checkbox" data-f="'+f.k+'" '+(obj[f.k]?'checked':'')+'> '+esc(f.label)+'</label></div>';
  }
  return '<div><label>'+esc(f.label)+'</label><input type="'+(f.type||'text')+'" data-f="'+f.k+'" value="'+escAttr(val(f.k))+'"'+(f.ph?' placeholder="'+escAttr(f.ph)+'"':'')+'></div>';
}
function readForm(formEl, fields){
  var o = {};
  formEl.querySelectorAll('[data-f]').forEach(function(inp){
    var key = inp.getAttribute('data-f');
    var f = fields.find(function(x){ return x.k === key || (x.type === 'bi' && (key === x.k + '.ar' || key === x.k + '.en')); });
    var val = inp.type === 'checkbox' ? inp.checked : inp.value;
    if(key.indexOf('.') > -1){
      var parts = key.split('.');
      o[parts[0]] = o[parts[0]] || {};
      o[parts[0]][parts[1]] = val;
    } else if(f && f.type === 'number'){
      o[key] = val === '' ? null : Number(val);
    } else o[key] = val;
  });
  return o;
}
function crudRender(el, cfg){
  /* cfg: {title, coll, items, columns:[{label, render}], fields, idLabel, extra, setEditing} */
  var editing = cfg.editing;
  function setEd(v){ cfg.editing = v; if(cfg.setEditing) cfg.setEditing(v); }
  if(editing){
    var obj = editing === 'new' ? {} : (findIn(cfg.coll, editing) || {});
    el.innerHTML = '<div class="card"><h3>'+(editing==='new'?esc(T('add')):esc(T('edit')))+' — '+esc(cfg.title)+'</h3>' +
      '<form id="crud-form"><div class="form-grid">' +
      cfg.fields.map(function(f){ return fieldHTML(f, obj); }).join('') +
      '</div></form>' +
      '<div class="row"><button class="btn primary" id="btn-crud-save" '+(canEdit()?'':'disabled')+'>'+esc(T('save'))+'</button>' +
      '<button class="btn" id="btn-crud-cancel">'+esc(T('cancel'))+'</button></div></div>';
    $('#btn-crud-cancel').onclick = function(){ setEd(null); cfg.render(); };
    $('#btn-crud-save').onclick = function(){
      var data = readForm($('#crud-form'), cfg.fields);
      if(cfg.onSave) data = cfg.onSave(data, obj) || data;
      var id = data.id || obj.id || ('x' + Date.now());
      if(cfg.idFrom) id = cfg.idFrom(data, obj);
      writeDoc(cfg.coll, id, stripId(data), editing === 'new' ? 'create' : 'update').then(function(){
        toast(T('saved')); setEd(null); cfg.render();
      }).catch(function(){});
    };
    return;
  }
  var rows = cfg.items();
  el.innerHTML =
    '<div class="card"><h3>'+esc(cfg.title)+' ('+rows.length+')</h3>' +
    (cfg.intro ? '<p class="muted small">'+esc(cfg.intro)+'</p>' : '') +
    '<button class="btn primary" id="btn-crud-add" '+(canEdit()?'':'disabled')+'>+ '+esc(T('add'))+'</button></div>' +
    '<div class="table-wrap"><table><tr><th>'+cfg.columns.map(function(c){ return esc(c.label); }).join('</th><th>')+'</th><th>'+esc(T('actions'))+'</th></tr>' +
    rows.map(function(it){
      return '<tr>' + cfg.columns.map(function(c){ return '<td>'+c.render(it)+'</td>'; }).join('') +
        '<td><button class="btn small" data-crud-edit="'+escAttr(it.id)+'">'+esc(T('edit'))+'</button> ' +
        (cfg.duplicate ? '<button class="btn small" data-crud-dup="'+escAttr(it.id)+'">'+esc(T('duplicate'))+'</button> ' : '') +
        '<button class="btn small danger" data-crud-del="'+escAttr(it.id)+'" '+(canEdit()?'':'disabled')+'>'+esc(T('del'))+'</button></td></tr>';
    }).join('') + '</table></div>' +
    (cfg.extra || '');
  $('#btn-crud-add').onclick = function(){ setEd('new'); cfg.render(); };
  el.querySelectorAll('[data-crud-edit]').forEach(function(b){
    b.onclick = function(){ setEd(b.getAttribute('data-crud-edit')); cfg.render(); };
  });
  el.querySelectorAll('[data-crud-del]').forEach(function(b){
    b.onclick = function(){
      if(!window.confirm(T('confirmDelete'))) return;
      deleteDoc(cfg.coll, b.getAttribute('data-crud-del')).then(function(){ toast(T('deleted')); cfg.render(); });
    };
  });
  if(cfg.duplicate) el.querySelectorAll('[data-crud-dup]').forEach(function(b){
    b.onclick = function(){
      var src = findIn(cfg.coll, b.getAttribute('data-crud-dup'));
      if(!src) return;
      var copy = JSON.parse(JSON.stringify(src));
      var nid = copy.id + '-copy';
      copy.id = nid;
      if(copy.title) copy.title = {ar:(copy.title.ar||'')+' (نسخة)', en:(copy.title.en||'')+' (copy)'};
      writeDoc(cfg.coll, nid, stripId(copy), 'duplicate').then(function(){ toast(T('saved')); cfg.render(); });
    };
  });
}

/* ---------- categories & governorates ---------- */
function renderCategories(){
  var el = $('#sec-categories');
  var govs = [];
  D.places.forEach(function(p){ var g = (p.gov&&p.gov.ar)||''; if(g && govs.indexOf(g)<0) govs.push(g); });
  var govList = (D.settings.governorates && D.settings.governorates.list) || govs.map(function(g){ return {ar:g, en:''}; });
  el.innerHTML =
    '<div class="card"><h3>'+esc(T('navCategories'))+'</h3></div>' +
    '<div id="cat-crud"></div>' +
    '<div class="card"><h3>'+esc(T('gov'))+' ('+govList.length+')</h3>' +
    '<p class="muted small">'+esc(T('gov'))+' — '+esc(T('edit'))+'</p>' +
    '<div id="gov-list">' + govList.map(function(g, i){
      return '<div class="row"><input data-gov="'+i+'.ar" value="'+escAttr(g.ar||'')+'" placeholder="ar">' +
        '<input data-gov="'+i+'.en" value="'+escAttr(g.en||'')+'" placeholder="en">' +
        '<button class="btn small" data-gov-up="'+i+'">↑</button><button class="btn small" data-gov-down="'+i+'">↓</button></div>';
    }).join('') + '</div>' +
    '<div class="row" style="margin-top:10px"><button class="btn" id="btn-gov-add">+ '+esc(T('add'))+'</button>' +
    '<button class="btn primary" id="btn-gov-save" '+(canEdit()?'':'disabled')+'>'+esc(T('save'))+'</button></div></div>';
  crudRender($('#cat-crud'), {
    title: T('category'), coll: 'categories', editing: S.catEditing, setEditing: function(v){ S.catEditing = v; },
    items: function(){ return D.categories; },
    columns: [
      {label: T('placeId'), render: function(c){ return '<span dir="ltr">'+esc(c.id)+'</span>'; }},
      {label: T('name'), render: function(c){ return esc(L(c.name)); }},
      {label: 'icon', render: function(c){ return esc(c.icon||''); }},
      {label: 'color', render: function(c){ return esc(c.color||''); }}
    ],
    fields: [
      {k:'id', label:T('placeId')}, {k:'icon', label:'icon', ph:'🕌'}, {k:'color', label:'color', type:'color'},
      {k:'name', label:T('name'), type:'bi'}, {k:'order', label:T('order'), type:'number'}
    ],
    onSave: function(data, obj){
      // a new category automatically gets a default editable packing list
      if(!obj.id && data.id){
        var cfg = getBotConfig();
        if(!cfg.packing[data.id]){
          cfg.packing[data.id] = JSON.parse(JSON.stringify(DEFAULT_PACKING));
          writeDoc('settings', 'bot', cfg, 'update').then(function(){ D.settings.bot = cfg; });
        }
      }
      return data;
    },
    render: renderCategories
  });
  $('#btn-gov-add').onclick = function(){
    var list = (D.settings.governorates && D.settings.governorates.list) || govs.map(function(g){ return {ar:g, en:''}; });
    list.push({ar:'', en:''});
    if(!D.settings.governorates) D.settings.governorates = {};
    D.settings.governorates.list = list;
    renderCategories();
  };
  $('#btn-gov-save').onclick = function(){
    var list = [];
    $$('#gov-list [data-gov]').forEach(function(inp){
      var m = inp.getAttribute('data-gov').split('.');
      var i = Number(m[0]);
      list[i] = list[i] || {};
      list[i][m[1]] = inp.value;
    });
    list = list.filter(function(g){ return g && g.ar; });
    writeDoc('settings', 'governorates', {list:list}, 'update').then(function(){ toast(T('saved')); renderCategories(); });
  };
  el.querySelectorAll('[data-gov-up]').forEach(function(b){
    b.onclick = function(){
      var i = Number(b.getAttribute('data-gov-up'));
      var list = D.settings.governorates ? D.settings.governorates.list : govs.map(function(g){ return {ar:g, en:''}; });
      if(i > 0){ var t = list[i-1]; list[i-1] = list[i]; list[i] = t; D.settings.governorates = {list:list}; renderCategories(); }
    };
  });
  el.querySelectorAll('[data-gov-down]').forEach(function(b){
    b.onclick = function(){
      var i = Number(b.getAttribute('data-gov-down'));
      var list = D.settings.governorates ? D.settings.governorates.list : govs.map(function(g){ return {ar:g, en:''}; });
      if(i < list.length - 1){ var t = list[i+1]; list[i+1] = list[i]; list[i] = t; D.settings.governorates = {list:list}; renderCategories(); }
    };
  });
}

/* ---------- services & hotels ---------- */
function renderServices(){
  crudRender($('#sec-services'), {
    title: T('navServices'), coll: 'services', editing: S.svcEditing, setEditing: function(v){ S.svcEditing = v; },
    items: function(){ return D.services; },
    columns: [
      {label: T('placeId'), render: function(s){ return '<span dir="ltr">'+esc(s.id)+'</span>'; }},
      {label: T('name'), render: function(s){ return esc(L(s.name)); }},
      {label: T('type'), render: function(s){ return esc(s.type||''); }},
      {label: T('city'), render: function(s){ return esc(s.city||''); }},
      {label: T('rating'), render: function(s){ return s.rating == null ? '—' : esc(String(s.rating)); }}
    ],
    fields: [
      {k:'id', label:T('placeId')},
      {k:'type', label:T('type'), type:'select', options:[
        {v:'restaurant', l:T('restaurant')}, {v:'market', l:T('market')},
        {v:'pharmacy', l:T('pharmacy')}, {v:'hotel', l:T('hotel')}]},
      {k:'city', label:T('city')}, {k:'name', label:T('name'), type:'bi'},
      {k:'rating', label:T('rating'), type:'number'}, {k:'dist', label:T('dist')},
      {k:'hours', label:T('hours'), type:'bi'}
    ],
    render: renderServices
  });
}

/* ---------- partners ---------- */
function renderPartners(){
  crudRender($('#sec-partners'), {
    title: T('navPartners'), coll: 'partners', editing: S.partnerEditing, setEditing: function(v){ S.partnerEditing = v; },
    items: function(){ return D.partners; },
    columns: [
      {label: T('name'), render: function(p){ return esc(L(p.name)); }},
      {label: T('partnerType'), render: function(p){ return esc(p.type||''); }},
      {label: T('contact'), render: function(p){ return esc(p.contact||''); }},
      {label: T('link'), render: function(p){ return p.link ? '<a href="'+escAttr(p.link)+'" target="_blank" rel="noopener">↗</a>' : ''; }}
    ],
    fields: [
      {k:'id', label:T('placeId')}, {k:'name', label:T('name'), type:'bi'},
      {k:'type', label:T('partnerType')}, {k:'contact', label:T('contact')}, {k:'link', label:T('link')}
    ],
    render: renderPartners
  });
}

/* ---------- ads ---------- */
function adStatsMap(){
  var m = {};
  D.adStats.forEach(function(s){
    m[s.adId] = m[s.adId] || {views:0, clicks:0};
    if(s.type === 'view') m[s.adId].views++;
    else if(s.type === 'click') m[s.adId].clicks++;
  });
  return m;
}
function uploadToStorage(file){
  if(!FB.ready) return Promise.reject(new Error('Firebase unavailable'));
  return import('https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js').then(function(sm){
    var storage = sm.getStorage(FB.app);
    var ref = sm.ref(storage, 'mg_ads/' + Date.now() + '_' + file.name.replace(/[^a-zA-Z0-9._-]/g, '_'));
    return sm.uploadBytes(ref, file).then(function(){ return sm.getDownloadURL(ref); });
  });
}
function renderAds(){
  var el = $('#sec-ads');
  var stats = adStatsMap();
  var advOpts = [{v:'', l:'—'}].concat(D.advertisers.map(function(a){ return {v:a.id, l:L(a.name)||a.id}; }));
  crudRender(el, {
    title: T('navAds'), coll: 'ads', editing: S.adEditing, duplicate: true, setEditing: function(v){ S.adEditing = v; },
    items: function(){ return D.ads; },
    columns: [
      {label: T('title'), render: function(a){ return esc(L(a.title)); }},
      {label: T('advertiser'), render: function(a){ return esc(a.advertiser||''); }},
      {label: T('placement'), render: function(a){ return esc(a.placement||''); }},
      {label: T('enabled'), render: function(a){ return a.enabled ? '<span class="pill on">'+esc(T('show'))+'</span>' : '<span class="pill off">'+esc(T('hide'))+'</span>'; }},
      {label: T('views')+' / '+T('clicks'), render: function(a){ var s = stats[a.id]||{views:0,clicks:0}; return s.views+' / '+s.clicks; }}
    ],
    fields: [
      {k:'id', label:T('placeId')}, {k:'title', label:T('title'), type:'bi'},
      {k:'text', label:T('text'), type:'bi'},
      {k:'imageUrl', label:T('imageUrl')}, {k:'videoUrl', label:T('videoUrl')},
      {k:'link', label:T('destLink')},
      {k:'startDate', label:T('startDate'), type:'date'}, {k:'endDate', label:T('endDate'), type:'date'},
      {k:'enabled', label:T('enabled'), type:'checkbox'}, {k:'order', label:T('order'), type:'number'},
      {k:'advertiser', label:T('advertiser')},
      {k:'placement', label:T('placement'), type:'select', options:[
        {v:'home', l:T('home')}, {v:'lists', l:T('lists')}, {v:'place', l:T('placePage')}]}
    ],
    render: renderAds
  });
  // file-upload row under the form when editing
  if(S.adEditing){
    var form = $('#crud-form');
    var up = document.createElement('div');
    up.className = 'full';
    up.innerHTML = '<label>'+esc(T('uploadFile'))+' (Firebase Storage)</label><input type="file" id="ad-upload" accept="image/*,video/*"><div id="ad-upload-msg" class="tiny muted"></div>';
    form.querySelector('.form-grid').appendChild(up);
    $('#ad-upload').onchange = function(){
      var f = this.files[0]; if(!f) return;
      $('#ad-upload-msg').textContent = '…';
      uploadToStorage(f).then(function(url){
        var isVideo = f.type.indexOf('video') === 0;
        var inp = form.querySelector('[data-f="'+(isVideo?'videoUrl':'imageUrl')+'"]');
        if(inp) inp.value = url;
        $('#ad-upload-msg').textContent = url;
      }).catch(function(){
        $('#ad-upload-msg').textContent = 'Storage غير مفعّل في هذا المشروع — الصق رابطاً بدلاً من ذلك.';
      });
    };
  }
}

/* ---------- sponsored + advertisers ---------- */
function renderSponsored(){
  var el = $('#sec-sponsored');
  el.innerHTML = '<div id="sp-ads"></div><div id="sp-adv"></div>';
  crudRender($('#sp-ads'), {
    title: T('navSponsored'), coll: 'sponsored', editing: S.spEditing, duplicate: true, setEditing: function(v){ S.spEditing = v; },
    items: function(){ return D.sponsored; },
    columns: [
      {label: T('title'), render: function(a){ return esc(L(a.title)); }},
      {label: T('advertiser'), render: function(a){ var adv = findIn('advertisers', a.advertiserId); return esc(adv ? (L(adv.name)||adv.id) : (a.advertiser||'')); }},
      {label: T('placement'), render: function(a){ return esc((a.placements||[]).join(', ')); }},
      {label: T('budget'), render: function(a){ return a.budget == null ? '—' : fmt(a.budget); }},
      {label: T('priority'), render: function(a){ return a.priority == null ? '—' : esc(String(a.priority)); }},
      {label: T('enabled'), render: function(a){ return a.enabled ? '<span class="pill on">'+esc(T('show'))+'</span>' : '<span class="pill off">'+esc(T('hide'))+'</span>'; }}
    ],
    fields: [
      {k:'id', label:T('placeId')}, {k:'title', label:T('title'), type:'bi'},
      {k:'text', label:T('text'), type:'bi'},
      {k:'advertiserId', label:T('advertiser'), type:'select', options: D.advertisers.map(function(a){ return {v:a.id, l:L(a.name)||a.id}; })},
      {k:'imageUrl', label:T('imageUrl')}, {k:'videoUrl', label:T('videoUrl')},
      {k:'link', label:T('destLink')},
      {k:'startDate', label:T('startDate'), type:'date'}, {k:'endDate', label:T('endDate'), type:'date'},
      {k:'budget', label:T('budget'), type:'number'}, {k:'priority', label:T('priority'), type:'number'},
      {k:'enabled', label:T('enabled'), type:'checkbox'},
      {k:'placements', label:T('placement')},
      {k:'order', label:T('order'), type:'number'}
    ],
    onSave: function(data){
      if(typeof data.placements === 'string') data.placements = data.placements.split(',').map(function(s){ return s.trim(); }).filter(Boolean);
      return data;
    },
    render: renderSponsored
  });
  crudRender($('#sp-adv'), {
    title: T('advertiser'), coll: 'advertisers', editing: S.advEditing, setEditing: function(v){ S.advEditing = v; },
    items: function(){ return D.advertisers; },
    columns: [
      {label: T('name'), render: function(a){ return esc(L(a.name)); }},
      {label: T('contact'), render: function(a){ return esc(a.contact||''); }},
      {label: T('location'), render: function(a){ return esc(a.location||''); }},
      {label: T('link'), render: function(a){ return a.link ? '<a href="'+escAttr(a.link)+'" target="_blank" rel="noopener">↗</a>' : ''; }}
    ],
    fields: [
      {k:'id', label:T('placeId')}, {k:'name', label:T('name'), type:'bi'},
      {k:'logo', label:T('logo')}, {k:'contact', label:T('contact')},
      {k:'link', label:T('link')}, {k:'location', label:T('location')}
    ],
    render: renderSponsored
  });
}

/* ---------- payment mode ---------- */
function renderPayment(){
  var el = $('#sec-payment');
  var mode = (D.settings.payment && D.settings.payment.mode) || 'free';
  el.innerHTML =
    '<div class="card"><h3>'+esc(T('paymentMode'))+'</h3>' +
    '<p class="msg">'+esc(T('paywallNote'))+'</p>' +
    '<div class="row"><button class="btn '+(mode==='free'?'primary':'')+'" id="pm-free" '+(canEdit()?'':'disabled')+'>'+esc(T('free'))+'</button>' +
    '<button class="btn '+(mode==='paid'?'primary':'')+'" id="pm-paid" '+(canEdit()?'':'disabled')+'>'+esc(T('paid'))+'</button></div>' +
    '<p class="muted small">'+esc(T('status'))+': <b>'+esc(mode)+'</b></p></div>' +
    '<div id="pay-plans"></div>' +
    '<div class="card"><h3>'+esc(T('subscriptions'))+' ('+D.subscriptions.length+')</h3>' +
    (D.subscriptions.length ? '<div class="table-wrap"><table><tr><th>'+esc(T('user'))+'</th><th>'+esc(T('plan'))+'</th><th>'+esc(T('status'))+'</th><th>'+esc(T('date'))+'</th></tr>' +
      D.subscriptions.map(function(s){
        return '<tr><td dir="ltr">'+esc(s.userId||'')+'</td><td>'+esc(s.planId||'')+'</td><td>'+esc(s.status||'')+'</td><td>'+esc((s.startAt||'').slice(0,10))+'</td></tr>';
      }).join('') + '</table></div>' : '<p class="muted">'+esc(T('noData'))+'</p>') + '</div>' +
    '<div class="card"><h3>'+esc(T('paidAccess'))+'</h3>' +
    (D.users.length ? '<div class="table-wrap"><table><tr><th>'+esc(T('email'))+'</th><th>'+esc(T('plan'))+'</th><th>'+esc(T('paidAccess'))+'</th></tr>' +
      D.users.map(function(u){
        return '<tr><td dir="ltr">'+esc(u.email||u.id)+'</td><td>'+esc(u.planId||'—')+'</td>' +
          '<td><input type="checkbox" data-paid-user="'+escAttr(u.id)+'" '+(u.paidAccess?'checked':'')+' '+(canEdit()?'':'disabled')+'></td></tr>';
      }).join('') + '</table></div>' : '<p class="muted">'+esc(T('noData'))+'</p>') + '</div>';
  $('#pm-free').onclick = function(){ setPaymentMode('free'); };
  $('#pm-paid').onclick = function(){ setPaymentMode('paid'); };
  el.querySelectorAll('[data-paid-user]').forEach(function(cb){
    cb.onchange = function(){
      var u = findIn('users', cb.getAttribute('data-paid-user'));
      if(!u) return;
      var data = Object.assign({}, u); delete data.id; data.paidAccess = cb.checked;
      writeDoc('users', u.id, data, 'update').then(function(){ toast(T('saved')); });
    };
  });
  crudRender($('#pay-plans'), {
    title: T('plans'), coll: 'plans', editing: S.planEditing, setEditing: function(v){ S.planEditing = v; },
    items: function(){ return D.plans; },
    columns: [
      {label: T('name'), render: function(p){ return esc(L(p.name)); }},
      {label: T('planPrice'), render: function(p){ return p.price == null ? '—' : fmt(p.price) + ' EGP'; }},
      {label: T('durationDays'), render: function(p){ return p.durationDays == null ? '—' : esc(String(p.durationDays)); }},
      {label: T('status'), render: function(p){ return p.active ? '<span class="pill on">'+esc(T('show'))+'</span>' : '<span class="pill off">'+esc(T('hide'))+'</span>'; }}
    ],
    fields: [
      {k:'id', label:T('placeId')}, {k:'name', label:T('name'), type:'bi'},
      {k:'price', label:T('planPrice'), type:'number'}, {k:'durationDays', label:T('durationDays'), type:'number'},
      {k:'features', label:T('features'), type:'bi'}, {k:'active', label:T('enabled'), type:'checkbox'}
    ],
    render: renderPayment
  });
}
function setPaymentMode(mode){
  writeDoc('settings', 'payment', {mode: mode}, 'update').then(function(){
    D.settings.payment = {mode: mode};
    toast(T('saved')); renderPayment();
  }).catch(function(){});
}

/* ---------- languages & translations ---------- */
function allTrKeys(){
  var keys = {};
  Object.keys(D.translations).forEach(function(code){
    var vals = D.translations[code].values || {};
    Object.keys(vals).forEach(function(k){ keys[k] = true; });
  });
  if(window.MG_SEED && window.MG_SEED.translations && window.MG_SEED.translations.en){
    Object.keys(window.MG_SEED.translations.en.values || {}).forEach(function(k){ keys[k] = true; });
  }
  return Object.keys(keys).sort();
}
function trCompletion(code){
  var total = allTrKeys().length;
  if(!total) return 0;
  var vals = (D.translations[code] && D.translations[code].values) || {};
  var done = Object.keys(vals).filter(function(k){ return vals[k] && vals[k].status === 'approved' && vals[k].text; }).length;
  return Math.round(done / total * 100);
}
function renderLanguages(){
  var el = $('#sec-languages');
  var total = allTrKeys().length;
  var langs = D.languages.length ? D.languages : Object.keys(D.translations).map(function(c, i){
    var t = D.translations[c] || {};
    return {code:c, name:t.name||c, native:t.native||c, dir:t.dir||'ltr', enabled:t.enabled!==false, order:i};
  });
  el.innerHTML =
    '<div class="card"><h3>'+esc(T('languages'))+'</h3>' +
    '<div class="table-wrap"><table><tr><th>'+esc(T('code'))+'</th><th>'+esc(T('name'))+'</th><th>'+esc(T('direction'))+'</th><th>'+esc(T('completion'))+'</th><th>'+esc(T('show'))+'</th><th>'+esc(T('order'))+'</th><th>'+esc(T('actions'))+'</th></tr>' +
    langs.map(function(l, i){
      var pct = trCompletion(l.code);
      return '<tr><td dir="ltr"><b>'+esc(l.code)+'</b></td><td>'+esc(l.native||l.name||l.code)+'</td><td>'+esc(l.dir)+'</td>' +
        '<td><div class="progress"><i style="width:'+pct+'%"></i></div>'+pct+'%</td>' +
        '<td><input type="checkbox" data-lang-enabled="'+escAttr(l.code)+'" '+(l.enabled!==false?'checked':'')+' '+(canEdit()?'':'disabled')+'></td>' +
        '<td><button class="btn small" data-lang-up="'+i+'">↑</button> <button class="btn small" data-lang-down="'+i+'">↓</button></td>' +
        '<td><button class="btn small danger" data-lang-del="'+escAttr(l.code)+'" '+(canEdit()?'':'disabled')+'>'+esc(T('del'))+'</button></td></tr>';
    }).join('') + '</table></div>' +
    '<div class="row" style="margin-top:10px"><input id="nl-code" placeholder="fr" style="width:90px" dir="ltr"><input id="nl-name" placeholder="Français" style="width:160px">' +
    '<select id="nl-dir" style="width:160px"><option value="ltr">'+esc(T('ltr'))+'</option><option value="rtl">'+esc(T('rtl'))+'</option></select>' +
    '<button class="btn primary" id="btn-add-lang" '+(canEdit()?'':'disabled')+'>+ '+esc(T('addLanguage'))+'</button></div></div>' +
    '<div class="card"><h3>'+esc(T('autoTranslate'))+'</h3><p class="muted small">'+esc(T('autoTranslateNote'))+'</p>' +
    '<div class="row"><select disabled style="width:220px"><option>—</option><option>Google Translate API</option><option>DeepL API</option><option>LibreTranslate (free)</option></select>' +
    '<button class="btn" disabled title="'+esc(T('autoTranslateNote'))+'">▶ '+esc(T('autoTranslate'))+'</button></div>' +
    '<p class="tiny muted">Drafts are saved with status “draft” and must be reviewed + approved before publishing.</p></div>' +
    '<div class="card"><h3>'+esc(T('navLanguages'))+' — '+esc(T('translations')||'translations')+'</h3>' +
    '<div class="row"><select id="tr-lang" style="width:200px">' +
    langs.map(function(l){ return '<option value="'+escAttr(l.code)+'"'+(S.trLang===l.code?' selected':'')+'>'+esc(l.native||l.name||l.code)+' ('+esc(l.code)+')</option>'; }).join('') +
    '</select><label style="display:inline"><input type="checkbox" id="tr-missing" '+(S.trMissingOnly?'checked':'')+'> '+esc(T('missingOnly'))+'</label>' +
    '<button class="btn" id="btn-approve-all" '+(canEdit()?'':'disabled')+'>'+esc(T('approveAllDrafts'))+'</button></div>' +
    '<div id="tr-table"></div></div>';
  el.querySelectorAll('[data-lang-enabled]').forEach(function(cb){
    cb.onchange = function(){ setLangEnabled(cb.getAttribute('data-lang-enabled'), cb.checked); };
  });
  el.querySelectorAll('[data-lang-up]').forEach(function(b){
    b.onclick = function(){ moveLang(Number(b.getAttribute('data-lang-up')), -1); };
  });
  el.querySelectorAll('[data-lang-down]').forEach(function(b){
    b.onclick = function(){ moveLang(Number(b.getAttribute('data-lang-down')), 1); };
  });
  el.querySelectorAll('[data-lang-del]').forEach(function(b){
    b.onclick = function(){
      if(!window.confirm(T('confirmDelete'))) return;
      var code = b.getAttribute('data-lang-del');
      var langs2 = D.languages.filter(function(l){ return l.code !== code; });
      saveLanguages(langs2).then(function(){ return deleteDoc('translations', code); }).then(function(){ toast(T('deleted')); renderLanguages(); });
    };
  });
  $('#btn-add-lang').onclick = function(){
    var code = $('#nl-code').value.trim().toLowerCase();
    var name = $('#nl-name').value.trim();
    var dir = $('#nl-dir').value;
    if(!code || !name) return;
    var langs2 = D.languages.slice();
    langs2.push({code:code, name:name, native:name, dir:dir, enabled:true, order:langs2.length});
    saveLanguages(langs2).then(function(){
      return writeDoc('translations', code, {code:code, name:name, native:name, dir:dir, enabled:true, order:langs2.length-1, values:{}}, 'create');
    }).then(function(){ toast(T('saved')); renderLanguages(); });
  };
  $('#tr-lang').onchange = function(e){ S.trLang = e.target.value; renderTrTable(); };
  $('#tr-missing').onchange = function(e){ S.trMissingOnly = e.target.checked; renderTrTable(); };
  $('#btn-approve-all').onclick = function(){
    var doc = D.translations[S.trLang]; if(!doc) return;
    Object.keys(doc.values||{}).forEach(function(k){ if(doc.values[k].status === 'draft') doc.values[k].status = 'approved'; });
    writeDoc('translations', S.trLang, stripId(doc), 'update').then(function(){ toast(T('saved')); renderLanguages(); });
  };
  renderTrTable();
}
function renderTrTable(){
  var host = $('#tr-table'); if(!host) return;
  var doc = D.translations[S.trLang] || {values:{}};
  var keys = allTrKeys();
  if(S.trMissingOnly){
    keys = keys.filter(function(k){ var v = (doc.values||{})[k]; return !v || !v.text || v.status === 'draft'; });
  }
  host.innerHTML = '<div class="table-wrap"><table><tr><th>key</th><th>'+esc(T('text'))+'</th><th>'+esc(T('status'))+'</th><th></th></tr>' +
    keys.map(function(k){
      var v = (doc.values||{})[k] || {text:'', status:'draft'};
      return '<tr'+(v.status==='draft'?' class="draft-row"':'')+'><td dir="ltr"><small>'+esc(k)+'</small></td>' +
        '<td><input data-tr-key="'+escAttr(k)+'" value="'+escAttr(v.text||'')+'" style="min-width:220px"></td>' +
        '<td><select data-tr-status="'+escAttr(k)+'"><option value="draft"'+(v.status==='draft'?' selected':'')+'>'+esc(T('draft'))+'</option><option value="approved"'+(v.status==='approved'?' selected':'')+'>'+esc(T('approved'))+'</option></select></td>' +
        '<td><button class="btn small" data-tr-approve="'+escAttr(k)+'">'+esc(T('approve'))+'</button></td></tr>';
    }).join('') + '</table></div>' +
    '<div class="row" style="margin-top:10px"><button class="btn primary" id="btn-tr-save" '+(canEdit()?'':'disabled')+'>'+esc(T('save'))+'</button></div>';
  $('#btn-tr-save').onclick = function(){
    var doc2 = D.translations[S.trLang] || {code:S.trLang, values:{}};
    doc2.values = doc2.values || {};
    host.querySelectorAll('[data-tr-key]').forEach(function(inp){
      var k = inp.getAttribute('data-tr-key');
      var st = host.querySelector('[data-tr-status="'+k+'"]');
      doc2.values[k] = {text: inp.value, status: st ? st.value : 'draft'};
    });
    writeDoc('translations', S.trLang, stripId(doc2), 'update').then(function(){ toast(T('saved')); renderLanguages(); });
  };
  host.querySelectorAll('[data-tr-approve]').forEach(function(b){
    b.onclick = function(){
      var k = b.getAttribute('data-tr-approve');
      var inp = host.querySelector('[data-tr-key="'+k+'"]');
      var sel = host.querySelector('[data-tr-status="'+k+'"]');
      if(sel) sel.value = 'approved';
      var doc2 = D.translations[S.trLang] || {code:S.trLang, values:{}};
      doc2.values = doc2.values || {};
      doc2.values[k] = {text: inp ? inp.value : '', status:'approved'};
      writeDoc('translations', S.trLang, stripId(doc2), 'update').then(function(){ toast(T('saved')); renderLanguages(); });
    };
  });
}
function saveLanguages(list){
  D.languages = list;
  return writeDoc('settings', 'languages', {languages: list}, 'update');
}
function setLangEnabled(code, enabled){
  var list = D.languages.map(function(l){ return l.code === code ? Object.assign({}, l, {enabled:enabled}) : l; });
  saveLanguages(list).then(function(){
    var doc = D.translations[code];
    if(doc){ var d2 = Object.assign({}, doc); d2.enabled = enabled; return writeDoc('translations', code, stripId(d2), 'update'); }
  }).then(function(){ renderLanguages(); });
}
function moveLang(i, dir){
  var list = D.languages.slice();
  var j = i + dir;
  if(j < 0 || j >= list.length) return;
  var t = list[i]; list[i] = list[j]; list[j] = t;
  list.forEach(function(l, idx){ l.order = idx; });
  saveLanguages(list).then(function(){ renderLanguages(); });
}

/* ---------- homepage & theme ---------- */
function renderHomepage(){
  var el = $('#sec-homepage');
  var hp = D.settings.homepage || {sections:[
    {id:'hero',visible:true,order:0},{id:'categories',visible:true,order:1},
    {id:'featured',visible:true,order:2},{id:'places',visible:true,order:3},
    {id:'planner',visible:true,order:4},{id:'footer',visible:true,order:5}], hero:{title:{ar:'',en:''},subtitle:{ar:'',en:''}}};
  var theme = D.settings.theme || {primary:'#0e7490', accent:'#b45309', logo:''};
  var secs = hp.sections.slice().sort(function(a,b){ return a.order - b.order; });
  el.innerHTML =
    '<div class="card"><h3>'+esc(T('sections'))+'</h3>' +
    secs.map(function(s, i){
      return '<div class="row"><b>'+esc(s.id)+'</b>' +
        '<input type="checkbox" data-sec-vis="'+i+'" '+(s.visible?'checked':'')+'> '+esc(T('show')) +
        ' <button class="btn small" data-sec-up="'+i+'">↑</button><button class="btn small" data-sec-down="'+i+'">↓</button></div>';
    }).join('') +
    '<div class="row" style="margin-top:10px"><button class="btn primary" id="btn-sec-save" '+(canEdit()?'':'disabled')+'>'+esc(T('save'))+'</button></div></div>' +
    '<div class="card"><h3>'+esc(T('heroTitle'))+'</h3>' +
    '<div class="form-grid">' +
    '<div><label>'+esc(T('heroTitle'))+' (ar)</label><input id="hero-t-ar" value="'+escAttr((hp.hero.title||{}).ar||'')+'"></div>' +
    '<div><label>'+esc(T('heroTitle'))+' (en)</label><input id="hero-t-en" value="'+escAttr((hp.hero.title||{}).en||'')+'"></div>' +
    '<div class="full"><label>'+esc(T('heroSubtitle'))+' (ar)</label><textarea id="hero-s-ar">'+esc((hp.hero.subtitle||{}).ar||'')+'</textarea></div>' +
    '<div class="full"><label>'+esc(T('heroSubtitle'))+' (en)</label><textarea id="hero-s-en">'+esc((hp.hero.subtitle||{}).en||'')+'</textarea></div>' +
    '</div><button class="btn primary" id="btn-hero-save" '+(canEdit()?'':'disabled')+'>'+esc(T('save'))+'</button></div>' +
    '<div class="card"><h3>'+esc(T('theme'))+'</h3><div class="form-grid">' +
    '<div><label>'+esc(T('primaryColor'))+'</label><input type="color" id="th-primary" value="'+escAttr(theme.primary||'#0e7490')+'"></div>' +
    '<div><label>'+esc(T('accentColor'))+'</label><input type="color" id="th-accent" value="'+escAttr(theme.accent||'#b45309')+'"></div>' +
    '<div class="full"><label>'+esc(T('logo'))+'</label><input id="th-logo" value="'+escAttr(theme.logo||'')+'"></div>' +
    '</div><button class="btn primary" id="btn-theme-save" '+(canEdit()?'':'disabled')+'>'+esc(T('save'))+'</button></div>';
  $('#btn-sec-save').onclick = function(){
    var list = secs.map(function(s, i){
      var cb = el.querySelector('[data-sec-vis="'+i+'"]');
      return {id:s.id, visible: cb ? cb.checked : s.visible, order:i};
    });
    var hp2 = Object.assign({}, hp, {sections:list});
    writeDoc('settings', 'homepage', hp2, 'update').then(function(){ D.settings.homepage = hp2; toast(T('saved')); renderHomepage(); });
  };
  el.querySelectorAll('[data-sec-up]').forEach(function(b){
    b.onclick = function(){
      var i = Number(b.getAttribute('data-sec-up'));
      if(i > 0){ var t = secs[i-1]; secs[i-1] = secs[i]; secs[i] = t;
        secs.forEach(function(s, idx){ s.order = idx; });
        var hp2 = Object.assign({}, hp, {sections:secs});
        writeDoc('settings', 'homepage', hp2, 'update').then(function(){ D.settings.homepage = hp2; renderHomepage(); }); }
    };
  });
  el.querySelectorAll('[data-sec-down]').forEach(function(b){
    b.onclick = function(){
      var i = Number(b.getAttribute('data-sec-down'));
      if(i < secs.length - 1){ var t = secs[i+1]; secs[i+1] = secs[i]; secs[i] = t;
        secs.forEach(function(s, idx){ s.order = idx; });
        var hp2 = Object.assign({}, hp, {sections:secs});
        writeDoc('settings', 'homepage', hp2, 'update').then(function(){ D.settings.homepage = hp2; renderHomepage(); }); }
    };
  });
  $('#btn-hero-save').onclick = function(){
    var hp2 = Object.assign({}, hp, {hero:{title:{ar:$('#hero-t-ar').value, en:$('#hero-t-en').value}, subtitle:{ar:$('#hero-s-ar').value, en:$('#hero-s-en').value}}});
    writeDoc('settings', 'homepage', hp2, 'update').then(function(){ D.settings.homepage = hp2; toast(T('saved')); });
  };
  $('#btn-theme-save').onclick = function(){
    var th = {primary:$('#th-primary').value, accent:$('#th-accent').value, logo:$('#th-logo').value};
    writeDoc('settings', 'theme', th, 'update').then(function(){ D.settings.theme = th; toast(T('saved')); });
  };
}

/* ---------- settings ---------- */
function renderSettings(){
  var el = $('#sec-settings');
  var site = D.settings.site || {name:{ar:'MasrGuide', en:'MasrGuide'}, tagline:{ar:'', en:''}, dataSource:'', dataUpdated:''};
  el.innerHTML = '<div class="card"><h3>'+esc(T('navSettings'))+'</h3><div class="form-grid">' +
    '<div><label>'+esc(T('siteName'))+' (ar)</label><input id="st-name-ar" value="'+escAttr((site.name||{}).ar||'')+'"></div>' +
    '<div><label>'+esc(T('siteName'))+' (en)</label><input id="st-name-en" value="'+escAttr((site.name||{}).en||'')+'"></div>' +
    '<div><label>'+esc(T('tagline'))+' (ar)</label><input id="st-tag-ar" value="'+escAttr((site.tagline||{}).ar||'')+'"></div>' +
    '<div><label>'+esc(T('tagline'))+' (en)</label><input id="st-tag-en" value="'+escAttr((site.tagline||{}).en||'')+'"></div>' +
    '<div><label>'+esc(T('dataSource'))+'</label><input id="st-src" value="'+escAttr(site.dataSource||'')+'"></div>' +
    '<div><label>'+esc(T('lastUpdated'))+'</label><input id="st-upd" value="'+escAttr(site.dataUpdated||'')+'"></div>' +
    '</div><div class="row" style="margin-top:10px"><button class="btn primary" id="btn-site-save" '+(canEdit()?'':'disabled')+'>'+esc(T('save'))+'</button></div></div>' +
    '<div class="card"><h3>'+esc(T('paymentMode'))+'</h3><p>'+esc(T('status'))+': <b>'+esc((D.settings.payment && D.settings.payment.mode) || 'free')+'</b></p>' +
    '<p class="muted small">'+esc(T('paywallNote'))+'</p></div>';
  $('#btn-site-save').onclick = function(){
    var s = {name:{ar:$('#st-name-ar').value, en:$('#st-name-en').value},
      tagline:{ar:$('#st-tag-ar').value, en:$('#st-tag-en').value},
      dataSource:$('#st-src').value, dataUpdated:$('#st-upd').value};
    writeDoc('settings', 'site', s, 'update').then(function(){ D.settings.site = s; toast(T('saved')); });
  };
}

/* ---------- users & managers ---------- */
var MGR_SECTIONS = ['dashboard','places','import','categories','services','partners','ads','sponsored','payment','languages','homepage','settings','users','ratings','trips','audit','bot','seed'];
function renderUsers(){
  var el = $('#sec-users');
  el.innerHTML =
    '<div class="card"><h3>'+esc(T('managers'))+' ('+D.admins.length+')</h3>' +
    '<p class="muted small">'+esc(T('inviteNote'))+'</p>' +
    '<div class="table-wrap"><table><tr><th>'+esc(T('email'))+'</th><th>'+esc(T('role'))+'</th><th>'+esc(T('permissions'))+'</th><th>'+esc(T('actions'))+'</th></tr>' +
    D.admins.map(function(a){
      var perms = a.permissions && a.permissions.all ? 'all' : (a.permissions ? Object.keys(a.permissions).filter(function(k){ return a.permissions[k]; }).join(', ') : '—');
      return '<tr><td dir="ltr">'+esc(a.email||a.id)+'</td><td>'+esc(a.role||'')+'</td><td>'+esc(perms)+'</td>' +
        '<td>'+(S.isOwner && S.user && a.id !== S.user.uid ? '<button class="btn small danger" data-mgr-del="'+escAttr(a.id)+'">'+esc(T('remove'))+'</button>' : '')+'</td></tr>';
    }).join('') + '</table></div>' +
    (S.isOwner ? '<div class="form-grid" style="margin-top:12px">' +
    '<div><label>'+esc(T('uid'))+'</label><input id="mgr-uid" dir="ltr"></div>' +
    '<div><label>'+esc(T('email'))+'</label><input id="mgr-email" dir="ltr"></div>' +
    '<div><label>'+esc(T('role'))+'</label><select id="mgr-role"><option value="admin">admin</option><option value="editor">editor</option><option value="viewer">viewer</option></select></div>' +
    '<div><label>'+esc(T('permissions'))+'</label><div id="mgr-perms">' +
      MGR_SECTIONS.map(function(s){ return '<label style="display:inline-block;margin-inline-end:10px"><input type="checkbox" value="'+s+'" checked> '+s+'</label>'; }).join('') +
    '</div></div></div>' +
    '<div class="row" style="margin-top:10px"><button class="btn primary" id="btn-mgr-add">'+esc(T('addManager'))+'</button></div>'
    : '<p class="muted small">'+esc(T('ownerOnly'))+'</p>') + '</div>' +
    '<div class="card"><h3>'+esc(T('user'))+' ('+D.users.length+')</h3>' +
    (D.users.length ? '<div class="table-wrap"><table><tr><th>'+esc(T('email'))+'</th><th>'+esc(T('role'))+'</th><th>'+esc(T('paidAccess'))+'</th></tr>' +
      D.users.map(function(u){ return '<tr><td dir="ltr">'+esc(u.email||u.id)+'</td><td>'+esc(u.role||'user')+'</td><td>'+(u.paidAccess?'✓':'—')+'</td></tr>'; }).join('') + '</table></div>'
    : '<p class="muted">'+esc(T('noData'))+'</p>') + '</div>';
  el.querySelectorAll('[data-mgr-del]').forEach(function(b){
    b.onclick = function(){
      if(!window.confirm(T('confirmDelete'))) return;
      deleteDoc('admins', b.getAttribute('data-mgr-del')).then(function(){ toast(T('deleted')); renderUsers(); });
    };
  });
  var addBtn = $('#btn-mgr-add');
  if(addBtn) addBtn.onclick = function(){
    var uid = $('#mgr-uid').value.trim();
    var email = $('#mgr-email').value.trim();
    if(!uid || !email){ toast(T('uid') + ' + ' + T('email')); return; }
    var perms = {};
    $$('#mgr-perms input:checked').forEach(function(cb){ perms[cb.value] = true; });
    writeDoc('admins', uid, {email:email, role:$('#mgr-role').value, permissions:perms, createdAt:new Date().toISOString(), createdBy:S.user?S.user.email:''}, 'create')
      .then(function(){ toast(T('saved')); renderUsers(); });
  };
}

/* ---------- ratings moderation ---------- */
function renderRatings(){
  var el = $('#sec-ratings');
  var list = D.ratings.filter(function(r){
    if(S.ratingsFilter === 'hidden') return r.hidden;
    if(S.ratingsFilter === 'visible') return !r.hidden;
    return true;
  });
  el.innerHTML = '<div class="card"><h3>'+esc(T('navRatings'))+' ('+D.ratings.length+')</h3>' +
    '<div class="row"><select id="rf" style="width:180px"><option value="all"'+(S.ratingsFilter==='all'?' selected':'')+'>'+esc(T('all'))+'</option>' +
    '<option value="visible"'+(S.ratingsFilter==='visible'?' selected':'')+'>'+esc(T('show'))+'</option>' +
    '<option value="hidden"'+(S.ratingsFilter==='hidden'?' selected':'')+'>'+esc(T('hide'))+'</option></select></div>' +
    (list.length ? '<div class="table-wrap"><table><tr><th>'+esc(T('place'))+'</th><th>'+esc(T('stars'))+'</th><th>'+esc(T('comment'))+'</th><th>'+esc(T('date'))+'</th><th>'+esc(T('actions'))+'</th></tr>' +
    list.map(function(r){
      var p = findIn('places', r.placeId);
      return '<tr'+(r.hidden?' class="draft-row"':'')+'><td>'+esc(p ? L(p.name) : r.placeId)+'</td><td>'+esc(String(r.stars||''))+' ★</td><td>'+esc(r.comment||'')+'</td><td>'+esc((r.at||'').slice(0,10))+'</td>' +
        '<td><button class="btn small" data-rate-hide="'+escAttr(r.id)+'">'+esc(r.hidden ? T('show') : T('hide'))+'</button> ' +
        '<button class="btn small danger" data-rate-del="'+escAttr(r.id)+'" '+(canEdit()?'':'disabled')+'>'+esc(T('del'))+'</button></td></tr>';
    }).join('') + '</table></div>' : '<p class="muted">'+esc(T('noData'))+'</p>') + '</div>';
  $('#rf').onchange = function(e){ S.ratingsFilter = e.target.value; renderRatings(); };
  el.querySelectorAll('[data-rate-hide]').forEach(function(b){
    b.onclick = function(){
      var r = findIn('ratings', b.getAttribute('data-rate-hide'));
      if(!r) return;
      var data = Object.assign({}, r); delete data.id; data.hidden = !r.hidden;
      writeDoc('ratings', r.id, data, 'update').then(function(){ renderRatings(); });
    };
  });
  el.querySelectorAll('[data-rate-del]').forEach(function(b){
    b.onclick = function(){
      if(!window.confirm(T('confirmDelete'))) return;
      deleteDoc('ratings', b.getAttribute('data-rate-del')).then(function(){ toast(T('deleted')); renderRatings(); });
    };
  });
}

/* ---------- saved trips ---------- */
function renderTrips(){
  var el = $('#sec-trips');
  el.innerHTML = '<div class="card"><h3>'+esc(T('navTrips'))+' ('+D.trips.length+')</h3>' +
    (D.trips.length ? '<div class="table-wrap"><table><tr><th>'+esc(T('user'))+'</th><th>'+esc(T('title'))+'</th><th>'+esc(T('items'))+'</th><th>'+esc(T('date'))+'</th><th>'+esc(T('actions'))+'</th></tr>' +
    D.trips.map(function(t){
      return '<tr><td dir="ltr">'+esc(t.userId||'')+'</td><td>'+esc(t.title||'')+'</td><td>'+esc(String((t.items||[]).length))+'</td><td>'+esc((t.at||'').slice(0,10))+'</td>' +
        '<td><button class="btn small danger" data-trip-del="'+escAttr(t.id)+'" '+(canEdit()?'':'disabled')+'>'+esc(T('del'))+'</button></td></tr>';
    }).join('') + '</table></div>' : '<p class="muted">'+esc(T('noData'))+'</p>') + '</div>';
  el.querySelectorAll('[data-trip-del]').forEach(function(b){
    b.onclick = function(){
      if(!window.confirm(T('confirmDelete'))) return;
      deleteDoc('trips', b.getAttribute('data-trip-del')).then(function(){ toast(T('deleted')); renderTrips(); });
    };
  });
}

/* ---------- trip-planner bot config (mg_settings/bot) ---------- */
/* The public-site bot is RULE-BASED over the site's own data: zero cost,
   no paid API. It reads this config from Firestore with DEFAULT_BOT as
   fallback. Tourism types are read dynamically from the categories. */
var BOT_LANGS = [
  {code:'ar', native:'العربية'}, {code:'en', native:'English'}, {code:'fr', native:'Français'},
  {code:'de', native:'Deutsch'}, {code:'es', native:'Español'}, {code:'it', native:'Italiano'},
  {code:'ru', native:'Русский'}, {code:'zh', native:'中文'}, {code:'ja', native:'日本語'},
  {code:'tr', native:'Türkçe'}, {code:'pt', native:'Português'}
];
var DEFAULT_BOT = {
  welcome: {
    ar:'أهلاً بك في مصر جايد! سأساعدك أخطط رحلتك خطوة بخطوة. لنبدأ:',
    en:'Welcome to MasrGuide! I will help you plan your trip step by step. Let’s start:',
    fr:'Bienvenue sur MasrGuide ! Je vais vous aider à planifier votre voyage étape par étape. Commençons :',
    de:'Willkommen bei MasrGuide! Ich helfe dir, deine Reise Schritt für Schritt zu planen. Los geht’s:',
    es:'¡Bienvenido a MasrGuide! Te ayudaré a planificar tu viaje paso a paso. Empecemos:',
    it:'Benvenuto su MasrGuide! Ti aiuterò a pianificare il tuo viaggio passo dopo passo. Iniziamo:',
    ru:'Добро пожаловать в MasrGuide! Я помогу спланировать вашу поездку шаг за шагом. Начнём:',
    zh:'欢迎使用 MasrGuide！我会一步步帮你规划行程。开始吧：',
    ja:'MasrGuideへようこそ！ステップごとに旅行プランをお手伝いします。始めましょう：',
    tr:'MasrGuide’a hoş geldiniz! Gezinizi adım adım planlamanıza yardımcı olacağım. Başlayalım:',
    pt:'Bem-vindo ao MasrGuide! Vou ajudar você a planejar sua viagem passo a passo. Vamos começar:'
  },
  questions: {
    days: {ar:'كم عدد أيام رحلتك؟', en:'How many days is your trip?', fr:'Combien de jours dure votre voyage ?', de:'Wie viele Tage dauert deine Reise?', es:'¿Cuántos días dura tu viaje?', it:'Quanti giorni dura il tuo viaggio?', ru:'Сколько дней продлится ваша поездка?', zh:'你的行程一共几天？', ja:'旅行は何日間ですか？', tr:'Geziniz kaç gün sürecek?', pt:'Quantos dias dura a sua viagem?'},
    budget: {ar:'ما ميزانيتك اليومية للشخص؟', en:'What is your daily budget per person?', fr:'Quel est votre budget quotidien par personne ?', de:'Wie hoch ist dein Tagesbudget pro Person?', es:'¿Cuál es tu presupuesto diario por persona?', it:'Qual è il tuo budget giornaliero a persona?', ru:'Какой у вас дневной бюджет на человека?', zh:'每人每天的预算是多少？', ja:'1人あたりの1日の予算は？', tr:'Kişi başı günlük bütçeniz nedir?', pt:'Qual é o seu orçamento diário por pessoa?'},
    interests: {ar:'ما أنواع السياحة التي تهمك؟ (يمكنك اختيار أكثر من نوع)', en:'Which tourism types interest you? (you can choose more than one)', fr:'Quels types de tourisme vous intéressent ? (plusieurs choix possibles)', de:'Welche Tourismusarten interessieren dich? (Mehrfachauswahl möglich)', es:'¿Qué tipos de turismo te interesan? (puedes elegir más de uno)', it:'Quali tipi di turismo ti interessano? (puoi sceglierne più di uno)', ru:'Какие виды туризма вам интересны? (можно выбрать несколько)', zh:'你对哪些旅游类型感兴趣？（可多选）', ja:'興味のある観光タイプは？（複数選択可）', tr:'Hangi turizm türleri ilginizi çekiyor? (birden fazla seçebilirsiniz)', pt:'Quais tipos de turismo interessam a você? (pode escolher mais de um)'},
    city: {ar:'من أي مدينة ستبدأ رحلتك؟', en:'Which city will you start your trip from?', fr:'De quelle ville commencerez-vous votre voyage ?', de:'In welcher Stadt startest du deine Reise?', es:'¿Desde qué ciudad comenzarás tu viaje?', it:'Da quale città inizierai il tuo viaggio?', ru:'Из какого города вы начнёте поездку?', zh:'你将从哪个城市开始行程？', ja:'どの都市から旅行を始めますか？', tr:'Gezinize hangi şehirden başlayacaksınız?', pt:'De qual cidade você começará sua viagem?'},
    group: {ar:'من معك في الرحلة؟', en:'Who is travelling with you?', fr:'Qui voyage avec vous ?', de:'Wer reist mit dir?', es:'¿Quién viaja contigo?', it:'Chi viaggia con te?', ru:'Кто путешествует с вами?', zh:'谁和你一起旅行？', ja:'誰と旅行しますか？', tr:'Sizinle kim seyahat ediyor?', pt:'Quem viaja com você?'},
    language: {ar:'بأي لغة تفضل المتابعة؟', en:'Which language do you prefer?', fr:'Quelle langue préférez-vous ?', de:'Welche Sprache bevorzugst du?', es:'¿Qué idioma prefieres?', it:'Quale lingua preferisci?', ru:'Какой язык вы предпочитаете?', zh:'你更喜欢用哪种语言？', ja:'希望の言語は？', tr:'Hangi dili tercih edersiniz?', pt:'Qual idioma você prefere?'}
  },
  replies: {
    noResults: {ar:'لم أجد أماكن مطابقة لاختياراتك — جرّب توسيع الميزانية أو إضافة نوع سياحة آخر.', en:'I found no places matching your choices — try a bigger budget or another tourism type.', fr:'Aucun lieu ne correspond à vos choix — essayez un budget plus large ou un autre type de tourisme.', de:'Ich habe keine passenden Orte gefunden — versuche ein höheres Budget oder eine andere Tourismusart.', es:'No encontré lugares que coincidan con tus elecciones; prueba con un presupuesto mayor u otro tipo de turismo.', it:'Non ho trovato luoghi corrispondenti alle tue scelte: prova un budget più alto o un altro tipo di turismo.', ru:'Подходящих мест не найдено — попробуйте увеличить бюджет или выбрать другой вид туризма.', zh:'没有找到符合你选择的地方——请尝试提高预算或选择其他旅游类型。', ja:'条件に合う場所が見つかりませんでした。予算を上げるか、別の観光タイプをお試しください。', tr:'Seçimlerinize uyan yer bulunamadı — bütçeyi artırmayı veya başka bir turizm türü seçmeyi deneyin.', pt:'Não encontrei lugares correspondentes às suas escolhas — tente um orçamento maior ou outro tipo de turismo.'},
    done: {ar:'خطتك جاهزة! إليك برنامجك اليومي والتكلفة التقديرية وقائمة التجهيزات.', en:'Your plan is ready! Here is your daily itinerary, estimated cost and packing list.', fr:'Votre itinéraire est prêt ! Voici votre programme quotidien, le coût estimé et la liste de bagages.', de:'Dein Plan ist fertig! Hier sind dein Tagesprogramm, die geschätzten Kosten und die Packliste.', es:'¡Tu plan está listo! Aquí tienes tu itinerario diario, el costo estimado y la lista de equipaje.', it:'Il tuo piano è pronto! Ecco il tuo itinerario giornaliero, il costo stimato e la lista dei bagagli.', ru:'Ваш план готов! Вот программа по дням, примерная стоимость и список вещей.', zh:'你的计划已就绪！以下是每日行程、预估费用和打包清单。', ja:'プランが完成しました！日程、概算費用、持ち物リストはこちらです。', tr:'Planınız hazır! İşte günlük programınız, tahmini maliyet ve hazırlık listeniz.', pt:'Seu plano está pronto! Aqui está seu itinerário diário, o custo estimado e a lista de bagagem.'},
    askAgain: {ar:'هل تريد تعديل أي شيء في الخطة؟', en:'Would you like to change anything in the plan?', fr:'Voulez-vous modifier quelque chose dans le plan ?', de:'Möchtest du etwas am Plan ändern?', es:'¿Quieres cambiar algo del plan?', it:'Vuoi modificare qualcosa nel piano?', ru:'Хотите что-то изменить в плане?', zh:'想修改计划中的任何内容吗？', ja:'プランを変更しますか？', tr:'Planda bir şey değiştirmek ister misiniz?', pt:'Quer alterar algo no plano?'},
    tooExpensive: {ar:'التكلفة التقديرية أعلى من ميزانيتك — قلّلت عدد الأماكن المدفوعة واخترت بدائل مجانية.', en:'The estimated cost is above your budget — I reduced paid places and picked free alternatives.', fr:'Le coût estimé dépasse votre budget — j’ai réduit les lieux payants et choisi des alternatives gratuites.', de:'Die geschätzten Kosten liegen über deinem Budget — ich habe kostenpflichtige Orte reduziert und kostenlose Alternativen gewählt.', es:'El costo estimado supera tu presupuesto: reduje los lugares de pago y elegí alternativas gratuitas.', it:'Il costo stimato supera il tuo budget: ho ridotto i luoghi a pagamento e scelto alternative gratuite.', ru:'Примерная стоимость превышает бюджет — я сократил платные места и выбрал бесплатные альтернативы.', zh:'预估费用超出你的预算——我减少了付费景点并选择了免费替代方案。', ja:'概算費用が予算を超えています。有料スポットを減らし、無料の代替案を選びました。', tr:'Tahmini maliyet bütçenizi aşıyor — ücretli yerleri azalttım ve ücretsiz alternatifler seçtim.', pt:'O custo estimado está acima do seu orçamento — reduzi os lugares pagos e escolhi alternativas gratuitas.'}
  },
  rules: {
    interestWeights: {religious:1, cultural:1, entertainment:1, therapeutic:1, sports:1, safari:1},
    budgetCaps: {economical:500, medium:2000, luxury:10000},
    placesPerDay: 3,
    pace: {solo:'fast', couple:'medium', family:'slow', friends:'medium'}
  },
  packing: {
    religious: {ar:['ملابس محتشمة','غطاء رأس للزيارة','حذاء مريح للمشي','زجاجة ماء','كاميرا'], en:['Modest clothing','Head covering for visits','Comfortable walking shoes','Water bottle','Camera']},
    cultural: {ar:['حذاء مريح','كاميرا','دليل سياحي أو تطبيق','قبعة شمس','زجاجة ماء'], en:['Comfortable shoes','Camera','Guidebook or app','Sun hat','Water bottle']},
    entertainment: {ar:['ملابس مريحة','نظارة شمس','واقي شمس','كاميرا','نقود للتذاكر'], en:['Comfortable clothes','Sunglasses','Sunscreen','Camera','Cash for tickets']},
    therapeutic: {ar:['ملابس سباحة','منشفة','واقي شمس','ملابس قطنية خفيفة','زجاجة ماء'], en:['Swimwear','Towel','Sunscreen','Light cotton clothes','Water bottle']},
    sports: {ar:['ملابس رياضية','حذاء رياضي','زجاجة ماء','واقي شمس','حقيبة صغيرة'], en:['Sports clothes','Sports shoes','Water bottle','Sunscreen','Small backpack']},
    safari: {ar:['حذاء صحراوي','قبعة شمس','واقي شمس','زجاجة ماء','بطارية احتياطية','جاكيت خفيف لليل'], en:['Desert boots','Sun hat','Sunscreen','Water bottle','Power bank','Light jacket for the night']}
  }
};
var DEFAULT_PACKING = {ar:['حذاء مريح','كاميرا','زجاجة ماء','واقي شمس'], en:['Comfortable shoes','Camera','Water bottle','Sunscreen']};
function getBotConfig(){
  var stored = (D.settings && D.settings.bot) || {};
  var cfg = JSON.parse(JSON.stringify(DEFAULT_BOT));
  ['welcome','questions','replies'].forEach(function(sec){
    if(stored[sec]) Object.keys(stored[sec]).forEach(function(k){
      cfg[sec][k] = Object.assign({}, cfg[sec][k] || {}, stored[sec][k]);
    });
  });
  if(stored.rules){
    cfg.rules.interestWeights = Object.assign({}, cfg.rules.interestWeights, stored.rules.interestWeights || {});
    cfg.rules.budgetCaps = Object.assign({}, cfg.rules.budgetCaps, stored.rules.budgetCaps || {});
    if(stored.rules.placesPerDay != null) cfg.rules.placesPerDay = stored.rules.placesPerDay;
    cfg.rules.pace = Object.assign({}, cfg.rules.pace, stored.rules.pace || {});
  }
  if(stored.packing){
    Object.keys(stored.packing).forEach(function(cat){
      cfg.packing[cat] = Object.assign({}, cfg.packing[cat] || {}, stored.packing[cat]);
    });
  }
  // any category without a packing list gets the editable default
  D.categories.forEach(function(c){
    if(!cfg.packing[c.id]) cfg.packing[c.id] = JSON.parse(JSON.stringify(DEFAULT_PACKING));
  });
  return cfg;
}
function renderBot(){
  var el = $('#sec-bot');
  var cfg = getBotConfig();
  var lang = S.botLang || 'ar';
  var packLang = S.botPackLang || 'ar';
  var cats = D.categories.length ? D.categories : [{id:'religious'},{id:'cultural'},{id:'entertainment'},{id:'therapeutic'},{id:'sports'},{id:'safari'}];
  var langTabs = BOT_LANGS.map(function(l){
    return '<button class="btn small '+(lang===l.code?'primary':'')+'" data-bot-lang="'+l.code+'">'+esc(l.native)+'</button>';
  }).join(' ');
  var packLangTabs = BOT_LANGS.map(function(l){
    return '<button class="btn small '+(packLang===l.code?'primary':'')+'" data-bot-pack-lang="'+l.code+'">'+esc(l.native)+'</button>';
  }).join(' ');
  function qRow(key, label){
    var v = (cfg.questions[key]||{})[lang] || '';
    return '<div class="full"><label>'+esc(label)+'</label><input data-bot-q="'+key+'" value="'+escAttr(v)+'"></div>';
  }
  function rRow(key, label){
    var v = (cfg.replies[key]||{})[lang] || '';
    return '<div class="full"><label>'+esc(label)+'</label><textarea data-bot-r="'+key+'">'+esc(v)+'</textarea></div>';
  }
  var paceOpts = ['slow','medium','fast'].map(function(p){
    return {v:p, l: p === 'slow' ? T('paceSlow') : p === 'fast' ? T('paceFast') : T('paceMedium')};
  });
  function paceSel(group){
    return '<div><label>'+esc(T('pace'+group.charAt(0).toUpperCase()+group.slice(1)))+'</label><select data-bot-pace="'+group+'">' +
      paceOpts.map(function(o){ return '<option value="'+o.v+'"'+(cfg.rules.pace[group]===o.v?' selected':'')+'>'+esc(o.l)+'</option>'; }).join('') + '</select></div>';
  }
  el.innerHTML =
    '<div class="card"><h3>'+esc(T('botConfig'))+'</h3><p class="muted small">'+esc(T('botNote'))+'</p></div>' +
    '<div class="card"><h3>'+esc(T('botWelcome'))+' / '+esc(T('botQuestions'))+' / '+esc(T('botReplies'))+'</h3>' +
    '<div class="row">'+langTabs+'</div>' +
    '<div class="form-grid" style="margin-top:10px">' +
    '<div class="full"><label>'+esc(T('botWelcome'))+' ('+esc(lang)+')</label><textarea id="bot-welcome">'+esc(cfg.welcome[lang]||'')+'</textarea></div>' +
    qRow('days', T('qDays')) + qRow('budget', T('qBudget')) + qRow('interests', T('qInterests')) +
    qRow('city', T('qCity')) + qRow('group', T('qGroup')) + qRow('language', T('qLanguage')) +
    rRow('noResults', T('replyNoResults')) + rRow('done', T('replyDone')) +
    rRow('askAgain', T('replyAskAgain')) + rRow('tooExpensive', T('replyTooExpensive')) +
    '</div></div>' +
    '<div class="card"><h3>'+esc(T('botRules'))+'</h3>' +
    '<h4>'+esc(T('interestWeights'))+'</h4><div class="form-grid">' +
    cats.map(function(c){
      return '<div><label>'+esc(L(c.name)||c.id)+'</label><input type="number" step="0.1" min="0" data-bot-weight="'+escAttr(c.id)+'" value="'+escAttr(cfg.rules.interestWeights[c.id]==null?1:cfg.rules.interestWeights[c.id])+'"></div>';
    }).join('') + '</div>' +
    '<h4>'+esc(T('budgetLimits'))+'</h4><div class="form-grid">' +
    '<div><label>'+esc(T('budgetEconomical'))+'</label><input type="number" min="0" data-bot-cap="economical" value="'+escAttr(cfg.rules.budgetCaps.economical)+'"></div>' +
    '<div><label>'+esc(T('budgetMedium'))+'</label><input type="number" min="0" data-bot-cap="medium" value="'+escAttr(cfg.rules.budgetCaps.medium)+'"></div>' +
    '<div><label>'+esc(T('budgetLuxury'))+'</label><input type="number" min="0" data-bot-cap="luxury" value="'+escAttr(cfg.rules.budgetCaps.luxury)+'"></div>' +
    '<div><label>'+esc(T('placesPerDay'))+'</label><input type="number" min="1" max="10" data-bot-ppd value="'+escAttr(cfg.rules.placesPerDay)+'"></div>' +
    '</div><h4>'+esc(T('pace'))+'</h4><div class="form-grid">' +
    paceSel('solo') + paceSel('couple') + paceSel('family') + paceSel('friends') +
    '</div></div>' +
    '<div class="card"><h3>'+esc(T('packingLists'))+'</h3><p class="muted small">'+esc(T('packingNote'))+'</p>' +
    '<div class="row">'+packLangTabs+'</div>' +
    cats.map(function(c){
      var items = ((cfg.packing[c.id]||{})[packLang] || []);
      return '<div style="margin-top:12px"><label>'+esc(L(c.name)||c.id)+' ('+esc(packLang)+')</label>' +
        '<textarea data-bot-pack="'+escAttr(c.id)+'" rows="3">'+esc(items.join('\n'))+'</textarea></div>';
    }).join('') + '</div>' +
    '<div class="row"><button class="btn primary" id="btn-bot-save" '+(canEdit()?'':'disabled')+'>'+esc(T('save'))+'</button></div>' +
    '<details class="card"><summary>'+esc(T('effectiveConfig'))+'</summary><pre id="bot-preview" dir="ltr" style="white-space:pre-wrap;word-break:break-word">'+esc(JSON.stringify(cfg, null, 1))+'</pre></details>';
  el.querySelectorAll('[data-bot-lang]').forEach(function(b){
    b.onclick = function(){ S.botLang = b.getAttribute('data-bot-lang'); renderBot(); };
  });
  el.querySelectorAll('[data-bot-pack-lang]').forEach(function(b){
    b.onclick = function(){ S.botPackLang = b.getAttribute('data-bot-pack-lang'); renderBot(); };
  });
  $('#btn-bot-save').onclick = function(){
    var next = JSON.parse(JSON.stringify(cfg));
    next.welcome[lang] = $('#bot-welcome').value;
    el.querySelectorAll('[data-bot-q]').forEach(function(inp){
      var k = inp.getAttribute('data-bot-q');
      next.questions[k] = next.questions[k] || {};
      next.questions[k][lang] = inp.value;
    });
    el.querySelectorAll('[data-bot-r]').forEach(function(inp){
      var k = inp.getAttribute('data-bot-r');
      next.replies[k] = next.replies[k] || {};
      next.replies[k][lang] = inp.value;
    });
    el.querySelectorAll('[data-bot-weight]').forEach(function(inp){
      next.rules.interestWeights[inp.getAttribute('data-bot-weight')] = Number(inp.value) || 0;
    });
    el.querySelectorAll('[data-bot-cap]').forEach(function(inp){
      next.rules.budgetCaps[inp.getAttribute('data-bot-cap')] = Number(inp.value) || 0;
    });
    var ppd = el.querySelector('[data-bot-ppd]');
    if(ppd) next.rules.placesPerDay = Math.max(1, Number(ppd.value) || 3);
    el.querySelectorAll('[data-bot-pace]').forEach(function(sel){
      next.rules.pace[sel.getAttribute('data-bot-pace')] = sel.value;
    });
    el.querySelectorAll('[data-bot-pack]').forEach(function(ta){
      var cat = ta.getAttribute('data-bot-pack');
      next.packing[cat] = next.packing[cat] || {};
      next.packing[cat][packLang] = ta.value.split('\n').map(function(s){ return s.trim(); }).filter(Boolean);
    });
    writeDoc('settings', 'bot', next, 'update').then(function(){
      D.settings.bot = next;
      toast(T('saved')); renderBot();
    }).catch(function(){});
  };
}

/* ---------- audit log ---------- */
function renderAudit(){
  var el = $('#sec-audit');
  var list = (D.audit||[]).filter(function(a){
    if(S.auditFilter === 'all') return true;
    return a.action === S.auditFilter;
  }).slice(0, 200);
  var acts = [];
  (D.audit||[]).forEach(function(a){ if(a.action && acts.indexOf(a.action) < 0) acts.push(a.action); });
  el.innerHTML = '<div class="card"><h3>'+esc(T('navAudit'))+' ('+(D.audit||[]).length+')</h3>' +
    '<div class="row"><select id="af" style="width:200px"><option value="all">'+esc(T('all'))+'</option>' +
    acts.map(function(a){ return '<option'+(S.auditFilter===a?' selected':'')+'>'+esc(a)+'</option>'; }).join('') + '</select></div>' +
    (list.length ? '<div class="table-wrap"><table><tr><th>'+esc(T('date'))+'</th><th>'+esc(T('by'))+'</th><th>'+esc(T('action'))+'</th><th>'+esc(T('target'))+'</th><th>'+esc(T('actions'))+'</th></tr>' +
    list.map(function(a, i){
      return '<tr><td>'+esc((a.at||'').slice(0,16).replace('T',' '))+'</td><td>'+esc(a.byEmail||a.by||'')+'</td><td>'+esc(a.action||'')+'</td><td dir="ltr">'+esc(a.target||'')+'</td>' +
        '<td><button class="btn small" data-audit-undo="'+i+'" '+(canEdit()?'':'disabled')+'>'+esc(T('undo'))+'</button></td></tr>';
    }).join('') + '</table></div>' : '<p class="muted">'+esc(T('noData'))+'</p>') + '</div>';
  $('#af').onchange = function(e){ S.auditFilter = e.target.value; renderAudit(); };
  el.querySelectorAll('[data-audit-undo]').forEach(function(b){
    b.onclick = function(){
      var entry = list[Number(b.getAttribute('data-audit-undo'))];
      if(entry) undoAudit(entry);
    };
  });
}

/* ---------- seed ---------- */
function renderSeed(){
  var el = $('#sec-seed');
  var seed = window.MG_SEED;
  el.innerHTML = '<div class="card"><h3>'+esc(T('seedTitle'))+'</h3><p class="muted">'+esc(T('seedDesc'))+'</p>' +
    (seed ?
      '<div class="kv"><b>'+esc(T('inSeed'))+'</b><span>'+seed.places.length+' places • '+seed.services.length+' services • '+seed.categories.length+' categories • '+Object.keys(seed.translations||{}).length+' languages</span>' +
      '<b>'+esc(T('inFirestore'))+'</b><span>'+D.places.length+' places • '+D.services.length+' services • '+D.categories.length+' categories</span></div>' +
      '<div class="row" style="margin-top:12px"><button class="btn primary" id="btn-seed-run" '+(canEdit()?'':'disabled')+'>'+esc(T('seedRun'))+'</button></div>' +
      '<div id="seed-progress" class="tiny muted" style="margin-top:8px"></div>'
    : '<p class="msg">'+esc(T('seedEmpty'))+'</p>') + '</div>';
  var btn = $('#btn-seed-run');
  if(btn) btn.onclick = function(){ seedImport(); };
}
function seedImport(){
  var seed = window.MG_SEED;
  if(!seed){ toast(T('seedEmpty')); return Promise.resolve(); }
  if(FB.ready && D.places.length){
    if(!window.confirm(T('seedTitle') + ' — ' + D.places.length + ' places already exist. Overwrite?')) return Promise.resolve();
  }
  var prog = $('#seed-progress');
  function setProg(t){ if(prog) prog.textContent = t; }
  if(!FB.ready){
    D.places = seed.places.map(function(p){ return JSON.parse(JSON.stringify(p)); });
    D.services = seed.services.map(function(p){ return JSON.parse(JSON.stringify(p)); });
    D.categories = seed.categories.map(function(p){ return JSON.parse(JSON.stringify(p)); });
    D.translations = seed.translations || {};
    D.languages = seed.languages || [];
    D.settings = seed.settings || {};
    setProg(T('seedDone') + ' (local)');
    toast(T('seedDone'));
    renderSeed();
    return Promise.resolve();
  }
  setProg('…');
  var chain = Promise.resolve();
  function batchWrite(coll, docs){
    var chunks = [];
    for(var i=0;i<docs.length;i+=400) chunks.push(docs.slice(i, i+400));
    chunks.forEach(function(ch){
      chain = chain.then(function(){
        var b = FB.mod.writeBatch(FB.db);
        ch.forEach(function(d){ b.set(FB.mod.doc(FB.db, coll, d.id), d.data); });
        return b.commit();
      });
    });
  }
  batchWrite(COLLS.places, seed.places.map(function(p){ var c = Object.assign({}, p); var id = c.id; delete c.id; return {id:id, data:c}; }));
  batchWrite(COLLS.services, seed.services.map(function(p){ var c = Object.assign({}, p); var id = c.id; delete c.id; return {id:id, data:c}; }));
  batchWrite(COLLS.categories, seed.categories.map(function(p){ var c = Object.assign({}, p); var id = c.id; delete c.id; return {id:id, data:c}; }));
  Object.keys(seed.translations||{}).forEach(function(code){
    chain = chain.then(function(){ return FB.mod.setDoc(FB.mod.doc(FB.db, COLLS.translations, code), seed.translations[code]); });
  });
  Object.keys(seed.settings||{}).forEach(function(k){
    chain = chain.then(function(){ return FB.mod.setDoc(FB.mod.doc(FB.db, COLLS.settings, k), seed.settings[k]); });
  });
  chain = chain.then(function(){
    return FB.mod.setDoc(FB.mod.doc(FB.db, COLLS.settings, 'languages'), {languages: seed.languages || []});
  });
  return chain.then(function(){
    return writeAudit('seed', 'mg_*', null, {places: seed.places.length, at: new Date().toISOString()});
  }).then(function(){ return loadAll(); }).then(function(){
    setProg(T('seedDone')); toast(T('seedDone')); renderSeed();
  }).catch(function(e){ setProg('Error: ' + (e && e.message)); });
}

/* ---------- boot ---------- */
function bindShell(){
  $$('#nav button').forEach(function(b){
    b.addEventListener('click', function(){ showSection(b.getAttribute('data-sec')); });
  });
  $('#btn-menu').addEventListener('click', function(){ $('#sidebar').classList.add('open'); });
  $('#btn-menu-close').addEventListener('click', function(){ $('#sidebar').classList.remove('open'); });
  $('#btn-lang-toggle').addEventListener('click', function(){
    uiLang = uiLang === 'ar' ? 'en' : 'ar';
    applyI18n(); renderSection(S.sec);
  });
}
function boot(){
  applyI18n();
  bindShell();
  bindAuth();
  if(window.MGADMIN_TEST_SEED){
    S.testMode = true;
    S.user = {uid:'test', email:'test@local'};
    S.role = 'owner'; S.isOwner = true; S.isAdmin = true;
    loadAll().then(function(){ enterApp(); });
    return;
  }
  initFirebase().then(function(ok){
    if(!ok){ return; } // login view stays; login attempts report fbUnavailable
    FB.mod.onAuthStateChanged(FB.auth, function(user){
      if(!user) return;
      checkAdmin(user).then(function(res){
        if(!res){ FB.mod.signOut(FB.auth); return; }
        S.user = user; S.role = res.role; S.isOwner = !!res.isOwner; S.isAdmin = true;
        ensureOwnerAdminDoc(user).then(function(){ return loadAll(); }).then(enterApp);
      });
    });
  });
}
document.addEventListener('DOMContentLoaded', boot);
if(document.readyState !== 'loading') boot();
window.MGADMIN = { get state(){ return S; }, get data(){ return D; }, T:T, showSection:showSection, loadAll:loadAll, writeDoc:writeDoc, deleteDoc:deleteDoc, undoAudit:undoAudit, validatePlaceRow:validatePlaceRow, rowToPlace:rowToPlace, trCompletion:trCompletion, seedImport:seedImport };
})();
