/* MasrGuide Admin — single-page admin app
   Auth: Firebase Auth (email + password) only. NO password is stored here.
   Update 2 port (2026-11-29, from update2-admin-preview/ 2c075ab9 — written
   as a port, NOT a copy): Accounts (mg_users) block/allow/delete on
   Firestore, saved-trips list (days/stops, list only), real Firestore
   counts on the dashboard/reports. The live gate, checkAdmin and session
   resume were already the real thing — email+password + forgot-password,
   owner by email/UID or mg_admins doc, onAuthStateChanged resume — so
   those were NOT changed and NO Google sign-in was added (owner decision
   2026-11-29: the admin gate is email+password only).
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
  bookings:'mg_bookings', requests:'mg_requests', trips:'mg_trips', users:'mg_users', admins:'mg_admins',
  adStats:'mg_ad_stats', audit:'mg_audit', settings:'mg_settings', translations:'mg_translations',
  orders:'mg_orders',
  devices:'mg_devices', accessCodes:'mg_access_codes', accessSessions:'mg_access_sessions',
  codeUses:'mg_code_uses', invites:'mg_invites', pages:'mg_pages', pageVersions:'mg_page_versions',
  nearbyServices:'mg_nearby_services' };
var OWNER_UID = 'rKUGHi6NZpRoKDBTPqeZamu8uWF2';
// Permission modules (each with view/edit/delete). 'reports' is view-only.
// 'photos' governs changing the photos array on places (rules-enforced).
var PERM_MODULES = ['places','services','categories','ads','sponsored','photos','translations','ratings','reports','users','settings','pages','requests'];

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
  navNearbyServices:{ar:'خدمات قريبة',en:'Nearby services'},
  delete:{ar:'حذف',en:'Delete'},
  service:{ar:'خدمة',en:'Service'},
  choosePlace:{ar:'اختر مكاناً',en:'Choose a place'},
  navAds:{ar:'الإعلانات',en:'Ads'}, navSponsored:{ar:'الرعاية',en:'Sponsored'},
  navPayment:{ar:'وضع الدفع',en:'Payment mode'}, navLanguages:{ar:'اللغات والترجمات',en:'Languages & Translations'},
  navHomepage:{ar:'الصفحة الرئيسية',en:'Homepage'}, navSettings:{ar:'الإعدادات',en:'Settings'},
  navUsers:{ar:'المستخدمون والصلاحيات',en:'Users & Permissions'}, navRatings:{ar:'التقييمات',en:'Ratings'},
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
  outingsTitle:{ar:'إعدادات الخروجات (النهارده + مع صحابي)',en:'Outing flows settings (Today + With friends)'},
  outingsNote:{ar:'الخروجتان تقرآن إعداداتهما من نفس المستند (mg_settings/bot)، حقل outings — النصوص والأوزان هنا، والخيارات للعرض فقط.',en:'Both outing flows read their settings from this same document (mg_settings/bot), field `outings` — texts and weights here, options shown read-only.'},
  outingToday:{ar:'عايز أخرج النهارده',en:'Going out today'},
  outingFriends:{ar:'عايز أخرج مع صحابي',en:'Going out with friends'},
  outingTexts:{ar:'النصوص',en:'Texts'},
  outingWeights:{ar:'الأوزان (نقاط الترشيح)',en:'Weights (scoring points)'},
  outingOptions:{ar:'الخيارات',en:'Options'},
  outingCustom:{ar:'مخصّص',en:'Custom'},
  outingDefault:{ar:'الافتراضي',en:'Default'},
  outingOptionsNote:{ar:'تغيير قوائم الخيارات يحتاج تحديث كود: تحويل عدد المجموعة مكتوب داخل كود الموقع العام (todaySet و friendsSet)، وتسميات الخيارات مفاتيح ترجمة مرتبطة بالقيم. لذلك تظهر هنا للعرض فقط.',en:'Changing the option lists needs a code update: the group-count mapping is hardcoded in the public site code (todaySet and friendsSet), and the option labels are i18n keys tied to the values. They are shown here read-only.'},
  outWgovBonus:{ar:'مكافأة تطابق المحافظة',en:'Governorate-match bonus'},
  outWinterestBonus:{ar:'مكافأة تطابق نوع الخروجة',en:'Outing-type match bonus'},
  outWfeatured:{ar:'مكافأة الأماكن المميزة',en:'Featured places bonus'},
  outWpriceKnown:{ar:'مكافأة وجود سعر معروف',en:'Known price bonus'},
  outWpriceFits:{ar:'مكافأة ملاءمة السعر للميزانية',en:'Price-fits-budget bonus'},
  outWdurationFits:{ar:'مكافأة ملاءمة المدة للوقت المتاح',en:'Duration-fits-time bonus'},
  outMinGov:{ar:'أقل عدد مرشحين قبل توسيع المحافظة',en:'Minimum candidates before widening the governorate'},
  outTBannerTitle:{ar:'عنوان البانر',en:'Banner title'},
  outTBannerSub:{ar:'العنوان الفرعي للبانر',en:'Banner subtitle'},
  outTBannerCta:{ar:'زر البدء',en:'Start button'},
  outTQPeople:{ar:'سؤال: خارج مع كام واحد؟',en:'Question: how many people?'},
  outTQGroup:{ar:'سؤال: خارجين كام واحد؟',en:'Question: how many friends?'},
  outTQBudget:{ar:'سؤال: الميزانية',en:'Question: budget'},
  outTQInterests:{ar:'سؤال: أنواع الخروجات',en:'Question: outing types'},
  outTQGov:{ar:'سؤال: فين؟',en:'Question: where?'},
  outTQTime:{ar:'سؤال: الوقت المتاح',en:'Question: available time'},
  outTResults:{ar:'عنوان النتائج',en:'Results title'},
  save:{ar:'حفظ',en:'Save'}, cancel:{ar:'إلغاء',en:'Cancel'}, edit:{ar:'تعديل',en:'Edit'},
  copy:{ar:'نسخ',en:'Copy'},
  desc:{ar:'الوصف',en:'Description'}, subtitle:{ar:'العنوان الفرعي',en:'Subtitle'},
  photoCredits:{ar:'حقوق الصور',en:'Photo credits'},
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
  phone:{ar:'رقم التليفون',en:'Phone number'},
  phoneSource:{ar:'مصدر الرقم',en:'Phone source'},
  phoneVerified:{ar:'الرقم متحقق',en:'Phone verified'},
  phoneNote:{ar:'ملاحظة الرقم',en:'Phone note'},
  servicesTemplateCsv:{ar:'قالب الخدمات CSV',en:'Services CSV template'},
  coordsVerified:{ar:'حالة التحقق من الموقع',en:'Location verification'},
  mapsLink:{ar:'رابط الخرائط (اختياري — يغلب على الرابط التلقائي)',en:'Maps link (optional — overrides the auto link)'},
  address:{ar:'العنوان',en:'Address'},
  coordsSource:{ar:'مصدر الإحداثيات',en:'Coordinates source'},
  verified:{ar:'متحقق',en:'Verified'},
  approximate:{ar:'تقريبي',en:'Approximate'},
  noCoords:{ar:'بدون',en:'None'},
  errBadCoordsVerified:{ar:'حالة تحقق غير صحيحة (verified / approximate / none)',en:'Invalid verification status (verified / approximate / none)'},
  exportServicesCsv:{ar:'تصدير الخدمات CSV',en:'Export services CSV'},
  source:{ar:'المصدر',en:'Source'}, photoQuery:{ar:'عبارة البحث عن الصورة',en:'Photo search phrase'},
  featured:{ar:'مكان مميز / مدفوع ⭐',en:'Featured / paid ⭐'},
navRequests:{ar:'طلبات الحجز',en:'Booking requests'},
  help_requests:{ar:'طلبات الحجز من الزوار: أكّد أو ارفض، وصدّر القائمة. إعدادات الحجز (التفعيل والحد اليومي والنصوص) في الأعلى.',en:'Visitor booking requests: confirm or reject, and export the list. Booking settings (enable, daily cap, texts) are at the top.'},
  reqNew:{ar:'جديد',en:'New'},
  reqConfirmed:{ar:'مؤكد',en:'Confirmed'},
  reqRejected:{ar:'مرفوض',en:'Rejected'},
  reqStatus:{ar:'الحالة',en:'Status'},
  reqTarget:{ar:'الحجز لـ',en:'Booking for'},
  reqName:{ar:'اسم الزائر',en:'Visitor name'},
  reqDate:{ar:'تاريخ الحجز',en:'Booking date'},
  reqPhone:{ar:'التليفون',en:'Phone'},
  reqCreated:{ar:'أُرسل في',en:'Received at'},
  reqConfirm:{ar:'تأكيد',en:'Confirm'},
  reqReject:{ar:'رفض',en:'Reject'},
  reqSettings:{ar:'إعدادات الحجز',en:'Booking settings'},
  reqEnabled:{ar:'تفعيل الحجز من الموقع العام',en:'Enable booking on the public site'},
  reqEnabledNote:{ar:'الحجز متوقف افتراضياً. فعّله من هنا فقط بعد نشر قواعد mg_requests — بدونه يرفض Firebase الطلبات.',en:'Booking is OFF by default. Enable it here only after the mg_requests rules are published — without them Firebase rejects requests.'},
  reqDailyCap:{ar:'الحد اليومي للطلبات (لكل جهاز)',en:'Daily request limit (per device)'},
  reqLimitNote:{ar:'حدّ تقريبي: يُحفظ عدّاد لكل جهاز في Firestore وتفحصه القواعد، لكن بلا خادم خلفي يمكن لجهاز متعمّد تجاوزه (مسح البيانات أو تغيير المعرّف). لا تعتمد عليه وحده ضد إساءة متعمّدة.',en:'Best-effort limit: a per-device counter is stored in Firestore and checked by the rules, but with no backend a determined device can bypass it (clearing data or changing its id). Do not rely on it alone against deliberate abuse.'},
  reqTexts:{ar:'نصوص نموذج الحجز (عربي / English)',en:'Booking form texts (Arabic / English)'},
  reqExportCsv:{ar:'تصدير الطلبات CSV',en:'Export requests CSV'},
  reqExportJson:{ar:'تصدير الطلبات JSON',en:'Export requests JSON'},
  listingLevel:{ar:'مستوى الإدراج',en:'Listing level'},
  listingFree:{ar:'مجاني',en:'Free'},
  listingPaid:{ar:'مدفوع',en:'Paid'},
  listingPrice:{ar:'سعر الإدراج (ج.م)',en:'Listing price (EGP)'},
  listingStartDate:{ar:'تاريخ بداية الإدراج',en:'Listing start date'},
  errBadType:{ar:'نوع خدمة غير صحيح',en:'Invalid service type'},
  errBadListingLevel:{ar:'مستوى إدراج غير صحيح (free / paid)',en:'Invalid listing level (free / paid)'},
  errBadListingPrice:{ar:'سعر إدراج غير صحيح',en:'Invalid listing price'},
  errBadDate:{ar:'تاريخ غير صحيح (YYYY-MM-DD)',en:'Invalid date (YYYY-MM-DD)'},
  errBadPhoneVerified:{ar:'قيمة phoneVerified غير صحيحة (true / false)',en:'Invalid phoneVerified value (true / false)'},
  svcImportTitle:{ar:'استيراد خدمات (CSV / JSON / Excel)',en:'Import services (CSV / JSON / Excel)'},
  svcTemplateCsv:{ar:'قالب خدمات CSV',en:'Services CSV template'},
  svcTemplateJson:{ar:'قالب خدمات JSON',en:'Services JSON template'},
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
  loginErrTooMany:{ar:'محاولات كتير من هذا الجهاز — استنى دقيقة وحاول تاني.',en:'Too many attempts from this device — wait a minute and try again.'},
  loginErrNetwork:{ar:'مشكلة اتصال — تحقق من الإنترنت (الشبكة ممكن تكون بتحجب googleapis).',en:'Connection problem — check your internet (the network may be blocking googleapis).'},
  loginErrDisabled:{ar:'هذا الحساب متعطّل — تواصل مع المالك.',en:'This account is disabled — contact the owner.'},
  loginErrOpNotAllowed:{ar:'تسجيل الدخول بالإيميل وكلمة المرور غير مفعّل في المشروع.',en:'Email/password sign-in is not enabled in the project.'},
  loginErrInvalidEmail:{ar:'صيغة البريد الإلكتروني غير صحيحة.',en:'The email address format is invalid.'},
  loginErrUnknown:{ar:'تعذّر تسجيل الدخول.',en:'Could not sign in.'},
  loginSigningIn:{ar:'جارٍ تسجيل الدخول…',en:'Signing in…'},
  loginErrTimeout:{ar:'تعذّر الوصول لخدمة تسجيل الدخول من شبكتك، جرّب شبكة تانية أو متصفح تاني',en:'Could not reach the sign-in service from your network — try another network or browser'},
  loginStepOwner:{ar:'التحقق من حساب المالك',en:'Verifying the owner account'},
  loginStepDevice:{ar:'تسجيل الجهاز',en:'Registering the device'},
  loginStepData:{ar:'تحميل البيانات',en:'Loading the data'},
  loginStepAudit:{ar:'تسجيل الدخول في السجل',en:'Recording the sign-in'},
  loginStepOpen:{ar:'فتح لوحة الإدارة',en:'Opening the admin panel'},
  dbOffline:{ar:'تعذّر الاتصال بقاعدة البيانات',en:'Could not reach the database'},
  dbOfflineRetry:{ar:'اضغط لإعادة المحاولة',en:'Tap to retry'},
  loginErrPermDenied:{ar:'دخلت بنجاح، لكن تحميل بيانات الإدارة رُفض: قواعد Firestore لسه ما اتنشرتش. انشر قواعد MasrGuide من Firebase Console ثم حاول تاني.',en:'Signed in, but loading the admin data was denied: the Firestore rules are not published yet. Publish the MasrGuide rules from the Firebase Console, then try again.'},
  loginErrUnavailable:{ar:'دخلت بنجاح، لكن خدمة Firestore غير متاحة حالياً — حاول تاني بعد شوية.',en:'Signed in, but Firestore is unavailable right now — try again in a bit.'},
  loginErrPostLogin:{ar:'دخلت بنجاح، لكن إكمال دخول الإدارة فشل.',en:'Signed in, but completing the admin sign-in failed.'},
  connChecking:{ar:'جارٍ الاتصال بـ Firebase…',en:'Connecting to Firebase…'},
  connOnline:{ar:'متصل ✓',en:'Connected ✓'},
  connOffline:{ar:'غير متصل — تعذّر تحميل Firebase (تحقق من الشبكة أو من حجب googleapis).',en:'Offline — could not load Firebase (check the network or whether googleapis is blocked).'},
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
  pharmacy:{ar:'صيدلية',en:'Pharmacy'}, hotel:{ar:'فندق',en:'Hotel'}, hospital:{ar:'مستشفى',en:'Hospital'}, governorate:{ar:'المحافظة',en:'Governorate'}, dist:{ar:'المسافة',en:'Distance'},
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
  paymentMode:{ar:'وضع الدفع',en:'Payment mode'}, payModeSummary:{ar:'وضع الدفع (ملخص)',en:'Payment mode (summary)'}, free:{ar:'مجاني',en:'Free'}, paid:{ar:'مدفوع',en:'Paid'},
  paywallNote:{ar:'لا توجد بوابة دفع مربوطة ولا أي أموال فعلية. هذا مفتاح وهيكل جاهز فقط؛ أي ربط دفع حقيقي يحتاج موافقة المالك.',en:'No payment provider is connected and no real money is involved. This is a switch and ready structure only; any real payment integration needs the owner’s approval.'},
  paidEffectsTitle:{ar:'ماذا يغيّر الوضع المدفوع؟',en:'What does paid mode change?'},
  paidEffectsIntro:{ar:'عندما يكون وضع الدفع «مدفوعاً»، يتغيّر الموقع العام كالتالي:',en:'When payment mode is "paid", the public site changes as follows:'},
  paidEffBadge:{ar:'شارة «مميز» على بطاقات الأماكن تصبح «مدفوع».',en:'The "featured" badge on place cards becomes "paid".'},
  paidEffPaywall:{ar:'يظهر قسم «خطط الاشتراك» في الصفحة الرئيسية — فقط إذا كان قسم paywall مضمّناً في أقسام الصفحة الرئيسية وكانت هناك خطة مفعّلة لها سعر.',en:'A "Subscription plans" block appears on the public home page — only if the paywall section is included in the homepage sections and there is an active plan with a price.'},
  paidEffCheckout:{ar:'صفحة الدفع تعمل فقط في الوضع المدفوع، وفقط لطرق الدفع المفعّلة هنا (InstaPay / نقدي). إذا لم تفعّل أي طريقة، تظهر صفحة الدفع «معطّلة».',en:'Checkout works only in paid mode, and only for the payment methods enabled here (InstaPay / cash). If no method is enabled, checkout shows as "disabled".'},
  paidFreeNote:{ar:'الوضع الحالي مجاني — لا يظهر أي أثر من آثار الوضع المدفوع للزوار.',en:'Current mode is free — none of the paid-mode effects are visible to visitors.'},
  paidWarnNoPlan:{ar:'⚠️ الوضع مدفوع لكن لا توجد خطة مفعّلة لها سعر — قسم خطط الاشتراك سيظهر فارغاً للزوار.',en:'⚠️ Paid mode is on but there is no active plan with a price — the plans block will appear empty to visitors.'},
  paidWarnNoMethod:{ar:'⚠️ الوضع مدفوع لكن لا توجد طريقة دفع مفعّلة — صفحة الدفع ستظهر «معطّلة» ولن يستطيع أي زائر إتمام الدفع.',en:'⚠️ Paid mode is on but no payment method is enabled — checkout will show as "disabled" and no visitor can complete a payment.'},
  paidWarnNoPaywallSec:{ar:'⚠️ قسم خطط الاشتراك (paywall) غير مضمّن في أقسام الصفحة الرئيسية — لن يظهر قسم الخطط للزوار حتى لو كان الوضع مدفوعاً.',en:'⚠️ The plans (paywall) section is not included in the homepage sections — the plans block will not appear to visitors even in paid mode.'},
  paidAddPaywallSec:{ar:'➕ أضف قسم خطط الاشتراك إلى الصفحة الرئيسية',en:'Add the plans section to the home page'},
  paidWarnNoPrice:{ar:'⚠️ خطة بدون سعر — ستظهر للزوار بلا سعر: ',en:'⚠️ Plan without a price — it will show to visitors with no price: '},
  planNoPrice:{ar:'⚠️ بدون سعر',en:'No price'},
  planPriceRequired:{ar:'السعر مطلوب — أدخل سعر الخطة (ج.م) قبل الحفظ.',en:'Price is required — enter the plan price (EGP) before saving.'},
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
  upsert:{ar:'إضافة أو تحديث',en:'Add or update'}, photoCreditsNote:{ar:'اسم المصور والترخيص والمصدر يُحفظان هنا ويظهران في لوحة الإدارة فقط؛ الموقع العام يعرض صفحة «حقوق الصور» فقط ولا يكتب الأسماء على الكروت.',en:'Photographer, license and source are stored here and shown in the admin panel only; the public site shows only the “Photo credits” page and never writes names on place cards.'},
  /* --- new sidebar groups --- */
  navPhotos:{ar:'الصور',en:'Photos'}, navPages:{ar:'الصفحات والأقسام',en:'Pages & Sections'},
  navGroupLanguages:{ar:'اللغات',en:'Languages'},
  navUsersPerms:{ar:'المستخدمون والصلاحيات',en:'Users & Permissions'},
  navDevicesAccess:{ar:'الأجهزة والوصول',en:'Devices & Access'},
  navDevices:{ar:'الأجهزة والجلسات',en:'Devices & Sessions'},
  navAccess:{ar:'وضع الوصول',en:'Access mode'},
  navSecurity:{ar:'الأمان',en:'Security'}, navReports:{ar:'التقارير',en:'Reports'},
  /* --- help lines (one short line per screen) --- */
  help_dashboard:{ar:'نظرة سريعة على الموقع: الأرقام المهمة وإجراءات سريعة.',en:'A quick look at the site: key numbers and quick actions.'},
  help_places:{ar:'أضف أو عدّل أو احذف الأماكن السياحية.',en:'Add, edit or delete tourist places.'},
  help_categories:{ar:'الأقسام وأنواع السياحة والمحافظات.',en:'Categories, tourism types and governorates.'},
  help_services:{ar:'المطاعم والفنادق والصيدليات والمتاجر القريبة من الأماكن.',en:'Restaurants, hotels, pharmacies and shops near places.'},
  help_nearbyServices:{ar:'خدمات قريبة من كل مكان (صيدليات، سوبر ماركت، مطاعم، مستشفيات) من OpenStreetMap — أضف أو عدّل أو احذف، واستورد/صدّر جماعياً.',en:'Nearby services per place (pharmacies, supermarkets, restaurants, hospitals) from OpenStreetMap — add, edit, delete, bulk import/export.'},
  help_import:{ar:'استورد مئات الأماكن دفعة واحدة أو صدّر البيانات.',en:'Import hundreds of places at once, or export the data.'},
  help_photos:{ar:'كل صور الأماكن في مكان واحد: من لديه صور ومن ينقصه، وبأي ترخيص.',en:'All place photos in one place: who has photos, who is missing them, and under which license.'},
  help_ads:{ar:'إعلانات البانر في الموقع العام.',en:'Banner ads on the public site.'},
  help_sponsored:{ar:'أماكن وإعلانات ممولة من معلنين.',en:'Sponsored places and ads from advertisers.'},
  help_partners:{ar:'شركاء الموقع: جهات سياحية وفنادق ووكالات.',en:'Site partners: tourism authorities, hotels and agencies.'},
  help_pages:{ar:'ابنِ صفحات الموقع بنفسك: أضف أقساماً ورتّبها وانشرها.',en:'Build the site pages yourself: add blocks, reorder them and publish.'},
  help_homepage:{ar:'أقسام الصفحة الرئيسية وعنوانها وألوانها.',en:'Homepage sections, title and colors.'},
  help_languages:{ar:'لغات الموقع وترجمات كل نص.',en:'Site languages and translations of every text.'},
  help_users:{ar:'من يدخل لوحة الإدارة وما الذي يستطيع فعله — الدعوات والصلاحيات — وحسابات المستخدمين (حظر/سماح/حذف، المالك فقط).',en:'Who can enter the admin panel and what they can do — invites and permissions — and user accounts (block/allow/delete, owner only).'},
  help_devices:{ar:'كل جهاز دخل الموقع أو اللوحة، مع حظر أي جهاز.',en:'Every device that entered the site or the panel, with blocking per device.'},
  help_access:{ar:'من يستطيع فتح الموقع: للجميع، أو برمز مرور، أو بأكواد اشتراك.',en:'Who can open the site: everyone, or with a passcode, or with subscription codes.'},
  help_settings:{ar:'اسم الموقع ووصفه ومصدر بياناته.',en:'Site name, description and data source.'},
  help_payment:{ar:'وضع الدفع وخطط الاشتراك (بدون بوابة دفع حقيقية).',en:'Payment mode and subscription plans (no real payment gateway).'},
  help_bot:{ar:'رسائل بوت مخطط الرحلات وقواعده وقوائم تجهيزاته.',en:'Trip-planner bot messages, rules and packing lists.'},
  help_seed:{ar:'البيانات الافتراضية: استيراد بداية جاهزة للموقع.',en:'Starter data: import a ready-made starting set for the site.'},
  help_security:{ar:'حماية الحساب: التحقق بخطوتين ومدة الجلسة وكلمة المرور.',en:'Account protection: two-step verification, session length and password.'},
  help_audit:{ar:'سجل بكل تغيير: من فعل ماذا ومتى. لا يمكن حذف السجل.',en:'A log of every change: who did what and when. The log cannot be deleted.'},
  help_reports:{ar:'أرقام الموقع: التقييمات والرحلات والحجوزات والاشتراكات والحسابات.',en:'Site numbers: ratings, trips, bookings, subscriptions and accounts.'},
  help_ratings:{ar:'تقييمات الزوار وتعليقاتهم: أظهرها أو أخفها.',en:'Visitor ratings and comments: show or hide them.'},
  help_trips:{ar:'رحلات حفظها المستخدمون من مخطط الرحلات — القائمة فقط، بدون محتوى الرحلات، وإنشاء الرحلات لا يحتاج موافقة.',en:'Trips users saved from the trip planner — list only, no trip contents, and creating a trip needs no approval.'},
  /* --- devices --- */
  devicesTitle:{ar:'الأجهزة والجلسات',en:'Devices & Sessions'},
  devicesNote:{ar:'حظر الأجهزة على الويب هو «أفضل جهد» فقط: الحظر يعتمد على هوية المتصفح، ويمكن لأي شخص تجاوزه بمسح بيانات الموقع أو استخدام متصفح آخر. الحظر القوي يحتاج تسجيل دخول بحساب.\nDevice blocking on the web is best-effort only: it relies on the browser identity, and anyone can bypass it by clearing site data or using another browser. Strong blocking needs a signed-in account.',en:'Device blocking on the web is best-effort only: it relies on the browser identity, and anyone can bypass it by clearing site data or using another browser. Strong blocking needs a signed-in account.\nحظر الأجهزة على الويب هو «أفضل جهد» فقط: الحظر يعتمد على هوية المتصفح، ويمكن لأي شخص تجاوزه بمسح بيانات الموقع أو استخدام متصفح آخر. الحظر القوي يحتاج تسجيل دخول بحساب.'},
  devId:{ar:'معرّف الجهاز',en:'Device ID'}, devType:{ar:'نوع الجهاز',en:'Device type'},
  devBrowser:{ar:'المتصفح',en:'Browser'}, devOS:{ar:'النظام',en:'System'},
  devFirst:{ar:'أول دخول',en:'First seen'}, devLast:{ar:'آخر دخول',en:'Last seen'},
  devLoc:{ar:'الموقع التقريبي',en:'Approx. location'}, devStatus:{ar:'الحالة',en:'Status'},
  blocked:{ar:'محظور',en:'Blocked'}, active:{ar:'نشط',en:'Active'},
  block:{ar:'حظر',en:'Block'}, unblock:{ar:'فك الحظر',en:'Unblock'},
  devicesEmpty:{ar:'لم يسجّل أي جهاز بعد.',en:'No device has been recorded yet.'},
  devicesRefresh:{ar:'تحديث القائمة',en:'Refresh list'},
  anonAuthNote:{ar:'ملاحظة: الحظر على مستوى القواعد يحتاج تفعيل «الدخول المجهول» من إعدادات Firebase (Authentication ← طرق الدخول ← مجهول). بدونه يعمل الحظر من الواجهة فقط.',en:'Note: rules-level blocking needs Anonymous sign-in enabled in Firebase settings (Authentication → Sign-in methods → Anonymous). Without it, blocking works from the interface only.'},
  /* --- access mode --- */
  accessTitle:{ar:'وضع الوصول إلى الموقع',en:'Site access mode'},
  accessModePublic:{ar:'عام للجميع',en:'Public for everyone'},
  accessModePasscode:{ar:'برمز مرور',en:'With a passcode'},
  accessModeCodes:{ar:'بأكواد اشتراك',en:'With subscription codes'},
  accessNote:{ar:'حدود الحماية على موقع ثابت (GitHub Pages، بدون خادم): رمز المرور محفوظ كصيغة مجزّأة يمكن قراءتها، فكلمة مرور قصيرة يمكن تخمينها — استخدم رمزاً طويلاً عشوائياً أو أكواداً طويلة. حدود الاستخدام «أفضل جهد» بدون خادم، ومن يمسح بيانات متصفحه يحصل على هوية جهاز جديدة. الجلسات تنتهي ويمكن إلغاؤها من هنا.\nLimits of protection on a static site (GitHub Pages, no server): the passcode is stored hashed but readable, so a short passcode can be brute-forced — use a long random passcode or long codes. Usage limits are best-effort without a server, and clearing browser data gives a new device identity. Sessions expire and can be revoked here.',en:'Limits of protection on a static site (GitHub Pages, no server): the passcode is stored hashed but readable, so a short passcode can be brute-forced — use a long random passcode or long codes. Usage limits are best-effort without a server, and clearing browser data gives a new device identity. Sessions expire and can be revoked here.\nحدود الحماية على موقع ثابت (GitHub Pages، بدون خادم): رمز المرور محفوظ كصيغة مجزّأة يمكن قراءتها، فكلمة مرور قصيرة يمكن تخمينها — استخدم رمزاً طويلاً عشوائياً أو أكواداً طويلة. حدود الاستخدام «أفضل جهد» بدون خادم، ومن يمسح بيانات متصفحه يحصل على هوية جهاز جديدة. الجلسات تنتهي ويمكن إلغاؤها من هنا.'},
  passcodeSet:{ar:'تعيين رمز مرور',en:'Set passcode'},
  passcodeChange:{ar:'تغيير رمز المرور',en:'Change passcode'},
  passcodeNew:{ar:'رمز المرور الجديد (8 أحرف على الأقل)',en:'New passcode (at least 8 characters)'},
  passcodeConfirm:{ar:'تأكيد رمز المرور',en:'Confirm passcode'},
  passcodeSaved:{ar:'تم حفظ رمز المرور (مجزّأ فقط، بلا نص صريح).',en:'Passcode saved (hash only, no plaintext).'},
  passcodeMismatch:{ar:'رمزا المرور غير متطابقين.',en:'Passcodes do not match.'},
  passcodeShort:{ar:'رمز المرور قصير جداً — 8 أحرف على الأقل، ويفضّل أطول.',en:'Passcode too short — at least 8 characters, longer is better.'},
  passcodeSet2:{ar:'رمز مرور معيّن',en:'Passcode is set'},
  passcodeNotSet:{ar:'لم يُعيّن رمز مرور بعد.',en:'No passcode set yet.'},
  codeGen:{ar:'توليد أكواد اشتراك',en:'Generate subscription codes'},
  codeGenList:{ar:'الأكواد المولّدة',en:'Generated codes'},
  codeGenFailed:{ar:'فشل توليد الأكواد: ليس لديك صلاحية أو القواعد لم تُنشر بعد',en:'Failed to generate codes: you do not have permission, or the rules have not been published yet'},
  codeCopyAll:{ar:'نسخ الكل',en:'Copy all'},
  codeGenEmpty:{ar:'لا توجد أكواد بعد',en:'No codes yet'},
  sessionsEmpty:{ar:'لا توجد جلسات بعد',en:'No sessions yet'},
  codeCount:{ar:'العدد',en:'Count'}, codeSingle:{ar:'استخدام واحد',en:'Single-use'},
  codeMulti:{ar:'متعدد الاستخدام',en:'Multi-use'}, codeExpiry:{ar:'تاريخ الانتهاء',en:'Expiry date'},
  codeMaxUses:{ar:'أقصى عدد استخدامات',en:'Max uses'}, codeLabel:{ar:'وصف الكود',en:'Code label'},
  codeGenerate:{ar:'توليد',en:'Generate'},
  codeShowOnce:{ar:'الأكواد التالية تظهر مرة واحدة فقط — انسخها الآن واحفظها في مكان آمن:',en:'The following codes are shown only once — copy them now and store them safely:'},
  codeCopied:{ar:'تم النسخ',en:'Copied'}, copyFailed:{ar:'تعذّر النسخ — انسخ الكود يدوياً',en:'Copy failed — please copy the code manually'},
  codeHash:{ar:'البصمة (أول 12 حرفاً)',en:'Fingerprint (first 12 chars)'},
  codeUses:{ar:'الاستخدامات',en:'Uses'}, codeStatus:{ar:'الحالة',en:'Status'},
  codeRevoked:{ar:'ملغى',en:'Revoked'}, codeExpired:{ar:'منتهي',en:'Expired'},
  codeUsedUp:{ar:'اكتملت الاستخدامات',en:'Uses exhausted'},
  codeRevoke:{ar:'إلغاء',en:'Revoke'}, codeEnable:{ar:'تفعيل',en:'Enable'},
  sessions:{ar:'جلسات الوصول',en:'Access sessions'},
  sessionDevice:{ar:'الجهاز',en:'Device'}, sessionExpires:{ar:'ينتهي في',en:'Expires'},
  sessionRevoke:{ar:'إلغاء الجلسة',en:'Revoke session'},
  sessionRevoked:{ar:'ملغاة',en:'Revoked'},
  accessModeSaved:{ar:'تم حفظ وضع الوصول.',en:'Access mode saved.'},
  hideForgot:{ar:'إخفاء زر «نسيت كلمة المرور» من شاشة الدخول',en:'Hide the “forgot password” button from the login screen'},
  hideForgotNote:{ar:'عند التفعيل يختفي الزر من شاشة الدخول؛ ويمكن إعادة إظهاره فقط من داخل حساب مسجّل (من هذه الشاشة).',en:'When on, the button disappears from the login screen; it can be shown again only from inside a signed-in account (from this screen).'},
  sessionTimeout:{ar:'إنهاء الجلسة بعد خمول (دقائق)',en:'Sign out after idle (minutes)'},
  sessionTimeoutNote:{ar:'بعد هذه المدة دون أي نشاط يُسجَّل خروجك تلقائياً، مع تنبيه قبلها بدقيقة.',en:'After this long without any activity you are signed out automatically, with a warning one minute before.'},
  /* --- verification / login hardening --- */
  verifyRequired:{ar:'هذا البريد غير موثّق بعد. أرسلنا رابط توثيق إلى بريدك — افتحه ثم سجّل الدخول مجدداً.',en:'This email is not verified yet. We sent a verification link to your email — open it, then sign in again.'},
  sendVerify:{ar:'إرسال رابط التوثيق',en:'Send verification link'},
  verifySent:{ar:'تم إرسال رابط التوثيق إلى بريدك.',en:'Verification link sent to your email.'},
  verifyFail:{ar:'تعذّر إرسال رابط التوثيق. حاول مجدداً.',en:'Could not send the verification link. Try again.'},
  resetGeneric:{ar:'لو الإيميل مسجل هيوصله رابط إعادة التعيين',en:'If the email is registered, a reset link will reach it'},
  loginLocked:{ar:'محاولات كثيرة فاشلة — انتظر',en:'Too many failed attempts — wait'},
  loginLockedNote:{ar:'محاولات الدخول الفاشلة مسجلة أيضاً في سجلات Firebase.',en:'Failed sign-in attempts are also recorded in Firebase logs.'},
  totpTitle:{ar:'التحقق بخطوتين (اختياري)',en:'Two-step verification (optional)'},
  totpNote:{ar:'يربط حساب المالك بتطبيق مصادقة (مثل Google Authenticator). يحتاج تفعيل Identity Platform من إعدادات Firebase؛ بدونه يفشل التسجيل برسالة واضحة.',en:'Links the owner account to an authenticator app (e.g. Google Authenticator). Needs Identity Platform enabled in Firebase settings; without it enrollment fails with a clear error.'},
  totpEnrolled:{ar:'التحقق بخطوتين مفعّل على هذا الحساب.',en:'Two-step verification is on for this account.'},
  totpNotEnrolled:{ar:'التحقق بخطوتين غير مفعّل.',en:'Two-step verification is off.'},
  totpEnroll:{ar:'تفعيل التحقق بخطوتين',en:'Enable two-step verification'},
  totpSecret:{ar:'السر (أدخله يدوياً في تطبيق المصادقة)',en:'Secret (enter it manually in your authenticator app)'},
  totpCode:{ar:'كود 6 أرقام من التطبيق',en:'6-digit code from the app'},
  totpVerify:{ar:'تأكيد التفعيل',en:'Confirm enrollment'},
  totpChallenge:{ar:'أدخل كود تطبيق المصادقة',en:'Enter the code from your authenticator app'},
  totpFail:{ar:'الكود غير صحيح أو انتهت صلاحيته.',en:'Code is wrong or expired.'},
  totpUnavailable:{ar:'التحقق بخطوتين غير متاح في هذه النسخة (مسار Firebase Auth للمصادقة المتعددة غير موجود).',en:'Two-step verification is unavailable in this build (the Firebase Auth multi-factor path is missing).'},
  activateInvite:{ar:'تفعيل دعوة',en:'Activate an invite'},
  inviteCode:{ar:'كود الدعوة',en:'Invite code'},
  inviteCheck:{ar:'التحقق من الدعوة',en:'Check invite'},
  inviteInvalid:{ar:'الدعوة غير صالحة أو منتهية.',en:'Invite is invalid or expired.'},
  inviteValid:{ar:'الدعوة صالحة — أنشئ كلمة مرور قوية لحسابك.',en:'Invite is valid — create a strong password for your account.'},
  inviteEmail:{ar:'البريد المدعو',en:'Invited email'},
  inviteExpiryDays:{ar:'الصلاحية (أيام)',en:'Validity (days)'},
  inviteCreate:{ar:'إنشاء دعوة',en:'Create invite'},
  inviteLink:{ar:'رابط الدعوة (شاركه بنفسك — لا نرسل إيميلات)',en:'Invite link (share it yourself — we send no emails)'},
  inviteUsed:{ar:'مستخدمة',en:'Used'}, inviteActive:{ar:'سارية',en:'Active'},
  inviteRevoked:{ar:'ملغاة',en:'Revoked'},
  createAccount:{ar:'إنشاء الحساب',en:'Create account'},
  accountCreated:{ar:'تم إنشاء الحساب — تحقق من بريدك بالرابط ثم سجّل الدخول.',en:'Account created — verify your email with the link, then sign in.'},
  claimInvite:{ar:'إكمال التفعيل',en:'Complete activation'},
  claimNote:{ar:'حسابك موثّق لكنه غير مضاف بعد — أدخل كود الدعوة لإكمال التفعيل.',en:'Your account is verified but not added yet — enter the invite code to complete activation.'},
  claimDone:{ar:'تم التفعيل — أهلاً بك.',en:'Activation complete — welcome.'},
  newPassword:{ar:'كلمة المرور الجديدة (12 حرفاً على الأقل)',en:'New password (at least 12 characters)'},
  passwordShort:{ar:'كلمة المرور قصيرة — 12 حرفاً على الأقل.',en:'Password too short — at least 12 characters.'},
  /* --- users / staff / permissions --- */
  staffList:{ar:'الموظفون',en:'Staff'},
  staffNote:{ar:'المالك فقط يدير الموظفين. صلاحيات الموظفين تطبقها قواعد قاعدة البيانات لحظة بلحظة، وإلغاء الصلاحية يسري فوراً.',en:'Only the owner manages staff. Staff permissions are enforced live by the database rules, and revoking a permission takes effect immediately.'},
  inviteList:{ar:'الدعوات',en:'Invites'},
  permMatrix:{ar:'مصفوفة الصلاحيات',en:'Permission matrix'},
  permView:{ar:'عرض',en:'View'}, permEdit:{ar:'تعديل',en:'Edit'}, permDelete:{ar:'حذف',en:'Delete'},
  staffRevoke:{ar:'إلغاء الصلاحيات',en:'Revoke permissions'},
  staffRestore:{ar:'إعادة الصلاحيات',en:'Restore permissions'},
  ownerRow:{ar:'المالك (لا يمكن حذفه أو تنزيله)',en:'Owner (cannot be deleted or demoted)'},
  /* --- Update 2: Accounts (mg_users) + saved trips --- */
  owner:{ar:'مالك',en:'Owner'},
  accounts:{ar:'الحسابات',en:'Accounts'},
  lastLogin:{ar:'آخر دخول',en:'Last login'},
  days:{ar:'الأيام',en:'Days'},
  stops:{ar:'المحطات',en:'Stops'},
  savedTrips:{ar:'رحلات محفوظة',en:'Saved trips'},
  roleAdmin:{ar:'إداري',en:'Admin'},
  roleCompany:{ar:'شركة',en:'Company'},
  tripsNote:{ar:'الإدارة ترى قائمة الرحلات المحفوظة فقط — بدون محتوى الرحلات، وإنشاء الرحلات لا يحتاج موافقة.',en:'Admins see the list of saved trips only — no trip contents, and creating a trip needs no approval.'},
  saveError:{ar:'تعذّر الحفظ — تحقق من الاتصال والصلاحيات.',en:'Could not save — check the connection and permissions.'},
  restricted:{ar:'هذه الصفحة غير متاحة لدورك.',en:'This page is not available for your role.'},
  ownerOnly:{ar:'هذه الصفحة للمالك فقط.',en:'This page is owner-only.'},
  /* --- photos overview --- */
  photosTitle:{ar:'الصور',en:'Photos'},
  photosCoverage:{ar:'تغطية الصور',en:'Photo coverage'},
  withPhotos:{ar:'بها صور',en:'With photos'}, withoutPhotos:{ar:'بدون صور',en:'Without photos'},
  licenseFilter:{ar:'الترخيص',en:'License'},
  creditsPreview:{ar:'معاينة حقوق الصور',en:'Photo credits preview'},
  /* --- reports --- */
  reportsTitle:{ar:'التقارير',en:'Reports'},
  pendingRatings:{ar:'تقييمات بانتظار المراجعة',en:'Ratings awaiting review'},
  activeAds:{ar:'إعلانات نشطة',en:'Active ads'},
  staffCount:{ar:'عدد الموظفين',en:'Staff count'},
  blockedDevices:{ar:'أجهزة محظورة',en:'Blocked devices'},
  /* --- dashboard quick actions --- */
  quickActions:{ar:'إجراءات سريعة',en:'Quick actions'},
  addPlace:{ar:'إضافة مكان',en:'Add place'},
  newPage:{ar:'صفحة جديدة',en:'New page'},
  newInvite:{ar:'دعوة جديدة',en:'New invite'},
  newAd:{ar:'إعلان جديد',en:'New ad'},
  seedStatus:{ar:'حالة البيانات الافتراضية',en:'Seed data status'},
  seedDone2:{ar:'تم الاستيراد',en:'Imported'},
  seedNotDone:{ar:'لم تُستورد بعد',en:'Not imported yet'},
  /* --- pages builder --- */
  pagesTitle:{ar:'الصفحات والأقسام',en:'Pages & Sections'},
  pagesNote:{ar:'ابنِ صفحات الموقع: كل صفحة مجموعة أقسام (بلوكات) ترتبها وتنشرها. الموقع العام يعرض الصفحات المنشورة فقط.',en:'Build the site pages: each page is a set of blocks you arrange and publish. The public site shows published pages only.'},
  pageSlug:{ar:'الرابط (حروف إنجليزية وأرقام وشرطات فقط)',en:'Link (English letters, digits and hyphens only)'},
  pageStatus:{ar:'الحالة',en:'Status'}, draft:{ar:'مسودة',en:'Draft'}, published:{ar:'منشورة',en:'Published'},
  pageVisible:{ar:'ظاهرة',en:'Visible'},
  pageBlocks:{ar:'أقسام الصفحة',en:'Page blocks'},
  addBlock:{ar:'إضافة قسم',en:'Add block'},
  blockType:{ar:'نوع القسم',en:'Block type'},
  publish:{ar:'نشر',en:'Publish'}, unpublish:{ar:'إلغاء النشر',en:'Unpublish'},
  versions:{ar:'النسخ السابقة',en:'Previous versions'},
  rollback:{ar:'استرجاع هذه النسخة',en:'Restore this version'},
  preview:{ar:'معاينة',en:'Preview'},
  pageDuplicate:{ar:'نسخة',en:'Duplicate'},
  slugInvalid:{ar:'الرابط غير صالح — حروف إنجليزية صغيرة وأرقام وشرطات فقط.',en:'Invalid link — lowercase English letters, digits and hyphens only.'},
  slugTaken:{ar:'هذا الرابط مستخدم بالفعل.',en:'This link is already used.'},
  blockHero:{ar:'واجهة كبيرة',en:'Hero'}, blockCategories:{ar:'شبكة الأقسام',en:'Categories grid'},
  blockFeatured:{ar:'أماكن مميزة',en:'Featured places'}, blockBanner:{ar:'بانر',en:'Banner'},
  blockTextImage:{ar:'نص وصورة',en:'Text + image'}, blockVideo:{ar:'فيديو',en:'Video'},
  blockGallery:{ar:'معرض صور',en:'Gallery'}, blockFaq:{ar:'أسئلة شائعة',en:'FAQ'},
  blockContact:{ar:'تواصل',en:'Contact'}, blockAd:{ar:'إعلان',en:'Ad'},
  blockMap:{ar:'خريطة',en:'Map'}, blockHtml:{ar:'كود آمن',en:'Safe HTML'},
  /* --- menus & features --- */
  menusTitle:{ar:'القوائم والتنقل',en:'Menus & navigation'},
  menusNote:{ar:'روابط القائمة العلوية والتذييل وشريط التنقل السفلي في الموقع العام.',en:'Top menu, footer and bottom navigation links on the public site.'},
  menuMain:{ar:'القائمة الرئيسية',en:'Main menu'}, menuFooter:{ar:'التذييل',en:'Footer'},
  menuBottom:{ar:'شريط التنقل السفلي',en:'Bottom navigation'},
  menuTarget:{ar:'الوجهة (مسار أو رابط)',en:'Target (route or link)'},
  menuIcon:{ar:'الأيقونة',en:'Icon'},
  featuresTitle:{ar:'المزايا المفعّلة',en:'Enabled features'},
  featuresNote:{ar:'إخفاء ميزة من الموقع العام (البوت، المخطط، التقييمات، المفضلة، الرحلات، الإعلانات).',en:'Hide a feature from the public site (bot, planner, ratings, favorites, trips, ads).'},
  featureBot:{ar:'البوت',en:'Bot'}, featurePlanner:{ar:'مخطط الرحلات',en:'Trip planner'},
  featureRatings:{ar:'التقييمات',en:'Ratings'}, featureFavorites:{ar:'المفضلة',en:'Favorites'},
  featureTrips:{ar:'الرحلات',en:'Trips'}, featureAds:{ar:'الإعلانات',en:'Ads'},
  /* --- security screen --- */
  securityTitle:{ar:'الأمان',en:'Security'},
  appLockTitle:{ar:'قفل تطبيق MasrGuide',en:'Lock the MasrGuide app'},
  appLockNote:{ar:'لما يتفعل، الموقع العام يعرض شاشة "مغلق / تحت الصيانة" بدل المحتوى، وتقدر تفتحه تاني في أي وقت من هنا. للمالك فقط.',en:'When on, the public site shows a "Closed / under maintenance" screen instead of its content. You can reopen it anytime from here. Owner only.'},
  appLockLocked:{ar:'مغلق حالياً (وضع الصيانة)',en:'Currently locked (maintenance mode)'},
  appLockUnlocked:{ar:'مفتوح — الموقع يعمل عادي',en:'Open — the site works normally'},
  appLockLock:{ar:'اقفل التطبيق',en:'Lock the app'},
  appLockUnlock:{ar:'افتح التطبيق',en:'Unlock the app'},
  payMethodsTitle:{ar:'طرق الدفع',en:'Payment methods'},
  payMethodsNote:{ar:'كل الطرق مغلقة افتراضياً. فعّل الطريقة اللي تناسبك فقط — InstaPay يدوي والدفع النقدي أولاً، وPaymob لاحقاً.',en:'All methods are off by default. Enable only the methods you want — InstaPay manual and cash first, Paymob later.'},
  payMethodOn:{ar:'مفعّلة',en:'Enabled'},
  payMethodOff:{ar:'متوقفة',en:'Disabled'},
  gatewayKeysTitle:{ar:'مفتاح بوابة Paymob',en:'Paymob gateway key'},
  gatewayKeysNote:{ar:'لا يوجد مفتاح محفوظ هنا ولا في المستودع ولا في الشات. المفتاح يضاف عبر رابط vault عند موافقة المالك فقط.',en:'No key is stored here, in the repo, or in chat. The key is added via a vault link only upon the owner’s approval.'},
  gatewayKeysPlaceholder:{ar:'يضاف عبر رابط vault عند موافقة المالك',en:'Added via vault link upon the owner’s approval'},
  instapayHandleLabel:{ar:'عنوان InstaPay',en:'InstaPay address'},
  instapayHandleNote:{ar:'يظهر للعميل في صفحة الدفع لما يختار InstaPay. فارغ افتراضياً — أضفه من هنا.',en:'Shown to the customer on the checkout page when they choose InstaPay. Empty by default — add it here.'},
  ordersTitle:{ar:'الطلبات',en:'Orders'},
  orderPending:{ar:'بانتظار التأكيد',en:'Pending confirmation'},
  orderPaid:{ar:'مدفوع',en:'Paid'},
  orderCancelled:{ar:'ملغي',en:'Cancelled'},
  orderApprove:{ar:'تأكيد الدفع',en:'Confirm payment'},
  orderReject:{ar:'رفض',en:'Reject'},
  orderPlan:{ar:'الخطة',en:'Plan'},
  orderMethod:{ar:'الطريقة',en:'Method'},
  orderAmount:{ar:'المبلغ',en:'Amount'},
  emailVerified:{ar:'البريد موثّق',en:'Email verified'},
  emailNotVerified:{ar:'البريد غير موثّق',en:'Email not verified'},
  passwordPolicy:{ar:'سياسة كلمة المرور',en:'Password policy'},
  passwordPolicyNote:{ar:'تُضبط من إعدادات Firebase (Authentication ← الإعدادات ← سياسة كلمة المرور). الموصى به: 12 حرفاً على الأقل، مع أحرف كبيرة وصغيرة وأرقام ورموز.',en:'Set in Firebase settings (Authentication → Settings → Password policy). Recommended: at least 12 characters, with upper/lowercase letters, numbers and symbols.'},
  idleWarn:{ar:'سيتم تسجيل خروجك بعد دقيقة لعدم النشاط.',en:'You will be signed out in one minute due to inactivity.'},
  idleOut:{ar:'تم تسجيل خروجك لعدم النشاط.',en:'You were signed out due to inactivity.'},
  appCheckNote:{ar:'App Check (اختياري): يحمي قاعدة البيانات من الطلبات خارج التطبيق. فعّله من إعدادات Firebase ثم ضع مفتاح reCAPTCHA في ملف الإعدادات.',en:'App Check (optional): protects the database from requests outside the app. Enable it in Firebase settings, then put the reCAPTCHA key in the config file.'},
  /* --- auto seed --- */
  seedAutoRunning:{ar:'جارٍ استيراد البيانات الافتراضية تلقائياً (أول دخول للمالك)…',en:'Importing default data automatically (owner first sign-in)…'},
  seedAutoDone:{ar:'تم الاستيراد التلقائي للبيانات الافتراضية.',en:'Default data imported automatically.'},
  seedAutoSkipped:{ar:'البيانات الافتراضية مستوردة من قبل — تم التخطي.',en:'Default data was already imported — skipped.'}
};
var uiLang = 'ar';
function T(k){ var e = AI[k]; if(!e) return k; return e[uiLang] || e.ar || k; }

/* ---------- state ---------- */
var S = {
  user:null, role:null, isOwner:false, isAdmin:false, online:false, testMode:false,
  sec:'dashboard', data:null, editing:null, importRows:null, langFilter:'all', reqFilter:'all', serviceImportRows:null,
  ratingsFilter:'all', auditFilter:'all', trLang:'ar', trMissingOnly:false,
  perms:null, hideForgot:false, lastActivity:Date.now(), idleWarned:false,
  idleTimer:null, loginFails:0, loginLockedUntil:0, loginLockouts:0, pageEditing:null,
  pageBlockEdit:-1, photosFilter:'all', photosQuery:'', devicesFilter:'all',
  totpSecret:null, totpSession:null, mfaResolver:null, seedMarker:null, signingIn:false, enteredUid:null, dbOffline:null, loginSteps:[]
};
var D = null; // data container, see emptyData()
var Dgen = 0; // invalidates stale in-flight loadAll results (timeout + background retry)
function emptyData(){
  return { places:[], services:[], categories:[], partners:[], ads:[], sponsored:[],
    advertisers:[], plans:[], subscriptions:[], users:[], admins:[], ratings:[],
    bookings:[], requests:[], trips:[], audit:[], adStats:[], settings:{}, translations:{}, languages:[],
    devices:[], accessCodes:[], accessSessions:[], codeUses:[], invites:[], pages:[], pageVersions:[], orders:[], nearbyServices:[] };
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
function canEdit(){ return S.role === 'owner' || S.role === 'admin' || S.role === 'editor' || S.role === 'staff'; }
function isViewer(){ return S.role === 'viewer'; }
/* ---------- granular permissions (owner = everything; staff = matrix) ---------- */
function myPerms(){
  if(S.isOwner) return null; // null = all allowed
  if(S.perms) return S.perms;
  var doc = (D && D.admins || []).find(function(a){ return S.user && a.id === S.user.uid; });
  return (doc && doc.permissions) || {};
}
function canDo(module, action){
  if(S.isOwner) return true;
  var p = myPerms();
  return !!(p && p[module] && p[module][action] === true);
}
function canViewSection(sec){
  if(S.isOwner) return true;
  var map = { dashboard:true, places:['places','view'], categories:['categories','view'],
    services:['services','view'], import:['places','edit'], photos:['places','view'],
    ads:['ads','view'], sponsored:['sponsored','view'], partners:['ads','view'],
    pages:['pages','view'], homepage:['settings','view'], languages:['translations','view'],
    users:false, devices:false, access:false, settings:['settings','view'],
    payment:false, bot:['settings','view'], seed:false, security:false,
    audit:true, reports:['reports','view'], ratings:['ratings','view'], trips:['reports','view'], requests:['requests','view'], nearbyServices:['places','view'] };
  var m = map[sec];
  if(m === true) return true;
  if(m === false) return false;
  if(!m) return true;
  return canDo(m[0], m[1]);
}
// Which permission module governs a writeDoc/deleteDoc call (collection key -> module).
var PERM_MAP = { places:'places', services:'services', categories:'categories',
  ads:'ads', sponsored:'sponsored', advertisers:'ads', plans:null, translations:'translations',
  ratings:'ratings', users:'users', admins:null, devices:null, accessCodes:null,
  accessSessions:null, codeUses:null, invites:null, pages:'pages', pageVersions:'pages', requests:'requests', nearbyServices:'places' };
function writeAllowed(key, id, action){
  if(S.isOwner) return true;
  if(key === 'settings'){
    if(id === 'access' || id === 'payment' || id === 'appLock' || id === 'paymentMethods' || id === 'navigation' || id === 'features') return false;
    return canDo('settings', action === 'delete' ? 'delete' : 'edit');
  }
  var mod = PERM_MAP[key];
  if(mod === null || mod === undefined) return false;
  return canDo(mod, action === 'delete' ? 'delete' : 'edit');
}

/* ---------- crypto / device / pure decision helpers ---------- */
function getCrypto(){
  if(typeof window !== 'undefined' && window.crypto && window.crypto.subtle) return window.crypto;
  if(typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.subtle) return globalThis.crypto;
  return null;
}
function sha256Hex(str){
  var c = getCrypto();
  if(!c) return Promise.reject(new Error('crypto-unavailable'));
  var bytes = new TextEncoder().encode(str);
  return c.subtle.digest('SHA-256', bytes).then(function(buf){
    return Array.prototype.map.call(new Uint8Array(buf), function(b){
      return ('0' + b.toString(16)).slice(-2);
    }).join('');
  });
}
function randHex(n){
  var c = getCrypto();
  var out = '';
  if(c && c.getRandomValues){
    var a = new Uint8Array(n);
    c.getRandomValues(a);
    for(var i=0;i<n;i++) out += ('0' + a[i].toString(16)).slice(-2);
    return out;
  }
  for(var j=0;j<n;j++) out += ('0' + Math.floor(Math.random()*256).toString(16)).slice(-2);
  return out;
}
function newDeviceId(){
  var c = getCrypto();
  if(c && c.randomUUID) return c.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(ch){
    var r = Math.floor(Math.random()*16);
    return (ch === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
  });
}
function getDeviceId(){
  try{
    var id = window.localStorage.getItem('mg_device_id');
    if(!id){ id = newDeviceId(); window.localStorage.setItem('mg_device_id', id); }
    return id;
  }catch(e){ return newDeviceId(); }
}
function parseUA(ua){
  ua = ua || '';
  var type = /iPad|Tablet/i.test(ua) ? 'tablet' : (/Mobi|Android|iPhone/i.test(ua) ? 'mobile' : 'desktop');
  var browser = 'other';
  if(/Edg\//i.test(ua)) browser = 'Edge';
  else if(/OPR\//i.test(ua)) browser = 'Opera';
  else if(/Chrome\//i.test(ua)) browser = 'Chrome';
  else if(/Firefox\//i.test(ua)) browser = 'Firefox';
  else if(/Safari\//i.test(ua)) browser = 'Safari';
  var os = 'other';
  if(/Windows/i.test(ua)) os = 'Windows';
  else if(/iPhone|iPad/i.test(ua)) os = 'iOS';
  else if(/Android/i.test(ua)) os = 'Android';
  else if(/Mac OS/i.test(ua)) os = 'macOS';
  else if(/Linux/i.test(ua)) os = 'Linux';
  return {deviceType:type, browser:browser, os:os};
}
/* Pure decision: can this staff permission set do module/action? (mirrors rules) */
function staffCan(perms, module, action){
  return !!(perms && perms[module] && perms[module][action] === true);
}
/* Pure decision: is this account allowlisted? (mirrors the rules root of trust) */
function allowlistCheck(user, adminDoc){
  if(!user || !adminDoc) return {ok:false, reason:'no-doc'};
  if(adminDoc.email !== user.email) return {ok:false, reason:'email-mismatch'};
  if(adminDoc.revoked === true) return {ok:false, reason:'revoked'};
  if(user.emailVerified === false) return {ok:false, reason:'unverified'};
  return {ok:true, role: adminDoc.role || 'staff'};
}
/* Pure decision: is this invite claimable for this email right now? */
function validateInviteClaim(invite, email, verified, nowMs){
  if(!invite) return {ok:false, reason:'not-found'};
  if(invite.email !== email) return {ok:false, reason:'email-mismatch'};
  if(invite.used === true) return {ok:false, reason:'used'};
  if(invite.revoked === true) return {ok:false, reason:'revoked'};
  if(invite.expiresAt != null && Number(invite.expiresAt) <= (nowMs || Date.now())) return {ok:false, reason:'expired'};
  if(!verified) return {ok:false, reason:'unverified'};
  return {ok:true};
}
function slugValid(slug){
  return typeof slug === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
}
function slugify(text){
  var s = String(text || '').toLowerCase().trim()
    .replace(/[أإآا]/g, 'a').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return s || 'page';
}
function pageVisibleToPublic(page){
  return !!(page && page.status === 'published');
}
function featureEnabled(features, key){
  if(!features) return true;
  return features[key] !== false;
}
/* Safe-HTML sanitizer (small, hand-written, no external lib): strips
   script/iframe/form/style, on* attributes, javascript: URLs. */
function sanitizeHtml(html){
  var raw = String(html || '');
  raw = raw.replace(/<script[\s\S]*?<\/script\s*>/gi, '');
  raw = raw.replace(/<style[\s\S]*?<\/style\s*>/gi, '');
  raw = raw.replace(/<\/?(iframe|form|object|embed|link|meta|base|title|svg|math)[^>]*>/gi, '');
  raw = raw.replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  raw = raw.replace(/(href|src)\s*=\s*("javascript:[^"]*"|'javascript:[^']*'|javascript:[^\s>]+)/gi, '$1="#"');
  return raw;
}
function genCode(){
  var chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  function part(n){ var s = ''; for(var i=0;i<n;i++) s += chars[Math.floor(Math.random()*chars.length)]; return s; }
  return 'MG-' + part(4) + '-' + part(4);
}
function shortId(id){ return String(id || '').slice(0, 8); }
function fmtDate(ms){
  if(ms == null) return '—';
  var d = new Date(Number(ms));
  if(isNaN(d.getTime())) return String(ms).slice(0, 16);
  return d.toISOString().slice(0, 16).replace('T', ' ');
}
function fmtDateShort(ms){
  if(ms == null) return '—';
  var d = new Date(Number(ms));
  if(isNaN(d.getTime())) return String(ms).slice(0, 10);
  return d.toISOString().slice(0, 10);
}

/* ---------- Firebase ---------- */
function fbMod(){ return FB.mod; }
function fdoc(coll, id){ return FB.mod.doc(FB.db, coll, id); }
function fcoll(coll){ return FB.mod.collection(FB.db, coll); }

function initFirebase(){
  if(window.MGADMIN_TEST_SEED){ S.testMode = true; return Promise.resolve(false); }
  if(window.MGADMIN_TEST_FB){ var t = window.MGADMIN_TEST_FB; FB.app = t.app || {}; FB.auth = t.auth || {}; FB.db = t.db || {}; FB.mod = t.mod; FB.ready = true; return Promise.resolve(true); }
  if(!window.MG_FIREBASE_CONFIG) return Promise.resolve(false);
  return Promise.all([
    import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js'),
    import('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js'),
    import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js')
  ]).then(function(mods){
    var appMod = mods[0], authMod = mods[1], fsMod = mods[2];
    FB.app = appMod.initializeApp(window.MG_FIREBASE_CONFIG);
    FB.auth = authMod.getAuth(FB.app);
    // Long-polling auto-detect: on networks where the Firestore WebChannel
    // stream is blocked, plain getFirestore() hangs forever (no error).
    // Auto-detect falls back to HTTP long polling when the stream fails.
    try{
      FB.db = fsMod.initializeFirestore(FB.app, { experimentalAutoDetectLongPolling:true });
    }catch(e){
      FB.db = fsMod.getFirestore(FB.app); // already initialized (e.g. double boot)
    }
    FB.mod = Object.assign({}, appMod, authMod, fsMod);
    FB.ready = true;
    // App Check (OFF unless a reCAPTCHA v3 site key is set in firebase-config.js).
    var acKey = window.MG_APP_CHECK_KEY || '';
    if(acKey){
      return import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-check.js').then(function(ac){
        try{
          ac.initializeAppCheck(FB.app, { provider: new ac.ReCaptchaV3Provider(acKey), isTokenAutoRefreshEnabled: true });
        }catch(e){}
        return true;
      }).catch(function(){ return true; });
    }
    return true;
  }).catch(function(){ FB.ready = false; return false; });
}

function checkAdmin(user){
  // Allowlist root of trust: owner (UID + email + verified) OR a claimed
  // invitee with a mg_admins/{uid} doc (matching email, verified, not revoked).
  // A bare Auth account with no mg_admins doc gets NOTHING.
  var email = (user.email || '').toLowerCase();
  if(email === OWNER_EMAIL || user.uid === OWNER_UID){
    if(user.emailVerified === false) return Promise.resolve({role:'owner', isOwner:true, unverified:true});
    return Promise.resolve({role:'owner', isOwner:true});
  }
  if(!FB.ready) return Promise.resolve(null);
  return FB.mod.getDoc(fdoc(COLLS.admins, user.uid)).then(function(snap){
    if(!snap.exists()) return {role:null, isOwner:false, noDoc:true};
    var d = snap.data() || {};
    var check = allowlistCheck(user, d);
    if(!check.ok) return {role:null, isOwner:false, reason:check.reason};
    return {role:'staff', isOwner:false, perms: d.permissions || {}, data:d};
  }).catch(function(err){ return {role:null, isOwner:false, error:(err && err.code) || 'firestore-error'}; });
}

function ensureOwnerAdminDoc(user){
  if((user.email || '').toLowerCase() !== OWNER_EMAIL || !FB.ready) return Promise.resolve();
  return FB.mod.getDoc(fdoc(COLLS.admins, user.uid)).then(function(snap){
    if(!snap.exists()){
      return FB.mod.setDoc(fdoc(COLLS.admins, user.uid), {
        email: user.email, role: 'owner', permissions: {all:true}, revoked:false,
        createdAt: new Date().toISOString(), createdBy: 'bootstrap'
      });
    }
    var d = snap.data() || {};
    if(d.role !== 'owner' || d.revoked === true){
      return FB.mod.setDoc(fdoc(COLLS.admins, user.uid), {
        email: user.email, role: 'owner', revoked:false, updatedAt: new Date().toISOString()
      }, {merge:true});
    }
  }).catch(function(){});
}

/* ---------- device registration (admin app side) ---------- */
function registerMyDevice(){
  if(!FB.ready) return Promise.resolve();
  var ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
  var parsed = parseUA(ua);
  var id = getDeviceId();
  var rec = { deviceId:id, lastSeen:Date.now(), ua:ua, deviceType:parsed.deviceType,
    browser:parsed.browser, os:parsed.os, tz:'', lang:'', blocked:false };
  try{ rec.tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; }catch(e){}
  try{ rec.lang = (typeof navigator !== 'undefined' && (navigator.language || '')) || ''; }catch(e){}
  return FB.mod.getDoc(fdoc(COLLS.devices, id)).then(function(snap){
    if(!snap.exists()){
      rec.firstSeen = Date.now();
      return FB.mod.setDoc(fdoc(COLLS.devices, id), rec).then(function(){ fetchDeviceGeo(id); });
    }
    return FB.mod.setDoc(fdoc(COLLS.devices, id), { lastSeen:rec.lastSeen, ua:rec.ua,
      deviceType:rec.deviceType, browser:rec.browser, os:rec.os, tz:rec.tz, lang:rec.lang }, {merge:true});
  }).catch(function(){});
}
function fetchDeviceGeo(deviceId){
  try{
    if(typeof fetch !== 'function') return;
    fetch('https://ipapi.co/json/', {mode:'cors'}).then(function(r){ return r.json(); }).then(function(j){
      if(!j || !FB.ready) return;
      return FB.mod.setDoc(fdoc(COLLS.devices, deviceId), { ipCity:j.city || '', ipCountry:j.country_name || '' }, {merge:true});
    }).catch(function(){});
  }catch(e){}
}

/* ---------- idle session timeout ---------- */
function armIdleTimer(){
  if(S.idleTimer){ clearInterval(S.idleTimer); S.idleTimer = null; }
  if(!S.user) return;
  var mins = (D && D.settings && D.settings.access && D.settings.access.sessionTimeoutMin) || 30;
  S.lastActivity = Date.now(); S.idleWarned = false;
  function tick(){
    var elapsed = Date.now() - S.lastActivity;
    if(elapsed >= (mins - 1) * 60000 && !S.idleWarned){
      S.idleWarned = true; toast(T('idleWarn'));
    }
    if(elapsed >= mins * 60000){
      clearInterval(S.idleTimer); S.idleTimer = null;
      toast(T('idleOut'));
      signOutUser(true);
    }
  }
  S.idleTimer = setInterval(tick, 15000);
  if(typeof window !== 'undefined' && !S._idleBound){
    S._idleBound = true;
    ['click','keydown','pointerdown'].forEach(function(ev){
      window.addEventListener(ev, function(){ S.lastActivity = Date.now(); S.idleWarned = false; }, {passive:true});
    });
  }
}
function signOutUser(idle){
  var u = S.user;
  writeAudit('auth.logout', idle ? 'idle' : 'manual', {email: u && u.email}, null);
  if(FB.ready && FB.auth){ FB.mod.signOut(FB.auth).catch(function(){}); }
  S.user = null; S.role = null; S.isOwner = false; S.isAdmin = false; S.perms = null;
  if(S.idleTimer){ clearInterval(S.idleTimer); S.idleTimer = null; }
  showLoginView(); resetLoginMsg();
  var em = document.getElementById('login-email'); if(em) em.value = OWNER_EMAIL;
}
function showLoginView(){
  $('#login-view').hidden = false;
  $('#app-view').hidden = true;
}
function resetLoginMsg(){ var m = $('#login-msg'); if(m){ m.textContent = ''; m.className = 'msg'; } }

/* ---------- auto-seed: first verified owner login only ---------- */
function autoSeedDecision(marker){
  return (marker && marker.done === true) ? 'skip' : 'run';
}
function maybeAutoSeed(){
  if(!S.isOwner) return Promise.resolve('not-owner');
  if(!FB.ready) return Promise.resolve('offline');
  return FB.mod.getDoc(fdoc(COLLS.settings, 'seed')).then(function(snap){
    if(autoSeedDecision(snap.exists() ? snap.data() : null) === 'skip') return 'skipped';
    toast(T('seedAutoRunning'));
    // Marker FIRST (reduces races); seedImport is idempotent (setDoc by id).
    return FB.mod.setDoc(fdoc(COLLS.settings, 'seed'),
      {done:false, status:'running', at:new Date().toISOString(), by:S.user.email, version:1}, {merge:true})
    .then(function(){ return seedImport({quiet:true}); })
    .then(function(){
      return FB.mod.setDoc(fdoc(COLLS.settings, 'seed'),
        {done:true, status:'done', at:new Date().toISOString(), by:S.user.email, version:1}, {merge:true});
    }).then(function(){ S.seedMarker = {done:true}; toast(T('seedAutoDone')); return 'done'; });
  }).catch(function(){ return 'error'; });
}

/* ---------- data layer (Firestore or local) ---------- */
function seedData(){
  if(window.MGADMIN_TEST_SEED) return window.MGADMIN_TEST_SEED;
  if(window.MG_SEED) return window.MG_SEED;
  return null;
}
function loadAll(){
  var gen = ++Dgen;
  var seed = seedData();
  if(!FB.ready){
    loadLocalSeed();
    return Promise.resolve();
  }
  var jobs = [];
  ['places','services','categories','partners','ads','sponsored','advertisers','plans',
   'subscriptions','ratings','bookings','trips','users','admins','adStats','audit',
   'devices','accessCodes','accessSessions','codeUses','invites','pages','pageVersions','nearbyServices','requests','orders'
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
    if(gen !== Dgen) return; // superseded by a newer load (timeout + local fallback, or a retry)
    D = emptyData();
    results.forEach(function(pair){ D[pair[0]] = pair[1]; });
    D.languages = (D.settings.languages && D.settings.languages.languages) || [];
    if(!D.languages.length && seed && seed.languages) D.languages = seed.languages;
    if(!D.categories.length && seed && seed.categories) D.categories = seed.categories;
  });
}

/* Local/seed fallback load: instant, never touches the network. Used to
   enter the app when the Firestore load times out; the server load then
   retries in the background. Bumps Dgen so a stale in-flight Firestore
   load cannot overwrite the seed data afterwards. */
function loadLocalSeed(){
  Dgen++;
  D = emptyData();
  var seed = seedData();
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

function collArr(key){ return (D && D[key]) || []; }
function findIn(key, id){
  var c = D && D[key];
  if(!c) return undefined;
  if(Array.isArray(c)) return c.find(function(x){ return x.id === id; });
  return c[id];
}

/* Write with audit. `before` is captured from local data; Firestore write
   uses setDoc (upsert) / deleteDoc. Audit entries are append-only. */
function writeDoc(key, id, data, action){
  if(!canEdit() || !writeAllowed(key, id, action || 'update')){ toast(T('readOnly')); return Promise.reject(new Error('no-permission')); }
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
  if(!canEdit() || !writeAllowed(key, id, 'delete')){ toast(T('readOnly')); return Promise.reject(new Error('no-permission')); }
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
  if(!D) D = emptyData(); // D starts null until loadAll — never throw on an early audit write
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

/* ---------- one-document repair: cairo-tower (2026-11-28) ----------
   The manager saved cairo-tower from the admin BEFORE the import /
   Places-form full-replace fixes landed, so Firestore
   mg_places/cairo-tower still holds the downgraded values
   (coordsVerified 'approximate', prices nulled). The bundle
   (seed-data.js) is correct. This targeted repair runs ONCE per page
   session, chained after the post-login Firestore load, and rewrites
   ONLY that one document — and only the 10 known fields — merged onto
   the live doc so every other field (photos, desc, img, ...) is
   preserved. It is NOT a general reseed: no other document is ever
   touched, and when the doc already matches the seed nothing is
   written at all. Guards: FB.ready only (never in local-seed fallback
   mode), editor permission only (silent skip otherwise), once-flag. */
var CT_REPAIR_FIELDS = ['coordsVerified','lat','lng','coordsSource','priceEg','priceForeign','priceStudent','priceChild','hours','source'];
var ctRepairDone = false;
function ctSame(a, b){
  if(a === undefined) a = null;
  if(b === undefined) b = null;
  if(a === null || b === null) return a === b;
  if(typeof a === 'object' || typeof b === 'object') return JSON.stringify(a) === JSON.stringify(b);
  return a === b;
}
function repairCairoTower(){
  if(ctRepairDone) return Promise.resolve(false);
  ctRepairDone = true; // attempted at most once per page session
  if(!FB.ready) return Promise.resolve(false); // local-seed fallback: no Firestore to write
  if(!canEdit() || !writeAllowed('places','cairo-tower','update')) return Promise.resolve(false); // silent skip: no toast, no failed write
  var seed = seedData();
  var seedRec = seed && seed.places && seed.places.find(function(p){ return p.id === 'cairo-tower'; });
  if(!seedRec) return Promise.resolve(false);
  var seedFields = {};
  CT_REPAIR_FIELDS.forEach(function(f){ seedFields[f] = (seedRec[f] === undefined ? null : seedRec[f]); });
  var existing = findIn('places','cairo-tower');
  if(!existing){
    // Doc missing entirely: write the full seed record.
    return writeDoc('places','cairo-tower', stripId(seedRec), 'place.repair')
      .then(function(){ return true; }).catch(function(){ return false; });
  }
  var differs = CT_REPAIR_FIELDS.some(function(f){ return !ctSame(existing[f], seedFields[f]); });
  if(!differs) return Promise.resolve(false); // already correct: write nothing
  var repaired = Object.assign({}, existing, seedFields); // merge: every other field survives
  return writeDoc('places','cairo-tower', stripId(repaired), 'place.repair')
    .then(function(){ return true; }).catch(function(){ return false; });
}

/* ---------- navigation / i18n ---------- */
function applyI18n(){
  document.documentElement.lang = uiLang;
  document.documentElement.dir = uiLang === 'ar' ? 'rtl' : 'ltr';
  $$('[data-i18n]').forEach(function(el){
    var k = el.getAttribute('data-i18n');
    if(AI[k]) el.textContent = T(k);
  });
  $('#btn-lang-toggle').textContent = uiLang === 'ar' ? '🌐 English' : '🌐 العربية';
}
function showSection(sec){
  if(!canViewSection(sec)){
    var el = $('#sec-' + sec);
    if(el) el.innerHTML = '<div class="card"><p class="msg err">' + esc(T('restricted')) + '</p></div>';
    sec = 'dashboard';
  }
  S.sec = sec;
  $$('#nav button').forEach(function(b){ b.classList.toggle('active', b.getAttribute('data-sec') === sec); });
  $$('.sec').forEach(function(s){ s.hidden = s.id !== 'sec-' + sec; });
  var titles = { dashboard:'📊', places:'📍', import:'📥', categories:'🗂️', services:'🍽️',
    partners:'🤝', ads:'📣', sponsored:'⭐', payment:'💳', languages:'🌍', homepage:'🏠',
    settings:'⚙️', users:'👥', ratings:'💬', trips:'🧳', audit:'📜', bot:'🤖', seed:'🌱',
    devices:'📱', access:'🔑', photos:'🖼️', pages:'📄', security:'🛡️', reports:'📈', requests:'📅', nearbyServices:'🗺️' };
  $('#sec-title').textContent = (titles[sec] || '') + ' ' + T('nav' + sec.charAt(0).toUpperCase() + sec.slice(1));
  var help = $('#sec-help');
  if(help) help.textContent = T('help_' + sec) || '';
  $('#sidebar').classList.remove('open');
  renderSection(sec);
}
function renderSection(sec){
  var fn = { dashboard:renderDashboard, places:renderPlaces, import:renderImport,
    categories:renderCategories, services:renderServices, partners:renderPartners,
    ads:renderAds, sponsored:renderSponsored, payment:renderPayment,
    languages:renderLanguages, homepage:renderHomepage, settings:renderSettings,
    users:renderUsers, ratings:renderRatings, trips:renderTrips, audit:renderAudit,
    bot:renderBot, seed:renderSeed, devices:renderDevices, access:renderAccess,
    photos:renderPhotos, pages:renderPages, security:renderSecurity, reports:renderReports, requests:renderRequests, nearbyServices:renderNearbyServices }[sec];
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
  armIdleTimer();
  registerMyDevice();
}

/* ---------- auth UI ---------- */
function loginFailLockout(){
  var now = Date.now();
  if(S.loginLockedUntil > now) return Math.ceil((S.loginLockedUntil - now) / 1000);
  return 0;
}
function noteLoginFail(){
  S.loginFails++;
  if(S.loginFails >= 3){
    var step = S.loginLockouts || 0; // 0 -> 30s, 1 -> 60s, 2+ -> 120s
    var secs = step === 0 ? 30 : (step === 1 ? 60 : 120);
    S.loginLockedUntil = Date.now() + secs * 1000;
    S.loginFails = 0;
    S.loginLockouts = (S.loginLockouts || 0) + 1;
    return secs;
  }
  return 0;
}
/* ---------- post-login step timeouts + ?debug=1 step log ----------
   Firestore never rejects when its stream is blocked — it just hangs.
   Every post-login step therefore races a 10s timeout; a timeout is
   recorded (not fatal): the login continues with local/seed data. */
var DEBUG_STEPS = (typeof location !== 'undefined' && /[?&]debug=1/.test(location.search));
function debugLog(line){
  try{ console.log('[mg-login] ' + line); }catch(e){}
  try{
    window.MG_LOGIN_LOG = window.MG_LOGIN_LOG || [];
    window.MG_LOGIN_LOG.push(line);
    if(window.MG_LOGIN_LOG.length > 100) window.MG_LOGIN_LOG.shift();
  }catch(e){}
  if(!DEBUG_STEPS) return;
  var p = document.getElementById('debug-panel');
  if(p){ p.hidden = false; var d = document.createElement('div'); d.textContent = line; p.appendChild(d); }
}
function loginStepLog(name, status, ms){
  S.loginSteps.push({step:name, status:status, ms:ms});
  debugLog('[' + ms + 'ms] ' + name + ': ' + status);
}
function withStepTimeout(promise, ms, stepName){
  return Promise.race([
    promise,
    new Promise(function(_, rej){
      setTimeout(function(){ var e = new Error('timeout: ' + stepName); e.code = 'firestore-timeout'; e.step = stepName; rej(e); }, ms);
    })
  ]);
}
/* Red offline banner (top of the app view). Shows which step failed and
   retries the server load on tap. */
function showDbBanner(labelAr){
  S.dbOffline = labelAr;
  var b = document.getElementById('db-banner');
  if(!b) return;
  b.textContent = T('dbOffline') + ': ' + labelAr + ' — الكود firestore-timeout. ' + T('dbOfflineRetry');
  b.hidden = false;
  if(!b._bound){ b._bound = true; b.addEventListener('click', retryServerLoad); }
}
function hideDbBanner(){
  S.dbOffline = null;
  var b = document.getElementById('db-banner');
  if(b) b.hidden = true;
}
function retryServerLoad(){
  var b = document.getElementById('db-banner');
  if(b) b.textContent = T('loginStepData') + '…';
  loadAll().then(function(){
    hideDbBanner();
    renderSection(S.sec);
    toast(T('saved'));
  });
}
function afterLoginSuccess(user, res){
  S.user = user; S.role = res.role; S.isOwner = !!res.isOwner; S.isAdmin = true;
  S.perms = res.perms || (S.isOwner ? null : {});
  S.enteredUid = user.uid; // marks this login as entered (single-flight guard)
  S.loginFails = 0; S.loginLockedUntil = 0; S.loginLockouts = 0;
  S.dbOffline = null; S.loginSteps = [];
  var msg = document.getElementById('login-msg');
  var t0 = Date.now();
  var total = 5;
  var failedStep = null; // {label, code} — first step that timed out
  var dataOk = false;
  var offline = false; // set once a Firestore step times out: skip the rest
  function showStep(i, key){
    if(msg) showMsg(msg, T('loginStep' + key) + ' (' + i + '/' + total + ')…');
    debugLog('step ' + i + '/' + total + ': ' + key + ' started');
  }
  function runStep(i, key, labelAr, fn){
    if(offline){
      // Same blocked network: do not burn another 10s. The audit still
      // records locally (its Firestore write hangs in the background).
      loginStepLog(key, 'skipped-offline', 0);
      if(key === 'Audit') writeAudit('auth.login', 'mg_admins/' + user.uid, null, {email:user.email, role:res.role});
      return Promise.resolve(false);
    }
    showStep(i, key);
    var s = Date.now();
    return withStepTimeout(fn(), 10000, key).then(function(){
      loginStepLog(key, 'ok', Date.now() - s);
      return true;
    }).catch(function(err){
      loginStepLog(key, 'timeout', Date.now() - s);
      offline = true;
      if(!failedStep) failedStep = {label: labelAr, code: (err && err.code) || 'firestore-timeout'};
      return false;
    });
  }
  return runStep(1, 'Owner', T('loginStepOwner'), function(){ return ensureOwnerAdminDoc(user); })
    .then(function(){ return runStep(2, 'Device', T('loginStepDevice'), function(){ return registerMyDevice(); }); })
    .then(function(){
      return runStep(3, 'Data', T('loginStepData'), function(){ return loadAll(); }).then(function(ok){
        dataOk = ok;
        if(!ok) return loadLocalSeed(); // enter with local/seed data now
        return repairCairoTower(); // one-document cairo-tower repair (no-op when already correct)
      });
    })
    .then(function(){ return runStep(4, 'Audit', T('loginStepAudit'), function(){ writeAudit('auth.login', 'mg_admins/' + user.uid, null, {email:user.email, role:res.role}); }); })
    .then(function(){
      showStep(5, 'Open');
      // Watchdog: if the app view is still not visible 6s after step 5
      // started, print the stuck step on screen (red) with the last 5
      // debug lines + the code, instead of hanging silently.
      var wd = setTimeout(function(){
        var lv = document.getElementById('login-view');
        if(lv && !lv.hidden){
          var lines = (window.MG_LOGIN_LOG || []).slice(-5).join('\n');
          var m = document.getElementById('login-msg');
          if(m) showMsg(m, 'تعذّر فتح لوحة الإدارة — الكود enterapp-timeout\n' + lines, 'err');
          debugLog('WATCHDOG: login-view still visible 6s after step 5 — code enterapp-timeout');
        }
      }, 6000);
      try{
        enterApp();
      }catch(e){
        debugLog('enterApp ERROR: ' + (e && e.message));
        // Force the entered state so the panel still appears even if a
        // render step inside enterApp threw.
        try{
          var lv2 = document.getElementById('login-view'); if(lv2) lv2.hidden = true;
          var av2 = document.getElementById('app-view'); if(av2) av2.hidden = false;
        }catch(e2){}
      }
      var av = document.getElementById('app-view');
      if(av && !av.hidden) clearTimeout(wd);
      armIdleTimer();
      if(failedStep) showDbBanner(failedStep.label);
      debugLog('enterApp done; login-view hidden=' + (document.getElementById('login-view') || {}).hidden + '; app-view hidden=' + (av || {}).hidden);
      debugLog('login done in ' + (Date.now() - t0) + 'ms; serverOk=' + dataOk + '; failedStep=' + (failedStep ? failedStep.label : 'none'));
      // Defer everything else to the next task so the browser paints
      // the app view FIRST (step 5 was stuck on a busy main thread).
      setTimeout(function(){
        if(!dataOk){
          setTimeout(function(){
            loadAll().then(function(){
              repairCairoTower(); // first attempt after a timed-out login load
              if(S.user){ hideDbBanner(); renderSection(S.sec); }
            });
          }, 5000);
        }
        // Auto-seed ONLY after a clearly successful connection — never blocks login.
        if(dataOk) maybeAutoSeed();
      }, 0);
      return Promise.resolve();
    })
    .catch(function(err){ S.enteredUid = null; throw err; });
}
function showVerifyPanel(user){
  var msg = $('#login-msg');
  showMsg(msg, T('verifyRequired'), 'err');
  var panel = $('#verify-panel');
  if(panel){
    panel.hidden = false;
    var btn = $('#btn-send-verify');
    if(btn) btn.onclick = function(){
      FB.mod.sendEmailVerification(user).then(function(){ showMsg(msg, T('verifySent'), 'ok'); })
        .catch(function(){ showMsg(msg, T('verifyFail'), 'err'); });
    };
  }
}
function showClaimPanel(user){
  var msg = $('#login-msg');
  showMsg(msg, T('claimNote'), 'err');
  var panel = $('#claim-panel');
  if(panel){
    panel.hidden = false;
    var btn = $('#btn-claim');
    if(btn) btn.onclick = function(){ claimInvite(user); };
  }
}
/* ---------- login error handling ----------
   Sign-in errors are distinguished by code. ONLY a real credential
   failure (wrong email/password) counts toward the lockout and shows
   the generic message (no account enumeration). Post-login failures
   (checkAdmin / afterLoginSuccess: loadAll, audit, device) show a
   specific Arabic message WITH the error code, and never count toward
   the lockout. */
function errCodeOf(err){
  if(!err) return '';
  if(typeof err === 'string') return err;
  return err.code || err.message || '';
}
function signInErrText(err){
  var code = errCodeOf(err);
  if(code === 'auth/too-many-requests') return T('loginErrTooMany') + ' — ' + code;
  if(code === 'auth/network-request-failed') return T('loginErrNetwork') + ' — ' + code;
  if(code === 'auth/user-disabled') return T('loginErrDisabled') + ' — ' + code;
  if(code === 'auth/operation-not-allowed') return T('loginErrOpNotAllowed') + ' — ' + code;
  if(code === 'auth/invalid-email') return T('loginErrInvalidEmail') + ' — ' + code;
  if(code === 'auth-timeout') return T('loginErrTimeout') + ' — ' + code;
  return T('loginErrUnknown') + (code ? ' — ' + code : '');
}
function postLoginErrText(err){
  var code = errCodeOf(err);
  if(code === 'permission-denied' || code === 'firestore/permission-denied') return T('loginErrPermDenied') + ' — ' + code;
  if(code === 'unavailable' || code === 'firestore/unavailable') return T('loginErrUnavailable') + ' — ' + code;
  if(code === 'auth/network-request-failed') return T('loginErrNetwork') + ' — ' + code;
  return T('loginErrPostLogin') + (code ? ' — ' + code : '');
}
function setConnStatus(state){
  var el = $('#conn-status');
  if(!el) return;
  if(state === 'online'){ el.textContent = T('connOnline'); el.style.color = '#15803d'; el.style.cursor = ''; el.onclick = null; }
  else if(state === 'offline'){ el.textContent = T('connOffline'); el.style.color = '#b91c1c'; el.style.cursor = 'pointer'; el.title = 'اضغط لإعادة المحاولة'; el.onclick = function(){ location.reload(); }; }
  else { el.textContent = T('connChecking'); el.style.color = ''; el.style.cursor = ''; el.onclick = null; }
}
/* Sign-in with a hard timeout: on some networks the Identity Toolkit
   request never returns and the login button looks dead. After 15s
   reject with code 'auth-timeout' (a network failure, never counted
   toward the lockout). If the real sign-in settles later, the
   onAuthStateChanged path still completes the login. */
function signInWithTimeout(auth, email, pass, ms){
  return Promise.race([
    FB.mod.signInWithEmailAndPassword(auth, email, pass),
    new Promise(function(_, rej){
      setTimeout(function(){ var e = new Error('timeout'); e.code = 'auth-timeout'; rej(e); }, ms);
    })
  ]);
}
function bindAuth(){
  $('#btn-login').addEventListener('click', function(){
    var email = $('#login-email').value.trim();
    var pass = $('#login-pass').value;
    var msg = $('#login-msg');
    var btn = $('#btn-login');
    if(S.signingIn) return; // a sign-in is already in flight — no parallel attempt
    if(!FB.ready){ showMsg(msg, T('fbUnavailable'), 'err'); return; }
    var locked = loginFailLockout();
    if(locked){ showMsg(msg, T('loginLocked') + ' — ' + locked + 's', 'err'); return; }
    S.signingIn = true;
    if(btn) btn.disabled = true;
    showMsg(msg, T('loginSigningIn')); // immediate feedback — the button never looks dead
    signInWithTimeout(FB.auth, email, pass, 15000).then(function(cred){
      return checkAdmin(cred.user).then(function(res){
        if(!res || !res.role){
          S.signingIn = false; if(btn) btn.disabled = false;
          if(res && res.error){ FB.mod.signOut(FB.auth); showMsg(msg, postLoginErrText(res.error), 'err'); return; }
          if(res && res.unverified){ showVerifyPanel(cred.user); return; }
          if(res && res.noDoc){ showClaimPanel(cred.user); return; }
          FB.mod.signOut(FB.auth);
          showMsg(msg, T('accessDenied'), 'err');
          return;
        }
        return afterLoginSuccess(cred.user, res).then(function(){
          S.signingIn = false;
        }).catch(function(err){
          S.signingIn = false; if(btn) btn.disabled = false;
          // Signed in OK, but completing the admin sign-in failed
          // (e.g. loadAll denied because the rules are not published).
          // Specific reason + code, NOT counted as a failed login.
          showMsg(msg, postLoginErrText(err), 'err');
          var av = $('#app-view');
          if(av && av.hidden){ FB.mod.signOut(FB.auth); }
        });
      });
    }).catch(function(err){
      S.signingIn = false; if(btn) btn.disabled = false;
      // Sign-in failure ONLY (post-login errors are handled above).
      // Multi-factor (TOTP) challenge?
      if(err && err.code === 'auth/multi-factor-auth-required' && err.resolver){
        S.mfaResolver = err.resolver;
        var totp = $('#totp-panel');
        if(totp){ totp.hidden = false; }
        showMsg(msg, T('totpChallenge'), 'err');
        return;
      }
      var code = err && err.code;
      if(code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found'){
        // Real credential failure only: generic message (no account
        // enumeration) + lockout count.
        var secs = noteLoginFail();
        showMsg(msg, secs ? (T('loginLocked') + ' — ' + secs + 's. ' + T('loginLockedNote')) : T('wrongCreds'), 'err');
        return;
      }
      // Any other sign-in error: specific message + code, NOT counted
      // toward the lockout.
      showMsg(msg, signInErrText(err), 'err');
    });
  });
  var totpBtn = $('#btn-totp-verify');
  if(totpBtn) totpBtn.addEventListener('click', function(){
    var code = ($('#totp-code').value || '').trim();
    var msg = $('#login-msg');
    var resolver = S.mfaResolver;
    if(!resolver || !FB.mod.TotpMultiFactorGenerator){ showMsg(msg, T('totpUnavailable'), 'err'); return; }
    try{
      var hint = resolver.hints && resolver.hints[0];
      var assertion = FB.mod.TotpMultiFactorGenerator.assertionForSignIn(hint.uid, code);
      resolver.resolveSignIn(assertion).then(function(cred){
        return checkAdmin(cred.user).then(function(res){
          if(!res || !res.role){
            if(res && res.error){ FB.mod.signOut(FB.auth); showMsg(msg, postLoginErrText(res.error), 'err'); return; }
            FB.mod.signOut(FB.auth); showMsg(msg, T('accessDenied'), 'err'); return;
          }
          return afterLoginSuccess(cred.user, res).catch(function(err){
            showMsg(msg, postLoginErrText(err), 'err');
            var av = $('#app-view');
            if(av && av.hidden){ FB.mod.signOut(FB.auth); }
          });
        });
      }).catch(function(){ showMsg(msg, T('totpFail'), 'err'); });
    }catch(e){ showMsg(msg, T('totpUnavailable'), 'err'); }
  });
  $('#btn-forgot').addEventListener('click', function(){
    var email = $('#login-email').value.trim();
    var msg = $('#login-msg');
    if(!email){ showMsg(msg, T('resetGeneric'), 'ok'); return; }
    if(!FB.ready){ showMsg(msg, T('resetGeneric'), 'ok'); return; }
    // ALWAYS the same generic message — never reveal whether the account exists.
    FB.mod.sendPasswordResetEmail(FB.auth, email).then(function(){
      showMsg(msg, T('resetGeneric'), 'ok');
    }).catch(function(){ showMsg(msg, T('resetGeneric'), 'ok'); });
  });
  $('#btn-logout').addEventListener('click', function(){ signOutUser(false); });
  var actLink = $('#link-activate');
  if(actLink) actLink.addEventListener('click', function(e){
    e.preventDefault();
    var p = $('#activate-panel'); if(p) p.hidden = false;
    var lp = $('#login-panel'); if(lp) lp.hidden = true;
  });
  var actBack = $('#btn-activate-back');
  if(actBack) actBack.addEventListener('click', function(){
    var p = $('#activate-panel'); if(p) p.hidden = true;
    var lp = $('#login-panel'); if(lp) lp.hidden = false;
  });
  var actCheck = $('#btn-invite-check');
  if(actCheck) actCheck.addEventListener('click', function(){ checkInviteForActivation(); });
  var actCreate = $('#btn-create-account');
  if(actCreate) actCreate.addEventListener('click', function(){ createAccountFromInvite(); });
}
/* Load the login-screen settings (hideForgotPassword) before sign-in. */
function loadLoginSettings(){
  if(!FB.ready) return Promise.resolve();
  return FB.mod.getDoc(fdoc(COLLS.settings, 'access')).then(function(snap){
    var d = snap.exists() ? snap.data() : {};
    S.hideForgot = d.hideForgotPassword === true;
    var btn = $('#btn-forgot');
    if(btn) btn.style.display = S.hideForgot ? 'none' : '';
  }).catch(function(){});
}
/* Invite activation: FIRST verify a valid invite exists for the email;
   ONLY then show the password form. */
function checkInviteForActivation(){
  var email = ($('#invite-email').value || '').trim().toLowerCase();
  var code = ($('#invite-code').value || '').trim();
  var msg = $('#activate-msg');
  if(!email || !code){ showMsg(msg, T('inviteInvalid'), 'err'); return; }
  if(!FB.ready){ showMsg(msg, T('fbUnavailable'), 'err'); return; }
  FB.mod.getDoc(fdoc(COLLS.invites, code)).then(function(snap){
    if(!snap.exists()){ showMsg(msg, T('inviteInvalid'), 'err'); return; }
    var inv = snap.data() || {}; inv.id = snap.id;
    var v = validateInviteClaim(inv, email, true, Date.now());
    if(!v.ok){ showMsg(msg, T('inviteInvalid'), 'err'); return; }
    S._invite = inv;
    showMsg(msg, T('inviteValid'), 'ok');
    var pf = $('#activate-pass-form'); if(pf) pf.hidden = false;
  }).catch(function(){ showMsg(msg, T('inviteInvalid'), 'err'); });
}
function createAccountFromInvite(){
  var email = ($('#invite-email').value || '').trim().toLowerCase();
  var pass = $('#invite-pass').value || '';
  var msg = $('#activate-msg');
  if(!S._invite){ showMsg(msg, T('inviteInvalid'), 'err'); return; }
  if(pass.length < 12){ showMsg(msg, T('passwordShort'), 'err'); return; }
  if(!FB.ready){ showMsg(msg, T('fbUnavailable'), 'err'); return; }
  FB.mod.createUserWithEmailAndPassword(FB.auth, email, pass).then(function(cred){
    return FB.mod.sendEmailVerification(cred.user).then(function(){
      showMsg(msg, T('accountCreated'), 'ok');
      var pf = $('#activate-pass-form'); if(pf) pf.hidden = true;
    });
  }).catch(function(e){
    showMsg(msg, T('wrongCreds') + (e && e.code ? ' (' + e.code + ')' : ''), 'err');
  });
}
/* Claim an invite after sign-in (verified account, no mg_admins doc yet). */
function claimInvite(user){
  var code = ($('#claim-code').value || '').trim();
  var msg = $('#login-msg');
  if(!code || !FB.ready){ showMsg(msg, T('inviteInvalid'), 'err'); return; }
  FB.mod.getDoc(fdoc(COLLS.invites, code)).then(function(snap){
    if(!snap.exists()){ showMsg(msg, T('inviteInvalid'), 'err'); return; }
    var inv = snap.data() || {}; inv.id = snap.id;
    var v = validateInviteClaim(inv, (user.email || '').toLowerCase(), user.emailVerified === true, Date.now());
    if(!v.ok){ showMsg(msg, T('inviteInvalid'), 'err'); return; }
    var batch = FB.mod.writeBatch(FB.db);
    batch.set(fdoc(COLLS.admins, user.uid), { email:user.email, role:'staff',
      permissions: inv.permissions || {}, revoked:false, invitedBy: inv.createdBy || null,
      inviteId: code, createdAt: new Date().toISOString() });
    // Rules allow the claimer to change ONLY used/usedBy on the invite.
    batch.update(fdoc(COLLS.invites, code), { used:true, usedBy:user.uid });
    return batch.commit().then(function(){
      writeAudit('invite.claim', COLLS.invites + '/' + code, null, {by:user.email});
      showMsg(msg, T('claimDone'), 'ok');
      return checkAdmin(user).then(function(res){
        if(res && res.role) return afterLoginSuccess(user, res);
      });
    });
  }).catch(function(){ showMsg(msg, T('inviteInvalid'), 'err'); });
}
/* TOTP enrollment (owner, from the Security screen). Guarded: if the
   multi-factor SDK path is missing, report it plainly instead of faking it. */
function enrollTotpStart(){
  if(!FB.ready || !S.user){ toast(T('fbUnavailable')); return Promise.resolve(false); }
  if(!FB.mod.multiFactor || !FB.mod.TotpMultiFactorGenerator){ toast(T('totpUnavailable')); return Promise.resolve(false); }
  try{
    var session = FB.mod.multiFactor(S.user).getSession();
    return Promise.resolve(session).then(function(sess){
      return FB.mod.TotpMultiFactorGenerator.generateSecret(sess);
    }).then(function(secret){
      S.totpSecret = secret;
      var el = $('#totp-secret'); if(el) el.textContent = secret.secretKey || '';
      var qr = $('#totp-uri'); if(qr) qr.textContent = secret.generateQrCodeUrl ? secret.generateQrCodeUrl() : '';
      var panel = $('#totp-enroll-panel'); if(panel) panel.hidden = false;
      return true;
    }).catch(function(){ toast(T('totpUnavailable')); return false; });
  }catch(e){ toast(T('totpUnavailable')); return Promise.resolve(false); }
}
function enrollTotpFinish(){
  var code = ($('#totp-enroll-code').value || '').trim();
  if(!S.totpSecret){ toast(T('totpUnavailable')); return; }
  try{
    var assertion = FB.mod.TotpMultiFactorGenerator.assertionForEnrollment(S.totpSecret, code);
    FB.mod.multiFactor(S.user).enroll(assertion, 'authenticator').then(function(){
      toast(T('totpEnrolled'));
      writeAudit('security.totp-enroll', 'mg_admins/' + S.user.uid, null, {email:S.user.email});
      renderSection('security');
    }).catch(function(){ toast(T('totpFail')); });
  }catch(e){ toast(T('totpUnavailable')); }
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
    '<div class="stat"><b>'+D.users.length+'</b><span>'+esc(T('accounts'))+'</span></div>' +
    '<div class="stat"><b>'+D.users.filter(function(u){return userBlocked(u);}).length+'</b><span>'+esc(T('blocked'))+'</span></div>' +
    '<div class="stat"><b>'+D.trips.length+'</b><span>'+esc(T('savedTrips'))+'</span></div>' +
    '<div class="stat"><b>'+D.places.filter(function(p){return p.featured;}).length+'</b><span>'+esc(T('featured'))+'</span></div>' +
    '<div class="stat"><b>'+D.places.filter(function(p){return (p.photos||[]).length;}).length+'/'+places.length+'</b><span>'+esc(T('photosCoverage'))+'</span></div>' +
    '<div class="stat"><b>'+D.ratings.filter(function(r){return r.visible===false;}).length+'</b><span>'+esc(T('pendingRatings'))+'</span></div>' +
    '<div class="stat"><b>'+D.ads.filter(function(a){return a.active!==false;}).length+'</b><span>'+esc(T('activeAds'))+'</span></div>' +
    '<div class="stat"><b>'+D.admins.filter(function(a){return a.role==='staff';}).length+'</b><span>'+esc(T('staffCount'))+'</span></div>' +
    '<div class="stat"><b>'+D.devices.filter(function(d){return d.blocked===true;}).length+'</b><span>'+esc(T('blockedDevices'))+'</span></div>' +
    '<div class="stat"><b>'+(S.seedMarker && S.seedMarker.done ? esc(T('seedDone2')) : esc(T('seedNotDone')))+'</b><span>'+esc(T('seedStatus'))+'</span></div>' +
    '</div>' +
    '<div class="card"><h3>'+esc(T('quickActions'))+'</h3><div class="row">' +
      '<button class="btn primary" data-go="places">'+esc(T('addPlace'))+'</button>' +
      '<button class="btn" data-go="pages">'+esc(T('newPage'))+'</button>' +
      '<button class="btn" data-go="users">'+esc(T('newInvite'))+'</button>' +
      '<button class="btn" data-go="ads">'+esc(T('newAd'))+'</button>' +
      '<button class="btn" data-go="seed">'+esc(T('seedStatus'))+'</button>' +
    '</div></div>' +
    '<div class="grid c2"><div class="card"><h3>'+esc(T('byCat'))+'</h3>' +
      cats.map(function(c){ return '<div class="row" style="justify-content:space-between"><span>'+esc(L(c.name)||c.id)+'</span><b>'+(byCat[c.id]||0)+'</b></div>'; }).join('') +
    '</div><div class="card"><h3>'+esc(T('byGov'))+'</h3>' +
      Object.keys(byGov).sort(function(a,b){return byGov[b]-byGov[a];}).slice(0,12).map(function(g){
        return '<div class="row" style="justify-content:space-between"><span>'+esc(g)+'</span><b>'+byGov[g]+'</b></div>';
      }).join('') +
    '</div></div>' +
    '<div class="card"><h3>'+esc(T('recentAudit'))+'</h3>' +
      (recent.length ? '<div class="table-wrap"><table><tr><th>'+esc(T('date'))+'</th><th>'+esc(T('by'))+'</th><th>'+esc(T('action'))+'</th><th>'+esc(T('target'))+'</th></tr>' +
        recent.map(function(a){ return '<tr><td>'+esc((a.at||'').slice(0,16).replace('T',' '))+'</td><td>'+esc(a.byEmail||a.by||'')+'</td><td>'+esc(a.action||'')+'</td><td dir="ltr">'+esc(a.target||'')+'</td></tr>'; }).join('') + '</table></div>'
      : '<p class="muted">'+esc(T('noData'))+'</p>') +
    '</div>';
  $$('#sec-dashboard [data-go]').forEach(function(b){
    b.addEventListener('click', function(){ showSection(b.getAttribute('data-go')); });
  });
}

/* ---------- places ---------- */
/* Preservation helpers (Cairo Tower fix): a blank value in a form or an
   imported row means "no change", never "delete the existing value".
   isEmptyVal: null / ''. isEmptyBi: a {ar,en} object with both sides empty
   (strings or empty arrays, e.g. nearby). */
function isEmptyVal(v){ return v == null || v === ''; }
function isEmptyBi(v){
  if(!v) return true;
  function e(x){ return x == null || x === '' || (Array.isArray(x) && !x.length); }
  return e(v.ar) && e(v.en);
}
/* Fill every blank field of a normalized import row from the existing
   record (coordsVerified, prices, hours, source, photos, ...). Only
   genuinely NEW records keep the defaults. */
function fillBlanksFrom(norm, ex){
  if(!ex) return norm;
  Object.keys(norm).forEach(function(k){
    var nv = norm[k], ev = ex[k];
    if(ev == null) return;
    if(nv == null || nv === ''){ norm[k] = ev; return; }
    if(typeof nv === 'object'){
      if(Array.isArray(nv)){ if(!nv.length && Array.isArray(ev) && ev.length) norm[k] = ev; return; }
      if(isEmptyBi(nv) && !isEmptyBi(ev)) norm[k] = ev;
    }
  });
  return norm;
}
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
    '<div><label>'+esc(T('coordsVerified'))+'</label><select data-f="coordsVerified">'
      + '<option value="">—</option>'
      + '<option value="verified"'+(p.coordsVerified==='verified'?' selected':'')+'>'+esc(T('verified'))+'</option>'
      + '<option value="approximate"'+(p.coordsVerified==='approximate'?' selected':'')+'>'+esc(T('approximate'))+'</option>'
      + '<option value="none"'+(p.coordsVerified==='none'?' selected':'')+'>'+esc(T('noCoords'))+'</option>'
      + '</select></div>' +
    tx(T('mapsLink'), 'mapsLink') + tx(T('address'), 'address') + tx(T('coordsSource'), 'coordsSource') +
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
    /* Snapshot what the form actually loaded, so the save can tell a field
       the user deliberately cleared (loaded non-empty) from a field the
       form never carried (loaded empty) — the latter must not clobber. */
    S.placeFormLoaded = JSON.parse(JSON.stringify(p || {}));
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
      if(isNew){
        /* A new place with no explicit verification state: coords are
           approximate when given, absent when not (same rule as import). */
        if(!obj.coordsVerified) obj.coordsVerified = (obj.lat != null ? 'approximate' : 'none');
      } else {
        /* Edit = merge, not replace: fields the form does not emit (e.g.
           the legacy img) survive, and a field the form never loaded must
           not silently reset an existing value. */
        var existing = findIn('places', obj.id) || {};
        var loaded = S.placeFormLoaded || {};
        obj = Object.assign({}, existing, obj);
        /* coordsVerified blank is never a valid value — keep the existing. */
        if(isEmptyVal(obj.coordsVerified) && !isEmptyVal(existing.coordsVerified)) obj.coordsVerified = existing.coordsVerified;
        ['priceEg','priceForeign','priceStudent','priceChild','source','coordsSource','mapsLink','address','photoQuery','lat','lng','rating','reviews'].forEach(function(k){
          if(isEmptyVal(obj[k]) && isEmptyVal(loaded[k]) && !isEmptyVal(existing[k])) obj[k] = existing[k];
        });
        ['name','city','gov','hours','duration','season','transport','desc'].forEach(function(k){
          if(isEmptyBi(obj[k]) && isEmptyBi(loaded[k]) && !isEmptyBi(existing[k])) obj[k] = existing[k];
        });
        if(isEmptyBi(obj.nearby) && isEmptyBi(loaded.nearby) && !isEmptyBi(existing.nearby)) obj.nearby = existing.nearby;
        if(!obj.photos.length && !(loaded.photos||[]).length && (existing.photos||[]).length){
          obj.photos = existing.photos;
          obj.photo = existing.photo || (existing.photos[0] && existing.photos[0].url) || '';
        }
        if(isEmptyVal(obj.photo) && !isEmptyVal(existing.photo)) obj.photo = existing.photo;
      }
      writeDoc('places', obj.id, stripId(obj), isNew ? 'create' : 'update').then(function(){
        toast(T('saved')); S.editing = null; S.placeFormLoaded = null; renderPlaces();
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
    '<div class="table-wrap"><table><tr><th><input type="checkbox" id="sel-all"></th><th>'+esc(T('placeId'))+'</th><th>'+esc(T('name'))+'</th><th>'+esc(T('gov'))+'</th><th>'+esc(T('category'))+'</th><th>'+esc(T('priceEg'))+'</th><th>'+esc(T('featured'))+'</th><th>'+esc(T('coordsVerified'))+'</th><th>'+esc(T('actions'))+'</th></tr>' +
    rows.map(function(p){
      return '<tr><td><input type="checkbox" class="sel" value="'+escAttr(p.id)+'"></td>' +
        '<td dir="ltr">'+esc(p.id)+'</td><td>'+esc(L(p.name))+'</td><td>'+esc(p.gov&&p.gov.ar||'')+'</td>' +
        '<td>'+esc(p.cat||'')+'</td><td>'+(p.priceEg==null?'—':fmt(p.priceEg))+'</td>' +
        '<td>'+(p.featured?'⭐':'')+'</td>' +
        '<td>'+(p.coordsVerified==='verified'?'✓ '+esc(T('verified')):p.coordsVerified==='approximate'?'≈ '+esc(T('approximate')):'—')+'</td>' +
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
  if(r.coordsVerified && ['verified','approximate','none'].indexOf(String(r.coordsVerified).trim()) < 0) errs.push(T('errBadCoordsVerified'));
  return errs;
}
/* rowToPlace(r, ex): normalize one import row. ex = the existing record
   for this id (or null for a new place). A blank cell means "no change":
   every blank field is filled from ex, so re-importing a row that only
   updates the name can never downgrade coordsVerified or null the prices
   (the Cairo Tower bug: blank coordsVerified defaulted to 'approximate'). */
function rowToPlace(r, ex){
  function num(v){ return v === '' || v == null ? null : Number(v); }
  function bi(ar, en){ return {ar: ar||'', en: en||''}; }
  var out = {
    id: String(r.id||'').trim(), cat: (r.cat && String(r.cat).trim()) || (ex ? ex.cat : null) || 'cultural',
    gov: bi(r.gov_ar, r.gov_en), city: bi(r.city_ar, r.city_en),
    name: bi(r.name_ar, r.name_en), desc: bi(r.desc_ar, r.desc_en),
    rating: num(r.rating), reviews: num(r.reviews),
    priceEg: num(r.priceEg), priceForeign: num(r.priceForeign),
    priceStudent: num(r.priceStudent), priceChild: num(r.priceChild),
    hours: bi(r.hours_ar, r.hours_en), duration: bi(r.duration_ar, r.duration_en),
    season: bi(r.season_ar, r.season_en), transport: bi(r.transport_ar, r.transport_en),
    nearby: { ar: r.nearby_ar ? String(r.nearby_ar).split('|').map(function(s){return s.trim();}).filter(Boolean) : [],
              en: r.nearby_en ? String(r.nearby_en).split('|').map(function(s){return s.trim();}).filter(Boolean) : [] },
    lat: num(r.lat), lng: num(r.lng),
    coordsVerified: (function(){
      var v = String(r.coordsVerified||'').trim(); if(v) return v;
      var hasLat = r.lat !== '' && r.lat != null, hasLng = r.lng !== '' && r.lng != null;
      var latChanged = hasLat && ex && Number(r.lat) !== ex.lat;
      var lngChanged = hasLng && ex && Number(r.lng) !== ex.lng;
      /* Same coords (or none given) -> keep the existing verification;
         new/different coords -> approximate; new place -> old default. */
      if(ex && ex.coordsVerified && !latChanged && !lngChanged) return ex.coordsVerified;
      return (hasLat || (ex && ex.lat != null)) ? 'approximate' : 'none';
    })(),
    coordsSource: r.coordsSource||'', address: r.address||'', mapsLink: r.mapsLink||'',
    source: r.source||'', photoQuery: r.photoQuery||'',
    featured: (function(){
      if(r.featured === '' || r.featured == null) return ex ? !!ex.featured : false;
      return String(r.featured).toLowerCase() === 'true' || r.featured === true;
    })(),
    photo: r.photo||'', photos: r.photo ? [{url:r.photo, author:r.photoAuthor||'', license:r.photoLicense||'', source:r.photoSource||''}] : []
  };
  return fillBlanksFrom(out, ex);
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
    + serviceImportHTML() +
    (rows ? '<div class="card"><h3>'+esc(T('preview'))+' — '+esc(T('rowsOk'))+': '+ok.length+' • '+esc(T('rowsBad'))+': '+bad.length+'</h3>' +
      '<div class="table-wrap"><table><tr><th>#</th><th>'+esc(T('placeId'))+'</th><th>'+esc(T('name'))+'</th><th>'+esc(T('category'))+'</th><th>'+esc(T('status'))+'</th></tr>' +
      rows.slice(0, 100).map(function(r, i){
        return '<tr'+(r._errs.length?' class="err-row"':'')+'><td>'+(i+1)+'</td><td dir="ltr">'+esc(r.id||'')+'</td><td>'+esc(r.name_ar||r.name_en||'')+'</td><td>'+esc(r.cat||'')+'</td><td>'+(r._errs.length?esc(r._errs.join('؛ ')):'✓')+'</td></tr>';
      }).join('') + '</table></div>' +
      (rows.length > 100 ? '<p class="muted small">… '+rows.length+' rows total</p>' : '') +
      '<div class="row" style="margin-top:10px"><button class="btn primary" id="btn-do-import" '+(canEdit() && ok.length ? '' : 'disabled')+'>'+esc(T('importNow'))+' ('+ok.length+')</button>' +
      '<button class="btn" id="btn-clear-import">'+esc(T('cancel'))+'</button></div></div>' : '');
  $('#btn-tpl-csv').onclick = function(){
    var header = 'id,cat,gov_ar,gov_en,city_ar,city_en,name_ar,name_en,desc_ar,desc_en,rating,reviews,priceEg,priceForeign,priceStudent,priceChild,hours_ar,hours_en,duration_ar,duration_en,season_ar,season_en,transport_ar,transport_en,lat,lng,coordsVerified,coordsSource,address,mapsLink,source,photoQuery,featured,photo,photoAuthor,photoLicense,photoSource';
    var ex = 'giza-pyramids,cultural,الجيزة,Giza,الجيزة,Giza,أهرامات الجيزة,Giza Pyramids,أشهر معالم مصر,The most famous landmark of Egypt,4.9,52000,60,600,300,0,يومياً 8 ص – 5 م,Daily 8 AM – 5 PM,3 ساعات,3 hours,أكتوبر – أبريل,October – April,مترو الجيزة ثم تاكسي,Metro to Giza then taxi,29.9792,31.1342,verified,map.geocode,,,Ministry of Tourism and Antiquities,Giza Pyramids Egypt,false,,,';
    download('masrguide-template.csv', '\ufeff' + header + '\n' + ex + '\n', 'text/csv;charset=utf-8');
  };
  $('#btn-tpl-json').onclick = function(){
    download('masrguide-template.json', JSON.stringify([{id:'giza-pyramids',cat:'cultural',gov_ar:'الجيزة',gov_en:'Giza',city_ar:'الجيزة',city_en:'Giza',name_ar:'أهرامات الجيزة',name_en:'Giza Pyramids',priceEg:60,priceForeign:600,lat:29.9792,lng:31.1342,coordsVerified:'verified',coordsSource:'map.geocode',address:'',mapsLink:''}], null, 1), 'application/json');
  };
  $('#btn-exp-csv').onclick = function(){ exportPlacesCSV(); };
  $('#btn-exp-json').onclick = function(){ download('masrguide-places.json', JSON.stringify(D.places, null, 1), 'application/json'); };
  bindServiceImport();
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
      var p = rowToPlace(r, findIn('places', String(r.id||'').trim()));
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
  var headers = ['id','cat','gov_ar','gov_en','city_ar','city_en','name_ar','name_en','desc_ar','desc_en','rating','reviews','priceEg','priceForeign','priceStudent','priceChild','hours_ar','hours_en','duration_ar','duration_en','season_ar','season_en','transport_ar','transport_en','lat','lng','coordsVerified','coordsSource','address','mapsLink','source','photoQuery','featured','photo'];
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
      lat:p.lat, lng:p.lng, coordsVerified:p.coordsVerified||'', coordsSource:p.coordsSource||'', address:p.address||'', mapsLink:p.mapsLink||'', source:p.source, photoQuery:p.photoQuery, featured:p.featured?'true':'false', photo:p.photo||'' };
    lines.push(headers.map(function(h){ return q(row[h]); }).join(','));
  });
  download('masrguide-places.csv', '\ufeff' + lines.join('\n'), 'text/csv;charset=utf-8');
}

function exportServicesCSV(){
  var headers = ['id','type','city','gov_ar','gov_en','name_ar','name_en','rating','dist','hours_ar','hours_en','lat','lng','coordsVerified','coordsSource','address','mapsLink','phone','phoneSource','phoneVerified','phoneNote','listingLevel','listingPrice','listingStartDate','source'];
  function q(v){
    v = v == null ? '' : String(v);
    return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  }
  var lines = [headers.join(',')];
  D.services.forEach(function(s){
    var row = { id:s.id, type:s.type, city:s.city,
      gov_ar:s.gov&&s.gov.ar, gov_en:s.gov&&s.gov.en,
      name_ar:s.name&&s.name.ar, name_en:s.name&&s.name.en, rating:s.rating, dist:s.dist,
      hours_ar:s.hours&&s.hours.ar, hours_en:s.hours&&s.hours.en,
      lat:s.lat, lng:s.lng, coordsVerified:s.coordsVerified||'', coordsSource:s.coordsSource||'',
      address:s.address||'', mapsLink:s.mapsLink||'',
      phone:s.phone||'', phoneSource:s.phoneSource||'',
      phoneVerified:(s.phoneVerified===true?'true':s.phoneVerified===false?'false':''),
      phoneNote:s.phoneNote||'',
      listingLevel:s.listingLevel||'free', listingPrice:(s.listingPrice == null ? '' : s.listingPrice), listingStartDate:s.listingStartDate||'', source:s.source||'' };
    lines.push(headers.map(function(h){ return q(row[h]); }).join(','));
  });
  download('masrguide-services.csv', '\ufeff' + lines.join('\n'), 'text/csv;charset=utf-8');
}

function downloadServicesTemplate(){
  var headers = ['id','type','city','gov_ar','gov_en','name_ar','name_en','rating','dist','hours_ar','hours_en','lat','lng','coordsVerified','coordsSource','address','mapsLink','phone','phoneSource','phoneVerified','phoneNote','listingLevel','listingPrice','listingStartDate','source'];
  var ex = 'svc-c9,hotel,القاهرة,القاهرة,Cairo,فندق فورسيزونز نايل بلازا,Four Seasons Hotel Cairo at Nile Plaza,4.8,600 م,,,,,verified,map.geocode,,,+20 2 2791 7000,https://www.fourseasons.com/caironp/,true,branch,free,,,OpenStreetMap';
  download('masrguide-services-template.csv', '\ufeff' + headers.join(',') + '\n' + ex + '\n', 'text/csv;charset=utf-8');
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
      /* Optional per-list validation (e.g. plans must have a price):
         returning a message aborts the save and shows it. */
      if(cfg.validate){ var verr = cfg.validate(data, obj); if(verr){ toast(verr); return; } }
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
      {label: 'image', render: function(c){ return c.image ? '<img src="'+esc(c.image)+'" style="width:64px;height:40px;object-fit:cover;border-radius:8px" alt="">' : '—'; }},
      {label: 'icon', render: function(c){ return esc(c.icon||''); }},
      {label: 'color', render: function(c){ return esc(c.color||''); }}
    ],
    fields: [
      {k:'id', label:T('placeId')}, {k:'icon', label:'icon', ph:'🕌'}, {k:'color', label:'color', type:'color'},
      {k:'name', label:T('name'), type:'bi'}, {k:'order', label:T('order'), type:'number'},
      /* v2.2: curated category photo (shown on the home category cards) */
      {k:'image', label:'image', type:'url', ph:'https://…'}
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
      {label: T('type'), render: function(s){ return esc(T(s.type)||s.type||''); }},
      {label: T('city'), render: function(s){ return esc(s.city||''); }},
      {label: T('governorate'), render: function(s){ return esc((s.gov && L(s.gov)) || ''); }},
      {label: T('rating'), render: function(s){ return s.rating == null ? '—' : esc(String(s.rating)); }},
      {label: T('coordsVerified'), render: function(s){ return s.coordsVerified === 'verified' ? '✓ '+esc(T('verified')) : (s.coordsVerified === 'approximate' ? '≈ '+esc(T('approximate')) : '—'); }},
      {label: T('phone'), render: function(s){ return s.phone ? '<span dir="ltr">'+esc(s.phone)+'</span>' + (s.phoneVerified ? ' ✓' : ' ⚠') : '—'; }},
      {label: T('listingLevel'), render: function(s){ return s.listingLevel === 'paid' ? '💰 '+esc(T('listingPaid')) + (s.listingPrice != null ? ' ('+esc(String(s.listingPrice))+')' : '') : esc(T('listingFree')); }}
    ],
    fields: [
      {k:'id', label:T('placeId')},
      {k:'type', label:T('type'), type:'select', options:[
        {v:'restaurant', l:T('restaurant')}, {v:'market', l:T('market')},
        {v:'pharmacy', l:T('pharmacy')}, {v:'hotel', l:T('hotel')},
        {v:'hospital', l:T('hospital')}]},
      {k:'city', label:T('city')}, {k:'gov', label:T('governorate'), type:'bi'}, {k:'name', label:T('name'), type:'bi'},
      {k:'rating', label:T('rating'), type:'number'}, {k:'dist', label:T('dist')},
      {k:'hours', label:T('hours'), type:'bi'},
      {k:'lat', label:T('lat'), type:'number'}, {k:'lng', label:T('lng'), type:'number'},
      {k:'coordsVerified', label:T('coordsVerified'), type:'select', options:[
        {v:'', l:'—'}, {v:'verified', l:T('verified')}, {v:'approximate', l:T('approximate')}, {v:'none', l:T('noCoords')}]},
      {k:'mapsLink', label:T('mapsLink')}, {k:'address', label:T('address')}, {k:'coordsSource', label:T('coordsSource')},
      {k:'phone', label:T('phone')}, {k:'phoneSource', label:T('phoneSource')},
      {k:'phoneVerified', label:T('phoneVerified'), type:'checkbox'}, {k:'phoneNote', label:T('phoneNote')},
      {k:'listingLevel', label:T('listingLevel'), type:'select', options:[
        {v:'free', l:T('listingFree')}, {v:'paid', l:T('listingPaid')}]},
      {k:'listingPrice', label:T('listingPrice'), type:'number'},
      {k:'listingStartDate', label:T('listingStartDate'), type:'date'}
    ],
    render: renderServices,
    onSave: function(data){
      if(data.listingLevel !== 'paid'){ data.listingPrice = null; data.listingStartDate = null; }
      if(data.listingStartDate === '') data.listingStartDate = null;
      return data;
    },
    extra: '<div class="row" style="margin-top:10px"><button class="btn" id="btn-exp-svc-csv">'+esc(T('exportServicesCsv'))+'</button><button class="btn" id="btn-tpl-svc-csv">'+esc(T('servicesTemplateCsv'))+'</button></div>'
  });
  var eb = document.getElementById('btn-exp-svc-csv');
  if(eb) eb.onclick = function(){ exportServicesCSV(); };
  var tb = document.getElementById('btn-tpl-svc-csv');
  if(tb) tb.onclick = function(){ downloadServicesTemplate(); };
}

var NB = { placeId: null, importRows: null };
var NB_TYPES = ['pharmacy', 'supermarket', 'restaurant', 'hospital'];
var NB_TYPE_L = { pharmacy: '💊 صيدلية', supermarket: '🛒 سوبر ماركت', restaurant: '🍽 مطعم', hospital: '🏥 مستشفى' };
function nbHaversine(lat1, lon1, lat2, lon2){
  var r = 6371000, p1 = lat1 * Math.PI / 180, p2 = lat2 * Math.PI / 180;
  var dphi = (lat2 - lat1) * Math.PI / 180, dlmb = (lon2 - lon1) * Math.PI / 180;
  var a = Math.sin(dphi / 2) * Math.sin(dphi / 2) + Math.cos(p1) * Math.cos(p2) * Math.sin(dlmb / 2) * Math.sin(dlmb / 2);
  return 2 * r * Math.asin(Math.sqrt(a));
}
function nbPlace(id){ return (D.places || []).find(function(p){ return p.id === id; }); }
function nbDoc(placeId){
  return (D.nearbyServices || []).find(function(d){ return d.placeId === placeId || d.id === placeId; });
}
function nbSave(placeId, services, action){
  return writeDoc('nearbyServices', placeId, { placeId: placeId, services: services }, action || 'update');
}
function nbDistLabel(m){
  if(m == null) return '—';
  if(m < 1000) return Math.round(m) + ' م';
  return (Math.round(m / 100) / 10) + ' كم';
}
function nbSvcToCsvRow(placeId, s){
  function q(v){
    v = v == null ? '' : String(v);
    return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  }
  var h = ['placeId', 'name_ar', 'name_en', 'type', 'lat', 'lng', 'distanceM', 'source', 'osmId', 'phone'];
  var row = { placeId: placeId, name_ar: s.name && s.name.ar, name_en: s.name && s.name.en,
    type: s.type, lat: s.lat, lng: s.lng, distanceM: s.distanceM, source: s.source || '',
    osmId: s.osmId || '', phone: s.phone || '' };
  return h.map(function(k){ return q(row[k]); }).join(',');
}
function nbExportCSV(docs){
  var h = 'placeId,name_ar,name_en,type,lat,lng,distanceM,source,osmId,phone';
  var lines = [h];
  docs.forEach(function(d){
    (d.services || []).forEach(function(s){ lines.push(nbSvcToCsvRow(d.placeId || d.id, s)); });
  });
  download('masrguide-nearby-services.csv', '\ufeff' + lines.join('\n'), 'text/csv;charset=utf-8');
}
function nbExportJSON(docs){
  var out = {};
  docs.forEach(function(d){ out[d.placeId || d.id] = d.services || []; });
  download('masrguide-nearby-services.json', JSON.stringify(out, null, 1), 'application/json');
}
function nbValidateService(placeId, s){
  var errs = [];
  if(!placeId || !nbPlace(placeId)) errs.push('placeId غير موجود: ' + placeId);
  if(!s.name || (!s.name.ar && !s.name.en)) errs.push('اسم مفقود');
  if(NB_TYPES.indexOf(s.type) < 0) errs.push('نوع غير صالح: ' + s.type);
  if(typeof s.lat !== 'number' || isNaN(s.lat) || typeof s.lng !== 'number' || isNaN(s.lng)) errs.push('إحداثيات غير صالحة');
  return errs;
}
function nbNormalizeService(place, s){
  var out = {
    name: { ar: (s.name && s.name.ar) || (s.name_ar) || (s.name_en) || '', en: (s.name && s.name.en) || (s.name_en) || (s.name_ar) || '' },
    type: s.type, lat: Number(s.lat), lng: Number(s.lng),
    distanceM: (s.distanceM != null && s.distanceM !== '') ? Math.round(Number(s.distanceM)) : null,
    source: s.source || 'يدوي', osmId: s.osmId || null, phone: s.phone || null,
    coordsVerified: s.coordsVerified === 'approximate' ? 'approximate' : 'verified'
  };
  if(out.distanceM == null && place && place.lat != null && place.lng != null)
    out.distanceM = Math.round(nbHaversine(place.lat, place.lng, out.lat, out.lng));
  if(!out.name.en) out.name.en = out.name.ar;
  if(!out.name.ar) out.name.ar = out.name.en;
  return out;
}
function renderNearbyServices(){
  var el = $('#sec-nearbyServices');
  var docs = D.nearbyServices || [];
  var totalSvc = docs.reduce(function(n, d){ return n + (d.services || []).length; }, 0);
  var withCoords = (D.places || []).filter(function(p){ return p.lat != null && p.lng != null; }).length;
  if(NB.placeId){
    var place = nbPlace(NB.placeId);
    var doc = nbDoc(NB.placeId);
    var list = doc ? (doc.services || []).slice().sort(function(a, b){ return (a.distanceM || 0) - (b.distanceM || 0); }) : [];
    el.innerHTML =
      '<div class="card"><h3>🗺 ' + esc(place ? L(place.name) : NB.placeId) + '</h3>' +
      '<p class="muted small">' + esc(T('help_nearbyServices')) + '</p>' +
      '<div class="row"><button class="btn" id="btn-nb-back">← ' + esc(T('back') || 'رجوع') + '</button>' +
      '<button class="btn" id="btn-nb-exp-j" ' + (list.length ? '' : 'disabled') + '>' + esc(T('exportJson')) + '</button>' +
      '<button class="btn" id="btn-nb-exp-c" ' + (list.length ? '' : 'disabled') + '>' + esc(T('exportCsv')) + '</button>' +
      '<button class="btn" id="btn-nb-del" ' + (canEdit() && doc ? '' : 'disabled') + '>' + esc(T('delete') || 'حذف الكل') + '</button></div></div>' +
      '<div class="card"><h3>➕ ' + esc(T('add') || 'إضافة') + ' — ' + esc(T('service') || 'خدمة') + '</h3>' +
      '<div class="form-grid">' +
      '<div><label>الاسم (ar)</label><input id="nb-f-ar"></div>' +
      '<div><label>الاسم (en)</label><input id="nb-f-en"></div>' +
      '<div><label>النوع</label><select id="nb-f-type">' + NB_TYPES.map(function(t){ return '<option value="' + t + '">' + esc(NB_TYPE_L[t]) + '</option>'; }).join('') + '</select></div>' +
      '<div><label>خط العرض lat</label><input id="nb-f-lat" type="number" step="any" placeholder="30.0444"></div>' +
      '<div><label>خط الطول lng</label><input id="nb-f-lng" type="number" step="any" placeholder="31.2357"></div>' +
      '<div><label>التليفون (اختياري)</label><input id="nb-f-phone" dir="ltr"></div>' +
      '<div><label>حالة التحقق</label><select id="nb-f-ver"><option value="verified">متحقق ✓</option><option value="approximate">تقريبي</option></select></div>' +
      '<div><label>المصدر</label><input id="nb-f-src" value="يدوي"></div>' +
      '</div><div class="row" style="margin-top:10px"><button class="btn primary" id="btn-nb-add" ' + (canEdit() ? '' : 'disabled') + '>' + esc(T('save') || 'حفظ') + '</button></div>' +
      '<p class="muted small">المسافة تُحسب تلقائياً من إحداثيات المكان. لا تخترع رقماً أو إحداثيات — اترك الحقل فاضياً لو غير موثق.</p></div>' +
      '<div class="card"><h3>' + esc(T('services') || 'الخدمات') + ' (' + list.length + ')</h3>' +
      (list.length ? '<div class="table-wrap"><table><tr><th>الاسم</th><th>النوع</th><th>المسافة</th><th>التليفون</th><th>المصدر</th><th></th></tr>' +
        list.map(function(s, i){
          return '<tr><td>' + esc(L(s.name)) + '</td><td>' + esc(NB_TYPE_L[s.type] || s.type) + '</td><td>' + esc(nbDistLabel(s.distanceM)) + '</td><td dir="ltr">' + esc(s.phone || '—') + '</td><td>' + esc(s.source || '') + (s.coordsVerified === 'approximate' ? ' (تقريبي)' : '') + '</td>' +
            '<td><button class="btn" data-nb-del="' + i + '" ' + (canEdit() ? '' : 'disabled') + '>✕</button></td></tr>';
        }).join('') + '</table></div>' : '<p class="muted">لا توجد خدمات مسجلة لهذا المكان.</p>') + '</div>';
    $('#btn-nb-back').onclick = function(){ NB.placeId = null; renderNearbyServices(); };
    $('#btn-nb-exp-j').onclick = function(){ nbExportJSON(doc ? [doc] : []); };
    $('#btn-nb-exp-c').onclick = function(){ nbExportCSV(doc ? [doc] : []); };
    $('#btn-nb-del').onclick = function(){
      if(!confirm(T('confirmDelete') || 'حذف كل الخدمات القريبة لهذا المكان؟')) return;
      deleteDoc('nearbyServices', NB.placeId, 'delete').then(function(){ toast(T('saved')); NB.placeId = null; renderNearbyServices(); }).catch(function(){});
    };
    $('#btn-nb-add').onclick = function(){
      var s = nbNormalizeService(place, {
        name_ar: $('#nb-f-ar').value.trim(), name_en: $('#nb-f-en').value.trim(),
        type: $('#nb-f-type').value, lat: parseFloat($('#nb-f-lat').value),
        lng: parseFloat($('#nb-f-lng').value), phone: $('#nb-f-phone').value.trim() || null,
        source: $('#nb-f-src').value.trim() || 'يدوي', coordsVerified: $('#nb-f-ver').value
      });
      var errs = nbValidateService(NB.placeId, s);
      if(errs.length){ toast(errs.join('؛ ')); return; }
      var next = (doc ? doc.services || [] : []).concat([s]);
      next.sort(function(a, b){ return (a.distanceM || 0) - (b.distanceM || 0); });
      nbSave(NB.placeId, next, doc ? 'update' : 'create').then(function(){ toast(T('saved')); renderNearbyServices(); }).catch(function(){});
    };
    el.querySelectorAll('[data-nb-del]').forEach(function(b){
      b.onclick = function(){
        var i = +b.getAttribute('data-nb-del');
        var next = list.slice(); next.splice(i, 1);
        nbSave(NB.placeId, next, 'update').then(function(){ toast(T('saved')); renderNearbyServices(); }).catch(function(){});
      };
    });
    return;
  }
  var rows = docs.slice().sort(function(a, b){ return ((b.services || []).length) - ((a.services || []).length); });
  el.innerHTML =
    '<div class="card"><h3>🗺 ' + esc(T('navNearbyServices')) + ' (' + docs.length + ' ' + esc(T('places') || 'مكان') + ' • ' + totalSvc + ' ' + esc(T('services') || 'خدمة') + ')</h3>' +
    '<p class="muted small">' + esc(T('help_nearbyServices')) + ' ' + esc(T('places') || 'الأماكن') + ' ' + withCoords + '/' + (D.places || []).length + ' ' + (uiLang === 'ar' ? 'بإحداثيات' : 'with coordinates') + '.</p>' +
    '<div class="row"><button class="btn" id="btn-nb-exp-all-j">' + esc(T('exportJson')) + '</button>' +
    '<button class="btn" id="btn-nb-exp-all-c">' + esc(T('exportCsv')) + '</button>' +
    '<label class="btn" for="nb-imp-file" style="cursor:pointer">' + esc(T('import') || 'استيراد') + ' JSON/CSV</label>' +
    '<input type="file" id="nb-imp-file" accept=".json,.csv" hidden></div>' +
    '<div class="row" style="margin-top:10px"><select id="nb-place-sel"><option value="">— ' + esc(T('choosePlace') || 'اختر مكاناً') + ' —</option>' +
    (D.places || []).filter(function(p){ return p.lat != null; }).map(function(p){ return '<option value="' + escAttr(p.id) + '">' + esc(L(p.name)) + ' (' + esc(L(p.city)) + ')</option>'; }).join('') +
    '</select><button class="btn primary" id="btn-nb-open">' + esc(T('edit') || 'فتح') + '</button></div></div>' +
    (NB.importRows ? '<div class="card"><h3>' + esc(T('preview')) + ' — ✓ ' + NB.importRows.ok.length + ' • ✕ ' + NB.importRows.bad.length + '</h3>' +
      (NB.importRows.bad.length ? '<div class="table-wrap"><table><tr><th>#</th><th>placeId</th><th>الخطأ</th></tr>' +
        NB.importRows.bad.slice(0, 50).map(function(b, i){ return '<tr><td>' + (i + 1) + '</td><td dir="ltr">' + esc(b.placeId || '') + '</td><td>' + esc(b.errs.join('؛ ')) + '</td></tr>'; }).join('') + '</table></div>' : '') +
      '<div class="row" style="margin-top:10px"><button class="btn primary" id="btn-nb-do-imp" ' + (canEdit() && NB.importRows.ok.length ? '' : 'disabled') + '>' + esc(T('importNow')) + ' (' + NB.importRows.ok.length + ')</button>' +
      '<button class="btn" id="btn-nb-clr-imp">' + esc(T('cancel')) + '</button></div></div>' : '') +
    '<div class="card"><div class="table-wrap"><table><tr><th>' + esc(T('place') || 'المكان') + '</th><th>' + esc(T('services') || 'الخدمات') + '</th><th>💊</th><th>🛒</th><th>🍽</th><th>🏥</th><th>' + esc(T('source') || 'المصدر') + '</th><th></th></tr>' +
    (rows.length ? rows.map(function(d){
      var p = nbPlace(d.placeId || d.id);
      var cnt = function(t){ return (d.services || []).filter(function(s){ return s.type === t; }).length; };
      var src = (d.services || []).map(function(s){ return s.source; }).filter(function(v, i, a){ return v && a.indexOf(v) === i; }).join('، ');
      return '<tr><td>' + esc(p ? L(p.name) : (d.placeId || d.id)) + '</td><td><b>' + (d.services || []).length + '</b></td><td>' + cnt('pharmacy') + '</td><td>' + cnt('supermarket') + '</td><td>' + cnt('restaurant') + '</td><td>' + cnt('hospital') + '</td><td>' + esc(src || '—') + '</td>' +
        '<td><button class="btn" data-nb-open="' + escAttr(d.placeId || d.id) + '">' + esc(T('edit') || 'فتح') + '</button> ' +
        '<button class="btn" data-nb-del-doc="' + escAttr(d.placeId || d.id) + '" ' + (canEdit() ? '' : 'disabled') + '>✕</button></td></tr>';
    }).join('') : '<tr><td colspan="8" class="muted">لا توجد بيانات بعد — استورد ملف JSON/CSV أو افتح مكاناً وأضف خدماته.</td></tr>') +
    '</table></div></div>';
  $('#btn-nb-exp-all-j').onclick = function(){ nbExportJSON(docs); };
  $('#btn-nb-exp-all-c').onclick = function(){ nbExportCSV(docs); };
  $('#btn-nb-open').onclick = function(){
    var v = $('#nb-place-sel').value;
    if(!v){ toast(T('choosePlace') || 'اختر مكاناً'); return; }
    NB.placeId = v; renderNearbyServices();
  };
  el.querySelectorAll('[data-nb-open]').forEach(function(b){
    b.onclick = function(){ NB.placeId = b.getAttribute('data-nb-open'); renderNearbyServices(); };
  });
  el.querySelectorAll('[data-nb-del-doc]').forEach(function(b){
    b.onclick = function(){
      if(!confirm(T('confirmDelete') || 'حذف كل الخدمات القريبة لهذا المكان؟')) return;
      deleteDoc('nearbyServices', b.getAttribute('data-nb-del-doc'), 'delete').then(function(){ toast(T('saved')); renderNearbyServices(); }).catch(function(){});
    };
  });
  $('#nb-imp-file').onchange = function(){
    var f = $('#nb-imp-file').files[0]; if(!f) return;
    var r = new FileReader();
    r.onload = function(){
      var ok = [], bad = [];
      try{
        if(/\.json$/i.test(f.name)){
          var j = JSON.parse(r.result);
          var entries = Array.isArray(j) ? j : Object.keys(j).map(function(k){ return { placeId: k, services: j[k] }; });
          entries.forEach(function(e){
            var place = nbPlace(e.placeId);
            (e.services || []).forEach(function(s){
              var n = nbNormalizeService(place, s);
              var errs = nbValidateService(e.placeId, n);
              if(errs.length) bad.push({ placeId: e.placeId, errs: errs });
              else ok.push({ placeId: e.placeId, svc: n });
            });
          });
        } else {
          var lines = parseCSV(r.result);
          if(!lines.length) throw new Error('empty file');
          var headers = lines[0].map(function(h){ return String(h).trim(); });
          lines.slice(1).forEach(function(line){
            var o = {};
            headers.forEach(function(h, i){ o[h] = line[i] == null ? '' : line[i]; });
            var s = { name_ar: o.name_ar, name_en: o.name_en, type: o.type,
              lat: parseFloat(o.lat), lng: parseFloat(o.lng),
              distanceM: o.distanceM === '' ? null : parseFloat(o.distanceM),
              source: o.source || 'يدوي', osmId: o.osmId || null, phone: o.phone || null,
              coordsVerified: o.coordsVerified || 'verified' };
            var n = nbNormalizeService(nbPlace(o.placeId), s);
            var errs = nbValidateService(o.placeId, n);
            if(errs.length) bad.push({ placeId: o.placeId, errs: errs });
            else ok.push({ placeId: o.placeId, svc: n });
          });
        }
      }catch(e){ bad.push({ placeId: '', errs: [String(e)] }); }
      NB.importRows = { ok: ok, bad: bad };
      renderNearbyServices();
    };
    r.readAsText(f);
  };
  var clr = $('#btn-nb-clr-imp');
  if(clr) clr.onclick = function(){ NB.importRows = null; renderNearbyServices(); };
  var go = $('#btn-nb-do-imp');
  if(go) go.onclick = function(){
    var byPlace = {};
    NB.importRows.ok.forEach(function(o){
      (byPlace[o.placeId] = byPlace[o.placeId] || []).push(o.svc);
    });
    var chain = Promise.resolve();
    Object.keys(byPlace).forEach(function(pid){
      chain = chain.then(function(){
        var existing = nbDoc(pid);
        var next = (existing ? (existing.services || []) : []).concat(byPlace[pid]);
        var seen = {};
        next = next.filter(function(s){
          var k = (s.osmId || '') + '|' + s.type + '|' + s.lat + ',' + s.lng;
          if(seen[k]) return false; seen[k] = true; return true;
        });
        next.sort(function(a, b){ return (a.distanceM || 0) - (b.distanceM || 0); });
        return nbSave(pid, next, existing ? 'update' : 'create');
      });
    });
    chain.then(function(){
      writeAudit('import', 'mg_nearby_services/bulk', null, { count: NB.importRows.ok.length, at: new Date().toISOString() });
      toast(T('saved') + ' (' + NB.importRows.ok.length + ')');
      NB.importRows = null; renderNearbyServices();
    }).catch(function(){});
  };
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
  var payMethods = (((D.settings.paymentMethods || {}).methods) || []).length ? D.settings.paymentMethods.methods : defaultPayMethods();
  /* What paid mode actually changes, computed from live data — so the
     owner is never confused again when "nothing visibly changes". */
  var activePlans = (D.plans||[]).filter(function(p){ return p.active && p.price != null; });
  var noPricePlans = (D.plans||[]).filter(function(p){ return p.price == null; });
  var enabledMethods = payMethods.filter(function(m){ return m.enabled; });
  var hpDoc = D.settings.homepage;
  var hpSecsRaw = hpDoc && hpDoc.sections;
  var hpSecs = Array.isArray(hpSecsRaw) ? hpSecsRaw.map(function(s){ return s.id; }) : [];
  /* No homepage doc at all -> the public site uses its built-in sections
     and the paywall block DOES render in paid mode. */
  var hasPaywallSec = !hpDoc || !Array.isArray(hpSecsRaw) || hpSecs.indexOf('paywall') >= 0;
  var warns = [];
  if(mode === 'paid'){
    if(!activePlans.length) warns.push(T('paidWarnNoPlan'));
    if(!enabledMethods.length) warns.push(T('paidWarnNoMethod'));
    if(hpDoc && !hasPaywallSec) warns.push(T('paidWarnNoPaywallSec'));
    noPricePlans.forEach(function(p){ warns.push(T('paidWarnNoPrice') + (L(p.name) || p.id)); });
  }
  el.innerHTML =
    '<div class="card"><h3>'+esc(T('paymentMode'))+'</h3>' +
    '<p class="msg">'+esc(T('paywallNote'))+'</p>' +
    '<div class="row"><button class="btn '+(mode==='free'?'primary':'')+'" id="pm-free" '+(canEdit()?'':'disabled')+'>'+esc(T('free'))+'</button>' +
    '<button class="btn '+(mode==='paid'?'primary':'')+'" id="pm-paid" '+(canEdit()?'':'disabled')+'>'+esc(T('paid'))+'</button></div>' +
    '<p class="muted small">'+esc(T('status'))+': <b>'+esc(mode)+'</b></p></div>' +
    '<div class="card"><h3>'+esc(T('paidEffectsTitle'))+'</h3>' +
    '<p class="muted small">'+esc(T('paidEffectsIntro'))+'</p>' +
    '<ul><li>'+esc(T('paidEffBadge'))+'</li><li>'+esc(T('paidEffPaywall'))+'</li><li>'+esc(T('paidEffCheckout'))+'</li></ul>' +
    (mode === 'free' ? '<p class="muted">'+esc(T('paidFreeNote'))+'</p>' : '') +
    (warns.length ? '<div class="msg err">' + warns.map(function(w){ return '<div>'+esc(w)+'</div>'; }).join('') + '</div>' : '') +
    (mode === 'paid' && hpDoc && !hasPaywallSec ? '<div class="row" style="margin-top:10px"><button class="btn primary" id="btn-add-paywall-sec">'+esc(T('paidAddPaywallSec'))+'</button></div>' : '') +
    '</div>' +
    '<div class="card"><h3>'+esc(T('payMethodsTitle'))+'</h3><p class="muted small">'+esc(T('payMethodsNote'))+'</p>' +
    payMethods.map(function(m){
      return '<div class="form-grid" style="margin-top:10px"><div><label>'+esc(T('name'))+' (ar)</label><input id="pm-name-ar-'+m.id+'" value="'+escAttr((m.name&&m.name.ar)||'')+'"></div>' +
      '<div><label>'+esc(T('name'))+' (en)</label><input id="pm-name-en-'+m.id+'" value="'+escAttr((m.name&&m.name.en)||'')+'" dir="ltr"></div>' +
      '<div><label>التعليمات (ar)</label><input id="pm-instr-ar-'+m.id+'" value="'+escAttr((m.instructions&&m.instructions.ar)||'')+'"></div>' +
      '<div><label>Instructions (en)</label><input id="pm-instr-en-'+m.id+'" value="'+escAttr((m.instructions&&m.instructions.en)||'')+'" dir="ltr"></div></div>' +
      '<div class="row"><label><input type="checkbox" id="pm-on-'+m.id+'" '+(m.enabled?'checked':'')+'> '+esc(m.enabled?T('payMethodOn'):T('payMethodOff'))+'</label>' +
      '<span class="pill '+(m.enabled?'on':'off')+'">'+esc(m.enabled?T('payMethodOn'):T('payMethodOff'))+'</span></div>';
    }).join('') +
    '<div class="row" style="margin-top:10px"><button class="btn primary" id="btn-pay-methods">'+esc(T('save'))+'</button></div></div>' +
    '<div class="card"><h3>'+esc(T('instapayHandleLabel'))+'</h3><p class="muted small">'+esc(T('instapayHandleNote'))+'</p>' +
    '<div class="form-grid"><div><label>'+esc(T('instapayHandleLabel'))+'</label><input id="pm-instapay-handle" dir="ltr" value="'+escAttr(((D.settings.payment||{}).instapayHandle)||'')+'" placeholder="username@instapay"></div></div>' +
    '<div class="row" style="margin-top:10px"><button class="btn primary" id="btn-pay-handle">'+esc(T('save'))+'</button></div></div>' +
    '<div class="card"><h3>'+esc(T('gatewayKeysTitle'))+'</h3><p class="muted small">'+esc(T('gatewayKeysNote'))+'</p>' +
    '<div class="form-grid"><div><label>Paymob</label><input disabled value="" placeholder="'+escAttr(T('gatewayKeysPlaceholder'))+'" dir="ltr"></div></div></div>' +
    '<div class="card"><h3>'+esc(T('ordersTitle'))+' ('+D.orders.length+')</h3>' +
    (D.orders.length ? '<div class="table-wrap"><table><tr><th>'+esc(T('date'))+'</th><th>'+esc(T('orderPlan'))+'</th><th>'+esc(T('orderMethod'))+'</th><th>'+esc(T('orderAmount'))+'</th><th>'+esc(T('status'))+'</th><th></th></tr>' +
      D.orders.slice().sort(function(a,b){ return (b.createdAt||0)-(a.createdAt||0); }).map(function(o){
        var st = o.status === 'paid' ? T('orderPaid') : (o.status === 'cancelled' ? T('orderCancelled') : T('orderPending'));
        return '<tr><td>'+esc(new Date(o.createdAt||0).toISOString().slice(0,10))+'</td><td>'+esc(o.planName||o.planId||'')+'</td><td>'+esc(o.method||'')+'</td><td>'+esc(o.amount!=null?fmt(o.amount)+' EGP':'—')+'</td><td>'+esc(st)+'</td><td>' +
        (o.status === 'pending' ? '<button class="btn primary" data-order-approve="'+escAttr(o.id)+'">'+esc(T('orderApprove'))+'</button> <button class="btn" data-order-reject="'+escAttr(o.id)+'">'+esc(T('orderReject'))+'</button>' : '') + '</td></tr>';
      }).join('') + '</table></div>' : '<p class="muted">'+esc(T('noData'))+'</p>') + '</div>' +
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
  var apb = $('#btn-add-paywall-sec');
  if(apb) apb.onclick = function(){
    var hp = D.settings.homepage || {sections:[
      {id:'hero',visible:true,order:0},{id:'categories',visible:true,order:1},
      {id:'featured',visible:true,order:2},{id:'places',visible:true,order:3},
      {id:'planner',visible:true,order:4},{id:'ads',visible:true,order:5},{id:'footer',visible:true,order:6}], hero:{title:{ar:'',en:''},subtitle:{ar:'',en:''}}};
    var secs = (hp.sections||[]).slice();
    if(secs.some(function(s){ return s.id === 'paywall'; })) return;
    var maxO = secs.reduce(function(m,s){ return Math.max(m, s.order||0); }, -1);
    secs.push({id:'paywall', visible:true, order:maxO+1});
    var hp2 = Object.assign({}, hp, {sections:secs});
    writeDoc('settings', 'homepage', hp2, 'update').then(function(){ D.settings.homepage = hp2; toast(T('saved')); renderPayment(); });
  };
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
      {label: T('planPrice'), render: function(p){ return p.price == null ? '<span class="pill off">'+esc(T('planNoPrice'))+'</span>' : fmt(p.price) + ' EGP'; }},
      {label: T('durationDays'), render: function(p){ return p.durationDays == null ? '—' : esc(String(p.durationDays)); }},
      {label: T('status'), render: function(p){ return p.active ? '<span class="pill on">'+esc(T('show'))+'</span>' : '<span class="pill off">'+esc(T('hide'))+'</span>'; }}
    ],
    fields: [
      {k:'id', label:T('placeId')}, {k:'name', label:T('name'), type:'bi'},
      {k:'price', label:T('planPrice'), type:'number'}, {k:'durationDays', label:T('durationDays'), type:'number'},
      {k:'features', label:T('features'), type:'bi'}, {k:'active', label:T('enabled'), type:'checkbox'}
    ],
    /* A plan without a price is junk: it would show to visitors with no
       price and a working subscribe button. Block the save. */
    validate: function(data){ if(data.price == null || isNaN(Number(data.price)) || Number(data.price) < 0) return T('planPriceRequired'); return null; },
    render: renderPayment
  });
  $('#btn-pay-methods').onclick = function(){
    var next = {methods: payMethods.map(function(m){
      return {id:m.id,
        name:{ar: (document.getElementById('pm-name-ar-'+m.id)||{}).value || (m.name&&m.name.ar) || '', en: (document.getElementById('pm-name-en-'+m.id)||{}).value || (m.name&&m.name.en) || ''},
        instructions:{ar: (document.getElementById('pm-instr-ar-'+m.id)||{}).value || (m.instructions&&m.instructions.ar) || '', en: (document.getElementById('pm-instr-en-'+m.id)||{}).value || (m.instructions&&m.instructions.en) || ''},
        enabled: !!((document.getElementById('pm-on-'+m.id)||{}).checked)};
    })};
    writeDoc('settings', 'paymentMethods', next, 'payment.methods').then(function(){ toast(T('saved')); renderPayment(); });
  };
  $('#btn-pay-handle').onclick = function(){
    var cur = (D.settings.payment || {});
    writeDoc('settings', 'payment', {mode: cur.mode || 'free', instapayHandle: (document.getElementById('pm-instapay-handle')||{}).value || ''}, 'payment.instapay').then(function(){ toast(T('saved')); renderPayment(); });
  };
  el.querySelectorAll('[data-order-approve]').forEach(function(b){
    b.onclick = function(){
      var o = findIn('orders', b.getAttribute('data-order-approve')); if(!o) return;
      var data = Object.assign({}, o); delete data.id; data.status = 'paid';
      writeDoc('orders', o.id, data, 'order.paid').then(function(){ toast(T('saved')); renderPayment(); });
    };
  });
  el.querySelectorAll('[data-order-reject]').forEach(function(b){
    b.onclick = function(){
      var o = findIn('orders', b.getAttribute('data-order-reject')); if(!o) return;
      var data = Object.assign({}, o); delete data.id; data.status = 'cancelled';
      writeDoc('orders', o.id, data, 'order.cancelled').then(function(){ toast(T('saved')); renderPayment(); });
    };
  });
}
function setPaymentMode(mode){
  var cur = (D.settings.payment || {});
  writeDoc('settings', 'payment', {mode: mode, instapayHandle: cur.instapayHandle || ''}, 'payment.mode').then(function(){
    D.settings.payment = {mode: mode, instapayHandle: cur.instapayHandle || ''};
    toast(T('saved')); renderPayment();
  }).catch(function(){});
}
function defaultPayMethods(){
  return [
    {id:'instapay', name:{ar:'InstaPay — تحويل يدوي', en:'InstaPay — manual transfer'}, instructions:{ar:'حوّل المبلغ إلى عنوان InstaPay التالي، ثم اضغط "دفعت".', en:'Transfer the amount to the following InstaPay address, then tap "I paid".'}, enabled:false},
    {id:'cash', name:{ar:'دفع نقدي', en:'Cash payment'}, instructions:{ar:'ادفع نقداً عند الاستلام / في المكان.', en:'Pay in cash on delivery / at the place.'}, enabled:false},
    {id:'paymob', name:{ar:'Paymob — بطاقة عبر بوابة (لاحقاً)', en:'Paymob — card via gateway (later)'}, instructions:{ar:'تُفعَّل لاحقاً — لا مفاتيح محفوظة.', en:'Enabled later — no keys stored.'}, enabled:false}
  ];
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
    '<div class="card"><h3>'+esc(T('payModeSummary'))+'</h3><p>'+esc(T('status'))+': <b>'+esc((D.settings.payment && D.settings.payment.mode) || 'free')+'</b></p>' +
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
function permMatrixHTML(prefix, perms){
  perms = perms || {};
  var html = '<div class="table-wrap"><table><tr><th>'+esc(T('permissions'))+'</th><th>'+esc(T('permView'))+'</th><th>'+esc(T('permEdit'))+'</th><th>'+esc(T('permDelete'))+'</th></tr>';
  PERM_MODULES.forEach(function(m){
    var p = perms[m] || {};
    html += '<tr><td>'+esc(moduleLabel(m))+'</td>' +
      '<td><input type="checkbox" data-perm="'+prefix+':'+m+':view"'+(p.view?' checked':'')+'></td>' +
      '<td><input type="checkbox" data-perm="'+prefix+':'+m+':edit"'+(p.edit?' checked':'')+'></td>' +
      '<td><input type="checkbox" data-perm="'+prefix+':'+m+':delete"'+(p.delete?' checked':'')+'></td></tr>';
  });
  return html + '</table></div>';
}
function moduleLabel(m){
  var map = { places:'navPlaces', services:'navServices', categories:'navCategories',
    ads:'navAds', sponsored:'navSponsored', photos:'navPhotos', translations:'navLanguages',
    ratings:'navRatings', reports:'navReports', users:'navUsers', settings:'navSettings', pages:'navPages' };
  return T(map[m] || m);
}
function readPermMatrix(prefix, scope){
  var perms = {};
  (scope || document).querySelectorAll('[data-perm]').forEach(function(cb){
    var parts = cb.getAttribute('data-perm').split(':');
    if(parts[0] !== prefix) return;
    perms[parts[1]] = perms[parts[1]] || {};
    perms[parts[1]][parts[2]] = cb.checked === true;
  });
  return perms;
}
/* ---------- Update 2: Accounts (mg_users) block/allow/delete ----------
   Ported from update2-admin-preview/ (2c075ab9), rewritten onto the live
   data layer: the preview kept accounts in localStorage (mock list +
   mg_accounts_v1 overrides + a deleted-ids set); the live port reads and
   writes Firestore mg_users directly (D.users, loaded by loadAll) via the
   live writeDoc/deleteDoc (audit + permission checks included).
   Blocked state: the account record uses BOTH fields — `status`
   ('active'/'blocked', the MGAuth.upsertAccount canonical field) and the
   legacy `blocked` boolean — because the Firestore rules honour either
   one (isAccountBlocked in update2-preview-rules-proposed.rules).
   Rules: changing blocked/status is OWNER-ONLY (staff users.edit may not
   touch those keys); delete is owner or staff with users.delete. The
   users section itself is owner-only (canViewSection), so in practice
   only the owner reaches these buttons; the S.isOwner gate below is
   defense in depth, matching the rules. The owner account can never be
   blocked or deleted (guarded by email AND uid AND stored role). */
function tsMs(v){
  if(v == null) return null;
  if(typeof v === 'number') return v;
  if(typeof v === 'object' && typeof v.toMillis === 'function'){ try{ return v.toMillis(); }catch(e){ return null; } }
  if(typeof v === 'object' && typeof v.seconds === 'number') return v.seconds * 1000;
  var n = Date.parse(v);
  return isNaN(n) ? null : n;
}
function fmtTs(v){
  var ms = tsMs(v);
  return ms == null ? '—' : fmtDate(ms);
}
function isOwnerAccount(u){
  if(!u) return false;
  if(String(u.email || '').trim().toLowerCase() === String(OWNER_EMAIL).toLowerCase()) return true;
  if(u.id && u.id === OWNER_UID) return true;
  if(u.uid && u.uid === OWNER_UID) return true;
  if(u.role === 'owner') return true;
  return false;
}
function userBlocked(u){
  if(!u) return false;
  return u.blocked === true || u.status === 'blocked';
}
function userDisplayRole(u){
  if(isOwnerAccount(u)) return 'owner';
  return u.role || 'user';
}
function userRoleLabel(role){
  if(role === 'owner') return T('owner');
  if(role === 'admin') return T('roleAdmin');
  if(role === 'company') return T('roleCompany');
  return T('user');
}
function toggleUserBlock(id){
  if(!S.isOwner){ toast(T('ownerOnly')); return Promise.reject(new Error('owner-only')); }
  var u = findIn('users', id);
  if(!u) return Promise.resolve(false);
  if(isOwnerAccount(u)){ toast(T('ownerRow')); return Promise.resolve(false); }
  var blocked = !userBlocked(u);
  var data = Object.assign({}, u); delete data.id;
  data.status = blocked ? 'blocked' : 'active';
  data.blocked = blocked;
  return writeDoc('users', id, data, blocked ? 'account.block' : 'account.allow').then(function(){ renderUsers(); return true; });
}
function deleteUserAccount(id){
  if(!S.isOwner && !canDo('users', 'delete')){ toast(T('ownerOnly')); return Promise.reject(new Error('no-permission')); }
  var u = findIn('users', id);
  if(!u) return Promise.resolve(false);
  if(isOwnerAccount(u)){ toast(T('ownerRow')); return Promise.resolve(false); }
  /* Deletes the Firestore mg_users/{uid} doc (the Auth user and any
     mg_admins grant are NOT removed — same as the preview's
     MGAuth.deleteAccount: removing those is a separate admin action). */
  return deleteDoc('users', id, 'account.delete').then(function(){ renderUsers(); return true; });
}

/* ---------- Update 2: saved-trips list helpers ----------
   The admin sees SAVED TRIPS ONLY: titles + dates + day/stop counts —
   never the trip content, and trip creation needs no approval. Two doc
   shapes are tolerated: the Firestore mg_trips shape the live admin
   already rendered (userId/title/items/at) and the trip-planner shape
   (title/startDate/endDate/days[{stops:[{placeId,time}]}]) the preview
   read from localStorage. */
function tripStopCount(t){
  if(!t) return 0;
  if(Array.isArray(t.days)) return t.days.reduce(function(n, d){ return n + ((d.stops || []).length); }, 0);
  return (t.items || []).length;
}
function tripDayCount(t){
  if(!t) return '—';
  if(Array.isArray(t.days)) return t.days.length;
  return '—';
}
function tripDateText(t){
  if(!t) return '—';
  if(t.startDate || t.endDate){
    var s = t.startDate ? fmtDateShort(tsMs(t.startDate)) : '؟';
    var e = t.endDate ? fmtDateShort(tsMs(t.endDate)) : '؟';
    return s + ' — ' + e;
  }
  var at = t.at || t.createdAt;
  return at ? fmtDateShort(tsMs(at)) : '—';
}

function renderUsers(){
  var el = $('#sec-users');
  var html = '';
  if(S.isOwner){
    html += '<div class="card"><h3>'+esc(T('staffList'))+' ('+D.admins.length+')</h3>' +
    '<p class="muted small">'+esc(T('staffNote'))+'</p>' +
    '<div class="table-wrap"><table><tr><th>'+esc(T('email'))+'</th><th>'+esc(T('role'))+'</th><th>'+esc(T('permissions'))+'</th><th>'+esc(T('actions'))+'</th></tr>' +
    D.admins.map(function(a){
      var isOwnerRow = a.role === 'owner' || a.id === OWNER_UID;
      var perms = a.permissions && a.permissions.all ? 'all' : (a.permissions ? Object.keys(a.permissions).filter(function(k){ return a.permissions[k] && (a.permissions[k].view || a.permissions[k].edit || a.permissions[k].delete); }).join(', ') : '—');
      return '<tr><td dir="ltr">'+esc(a.email||a.id)+'</td><td>'+esc(isOwnerRow ? T('ownerRow') : (a.role||'staff'))+(a.revoked ? ' — '+esc(T('staffRevoke')) : '')+'</td><td>'+esc(perms)+'</td>' +
        '<td>'+(isOwnerRow ? '' :
          '<button class="btn small" data-mgr-edit="'+escAttr(a.id)+'">'+esc(T('permMatrix'))+'</button> ' +
          (a.revoked ? '<button class="btn small" data-mgr-restore="'+escAttr(a.id)+'">'+esc(T('staffRestore'))+'</button> ' : '<button class="btn small danger" data-mgr-revoke="'+escAttr(a.id)+'">'+esc(T('staffRevoke'))+'</button> ') +
          '<button class="btn small danger" data-mgr-del="'+escAttr(a.id)+'">'+esc(T('remove'))+'</button>')+'</td></tr>';
    }).join('') + '</table></div></div>' +
    '<div class="card" id="staff-edit-card" hidden><h3>'+esc(T('permMatrix'))+'</h3><div id="staff-edit-body"></div></div>' +
    '<div class="card"><h3>'+esc(T('addManager'))+'</h3>' +
    '<p class="muted small">لإضافة مدير: أنشئ دعوة بالبريد والصلاحيات، ثم شارك رابط الدعوة معه — يفعّل حسابه بنفسه ولا نرسل أي كلمة مرور.</p>' +
    '<p class="muted small">'+esc(T('inviteLink'))+'</p>' +
    '<div class="form-grid"><div><label>'+esc(T('inviteEmail'))+'</label><input id="inv-email" dir="ltr"></div>' +
    '<div><label>'+esc(T('inviteExpiryDays'))+'</label><input id="inv-days" type="number" value="7" min="1" max="365"></div></div>' +
    '<div style="margin-top:10px">'+permMatrixHTML('inv', {})+'</div>' +
    '<div class="row" style="margin-top:10px"><button class="btn primary" id="btn-inv-create">'+esc(T('inviteCreate'))+'</button></div>' +
    '<div id="inv-result" style="margin-top:10px"></div></div>' +
    '<div class="card"><h3>'+esc(T('inviteList'))+' ('+D.invites.length+')</h3>' +
    (D.invites.length ? '<div class="table-wrap"><table><tr><th>'+esc(T('inviteEmail'))+'</th><th>'+esc(T('inviteCode'))+'</th><th>'+esc(T('inviteExpiryDays'))+'</th><th>'+esc(T('codeStatus'))+'</th><th>'+esc(T('actions'))+'</th></tr>' +
      D.invites.map(function(inv){
        var st = inv.used ? T('inviteUsed') : (inv.revoked ? T('inviteRevoked') : (inv.expiresAt && inv.expiresAt < Date.now() ? T('codeExpired') : T('inviteActive')));
        return '<tr><td dir="ltr">'+esc(inv.email||'')+'</td><td dir="ltr">'+esc(inv.id)+'</td><td>'+esc(fmtDateShort(inv.expiresAt))+'</td><td>'+esc(st)+'</td>' +
          '<td>'+(inv.used || inv.revoked ? '' : '<button class="btn small danger" data-inv-revoke="'+escAttr(inv.id)+'">'+esc(T('codeRevoke'))+'</button> ') +
          '<button class="btn small danger" data-inv-del="'+escAttr(inv.id)+'">'+esc(T('del'))+'</button></td></tr>';
      }).join('') + '</table></div>' : '<p class="muted">'+esc(T('noData'))+'</p>') + '</div>';
  } else {
    html += '<div class="card"><p class="muted">'+esc(T('ownerOnly'))+'</p></div>';
  }
  /* Update 2: Accounts list — the upserted mg_users accounts (written by
     MGAuth.upsertAccount on sign-in: uid/name/email/role/status/
     createdAt/lastLoginAt) with block/allow + delete. Owner-only actions;
     the owner row has no buttons at all. */
  html += '<div class="card"><h3>'+esc(T('accounts'))+' ('+D.users.length+')</h3>' +
    '<p class="muted small">'+esc(T('help_users'))+'</p>' +
    (D.users.length ? '<div class="table-wrap"><table><tr><th>'+esc(T('name'))+'</th><th>'+esc(T('email'))+'</th><th>'+esc(T('role'))+'</th><th>'+esc(T('status'))+'</th><th>'+esc(T('lastLogin'))+'</th><th>'+esc(T('paidAccess'))+'</th><th>'+esc(T('actions'))+'</th></tr>' +
      D.users.map(function(u){
        var own = isOwnerAccount(u);
        var dr = userDisplayRole(u);
        var blocked = userBlocked(u);
        return '<tr><td>'+esc(u.name||'—')+'</td><td dir="ltr">'+esc(u.email||u.id)+'</td>' +
          '<td><span class="badge role-'+esc(dr)+'">'+esc(userRoleLabel(dr))+'</span></td>' +
          '<td>'+(blocked ? '<span class="badge bad">'+esc(T('blocked'))+'</span>' : '<span class="badge ok">'+esc(T('active'))+'</span>')+'</td>' +
          '<td>'+esc(fmtTs(u.lastLoginAt))+'</td>' +
          '<td>'+(u.paidAccess?'✓':'—')+'</td>' +
          '<td>'+(own ? '' : (S.isOwner ?
            '<button class="btn small '+(blocked?'primary':'danger')+'" data-user-toggle="'+escAttr(u.id)+'">'+esc(blocked ? T('unblock') : T('block'))+'</button> ' +
            '<button class="btn small danger" data-user-del="'+escAttr(u.id)+'">'+esc(T('del'))+'</button>' : ''))+'</td></tr>';
      }).join('') + '</table></div>'
    : '<p class="muted">'+esc(T('noData'))+'</p>') + '</div>';
  el.innerHTML = html;
  el.querySelectorAll('[data-mgr-del]').forEach(function(b){
    b.onclick = function(){
      var a = findIn('admins', b.getAttribute('data-mgr-del'));
      if(a && (a.role === 'owner' || a.id === OWNER_UID)){ toast(T('ownerRow')); return; }
      if(!window.confirm(T('confirmDelete'))) return;
      deleteDoc('admins', b.getAttribute('data-mgr-del')).then(function(){ toast(T('deleted')); renderUsers(); });
    };
  });
  /* Update 2: Accounts block/allow + delete (mg_users, owner only). */
  el.querySelectorAll('[data-user-toggle]').forEach(function(b){
    b.onclick = function(){
      toggleUserBlock(b.getAttribute('data-user-toggle')).then(function(ok){ if(ok) toast(T('saved')); }).catch(function(){ toast(T('saveError')); });
    };
  });
  el.querySelectorAll('[data-user-del]').forEach(function(b){
    b.onclick = function(){
      var u = findIn('users', b.getAttribute('data-user-del'));
      if(!u || isOwnerAccount(u)){ toast(T('ownerRow')); return; }
      if(!window.confirm(T('confirmDelete'))) return;
      deleteUserAccount(u.id).then(function(ok){ if(ok) toast(T('deleted')); }).catch(function(){ toast(T('saveError')); });
    };
  });
  el.querySelectorAll('[data-mgr-revoke]').forEach(function(b){
    b.onclick = function(){
      var a = findIn('admins', b.getAttribute('data-mgr-revoke'));
      if(!a) return;
      var data = Object.assign({}, a); delete data.id; data.revoked = true;
      writeDoc('admins', a.id, data, 'revoke').then(function(){ toast(T('saved')); renderUsers(); });
    };
  });
  el.querySelectorAll('[data-mgr-restore]').forEach(function(b){
    b.onclick = function(){
      var a = findIn('admins', b.getAttribute('data-mgr-restore'));
      if(!a) return;
      var data = Object.assign({}, a); delete data.id; data.revoked = false;
      writeDoc('admins', a.id, data, 'restore').then(function(){ toast(T('saved')); renderUsers(); });
    };
  });
  el.querySelectorAll('[data-mgr-edit]').forEach(function(b){
    b.onclick = function(){
      var a = findIn('admins', b.getAttribute('data-mgr-edit'));
      if(!a) return;
      var card = $('#staff-edit-card'); var body = $('#staff-edit-body');
      card.hidden = false;
      body.innerHTML = '<p><b dir="ltr">'+esc(a.email||a.id)+'</b></p>' + permMatrixHTML('staff', a.permissions || {}) +
        '<div class="row" style="margin-top:10px"><button class="btn primary" id="btn-staff-save">'+esc(T('save'))+'</button></div>';
      $('#btn-staff-save').onclick = function(){
        var perms = readPermMatrix('staff', body);
        var data = Object.assign({}, a); delete data.id; data.permissions = perms;
        writeDoc('admins', a.id, data, 'permissions').then(function(){ toast(T('saved')); renderUsers(); });
      };
      card.scrollIntoView();
    };
  });
  var createBtn = $('#btn-inv-create');
  if(createBtn) createBtn.onclick = function(){
    var email = ($('#inv-email').value || '').trim().toLowerCase();
    var days = parseInt(($('#inv-days').value || '7'), 10) || 7;
    if(!email || email.indexOf('@') < 0){ toast(T('email')); return; }
    var perms = readPermMatrix('inv', el);
    var code = 'INV-' + randHex(4).toUpperCase();
    var inv = { email:email, permissions:perms, expiresAt: Date.now() + days*86400000,
      used:false, usedBy:null, revoked:false, createdBy: S.user ? S.user.uid : 'owner',
      createdAt: new Date().toISOString() };
    writeDoc('invites', code, inv, 'invite.create').then(function(){
      var link = (window.MG_ADMIN_URL || location.origin + location.pathname) + '#invite=' + code;
      var res = $('#inv-result');
      if(res) res.innerHTML = '<p class="msg ok">'+esc(T('inviteLink'))+'</p><div class="row"><input readonly dir="ltr" value="'+escAttr(link)+'" id="inv-link-out"><button class="btn" id="btn-inv-copy">'+esc(T('copy'))+'</button></div>';
      var cp = $('#btn-inv-copy');
      if(cp) cp.onclick = function(){
        var inp = $('#inv-link-out'); if(inp){ inp.select(); try{ document.execCommand('copy'); }catch(e){} }
        toast(T('codeCopied'));
      };
      toast(T('saved')); renderUsers();
    });
  };
  el.querySelectorAll('[data-inv-revoke]').forEach(function(b){
    b.onclick = function(){
      var inv = findIn('invites', b.getAttribute('data-inv-revoke'));
      if(!inv) return;
      var data = Object.assign({}, inv); delete data.id; data.revoked = true;
      writeDoc('invites', inv.id, data, 'invite.revoke').then(function(){ toast(T('saved')); renderUsers(); });
    };
  });
  el.querySelectorAll('[data-inv-del]').forEach(function(b){
    b.onclick = function(){
      if(!window.confirm(T('confirmDelete'))) return;
      deleteDoc('invites', b.getAttribute('data-inv-del')).then(function(){ toast(T('deleted')); renderUsers(); });
    };
  });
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

/* ---------- SECTION B: booking requests section + settings ----------
   Paste the functions below right before the "saved trips" comment
   (anchor: "/* ---------- saved trips ---------- *​/", ~line 2404).
   Wiring edits (COLLS, PERM_MODULES, PERM_MAP, canViewSection,
   renderSection, titles, S, emptyData, loadAll, nav + section element
   in index.html) are in admin-booking-PATCH-NOTES.md, edits 2–9. */

/* Admin-editable booking texts (the tb() keys in the public patch).
   bookThis / bkTarget stay bundled-only (button chrome, not form text). */
var BK_TEXT_KEYS = ['bookingTitle','bookingSub','bkSend','bkSuccess','bkOffline','bkFailed','bkLimit','bkName','bkDate','bkPhone','errName','errDate','errDatePast','errPhone'];
var BK_TEXT_LABELS = {
  bookingTitle:'عنوان النموذج', bookingSub:'الوصف تحت العنوان',
  bkSend:'نص زر الإرسال', bkSuccess:'رسالة النجاح',
  bkOffline:'رسالة عدم الاتصال', bkFailed:'رسالة فشل الإرسال',
  bkLimit:'رسالة بلوغ الحد اليومي', bkName:'تسمية حقل الاسم',
  bkDate:'تسمية حقل التاريخ', bkPhone:'تسمية حقل التليفون',
  errName:'رسالة خطأ الاسم', errDate:'رسالة خطأ التاريخ',
  errDatePast:'رسالة التاريخ الماضي', errPhone:'رسالة خطأ التليفون'
};
function bookingTextInputs(b){
  var t = (b && b.texts) || {};
  return BK_TEXT_KEYS.map(function(k){
    var v = t[k] || {};
    return '<div><label>'+esc(BK_TEXT_LABELS[k])+' (ar)</label><input data-bk-text="'+k+'.ar" value="'+escAttr(v.ar||'')+'"></div>'
      + '<div><label>'+esc(BK_TEXT_LABELS[k])+' (en)</label><input data-bk-text="'+k+'.en" value="'+escAttr(v.en||'')+'"></div>';
  }).join('');
}
function reqStatusLabel(s){
  if(s === 'confirmed') return T('reqConfirmed');
  if(s === 'rejected') return T('reqRejected');
  return T('reqNew');
}
function setReqStatus(id, status){
  var r = findIn('requests', id);
  if(!r) return;
  var data = Object.assign({}, r); delete data.id; data.status = status;
  writeDoc('requests', id, data, 'request.' + status).then(function(){ toast(T('saved')); renderRequests(); }).catch(function(){});
}
function exportRequestsCSV(){
  var headers = ['id','targetType','targetId','targetName','name','date','phone','status','deviceId','day','createdAt'];
  function q(v){
    v = v == null ? '' : String(v);
    return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  }
  var lines = [headers.join(',')];
  (D.requests || []).forEach(function(r){
    var tgt = r.targetType === 'service' ? findIn('services', r.targetId) : findIn('places', r.targetId);
    var row = { id:r.id, targetType:r.targetType, targetId:r.targetId,
      targetName: tgt ? L(tgt.name) : '', name:r.name, date:r.date, phone:r.phone,
      status:r.status, deviceId:r.deviceId, day:r.day, createdAt:r.createdAt };
    lines.push(headers.map(function(h){ return q(row[h]); }).join(','));
  });
  download('masrguide-requests.csv', '\ufeff' + lines.join('\n'), 'text/csv;charset=utf-8');
}
function exportRequestsJSON(){
  download('masrguide-requests.json', JSON.stringify(D.requests || [], null, 1), 'application/json');
}
function renderRequests(){
  var el = $('#sec-requests');
  var b = (D.settings && D.settings.booking) || {};
  var all = D.requests || [];
  var counts = { all: all.length, new: 0, confirmed: 0, rejected: 0 };
  all.forEach(function(r){ if(counts[r.status] != null) counts[r.status]++; });
  var f = S.reqFilter || 'all';
  var list = all.filter(function(r){ return f === 'all' || r.status === f; })
    .slice().sort(function(x, y){ return (y.createdAt || 0) - (x.createdAt || 0); });
  el.innerHTML = '<div class="card"><h3>'+esc(T('reqSettings'))+'</h3>'
    + '<p class="muted small">'+esc(T('reqEnabledNote'))+'</p>'
    + '<div class="form-grid">'
    + '<div><label><input type="checkbox" id="bk-set-enabled" '+(b.enabled ? 'checked' : '')+'> '+esc(T('reqEnabled'))+'</label></div>'
    + '<div><label>'+esc(T('reqDailyCap'))+'</label><input id="bk-set-cap" type="number" min="1" max="100" value="'+escAttr(String(b.dailyCap == null ? 5 : b.dailyCap))+'"></div>'
    + '</div>'
    + '<p class="muted small">'+esc(T('reqLimitNote'))+'</p>'
    + '<h4>'+esc(T('reqTexts'))+'</h4><div class="form-grid">'
    + bookingTextInputs(b)
    + '</div>'
    + '<div class="row" style="margin-top:10px"><button class="btn primary" id="btn-bk-set-save" '+(canEdit() ? '' : 'disabled')+'>'+esc(T('save'))+'</button></div></div>'
    + '<div class="card"><h3>'+esc(T('navRequests'))+' ('+all.length+')</h3>'
    + '<div class="row"><select id="req-filter" style="width:180px">'
    + '<option value="all"'+(f === 'all' ? ' selected' : '')+'>'+esc(T('all'))+' ('+counts.all+')</option>'
    + '<option value="new"'+(f === 'new' ? ' selected' : '')+'>'+esc(T('reqNew'))+' ('+counts.new+')</option>'
    + '<option value="confirmed"'+(f === 'confirmed' ? ' selected' : '')+'>'+esc(T('reqConfirmed'))+' ('+counts.confirmed+')</option>'
    + '<option value="rejected"'+(f === 'rejected' ? ' selected' : '')+'>'+esc(T('reqRejected'))+' ('+counts.rejected+')</option></select>'
    + ' <button class="btn" id="btn-req-exp-csv">'+esc(T('reqExportCsv'))+'</button>'
    + ' <button class="btn" id="btn-req-exp-json">'+esc(T('reqExportJson'))+'</button></div>'
    + (list.length ? '<div class="table-wrap"><table><tr><th>'+esc(T('reqTarget'))+'</th><th>'+esc(T('reqName'))+'</th><th>'+esc(T('reqDate'))+'</th><th>'+esc(T('reqPhone'))+'</th><th>'+esc(T('reqCreated'))+'</th><th>'+esc(T('reqStatus'))+'</th><th>'+esc(T('actions'))+'</th></tr>'
    + list.map(function(r){
        var tgt = r.targetType === 'service' ? findIn('services', r.targetId) : findIn('places', r.targetId);
        var tgtName = tgt ? L(tgt.name) : (r.targetId || '');
        var at = r.createdAt ? new Date(r.createdAt).toISOString().slice(0, 16).replace('T', ' ') : '';
        return '<tr><td>'+esc(tgtName)+'</td><td>'+esc(r.name || '')+'</td><td dir="ltr">'+esc(r.date || '')+'</td><td dir="ltr">'+esc(r.phone || '')+'</td><td dir="ltr">'+esc(at)+'</td><td>'+esc(reqStatusLabel(r.status))+'</td>'
          + '<td><button class="btn small" data-req-ok="'+escAttr(r.id)+'" '+(canEdit() ? '' : 'disabled')+'>'+esc(T('reqConfirm'))+'</button> '
          + '<button class="btn small" data-req-no="'+escAttr(r.id)+'" '+(canEdit() ? '' : 'disabled')+'>'+esc(T('reqReject'))+'</button> '
          + '<button class="btn small danger" data-req-del="'+escAttr(r.id)+'" '+(canEdit() ? '' : 'disabled')+'>'+esc(T('del'))+'</button></td></tr>';
      }).join('') + '</table></div>' : '<p class="muted">'+esc(T('noData'))+'</p>') + '</div>';
  $('#btn-bk-set-save').onclick = function(){
    var cap = parseInt(($('#bk-set-cap') || {}).value, 10);
    if(isNaN(cap) || cap < 1) cap = 5;
    if(cap > 100) cap = 100;
    var texts = {};
    $$('#sec-requests [data-bk-text]').forEach(function(inp){
      var parts = inp.getAttribute('data-bk-text').split('.');
      texts[parts[0]] = texts[parts[0]] || {};
      texts[parts[0]][parts[1]] = inp.value;
    });
    var doc = { enabled: !!($('#bk-set-enabled') || {}).checked, dailyCap: cap, texts: texts };
    writeDoc('settings', 'booking', doc, 'booking.settings').then(function(){
      D.settings.booking = doc; toast(T('saved')); renderRequests();
    }).catch(function(){});
  };
  $('#req-filter').onchange = function(e){ S.reqFilter = e.target.value; renderRequests(); };
  $('#btn-req-exp-csv').onclick = function(){ exportRequestsCSV(); };
  $('#btn-req-exp-json').onclick = function(){ exportRequestsJSON(); };
  el.querySelectorAll('[data-req-ok]').forEach(function(btn){
    btn.onclick = function(){ setReqStatus(btn.getAttribute('data-req-ok'), 'confirmed'); };
  });
  el.querySelectorAll('[data-req-no]').forEach(function(btn){
    btn.onclick = function(){ setReqStatus(btn.getAttribute('data-req-no'), 'rejected'); };
  });
  el.querySelectorAll('[data-req-del]').forEach(function(btn){
    btn.onclick = function(){
      if(!window.confirm(T('confirmDelete'))) return;
      deleteDoc('requests', btn.getAttribute('data-req-del')).then(function(){ toast(T('deleted')); renderRequests(); });
    };
  });
}

/* ---------- SECTION C: services bulk import ----------
   Paste the functions below right after renderRequests (same insert
   point as SECTION B). Wiring: renderImport edits in
   admin-booking-PATCH-NOTES.md, edits 13–14. Mirrors the places
   import (validatePlaceRow / rowToPlace / handleImportRows) and reuses
   parseImportCSV / parseImportJSON / download / writeDoc / writeAudit /
   toast / T / canEdit / renderImport. */
function validateServiceRow(r, existingIds, fileIds){
  var errs = [];
  if(!r.id) errs.push(T('errMissingId'));
  if(r.id && fileIds.has(r.id)) errs.push(T('errDupId'));
  if(r.type && ['restaurant', 'market', 'pharmacy', 'hotel', 'hospital'].indexOf(String(r.type).trim()) < 0) errs.push(T('errBadType'));
  if(r.rating !== '' && r.rating != null && (isNaN(Number(r.rating)) || Number(r.rating) < 0 || Number(r.rating) > 5)) errs.push(T('errBadRating'));
  if(r.lat !== '' && r.lat != null && (isNaN(Number(r.lat)) || Number(r.lat) < 22 || Number(r.lat) > 31.7)) errs.push(T('errBadCoords') + ': lat');
  if(r.lng !== '' && r.lng != null && (isNaN(Number(r.lng)) || Number(r.lng) < 25 || Number(r.lng) > 36)) errs.push(T('errBadCoords') + ': lng');
  if(r.coordsVerified && ['verified', 'approximate', 'none'].indexOf(String(r.coordsVerified).trim()) < 0) errs.push(T('errBadCoordsVerified'));
  if(r.phoneVerified && ['true', 'false'].indexOf(String(r.phoneVerified).trim()) < 0) errs.push(T('errBadPhoneVerified'));
  if(r.listingLevel && ['free', 'paid'].indexOf(String(r.listingLevel).trim()) < 0) errs.push(T('errBadListingLevel'));
  if(r.listingPrice !== '' && r.listingPrice != null && (isNaN(Number(r.listingPrice)) || Number(r.listingPrice) < 0)) errs.push(T('errBadListingPrice'));
  if(r.listingStartDate && !/^\d{4}-\d{2}-\d{2}$/.test(String(r.listingStartDate).trim())) errs.push(T('errBadDate'));
  return errs;
}
/* rowToService(r, ex): same preserve-on-import rule as rowToPlace — a blank
   cell means "no change", never "delete the existing value". */
function rowToService(r, ex){
  function num(v){ return v === '' || v == null ? null : Number(v); }
  function bi(ar, en){ return {ar: ar || '', en: en || ''}; }
  var levelRaw = String(r.listingLevel || '').trim();
  var level = (levelRaw === 'paid' || levelRaw === 'free') ? levelRaw : (ex ? ex.listingLevel : null) || 'free';
  var start = String(r.listingStartDate || '').trim();
  var out = {
    id: String(r.id || '').trim(), type: (r.type && String(r.type).trim()) || (ex ? ex.type : null) || 'restaurant', city: r.city || '',
    gov: (r.gov_ar || r.gov_en) ? bi(r.gov_ar, r.gov_en) : (r.gov || null), source: r.source || '',
    name: bi(r.name_ar, r.name_en), rating: num(r.rating), dist: r.dist || '',
    hours: bi(r.hours_ar, r.hours_en),
    lat: num(r.lat), lng: num(r.lng),
    coordsVerified: (function(){
      var v = String(r.coordsVerified || '').trim(); if(v) return v;
      var hasLat = r.lat !== '' && r.lat != null, hasLng = r.lng !== '' && r.lng != null;
      var latChanged = hasLat && ex && Number(r.lat) !== ex.lat;
      var lngChanged = hasLng && ex && Number(r.lng) !== ex.lng;
      if(ex && ex.coordsVerified && !latChanged && !lngChanged) return ex.coordsVerified;
      return (hasLat || (ex && ex.lat != null)) ? 'approximate' : 'none';
    })(),
    coordsSource: r.coordsSource || '', address: r.address || '', mapsLink: r.mapsLink || '',
    phone: r.phone || '', phoneSource: r.phoneSource || '',
    phoneVerified: (function(){ var v = String(r.phoneVerified || '').trim(); if(v === 'true') return true; if(v === 'false') return false; return null; })(),
    phoneNote: r.phoneNote || '',
    listingLevel: level,
    listingPrice: level === 'paid' ? num(r.listingPrice) : null,
    listingStartDate: level === 'paid' ? (start || null) : null
  };
  out = fillBlanksFrom(out, ex);
  /* A free listing carries no price/start date, even if the old record had one. */
  if(out.listingLevel !== 'paid'){ out.listingPrice = null; out.listingStartDate = null; }
  return out;
}
function handleServiceRows(arr){
  var existingIds = new Set(D.services.map(function(s){ return s.id; }));
  var fileIds = new Set();
  S.serviceImportRows = arr.map(function(r){
    if(r._parseError){ r._errs = [r._parseError]; return r; }
    r._errs = validateServiceRow(r, existingIds, fileIds);
    if(r.id) fileIds.add(r.id);
    return r;
  });
  renderImport();
}
function serviceImportHTML(){
  var rows = S.serviceImportRows;
  var ok = rows ? rows.filter(function(r){ return !r._errs.length; }) : [];
  var bad = rows ? rows.filter(function(r){ return r._errs.length; }) : [];
  var html = '<div class="card"><h3>'+esc(T('svcImportTitle'))+'</h3>'
    + '<p class="muted">'+esc(T('importMode'))+': '+esc(T('upsert'))+'</p>'
    + '<input type="file" id="imp-svc-file" accept=".csv,.json,.xlsx,.xls">'
    + '<div class="row" style="margin-top:10px">'
    + '<button class="btn" id="btn-svc-tpl-csv">'+esc(T('svcTemplateCsv'))+'</button>'
    + '<button class="btn" id="btn-svc-tpl-json">'+esc(T('svcTemplateJson'))+'</button>'
    + '<button class="btn" id="btn-svc-exp-csv">'+esc(T('exportServicesCsv'))+'</button></div></div>';
  if(rows){
    html += '<div class="card"><h3>'+esc(T('preview'))+' — '+esc(T('rowsOk'))+': '+ok.length+' • '+esc(T('rowsBad'))+': '+bad.length+'</h3>'
      + '<div class="table-wrap"><table><tr><th>#</th><th>'+esc(T('placeId'))+'</th><th>'+esc(T('name'))+'</th><th>'+esc(T('type'))+'</th><th>'+esc(T('status'))+'</th></tr>'
      + rows.slice(0, 100).map(function(r, i){
          return '<tr'+(r._errs.length ? ' class="err-row"' : '')+'><td>'+(i + 1)+'</td><td dir="ltr">'+esc(r.id || '')+'</td><td>'+esc(r.name_ar || r.name_en || '')+'</td><td>'+esc(r.type || '')+'</td><td>'+(r._errs.length ? esc(r._errs.join('؛ ')) : '✓')+'</td></tr>';
        }).join('') + '</table></div>'
      + (rows.length > 100 ? '<p class="muted small">… '+rows.length+' rows total</p>' : '')
      + '<div class="row" style="margin-top:10px"><button class="btn primary" id="btn-do-svc-import" '+(canEdit() && ok.length ? '' : 'disabled')+'>'+esc(T('importNow'))+' ('+ok.length+')</button>'
      + '<button class="btn" id="btn-clear-svc-import">'+esc(T('cancel'))+'</button></div></div>';
  }
  return html;
}
function bindServiceImport(){
  var tplCsv = $('#btn-svc-tpl-csv');
  if(!tplCsv) return;
  tplCsv.onclick = function(){
    var header = 'id,type,city,gov_ar,gov_en,name_ar,name_en,rating,dist,hours_ar,hours_en,lat,lng,coordsVerified,coordsSource,address,mapsLink,phone,phoneSource,phoneVerified,phoneNote,listingLevel,listingPrice,listingStartDate,source';
    var ex = 'svc-cairo-1,restaurant,القاهرة,القاهرة,Cairo,مطعم النيل,Nile Restaurant,4.5,0.5 كم,يومياً 9 ص – 11 م,Daily 9 AM – 11 PM,30.0444,31.2357,verified,map.geocode,كورنيش النيل,,,,,,free,,,';
    download('masrguide-services-template.csv', '\ufeff' + header + '\n' + ex + '\n', 'text/csv;charset=utf-8');
  };
  $('#btn-svc-tpl-json').onclick = function(){
    download('masrguide-services-template.json', JSON.stringify([{id:'svc-cairo-1', type:'restaurant', city:'القاهرة', gov_ar:'القاهرة', gov_en:'Cairo', name_ar:'مطعم النيل', name_en:'Nile Restaurant', rating:4.5, dist:'0.5 كم', hours_ar:'يومياً 9 ص – 11 م', hours_en:'Daily 9 AM – 11 PM', lat:30.0444, lng:31.2357, coordsVerified:'verified', coordsSource:'map.geocode', address:'كورنيش النيل', mapsLink:'', phone:'', phoneSource:'', phoneVerified:null, phoneNote:'', listingLevel:'free', listingPrice:null, listingStartDate:null, source:''}], null, 1), 'application/json');
  };
  $('#btn-svc-exp-csv').onclick = function(){ exportServicesCSV(); };
  var fileInput = $('#imp-svc-file');
  fileInput.onchange = function(){
    var f = fileInput.files[0]; if(!f) return;
    var name = f.name.toLowerCase();
    if(name.endsWith('.json')){
      var r = new FileReader();
      r.onload = function(){ handleServiceRows(parseImportJSON(r.result)); };
      r.readAsText(f);
    } else if(name.endsWith('.csv')){
      var r2 = new FileReader();
      r2.onload = function(){ handleServiceRows(parseImportCSV(r2.result)); };
      r2.readAsText(f);
    } else if(name.endsWith('.xlsx') || name.endsWith('.xls')){
      if(!window.XLSX){ toast('SheetJS not loaded'); return; }
      var r3 = new FileReader();
      r3.onload = function(){
        var wb = XLSX.read(r3.result, {type:'array'});
        var ws = wb.Sheets[wb.SheetNames[0]];
        handleServiceRows(XLSX.utils.sheet_to_json(ws, {defval:''}));
      };
      r3.readAsArrayBuffer(f);
    }
  };
  var clr = $('#btn-clear-svc-import');
  if(clr) clr.onclick = function(){ S.serviceImportRows = null; renderImport(); };
  var go = $('#btn-do-svc-import');
  if(go) go.onclick = function(){
    var valid = S.serviceImportRows.filter(function(r){ return !r._errs.length; });
    var chain = Promise.resolve();
    valid.forEach(function(r){
      var s = rowToService(r, findIn('services', String(r.id||'').trim()));
      chain = chain.then(function(){ return writeDoc('services', s.id, stripId(s), 'import'); });
    });
    chain.then(function(){
      writeAudit('import', 'mg_services/bulk', null, {count: valid.length, at: new Date().toISOString()});
      toast(T('saved') + ' (' + valid.length + ')');
      S.serviceImportRows = null; renderImport();
    });
  };
}

/* ---------- saved trips ---------- */
function renderTrips(){
  var el = $('#sec-trips');
  /* Update 2: saved-trips list — admin sees the LIST ONLY (titles, dates,
     day/stop counts), never the trip content; creating a trip needs no
     approval. Tolerates both mg_trips doc shapes (see tripDateText). */
  el.innerHTML = '<div class="card"><h3>'+esc(T('navTrips'))+' ('+D.trips.length+')</h3>' +
    '<p class="muted small">'+esc(T('tripsNote'))+'</p>' +
    (D.trips.length ? '<div class="table-wrap"><table><tr><th>'+esc(T('user'))+'</th><th>'+esc(T('title'))+'</th><th>'+esc(T('date'))+'</th><th>'+esc(T('days'))+'</th><th>'+esc(T('stops'))+'</th><th>'+esc(T('actions'))+'</th></tr>' +
    D.trips.map(function(t){
      return '<tr><td dir="ltr">'+esc(t.userId||t.userEmail||t.email||'')+'</td><td>'+esc(L(t.title)||'—')+'</td><td>'+esc(tripDateText(t))+'</td><td>'+esc(String(tripDayCount(t)))+'</td><td>'+esc(String(tripStopCount(t)))+'</td>' +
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
/* ---------- shared outings config (today + friends) — admin mirror ----------
   Mirrors MG_OUTINGS_DEFAULTS in the public site exactly (see
   ~/workspace/masrguide-v2/outings-config-fragment.js). getBotConfig()
   merges the stored mg_settings/bot `outings` field onto these defaults
   with the same semantics as the public outingConfig(). */
var DEFAULT_OUTINGS = {
  today: {
    weights: { govBonus: 20, interestBonus: 0, featured: 1, priceKnown: 2, priceFits: 3, durationFits: 1 },
    minGovCandidates: 4,
    texts: {},
    options: { people: ["1","2","35","6"], budget: [0,100,300,1000,"any"], time: [2,5,12] }
  },
  friends: {
    weights: { govBonus: 20, interestBonus: 5, featured: 1, priceKnown: 2, priceFits: 3, durationFits: 1 },
    minGovCandidates: 4,
    texts: {},
    options: { group: ["2","35","610","10"], budget: [0,500,1500,5000,"any"], time: [2,5,12] }
  }
};
/* Text keys per flow: [config key, i18n fallback key, AI label key, long-text?] */
var OUTINGS_TEXTS = {
  today: [
    ['bannerTitle','tdTitle','outTBannerTitle', false],
    ['bannerSub','tdSub','outTBannerSub', true],
    ['bannerCta','tdStart','outTBannerCta', false],
    ['qPeople','tdQPeople','outTQPeople', false],
    ['qBudget','tdQBudget','outTQBudget', false],
    ['qGov','tdQCity','outTQGov', false],
    ['qTime','tdQTime','outTQTime', false],
    ['results','tdResults','outTResults', false]
  ],
  friends: [
    ['bannerTitle','foTitle','outTBannerTitle', false],
    ['bannerSub','foSub','outTBannerSub', true],
    ['bannerCta','foStart','outTBannerCta', false],
    ['qGroup','foQGroup','outTQGroup', false],
    ['qBudget','foQBudget','outTQBudget', false],
    ['qInterests','foQInterests','outTQInterests', false],
    ['qGov','tdQCity','outTQGov', false],
    ['qTime','tdQTime','outTQTime', false],
    ['results','foResults','outTResults', false]
  ]
};
var OUTING_WEIGHTS = ['govBonus','interestBonus','featured','priceKnown','priceFits','durationFits'];
var OUTING_WEIGHT_LABELS = {govBonus:'outWgovBonus', interestBonus:'outWinterestBonus', featured:'outWfeatured', priceKnown:'outWpriceKnown', priceFits:'outWpriceFits', durationFits:'outWdurationFits'};
/* Embedded ar/en fallback strings for the 15 distinct i18n fallback keys,
   copied verbatim from ~/workspace/masrguide-v2/i18n-v2.js. Used only when
   the live translation table (D.translations) has no value for the key. */
var OUTINGS_FALLBACK_TEXT = {
  tdTitle: {ar:'عايز أخرج النهارده', en:'Going out today?'},
  tdSub: {ar:'٣ أسئلة بس وهنرشحلك أحسن ٣ أماكن للنهارده', en:'Just 3 questions and we\'ll suggest the best 3 places for today'},
  tdStart: {ar:'يلا نخرج', en:'Let\'s go out'},
  tdQPeople: {ar:'خارج مع كام واحد؟', en:'How many people are going?'},
  tdQBudget: {ar:'ميزانية التذاكر للفرد كام؟', en:'What is the ticket budget per person?'},
  tdQCity: {ar:'فين؟', en:'Where?'},
  tdQTime: {ar:'وقت قد إيه معاك؟', en:'How much time do you have?'},
  tdResults: {ar:'ترشيحات النهارده ليك', en:'Today\'s picks for you'},
  foTitle: {ar:'عايز أخرج مع صحابي', en:'Going out with friends?'},
  foSub: {ar:'٣ أسئلة بس وهنرشحلك أحسن ٣ أماكن تخرجوا فيها مع صحابك', en:'Just 3 questions and we\'ll suggest the best 3 places for you and your friends'},
  foStart: {ar:'يلا نخرج مع صحابنا', en:'Let\'s go out with friends'},
  foQGroup: {ar:'خارجين كام واحد؟', en:'How many friends are going?'},
  foQBudget: {ar:'الميزانية المشتركة للتذاكر كام؟', en:'What is the shared ticket budget?'},
  foQInterests: {ar:'إيه أنواع الخروجات اللي بتحبوها؟ (ممكن تختاروا أكتر من نوع)', en:'What kinds of outings do you like? (you can choose more than one)'},
  foResults: {ar:'ترشيحات الخروجة مع صحابك', en:'Picks for your friends outing'}
};
/* Fallback text for an outing text field: live translation table first,
   then the embedded ar/en table above, else ''. */
function outingFallback(lang, fbKey){
  var vals = ((D.translations[lang]||{}).values||{})[fbKey];
  if(vals && vals.text) return vals.text;
  var row = OUTINGS_FALLBACK_TEXT[fbKey];
  if(row) return row[lang] || row.ar || '';
  return '';
}
var DEFAULT_PACKING = {ar:['حذاء مريح','كاميرا','زجاجة ماء','واقي شمس'], en:['Comfortable shoes','Camera','Water bottle','Sunscreen']};
function getBotConfig(){
  var stored = (D.settings && D.settings.bot) || {};
  var cfg = JSON.parse(JSON.stringify(DEFAULT_BOT));
  ['welcome','questions','replies'].forEach(function(sec){
    if(stored[sec]) Object.keys(stored[sec]).forEach(function(k){
      if(sec === 'welcome'){
        // welcome values are STRINGS per language, not objects — Object.assign
        // on a string yields a char-index object ("[object Object]" in the
        // textarea, corrupting the doc on save). Replace only real strings;
        // a previously corrupted value (char-index object, or the literal
        // "[object Object]" string a bad save wrote back) is ignored — the
        // default is kept, and the next save heals it from the textarea.
        if(typeof stored[sec][k] === 'string' && stored[sec][k] !== '[object Object]') cfg[sec][k] = stored[sec][k];
      } else {
        cfg[sec][k] = Object.assign({}, cfg[sec][k] || {}, stored[sec][k]);
      }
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
  cfg.outings = JSON.parse(JSON.stringify(DEFAULT_OUTINGS));
  if(stored.outings){
    var ovOut = stored.outings;
    ["today","friends"].forEach(function(f){
      if(!ovOut[f]) return;
      if(ovOut[f].weights) Object.assign(cfg.outings[f].weights, ovOut[f].weights);
      if(ovOut[f].minGovCandidates!=null) cfg.outings[f].minGovCandidates = ovOut[f].minGovCandidates;
      if(ovOut[f].texts) cfg.outings[f].texts = ovOut[f].texts;
      if(ovOut[f].options) Object.keys(ovOut[f].options).forEach(function(k){ cfg.outings[f].options[k] = ovOut[f].options[k]; });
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
  function outingFlowHTML(flow){
    var o = cfg.outings[flow];
    var flowTitle = flow === 'today' ? T('outingToday') : T('outingFriends');
    var txtRows = OUTINGS_TEXTS[flow].map(function(spec){
      var key = spec[0], fbKey = spec[1], labelKey = spec[2], isLong = spec[3];
      var cur = ((o.texts[lang]||{})[key]) || '';
      var fb = outingFallback(lang, fbKey);
      var badge = cur ? ' <span class="badge">'+esc(T('outingCustom'))+'</span>' : '';
      var field = isLong
        ? '<textarea data-outing-text="'+flow+':'+key+'">'+esc(cur)+'</textarea>'
        : '<input data-outing-text="'+flow+':'+key+'" value="'+escAttr(cur)+'">';
      return '<div class="full"><label>'+esc(T(labelKey))+' ('+esc(lang)+')'+badge+'</label>'+field+
        '<div class="muted tiny">'+esc(T('outingDefault'))+': '+esc(fb)+'</div></div>';
    }).join('');
    var wRows = OUTING_WEIGHTS.map(function(w){
      var def = DEFAULT_OUTINGS[flow].weights[w];
      return '<div><label>'+esc(T(OUTING_WEIGHT_LABELS[w]))+' <span class="muted tiny">('+esc(T('outingDefault'))+': '+esc(String(def))+')</span></label><input type="number" step="1" data-outing-weight="'+flow+':'+w+'" value="'+escAttr(o.weights[w])+'"></div>';
    }).join('');
    var optRows = Object.keys(o.options).map(function(k){
      return '<div><b>'+esc(k)+'</b>: <span dir="ltr">'+esc(JSON.stringify(o.options[k]))+'</span></div>';
    }).join('');
    return '<div class="card" style="margin-top:12px"><h4>'+esc(flowTitle)+'</h4>' +
      '<h4>'+esc(T('outingTexts'))+'</h4><div class="form-grid">'+txtRows+'</div>' +
      '<h4>'+esc(T('outingWeights'))+'</h4><div class="form-grid">'+wRows+
      '<div><label>'+esc(T('outMinGov'))+' <span class="muted tiny">('+esc(T('outingDefault'))+': '+esc(String(DEFAULT_OUTINGS[flow].minGovCandidates))+')</span></label><input type="number" min="1" data-outing-min="'+flow+'" value="'+escAttr(o.minGovCandidates)+'"></div></div>' +
      '<h4>'+esc(T('outingOptions'))+'</h4>' + optRows +
      '<p class="muted small">'+esc(T('outingOptionsNote'))+'</p></div>';
  }
  var outingsCard = '<div class="card"><h3>'+esc(T('outingsTitle'))+'</h3><p class="muted small">'+esc(T('outingsNote'))+'</p>' +
    outingFlowHTML('today') + outingFlowHTML('friends') + '</div>';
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
    outingsCard +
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
    el.querySelectorAll('[data-outing-text]').forEach(function(inp){
      var parts = inp.getAttribute('data-outing-text').split(':');
      var flow = parts[0], key = parts[1];
      next.outings[flow].texts[lang] = next.outings[flow].texts[lang] || {};
      var v = inp.value.trim();
      if(v) next.outings[flow].texts[lang][key] = v;
      else delete next.outings[flow].texts[lang][key];
      if(!Object.keys(next.outings[flow].texts[lang]).length) delete next.outings[flow].texts[lang];
    });
    el.querySelectorAll('[data-outing-weight]').forEach(function(inp){
      var parts = inp.getAttribute('data-outing-weight').split(':');
      var n = Number(inp.value);
      next.outings[parts[0]].weights[parts[1]] = isNaN(n) ? 0 : n;
    });
    el.querySelectorAll('[data-outing-min]').forEach(function(inp){
      var flow = inp.getAttribute('data-outing-min');
      next.outings[flow].minGovCandidates = Math.max(1, parseInt(inp.value, 10) || 1);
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
    // Staff see ONLY their own entries; owner sees all. No delete control.
    if(!S.isOwner && S.user && a.by !== S.user.uid) return false;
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
function seedImport(opts){
  opts = opts || {};
  var seed = window.MG_SEED;
  if(!seed){ toast(T('seedEmpty')); return Promise.resolve(); }
  if(FB.ready && D.places.length && !opts.quiet){
    if(!window.confirm(T('seedTitle') + ' — ' + D.places.length + ' places already exist. Overwrite?')) return Promise.resolve();
  }
  var prog = $('#seed-progress');
  function setProg(t){ if(prog) prog.textContent = t; }
  if(!FB.ready){
    D.places = seed.places.map(function(p){ return JSON.parse(JSON.stringify(p)); });
    D.services = seed.services.map(function(p){ return JSON.parse(JSON.stringify(p)); });
    D.categories = seed.categories.map(function(p){ return JSON.parse(JSON.stringify(p)); });
    D.pages = (seed.pages || []).map(function(p){ return JSON.parse(JSON.stringify(p)); });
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
  if(seed.pages && seed.pages.length){
    batchWrite(COLLS.pages, seed.pages.map(function(p){ var c = Object.assign({}, p); var id = c.id; delete c.id; return {id:id, data:c}; }));
  }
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

/* ---------- devices & sessions ---------- */
function renderDevices(){
  var el = $('#sec-devices');
  if(!S.isOwner){ el.innerHTML = '<div class="card"><p class="msg err">'+esc(T('ownerOnly'))+'</p></div>'; return; }
  var q = (S.devicesQuery || '').toLowerCase();
  var list = D.devices.filter(function(d){
    if(S.devicesFilter === 'blocked' && d.blocked !== true) return false;
    if(S.devicesFilter === 'active' && d.blocked === true) return false;
    if(q && String(d.deviceId||'').toLowerCase().indexOf(q) < 0 && String(d.browser||'').toLowerCase().indexOf(q) < 0 && String(d.os||'').toLowerCase().indexOf(q) < 0) return false;
    return true;
  });
  el.innerHTML = '<div class="card"><h3>'+esc(T('devicesTitle'))+' ('+D.devices.length+')</h3>' +
    '<p class="muted small" style="white-space:pre-line">'+esc(T('devicesNote'))+'</p>' +
    '<p class="muted small">'+esc(T('anonAuthNote'))+'</p>' +
    '<div class="row"><input id="dev-q" placeholder="'+escAttr(T('search'))+'" value="'+escAttr(S.devicesQuery||'')+'" style="flex:1">' +
    '<select id="dev-f" style="width:160px"><option value="all"'+(S.devicesFilter==='all'?' selected':'')+'>'+esc(T('all'))+'</option>' +
    '<option value="active"'+(S.devicesFilter==='active'?' selected':'')+'>'+esc(T('active'))+'</option>' +
    '<option value="blocked"'+(S.devicesFilter==='blocked'?' selected':'')+'>'+esc(T('blocked'))+'</option></select>' +
    '<button class="btn" id="btn-dev-refresh">'+esc(T('devicesRefresh'))+'</button></div>' +
    (list.length ? '<div class="table-wrap"><table><tr><th>'+esc(T('devId'))+'</th><th>'+esc(T('devType'))+'</th><th>'+esc(T('devBrowser'))+'</th><th>'+esc(T('devOS'))+'</th><th>'+esc(T('devFirst'))+'</th><th>'+esc(T('devLast'))+'</th><th>'+esc(T('devLoc'))+'</th><th>'+esc(T('devStatus'))+'</th><th>'+esc(T('actions'))+'</th></tr>' +
    list.map(function(d){
      var loc = [d.ipCity, d.ipCountry].filter(Boolean).join(', ') || (d.tz || '—');
      return '<tr'+(d.blocked?' class="draft-row"':'')+'><td dir="ltr">'+esc(shortId(d.deviceId||d.id))+'</td><td>'+esc(d.deviceType||'—')+'</td><td>'+esc(d.browser||'—')+'</td><td>'+esc(d.os||'—')+'</td><td>'+esc(fmtDate(d.firstSeen))+'</td><td>'+esc(fmtDate(d.lastSeen))+'</td><td>'+esc(loc)+'</td><td>'+esc(d.blocked ? T('blocked') : T('active'))+'</td>' +
        '<td><button class="btn small '+(d.blocked?'':'danger')+'" data-dev-toggle="'+escAttr(d.id)+'">'+esc(d.blocked ? T('unblock') : T('block'))+'</button></td></tr>';
    }).join('') + '</table></div>' : '<p class="muted">'+esc(T('devicesEmpty'))+'</p>') + '</div>';
  $('#dev-q').oninput = function(e){ S.devicesQuery = e.target.value; renderDevices(); var inp = $('#dev-q'); if(inp){ inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); } };
  $('#dev-f').onchange = function(e){ S.devicesFilter = e.target.value; renderDevices(); };
  $('#btn-dev-refresh').onclick = function(){ loadAll().then(function(){ renderDevices(); }); };
  el.querySelectorAll('[data-dev-toggle]').forEach(function(b){
    b.onclick = function(){
      var d = findIn('devices', b.getAttribute('data-dev-toggle'));
      if(!d) return;
      var data = Object.assign({}, d); delete data.id;
      data.blocked = d.blocked !== true;
      data.blockedAt = data.blocked ? Date.now() : null;
      data.blockedBy = data.blocked ? (S.user && S.user.email) : null;
      writeDoc('devices', d.id, data, data.blocked ? 'device.block' : 'device.unblock')
        .then(function(){ toast(T('saved')); renderDevices(); });
    };
  });
}

/* ---------- access mode ---------- */
function renderAccess(){
  // Copy helper: Clipboard API first, legacy textarea fallback on rejection
  // (a denied clipboard permission must not become an unhandled error).
  function legacyCopy(v){
    try{
      var ta = document.createElement('textarea'); ta.value = v; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      var ok = false; try{ ok = document.execCommand('copy'); }catch(e){}
      document.body.removeChild(ta);
      toast(ok ? T('codeCopied') : T('copyFailed'));
    }catch(e){ toast(T('copyFailed')); }
  }
  function copyText(v){
    if(navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(v).then(function(){ toast(T('codeCopied')); }).catch(function(){ legacyCopy(v); });
    } else legacyCopy(v);
  }
  var el = $('#sec-access');
  if(!S.isOwner){ el.innerHTML = '<div class="card"><p class="msg err">'+esc(T('ownerOnly'))+'</p></div>'; return; }
  var acc = (D.settings && D.settings.access) || {};
  var lock = (D.settings && D.settings.appLock) || {};
  var locked = lock.locked === true;
  var mode = acc.mode || 'public';
  function modeRadio(v, label){
    return '<label style="display:block;margin:6px 0"><input type="radio" name="acc-mode" value="'+v+'"'+(mode===v?' checked':'')+'> '+esc(label)+'</label>';
  }
  /* Generated codes are shown once (only their hashes are stored), so they
     live in S.lastGenCodes and are re-rendered by renderAccess() — the
     post-success loadAll()+renderAccess() must NOT wipe them. */
  function genCodesHTML(){
    var codes = S.lastGenCodes || [];
    if(!codes.length) return '';
    return '<p class="muted">'+esc(T('codeShowOnce'))+'</p>' +
      codes.map(function(c){
        return '<div class="row"><input readonly dir="ltr" value="'+escAttr(c)+'"><button class="btn small" data-copy-code="'+escAttr(c)+'">'+esc(T('copy'))+'</button></div>';
      }).join('') +
      '<div class="row" style="margin-top:10px"><button class="btn primary" id="btn-copy-all">'+esc(T('codeCopyAll'))+'</button> <button class="btn" id="btn-gen-hide">'+esc(T('hide'))+'</button></div>';
  }
  el.innerHTML = '<div class="card"><h3>'+esc(T('accessTitle'))+'</h3>' +
    '<p class="muted small" style="white-space:pre-line">'+esc(T('accessNote'))+'</p>' +
    modeRadio('public', T('accessModePublic')) + modeRadio('passcode', T('accessModePasscode')) + modeRadio('codes', T('accessModeCodes')) +
    '<div class="row" style="margin-top:10px"><button class="btn primary" id="btn-acc-mode">'+esc(T('save'))+'</button></div></div>' +
    '<div class="card"><h3>'+esc(T('passcodeSet'))+'</h3>' +
    '<p class="muted small">'+esc(acc.passcodeHash ? T('passcodeSet2') : T('passcodeNotSet'))+'</p>' +
    '<div class="form-grid"><div><label>'+esc(T('passcodeNew'))+'</label><input id="acc-pass1" type="password" dir="ltr"></div>' +
    '<div><label>'+esc(T('passcodeConfirm'))+'</label><input id="acc-pass2" type="password" dir="ltr"></div></div>' +
    '<div class="row" style="margin-top:10px"><button class="btn primary" id="btn-acc-pass">'+esc(T('passcodeChange'))+'</button></div></div>' +
    '<div class="card"><h3>'+esc(T('codeGen'))+'</h3>' +
    '<div class="form-grid"><div><label>'+esc(T('codeCount'))+'</label><input id="acc-code-count" type="number" value="5" min="1" max="50"></div>' +
    '<div><label>'+esc(T('codeLabel'))+'</label><input id="acc-code-label"></div>' +
    '<div><label>'+esc(T('codeExpiry'))+'</label><input id="acc-code-exp" type="date"></div>' +
    '<div><label>'+esc(T('codeMaxUses'))+'</label><input id="acc-code-max" type="number" value="1" min="1"></div></div>' +
    '<div class="row" style="margin-top:10px"><label><input type="checkbox" id="acc-code-single" checked> '+esc(T('codeSingle'))+'</label>' +
    '<button class="btn primary" id="btn-acc-gen">'+esc(T('codeGenerate'))+'</button></div>' +
    '<div id="acc-gen-out" style="margin-top:10px">'+genCodesHTML()+'</div></div>' +
    '<div class="card"><h3>'+esc(T('codeGenList'))+' ('+D.accessCodes.length+')</h3>' +
    (D.accessCodes.length ? '<div class="table-wrap"><table><tr><th>'+esc(T('codeLabel'))+'</th><th>'+esc(T('codeHash'))+'</th><th>'+esc(T('codeUses'))+'</th><th>'+esc(T('codeExpiry'))+'</th><th>'+esc(T('codeStatus'))+'</th><th>'+esc(T('actions'))+'</th></tr>' +
    D.accessCodes.map(function(c){
      var st = c.revoked ? T('codeRevoked') : (c.expiresAt && c.expiresAt < Date.now() ? T('codeExpired') : ((c.maxUses && (c.uses||0) >= c.maxUses) ? T('codeUsedUp') : T('inviteActive')));
      return '<tr><td>'+esc(c.label||'')+'</td><td dir="ltr">'+esc(String(c.id||'').slice(0,12))+'</td><td>'+esc(String(c.uses||0)+' / '+String(c.maxUses||'∞'))+'</td><td>'+esc(fmtDateShort(c.expiresAt))+'</td><td>'+esc(st)+'</td>' +
        '<td>'+(c.revoked ? '<button class="btn small" data-code-enable="'+escAttr(c.id)+'">'+esc(T('codeEnable'))+'</button> ' : '<button class="btn small danger" data-code-revoke="'+escAttr(c.id)+'">'+esc(T('codeRevoke'))+'</button> ') +
        '<button class="btn small danger" data-code-del="'+escAttr(c.id)+'">'+esc(T('del'))+'</button></td></tr>';
    }).join('') + '</table></div>' : '<p class="empty-state">🔑 '+esc(T('codeGenEmpty'))+'</p>') + '</div>' +
    '<div class="card"><h3>'+esc(T('sessions'))+' ('+D.accessSessions.length+')</h3>' +
    (D.accessSessions.length ? '<div class="table-wrap"><table><tr><th>'+esc(T('sessionDevice'))+'</th><th>'+esc(T('accessTitle'))+'</th><th>'+esc(T('date'))+'</th><th>'+esc(T('sessionExpires'))+'</th><th>'+esc(T('codeStatus'))+'</th><th>'+esc(T('actions'))+'</th></tr>' +
    D.accessSessions.map(function(s){
      var st = s.revoked ? T('sessionRevoked') : (s.expiresAt && s.expiresAt < Date.now() ? T('codeExpired') : T('active'));
      return '<tr><td dir="ltr">'+esc(shortId(s.deviceId||s.id))+'</td><td>'+esc(s.mode||'')+'</td><td>'+esc(fmtDate(s.createdAt))+'</td><td>'+esc(fmtDate(s.expiresAt))+'</td><td>'+esc(st)+'</td>' +
        '<td>'+(s.revoked ? '' : '<button class="btn small danger" data-sess-revoke="'+escAttr(s.id)+'">'+esc(T('sessionRevoke'))+'</button>')+'</td></tr>';
    }).join('') + '</table></div>' : '<p class="empty-state">👥 '+esc(T('sessionsEmpty'))+'</p>') + '</div>' +
    '<div class="card"><h3>'+esc(T('hideForgot'))+'</h3>' +
    '<p class="muted small">'+esc(T('hideForgotNote'))+'</p>' +
    '<label><input type="checkbox" id="acc-hide-forgot"'+(acc.hideForgotPassword?' checked':'')+'> '+esc(T('hideForgot'))+'</label>' +
    '<div class="form-grid" style="margin-top:10px"><div><label>'+esc(T('sessionTimeout'))+'</label><input id="acc-timeout" type="number" value="'+escAttr(String(acc.sessionTimeoutMin || 30))+'" min="5" max="480"></div></div>' +
    '<p class="muted small">'+esc(T('sessionTimeoutNote'))+'</p>' +
    '<div class="row" style="margin-top:10px"><button class="btn primary" id="btn-acc-sec">'+esc(T('save'))+'</button></div></div>';
  $('#btn-acc-mode').onclick = function(){
    var v = 'public';
    $$('input[name="acc-mode"]').forEach(function(r){ if(r.checked) v = r.value; });
    var next = Object.assign({}, acc); next.mode = v;
    writeDoc('settings', 'access', next, 'access.mode').then(function(){ toast(T('accessModeSaved')); renderAccess(); });
  };
  $$('[data-copy-code]').forEach(function(b){
    b.onclick = function(){
      var v = b.getAttribute('data-copy-code');
      copyText(v);
    };
  });
  var copyAll = $('#btn-copy-all');
  if(copyAll) copyAll.onclick = function(){
    var txt = (S.lastGenCodes || []).join('\n');
    copyText(txt);
  };
  var hideGen = $('#btn-gen-hide');
  if(hideGen) hideGen.onclick = function(){ S.lastGenCodes = []; renderAccess(); };
  $('#btn-acc-pass').onclick = function(){
    var p1 = $('#acc-pass1').value, p2 = $('#acc-pass2').value;
    if(p1.length < 8){ toast(T('passcodeShort')); return; }
    if(p1 !== p2){ toast(T('passcodeMismatch')); return; }
    var salt = randHex(16);
    sha256Hex(salt + p1).then(function(hash){
      var next = Object.assign({}, acc); next.passcodeSalt = salt; next.passcodeHash = hash;
      return writeDoc('settings', 'access', next, 'access.passcode');
    }).then(function(){ toast(T('passcodeSaved')); renderAccess(); })
      .catch(function(){ toast(T('passcodeShort')); });
  };
  $('#btn-acc-gen').onclick = function(){
    var btn = $('#btn-acc-gen');
    var count = parseInt($('#acc-code-count').value || '5', 10) || 5;
    var label = $('#acc-code-label').value || '';
    var expVal = $('#acc-code-exp').value;
    var maxUses = $('#acc-code-single').checked ? 1 : (parseInt($('#acc-code-max').value || '1', 10) || 1);
    var out = $('#acc-gen-out');
    btn.disabled = true;
    out.innerHTML = '<p class="muted">'+esc(T('codeShowOnce'))+'</p><div id="acc-gen-list"></div>';
    var plain = [];
    var chain = Promise.resolve();
    for(var i=0;i<count;i++){
      (function(){
        var code = genCode();
        chain = chain.then(function(){
          return sha256Hex(code).then(function(hash){
            plain.push(code);
            return writeDoc('accessCodes', hash, { label:label, single: maxUses === 1, singleUse: maxUses === 1,
              expiresAt: expVal ? new Date(expVal + 'T23:59:59').getTime() : null,
              maxUses: maxUses, uses: 0, revoked:false,
              createdAt: new Date().toISOString(), createdBy: S.user ? S.user.email : '' }, 'code.create');
          });
        });
      })();
    }
    chain.then(function(){
      S.lastGenCodes = plain.slice();
      loadAll().then(function(){ renderAccess(); });
    }).catch(function(err){
      var code = (err && (err.code || err.message)) ? String(err.code || err.message) : '';
      out.innerHTML = '<p class="msg err">'+esc(T('codeGenFailed')) + (code ? ' ('+esc(code)+')' : '') + '</p>';
      btn.disabled = false;
    });
  };
  el.querySelectorAll('[data-code-revoke],[data-code-enable]').forEach(function(b){
    b.onclick = function(){
      var id = b.getAttribute('data-code-revoke') || b.getAttribute('data-code-enable');
      var c = findIn('accessCodes', id); if(!c) return;
      var data = Object.assign({}, c); delete data.id; data.revoked = !c.revoked;
      writeDoc('accessCodes', id, data, 'code.revoke').then(function(){ toast(T('saved')); renderAccess(); });
    };
  });
  el.querySelectorAll('[data-code-del]').forEach(function(b){
    b.onclick = function(){
      if(!window.confirm(T('confirmDelete'))) return;
      deleteDoc('accessCodes', b.getAttribute('data-code-del')).then(function(){ toast(T('deleted')); renderAccess(); });
    };
  });
  el.querySelectorAll('[data-sess-revoke]').forEach(function(b){
    b.onclick = function(){
      var s = findIn('accessSessions', b.getAttribute('data-sess-revoke')); if(!s) return;
      var data = Object.assign({}, s); delete data.id; data.revoked = true;
      writeDoc('accessSessions', s.id, data, 'session.revoke').then(function(){ toast(T('saved')); renderAccess(); });
    };
  });
  $('#btn-acc-sec').onclick = function(){
    var next = Object.assign({}, acc);
    next.hideForgotPassword = $('#acc-hide-forgot').checked === true;
    next.sessionTimeoutMin = parseInt($('#acc-timeout').value || '30', 10) || 30;
    writeDoc('settings', 'access', next, 'access.security').then(function(){
      S.hideForgot = next.hideForgotPassword;
      var fb = $('#btn-forgot'); if(fb) fb.style.display = S.hideForgot ? 'none' : '';
      toast(T('saved')); renderAccess();
    });
  };
}

/* ---------- photos overview ---------- */
function renderPhotos(){
  var el = $('#sec-photos');
  var withP = D.places.filter(function(p){ return (p.photos||[]).length; });
  var withoutP = D.places.filter(function(p){ return !(p.photos||[]).length; });
  var licenses = {};
  D.places.forEach(function(p){ (p.photos||[]).forEach(function(ph){ licenses[ph.license || '—'] = (licenses[ph.license || '—']||0)+1; }); });
  var q = (S.photosQuery || '').toLowerCase();
  var list = D.places.filter(function(p){
    if(S.photosFilter === 'with' && !(p.photos||[]).length) return false;
    if(S.photosFilter === 'without' && (p.photos||[]).length) return false;
    if(S.photosFilter !== 'all' && S.photosFilter !== 'with' && S.photosFilter !== 'without'){
      if(!(p.photos||[]).some(function(ph){ return (ph.license||'') === S.photosFilter; })) return false;
    }
    if(q && L(p.name).toLowerCase().indexOf(q) < 0) return false;
    return true;
  });
  el.innerHTML = '<div class="grid c3">' +
    '<div class="stat"><b>'+D.places.length+'</b><span>'+esc(T('totalPlaces'))+'</span></div>' +
    '<div class="stat"><b>'+withP.length+'</b><span>'+esc(T('withPhotos'))+'</span></div>' +
    '<div class="stat"><b>'+withoutP.length+'</b><span>'+esc(T('withoutPhotos'))+'</span></div></div>' +
    '<div class="card"><h3>'+esc(T('photosTitle'))+'</h3>' +
    '<div class="row"><input id="ph-q" placeholder="'+escAttr(T('search'))+'" value="'+escAttr(S.photosQuery||'')+'" style="flex:1">' +
    '<select id="ph-f" style="width:200px"><option value="all"'+(S.photosFilter==='all'?' selected':'')+'>'+esc(T('all'))+'</option>' +
    '<option value="with"'+(S.photosFilter==='with'?' selected':'')+'>'+esc(T('withPhotos'))+'</option>' +
    '<option value="without"'+(S.photosFilter==='without'?' selected':'')+'>'+esc(T('withoutPhotos'))+'</option>' +
    Object.keys(licenses).map(function(l){ return '<option value="'+escAttr(l)+'"'+(S.photosFilter===l?' selected':'')+'>'+esc(l)+' ('+licenses[l]+')</option>'; }).join('') +
    '</select></div>' +
    (list.length ? '<div class="table-wrap"><table><tr><th>'+esc(T('place'))+'</th><th>'+esc(T('photos'))+'</th><th>'+esc(T('licenseFilter'))+'</th><th>'+esc(T('photoCredits'))+'</th></tr>' +
    list.map(function(p){
      var phs = p.photos || [];
      var lic = phs.map(function(x){ return x.license || '—'; }).filter(function(v,i,a){ return a.indexOf(v)===i; }).join(', ');
      var cr = phs.map(function(x){ return x.credit || x.photographer || ''; }).filter(Boolean).filter(function(v,i,a){ return a.indexOf(v)===i; }).join('; ');
      return '<tr><td>'+esc(L(p.name))+'</td><td>'+phs.length+'</td><td>'+esc(lic||'—')+'</td><td class="muted small">'+esc(cr||'—')+'</td></tr>';
    }).join('') + '</table></div>' : '<p class="muted">'+esc(T('noData'))+'</p>') + '</div>' +
    '<div class="card"><h3>'+esc(T('creditsPreview'))+'</h3><p class="muted small">'+esc(T('photoCreditsNote'))+'</p>' +
    (Object.keys(licenses).length ? '<div class="kv">' + Object.keys(licenses).map(function(l){ return '<b>'+esc(l)+'</b><span>'+licenses[l]+'</span>'; }).join('') + '</div>' : '<p class="muted">'+esc(T('noData'))+'</p>') + '</div>';
  $('#ph-q').oninput = function(e){ S.photosQuery = e.target.value; renderPhotos(); var inp = $('#ph-q'); if(inp){ inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); } };
  $('#ph-f').onchange = function(e){ S.photosFilter = e.target.value; renderPhotos(); };
}

/* ---------- reports ---------- */
function renderReports(){
  var el = $('#sec-reports');
  var views = 0, clicks = 0;
  D.adStats.forEach(function(s){ if(s.type === 'view') views++; else if(s.type === 'click') clicks++; });
  el.innerHTML = '<div class="grid c4">' +
    '<div class="stat"><b>'+D.ratings.length+'</b><span>'+esc(T('totalRatings'))+'</span></div>' +
    '<div class="stat"><b>'+D.trips.length+'</b><span>'+esc(T('navTrips'))+'</span></div>' +
    '<div class="stat"><b>'+D.bookings.length+'</b><span>'+esc(T('totalBookings'))+'</span></div>' +
    '<div class="stat"><b>'+D.subscriptions.length+'</b><span>'+esc(T('subscriptions'))+'</span></div>' +
    '<div class="stat"><b>'+D.users.length+'</b><span>'+esc(T('accounts'))+'</span></div>' +
    '<div class="stat"><b>'+D.trips.length+'</b><span>'+esc(T('savedTrips'))+'</span></div>' +
    '<div class="stat"><b>'+views+'</b><span>'+esc(T('adViews'))+'</span></div>' +
    '<div class="stat"><b>'+clicks+'</b><span>'+esc(T('adClicks'))+'</span></div>' +
    '<div class="stat"><b>'+D.ratings.filter(function(r){return r.visible===false;}).length+'</b><span>'+esc(T('pendingRatings'))+'</span></div>' +
    '<div class="stat"><b>'+D.ads.filter(function(a){return a.active!==false;}).length+'</b><span>'+esc(T('activeAds'))+'</span></div></div>' +
    '<div class="card"><h3>'+esc(T('navRatings'))+'</h3><div class="row"><button class="btn" data-go="ratings">'+esc(T('navRatings'))+'</button> <button class="btn" data-go="trips">'+esc(T('navTrips'))+'</button> <button class="btn" data-go="audit">'+esc(T('navAudit'))+'</button></div></div>' +
    '<div class="card"><h3>'+esc(T('totalBookings'))+' ('+D.bookings.length+')</h3>' +
    (D.bookings.length ? '<div class="table-wrap"><table><tr><th>'+esc(T('user'))+'</th><th>'+esc(T('place'))+'</th><th>'+esc(T('date'))+'</th><th>'+esc(T('status'))+'</th></tr>' +
      D.bookings.slice(0,20).map(function(b){ var p = findIn('places', b.placeId); return '<tr><td dir="ltr">'+esc(b.userId||b.email||'')+'</td><td>'+esc(p ? L(p.name) : (b.placeId||''))+'</td><td>'+esc((b.at||'').slice(0,10))+'</td><td>'+esc(b.status||'')+'</td></tr>'; }).join('') + '</table></div>' : '<p class="muted">'+esc(T('noData'))+'</p>') + '</div>';
  $$('#sec-reports [data-go]').forEach(function(b){
    b.addEventListener('click', function(){ showSection(b.getAttribute('data-go')); });
  });
}

/* ---------- security ---------- */
function renderSecurity(){
  var el = $('#sec-security');
  if(!S.isOwner){ el.innerHTML = '<div class="card"><p class="msg err">'+esc(T('ownerOnly'))+'</p></div>'; return; }
  var verified = S.user && S.user.emailVerified === true;
  var acc = (D.settings && D.settings.access) || {};
  var lock = (D.settings && D.settings.appLock) || {};
  var locked = lock.locked === true;
  el.innerHTML = '<div class="card"><h3>'+esc(T('securityTitle'))+'</h3>' +
    '<div class="kv"><b>'+esc(T('email'))+'</b><span dir="ltr">'+esc(S.user ? S.user.email : '')+'</span>' +
    '<b>'+esc(T('emailVerified'))+'</b><span>'+esc(verified ? T('emailVerified') : T('emailNotVerified'))+'</span></div>' +
    (verified ? '' : '<div class="row" style="margin-top:10px"><button class="btn" id="btn-sec-verify">'+esc(T('sendVerify'))+'</button></div>') + '</div>' +
    '<div class="card"><h3>'+esc(T('totpTitle'))+'</h3><p class="muted small">'+esc(T('totpNote'))+'</p>' +
    '<p>'+esc(T('totpNotEnrolled'))+'</p>' +
    '<div class="row"><button class="btn primary" id="btn-totp-start">'+esc(T('totpEnroll'))+'</button></div>' +
    '<div id="totp-enroll-panel" hidden style="margin-top:10px"><div class="kv"><b>'+esc(T('totpSecret'))+'</b><span id="totp-secret" dir="ltr"></span></div>' +
    '<p class="tiny muted" dir="ltr" id="totp-uri"></p>' +
    '<div class="row"><input id="totp-enroll-code" placeholder="123456" dir="ltr" style="width:140px"><button class="btn primary" id="btn-totp-finish">'+esc(T('totpVerify'))+'</button></div></div></div>' +
    '<div class="card"><h3>'+esc(T('sessionTimeout'))+'</h3><p class="muted small">'+esc(T('sessionTimeoutNote'))+'</p>' +
    '<div class="form-grid"><div><label>'+esc(T('sessionTimeout'))+'</label><input id="sec-timeout" type="number" value="'+escAttr(String(acc.sessionTimeoutMin || 30))+'" min="5" max="480"></div></div>' +
    '<div class="row" style="margin-top:10px"><button class="btn primary" id="btn-sec-timeout">'+esc(T('save'))+'</button></div></div>' +
    '<div class="card"><h3>'+esc(T('appLockTitle'))+'</h3><p class="muted small">'+esc(T('appLockNote'))+'</p>' +
    '<p>'+esc(locked ? T('appLockLocked') : T('appLockUnlocked')) + (lock.lockedAt ? ' — ' + esc(String(lock.lockedAt).slice(0,16).replace('T',' ')) : '') + '</p>' +
    '<div class="row"><button class="btn '+(locked?'':'primary')+'" id="btn-app-lock">'+esc(locked ? T('appLockUnlock') : T('appLockLock'))+'</button></div></div>' +
    '<div class="card"><h3>'+esc(T('passwordPolicy'))+'</h3><p class="muted small">'+esc(T('passwordPolicyNote'))+'</p></div>' +
    '<div class="card"><h3>App Check</h3><p class="muted small">'+esc(T('appCheckNote'))+'</p></div>' +
    '<div class="card"><h3>'+esc(T('navAudit'))+'</h3><div class="row"><button class="btn" id="btn-sec-audit">'+esc(T('navAudit'))+'</button></div></div>';
  var vb = $('#btn-sec-verify');
  if(vb) vb.onclick = function(){
    FB.mod.sendEmailVerification(S.user).then(function(){ toast(T('verifySent')); }).catch(function(){ toast(T('verifyFail')); });
  };
  $('#btn-totp-start').onclick = function(){ enrollTotpStart(); };
  var tf = $('#btn-totp-finish');
  if(tf) tf.onclick = function(){ enrollTotpFinish(); };
  $('#btn-sec-timeout').onclick = function(){
    var next = Object.assign({}, acc);
    next.sessionTimeoutMin = parseInt($('#sec-timeout').value || '30', 10) || 30;
    writeDoc('settings', 'access', next, 'access.security').then(function(){ toast(T('saved')); renderSecurity(); });
  };
  $('#btn-app-lock').onclick = function(){
    var next = {locked: !locked, lockedAt: new Date().toISOString(), lockedBy: (S.user && S.user.email) || ''};
    writeDoc('settings', 'appLock', next, locked ? 'app.unlock' : 'app.lock').then(function(){ toast(T('saved')); renderSecurity(); });
  };
  $('#btn-sec-audit').onclick = function(){ showSection('audit'); };
}

/* ---------- pages builder ---------- */
var BLOCK_TYPES = ['hero','categoriesGrid','featuredPlaces','banner','textImage','video','gallery','faq','contact','ad','map','safeHtml'];
function blockLabel(type){ return T('block' + type.charAt(0).toUpperCase() + type.slice(1)); }
function renderBlockHTML(b){
  var p = b.props || {};
  function txt(v){ return esc((v && (v[uiLang] || v.ar || v.en)) || ''); }
  function style(){
    var s = '';
    if(p.bg) s += 'background:' + escAttr(p.bg) + ';';
    if(p.color) s += 'color:' + escAttr(p.color) + ';';
    return s ? ' style="' + s + '"' : '';
  }
  switch(b.type){
    case 'hero':
      return '<div class="card hero-block"'+style()+'><h2>'+txt(p.title)+'</h2><p>'+txt(p.subtitle)+'</p>' +
        (p.image ? '<img src="'+escAttr(p.image)+'" alt="" style="max-width:100%">' : '') +
        (p.link ? '<div class="row"><a class="btn primary" href="'+escAttr(p.link)+'">'+txt(p.linkText)+'</a></div>' : '') + '</div>';
    case 'categoriesGrid': return '<div class="card"><h3>'+txt(p.title)+'</h3><p class="muted">'+esc(T('blockCategories'))+'</p></div>';
    case 'featuredPlaces': return '<div class="card"><h3>'+txt(p.title)+'</h3><p class="muted">'+esc(T('blockFeatured'))+'</p></div>';
    case 'banner':
      return '<div class="card"'+style()+'><h3>'+txt(p.title)+'</h3><p>'+txt(p.subtitle)+'</p>' +
        (p.link ? '<a class="btn" href="'+escAttr(p.link)+'">'+txt(p.linkText)+'</a>' : '') + '</div>';
    case 'textImage':
      return '<div class="card"'+style()+'><h3>'+txt(p.title)+'</h3><p>'+txt(p.subtitle)+'</p>' +
        (p.image ? '<img src="'+escAttr(p.image)+'" alt="" style="max-width:100%">' : '') + '</div>';
    case 'video':
      return '<div class="card"><h3>'+txt(p.title)+'</h3>' +
        (p.videoUrl ? '<p class="muted" dir="ltr">'+esc(p.videoUrl)+'</p>' : '<p class="muted">'+esc(T('noData'))+'</p>') + '</div>';
    case 'gallery':
      return '<div class="card"><h3>'+txt(p.title)+'</h3><div class="row">' +
        ((p.images||[]).map(function(u){ return '<img src="'+escAttr(u)+'" alt="" style="width:120px;height:80px;object-fit:cover;border-radius:8px">'; }).join('')) + '</div></div>';
    case 'faq':
      return '<div class="card"><h3>'+txt(p.title)+'</h3>' +
        ((p.faq||[]).map(function(f){ return '<p><b>'+esc(f.q||'')+'</b><br>'+esc(f.a||'')+'</p>'; }).join('')) + '</div>';
    case 'contact':
      return '<div class="card"><h3>'+txt(p.title)+'</h3><p>'+txt(p.subtitle)+'</p></div>';
    case 'ad':
      return '<div class="card"><h3>'+txt(p.title)+'</h3><p class="muted">Ad: '+esc(p.adId||'')+'</p></div>';
    case 'map':
      return '<div class="card"><h3>'+txt(p.title)+'</h3><p class="muted">Map: '+esc(p.placeId||((p.lat||'')+','+(p.lng||'')))+'</p></div>';
    case 'safeHtml':
      return '<div class="card">'+sanitizeHtml(p.html || '')+'</div>';
    default: return '<div class="card"><p class="muted">'+esc(b.type)+'</p></div>';
  }
}
function renderPagePreview(page){
  return (page.blocks||[]).map(renderBlockHTML).join('');
}
function newBlock(type){
  return { id:'b' + Date.now().toString(36) + Math.floor(Math.random()*1000), type:type,
    props:{ title:{ar:'',en:''}, subtitle:{ar:'',en:''}, image:'', bg:'', color:'', link:'', linkText:{ar:'',en:''} } };
}
function renderPages(){
  var el = $('#sec-pages');
  if(!canDo('pages','view') && !S.isOwner){ el.innerHTML = '<div class="card"><p class="msg err">'+esc(T('restricted'))+'</p></div>'; return; }
  var html = '';
  if(S.pageEditing){
    var pg = S.pageDraft;
    if(!pg){ S.pageEditing = null; }
    else {
      html += '<div class="card"><div class="row"><button class="btn" id="btn-page-back">← '+esc(T('pagesTitle'))+'</button></div>' +
        '<h3>'+esc(L(pg.title) || pg.slug)+'</h3>' +
        '<div class="form-grid"><div><label>'+esc(T('name'))+' (ar)</label><input id="pg-title-ar" value="'+escAttr((pg.title||{}).ar||'')+'"></div>' +
        '<div><label>'+esc(T('name'))+' (en)</label><input id="pg-title-en" value="'+escAttr((pg.title||{}).en||'')+'"></div>' +
        '<div><label>'+esc(T('pageSlug'))+'</label><input id="pg-slug" dir="ltr" value="'+escAttr(pg.slug||'')+'"></div>' +
        '<div><label>'+esc(T('order'))+'</label><input id="pg-order" type="number" value="'+escAttr(String(pg.order||0))+'"></div>' +
        '<div><label>'+esc(T('pageStatus'))+'</label><select id="pg-status"><option value="draft"'+(pg.status==='draft'?' selected':'')+'>'+esc(T('draft'))+'</option><option value="published"'+(pg.status==='published'?' selected':'')+'>'+esc(T('published'))+'</option></select></div>' +
        '<div><label>'+esc(T('pageVisible'))+'</label><select id="pg-visible"><option value="1"'+(pg.visible!==false?' selected':'')+'>'+esc(T('show'))+'</option><option value="0"'+(pg.visible===false?' selected':'')+'>'+esc(T('hide'))+'</option></select></div></div>' +
        '<div class="row" style="margin-top:10px"><button class="btn primary" id="btn-page-save">'+esc(T('save'))+'</button> ' +
        '<button class="btn" id="btn-page-publish">'+esc(T('publish'))+'</button></div></div>' +
        '<div class="card"><h3>'+esc(T('pageBlocks'))+' ('+(pg.blocks||[]).length+')</h3>' +
        '<div class="row"><select id="pg-block-type" style="width:220px">' + BLOCK_TYPES.map(function(t){ return '<option value="'+t+'">'+esc(blockLabel(t))+'</option>'; }).join('') + '</select>' +
        '<button class="btn primary" id="btn-block-add">'+esc(T('addBlock'))+'</button></div>' +
        '<div id="pg-blocks">' + (pg.blocks||[]).map(function(b, i){
          return '<div class="card" style="margin-top:10px"><div class="row"><b>'+esc(blockLabel(b.type))+'</b><span class="muted small">'+esc((b.props && b.props.title && (b.props.title.ar||b.props.title.en)) || '')+'</span>' +
            '<button class="btn small" data-blk-up="'+i+'">↑</button><button class="btn small" data-blk-down="'+i+'">↓</button>' +
            '<button class="btn small" data-blk-dup="'+i+'">'+esc(T('pageDuplicate'))+'</button>' +
            '<button class="btn small" data-blk-edit="'+i+'">'+esc(T('edit'))+'</button>' +
            '<button class="btn small danger" data-blk-del="'+i+'">'+esc(T('del'))+'</button></div>' +
            (S.pageBlockEdit === i ? blockEditorHTML(b, i) : '') + '</div>';
        }).join('') + '</div></div>' +
        '<div class="card"><h3>'+esc(T('preview'))+'</h3><div id="pg-preview">'+renderPagePreview(pg)+'</div></div>' +
        '<div class="card"><h3>'+esc(T('versions'))+' ('+D.pageVersions.filter(function(v){ return v.pageId === pg.id; }).length+')</h3>' +
        (D.pageVersions.filter(function(v){ return v.pageId === pg.id; }).length ?
          D.pageVersions.filter(function(v){ return v.pageId === pg.id; }).map(function(v){
            return '<div class="row"><span>'+esc(fmtDate(v.at))+'</span><span class="muted small">'+esc(v.by||'')+' — '+esc(v.note||'')+'</span><button class="btn small" data-ver-rollback="'+escAttr(v.id)+'">'+esc(T('rollback'))+'</button></div>';
          }).join('') : '<p class="muted">'+esc(T('noData'))+'</p>') + '</div>';
      el.innerHTML = html;
      bindPageEditor(pg);
      return;
    }
  }
  html += '<div class="card"><h3>'+esc(T('pagesTitle'))+' ('+D.pages.length+')</h3>' +
    '<p class="muted small">'+esc(T('pagesNote'))+'</p>' +
    '<div class="form-grid"><div><label>'+esc(T('name'))+' (ar)</label><input id="pg-new-title-ar"></div>' +
    '<div><label>'+esc(T('name'))+' (en)</label><input id="pg-new-title-en"></div>' +
    '<div><label>'+esc(T('pageSlug'))+'</label><input id="pg-new-slug" dir="ltr"></div></div>' +
    '<div class="row" style="margin-top:10px"><button class="btn primary" id="btn-page-new">'+esc(T('add'))+'</button></div></div>' +
    '<div class="card">' +
    (D.pages.length ? '<div class="table-wrap"><table><tr><th>'+esc(T('name'))+'</th><th>'+esc(T('pageSlug'))+'</th><th>'+esc(T('pageStatus'))+'</th><th>'+esc(T('pageBlocks'))+'</th><th>'+esc(T('actions'))+'</th></tr>' +
    D.pages.map(function(p){
      return '<tr><td>'+esc(L(p.title) || p.slug)+'</td><td dir="ltr">'+esc(p.slug||p.id)+'</td><td>'+esc(p.status === 'published' ? T('published') : T('draft'))+'</td><td>'+((p.blocks||[]).length)+'</td>' +
        '<td><button class="btn small" data-page-edit="'+escAttr(p.id)+'">'+esc(T('edit'))+'</button> ' +
        (p.status === 'published' ? '<button class="btn small" data-page-unpub="'+escAttr(p.id)+'">'+esc(T('unpublish'))+'</button> ' : '<button class="btn small" data-page-pub="'+escAttr(p.id)+'">'+esc(T('publish'))+'</button> ') +
        '<button class="btn small" data-page-dup="'+escAttr(p.id)+'">'+esc(T('pageDuplicate'))+'</button> ' +
        '<button class="btn small danger" data-page-del="'+escAttr(p.id)+'">'+esc(T('del'))+'</button></td></tr>';
    }).join('') + '</table></div>' : '<p class="muted">'+esc(T('noData'))+'</p>') + '</div>' +
    menusFeaturesHTML();
  el.innerHTML = html;
  bindPagesList();
  bindMenusFeatures();
}
function blockEditorHTML(b, i){
  var p = b.props || {};
  function tx(label, key, val){
    return '<div><label>'+esc(label)+'</label><input data-bf="'+key+'" value="'+escAttr(val==null?'':val)+'"></div>';
  }
  var h = '<div class="form-grid" style="margin-top:10px">' +
    tx(T('name')+' (ar)', 'title.ar', (p.title||{}).ar) + tx(T('name')+' (en)', 'title.en', (p.title||{}).en) +
    tx(T('subtitle') || 'subtitle', 'subtitle.ar', (p.subtitle||{}).ar) + tx(T('subtitle') || 'subtitle', 'subtitle.en', (p.subtitle||{}).en);
  if(b.type === 'hero' || b.type === 'textImage' || b.type === 'banner'){
    h += tx('image URL', 'image', p.image) + tx('link', 'link', p.link);
  }
  if(b.type === 'video') h += tx('video URL', 'videoUrl', p.videoUrl);
  if(b.type === 'gallery') h += '<div><label>images (one URL per line)</label><textarea data-bf="images" rows="3">'+esc((p.images||[]).join('\n'))+'</textarea></div>';
  if(b.type === 'faq') h += '<div><label>Q | A (one per line)</label><textarea data-bf="faq" rows="3">'+esc((p.faq||[]).map(function(f){ return (f.q||'')+' | '+(f.a||''); }).join('\n'))+'</textarea></div>';
  if(b.type === 'map') h += tx('placeId', 'placeId', p.placeId) + tx('lat', 'lat', p.lat) + tx('lng', 'lng', p.lng);
  if(b.type === 'ad') h += tx('ad id', 'adId', p.adId);
  if(b.type === 'safeHtml') h += '<div><label>HTML</label><textarea data-bf="html" rows="4">'+esc(p.html||'')+'</textarea></div>';
  h += tx('bg color', 'bg', p.bg) + tx('text color', 'color', p.color) + '</div>' +
    '<div class="row" style="margin-top:8px"><button class="btn primary small" data-blk-save="'+i+'">'+esc(T('save'))+'</button></div>';
  return h;
}
function readBlockForm(container){
  var props = {};
  container.querySelectorAll('[data-bf]').forEach(function(inp){
    var key = inp.getAttribute('data-bf');
    var val = inp.value;
    if(key === 'images'){ props.images = val.split('\n').map(function(s){ return s.trim(); }).filter(Boolean); return; }
    if(key === 'faq'){
      props.faq = val.split('\n').map(function(s){ var parts = s.split('|'); return {q:(parts[0]||'').trim(), a:(parts[1]||'').trim()}; }).filter(function(f){ return f.q; });
      return;
    }
    var parts = key.split('.');
    if(parts.length === 2){ props[parts[0]] = props[parts[0]] || {}; props[parts[0]][parts[1]] = val; }
    else props[key] = val;
  });
  return props;
}
function bindPageEditor(pg){
  $('#btn-page-back').onclick = function(){ S.pageEditing = null; S.pageBlockEdit = -1; renderPages(); };
  $('#btn-page-save').onclick = function(){
    savePageDraft(pg, false);
  };
  $('#btn-page-publish').onclick = function(){
    savePageDraft(pg, true);
  };
  $('#btn-block-add').onclick = function(){
    var type = $('#pg-block-type').value;
    pg.blocks = pg.blocks || [];
    pg.blocks.push(newBlock(type));
    S.pageBlockEdit = pg.blocks.length - 1;
    renderPages();
  };
  $$('#sec-pages [data-blk-up]').forEach(function(b){
    b.onclick = function(){
      var i = parseInt(b.getAttribute('data-blk-up'), 10);
      if(i > 0){ var t = pg.blocks[i-1]; pg.blocks[i-1] = pg.blocks[i]; pg.blocks[i] = t; renderPages(); }
    };
  });
  $$('#sec-pages [data-blk-down]').forEach(function(b){
    b.onclick = function(){
      var i = parseInt(b.getAttribute('data-blk-down'), 10);
      if(i < pg.blocks.length - 1){ var t = pg.blocks[i+1]; pg.blocks[i+1] = pg.blocks[i]; pg.blocks[i] = t; renderPages(); }
    };
  });
  $$('#sec-pages [data-blk-dup]').forEach(function(b){
    b.onclick = function(){
      var i = parseInt(b.getAttribute('data-blk-dup'), 10);
      var c = JSON.parse(JSON.stringify(pg.blocks[i])); c.id = 'b' + Date.now().toString(36);
      pg.blocks.splice(i + 1, 0, c); renderPages();
    };
  });
  $$('#sec-pages [data-blk-del]').forEach(function(b){
    b.onclick = function(){
      if(!window.confirm(T('confirmDelete'))) return;
      pg.blocks.splice(parseInt(b.getAttribute('data-blk-del'), 10), 1);
      S.pageBlockEdit = -1; renderPages();
    };
  });
  $$('#sec-pages [data-blk-edit]').forEach(function(b){
    b.onclick = function(){ S.pageBlockEdit = parseInt(b.getAttribute('data-blk-edit'), 10); renderPages(); };
  });
  $$('#sec-pages [data-blk-save]').forEach(function(b){
    b.onclick = function(){
      var i = parseInt(b.getAttribute('data-blk-save'), 10);
      var card = b.closest('.card');
      var props = readBlockForm(card);
      if(pg.blocks[i].type === 'safeHtml' && props.html) props.html = sanitizeHtml(props.html);
      pg.blocks[i].props = Object.assign({}, pg.blocks[i].props, props);
      S.pageBlockEdit = -1; renderPages();
    };
  });
  $$('#sec-pages [data-ver-rollback]').forEach(function(b){
    b.onclick = function(){
      var v = findIn('pageVersions', b.getAttribute('data-ver-rollback'));
      if(!v) return;
      pg.blocks = JSON.parse(JSON.stringify(v.blocks || []));
      pg.title = v.title || pg.title;
      pg.status = 'draft';
      savePageDraft(pg, false);
    };
  });
}
function savePageDraft(pg, publish){
  pg.title = { ar: $('#pg-title-ar').value, en: $('#pg-title-en').value };
  pg.slug = $('#pg-slug').value.trim();
  pg.order = parseInt($('#pg-order').value || '0', 10) || 0;
  pg.status = $('#pg-status').value;
  pg.visible = $('#pg-visible').value === '1';
  if(!slugValid(pg.slug)){ toast(T('slugInvalid')); return; }
  if(pg.slug !== pg.id && findIn('pages', pg.slug)){ toast(T('slugTaken')); return; }
  pg.updatedAt = new Date().toISOString();
  pg.updatedBy = S.user ? S.user.email : '';
  var job = Promise.resolve();
  if(publish){
    pg.status = 'published';
    var n = D.pageVersions.filter(function(v){ return v.pageId === pg.id; }).length + 1;
    job = writeDoc('pageVersions', pg.id + '_' + n, { pageId: pg.id, blocks: pg.blocks || [],
      title: pg.title, at: new Date().toISOString(), by: pg.updatedBy, note: 'publish v' + n }, 'page.version');
  }
  job.then(function(){
    return writeDoc('pages', pg.id, stripId(pg), publish ? 'page.publish' : 'page.save');
  }).then(function(){
    toast(T('saved'));
    S.pageEditing = null; S.pageBlockEdit = -1;
    loadAll().then(function(){ renderPages(); });
  });
}
function bindPagesList(){
  var nb = $('#btn-page-new');
  if(nb) nb.onclick = function(){
    var titleAr = $('#pg-new-title-ar').value.trim();
    var titleEn = $('#pg-new-title-en').value.trim();
    var slug = $('#pg-new-slug').value.trim() || slugify(titleEn || titleAr);
    if(!slugValid(slug)){ toast(T('slugInvalid')); return; }
    if(findIn('pages', slug)){ toast(T('slugTaken')); return; }
    var page = { slug:slug, title:{ar:titleAr, en:titleEn}, status:'draft', order: D.pages.length,
      visible:true, blocks:[], updatedAt:new Date().toISOString(), updatedBy: S.user ? S.user.email : '' };
    writeDoc('pages', slug, page, 'page.create').then(function(){
      toast(T('saved')); S.pageEditing = slug; S.pageDraft = Object.assign({id:slug}, JSON.parse(JSON.stringify(page)));
      renderPages();
    });
  };
  $$('#sec-pages [data-page-edit]').forEach(function(b){
    b.onclick = function(){
      var p = findIn('pages', b.getAttribute('data-page-edit'));
      if(!p) return;
      S.pageEditing = p.id;
      S.pageDraft = JSON.parse(JSON.stringify(p));
      S.pageBlockEdit = -1;
      renderPages();
    };
  });
  $$('#sec-pages [data-page-pub],#sec-pages [data-page-unpub]').forEach(function(b){
    b.onclick = function(){
      var id = b.getAttribute('data-page-pub') || b.getAttribute('data-page-unpub');
      var p = findIn('pages', id); if(!p) return;
      var data = Object.assign({}, p); delete data.id;
      data.status = b.hasAttribute('data-page-pub') ? 'published' : 'draft';
      writeDoc('pages', id, data, 'page.publish').then(function(){ toast(T('saved')); renderPages(); });
    };
  });
  $$('#sec-pages [data-page-dup]').forEach(function(b){
    b.onclick = function(){
      var p = findIn('pages', b.getAttribute('data-page-dup')); if(!p) return;
      var slug = p.slug + '-copy';
      if(findIn('pages', slug)){ toast(T('slugTaken')); return; }
      var data = JSON.parse(JSON.stringify(p)); delete data.id; data.slug = slug; data.status = 'draft';
      writeDoc('pages', slug, data, 'page.create').then(function(){ toast(T('saved')); renderPages(); });
    };
  });
  $$('#sec-pages [data-page-del]').forEach(function(b){
    b.onclick = function(){
      if(!window.confirm(T('confirmDelete'))) return;
      deleteDoc('pages', b.getAttribute('data-page-del')).then(function(){ toast(T('deleted')); renderPages(); });
    };
  });
}
function menusFeaturesHTML(){
  var nav = (D.settings && D.settings.navigation) || {};
  var feats = (D.settings && D.settings.features) || {};
  function menuList(key, label){
    var items = (nav.menus && nav.menus[key]) || [];
    return '<div class="card"><h3>'+esc(label)+'</h3>' +
      (items.length ? items.map(function(it, i){
        return '<div class="row"><span>'+esc((it.label && (it.label.ar||it.label.en)) || it.id)+'</span><span class="muted small" dir="ltr">'+esc(it.target||'')+'</span>' +
          '<button class="btn small" data-menu-up="'+key+':'+i+'">↑</button><button class="btn small" data-menu-down="'+key+':'+i+'">↓</button>' +
          '<button class="btn small danger" data-menu-del="'+key+':'+i+'">'+esc(T('del'))+'</button></div>';
      }).join('') : '<p class="muted">'+esc(T('noData'))+'</p>') +
      '<div class="form-grid" style="margin-top:8px"><div><label>'+esc(T('name'))+' (ar)</label><input id="menu-'+key+'-ar"></div>' +
      '<div><label>'+esc(T('name'))+' (en)</label><input id="menu-'+key+'-en"></div>' +
      '<div><label>'+esc(T('menuTarget'))+'</label><input id="menu-'+key+'-target" dir="ltr" placeholder="#/p/home"></div></div>' +
      '<div class="row" style="margin-top:8px"><button class="btn" data-menu-add="'+key+'">'+esc(T('add'))+'</button></div></div>';
  }
  var featKeys = ['bot','planner','ratings','favorites','trips','ads'];
  return '<div class="card"><h3>'+esc(T('menusTitle'))+'</h3><p class="muted small">'+esc(T('menusNote'))+'</p></div>' +
    menuList('main', T('menuMain')) + menuList('footer', T('menuFooter')) + menuList('bottomNav', T('menuBottom')) +
    '<div class="card"><h3>'+esc(T('featuresTitle'))+'</h3><p class="muted small">'+esc(T('featuresNote'))+'</p>' +
    featKeys.map(function(k){
      return '<label style="display:block;margin:6px 0"><input type="checkbox" data-feat="'+k+'"'+(featureEnabled(feats, k)?' checked':'')+'> '+esc(T('feature' + k.charAt(0).toUpperCase() + k.slice(1)))+'</label>';
    }).join('') +
    '<div class="row" style="margin-top:10px"><button class="btn primary" id="btn-feat-save">'+esc(T('save'))+'</button></div></div>';
}
function bindMenusFeatures(){
  $$('#sec-pages [data-menu-add]').forEach(function(b){
    b.onclick = function(){
      var key = b.getAttribute('data-menu-add');
      var ar = $('#menu-' + key + '-ar').value.trim();
      var en = $('#menu-' + key + '-en').value.trim();
      var target = $('#menu-' + key + '-target').value.trim();
      if(!ar && !en){ toast(T('name')); return; }
      var nav = JSON.parse(JSON.stringify((D.settings && D.settings.navigation) || {menus:{main:[],footer:[],bottomNav:[]}}));
      nav.menus = nav.menus || {main:[], footer:[], bottomNav:[]};
      nav.menus[key] = nav.menus[key] || [];
      nav.menus[key].push({ id:'m' + Date.now().toString(36), label:{ar:ar, en:en}, target:target, order: nav.menus[key].length, visible:true });
      writeDoc('settings', 'navigation', nav, 'nav.add').then(function(){ toast(T('saved')); renderPages(); });
    };
  });
  $$('#sec-pages [data-menu-del]').forEach(function(b){
    b.onclick = function(){
      var parts = b.getAttribute('data-menu-del').split(':');
      var nav = JSON.parse(JSON.stringify((D.settings && D.settings.navigation) || {}));
      nav.menus[parts[0]].splice(parseInt(parts[1], 10), 1);
      writeDoc('settings', 'navigation', nav, 'nav.delete').then(function(){ toast(T('saved')); renderPages(); });
    };
  });
  $$('#sec-pages [data-menu-up],#sec-pages [data-menu-down]').forEach(function(b){
    b.onclick = function(){
      var attr = b.getAttribute('data-menu-up') || b.getAttribute('data-menu-down');
      var parts = attr.split(':');
      var dir = b.hasAttribute('data-menu-up') ? -1 : 1;
      var nav = JSON.parse(JSON.stringify((D.settings && D.settings.navigation) || {}));
      var arr = nav.menus[parts[0]]; var i = parseInt(parts[1], 10);
      if(i + dir < 0 || i + dir >= arr.length) return;
      var t = arr[i+dir]; arr[i+dir] = arr[i]; arr[i] = t;
      writeDoc('settings', 'navigation', nav, 'nav.reorder').then(function(){ toast(T('saved')); renderPages(); });
    };
  });
  var fs = $('#btn-feat-save');
  if(fs) fs.onclick = function(){
    var feats = {};
    $$('#sec-pages [data-feat]').forEach(function(cb){ feats[cb.getAttribute('data-feat')] = cb.checked === true; });
    writeDoc('settings', 'features', feats, 'features.save').then(function(){ toast(T('saved')); renderPages(); });
  };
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
  if(DEBUG_STEPS){ var dp = document.getElementById('debug-panel'); if(dp) dp.hidden = false; debugLog('boot: ?debug=1 — step log visible'); }
  setConnStatus('checking');
  // If the Firebase SDK imports (gstatic) hang, do not leave the status
  // stuck on "connecting" forever: after 10s report offline. If the
  // imports settle later, the .then below still overrides with online.
  var connTimer = setTimeout(function(){ setConnStatus('offline'); }, 10000);
  initFirebase().then(function(ok){
    clearTimeout(connTimer);
    if(!ok){ setConnStatus('offline'); return; } // login view stays; login attempts report fbUnavailable
    setConnStatus('online');
    loadLoginSettings();
    FB.mod.onAuthStateChanged(FB.auth, function(user){
      if(!user) return;
      // Single-flight guard: while the click handler owns a sign-in, or
      // this user is already entered, do not run the same login twice.
      if(S.signingIn) return;
      if(S.enteredUid === user.uid) return;
      checkAdmin(user).then(function(res){
        if(!res || !res.role){ FB.mod.signOut(FB.auth); return; }
        return afterLoginSuccess(user, res);
      }).catch(function(err){
        // This path had no error handling before: a rejected step failed
        // silently and left the user signed in but stuck on the login screen.
        var msg = $('#login-msg');
        if(msg) showMsg(msg, postLoginErrText(err), 'err');
        var av = $('#app-view');
        if(av && av.hidden){ FB.mod.signOut(FB.auth); }
      });
    });
  });
}
document.addEventListener('DOMContentLoaded', boot);
if(document.readyState !== 'loading') boot();
window.MGADMIN = { get state(){ return S; }, get data(){ return D; }, T:T, showSection:showSection, loadAll:loadAll, writeDoc:writeDoc, deleteDoc:deleteDoc, undoAudit:undoAudit, signInWithTimeout:signInWithTimeout, afterLoginSuccess:afterLoginSuccess, checkAdmin:checkAdmin, writeAudit:writeAudit, enterApp:enterApp, validatePlaceRow:validatePlaceRow, rowToPlace:rowToPlace, trCompletion:trCompletion, seedImport:seedImport, isOwnerAccount:isOwnerAccount, userBlocked:userBlocked, userDisplayRole:userDisplayRole, toggleUserBlock:toggleUserBlock, deleteUserAccount:deleteUserAccount, tripStopCount:tripStopCount, tripDayCount:tripDayCount, tripDateText:tripDateText, fmtTs:fmtTs, tsMs:tsMs,
  sha256Hex:sha256Hex, genCode:genCode, parseUA:parseUA, validateInviteClaim:validateInviteClaim,
  repairCairoTower:repairCairoTower,
  staffCan:staffCan, allowlistCheck:allowlistCheck, slugValid:slugValid, slugify:slugify,
  sanitizeHtml:sanitizeHtml, canDo:canDo, pageVisibleToPublic:pageVisibleToPublic,
  featureEnabled:featureEnabled, maybeAutoSeed:maybeAutoSeed, autoSeedDecision:autoSeedDecision,
  renderBlockHTML:renderBlockHTML, armIdleTimer:armIdleTimer,
  loginFailLockout:loginFailLockout, noteLoginFail:noteLoginFail, checkAdmin:checkAdmin,
  OWNER_UID:OWNER_UID, PERM_MODULES:PERM_MODULES };
})();
