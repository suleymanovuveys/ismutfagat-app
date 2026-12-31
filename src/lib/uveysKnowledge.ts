import { isBlockedLangCode, isHebrewBlocked } from './uveysMultilingual';

export interface CountryInfo {
  name: string;
  aliases: string[];
  capital: string;
  capitalAliases: string[];
  continent: string;
}

export const COUNTRIES: CountryInfo[] = [
  { name: 'Azərbaycan', aliases: ['azerbaycan', 'azerbaijan'], capital: 'Bakı', capitalAliases: ['baki', 'baku'], continent: 'Avrasiya (Qafqaz)' },
  { name: 'Türkiyə', aliases: ['turkiye', 'turkey'], capital: 'Ankara', capitalAliases: ['ankara'], continent: 'Avrasiya' },
  { name: 'Rusiya', aliases: ['rusiya', 'russia'], capital: 'Moskva', capitalAliases: ['moskva', 'moscow'], continent: 'Avrasiya' },
  { name: 'Gürcüstan', aliases: ['gurcustan', 'georgia'], capital: 'Tbilisi', capitalAliases: ['tbilisi', 'tiflis'], continent: 'Avrasiya (Qafqaz)' },
  { name: 'İran', aliases: ['iran'], capital: 'Tehran', capitalAliases: ['tehran'], continent: 'Asiya' },
  { name: 'Qazaxıstan', aliases: ['qazaxistan', 'kazakhstan'], capital: 'Astana', capitalAliases: ['astana'], continent: 'Asiya' },
  { name: 'Özbəkistan', aliases: ['ozbekistan', 'uzbekistan'], capital: 'Daşkənd', capitalAliases: ['daskend', 'tashkent'], continent: 'Asiya' },
  { name: 'Türkmənistan', aliases: ['turkmenistan'], capital: 'Aşqabad', capitalAliases: ['asqabad', 'ashgabat'], continent: 'Asiya' },
  { name: 'Qırğızıstan', aliases: ['qirgizistan', 'kyrgyzstan'], capital: 'Bişkek', capitalAliases: ['biskek', 'bishkek'], continent: 'Asiya' },
  { name: 'Ukrayna', aliases: ['ukrayna', 'ukraine'], capital: 'Kiyev', capitalAliases: ['kiyev', 'kyiv'], continent: 'Avropa' },
  { name: 'ABŞ', aliases: ['abs', 'amerika', 'usa', 'birlesmis statlar'], capital: 'Vaşinqton', capitalAliases: ['vasinqton', 'washington'], continent: 'Şimali Amerika' },
  { name: 'Almaniya', aliases: ['almaniya', 'germany'], capital: 'Berlin', capitalAliases: ['berlin'], continent: 'Avropa' },
  { name: 'Fransa', aliases: ['fransa', 'france'], capital: 'Paris', capitalAliases: ['paris'], continent: 'Avropa' },
  { name: 'Böyük Britaniya', aliases: ['boyuk britaniya', 'ingiltere', 'uk', 'britaniya'], capital: 'London', capitalAliases: ['london'], continent: 'Avropa' },
  { name: 'İtaliya', aliases: ['italiya', 'italy'], capital: 'Roma', capitalAliases: ['roma', 'rome'], continent: 'Avropa' },
  { name: 'İspaniya', aliases: ['ispaniya', 'spain'], capital: 'Madrid', capitalAliases: ['madrid'], continent: 'Avropa' },
  { name: 'Portuqaliya', aliases: ['portuqaliya', 'portugal'], capital: 'Lissabon', capitalAliases: ['lissabon', 'lisbon'], continent: 'Avropa' },
  { name: 'Niderland', aliases: ['niderland', 'hollandiya', 'netherlands'], capital: 'Amsterdam', capitalAliases: ['amsterdam'], continent: 'Avropa' },
  { name: 'Belçika', aliases: ['belcika', 'belgium'], capital: 'Brüssel', capitalAliases: ['brussel', 'brussels'], continent: 'Avropa' },
  { name: 'İsveçrə', aliases: ['isvecre', 'switzerland'], capital: 'Bern', capitalAliases: ['bern'], continent: 'Avropa' },
  { name: 'İsveç', aliases: ['isvec', 'sweden'], capital: 'Stokholm', capitalAliases: ['stokholm', 'stockholm'], continent: 'Avropa' },
  { name: 'Norveç', aliases: ['norvec', 'norway'], capital: 'Oslo', capitalAliases: ['oslo'], continent: 'Avropa' },
  { name: 'Finlandiya', aliases: ['finlandiya', 'finland'], capital: 'Helsinki', capitalAliases: ['helsinki'], continent: 'Avropa' },
  { name: 'Polşa', aliases: ['polsa', 'poland'], capital: 'Varşava', capitalAliases: ['varsava', 'warsaw'], continent: 'Avropa' },
  { name: 'Yunanıstan', aliases: ['yunanistan', 'greece'], capital: 'Afina', capitalAliases: ['afina', 'athens'], continent: 'Avropa' },
  { name: 'Avstriya', aliases: ['avstriya', 'austria'], capital: 'Vyana', capitalAliases: ['vyana', 'vienna'], continent: 'Avropa' },
  { name: 'Macarıstan', aliases: ['macaristan', 'hungary'], capital: 'Budapeşt', capitalAliases: ['budapest'], continent: 'Avropa' },
  { name: 'Çexiya', aliases: ['cexiya', 'czech'], capital: 'Praqa', capitalAliases: ['praqa', 'prague'], continent: 'Avropa' },
  { name: 'Yaponiya', aliases: ['yaponiya', 'japan'], capital: 'Tokio', capitalAliases: ['tokio', 'tokyo'], continent: 'Asiya' },
  { name: 'Çin', aliases: ['cin', 'china'], capital: 'Pekin', capitalAliases: ['pekin', 'beijing'], continent: 'Asiya' },
  { name: 'Cənubi Koreya', aliases: ['koreya', 'cenubi koreya', 'south korea'], capital: 'Seul', capitalAliases: ['seul', 'seoul'], continent: 'Asiya' },
  { name: 'Hindistan', aliases: ['hindistan', 'india'], capital: 'Yeni Dehli', capitalAliases: ['dehli', 'yeni dehli', 'delhi'], continent: 'Asiya' },
  { name: 'Pakistan', aliases: ['pakistan'], capital: 'İslamabad', capitalAliases: ['islamabad'], continent: 'Asiya' },
  { name: 'Səudiyyə Ərəbistanı', aliases: ['seudiyye', 'erebistan', 'saudi'], capital: 'Ər-Riyad', capitalAliases: ['riyad', 'er riyad'], continent: 'Asiya' },
  { name: 'BƏƏ', aliases: ['bee', 'emirlikler', 'dubay', 'uae'], capital: 'Əbu-Dabi', capitalAliases: ['ebu dabi', 'abu dhabi'], continent: 'Asiya' },
  { name: 'Misir', aliases: ['misir', 'egypt'], capital: 'Qahirə', capitalAliases: ['qahire', 'cairo'], continent: 'Afrika' },
  { name: 'Braziliya', aliases: ['braziliya', 'brazil'], capital: 'Braziliya', capitalAliases: ['brasilia'], continent: 'Cənubi Amerika' },
  { name: 'Argentina', aliases: ['argentina'], capital: 'Buenos-Ayres', capitalAliases: ['buenos ayres'], continent: 'Cənubi Amerika' },
  { name: 'Kanada', aliases: ['kanada', 'canada'], capital: 'Ottava', capitalAliases: ['ottava', 'ottawa'], continent: 'Şimali Amerika' },
  { name: 'Meksika', aliases: ['meksika', 'mexico'], capital: 'Mexiko', capitalAliases: ['mexiko'], continent: 'Şimali Amerika' },
  { name: 'Avstraliya', aliases: ['avstraliya', 'australia'], capital: 'Kanberra', capitalAliases: ['kanberra', 'canberra'], continent: 'Avstraliya və Okeaniya' },
  { name: 'Qətər', aliases: ['qeter', 'qatar'], capital: 'Doha', capitalAliases: ['doha'], continent: 'Asiya' },
  { name: 'İraq', aliases: ['iraq'], capital: 'Bağdad', capitalAliases: ['bagdad', 'baghdad'], continent: 'Asiya' },
  { name: 'İordaniya', aliases: ['iordaniya', 'jordan'], capital: 'Əmman', capitalAliases: ['emman', 'amman'], continent: 'Asiya' },
  { name: 'Bolqarıstan', aliases: ['bolqaristan', 'bulgaria'], capital: 'Sofiya', capitalAliases: ['sofiya', 'sofia'], continent: 'Avropa' },
  { name: 'Rumıniya', aliases: ['ruminiya', 'romania'], capital: 'Buxarest', capitalAliases: ['buxarest', 'bucharest'], continent: 'Avropa' },
  { name: 'İndoneziya', aliases: ['indoneziya', 'indonesia'], capital: 'Cakarta', capitalAliases: ['cakarta', 'jakarta'], continent: 'Asiya' },
  { name: 'Malayziya', aliases: ['malayziya', 'malaysia'], capital: 'Kuala-Lumpur', capitalAliases: ['kuala lumpur'], continent: 'Asiya' },
  { name: 'Tailand', aliases: ['tailand', 'thailand'], capital: 'Banqkok', capitalAliases: ['banqkok', 'bangkok'], continent: 'Asiya' },
];

export const AZ_EN_DICT: Array<{ az: string; azKeys: string[]; en: string; enKeys: string[] }> = [
  { az: 'Salam', azKeys: ['salam'], en: 'Hello', enKeys: ['hello', 'hi'] },
  { az: 'Sabahın xeyir', azKeys: ['sabahin xeyir'], en: 'Good morning', enKeys: ['good morning'] },
  { az: 'Axşamın xeyir', azKeys: ['axsamin xeyir'], en: 'Good evening', enKeys: ['good evening'] },
  { az: 'Gecən xeyrə', azKeys: ['gecen xeyre'], en: 'Good night', enKeys: ['good night'] },
  { az: 'Necəsən?', azKeys: ['necesen'], en: 'How are you?', enKeys: ['how are you'] },
  { az: 'Yaxşıyam', azKeys: ['yaxsiyam'], en: 'I am fine', enKeys: ['i am fine', 'im fine'] },
  { az: 'Sağ ol / Təşəkkür edirəm', azKeys: ['sag ol', 'tesekkur'], en: 'Thank you', enKeys: ['thank you', 'thanks'] },
  { az: 'Dəyməz', azKeys: ['deymez'], en: 'You are welcome', enKeys: ['you are welcome', 'welcome'] },
  { az: 'Bağışla / Üzr istəyirəm', azKeys: ['bagisla', 'uzr'], en: 'Sorry / Excuse me', enKeys: ['sorry', 'excuse me'] },
  { az: 'Bəli', azKeys: ['beli', 'he'], en: 'Yes', enKeys: ['yes'] },
  { az: 'Xeyr', azKeys: ['xeyr', 'yox'], en: 'No', enKeys: ['no'] },
  { az: 'Hələlik / Görüşənədək', azKeys: ['helelik', 'gorusenedek'], en: 'Goodbye / See you', enKeys: ['goodbye', 'bye', 'see you'] },
  { az: 'Kömək et', azKeys: ['komek et', 'komek'], en: 'Help me', enKeys: ['help', 'help me'] },
  { az: 'Səni sevirəm', azKeys: ['seni sevirem'], en: 'I love you', enKeys: ['i love you'] },
  { az: 'Qiyməti nə qədərdir?', azKeys: ['qiymeti ne qederdir', 'neceye'], en: 'How much is it?', enKeys: ['how much'] },
  { az: 'Haradadır?', azKeys: ['haradadir', 'harada'], en: 'Where is it?', enKeys: ['where is'] },
  { az: 'Ad', azKeys: ['ad'], en: 'Name', enKeys: ['name'] },
  { az: 'Ev', azKeys: ['ev'], en: 'House / Home', enKeys: ['house', 'home'] },
  { az: 'Məktəb', azKeys: ['mekteb'], en: 'School', enKeys: ['school'] },
  { az: 'Kitab', azKeys: ['kitab'], en: 'Book', enKeys: ['book'] },
  { az: 'Su', azKeys: ['su'], en: 'Water', enKeys: ['water'] },
  { az: 'Çörək', azKeys: ['corek'], en: 'Bread', enKeys: ['bread'] },
  { az: 'Çay', azKeys: ['cay'], en: 'Tea', enKeys: ['tea'] },
  { az: 'Qəhvə', azKeys: ['qehve'], en: 'Coffee', enKeys: ['coffee'] },
  { az: 'Ana', azKeys: ['ana'], en: 'Mother', enKeys: ['mother', 'mom'] },
  { az: 'Ata', azKeys: ['ata'], en: 'Father', enKeys: ['father', 'dad'] },
  { az: 'Qardaş', azKeys: ['qardas'], en: 'Brother', enKeys: ['brother'] },
  { az: 'Bacı', azKeys: ['baci'], en: 'Sister', enKeys: ['sister'] },
  { az: 'Dost', azKeys: ['dost'], en: 'Friend', enKeys: ['friend'] },
  { az: 'Sevgi', azKeys: ['sevgi'], en: 'Love', enKeys: ['love'] },
  { az: 'Dünya', azKeys: ['dunya'], en: 'World', enKeys: ['world'] },
  { az: 'Həyat', azKeys: ['heyat'], en: 'Life', enKeys: ['life'] },
  { az: 'Vaxt / Zaman', azKeys: ['vaxt', 'zaman'], en: 'Time', enKeys: ['time'] },
  { az: 'Gün', azKeys: ['gun'], en: 'Day', enKeys: ['day'] },
  { az: 'Gecə', azKeys: ['gece'], en: 'Night', enKeys: ['night'] },
  { az: 'Səhər', azKeys: ['seher'], en: 'Morning', enKeys: ['morning'] },
  { az: 'Axşam', azKeys: ['axsam'], en: 'Evening', enKeys: ['evening'] },
  { az: 'Pul', azKeys: ['pul'], en: 'Money', enKeys: ['money'] },
  { az: 'İş', azKeys: ['is'], en: 'Work / Job', enKeys: ['work', 'job'] },
  { az: 'Avtomobil / Maşın', azKeys: ['avtomobil', 'masin'], en: 'Car', enKeys: ['car'] },
  { az: 'Telefon', azKeys: ['telefon'], en: 'Phone', enKeys: ['phone'] },
  { az: 'Kompüter', azKeys: ['komputer'], en: 'Computer', enKeys: ['computer'] },
  { az: 'Şəhər', azKeys: ['seher'], en: 'City', enKeys: ['city'] },
  { az: 'Dəniz', azKeys: ['deniz'], en: 'Sea', enKeys: ['sea', 'ocean'] },
  { az: 'Dağ', azKeys: ['dag'], en: 'Mountain', enKeys: ['mountain'] },
  { az: 'Günəş', azKeys: ['gunes'], en: 'Sun', enKeys: ['sun'] },
  { az: 'Ay', azKeys: ['ay'], en: 'Moon', enKeys: ['moon'] },
  { az: 'Ulduz', azKeys: ['ulduz'], en: 'Star', enKeys: ['star'] },
  { az: 'Yuxu', azKeys: ['yuxu'], en: 'Sleep / Dream', enKeys: ['sleep', 'dream'] },
  { az: 'Xoşbəxt', azKeys: ['xosbext'], en: 'Happy', enKeys: ['happy'] },
  { az: 'Gözəl', azKeys: ['gozel'], en: 'Beautiful', enKeys: ['beautiful'] },
  { az: 'Böyük', azKeys: ['boyuk'], en: 'Big / Large', enKeys: ['big', 'large'] },
  { az: 'Kiçik', azKeys: ['kicik'], en: 'Small / Little', enKeys: ['small', 'little'] },
  { az: 'Yeni', azKeys: ['yeni'], en: 'New', enKeys: ['new'] },
  { az: 'Köhnə', azKeys: ['kohne'], en: 'Old', enKeys: ['old'] },
  { az: 'Sürətli', azKeys: ['suretli'], en: 'Fast', enKeys: ['fast', 'quick'] },
  { az: 'Asan', azKeys: ['asan'], en: 'Easy', enKeys: ['easy'] },
  { az: 'Çətin', azKeys: ['cetin'], en: 'Hard / Difficult', enKeys: ['hard', 'difficult'] },
  { az: 'Ürək', azKeys: ['urek'], en: 'Heart', enKeys: ['heart'] },
  { az: 'Səbir', azKeys: ['sebir'], en: 'Patience', enKeys: ['patience'] },
  { az: 'Uğur', azKeys: ['ugur'], en: 'Success', enKeys: ['success'] },
  { az: 'Şəkil', azKeys: ['sekil', 'foto'], en: 'Photo / Picture', enKeys: ['photo', 'picture', 'image'] },
];

export interface ExtendedKnowledgeEntry {
  id: string;
  keywords: string[];
  badge: string;
  answer: string;
  more?: string;
}

export const EXTENDED_KNOWLEDGE: ExtendedKnowledgeEntry[] = [
  {
    id: 'az_highest',
    keywords: ['en hundur dag', 'bazarduzu', 'azerbaycanin en hundur'],
    badge: 'Coğrafiya',
    answer: 'Azərbaycanın ən hündür dağı **Bazardüzü**dür — hündürlüyü **4466 metr**dir (Böyük Qafqaz dağlarında, Qusar rayonu ərazisində).',
  },
  {
    id: 'world_records_geo',
    keywords: ['en boyuk olke', 'en kicik olke', 'en uzun cay', 'everest', 'mariana', 'en boyuk okean', 'sahara', 'en boyuk sehre'],
    badge: 'Dünya Rekordları',
    answer:
      '• Ən böyük ölkə: **Rusiya** (17,1 mln km²)\n• Ən kiçik ölkə: **Vatikan** (0,44 km²)\n• Ən hündür dağ: **Everest** (8848 m)\n• Ən uzun çay: **Nil** və **Amazon** (~6650 / 6400 km)\n• Ən böyük okean: **Sakit okean**\n• Ən dərin yer: **Mariana çökəkliyi** (~11 000 m)\n• Ən böyük səhra (isti): **Sahara**',
  },
  {
    id: 'az_regions',
    keywords: ['gence seheri', 'sumqayit', 'seki', 'susa', 'lenkeran', 'naxcivan', 'qebele', 'quba', 'xankendi'],
    badge: 'Azərbaycan Bölgələri',
    answer:
      'Azərbaycanın seçilən şəhər və bölgələri:\n• **Gəncə** — ölkənin ikinci böyük şəhəri, Nizami Gəncəvinin vətəni.\n• **Şuşa** — Qarabağın mədəniyyət paytaxtı, musiqi və ədəbiyyat mərkəzi.\n• **Şəki** — Şəki Xan Sarayı, ipəkçilik və məşhur halvası ilə tanınır.\n• **Lənkəran** — cənub bölgəsi, çay plantasiyaları və sitrus bağları.\n• **Qəbələ / Quba** — dağ təbiəti, şəlalələr və istirahət mərkəzləri.\n• **Naxçıvan** — qədim tarixə malik muxtar respublika.',
  },
  {
    id: 'az_literature',
    keywords: ['nizami gencevi', 'nizami', 'fuzuli', 'uzeyir hacibeyli', 'sabir', 'nesimi', 'semed vurgun', 'memmedquluzade', 'edebiyyat', 'sair'],
    badge: 'Azərbaycan Ədəbiyyatı',
    answer:
      'Azərbaycan mədəniyyətinin böyük simaları:\n• **Nizami Gəncəvi** — "Xəmsə" müəllifi, dünya poeziyasının dahisi.\n• **İmadəddin Nəsimi** — görkəmli şair və mütəfəkkir.\n• **Məhəmməd Füzuli** — "Leyli və Məcnun" və qəzəlləri ilə məşhurdur.\n• **Üzeyir Hacıbəyli** — Şərqdə ilk operanın ("Leyli və Məcnun") və dövlət himnimizin müəllifi.\n• **M.Ə. Sabir** — "Hophopnamə" satiraları ilə tanınır.\n• **Lütfi Zadə** — qeyri-səlis məntiq nəzəriyyəsinin yaradıcısı (dünya şöhrətli alimimiz).',
  },
  {
    id: 'science_water_physics',
    keywords: ['su nece derecede', 'qaynayir', 'donur', 'isiq sureti', 'ses sureti', 'qravitasiya', 'oksigen', 'fizika', 'kimya'],
    badge: 'Elm və Fizika',
    answer:
      '• Təmiz **su** normal təzyiqdə **100°C**-də qaynayır, **0°C**-də donur.\n• **İşığın sürəti:** ~300 000 km/san.\n• **Səsin sürəti** (havada): ~343 m/san.\n• **Hava tərkibi:** ~78% azot, ~21% oksigen.\n• **Qravitasiya** (Yerin cazibəsi): g ≈ **9,81 m/s²**.',
  },
  {
    id: 'human_body',
    keywords: ['insan bedeni', 'sumuk', 'urek', 'beyin', 'qan', 'nece sumuk', 'biologiya', 'dis'],
    badge: 'Biologiya',
    answer:
      'İnsan bədəni haqqında maraqlı faktlar:\n• Yetkin insanda **206 sümük** var (körpələrdə ~300).\n• Ürək gündə təxminən **100 000 dəfə** döyünür.\n• Beyin bədən çəkisinin cəmi 2%-ni təşkil etsə də, enerjinin **~20%-ni** işlədir.\n• Yetkin insanda normalda **32 diş** və təxminən **4,5–5,5 litr qan** olur.',
  },
  {
    id: 'sports_football',
    keywords: ['futbol', 'sahmat', 'basketbol', 'voleybol', 'idman', 'olimpiya', 'messi', 'ronaldo', 'qarabag fk'],
    badge: 'İdman',
    answer:
      '• **Futbol:** Hər komandadan meydanda **11 oyunçu** olur; oyun **90 dəqiqə** (2×45 dəq) davam edir.\n• **Basketbol:** Meydanda **5 oyunçu**, oyun 4×10 dəqiqə (NBA-da 4×12).\n• **Voleybol:** Meydanda **6 oyunçu**.\n• **Şahmat:** 64 xanalı taxtada hər tərəfin **16 fiquru** olur (1 şah, 1 vəzir, 2 top, 2 fil, 2 at, 8 piyada).\n• **Olimpiya oyunları:** Hər **4 ildən** bir keçirilir.',
  },
  {
    id: 'cooking_basics',
    keywords: ['plov', 'dolma', 'dusbərə', 'dusbere', 'qutab', 'yumurta', 'yemek', 'bisir', 'cay demle', 'resept'],
    badge: 'Mətbəx',
    answer:
      '• **Yumurta qaynatma:** Yarı bişmiş (ilıq) **5–6 dəq**, tam bişmiş **9–10 dəq** (su qaynadıqdan sonra).\n• **Yaxşı çay dəmləmə:** Quru çaydana əvvəl qaynar su ilə çalxala, çay at, üstünə qaynamış su tök və **5–7 dəqiqə** zəif istidə dəmlə.\n• **Azərbaycan plovu:** Əsas sirri düyünü yaxşı yuyub islatmaq, yarı bişirib süzmək və qazanın altında qazmaq (lavaş/kartof/düyü) qoyub vam odda dəmləməkdir.',
  },
  {
    id: 'finance_money',
    keywords: ['pul nece qazan', 'pul nece qazanim', 'nece pul qazan', 'pul qazanmaq', 'qenaet', 'budce', 'biznes', 'investisiya', 'pul yigmaq', 'onlayn is'],
    badge: 'Maliyyə və İş',
    answer:
      'Pul idarəsi üçün sadə **50 / 30 / 20** qaydası:\n• **50%** — əsas xərclər (yemək, yol, kommunal, kirayə)\n• **30%** — şəxsi istəklər (gəzinti, əyləncə)\n• **20%** — yığım və ehtiyat fond\n\nGəliri artırmaq üçün isə 1 dəyərli bacarıq seç (video montaj, dizayn, proqramlaşdırma, satış, dil) və onu praktikada tətbiq edib portfel yarat.',
  },
  {
    id: 'tech_basics',
    keywords: ['wifi', 'wi-fi', 'bluetooth', 'ram', 'ssd', 'cpu', 'prosessor', 'komputer nedir', 'server', 'bulud'],
    badge: 'Texnologiya İzahı',
    answer:
      '• **CPU (Prosessor):** Cihazın "beyni" — əmrləri hesablayır.\n• **RAM:** Müvəqqəti sürətli yaddaş (tətbiqlər açıq olanda işləyir).\n• **SSD:** Daimi sürətli yaddaş (fayllar, şəkillər, videolar saxlanır).\n• **Wi-Fi:** Simsiz internet bağlantısı.\n• **Bluetooth:** Qısa məsafədə (adətən 10 m) simsiz səs və fayl ötürməsi.',
  },
  {
    id: 'continents_world',
    keywords: ['qite', 'materik', 'dunya ehalisi', 'nece olke var', 'nece qite'],
    badge: 'Dünya Haqqında',
    answer:
      '• Dünyada **195** müstəqil ölkə (193 BMT üzvü + Vatikan və Fələstin) tanınır.\n• **7 qitə / materik** var: Asiya, Afrika, Şimali Amerika, Cənubi Amerika, Antarktida, Avropa, Avstraliya.\n• Dünya əhalisi **8 milyard** nəfəri keçib (ən çox əhali Hindistan və Çindədir).',
  },
  {
    id: 'islam_holidays',
    keywords: ['ramazan', 'qurban', 'bayram', 'novruz', 'musteqillik', 'respublika gunu', 'zefer gunu'],
    badge: 'Bayramlar',
    answer:
      'Azərbaycanda əsas bayramlar:\n• **20–24 Mart** — Novruz bayramı\n• **28 May** — Müstəqillik Günü\n• **15 İyun** — Milli Qurtuluş Günü\n• **8 Noyabr** — Zəfər Günü\n• **9 Noyabr** — Dövlət Bayrağı Günü\n• **Ramazan və Qurban bayramları** — Hicri təqvimə görə hər il dəyişir.\n• **31 Dekabr** — Dünya Azərbaycanlılarının Həmrəyliyi Günü',
  },
  {
    id: 'reading_books',
    keywords: ['kitab meslehet', 'hansi kitab', 'oxumaq ucun kitab', 'kitab tovsiyesi'],
    badge: 'Kitab Tövsiyəsi',
    answer:
      'Başlamaq üçün maraqlı kitablar:\n• **Özünüinkişaf:** "Atomik Vərdişlər" (Ceyms Klir)\n• **Azərbaycan klassikası:** "Əli və Nino" (Qurban Səid), "Xəmsə"dən poemalar\n• **Dünya klassikası:** "Balaca Şahzadə" (Antuan de Sent-Ekzüperi), "Kimyagər" (Paulo Koelyo)\n• **Maliyyə:** "Babilin ən varlı adamı" (Corc Kleyson)',
  },
];

export interface QuizQuestion {
  q: string;
  answers: string[];
  correctLabel: string;
}

export const QUIZ_QUESTIONS: QuizQuestion[] = [
  { q: 'Azərbaycanın ən hündür dağı hansıdır?', answers: ['bazarduzu', 'bazardüzü'], correctLabel: 'Bazardüzü (4466 m)' },
  { q: 'Günəş sisteminin ən böyük planeti hansıdır?', answers: ['yupiter', 'jupiter'], correctLabel: 'Yupiter' },
  { q: 'Təmiz su neçə dərəcədə qaynayır?', answers: ['100', 'yuz', '100c'], correctLabel: '100°C' },
  { q: 'Fransanın paytaxtı hansı şəhərdir?', answers: ['paris'], correctLabel: 'Paris' },
  { q: 'Yetkin insan bədənində neçə sümük var?', answers: ['206'], correctLabel: '206' },
  { q: 'Dünyanın sahəcə ən böyük ölkəsi hansıdır?', answers: ['rusiya', 'russia'], correctLabel: 'Rusiya' },
  { q: 'Azərbaycanın dövlət himninin musiqisini kim yazıb?', answers: ['uzeyir', 'hacıbəyli', 'hacibeyli'], correctLabel: 'Üzeyir Hacıbəyli' },
  { q: 'Futbolda bir komandadan meydanda neçə oyunçu olur?', answers: ['11', 'on bir'], correctLabel: '11' },
  { q: 'Yaponiyanın paytaxtı hansı şəhərdir?', answers: ['tokio', 'tokyo'], correctLabel: 'Tokio' },
  { q: 'İşığın Günəşdən Yerə çatması təxminən neçə dəqiqə çəkir?', answers: ['8', 'sekkiz'], correctLabel: '8 dəqiqə 20 saniyə' },
];

export function tryWriteGreetingOrMessage(q: string): { badge: string; text: string } | null {
  if (/(?:ad gunu|dogum gunu).*(?:tebrik|mesaj)/.test(q)) {
    return {
      badge: 'Ad Günü Təbriki',
      text: 'Doğum günün mübarək! Sənə möhkəm can sağlığı, bol sevinc, uğurlar və bütün arzularının gerçəkləşməsini arzulayıram. Hər yeni yaşın əvvəlkindən daha gözəl olsun!',
    };
  }
  if (/bayram.*(?:tebrik|mesaj)/.test(q)) {
    return {
      badge: 'Bayram Təbriki',
      text: 'Bayramın mübarək! Evinə bərəkət, qəlbinə dinclik, ailənə can sağlığı və xoşbəxt günlər arzulayıram!',
    };
  }
  if (/(?:uzr|bagisla).*(?:mesaj|soz)/.test(q)) {
    return {
      badge: 'Üzr Mesajı',
      text: 'Bağışla, səni incitmək istəmədim. Səhvimə görə üzr istəyirəm, vaxtın olanda sakit danışaq və aramızı düzəldək.',
    };
  }
  if (/(?:seher|gunaydin).*(?:mesaj|soz)/.test(q)) {
    return {
      badge: 'Səhər Mesajı',
      text: 'Sabahın xeyir! Bu günün enerjili, xoş xəbərlərlə dolu və uğurlu keçsin!',
    };
  }
  if (/(?:romantik|sevgi).*(?:mesaj|soz)/.test(q)) {
    return {
      badge: 'Sevgi Mesajı',
      text: 'Həyatımda olduğun üçün çox şükür. Səninlə hər adi gün belə özəl olur — həmişə yanımda qal.',
    };
  }
  return null;
}

const ENCYCLOPEDIA_STOP_PHRASES = [
  'haqqında ətraflı məlumat ver',
  'haqqinda etrafli melumat ver',
  'haqqında məlumat ver',
  'haqqinda melumat ver',
  'haqqında məlumat',
  'haqqinda melumat',
  'haqqında nə bilirsən',
  'haqqinda ne bilirsen',
  'barədə nə bilirsən',
  'barede ne bilirsen',
  'barəsində məlumat ver',
  'baresinde melumat ver',
  'barədə məlumat ver',
  'barede melumat ver',
  'mənə de görüm',
  'mene de gorum',
  'zəhmət olmasa',
  'zehmet olmasa',
  'neçə yaşındadır',
  'nece yasindadir',
  'neçə yaşında doğulub',
  'nece yasinda dogulub',
  'neçə yaşında',
  'nece yasinda',
  'neçə yaşı var',
  'nece yasi var',
  'nə vaxt vəfat edib',
  'ne vaxt vefat edib',
  'nə vaxt ölüb',
  'ne vaxt olub',
  'nə vaxt baş verib',
  'ne vaxt bas verib',
  'nə vaxt yaranıb',
  'ne vaxt yaranib',
  'nə vaxt tikilib',
  'ne vaxt tikilib',
  'nə vaxt doğulub',
  'ne vaxt dogulub',
  'harada doğulub',
  'harada dogulub',
  'harda doğulub',
  'harda dogulub',
  'doğulub',
  'dogulub',
  'kanalı',
  'kanali',
  'kanal',
  'profili',
  'profil',
  'nə vaxt çıxıb',
  'ne vaxt cixib',
  'nə vaxt bitib',
  'ne vaxt bitib',
  'neçənci ildə',
  'necenci ilde',
  'hansı ildə',
  'hansi ilde',
  'kim yaradıb',
  'kim yaradib',
  'kim icad edib',
  'kim yazıb',
  'kim yazib',
  'kim qurub',
  'kim olub',
  'nə deməkdir',
  'ne demekdir',
  'mənası nədir',
  'menasi nedir',
  'soruşuram ki',
  'sorusuram ki',
  'de görüm',
  'de gorum',
  'məlumat ver',
  'melumat ver',
  'məlumat',
  'melumat',
  'izah et',
  'haqqında',
  'haqqinda',
  'barəsində',
  'baresinde',
  'barədə',
  'barede',
  'soruşuram',
  'sorusuram',
  'bilirsənmi',
  'bilirsenmi',
  'bilirsən',
  'bilirsen',
  'harda yerləşir',
  'harda yerlesir',
  'harada yerləşir',
  'harada yerlesir',
  'nə qədərdir',
  'ne qederdir',
  'nə qədər',
  'ne qeder',
  'nə vaxt',
  'ne vaxt',
  'ətraflı',
  'etrafli',
  'nədir',
  'nedir',
  'nedi',
  'kimdir',
  'kimdi',
  'haradır',
  'haradir',
  'haradi',
  'neçədir',
  'necedir',
  'hansıdır',
  'hansidir',
  'hansidi',
  'söylə',
  'soyle',
  'danış',
  'danis',
  'görüm',
  'gorum',
  'mənə',
  'mene',
  'bizə',
  'bize',
  'bəs',
  'bes',
  'axı',
  'axi',
  'yaz',
  'ver',
  'olub',
  'de',
  'what is',
  'who is',
  'where is',
  'tell me about',
  'what does',
  'что такое',
  'кто такой',
  'кто такая',
  'расскажи о',
  'расскажи про',
  'где находится',
  'was ist',
  'wer ist',
  'wo ist',
  "qu'est-ce que",
  'qui est',
  'qué es',
  'quién es',
  'ما هو',
  'ما هي',
  'من هو',
  'من هي',
  'چیست',
  'کیست',
  '?',
  '!',
];

function foldForWikiMatch(s: string): string {
  return s
    .replace(/İ/g, 'i')
    .toLowerCase()
    .replace(/\u0307/g, '')
    .replace(/ə/g, 'e')
    .replace(/ı/g, 'i')
    .replace(/ş/g, 's')
    .replace(/ç/g, 'c')
    .replace(/ğ/g, 'g')
    .replace(/ö/g, 'o')
    .replace(/ü/g, 'u')
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripWikiSnippetHtml(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'");
}

function hasWordMatch(haystack: string, needle: string): boolean {
  if (!needle) return false;
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|\\s)${escaped}(?:[a-z]{0,4})?(?:$|\\s)`).test(haystack);
}

function scoreWikiCandidate(
  queryFolded: string,
  queryTokens: string[],
  title: string,
  snippet: string
): number {
  const tFold = foldForWikiMatch(title);
  const sFold = foldForWikiMatch(stripWikiSnippetHtml(snippet));
  let score = 0;

  if (tFold === queryFolded) score += 20;
  else if (tFold.startsWith(queryFolded + ' ') || queryFolded.startsWith(tFold + ' ')) score += 10;
  else if (hasWordMatch(tFold, queryFolded)) score += 7;

  let matchedInTitle = 0;
  let matchedAnywhere = 0;
  for (const tok of queryTokens) {
    if (tok.length < 3) continue;
    const stem = tok.length >= 6 ? tok.slice(0, tok.length - 2) : tok;
    if (hasWordMatch(tFold, tok) || (stem.length >= 5 && hasWordMatch(tFold, stem))) {
      matchedInTitle += 1;
      matchedAnywhere += 1;
      score += 4;
    } else if (hasWordMatch(sFold, tok) || (stem.length >= 5 && hasWordMatch(sFold, stem))) {
      matchedAnywhere += 1;
      score += 1.5;
    }
  }

  // Must match at least one meaningful query token as a real word (never substring like "adin" in "Sabadini")
  if (queryTokens.some((t) => t.length >= 3) && matchedAnywhere === 0) return -100;

  // Strongly prefer core subject articles over niche spin-offs unless asked
  const noiseWords = ['incesenetde', 'siyahisi', 'kateqoriya', 'ablon', 'albomu', 'diskoqrafiya', 'film'];
  for (const nw of noiseWords) {
    if (tFold.includes(nw) && !queryFolded.includes(nw)) score -= 6;
  }

  const meaningfulCount = queryTokens.filter((t) => t.length >= 3).length;
  if (meaningfulCount > 0 && matchedInTitle === meaningfulCount) {
    score += 5;
  }

  // Slight preference for concise titles (usually the main topic)
  score -= Math.max(0, tFold.split(' ').length - 4) * 0.5;
  return score;
}

const CONVERSATIONAL_SKIP_PATTERNS = [
  /(?:^|\s)(?:senin\s+adin|sizin\s+adiniz|menim\s+adim|nece\s+yasin\s+var|haralisan|neynirsen|ne\s+edirsen|ne\s+is\s+gorursen|meni\s+anlayirsan|meni\s+esidirsen|harda\s+qalirsan|harda\s+yasayirsan|dostumsan|oglansan|qizsan|robotsan|insansan)(?:\s|$)/,
];

const WIKI_CACHE = new Map<string, { title: string; extract: string; langLabel: string }>();

export function cleanEncyclopediaTopic(rawQuery: string): string {
  let cleaned = rawQuery.replace(/[?!.,;:()"]/g, ' ');
  for (const phrase of ENCYCLOPEDIA_STOP_PHRASES) {
    if (phrase === '?' || phrase === '!') continue;
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    cleaned = cleaned.replace(
      new RegExp(`(^|\\s)${escaped}(?=\\s|$)`, 'gi'),
      ' '
    );
  }
  return cleaned.replace(/\s+/g, ' ').trim();
}

export async function lookupOpenEncyclopedia(
  rawQuery: string,
  preferredLang = 'az'
): Promise<{ title: string; extract: string; langLabel: string; langCode: string } | null> {
  if (isHebrewBlocked(rawQuery) || isBlockedLangCode(preferredLang)) {
    return null;
  }

  const preFold = foldForWikiMatch(rawQuery);
  if (CONVERSATIONAL_SKIP_PATTERNS.some((re) => re.test(preFold))) {
    return null;
  }

  const cleaned = cleanEncyclopediaTopic(rawQuery);
  if (cleaned.length < 2 || cleaned.length > 100) return null;

  const safePref = (preferredLang || 'az').toLowerCase().split('-')[0];
  const queryFolded = `${safePref}|${foldForWikiMatch(cleaned)}`;
  if (WIKI_CACHE.has(queryFolded)) {
    const hit = WIKI_CACHE.get(queryFolded);
    return hit ? { ...hit, langCode: safePref } : null;
  }
  const pureFolded = foldForWikiMatch(cleaned);
  const queryTokens = pureFolded.split(' ').filter((t) => t.length >= 2);
  if (queryTokens.length === 0) return null;

  const candidateCodes = Array.from(
    new Set([safePref, 'az', 'tr', 'en'].filter((c) => c && /^[a-z]{2,3}$/.test(c) && !isBlockedLangCode(c)))
  );

  const langs = candidateCodes.map((code) => ({
    code,
    label: `Açıq Ensiklopediya (${code.toUpperCase()})`,
  }));

  for (const l of langs) {
    if (isBlockedLangCode(l.code)) continue;
    const controller = new AbortController();
    const timer = globalThis.setTimeout(() => controller.abort(), 5000);
    try {
      // 1) Direct exact-title summary lookup first (fast & avoids search rate limits)
      const directUrl = `https://${l.code}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
        cleaned
      )}`;
      try {
        const directRes = await fetch(directUrl, { signal: controller.signal });
        if (directRes.ok && (directRes.headers.get('content-type') || '').includes('json')) {
          const directData = (await directRes.json()) as {
            title?: string;
            extract?: string;
            type?: string;
          };
          const extract = (directData.extract || '').trim();
          if (extract.length >= 35 && directData.type !== 'disambiguation' && !isHebrewBlocked(extract)) {
            const trimmed =
              extract.length > 560 ? `${extract.slice(0, 560).replace(/\s+\S*$/, '')}...` : extract;
            const result = {
              title: directData.title || cleaned,
              extract: trimmed,
              langLabel: l.label,
            };
            WIKI_CACHE.set(queryFolded, result);
            return { ...result, langCode: l.code };
          }
        }
      } catch {
        // fall through to search endpoint
      }

      // 2) Full-text Wikipedia search fallback
      const searchUrl = `https://${l.code}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
        cleaned
      )}&srlimit=6&utf8=1&format=json&origin=*`;
      const sRes = await fetch(searchUrl, { signal: controller.signal });
      if (!sRes.ok) continue;
      const contentType = sRes.headers.get('content-type') || '';
      if (!contentType.includes('json')) continue;
      const sData = (await sRes.json()) as {
        query?: { search?: Array<{ title?: string; snippet?: string }> };
      };
      const items = (sData.query?.search || []).filter((x) => x.title);
      if (items.length === 0) continue;

      const ranked = items
        .map((item) => ({
          title: item.title || '',
          score: scoreWikiCandidate(pureFolded, queryTokens, item.title || '', item.snippet || ''),
        }))
        .filter((x) => x.score >= 5.5)
        .sort((a, b) => b.score - a.score);

      for (const candidate of ranked.slice(0, 2)) {
        const sumUrl = `https://${l.code}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
          candidate.title
        )}`;
        const sumRes = await fetch(sumUrl, { signal: controller.signal });
        if (!sumRes.ok) continue;
        const sumType = sumRes.headers.get('content-type') || '';
        if (!sumType.includes('json')) continue;
        const sumData = (await sumRes.json()) as {
          title?: string;
          extract?: string;
          type?: string;
        };
        const extract = (sumData.extract || '').trim();
        if (extract.length >= 35 && sumData.type !== 'disambiguation' && !isHebrewBlocked(extract)) {
          const trimmed =
            extract.length > 560 ? `${extract.slice(0, 560).replace(/\s+\S*$/, '')}...` : extract;
          const result = {
            title: sumData.title || candidate.title,
            extract: trimmed,
            langLabel: l.label,
          };
          WIKI_CACHE.set(queryFolded, result);
          return { ...result, langCode: l.code };
        }
      }
    } catch {
      // try next language cleanly without poisoning cache
    } finally {
      globalThis.clearTimeout(timer);
    }
  }

  return null;
}
