import React from 'react';
import { Box } from 'lucide-react';
import type { ProjectItem } from '../data/portfolio';
import { usePortfolioI18n } from '../i18n/translations';
import { isMiniCcsExperience, isMiniCcsProject } from '../utils/miniccsDetection';

interface ExperienceSectionProps {
  onSelectProject?: (project: ProjectItem) => void;
}

export const ExperienceSection: React.FC<ExperienceSectionProps> = ({
  onSelectProject,
}) => {
  const { language, t, data } = usePortfolioI18n();
  const isFa = language === 'fa';
  const experiences = data.experiences;
  const miniCcsProject = data.projects.find((p) => isMiniCcsProject(p));

  return (
    <section
      id="experience"
      className="border-b border-slate-200/70 py-20 dark:border-slate-800/70"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="typo-ui text-xs font-semibold uppercase tracking-[0.08em] text-cyan-700 dark:text-cyan-400">
            {t.experience.kicker}
          </p>
          <h2 className="typo-heading mt-2 text-3xl font-bold text-slate-950 sm:text-4xl dark:text-white">
            {t.experience.title}
          </h2>
          <p className="mt-3 text-base text-slate-600 dark:text-slate-400">
            {t.experience.subtitle}
          </p>
        </div>

        {/* Clean Vertical Timeline */}
        <div className="relative mt-12">
          {/* Vertical hairline rail */}
          <div
            aria-hidden="true"
            className="absolute bottom-2 start-3 top-2 w-px bg-slate-300/80 sm:start-4 dark:bg-white/14"
          />

          <ol className="space-y-8">
            {experiences.map((exp, idx) => (
              <li key={exp.id} className="relative ps-10 sm:ps-12">
                {/* Timeline diamond node */}
                <span
                  aria-hidden="true"
                  className={`absolute start-[7px] top-6 h-2.5 w-2.5 rotate-45 border-2 sm:start-[11px] ${
                    idx === 0
                      ? 'border-cyan-600 bg-cyan-500 shadow-[0_0_8px_rgb(var(--accent-rgb)/0.6)] dark:border-cyan-400 dark:bg-cyan-400'
                      : 'border-slate-400 bg-white dark:border-slate-500 dark:bg-[#0A0E17]'
                  }`}
                />

                <div className="lg-card-2d lg-card-2d--interactive rounded-2xl p-6">
                  <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-baseline">
                    <div>
                      <h3 className="typo-card text-lg font-bold text-slate-950 dark:text-white">
                        {exp.company}
                      </h3>
                      <p className="mt-0.5 text-sm font-medium text-cyan-700 dark:text-cyan-400">
                        {exp.role}
                      </p>
                    </div>

                    <div className="typo-spec flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs tabular-nums text-slate-500 sm:text-end dark:text-slate-400">
                      <span>{exp.duration}</span>
                      <span aria-hidden="true">·</span>
                      <span>{exp.location}</span>
                    </div>
                  </div>

                  <ul className="mt-4 space-y-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {exp.summaryPoints.map((point, pIdx) => (
                      <li key={pIdx} className="flex items-start gap-2.5">
                        <span
                          aria-hidden="true"
                          className="mt-2 h-1 w-1 shrink-0 rounded-full bg-cyan-600 dark:bg-cyan-400"
                        />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>

                  {/* Structured 7-Course TA Breakdown (hairline dividers, zero card-in-card nesting) */}
                  {exp.taCourses && exp.taCourses.length > 0 && (
                    <div className="mt-5 border-t border-slate-200/70 pt-4 dark:border-white/10">
                      <div className="grid grid-cols-1 gap-x-6 divide-y divide-slate-200/60 sm:grid-cols-2 sm:divide-y-0 dark:divide-white/10">
                        {exp.taCourses.map((course) => (
                          <div
                            key={course.course}
                            className="flex flex-col justify-between gap-0.5 border-b border-slate-200/60 py-2.5 last:border-b-0 sm:border-b dark:border-white/10"
                          >
                            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {course.course}
                            </p>
                            <p className="typo-spec text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                              {course.instructor} · {course.period}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Unboxed Monospace Focus Line + MiniCCS 3D Quick Launch */}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/60 pt-3 dark:border-white/10">
                    <p
                      dir="ltr"
                      className="typo-spec text-[11px] text-slate-500 dark:text-slate-400"
                    >
                      {exp.tags.join(' · ')}
                    </p>
                    {onSelectProject && miniCcsProject && isMiniCcsExperience(exp) && (
                      <button
                        type="button"
                        onClick={() => onSelectProject(miniCcsProject)}
                        className="typo-hud inline-flex min-h-[30px] items-center gap-1.5 rounded-full border border-cyan-500/45 bg-cyan-500/12 px-3 py-1 text-[11px] font-semibold text-cyan-700 transition-colors hover:bg-cyan-500/20 dark:border-cyan-400/45 dark:text-cyan-300"
                      >
                        <Box className="h-3.5 w-3.5 shrink-0" />
                        <span>{isFa ? 'نمای سه‌بعدی MiniCCS' : 'MiniCCS 3D View'}</span>
                      </button>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
};
