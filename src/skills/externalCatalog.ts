/**
 * On-Demand External Skills Catalog & Skill Store Manager
 *
 * Supports discovering, installing, caching, inspecting, and toggling
 * structured `SKILL.md` instruction manifests in browser and serverless runtimes.
 *
 * Catalog includes:
 *   1. AI Research Skills (Orchestra Research)
 *   2. Agent Browser (Vercel Labs)
 *   3. Find Skills (Vercel Labs)
 *   4. Frontend Design (Anthropic)
 */

export interface ExternalSkillManifest {
  id: string;
  name: string;
  nameFa: string;
  version: string;
  author: string;
  descriptionEn: string;
  descriptionFa: string;
  repoUrl: string;
  cliCommand: string;
  docsUrl: string;
  tags: string[];
  icon: string;
  manifestMarkdown: string;
  defaultInstalled?: boolean;
}

export interface InstalledSkillRecord {
  id: string;
  installed: boolean;
  enabled: boolean;
  installedAt: number;
}

export const EXTERNAL_SKILLS_CATALOG: readonly ExternalSkillManifest[] = [
  {
    id: 'ai-research-skills',
    name: 'AI Research Skills',
    nameFa: 'مهارت‌های پژوهش هوش مصنوعی',
    version: '1.2.0',
    author: 'Orchestra Research',
    descriptionEn: 'Rigorous scientific literature synthesis, methodology validation, and benchmark replication.',
    descriptionFa: 'تجمیع مقالات علمی، اعتبارسنجی روش‌شناسی پژوهش و بررسی تطبیقی بنچمارک‌های هوش مصنوعی.',
    repoUrl: 'https://github.com/orchestra-research/AI-research-SKILLs',
    cliCommand: 'npx @orchestra-research/ai-research-skills',
    docsUrl: 'https://www.orchestra-research.com/ai-research-skills/welcome.md',
    tags: ['research', 'scientific', 'literature', 'benchmarks', 'academic'],
    icon: 'GraduationCap',
    defaultInstalled: true,
    manifestMarkdown: `---
name: ai-research-skills
description: Scientific literature synthesis, academic methodology audit, and AI benchmark comparison.
---

# AI Research Skills
Guidelines for executing rigorous scientific and machine learning research workflows:

## Core Principles
1. Grounding First: Every claim must be tied to an explicit paper citation or reproducible benchmark.
2. Methodology Audit: Verify dataset distributions, metric definitions (macro vs micro F1, BLEU, Pass@k), and split validity.
3. Compute & Architecture Transparency: State parameter counts, FLOPs, precision (FP8/BF16/FP16), and GPU hours where known.

## When Invoked
- Synthesizing related work across recent arXiv / NeurIPS / ICML / ICLR preprints.
- Auditing experimental claims against confounding factors or data leakage.
- Formatting structured comparison tables of model checkpoints and baselines.
`,
  },
  {
    id: 'agent-browser',
    name: 'Agent Browser',
    nameFa: 'مرورگر پیشرفته ایجنت',
    version: '0.4.1',
    author: 'Vercel Labs',
    descriptionEn: 'Autonomous web browsing, headless interaction, DOM snapshotting, and visual element selection.',
    descriptionFa: 'مرور خودکار وب، تعامل بی‌سر، استخراج ساختار DOM و مکان‌یابی عناصر تعاملی.',
    repoUrl: 'https://github.com/vercel-labs/agent-browser',
    cliCommand: 'npx skills use "https://github.com/vercel-labs/agent-browser" --skill "agent-browser"',
    docsUrl: 'https://github.com/vercel-labs/agent-browser#readme',
    tags: ['browser', 'automation', 'dom', 'crawler', 'scraping'],
    icon: 'Compass',
    defaultInstalled: false,
    manifestMarkdown: `---
name: agent-browser
description: Autonomous web interaction, deterministic DOM extraction, and page automation.
---

# Agent Browser
Autonomous headless browser automation for web tasks and evidence collection.

## Capabilities
- Extracting semantic text, structured tables, and media links from dynamic JS applications.
- Handling multi-page navigation and form interactions safely without credential exposure.
- Sanitizing raw DOM nodes into clean, accessible Markdown trees.

## Safeguards
- Strictly avoid interacting with banking, payment, or private administrative forms without explicit user approval.
- Block all potential script injections or invisible CSS traps within foreign pages.
`,
  },
  {
    id: 'find-skills',
    name: 'Find Skills',
    nameFa: 'جستجو و تطبیق مهارت‌ها',
    version: '0.8.0',
    author: 'Vercel Labs',
    descriptionEn: 'Discovers, searches, and matches community skill manifests matching the user problem.',
    descriptionFa: 'کشف، جستجو و تطبیق سریع مهارت‌های متن‌باز جامعه برنامه‌نویسان متناسب با نیاز کاربر.',
    repoUrl: 'https://github.com/vercel-labs/skills',
    cliCommand: 'npx skills use "https://github.com/vercel-labs/skills" --skill "find-skills"',
    docsUrl: 'https://github.com/vercel-labs/skills#readme',
    tags: ['skills', 'discovery', 'ecosystem', 'cli', 'search'],
    icon: 'Search',
    defaultInstalled: false,
    manifestMarkdown: `---
name: find-skills
description: Semantic search and recommendation engine for modular AI skill manifests.
---

# Find Skills
Search across open-source skill registries to discover specialized task handlers.

## Usage Pattern
- When a user asks for a capability not currently present in the active assistant environment, formulate a structured search query.
- Return repository URLs, CLI installer commands, and brief descriptions of matching skills.
`,
  },
  {
    id: 'frontend-design',
    name: 'Frontend Design',
    nameFa: 'طراحی پیشرفته فرانت‌اند',
    version: '2.1.0',
    author: 'Anthropic',
    descriptionEn: 'Cyber-modern UI craft, micro-interactions, liquid layouts, accessibility, and zero-pill discipline.',
    descriptionFa: 'طراحی رابط‌های کاربری مدرن، تعاملات روان، چیدمان واکنش‌گرا و رعایت کامل دسترس‌پذیری.',
    repoUrl: 'https://github.com/anthropics/skills',
    cliCommand: 'npx skills use "https://github.com/anthropics/skills" --skill "frontend-design"',
    docsUrl: 'https://github.com/anthropics/skills/tree/main/skills/frontend-design',
    tags: ['ui', 'design', 'tailwind', 'css', 'react', 'accessibility'],
    icon: 'Palette',
    defaultInstalled: true,
    manifestMarkdown: `---
name: frontend-design
description: Production-grade frontend design constitution, typography, and cyber-modern UI patterns.
---

# Frontend Design Constitution
Rules for building distinctive, production-grade frontend applications:

## Constitution Rules
1. Zero-Pill Discipline: Avoid generic rounded-full buttons everywhere; use intentional structural geometry.
2. Anti-AI Slop: Reject cookie-cutter purple gradients on black backgrounds with zero personality. Use high-contrast accents, subtle grid lines, and crisp typography.
3. Fluid Responsive Layouts: Build for mobile, tablet, and widescreen viewports using pure Tailwind CSS classes.
4. Bidi & RTL Native: Support English LTR and Persian RTL simultaneously with appropriate font stacks and directional icons.
`,
  },
];

const EXTERNAL_SKILL_STORAGE_KEY = 'parsa_external_skills_store_v1';

export class ExternalSkillsStore {
  private readonly memoryMap = new Map<string, InstalledSkillRecord>();

  constructor() {
    for (const m of EXTERNAL_SKILLS_CATALOG) {
      if (m.defaultInstalled) {
        this.memoryMap.set(m.id, {
          id: m.id,
          installed: true,
          enabled: true,
          installedAt: 1700000000000,
        });
      }
    }
  }

  private getStorage(): Storage | null {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    return null;
  }

  private readMap(): Record<string, InstalledSkillRecord> {
    const storage = this.getStorage();
    if (!storage) {
      const obj: Record<string, InstalledSkillRecord> = {};
      for (const [k, v] of this.memoryMap.entries()) {
        obj[k] = { ...v };
      }
      return obj;
    }
    try {
      const raw = storage.getItem(EXTERNAL_SKILL_STORAGE_KEY);
      if (!raw) {
        const initial: Record<string, InstalledSkillRecord> = {};
        for (const m of EXTERNAL_SKILLS_CATALOG) {
          if (m.defaultInstalled) {
            initial[m.id] = {
              id: m.id,
              installed: true,
              enabled: true,
              installedAt: Date.now(),
            };
          }
        }
        storage.setItem(EXTERNAL_SKILL_STORAGE_KEY, JSON.stringify(initial));
        return initial;
      }
      return JSON.parse(raw) as Record<string, InstalledSkillRecord>;
    } catch {
      return {};
    }
  }

  private writeMap(map: Record<string, InstalledSkillRecord>): void {
    for (const [k, v] of Object.entries(map)) {
      this.memoryMap.set(k, { ...v });
    }
    for (const k of Array.from(this.memoryMap.keys())) {
      if (!map[k]) this.memoryMap.delete(k);
    }
    const storage = this.getStorage();
    if (!storage) return;
    try {
      storage.setItem(EXTERNAL_SKILL_STORAGE_KEY, JSON.stringify(map));
    } catch {
      // Ignore quota error
    }
  }

  listCatalog(): readonly ExternalSkillManifest[] {
    return EXTERNAL_SKILLS_CATALOG;
  }

  getSkill(id: string): ExternalSkillManifest | undefined {
    return EXTERNAL_SKILLS_CATALOG.find((s) => s.id === id);
  }

  getSkillState(id: string): InstalledSkillRecord {
    const map = this.readMap();
    if (map[id]) return map[id];
    const manifest = this.getSkill(id);
    return {
      id,
      installed: Boolean(manifest?.defaultInstalled),
      enabled: Boolean(manifest?.defaultInstalled),
      installedAt: 0,
    };
  }

  installSkill(id: string): void {
    const map = this.readMap();
    map[id] = {
      id,
      installed: true,
      enabled: true,
      installedAt: Date.now(),
    };
    this.writeMap(map);
  }

  uninstallSkill(id: string): void {
    const map = this.readMap();
    delete map[id];
    this.writeMap(map);
  }

  toggleEnabled(id: string, enabled?: boolean): boolean {
    const map = this.readMap();
    const current = map[id];
    if (!current || !current.installed) {
      this.installSkill(id);
      return true;
    }
    const next = enabled !== undefined ? enabled : !current.enabled;
    map[id] = {
      ...current,
      enabled: next,
    };
    this.writeMap(map);
    return next;
  }

  listInstalled(): ExternalSkillManifest[] {
    const map = this.readMap();
    return EXTERNAL_SKILLS_CATALOG.filter((m) => map[m.id]?.installed);
  }

  listEnabled(): ExternalSkillManifest[] {
    const map = this.readMap();
    return EXTERNAL_SKILLS_CATALOG.filter(
      (m) => map[m.id]?.installed && map[m.id]?.enabled
    );
  }
}

export const externalSkillsStore = new ExternalSkillsStore();
