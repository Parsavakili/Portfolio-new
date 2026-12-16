/**
 * NVIDIA cuOpt Agentic Skills Registry (Backend).
 * Mirrors the 4 NVIDIA/skills optimization playbooks:
 *  - cuopt
 *  - cuopt-mip-algorithm-discovery
 *  - portfolio-optimization
 *  - cuopt-multi-objective-exploration
 */

export const NVIDIA_CUOPT_SKILL_IDS = [
  'cuopt',
  'cuopt-mip-algorithm-discovery',
  'portfolio-optimization',
  'cuopt-multi-objective-exploration',
] as const;

export type NvidiaCuoptSkillId = (typeof NVIDIA_CUOPT_SKILL_IDS)[number];

export interface NvidiaCuoptSkillDefinition {
  id: NvidiaCuoptSkillId;
  nameEn: string;
  nameFa: string;
  triggerRegex: RegExp;
  systemPlaybook: string;
}

export const NVIDIA_CUOPT_SKILLS: readonly NvidiaCuoptSkillDefinition[] = [
  {
    id: 'cuopt',
    nameEn: 'NVIDIA cuOpt Core Solver (LP / MILP / QP / VRP)',
    nameFa: 'بهینه‌سازی GPU با NVIDIA cuOpt (LP/MILP/VRP)',
    triggerRegex:
      /(?:\bcuopt\b|\b(?:milp|lp|qp|vrp|cvrp|cvrptw|pdlp|linear programming|vehicle routing|operations research|fleet routing|scheduling optimization)\b|برنامه‌ریزی خطی|مسیریابی ناوگان|بهینه‌سازی مسیر|تحقیق در عملیات)/i,
    systemPlaybook: [
      '[Active NVIDIA Skill: cuopt (GPU-Accelerated Operations Research & Routing)]',
      '- Formulate the problem cleanly in mathematical notation (decision variables, objective function, constraints, domains) using LaTeX.',
      '- Provide production-ready Python using NVIDIA cuOpt (`cuopt.linear_programming` DataModel/SolverSettings/Solve for LP/MILP/QP, or `cuopt.routing` DataModel/SolverSettings/Solve for VRP/CVRPTW with time windows, capacities, and prize collection).',
      '- Explicitly specify GPU solver settings: PDLP vs. Dual Simplex tolerances (`set_optimality_tolerance`), `set_time_limit`, `set_pdlp_solver_mode`, and infeasibility checks (`TerminationStatus`).',
      '- Validate every constraint dimension, units consistency, and boundary condition before concluding.',
    ].join('\n'),
  },
  {
    id: 'cuopt-mip-algorithm-discovery',
    nameEn: 'cuOpt MIP Algorithm Discovery & Tuning',
    nameFa: 'کشف الگوریتم و تیونینگ MIP با cuOpt',
    triggerRegex:
      /(?:cuopt-mip-algorithm-discovery|\b(?:mip gap|milp solver gap|mixed[- ]integer|branch[- ]and[- ]bound|big[- ]m|valid inequalit(?:y|ies)|cutting planes?|symmetry breaking|primal heuristics?|mip formulation|warm[- ]start)\b|برنامه‌ریزی عدد صحیح|گپ بهینگی|هیوریستیک|کشف الگوریتم)/i,
    systemPlaybook: [
      '[Active NVIDIA Skill: cuopt-mip-algorithm-discovery (Iterative MIP Formulation & Heuristic Discovery)]',
      '- Apply an iterative MIP improvement loop: (1) baseline formulation & LP relaxation bound, (2) tighten Big-M constants and eliminate weak formulations, (3) add symmetry-breaking & valid inequalities/cuts, (4) design custom primal heuristics / warm-start feasible incumbents, (5) benchmark MIP gap and wall-clock runtime across `cuopt.linear_programming.SolverSettings` (`mip_relative_gap`, `mip_heuristics_only`, `time_limit`).',
      '- Report concrete mathematical tightness improvements (LP relaxation vs. integer optimum) and provide runnable benchmark comparison Python code.',
    ].join('\n'),
  },
  {
    id: 'portfolio-optimization',
    nameEn: 'GPU Portfolio Optimization (Mean-Variance / CVaR)',
    nameFa: 'بهینه‌سازی سبد سرمایه‌گذاری (Mean-Variance / CVaR)',
    triggerRegex:
      /(?:portfolio-optimization|\b(?:portfolio optimization|markowitz|mean[- ]variance|cvar|conditional value at risk|sharpe ratio|efficient frontier|asset allocation|black[- ]litterman|rebalancing|turnover constraint)\b|بهینه‌سازی سبد|پرتفوی|مارکویتز|نسبت شارپ|ارزش در معرض ریسک|مرز کارا)/i,
    systemPlaybook: [
      '[Active NVIDIA Skill: portfolio-optimization (Quantitative Asset Allocation with cuOpt & CUDA-X)]',
      '- Formulate exact portfolio math in LaTeX: Mean-Variance QP ($\\min \\frac{1}{2} w^T \\Sigma w - \\lambda \\mu^T w$) and/or Rockafellar-Uryasev linear Mean-CVaR formulation ($\\min \\alpha + \\frac{1}{(1-\\beta)S} \\sum_{s=1}^S u_s$, $u_s \\ge -r_s^T w - \\alpha$, $u_s \\ge 0$).',
      '- Include real-world institutional constraints where relevant: full investment ($\\sum w_i = 1$), long-only or leverage bounds, sector caps, turnover limits, transaction costs, and cardinality constraints (MILP).',
      '- Provide clean Python using `cuopt.linear_programming` (+ `cudf`/`cupy` or NumPy/Pandas fallback) including scenario generation, covariance estimation/shrinkage, and out-of-sample risk/return metrics (Sharpe, Volatility, Max Drawdown, CVaR).',
    ].join('\n'),
  },
  {
    id: 'cuopt-multi-objective-exploration',
    nameEn: 'cuOpt Multi-Objective Pareto Frontier Exploration',
    nameFa: 'کاوش چندهدفه و مرز پارتو با cuOpt',
    triggerRegex:
      /(?:cuopt-multi-objective-exploration|\b(?:pareto|multi[- ]objective|epsilon[- ]constraint|weighted[- ]sum|lexicographic|trade[- ]?off frontier|knee point|bi[- ]objective)\b|چندهدفه|مرز پارتو|بهینه‌سازی چندهدفه|تریدآف)/i,
    systemPlaybook: [
      '[Active NVIDIA Skill: cuopt-multi-objective-exploration (Pareto Frontier Tracing & Trade-off Analysis)]',
      '- Identify all competing objectives ($f_1(x), f_2(x), \\dots, f_k(x)$) and normalize/scale them cleanly using anchor points (ideal/utopia vs. nadir points).',
      '- Combine weighted-sum scalarization and the $\\varepsilon$-constraint method (which captures non-convex Pareto points in MILP) via sequential cuOpt solves.',
      '- Highlight the Pareto knee point, marginal trade-off rates (shadow prices / dual multipliers), and provide a structured Markdown trade-off table plus Python plotting/solver code.',
    ].join('\n'),
  },
] as const;

export function isNvidiaCuoptSkillId(value: unknown): value is NvidiaCuoptSkillId {
  return (
    typeof value === 'string' &&
    (NVIDIA_CUOPT_SKILL_IDS as readonly string[]).includes(value.trim())
  );
}

export function normalizeCuoptSkillSelection(raw: unknown): NvidiaCuoptSkillId[] {
  if (!Array.isArray(raw)) return [];
  const out: NvidiaCuoptSkillId[] = [];
  for (const item of raw) {
    if (isNvidiaCuoptSkillId(item)) {
      const id = item.trim() as NvidiaCuoptSkillId;
      if (!out.includes(id)) out.push(id);
    }
  }
  return out;
}

export function detectMatchingCuoptSkills(
  prompt: string,
  explicitSkillIds?: readonly string[]
): NvidiaCuoptSkillId[] {
  const matched = new Set<NvidiaCuoptSkillId>(
    normalizeCuoptSkillSelection(explicitSkillIds)
  );
  const text = (prompt || '').trim();
  if (text) {
    for (const skill of NVIDIA_CUOPT_SKILLS) {
      if (skill.triggerRegex.test(text)) {
        matched.add(skill.id);
      }
    }
    if (
      matched.has('cuopt-mip-algorithm-discovery') ||
      matched.has('portfolio-optimization') ||
      matched.has('cuopt-multi-objective-exploration')
    ) {
      matched.add('cuopt');
    }
  }
  return Array.from(matched);
}

export function buildCuoptSkillsSystemDirective(
  skillIds: readonly NvidiaCuoptSkillId[],
  targetLanguage: 'fa' | 'en'
): string {
  if (!skillIds || skillIds.length === 0) return '';
  const blocks: string[] = [];
  for (const id of skillIds) {
    const def = NVIDIA_CUOPT_SKILLS.find((s) => s.id === id);
    if (def) blocks.push(def.systemPlaybook);
  }
  if (blocks.length === 0) return '';

  const langNote =
    targetLanguage === 'fa'
      ? 'Present explanations in crisp, fluent Persian while keeping mathematical LaTeX, cuOpt API identifiers, and Python code cleanly formatted in English.'
      : 'Present explanations in crisp, rigorous English with clean LaTeX equations and runnable Python code.';

  return [
    '[NVIDIA cuOpt Agentic Optimization Skills Enabled]',
    ...blocks,
    langNote,
  ].join('\n\n');
}
