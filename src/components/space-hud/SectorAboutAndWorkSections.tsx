import React from 'react';
import {
  BookOpen,
  Brain,
  Download,
  ExternalLink,
  Instagram,
  Linkedin,
  MapPin,
  Send,
  ShoppingBag,
} from 'lucide-react';
import type { ProjectCategory } from '../../data/portfolio';
import { LiquidSliderIndicator } from '../LiquidSliderIndicator';
import { PortfolioImage } from '../PortfolioImage';
import { sanitizeSafeHref } from '../../utils/safeUrl';
import type { SpaceHudController } from './useSpaceHudController';

interface SectorSectionProps {
  controller: SpaceHudController;
}

export const SectorAboutSection: React.FC<SectorSectionProps> = ({
  controller,
}) => {
  const {
    isRtl,
    t,
    announcement,
    profile,
    heroKpis,
    siteSettings,
    customSections,
    onOpenLightbox,
    goToSector,
    openStoreView,
    openBlogView,
    setAiChatOpen,
  } = controller;

  return (
    <>
      {announcement && (
        <div className="lg-tile border border-[#10b981]/35 bg-[#10b981]/12 px-3 py-2 text-xs font-medium text-emerald-200">
          {announcement}
        </div>
      )}

      <div className="flex items-start gap-3.5">
        <div className="w-20 shrink-0 overflow-hidden rounded-2xl border border-white/20 shadow-lg shadow-black/30">
          <PortfolioImage
            asset={profile.profileImage}
            aspectClass="aspect-[4/5]"
            compact
            priority
            showSlotHint={false}
            onOpenLightbox={() => onOpenLightbox([profile.profileImage], 0)}
          />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="typo-display text-xl font-bold text-white">
            {profile.name}
          </h2>
          <p className="typo-ui mt-1 text-xs font-medium leading-relaxed text-cyan-400">
            {profile.headline}
          </p>
          <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-slate-400">
            <MapPin className="h-3 w-3 shrink-0 text-[#10b981]" />
            <span>{profile.location}</span>
            <span>·</span>
            <span dir="ltr" className="typo-spec font-mono text-[10px]">
              {profile.websiteDisplay}
            </span>
          </p>
        </div>
      </div>

      <p className="typo-editorial text-xs leading-relaxed text-slate-300">{profile.bio}</p>

      {siteSettings.showHeroSignature && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-s-2 border-cyan-400/50 ps-3">
          <span
            className={`typo-calligraphy text-cyan-100 ${
              isRtl ? 'text-base' : 'text-xl'
            }`}
          >
            {profile.name}
          </span>
          <span
            className={`typo-handwritten text-emerald-300/90 ${
              isRtl ? 'text-xs' : 'text-base'
            }`}
          >
            {(isRtl
              ? siteSettings.heroTaglineFa
              : siteSettings.heroTaglineEn
            ).trim() ||
              (isRtl
                ? 'دقت در طراحی، پایداری در اجرا'
                : 'Precision in design, reliability in hardware')}
          </span>
        </div>
      )}

      {/* 3 Key Highlights */}
      {siteSettings.showHeroKpis && (
        <div className="space-y-2">
          {heroKpis.map((kpi) => (
            <div key={kpi.title} className="lg-tile px-3.5 py-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="typo-telemetry text-sm font-bold tabular-nums text-cyan-300">
                  {kpi.metric}
                </span>
                <span className="typo-heading text-xs font-semibold text-white">
                  {kpi.title}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-slate-300/85">
                {kpi.detail}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Quick Actions */}
      <div className="typo-hud grid grid-cols-2 gap-2 pt-1">
        {siteSettings.showProjects && (
          <button
            type="button"
            onClick={() => goToSector(2)}
            className="lg-btn--prominent px-3 py-2 text-xs font-semibold"
          >
            {t.hud.viewProjects}
          </button>
        )}
        {siteSettings.showContact && (
          <button
            type="button"
            onClick={() => goToSector(5)}
            className="lg-btn lg-btn--accent px-3 py-2 text-xs font-semibold"
          >
            {t.hud.contactMe}
          </button>
        )}
        {siteSettings.showShop && (
          <button
            type="button"
            onClick={openStoreView}
            className="lg-btn inline-flex items-center justify-center gap-1.5 border-emerald-400/35 px-3 py-2 text-xs font-semibold text-emerald-200 hover:border-emerald-300/60"
          >
            <ShoppingBag className="h-3.5 w-3.5 text-emerald-400" />
            {isRtl ? 'فروشگاه' : 'Store'}
          </button>
        )}
        <button
          type="button"
          onClick={openBlogView}
          className="lg-btn inline-flex items-center justify-center gap-1.5 border-violet-400/35 px-3 py-2 text-xs font-semibold text-violet-200 hover:border-violet-300/60"
        >
          <BookOpen className="h-3.5 w-3.5 text-violet-400" />
          {isRtl ? 'وبلاگ و گپ‌وگفت' : 'Blog & Stories'}
        </button>
        {siteSettings.aiEnabled && (
          <button
            type="button"
            onClick={() => setAiChatOpen(true)}
            data-testid="hud-sector0-open-ai"
            className="lg-btn inline-flex items-center justify-center gap-2 border-emerald-400/35 px-3 py-2 text-xs font-semibold text-emerald-100 hover:border-emerald-300/60"
          >
            <Brain
              className="h-3.5 w-3.5 shrink-0 text-emerald-300"
              aria-hidden="true"
            />
            {isRtl ? 'ماگما AI' : 'Magma AI'}
          </button>
        )}
        <a
          href={profile.linkedin}
          target="_blank"
          rel="noopener noreferrer"
          className="lg-btn inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium"
        >
          <Linkedin className="h-3.5 w-3.5 text-cyan-300" />
          {t.contact.linkedin}
        </a>
        <a
          href={profile.cvUrl}
          download={profile.cvFilename}
          className="lg-btn inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium"
        >
          <Download className="h-3.5 w-3.5 text-[#10b981]" />
          {t.hud.downloadCv}
        </a>
        <a
          href={profile.telegram}
          target="_blank"
          rel="noopener noreferrer"
          className="lg-btn inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium hover:text-sky-200"
        >
          <Send className="h-3.5 w-3.5 text-sky-400" />
          {t.contact.telegram}
        </a>
        <a
          href={profile.instagram}
          target="_blank"
          rel="noopener noreferrer"
          className="lg-btn inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium hover:text-amber-200"
        >
          <Instagram className="h-3.5 w-3.5 text-amber-400" />
          {t.contact.instagram}
        </a>
      </div>

      {/* Admin-authored Custom Sections inside About */}
      {siteSettings.showCustomSections &&
        customSections &&
        customSections.length > 0 && (
          <div className="space-y-2.5 border-t border-white/12 pt-3">
            {customSections.map((sec) => (
              <div key={sec.id} className="lg-tile p-3.5">
                {sec.kicker && (
                  <p className="font-mono text-[10px] text-[#10b981]">
                    {sec.kicker}
                  </p>
                )}
                {sec.title && (
                  <h3 className="typo-card mt-0.5 text-xs font-bold text-white">
                    {sec.title}
                  </h3>
                )}
                {sec.subtitle && (
                  <p className="mt-0.5 text-[11px] text-cyan-500">
                    {sec.subtitle}
                  </p>
                )}
                {sec.body && (
                  <p className="mt-1.5 whitespace-pre-line text-[11px] leading-relaxed text-slate-300">
                    {sec.body}
                  </p>
                )}
                {sec.bullets.length > 0 && (
                  <ul className="mt-1.5 space-y-1 text-[11px] text-slate-300">
                    {sec.bullets.map((b, i) => (
                      <li key={i}>• {b}</li>
                    ))}
                  </ul>
                )}
                {sec.tags.length > 0 && (
                  <p
                    dir="ltr"
                    className="mt-2 font-mono text-[10px] text-slate-400"
                  >
                    {sec.tags.join(' · ')}
                  </p>
                )}
                {sanitizeSafeHref(sec.linkUrl) && (
                  <a
                    href={sanitizeSafeHref(sec.linkUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-flex items-center gap-1 font-mono text-[10px] text-cyan-500 hover:underline"
                  >
                    {sec.linkLabel || (isRtl ? 'مشاهده' : 'Open')}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
    </>
  );
};

export const SectorExperienceSection: React.FC<SectorSectionProps> = ({
  controller,
}) => {
  const {
    isRtl,
    t,
    experiences,
    inspectedExperienceId,
    projects,
    onSelectProject,
  } = controller;

  return (
    <div className="space-y-3">
      {experiences.map((exp) => {
        const isHighlighted = inspectedExperienceId === exp.id;
        return (
          <div
            key={exp.id}
            className={`lg-tile p-3.5 ${isHighlighted ? 'lg-tile--active' : ''}`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="typo-card text-sm font-bold text-white">{exp.role}</h3>
                <p className="typo-ui text-[11px] font-medium text-cyan-300">
                  {exp.company}
                </p>
              </div>
              <span className="typo-hud shrink-0 font-mono text-[10px] text-slate-300/80">
                {exp.duration}
              </span>
            </div>

            <ul className="mt-2 space-y-1 text-[11px] leading-relaxed text-slate-200/90">
              {exp.summaryPoints.map((pt, i) => (
                <li key={i}>• {pt}</li>
              ))}
            </ul>

            {exp.taCourses && exp.taCourses.length > 0 && (
              <div className="mt-2.5 border-t border-white/12 pt-2">
                <p className="typo-hud font-mono text-[10px] tracking-wider text-[#f59e0b]">
                  {t.hud.taCoursesHeader(exp.taCourses.length)}
                </p>
                <div className="mt-1.5 divide-y divide-white/10">
                  {exp.taCourses.map((c) => (
                    <div
                      key={`${c.course}-${c.period}`}
                      className="flex flex-wrap items-baseline justify-between gap-x-2 py-1.5 text-[11px] first:pt-0 last:pb-0"
                    >
                      <span className="font-medium text-slate-100">
                        {c.course}
                      </span>
                      <span className="font-mono text-[10px] tabular-nums text-slate-400">
                        {c.instructor} · {c.period}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <p dir="ltr" className="font-mono text-[10px] text-slate-400">
                {exp.tags.join(' · ')}
              </p>
              {(exp.id === 'crouse-rd' ||
                exp.tags.some((tag) => /miniccs/i.test(tag)) ||
                exp.summaryPoints.some((pt) => /miniccs/i.test(pt))) &&
                (() => {
                  const miniProject = projects.find(
                    (p) => p.id === 'miniccs' || /miniccs/i.test(p.title)
                  );
                  if (!miniProject) return null;
                  return (
                    <button
                      type="button"
                      onClick={() => onSelectProject(miniProject)}
                      className="typo-hud inline-flex items-center gap-1 rounded-full border border-cyan-400/45 bg-cyan-500/15 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-cyan-300 transition-colors hover:bg-cyan-500/25"
                    >
                      <span>{isRtl ? 'مدل 3D MiniCCS' : 'MiniCCS 3D'}</span>
                    </button>
                  );
                })()}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export const SectorProjectsSection: React.FC<SectorSectionProps> = ({
  controller,
}) => {
  const {
    isRtl,
    t,
    hudProjectsFilterRef,
    projectCategory,
    setProjectCategory,
    projectCategories,
    getProjectCategoryLabel,
    filteredProjects,
    onSelectProject,
  } = controller;

  return (
    <div className="space-y-3">
      <div
        ref={hudProjectsFilterRef}
        className="lg-has-slider flex flex-wrap gap-1.5 rounded-2xl bg-white/[0.04] p-1"
      >
        <LiquidSliderIndicator
          containerRef={hudProjectsFilterRef}
          activeKey={`${projectCategory}-${isRtl ? 'rtl' : 'ltr'}`}
          axis="both"
          variant="dark"
        />
        {(
          [
            'All',
            ...projectCategories.map(
              (c) => c.name as Exclude<ProjectCategory, 'All'>
            ),
          ] as ProjectCategory[]
        ).map((cat) => {
          const isSelected = projectCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              data-liquid-active={isSelected ? 'true' : undefined}
              onClick={() => setProjectCategory(cat)}
              className={`lg-item px-3 py-1 text-[11px] font-medium ${
                isSelected ? 'lg-item--slid-active font-semibold' : ''
              }`}
            >
              {getProjectCategoryLabel(cat)}
            </button>
          );
        })}
      </div>

      <div className="space-y-2.5">
        {filteredProjects.map((project) => {
          const isMiniCcs =
            project.id === 'miniccs' || /miniccs/i.test(project.title);
          return (
            <button
              key={project.id}
              type="button"
              onClick={() => onSelectProject(project)}
              className="lg-tile lg-tile--interactive group block w-full p-3.5 text-start"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="font-mono text-[10px] text-cyan-500">
                  {getProjectCategoryLabel(project.category)} ·{' '}
                  {project.organization}
                </p>
                <span className="shrink-0 font-mono text-[10px] text-[#f59e0b] opacity-85 group-hover:opacity-100">
                  {isMiniCcs
                    ? isRtl
                      ? 'مدل 3D تعاملی ↗'
                      : 'Interactive 3D ↗'
                    : t.hud.openCard}
                </span>
              </div>
              <h3 className="typo-card mt-1 text-xs font-bold text-white">
                {project.title}
              </h3>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                {project.tagline}
              </p>
              <p
                dir="ltr"
                className="mt-2 font-mono text-[10px] text-slate-400"
              >
                {project.techStack.join(' · ')}
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );
};
