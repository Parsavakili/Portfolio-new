export const NVIDIA_CUOPT_SKILL_IDS = [
  'cuopt',
  'cuopt-mip-algorithm-discovery',
  'portfolio-optimization',
  'cuopt-multi-objective-exploration',
] as const;

export type NvidiaCuoptSkillId = (typeof NVIDIA_CUOPT_SKILL_IDS)[number];

export interface NvidiaCuoptSkillCatalogItem {
  id: NvidiaCuoptSkillId;
  shortLabel: string;
  titleFa: string;
  titleEn: string;
  descFa: string;
  descEn: string;
  samplePromptFa: string;
  samplePromptEn: string;
}

export const NVIDIA_CUOPT_SKILL_CATALOG: readonly NvidiaCuoptSkillCatalogItem[] = [
  {
    id: 'cuopt',
    shortLabel: 'cuOpt Core',
    titleFa: 'NVIDIA cuOpt (LP / MILP / VRP)',
    titleEn: 'NVIDIA cuOpt (LP / MILP / VRP)',
    descFa: 'حلگر GPU بهینه‌سازی خطی، عدد صحیح و مسیریابی ناوگان',
    descEn: 'GPU-accelerated LP, MILP, QP, and vehicle routing solver',
    samplePromptFa:
      'با استفاده از NVIDIA cuOpt یک مدل مسیریابی ناوگان با پنجره زمانی (CVRPTW) برای ۵ خودرو و ۱۵ مشتری فرمول‌بندی و کد پایتون آن را بنویس.',
    samplePromptEn:
      'Formulate a CVRPTW fleet routing problem for 5 vehicles and 15 stops using NVIDIA cuOpt and provide runnable Python code.',
  },
  {
    id: 'cuopt-mip-algorithm-discovery',
    shortLabel: 'MIP Discovery',
    titleFa: 'کشف الگوریتم MIP (cuOpt)',
    titleEn: 'cuOpt MIP Algorithm Discovery',
    descFa: 'بهبود فرمولاسیون MIP، کاهش گپ بهینگی، کات‌ها و هیوریستیک‌ها',
    descEn: 'Iterative MIP formulation tightening, cuts, heuristics & gap tuning',
    samplePromptFa:
      'با مهارت cuopt-mip-algorithm-discovery نشان بده چطور یک مدل MILP زمان‌بندی تولید را با تقویت Big-M، شکست تقارن و تنظیمات cuOpt به گپ زیر ۱٪ برسانیم.',
    samplePromptEn:
      'Use cuopt-mip-algorithm-discovery to tighten a production scheduling MILP with tighter Big-M bounds, symmetry breaking, and cuOpt solver tuning.',
  },
  {
    id: 'portfolio-optimization',
    shortLabel: 'Portfolio Opt',
    titleFa: 'بهینه‌سازی سبد سرمایه‌گذاری',
    titleEn: 'GPU Portfolio Optimization',
    descFa: 'تخصیص دارایی Mean-Variance و Mean-CVaR با cuOpt',
    descEn: 'Mean-Variance & Mean-CVaR asset allocation with cuOpt',
    samplePromptFa:
      'با مهارت portfolio-optimization یک مدل بهینه‌سازی سبد سرمایه‌گذاری Mean-CVaR با محدودیت وزن هر دارایی و کد پایتون NVIDIA cuOpt طراحی کن.',
    samplePromptEn:
      'Design a Mean-CVaR portfolio optimization model with weight and sector caps using NVIDIA cuOpt in Python.',
  },
  {
    id: 'cuopt-multi-objective-exploration',
    shortLabel: 'Multi-Objective',
    titleFa: 'کاوش چندهدفه و مرز پارتو',
    titleEn: 'Multi-Objective Pareto Exploration',
    descFa: 'ترسیم مرز پارتو با روش‌های Weighted-Sum و ε-Constraint',
    descEn: 'Pareto frontier exploration via weighted-sum & ε-constraint solves',
    samplePromptFa:
      'با مهارت cuopt-multi-objective-exploration یک مسئله بهینه‌سازی دوهدفه (کاهش هزینه در برابر حداکثر سطح سرویس) را با روش ε-constraint روی cuOpt حل کن و جدول مرز پارتو بساز.',
    samplePromptEn:
      'Solve a bi-objective cost vs. service-level optimization using the ε-constraint method in cuOpt and present the Pareto frontier trade-off table.',
  },
] as const;
