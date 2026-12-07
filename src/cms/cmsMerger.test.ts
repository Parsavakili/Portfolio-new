import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDefaultCmsItems,
  materializePortfolioBundle,
  mergeCmsItems,
  type BasePortfolioBundle,
} from './cmsMerger.ts';
import {
  CMS_ITEM_LIMITS,
  createBlankCmsItem,
  makeBuiltInItemId,
  sanitizeCmsItemPayload,
  type CmsItemRecord,
} from './cmsTypes.ts';

const MOCK_IMG = {
  src: '/test.jpg',
  alt: 'Test',
  caption: 'Test caption',
  slotLabel: 'Slot',
  blueprint: 'pcb' as const,
};

const MOCK_EN: BasePortfolioBundle = {
  heroKpis: [{ metric: '3.5+ Years', title: 'TA at IUST', detail: '7 courses' }],
  projects: [
    {
      id: 'miniccs',
      title: 'MiniCCS CAN',
      organization: 'Personal R&D',
      category: 'Hardware & Automotive',
      tagline: 'USB-to-CAN tool',
      highlights: [{ label: 'Hardware', text: 'STM32F103' }],
      techStack: ['STM32', 'CAN'],
      images: [MOCK_IMG],
      featured: true,
    },
  ],
  experiences: [
    {
      id: 'crouse',
      role: 'Infotainment R&D',
      company: 'CROUSE',
      duration: '2025',
      location: 'Tehran',
      summaryPoints: ['Built clusters'],
      taCourses: [
        { course: 'Circuits', period: '2024', instructor: 'Dr. Test' },
      ],
      tags: ['CAN', 'STM32'],
    },
  ],
  workshops: [
    {
      id: 'altium',
      title: 'Altium Workshop',
      host: 'IUST',
      role: 'Instructor',
      format: '4.5 hours · 3 sessions',
      description: 'PCB design workshop',
      image: MOCK_IMG,
    },
  ],
  education: [
    {
      institution: 'IUST',
      degree: 'B.Sc. EE',
      timeline: '2022–2026',
      detail: 'Electronics',
    },
  ],
  skillGroups: [
    {
      id: 'embedded',
      title: 'Embedded',
      subtitle: 'Firmware',
      skills: ['C', 'STM32'],
    },
  ],
  certifications: [
    {
      id: 'can-cert',
      title: 'CAN Protocol',
      issuer: 'Namatek',
      issued: '2025',
      image: MOCK_IMG,
    },
  ],
  testimonial: {
    author: 'Behrouz Nourian',
    role: 'Manager',
    relationship: 'Direct Manager',
    date: '2025',
    logo: MOCK_IMG,
    paragraphs: ['Great engineer.'],
  },
  languages: [{ name: 'English', proficiency: 'Fluent', level: 4 }],
};

const MOCK_FA: BasePortfolioBundle = {
  ...MOCK_EN,
  projects: [
    {
      ...MOCK_EN.projects[0],
      title: 'مبدل MiniCCS',
      tagline: 'ابزار عیب‌یابی CAN',
    },
  ],
};

test('buildDefaultCmsItems creates deterministic editable records for all built-in items', () => {
  const defaults = buildDefaultCmsItems(MOCK_EN, MOCK_FA);
  assert.equal(defaults.length, 9);
  const proj = defaults.find((i) => i.id === makeBuiltInItemId('project', 'miniccs'));
  assert.ok(proj);
  assert.equal(proj.titleEn, 'MiniCCS CAN');
  assert.equal(proj.titleFa, 'مبدل MiniCCS');
  assert.equal(proj.isBuiltIn, true);
});

test('mergeCmsItems supports Edit, Tombstone Delete, Hidden Drafts, and Adding New Custom Items', () => {
  const defaults = buildDefaultCmsItems(MOCK_EN, MOCK_FA);
  const editedProjId = makeBuiltInItemId('project', 'miniccs');
  const deletedCertId = makeBuiltInItemId('certification', 'can-cert');

  const newCustomSection = createBlankCmsItem('customSection', 5);
  newCustomSection.titleEn = 'Research Publications';
  newCustomSection.titleFa = 'مقالات پژوهشی';
  newCustomSection.bodyEn = 'Published papers on automotive CAN security.';

  const hiddenDraftProject = createBlankCmsItem('project', 20);
  hiddenDraftProject.titleEn = 'Secret Draft Project';
  hiddenDraftProject.isPublic = false;

  const remoteMap: Record<string, CmsItemRecord> = {
    [editedProjId]: {
      ...defaults.find((d) => d.id === editedProjId)!,
      titleEn: 'MiniCCS CAN Pro v2',
    },
    [deletedCertId]: {
      ...defaults.find((d) => d.id === deletedCertId)!,
      deleted: true,
    },
    [newCustomSection.id]: newCustomSection,
    [hiddenDraftProject.id]: hiddenDraftProject,
  };

  const publicMerged = mergeCmsItems(defaults, remoteMap, false);
  const adminMerged = mergeCmsItems(defaults, remoteMap, true);

  // Deleted cert is gone for both
  assert.equal(publicMerged.some((i) => i.id === deletedCertId), false);
  assert.equal(adminMerged.some((i) => i.id === deletedCertId), false);

  // Hidden draft is excluded from public but visible to admin
  assert.equal(publicMerged.some((i) => i.id === hiddenDraftProject.id), false);
  assert.equal(adminMerged.some((i) => i.id === hiddenDraftProject.id), true);

  // Materialize English & Persian bundles
  const matEn = materializePortfolioBundle('en', MOCK_EN, publicMerged);
  assert.equal(matEn.projects[0].title, 'MiniCCS CAN Pro v2');
  assert.equal(matEn.experiences[0].taCourses?.length, 1);
  assert.equal(matEn.experiences[0].taCourses?.[0].course, 'Circuits');
  assert.equal(matEn.workshops[0].format, '4.5 hours · 3 sessions');
  assert.equal(matEn.heroKpis[0].metric, '3.5+ Years');
  assert.equal(matEn.certifications.length, 0);
  assert.equal(matEn.customSections.length, 1);
  assert.equal(matEn.customSections[0].title, 'Research Publications');

  const matFa = materializePortfolioBundle('fa', MOCK_FA, publicMerged);
  assert.equal(matFa.customSections[0].title, 'مقالات پژوهشی');
});

test('sanitizeCmsItemPayload strictly enforces blueprint bounds and list caps', () => {
  const dirty = sanitizeCmsItemPayload({
    kind: 'project',
    titleEn: 'A'.repeat(500),
    sortOrder: 999999,
    tags: Array.from({ length: 40 }, (_, i) => `tag-${i}`),
    bulletsEn: ['  valid bullet  ', ''],
  });

  assert.equal(dirty.titleEn.length, CMS_ITEM_LIMITS.titleMax);
  assert.equal(dirty.sortOrder, CMS_ITEM_LIMITS.sortOrderMax);
  assert.equal(dirty.tags.length, CMS_ITEM_LIMITS.tagsMax);
  assert.deepEqual(dirty.bulletsEn, ['valid bullet']);
});
