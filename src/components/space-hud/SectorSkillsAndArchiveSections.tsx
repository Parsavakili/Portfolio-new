import React, { Suspense } from 'react';
import {
  Award,
  BookOpen,
  ExternalLink,
  GraduationCap,
  MessageSquarePlus,
  Quote,
} from 'lucide-react';
import { lazyWithRetry } from '../../utils/lazyWithRetry';
import { sanitizeSafeHref } from '../../utils/safeUrl';
import { LiquidSliderIndicator } from '../LiquidSliderIndicator';
import { PortfolioImage } from '../PortfolioImage';
import type { SpaceHudController } from './useSpaceHudController';

const LazySubspaceUplinkForm = lazyWithRetry(() =>
  import('../SubspaceUplinkForm').then((m) => ({
    default: m.SubspaceUplinkForm,
  }))
);

interface SectorSectionProps {
  controller: SpaceHudController;
}

export const SectorSkillsSection: React.FC<SectorSectionProps> = ({
  controller,
}) => {
  const {
    t,
    skillGroups,
    education,
    languages,
    inspectedSkillGroupId,
    inspectedSkillIndex,
    inspectedEducationIndex,
    inspectedLanguageIndex,
    inspectedAcademicPlanet,
  } = controller;

  return (
    <div className="space-y-3.5">
      {skillGroups.map((sg, groupIdx) => {
        const isGroupActive = inspectedSkillGroupId === sg.id;
        const accentStyles = [
          {
            border: 'border-cyan-500',
            dot: 'bg-cyan-500',
            text: 'text-cyan-500',
            tagActive: 'border-cyan-500 bg-cyan-500/20 text-white',
          },
          {
            border: 'border-[#10b981]',
            dot: 'bg-[#10b981]',
            text: 'text-[#10b981]',
            tagActive: 'border-[#10b981] bg-[#10b981]/20 text-white',
          },
          {
            border: 'border-[#f59e0b]',
            dot: 'bg-[#f59e0b]',
            text: 'text-[#f59e0b]',
            tagActive: 'border-[#f59e0b] bg-[#f59e0b]/20 text-white',
          },
        ][groupIdx] ?? {
          border: 'border-cyan-500',
          dot: 'bg-cyan-500',
          text: 'text-cyan-500',
          tagActive: 'border-cyan-500 bg-cyan-500/20 text-white',
        };

        return (
          <div
            key={sg.id}
            className={`lg-tile p-3.5 ${isGroupActive ? 'lg-tile--active' : ''}`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={`h-2.5 w-2.5 shrink-0 rounded-full ${accentStyles.dot}`}
                />
                <h3 className="typo-card text-xs font-bold text-white">{sg.title}</h3>
              </div>
              <span className={`typo-hud font-mono text-[10px] ${accentStyles.text}`}>
                {t.hud.moonsLabel(sg.skills.length)}
              </span>
            </div>
            <p className="typo-spec mt-0.5 font-mono text-[10px] text-slate-300/80">
              {sg.subtitle}
            </p>
            <div dir="ltr" className="mt-2.5 flex flex-wrap gap-1.5">
              {sg.skills.map((skill, sIdx) => {
                const isMoonActive =
                  isGroupActive && inspectedSkillIndex === sIdx;
                return (
                  <span
                    key={skill}
                    className={`lg-chip typo-spec px-2.5 py-0.5 font-mono text-[10px] ${
                      isMoonActive ? 'lg-chip--active' : ''
                    }`}
                  >
                    {skill}
                  </span>
                );
              })}
            </div>
          </div>
        );
      })}

      <div
        className={`lg-tile p-3.5 ${
          inspectedAcademicPlanet ? 'lg-tile--active' : ''
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <p className="typo-hud inline-flex items-center gap-1.5 font-mono text-[10px] tracking-wider text-[#f59e0b]">
            <GraduationCap className="h-3.5 w-3.5" />
            {t.hud.educationHeader(education.length)}
          </p>
          <span className="h-2.5 w-2.5 rounded-full bg-[#a78bfa]" />
        </div>
        <div className="mt-2 space-y-2.5">
          {education.map((edu, eIdx) => {
            const isEduActive = inspectedEducationIndex === eIdx;
            return (
              <div
                key={edu.institution}
                className={`border-s-2 ps-2.5 transition-colors ${
                  isEduActive
                    ? 'rounded-e-lg border-[#f59e0b] bg-[#f59e0b]/12 py-1 pe-2'
                    : 'border-cyan-400/45'
                }`}
              >
                <p className="typo-card text-xs font-semibold text-white">
                  {edu.institution}
                </p>
                {edu.subInstitution && (
                  <p className="text-[11px] text-slate-200/90">
                    {edu.subInstitution}
                  </p>
                )}
                <p className="font-mono text-[10px] text-cyan-300">
                  {edu.degree} · {edu.timeline}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-300/80">
                  {edu.detail}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      <div
        className={`lg-tile p-3.5 ${
          inspectedAcademicPlanet ? 'lg-tile--active' : ''
        }`}
      >
        <p className="typo-hud font-mono text-[10px] tracking-wider text-[#10b981]">
          {t.hud.languagesHeader(languages.length)}
        </p>
        <div className="mt-2 space-y-1.5">
          {languages.map((lang, lIdx) => {
            const isLangActive = inspectedLanguageIndex === lIdx;
            return (
              <div
                key={lang.name}
                className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-xs transition-colors ${
                  isLangActive ? 'bg-cyan-500/18 ring-1 ring-cyan-400/50' : ''
                }`}
              >
                <div>
                  <span className="typo-ui font-medium text-white">
                    {lang.name}
                  </span>
                  <span className="ms-2 font-mono text-[10px] text-slate-300/80">
                    {lang.proficiency}
                  </span>
                </div>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((lvl) => (
                    <span
                      key={lvl}
                      className={`h-1.5 w-3 rounded-full ${
                        lvl <= lang.level ? 'bg-cyan-400' : 'bg-white/15'
                      }`}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export const SectorArchiveSection: React.FC<SectorSectionProps> = ({
  controller,
}) => {
  const {
    isRtl,
    t,
    siteSettings,
    availableArchiveTabs,
    archiveTabsRef,
    archiveTab,
    setArchiveTab,
    setGuestbookOpen,
    certifications,
    workshops,
    testimonial,
    testimonials,
    onOpenLightbox,
  } = controller;

  return (
    <div className="space-y-3">
      {availableArchiveTabs.length > 1 && (
        <div
          ref={archiveTabsRef}
          className={`lg-has-slider grid gap-1.5 rounded-2xl bg-white/[0.04] p-1 ${
            availableArchiveTabs.length === 3 ? 'grid-cols-3' : 'grid-cols-2'
          }`}
        >
          <LiquidSliderIndicator
            containerRef={archiveTabsRef}
            activeKey={`${archiveTab}-${isRtl ? 'rtl' : 'ltr'}`}
            axis="both"
            variant="dark"
          />
          {siteSettings.showCertifications && (
            <button
              type="button"
              data-liquid-active={archiveTab === 'certs' ? 'true' : undefined}
              onClick={() => setArchiveTab('certs')}
              className={`lg-item inline-flex items-center justify-center gap-1 py-1.5 text-[11px] font-medium ${
                archiveTab === 'certs'
                  ? 'lg-item--slid-active font-semibold'
                  : ''
              }`}
            >
              <Award className="h-3.5 w-3.5 text-cyan-300" />
              {t.hud.certsTab(certifications.length)}
            </button>
          )}
          {siteSettings.showWorkshops && (
            <button
              type="button"
              data-liquid-active={
                archiveTab === 'workshops' ? 'true' : undefined
              }
              onClick={() => setArchiveTab('workshops')}
              className={`lg-item inline-flex items-center justify-center gap-1 py-1.5 text-[11px] font-medium ${
                archiveTab === 'workshops'
                  ? 'lg-item--slid-active font-semibold text-emerald-200'
                  : ''
              }`}
            >
              <BookOpen className="h-3.5 w-3.5 text-[#10b981]" />
              {t.hud.workshopsTab}
            </button>
          )}
          {siteSettings.showTestimonials && (
            <button
              type="button"
              data-liquid-active={
                archiveTab === 'testimonial' ? 'true' : undefined
              }
              onClick={() => setArchiveTab('testimonial')}
              className={`lg-item inline-flex items-center justify-center gap-1 py-1.5 text-[11px] font-medium ${
                archiveTab === 'testimonial'
                  ? 'lg-item--slid-active font-semibold text-amber-200'
                  : ''
              }`}
            >
              <Quote className="h-3.5 w-3.5 text-[#f59e0b]" />
              {t.hud.reviewTab}
            </button>
          )}
          {siteSettings.showGuestbook && (
            <button
              type="button"
              onClick={() => setGuestbookOpen(true)}
              className="lg-item inline-flex items-center justify-center gap-1 py-1.5 text-[11px] font-medium"
            >
              <MessageSquarePlus className="h-3.5 w-3.5 text-cyan-300" />
              {isRtl ? 'دفتر مهمان' : 'Guestbook'}
            </button>
          )}
        </div>
      )}

      {siteSettings.showCertifications && archiveTab === 'certs' && (
        <div className="space-y-2.5">
          {certifications.map((cert) => (
            <div key={cert.id} className="lg-tile p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="typo-card text-xs font-semibold text-white">
                    {cert.title}
                  </h3>
                  <p className="mt-0.5 font-mono text-[10px] text-cyan-300">
                    {cert.issuer} · {cert.issued}
                  </p>
                  {cert.instructor && (
                    <p className="mt-0.5 flex flex-wrap items-baseline gap-1 font-mono text-[10px] text-slate-300/80">
                      <span>{t.hud.instructorLabel}</span>
                      <span
                        className={`typo-handwritten text-slate-100 ${
                          isRtl ? 'text-xs' : 'text-sm'
                        }`}
                      >
                        {cert.instructor}
                      </span>
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onOpenLightbox([cert.image], 0)}
                  className="lg-btn shrink-0 px-2.5 py-1 text-[11px]"
                >
                  {t.hud.viewBtn}
                </button>
              </div>
              {sanitizeSafeHref(cert.verifyUrl) && (
                <a
                  href={sanitizeSafeHref(cert.verifyUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-flex items-center gap-1 font-mono text-[10px] text-[#10b981] hover:underline"
                >
                  {t.hud.verifyCredential}{' '}
                  <span dir="ltr">{cert.credentialId}</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          ))}
        </div>
      )}

      {siteSettings.showWorkshops && archiveTab === 'workshops' && (
        <div className="space-y-3">
          {workshops.map((ws) => (
            <div key={ws.id} className="lg-tile p-3.5">
              <div className="overflow-hidden rounded-xl border border-white/15">
                <PortfolioImage
                  asset={ws.image}
                  aspectClass="aspect-[16/9]"
                  compact
                  onOpenLightbox={() => onOpenLightbox([ws.image], 0)}
                />
              </div>
              <h3 className="typo-card mt-2.5 text-sm font-bold text-white">
                {ws.title}
              </h3>
              <p className="mt-0.5 font-mono text-[10px] text-[#10b981]">
                {ws.role} · {ws.host}
              </p>
              <p className="mt-0.5 font-mono text-[10px] text-slate-300/80">
                {ws.format}
              </p>
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-200/90">
                {ws.description}
              </p>
            </div>
          ))}
        </div>
      )}

      {siteSettings.showTestimonials && archiveTab === 'testimonial' && (
        <div className="space-y-3">
          {(testimonials && testimonials.length > 0
            ? testimonials
            : [{ id: 'primary', ...testimonial }]
          ).map((rev) => (
            <div
              key={rev.id}
              className="lg-tile p-3.5 ring-1 ring-[#f59e0b]/35"
            >
              <div className="flex items-center gap-3 border-b border-white/12 pb-3">
                <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-white/20">
                  <PortfolioImage
                    asset={rev.logo}
                    aspectClass="aspect-square"
                    compact
                    showSlotHint={false}
                    onOpenLightbox={() => onOpenLightbox([rev.logo], 0)}
                  />
                </div>
                <div className="min-w-0">
                  <p
                    className={`typo-calligraphy text-white ${
                      isRtl ? 'text-lg' : 'text-xl'
                    }`}
                  >
                    {rev.author}
                  </p>
                  <p className="text-[11px] font-medium text-[#f59e0b]">
                    {rev.role}
                  </p>
                  <p className="text-[10px] tabular-nums text-slate-300/80">
                    {rev.relationship}
                    {rev.relationship && rev.date ? ' · ' : ''}
                    {rev.date}
                  </p>
                </div>
              </div>

              <div className="typo-editorial mt-3 space-y-2.5 text-xs leading-relaxed text-slate-200">
                {rev.paragraphs.map((para, idx) => (
                  <p key={idx}>{para}</p>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const SectorContactSection: React.FC = () => (
  <Suspense fallback={null}>
    <LazySubspaceUplinkForm />
  </Suspense>
);
