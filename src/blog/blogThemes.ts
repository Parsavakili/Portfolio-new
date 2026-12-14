export type BlogThemeId =
  | 'midnight-studio'
  | 'warm-cafe'
  | 'aurora-dream'
  | 'sunset-lofi'
  | 'sakura-diary'
  | 'forest-cabin'
  | 'cyber-synth'
  | 'minimal-ink';

export const BLOG_THEME_IDS: readonly BlogThemeId[] = [
  'midnight-studio',
  'warm-cafe',
  'aurora-dream',
  'sunset-lofi',
  'sakura-diary',
  'forest-cabin',
  'cyber-synth',
  'minimal-ink',
] as const;

export const DEFAULT_BLOG_THEME: BlogThemeId = 'midnight-studio';

export interface BlogThemeConfig {
  id: BlogThemeId;
  nameFa: string;
  nameEn: string;
  taglineFa: string;
  taglineEn: string;
  previewBg: string;
  previewCard: string;
  previewSwatches: [string, string, string];
  pageBgClass: string;
  gridOverlayClass: string;
  orbPrimaryClass: string;
  orbSecondaryClass: string;
  orbTertiaryClass: string;
  navBadgeClass: string;
  heroCardClass: string;
  heroGlowClass: string;
  eyebrowClass: string;
  activeTabClass: string;
  inactiveTabClass: string;
  searchInputClass: string;
  postCardClass: string;
  postCardTitleHoverClass: string;
  readerCardClass: string;
  mediaCardClass: string;
  mediaIconBoxClass: string;
  mediaAudioShellClass: string;
  accentTextClass: string;
  emptyStateClass: string;
}

export const BLOG_THEMES: Record<BlogThemeId, BlogThemeConfig> = {
  'midnight-studio': {
    id: 'midnight-studio',
    nameFa: 'استودیو نیمه‌شب',
    nameEn: 'Midnight Vinyl',
    taglineFa: 'فضای دنج شبانه با نور طلایی و حس استودیوی موزیک',
    taglineEn: 'Cozy late-night vinyl room with warm amber studio glow',
    previewBg: '#090b14',
    previewCard: '#141827',
    previewSwatches: ['#f59e0b', '#6366f1', '#0f172a'],
    pageBgClass: 'bg-[#f6f5f0] dark:bg-[#070911]',
    gridOverlayClass: 'opacity-45 dark:opacity-35',
    orbPrimaryClass: 'bg-amber-400/20 dark:bg-amber-500/16',
    orbSecondaryClass: 'bg-indigo-400/18 dark:bg-indigo-500/18',
    orbTertiaryClass: 'bg-violet-400/12 dark:bg-violet-500/12',
    navBadgeClass: 'text-amber-600 dark:text-amber-300',
    heroCardClass:
      'border-amber-500/20 bg-white/85 shadow-sm dark:border-amber-400/20 dark:bg-[#0d111e]/85',
    heroGlowClass:
      'bg-gradient-to-br from-amber-400/22 via-orange-400/10 to-indigo-500/20',
    eyebrowClass: 'text-amber-700 dark:text-amber-300',
    activeTabClass:
      'bg-amber-500 text-slate-950 shadow-sm shadow-amber-500/25',
    inactiveTabClass:
      'bg-slate-200/70 text-slate-700 hover:bg-amber-500/15 dark:bg-white/6 dark:text-slate-300 dark:hover:bg-white/12',
    searchInputClass:
      'border-slate-300/80 bg-white/90 focus:border-amber-500 dark:border-amber-500/20 dark:bg-[#090d18]/90',
    postCardClass:
      'border-slate-200/85 bg-white/88 hover:border-amber-500/45 hover:shadow-lg hover:shadow-amber-500/10 dark:border-amber-400/15 dark:bg-[#0d111f]/85 dark:hover:border-amber-400/45',
    postCardTitleHoverClass: 'group-hover:text-amber-600 dark:group-hover:text-amber-300',
    readerCardClass:
      'border-amber-500/20 bg-white/90 dark:border-amber-400/18 dark:bg-[#0c101d]/88',
    mediaCardClass:
      'border-amber-500/25 bg-gradient-to-br from-amber-50/90 via-white/90 to-indigo-50/70 dark:border-amber-400/25 dark:from-[#17141c]/95 dark:via-[#0f1322]/90 dark:to-[#13172b]/95',
    mediaIconBoxClass:
      'bg-amber-500/15 text-amber-700 dark:bg-amber-400/18 dark:text-amber-300',
    mediaAudioShellClass:
      'border-amber-500/20 bg-white/80 dark:border-amber-400/20 dark:bg-black/35',
    accentTextClass: 'text-amber-700 dark:text-amber-300',
    emptyStateClass:
      'border-amber-500/25 bg-white/65 dark:border-amber-400/20 dark:bg-[#0d111e]/55',
  },

  'warm-cafe': {
    id: 'warm-cafe',
    nameFa: 'کافه کاغذی',
    nameEn: 'Warm Espresso',
    taglineFa: 'حس دفترچه گرم و قهوه با رنگ‌های خاکی و صمیمی',
    taglineEn: 'Warm literary journal with roasted espresso and parchment tones',
    previewBg: '#1b1410',
    previewCard: '#2a1f19',
    previewSwatches: ['#d97706', '#ea580c', '#451a03'],
    pageBgClass: 'bg-[#fbf6ee] dark:bg-[#140f0c]',
    gridOverlayClass: 'opacity-25 dark:opacity-20',
    orbPrimaryClass: 'bg-orange-300/30 dark:bg-amber-700/20',
    orbSecondaryClass: 'bg-amber-200/35 dark:bg-orange-900/22',
    orbTertiaryClass: 'bg-rose-200/25 dark:bg-stone-700/20',
    navBadgeClass: 'text-orange-700 dark:text-amber-300',
    heroCardClass:
      'border-amber-900/15 bg-[#fffcf7]/92 shadow-sm dark:border-amber-500/20 dark:bg-[#1f1712]/88',
    heroGlowClass:
      'bg-gradient-to-br from-orange-400/20 via-amber-300/15 to-rose-400/12',
    eyebrowClass: 'text-orange-700 dark:text-amber-300',
    activeTabClass:
      'bg-orange-700 text-amber-50 shadow-sm dark:bg-amber-500 dark:text-stone-950',
    inactiveTabClass:
      'bg-amber-900/8 text-stone-700 hover:bg-amber-900/15 dark:bg-amber-200/8 dark:text-amber-100/80 dark:hover:bg-amber-200/14',
    searchInputClass:
      'border-amber-900/20 bg-white/95 focus:border-orange-600 dark:border-amber-500/25 dark:bg-[#16100c]/90',
    postCardClass:
      'border-amber-900/14 bg-[#fffdf9]/92 hover:border-orange-500/45 hover:shadow-lg hover:shadow-orange-900/10 dark:border-amber-500/18 dark:bg-[#1e1612]/88 dark:hover:border-amber-400/45',
    postCardTitleHoverClass: 'group-hover:text-orange-700 dark:group-hover:text-amber-300',
    readerCardClass:
      'border-amber-900/15 bg-[#fffdf9]/95 dark:border-amber-500/18 dark:bg-[#1d1511]/92',
    mediaCardClass:
      'border-orange-500/25 bg-gradient-to-br from-orange-50/90 via-amber-50/70 to-white/90 dark:border-amber-500/25 dark:from-[#291d16]/95 dark:via-[#211712]/92 dark:to-[#1a120e]/95',
    mediaIconBoxClass:
      'bg-orange-500/15 text-orange-700 dark:bg-amber-500/20 dark:text-amber-300',
    mediaAudioShellClass:
      'border-orange-500/20 bg-white/85 dark:border-amber-500/20 dark:bg-black/30',
    accentTextClass: 'text-orange-700 dark:text-amber-300',
    emptyStateClass:
      'border-amber-900/20 bg-[#fffcf7]/70 dark:border-amber-500/20 dark:bg-[#1f1712]/60',
  },

  'aurora-dream': {
    id: 'aurora-dream',
    nameFa: 'شفق قطبی',
    nameEn: 'Aurora Glass',
    taglineFa: 'طیف زمردی، فیروزه‌ای و بنفش با شیشه‌های درخشان',
    taglineEn: 'Luminous emerald, aqua, and violet northern lights glass',
    previewBg: '#041214',
    previewCard: '#0a2024',
    previewSwatches: ['#10b981', '#06b6d4', '#a855f7'],
    pageBgClass: 'bg-[#f1f9f9] dark:bg-[#030d10]',
    gridOverlayClass: 'opacity-40 dark:opacity-35',
    orbPrimaryClass: 'bg-emerald-400/22 dark:bg-emerald-500/20',
    orbSecondaryClass: 'bg-cyan-400/22 dark:bg-cyan-500/18',
    orbTertiaryClass: 'bg-violet-400/18 dark:bg-violet-500/16',
    navBadgeClass: 'text-emerald-600 dark:text-emerald-300',
    heroCardClass:
      'border-emerald-500/20 bg-white/82 shadow-sm dark:border-emerald-400/20 dark:bg-[#07181d]/80',
    heroGlowClass:
      'bg-gradient-to-br from-emerald-400/22 via-cyan-400/15 to-violet-500/22',
    eyebrowClass: 'text-emerald-700 dark:text-emerald-300',
    activeTabClass:
      'bg-emerald-600 text-white shadow-sm shadow-emerald-500/25 dark:bg-emerald-400 dark:text-slate-950',
    inactiveTabClass:
      'bg-emerald-950/6 text-slate-700 hover:bg-emerald-500/14 dark:bg-white/6 dark:text-slate-200 dark:hover:bg-white/12',
    searchInputClass:
      'border-emerald-600/20 bg-white/90 focus:border-emerald-500 dark:border-emerald-400/20 dark:bg-[#061419]/90',
    postCardClass:
      'border-emerald-500/18 bg-white/85 hover:border-cyan-500/50 hover:shadow-lg hover:shadow-emerald-500/10 dark:border-emerald-400/18 dark:bg-[#07171d]/82 dark:hover:border-cyan-400/50',
    postCardTitleHoverClass: 'group-hover:text-emerald-700 dark:group-hover:text-emerald-300',
    readerCardClass:
      'border-emerald-500/18 bg-white/88 dark:border-emerald-400/18 dark:bg-[#06161b]/88',
    mediaCardClass:
      'border-emerald-500/25 bg-gradient-to-br from-emerald-50/90 via-cyan-50/75 to-violet-50/70 dark:border-emerald-400/25 dark:from-[#092123]/95 dark:via-[#081a24]/92 dark:to-[#141328]/95',
    mediaIconBoxClass:
      'bg-emerald-500/15 text-emerald-700 dark:bg-emerald-400/18 dark:text-emerald-300',
    mediaAudioShellClass:
      'border-emerald-500/20 bg-white/80 dark:border-emerald-400/20 dark:bg-black/35',
    accentTextClass: 'text-emerald-700 dark:text-emerald-300',
    emptyStateClass:
      'border-emerald-500/25 bg-white/65 dark:border-emerald-400/20 dark:bg-[#07181d]/55',
  },

  'sunset-lofi': {
    id: 'sunset-lofi',
    nameFa: 'غروب لوفای',
    nameEn: 'Lo-Fi Sunset',
    taglineFa: 'رنگ‌های رویایی غروب، مرجانی و ارغوانی با حس نوستالژیک',
    taglineEn: 'Dreamy coral, peach, and twilight violet lo-fi cassette atmosphere',
    previewBg: '#160b1d',
    previewCard: '#261433',
    previewSwatches: ['#fb7185', '#f97316', '#9333ea'],
    pageBgClass: 'bg-[#fdf4f3] dark:bg-[#110817]',
    gridOverlayClass: 'opacity-30 dark:opacity-30',
    orbPrimaryClass: 'bg-rose-400/24 dark:bg-rose-500/22',
    orbSecondaryClass: 'bg-orange-400/22 dark:bg-orange-500/18',
    orbTertiaryClass: 'bg-purple-400/20 dark:bg-purple-600/22',
    navBadgeClass: 'text-rose-600 dark:text-rose-300',
    heroCardClass:
      'border-rose-400/25 bg-white/85 shadow-sm dark:border-rose-400/22 dark:bg-[#1b0e26]/85',
    heroGlowClass:
      'bg-gradient-to-br from-rose-400/25 via-orange-400/18 to-purple-500/25',
    eyebrowClass: 'text-rose-600 dark:text-rose-300',
    activeTabClass:
      'bg-gradient-to-r from-rose-500 to-orange-500 text-white shadow-sm shadow-rose-500/25',
    inactiveTabClass:
      'bg-rose-500/8 text-slate-700 hover:bg-rose-500/16 dark:bg-white/6 dark:text-rose-100/85 dark:hover:bg-white/12',
    searchInputClass:
      'border-rose-300/70 bg-white/90 focus:border-rose-500 dark:border-rose-400/25 dark:bg-[#140a1d]/90',
    postCardClass:
      'border-rose-300/50 bg-white/88 hover:border-rose-400/60 hover:shadow-lg hover:shadow-rose-500/12 dark:border-rose-400/20 dark:bg-[#1c0f27]/85 dark:hover:border-orange-400/50',
    postCardTitleHoverClass: 'group-hover:text-rose-600 dark:group-hover:text-rose-300',
    readerCardClass:
      'border-rose-300/50 bg-white/92 dark:border-rose-400/20 dark:bg-[#1a0d24]/90',
    mediaCardClass:
      'border-rose-400/30 bg-gradient-to-br from-rose-50/95 via-orange-50/80 to-purple-50/80 dark:border-rose-400/28 dark:from-[#2b122b]/95 dark:via-[#221029]/92 dark:to-[#2b1724]/95',
    mediaIconBoxClass:
      'bg-rose-500/15 text-rose-600 dark:bg-rose-400/20 dark:text-rose-300',
    mediaAudioShellClass:
      'border-rose-400/25 bg-white/85 dark:border-rose-400/25 dark:bg-black/35',
    accentTextClass: 'text-rose-600 dark:text-rose-300',
    emptyStateClass:
      'border-rose-400/30 bg-white/65 dark:border-rose-400/22 dark:bg-[#1b0e26]/55',
  },

  'sakura-diary': {
    id: 'sakura-diary',
    nameFa: 'دفترچه ساکورا',
    nameEn: 'Sakura Diary',
    taglineFa: 'لطیف، آرامش‌بخش و شاعرانه با رنگ شکوفه و یاسی',
    taglineEn: 'Soft blossom pink, ivory, and twilight plum personal diary',
    previewBg: '#1c1019',
    previewCard: '#2c1927',
    previewSwatches: ['#f472b6', '#fda4af', '#c084fc'],
    pageBgClass: 'bg-[#fef6fa] dark:bg-[#140b12]',
    gridOverlayClass: 'opacity-25 dark:opacity-25',
    orbPrimaryClass: 'bg-pink-300/28 dark:bg-pink-500/18',
    orbSecondaryClass: 'bg-fuchsia-300/20 dark:bg-fuchsia-600/16',
    orbTertiaryClass: 'bg-rose-200/26 dark:bg-rose-500/14',
    navBadgeClass: 'text-pink-600 dark:text-pink-300',
    heroCardClass:
      'border-pink-300/50 bg-white/88 shadow-sm dark:border-pink-400/20 dark:bg-[#20111d]/85',
    heroGlowClass:
      'bg-gradient-to-br from-pink-400/22 via-rose-300/16 to-fuchsia-400/18',
    eyebrowClass: 'text-pink-600 dark:text-pink-300',
    activeTabClass:
      'bg-pink-600 text-white shadow-sm shadow-pink-500/25 dark:bg-pink-400 dark:text-slate-950',
    inactiveTabClass:
      'bg-pink-500/8 text-slate-700 hover:bg-pink-500/15 dark:bg-white/6 dark:text-pink-100/85 dark:hover:bg-white/12',
    searchInputClass:
      'border-pink-300/70 bg-white/95 focus:border-pink-500 dark:border-pink-400/22 dark:bg-[#170c15]/90',
    postCardClass:
      'border-pink-200/80 bg-white/90 hover:border-pink-400/60 hover:shadow-lg hover:shadow-pink-500/10 dark:border-pink-400/18 dark:bg-[#21121e]/85 dark:hover:border-pink-400/45',
    postCardTitleHoverClass: 'group-hover:text-pink-600 dark:group-hover:text-pink-300',
    readerCardClass:
      'border-pink-200/80 bg-white/94 dark:border-pink-400/18 dark:bg-[#1e101b]/90',
    mediaCardClass:
      'border-pink-400/28 bg-gradient-to-br from-pink-50/95 via-rose-50/75 to-white/90 dark:border-pink-400/25 dark:from-[#2b1526]/95 dark:via-[#22111f]/92 dark:to-[#1c101d]/95',
    mediaIconBoxClass:
      'bg-pink-500/15 text-pink-600 dark:bg-pink-400/20 dark:text-pink-300',
    mediaAudioShellClass:
      'border-pink-400/22 bg-white/85 dark:border-pink-400/22 dark:bg-black/32',
    accentTextClass: 'text-pink-600 dark:text-pink-300',
    emptyStateClass:
      'border-pink-300/50 bg-white/70 dark:border-pink-400/20 dark:bg-[#20111d]/55',
  },

  'forest-cabin': {
    id: 'forest-cabin',
    nameFa: 'کلبه جنگلی',
    nameEn: 'Pine & Moss Cabin',
    taglineFa: 'آرامش سبز جنگل و چوب گرم برای مطالعه بی‌دغدغه',
    taglineEn: 'Calm deep pine, sage moss, and warm cedar sanctuary',
    previewBg: '#09150f',
    previewCard: '#12261c',
    previewSwatches: ['#22c55e', '#84cc16', '#d97706'],
    pageBgClass: 'bg-[#f3f7f2] dark:bg-[#07110b]',
    gridOverlayClass: 'opacity-28 dark:opacity-25',
    orbPrimaryClass: 'bg-green-400/20 dark:bg-emerald-700/22',
    orbSecondaryClass: 'bg-lime-300/20 dark:bg-lime-700/14',
    orbTertiaryClass: 'bg-amber-300/18 dark:bg-amber-700/14',
    navBadgeClass: 'text-green-700 dark:text-lime-300',
    heroCardClass:
      'border-green-800/15 bg-white/88 shadow-sm dark:border-emerald-500/20 dark:bg-[#0d1c13]/88',
    heroGlowClass:
      'bg-gradient-to-br from-green-400/18 via-lime-300/12 to-amber-400/16',
    eyebrowClass: 'text-green-700 dark:text-lime-300',
    activeTabClass:
      'bg-green-700 text-white shadow-sm dark:bg-lime-400 dark:text-slate-950',
    inactiveTabClass:
      'bg-green-900/7 text-slate-700 hover:bg-green-700/14 dark:bg-white/6 dark:text-emerald-100/80 dark:hover:bg-white/12',
    searchInputClass:
      'border-green-800/20 bg-white/95 focus:border-green-600 dark:border-emerald-500/22 dark:bg-[#09150e]/90',
    postCardClass:
      'border-green-800/14 bg-white/90 hover:border-green-600/45 hover:shadow-lg hover:shadow-green-900/10 dark:border-emerald-500/18 dark:bg-[#0d1c13]/88 dark:hover:border-lime-400/45',
    postCardTitleHoverClass: 'group-hover:text-green-700 dark:group-hover:text-lime-300',
    readerCardClass:
      'border-green-800/15 bg-white/94 dark:border-emerald-500/18 dark:bg-[#0c1a12]/90',
    mediaCardClass:
      'border-green-600/25 bg-gradient-to-br from-green-50/90 via-lime-50/65 to-amber-50/60 dark:border-emerald-500/25 dark:from-[#122619]/95 dark:via-[#0f2016]/92 dark:to-[#1a1d12]/95',
    mediaIconBoxClass:
      'bg-green-600/15 text-green-700 dark:bg-lime-400/18 dark:text-lime-300',
    mediaAudioShellClass:
      'border-green-600/20 bg-white/85 dark:border-emerald-500/22 dark:bg-black/32',
    accentTextClass: 'text-green-700 dark:text-lime-300',
    emptyStateClass:
      'border-green-800/20 bg-white/68 dark:border-emerald-500/20 dark:bg-[#0d1c13]/58',
  },

  'cyber-synth': {
    id: 'cyber-synth',
    nameFa: 'نئون سینث‌ویو',
    nameEn: 'Neon Synthwave',
    taglineFa: 'فضای پرانرژی سایبری و موزیک الکترونیک با نور فیروزه‌ای و سرخابی',
    taglineEn: 'Electric cyan and vivid magenta retro-future music lounge',
    previewBg: '#08051a',
    previewCard: '#140c33',
    previewSwatches: ['#00e5ff', '#ec4899', '#8b5cf6'],
    pageBgClass: 'bg-[#f3f2ff] dark:bg-[#060313]',
    gridOverlayClass: 'opacity-65 dark:opacity-55',
    orbPrimaryClass: 'bg-cyan-400/26 dark:bg-cyan-400/22',
    orbSecondaryClass: 'bg-fuchsia-400/24 dark:bg-fuchsia-500/24',
    orbTertiaryClass: 'bg-violet-500/20 dark:bg-violet-600/22',
    navBadgeClass: 'text-fuchsia-600 dark:text-cyan-300',
    heroCardClass:
      'border-cyan-500/30 bg-white/86 shadow-sm dark:border-cyan-400/30 dark:bg-[#0e0826]/86',
    heroGlowClass:
      'bg-gradient-to-br from-cyan-400/26 via-violet-500/18 to-fuchsia-500/28',
    eyebrowClass: 'text-fuchsia-600 dark:text-cyan-300',
    activeTabClass:
      'bg-gradient-to-r from-cyan-500 to-fuchsia-500 text-white shadow-sm shadow-cyan-500/30',
    inactiveTabClass:
      'bg-violet-500/10 text-slate-700 hover:bg-cyan-500/16 dark:bg-white/6 dark:text-cyan-100/85 dark:hover:bg-white/12',
    searchInputClass:
      'border-cyan-500/30 bg-white/92 focus:border-fuchsia-500 dark:border-cyan-400/30 dark:bg-[#0a061c]/90',
    postCardClass:
      'border-violet-400/25 bg-white/88 hover:border-cyan-400/70 hover:shadow-lg hover:shadow-cyan-500/15 dark:border-cyan-400/22 dark:bg-[#0e0826]/86 dark:hover:border-fuchsia-400/60',
    postCardTitleHoverClass: 'group-hover:text-fuchsia-600 dark:group-hover:text-cyan-300',
    readerCardClass:
      'border-cyan-500/25 bg-white/92 dark:border-cyan-400/25 dark:bg-[#0c0721]/90',
    mediaCardClass:
      'border-cyan-400/35 bg-gradient-to-br from-cyan-50/95 via-violet-50/80 to-fuchsia-50/85 dark:border-cyan-400/35 dark:from-[#0c1a33]/95 dark:via-[#150c33]/92 dark:to-[#280b2d]/95',
    mediaIconBoxClass:
      'bg-cyan-500/18 text-cyan-700 dark:bg-cyan-400/20 dark:text-cyan-300',
    mediaAudioShellClass:
      'border-cyan-400/30 bg-white/85 dark:border-fuchsia-400/28 dark:bg-black/45',
    accentTextClass: 'text-fuchsia-600 dark:text-cyan-300',
    emptyStateClass:
      'border-cyan-400/35 bg-white/68 dark:border-cyan-400/25 dark:bg-[#0e0826]/58',
  },

  'minimal-ink': {
    id: 'minimal-ink',
    nameFa: 'مینیمال جوهر',
    nameEn: 'Editorial Ink',
    taglineFa: 'سبک مجله‌ای تمیز، ساده و متمرکز روی متن با رنگ قرمز شنگرفی',
    taglineEn: 'Crisp high-contrast editorial magazine with vermilion accent',
    previewBg: '#0c0c0e',
    previewCard: '#18181b',
    previewSwatches: ['#ef4444', '#f4f4f5', '#27272a'],
    pageBgClass: 'bg-[#fafafa] dark:bg-[#09090b]',
    gridOverlayClass: 'opacity-15 dark:opacity-15',
    orbPrimaryClass: 'bg-zinc-300/25 dark:bg-zinc-700/16',
    orbSecondaryClass: 'bg-red-300/16 dark:bg-red-600/12',
    orbTertiaryClass: 'bg-stone-200/20 dark:bg-zinc-800/18',
    navBadgeClass: 'text-red-600 dark:text-red-400',
    heroCardClass:
      'border-zinc-300/80 bg-white/95 shadow-sm dark:border-zinc-800 dark:bg-zinc-950/92',
    heroGlowClass:
      'bg-gradient-to-br from-red-500/10 via-transparent to-zinc-400/12',
    eyebrowClass: 'text-red-600 dark:text-red-400',
    activeTabClass:
      'bg-zinc-950 text-white shadow-sm dark:bg-white dark:text-zinc-950',
    inactiveTabClass:
      'bg-zinc-200/70 text-zinc-700 hover:bg-zinc-300/70 dark:bg-zinc-800/70 dark:text-zinc-300 dark:hover:bg-zinc-700/80',
    searchInputClass:
      'border-zinc-300 bg-white focus:border-red-500 dark:border-zinc-700 dark:bg-zinc-900',
    postCardClass:
      'border-zinc-200/90 bg-white/96 hover:border-zinc-900/40 hover:shadow-md dark:border-zinc-800 dark:bg-zinc-950/92 dark:hover:border-zinc-500',
    postCardTitleHoverClass: 'group-hover:text-red-600 dark:group-hover:text-red-400',
    readerCardClass:
      'border-zinc-200/90 bg-white/98 dark:border-zinc-800 dark:bg-zinc-950/95',
    mediaCardClass:
      'border-zinc-300/80 bg-zinc-50/95 dark:border-zinc-800 dark:bg-zinc-900/90',
    mediaIconBoxClass:
      'bg-red-500/12 text-red-600 dark:bg-red-500/18 dark:text-red-400',
    mediaAudioShellClass:
      'border-zinc-300/70 bg-white dark:border-zinc-700 dark:bg-zinc-950',
    accentTextClass: 'text-red-600 dark:text-red-400',
    emptyStateClass:
      'border-zinc-300/80 bg-white/75 dark:border-zinc-800 dark:bg-zinc-950/65',
  },
};

export const BLOG_THEME_LIST: readonly BlogThemeConfig[] = BLOG_THEME_IDS.map(
  (id) => BLOG_THEMES[id]
);

export function resolveBlogTheme(raw: unknown): BlogThemeConfig {
  if (typeof raw === 'string' && raw in BLOG_THEMES) {
    return BLOG_THEMES[raw as BlogThemeId];
  }
  return BLOG_THEMES[DEFAULT_BLOG_THEME];
}
