import type {
  CertificationItem,
  EducationItem,
  ExperienceItem,
  HeroKpi,
  ImageAsset,
  LanguageItem,
  ProjectCategory,
  ProjectItem,
  SkillGroup,
  TaCourse,
  WorkshopItem,
} from '../data/portfolio';
import {
  makeBuiltInItemId,
  type CmsItemRecord,
  type CustomSectionItem,
} from './cmsTypes';

export interface BasePortfolioBundle {
  heroKpis: HeroKpi[];
  projects: ProjectItem[];
  experiences: ExperienceItem[];
  workshops: WorkshopItem[];
  education: EducationItem[];
  skillGroups: SkillGroup[];
  certifications: CertificationItem[];
  testimonial: {
    author: string;
    role: string;
    relationship: string;
    date: string;
    logo: ImageAsset;
    paragraphs: string[];
  };
  languages: LanguageItem[];
}

export interface MaterializedTestimonial {
  id: string;
  author: string;
  role: string;
  relationship: string;
  date: string;
  logo: ImageAsset;
  paragraphs: string[];
}

export interface MaterializedPortfolioContent extends BasePortfolioBundle {
  testimonials: MaterializedTestimonial[];
  customSections: CustomSectionItem[];
}

function serializeHighlight(h: { label?: string; text: string }): string {
  return h.label ? `${h.label}: ${h.text}` : h.text;
}

function parseHighlight(line: string): { label?: string; text: string } {
  const idx = line.indexOf(':');
  if (idx > 0 && idx < 48) {
    const label = line.slice(0, idx).trim();
    const text = line.slice(idx + 1).trim();
    if (label && text) {
      return { label, text };
    }
  }
  return { text: line };
}

function serializeTaCourses(courses?: TaCourse[]): string {
  if (!courses || courses.length === 0) return '';
  return courses
    .map((c) => `${c.course} | ${c.period} | ${c.instructor}`)
    .join('\n');
}

function parseTaCourses(body: string): TaCourse[] | undefined {
  const lines = body
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return undefined;
  return lines.map((line) => {
    const parts = line.split('|').map((p) => p.trim());
    return {
      course: parts[0] || line,
      period: parts[1] || '',
      instructor: parts[2] || '',
    };
  });
}

function pickLocalized(
  lang: 'en' | 'fa',
  enVal: string,
  faVal: string
): string {
  return lang === 'fa' ? faVal || enVal : enVal || faVal;
}

function pickLocalizedList(
  lang: 'en' | 'fa',
  enList: string[],
  faList: string[]
): string[] {
  if (lang === 'fa') {
    return faList.length > 0 ? faList : enList;
  }
  return enList.length > 0 ? enList : faList;
}

function isValidProjectCategory(
  value: string
): value is Exclude<ProjectCategory, 'All'> {
  return (
    value === 'Hardware & Automotive' ||
    value === 'Embedded & Robotics' ||
    value === 'Software & AI'
  );
}

/**
 * Converts all built-in bilingual portfolio items into editable CmsItemRecord objects
 * with deterministic IDs so admins can Edit, Reorder, Hide, or Delete any built-in item.
 */
export function buildDefaultCmsItems(
  en: BasePortfolioBundle,
  fa: BasePortfolioBundle
): CmsItemRecord[] {
  const items: CmsItemRecord[] = [];

  // 1. Hero KPIs
  en.heroKpis.forEach((kpiEn, idx) => {
    const kpiFa = fa.heroKpis[idx] ?? kpiEn;
    items.push({
      id: makeBuiltInItemId('kpi', String(idx)),
      isBuiltIn: true,
      kind: 'kpi',
      isPublic: true,
      deleted: false,
      sortOrder: idx * 10,
      titleEn: kpiEn.title,
      titleFa: kpiFa.title,
      subtitleEn: kpiEn.detail,
      subtitleFa: kpiFa.detail,
      metaEn: kpiEn.metric,
      metaFa: kpiFa.metric,
      extraEn: '',
      extraFa: '',
      bodyEn: '',
      bodyFa: '',
      bulletsEn: [],
      bulletsFa: [],
      tags: [],
      imageUrl: '',
      linkUrl: '',
      badge: '',
      featured: false,
    });
  });

  // 2. Projects
  en.projects.forEach((pEn, idx) => {
    const pFa = fa.projects.find((p) => p.id === pEn.id) ?? pEn;
    items.push({
      id: makeBuiltInItemId('project', pEn.id),
      isBuiltIn: true,
      kind: 'project',
      isPublic: true,
      deleted: false,
      sortOrder: idx * 10,
      titleEn: pEn.title,
      titleFa: pFa.title,
      subtitleEn: pEn.organization,
      subtitleFa: pFa.organization,
      metaEn: pEn.category,
      metaFa: pFa.category,
      extraEn: pEn.id,
      extraFa: pEn.id,
      bodyEn: pEn.tagline,
      bodyFa: pFa.tagline,
      bulletsEn: pEn.highlights.map(serializeHighlight),
      bulletsFa: pFa.highlights.map(serializeHighlight),
      tags: [...pEn.techStack],
      imageUrl: pEn.images[0]?.src ?? '',
      linkUrl: '',
      badge: pEn.category,
      featured: Boolean(pEn.featured),
    });
  });

  // 3. Experiences
  en.experiences.forEach((eEn, idx) => {
    const eFa = fa.experiences.find((e) => e.id === eEn.id) ?? eEn;
    items.push({
      id: makeBuiltInItemId('experience', eEn.id),
      isBuiltIn: true,
      kind: 'experience',
      isPublic: true,
      deleted: false,
      sortOrder: idx * 10,
      titleEn: eEn.role,
      titleFa: eFa.role,
      subtitleEn: eEn.company,
      subtitleFa: eFa.company,
      metaEn: eEn.duration,
      metaFa: eFa.duration,
      extraEn: eEn.location,
      extraFa: eFa.location,
      bodyEn: serializeTaCourses(eEn.taCourses),
      bodyFa: serializeTaCourses(eFa.taCourses),
      bulletsEn: [...eEn.summaryPoints],
      bulletsFa: [...eFa.summaryPoints],
      tags: [...eEn.tags],
      imageUrl: '',
      linkUrl: '',
      badge: eEn.id,
      featured: idx === 0,
    });
  });

  // 4. Workshops
  en.workshops.forEach((wEn, idx) => {
    const wFa = fa.workshops.find((w) => w.id === wEn.id) ?? wEn;
    items.push({
      id: makeBuiltInItemId('workshop', wEn.id),
      isBuiltIn: true,
      kind: 'workshop',
      isPublic: true,
      deleted: false,
      sortOrder: idx * 10,
      titleEn: wEn.title,
      titleFa: wFa.title,
      subtitleEn: wEn.host,
      subtitleFa: wFa.host,
      metaEn: wEn.role,
      metaFa: wFa.role,
      extraEn: wEn.format,
      extraFa: wFa.format,
      bodyEn: wEn.description,
      bodyFa: wFa.description,
      bulletsEn: [],
      bulletsFa: [],
      tags: [],
      imageUrl: wEn.image.src,
      linkUrl: '',
      badge: wEn.id,
      featured: false,
    });
  });

  // 5. Skill Groups
  en.skillGroups.forEach((gEn, idx) => {
    const gFa = fa.skillGroups.find((g) => g.id === gEn.id) ?? gEn;
    items.push({
      id: makeBuiltInItemId('skillGroup', gEn.id),
      isBuiltIn: true,
      kind: 'skillGroup',
      isPublic: true,
      deleted: false,
      sortOrder: idx * 10,
      titleEn: gEn.title,
      titleFa: gFa.title,
      subtitleEn: gEn.subtitle,
      subtitleFa: gFa.subtitle,
      metaEn: gEn.id,
      metaFa: gEn.id,
      extraEn: '',
      extraFa: '',
      bodyEn: '',
      bodyFa: '',
      bulletsEn: [],
      bulletsFa: [],
      tags: [...gEn.skills],
      imageUrl: '',
      linkUrl: '',
      badge: '',
      featured: false,
    });
  });

  // 6. Education
  en.education.forEach((edEn, idx) => {
    const edFa = fa.education[idx] ?? edEn;
    items.push({
      id: makeBuiltInItemId('education', String(idx)),
      isBuiltIn: true,
      kind: 'education',
      isPublic: true,
      deleted: false,
      sortOrder: idx * 10,
      titleEn: edEn.institution,
      titleFa: edFa.institution,
      subtitleEn: edEn.degree,
      subtitleFa: edFa.degree,
      metaEn: edEn.timeline,
      metaFa: edFa.timeline,
      extraEn: edEn.subInstitution ?? '',
      extraFa: edFa.subInstitution ?? '',
      bodyEn: edEn.detail,
      bodyFa: edFa.detail,
      bulletsEn: [],
      bulletsFa: [],
      tags: [],
      imageUrl: '',
      linkUrl: '',
      badge: '',
      featured: false,
    });
  });

  // 7. Languages
  en.languages.forEach((lEn, idx) => {
    const lFa = fa.languages[idx] ?? lEn;
    items.push({
      id: makeBuiltInItemId('language', String(idx)),
      isBuiltIn: true,
      kind: 'language',
      isPublic: true,
      deleted: false,
      sortOrder: idx * 10,
      titleEn: lEn.name,
      titleFa: lFa.name,
      subtitleEn: lEn.proficiency,
      subtitleFa: lFa.proficiency,
      metaEn: '',
      metaFa: '',
      extraEn: '',
      extraFa: '',
      bodyEn: '',
      bodyFa: '',
      bulletsEn: [],
      bulletsFa: [],
      tags: [],
      imageUrl: '',
      linkUrl: '',
      badge: String(lEn.level),
      featured: false,
    });
  });

  // 8. Certifications
  en.certifications.forEach((cEn, idx) => {
    const cFa = fa.certifications.find((c) => c.id === cEn.id) ?? cEn;
    items.push({
      id: makeBuiltInItemId('certification', cEn.id),
      isBuiltIn: true,
      kind: 'certification',
      isPublic: true,
      deleted: false,
      sortOrder: idx * 10,
      titleEn: cEn.title,
      titleFa: cFa.title,
      subtitleEn: cEn.issuer,
      subtitleFa: cFa.issuer,
      metaEn: cEn.issued,
      metaFa: cFa.issued,
      extraEn: cEn.instructor ?? '',
      extraFa: cFa.instructor ?? '',
      bodyEn: '',
      bodyFa: '',
      bulletsEn: [],
      bulletsFa: [],
      tags: [],
      imageUrl: cEn.image.src,
      linkUrl: cEn.verifyUrl ?? '',
      badge: cEn.credentialId ?? '',
      featured: false,
    });
  });

  // 9. Testimonial
  items.push({
    id: makeBuiltInItemId('testimonial', 'primary'),
    isBuiltIn: true,
    kind: 'testimonial',
    isPublic: true,
    deleted: false,
    sortOrder: 0,
    titleEn: en.testimonial.author,
    titleFa: fa.testimonial.author,
    subtitleEn: en.testimonial.role,
    subtitleFa: fa.testimonial.role,
    metaEn: en.testimonial.date,
    metaFa: fa.testimonial.date,
    extraEn: en.testimonial.relationship,
    extraFa: fa.testimonial.relationship,
    bodyEn: en.testimonial.paragraphs.join('\n\n'),
    bodyFa: fa.testimonial.paragraphs.join('\n\n'),
    bulletsEn: [],
    bulletsFa: [],
    tags: [],
    imageUrl: en.testimonial.logo.src,
    linkUrl: '',
    badge: '',
    featured: true,
  });

  return items;
}

/**
 * Merges built-in defaults with Firestore overrides/tombstones/new items.
 * - For public visitors (`includeAdminDrafts = false`), hides `deleted` or `!isPublic`.
 * - For Admin Panel (`includeAdminDrafts = true`), returns non-deleted items including hidden drafts.
 */
export function mergeCmsItems(
  defaults: CmsItemRecord[],
  remoteMap: Record<string, CmsItemRecord>,
  includeAdminDrafts = false
): CmsItemRecord[] {
  const byId = new Map<string, CmsItemRecord>();

  defaults.forEach((def) => {
    const override = remoteMap[def.id];
    if (override) {
      byId.set(def.id, {
        ...override,
        id: def.id,
        isBuiltIn: true,
        isOverridden: true,
      });
    } else {
      byId.set(def.id, { ...def, isBuiltIn: true, isOverridden: false });
    }
  });

  Object.values(remoteMap).forEach((remote) => {
    if (!byId.has(remote.id)) {
      byId.set(remote.id, {
        ...remote,
        isBuiltIn: false,
        isOverridden: true,
      });
    }
  });

  return Array.from(byId.values())
    .filter((item) => {
      if (item.deleted) return false;
      if (!includeAdminDrafts && !item.isPublic) return false;
      return true;
    })
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));
}

function makeImageAsset(
  src: string,
  alt: string,
  fallback?: ImageAsset
): ImageAsset {
  if (fallback && (!src || src === fallback.src)) {
    return fallback;
  }
  return {
    src: src || fallback?.src || '/assets/aistudio/IMG_1194_781e42ab.jpeg',
    alt,
    caption: fallback?.caption ?? alt,
    slotLabel: fallback?.slotLabel ?? alt,
    blueprint: fallback?.blueprint ?? 'prototype',
    fit: fallback?.fit,
    bgClass: fallback?.bgClass,
  };
}

/**
 * Materializes merged CmsItemRecords into the localized portfolio bundle consumed
 * by both the 3D HUD and 2D Simple View.
 */
export function materializePortfolioBundle(
  lang: 'en' | 'fa',
  baseLocalized: BasePortfolioBundle,
  mergedPublicItems: CmsItemRecord[],
  hiddenProjectIds: string[] = [],
  allowedCategories?: string[]
): MaterializedPortfolioContent {
  const hiddenSet = new Set(hiddenProjectIds);
  const byKind = (kind: CmsItemRecord['kind']) =>
    mergedPublicItems.filter((item) => item.kind === kind);

  // 1. Hero KPIs
  const heroKpis: HeroKpi[] = byKind('kpi').map((item) => ({
    metric: pickLocalized(lang, item.metaEn, item.metaFa),
    title: pickLocalized(lang, item.titleEn, item.titleFa),
    detail: pickLocalized(lang, item.subtitleEn, item.subtitleFa),
  }));

  // 2. Projects
  const baseProjectBySlug = new Map(baseLocalized.projects.map((p) => [p.id, p]));
  const projects: ProjectItem[] = byKind('project')
    .map((item): ProjectItem => {
      const slug = item.id.startsWith('project__')
        ? item.id.slice('project__'.length)
        : item.id;
      const base = baseProjectBySlug.get(slug);
      const title = pickLocalized(lang, item.titleEn, item.titleFa);
      // Any category the admin defined is accepted; otherwise fall back to the
      // project's built-in category (or the first known one).
      const badge = item.badge.trim();
      const fallbackCategory =
        base?.category ?? allowedCategories?.[0] ?? 'Hardware & Automotive';
      let category: Exclude<ProjectCategory, 'All'>;
      if (allowedCategories && allowedCategories.length > 0) {
        category = (
          allowedCategories.includes(badge) ? badge : fallbackCategory
        ) as Exclude<ProjectCategory, 'All'>;
      } else {
        category = isValidProjectCategory(badge)
          ? badge
          : (fallbackCategory as Exclude<ProjectCategory, 'All'>);
      }

      let images: ImageAsset[];
      if (base && (!item.imageUrl || item.imageUrl === base.images[0]?.src)) {
        images = base.images;
      } else if (base && item.imageUrl) {
        images = [
          makeImageAsset(item.imageUrl, title, base.images[0]),
          ...base.images.slice(1),
        ];
      } else {
        images = [makeImageAsset(item.imageUrl, title)];
      }

      const bullets = pickLocalizedList(lang, item.bulletsEn, item.bulletsFa);
      return {
        id: slug,
        title,
        organization: pickLocalized(lang, item.subtitleEn, item.subtitleFa),
        category,
        tagline: pickLocalized(lang, item.bodyEn, item.bodyFa),
        highlights: bullets.map(parseHighlight),
        techStack: item.tags.length > 0 ? item.tags : base?.techStack ?? [],
        images,
        featured: item.featured,
      };
    })
    .filter((p) => !hiddenSet.has(p.id));

  // 3. Experiences
  const baseExpBySlug = new Map(baseLocalized.experiences.map((e) => [e.id, e]));
  const experiences: ExperienceItem[] = byKind('experience').map((item) => {
    const slug = item.id.startsWith('experience__')
      ? item.id.slice('experience__'.length)
      : item.id;
    const base = baseExpBySlug.get(slug);
    const taCoursesText = pickLocalized(lang, item.bodyEn, item.bodyFa);
    const parsedCourses = parseTaCourses(taCoursesText);
    return {
      id: slug,
      role: pickLocalized(lang, item.titleEn, item.titleFa),
      company: pickLocalized(lang, item.subtitleEn, item.subtitleFa),
      duration: pickLocalized(lang, item.metaEn, item.metaFa),
      location: pickLocalized(lang, item.extraEn, item.extraFa),
      summaryPoints: pickLocalizedList(lang, item.bulletsEn, item.bulletsFa),
      taCourses:
        parsedCourses ??
        (!item.isOverridden ? base?.taCourses : undefined),
      tags: item.tags.length > 0 ? item.tags : !item.isOverridden ? base?.tags ?? [] : [],
    };
  });

  // 4. Workshops
  const baseWsBySlug = new Map(baseLocalized.workshops.map((w) => [w.id, w]));
  const workshops: WorkshopItem[] = byKind('workshop').map((item) => {
    const slug = item.id.startsWith('workshop__')
      ? item.id.slice('workshop__'.length)
      : item.id;
    const base = baseWsBySlug.get(slug);
    const title = pickLocalized(lang, item.titleEn, item.titleFa);
    return {
      id: slug,
      title,
      host: pickLocalized(lang, item.subtitleEn, item.subtitleFa),
      role: pickLocalized(lang, item.metaEn, item.metaFa),
      format: pickLocalized(lang, item.extraEn, item.extraFa),
      description: pickLocalized(lang, item.bodyEn, item.bodyFa),
      image: makeImageAsset(item.imageUrl, title, base?.image),
    };
  });

  // 5. Skill Groups
  const skillGroups: SkillGroup[] = byKind('skillGroup').map((item) => {
    const slug = item.id.startsWith('skillGroup__')
      ? item.id.slice('skillGroup__'.length)
      : item.id;
    return {
      id: slug,
      title: pickLocalized(lang, item.titleEn, item.titleFa),
      subtitle: pickLocalized(lang, item.subtitleEn, item.subtitleFa),
      skills: item.tags,
    };
  });

  // 6. Education
  const education: EducationItem[] = byKind('education').map((item) => {
    const sub = pickLocalized(lang, item.extraEn, item.extraFa);
    return {
      institution: pickLocalized(lang, item.titleEn, item.titleFa),
      subInstitution: sub || undefined,
      degree: pickLocalized(lang, item.subtitleEn, item.subtitleFa),
      timeline: pickLocalized(lang, item.metaEn, item.metaFa),
      detail: pickLocalized(lang, item.bodyEn, item.bodyFa),
    };
  });

  // 7. Languages
  const languages: LanguageItem[] = byKind('language').map((item) => {
    const parsedLevel = Number.parseInt(item.badge, 10);
    const level = Number.isFinite(parsedLevel)
      ? Math.min(5, Math.max(1, parsedLevel))
      : 3;
    return {
      name: pickLocalized(lang, item.titleEn, item.titleFa),
      proficiency: pickLocalized(lang, item.subtitleEn, item.subtitleFa),
      level,
    };
  });

  // 8. Certifications
  const baseCertBySlug = new Map(
    baseLocalized.certifications.map((c) => [c.id, c])
  );
  const certifications: CertificationItem[] = byKind('certification').map(
    (item) => {
      const slug = item.id.startsWith('certification__')
        ? item.id.slice('certification__'.length)
        : item.id;
      const base = baseCertBySlug.get(slug);
      const title = pickLocalized(lang, item.titleEn, item.titleFa);
      const instructor = pickLocalized(lang, item.extraEn, item.extraFa);
      return {
        id: slug,
        title,
        issuer: pickLocalized(lang, item.subtitleEn, item.subtitleFa),
        issued: pickLocalized(lang, item.metaEn, item.metaFa),
        instructor: instructor || undefined,
        credentialId: item.badge || undefined,
        verifyUrl: item.linkUrl || undefined,
        image: makeImageAsset(item.imageUrl, title, base?.image),
      };
    }
  );

  // 9. Testimonials
  const testimonials: MaterializedTestimonial[] = byKind('testimonial').map(
    (item) => {
      const body = pickLocalized(lang, item.bodyEn, item.bodyFa);
      const paragraphs = body
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean);
      const author = pickLocalized(lang, item.titleEn, item.titleFa);
      return {
        id: item.id,
        author,
        role: pickLocalized(lang, item.subtitleEn, item.subtitleFa),
        relationship: pickLocalized(lang, item.extraEn, item.extraFa),
        date: pickLocalized(lang, item.metaEn, item.metaFa),
        logo: makeImageAsset(
          item.imageUrl,
          author,
          baseLocalized.testimonial.logo
        ),
        paragraphs: paragraphs.length > 0 ? paragraphs : [''],
      };
    }
  );

  const primaryTestimonial = testimonials[0] ?? baseLocalized.testimonial;

  // 10. Custom Sections
  const customSections: CustomSectionItem[] = byKind('customSection').map(
    (item) => ({
      id: item.id,
      kicker: pickLocalized(lang, item.metaEn, item.metaFa),
      title: pickLocalized(lang, item.titleEn, item.titleFa),
      subtitle: pickLocalized(lang, item.subtitleEn, item.subtitleFa),
      body: pickLocalized(lang, item.bodyEn, item.bodyFa),
      bullets: pickLocalizedList(lang, item.bulletsEn, item.bulletsFa),
      tags: item.tags,
      imageUrl: item.imageUrl,
      linkUrl: item.linkUrl,
      linkLabel: pickLocalized(lang, item.extraEn, item.extraFa),
      featured: item.featured,
    })
  );

  return {
    heroKpis,
    projects,
    experiences,
    workshops,
    education,
    skillGroups,
    certifications,
    testimonial: primaryTestimonial,
    testimonials,
    languages,
    customSections,
  };
}
