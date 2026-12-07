import React from 'react';
import { usePortfolioI18n } from '../i18n/translations';

export const ExperienceSection: React.FC = () => {
  const { t, data } = usePortfolioI18n();
  const experiences = data.experiences;

  return (
    <section
      id="experience"
      className="border-b border-slate-200/80 bg-slate-50/55 py-20 dark:border-slate-800/80 dark:bg-[#0D1321]/45"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="font-mono text-xs font-medium text-cyan-700 dark:text-[#00E5FF]">
            {t.experience.kicker}
          </p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl dark:text-white">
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
            className="absolute bottom-2 start-3 top-2 w-px bg-slate-300 sm:start-4 dark:bg-slate-800"
          />

          <ol className="space-y-8">
            {experiences.map((exp, idx) => (
              <li key={exp.id} className="relative ps-10 sm:ps-12">
                {/* Timeline node */}
                <span
                  aria-hidden="true"
                  className={`absolute start-[7px] top-6 h-2.5 w-2.5 rounded-full border-2 sm:start-[11px] ${
                    idx === 0
                      ? 'border-cyan-600 bg-cyan-500 dark:border-[#00E5FF] dark:bg-[#00E5FF]'
                      : 'border-slate-400 bg-white dark:border-slate-600 dark:bg-[#0A0E17]'
                  }`}
                />

                <div className="rounded-2xl border border-slate-200/90 bg-white p-6 transition-colors hover:border-cyan-500/50 dark:border-slate-800/90 dark:bg-[#0F1626] dark:hover:border-[#00E5FF]/40">
                  <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-baseline">
                    <div>
                      <h3 className="text-lg font-bold text-slate-950 dark:text-white">
                        {exp.company}
                      </h3>
                      <p className="mt-0.5 text-sm font-medium text-cyan-700 dark:text-[#00E5FF]">
                        {exp.role}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-xs tabular-nums text-slate-500 sm:text-end dark:text-slate-400">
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
                          className="mt-2 h-1 w-1 shrink-0 rounded-full bg-cyan-600 dark:bg-[#00E5FF]"
                        />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>

                  {/* Structured 7-Course TA Breakdown */}
                  {exp.taCourses && exp.taCourses.length > 0 && (
                    <div className="mt-5 overflow-hidden rounded-xl border border-slate-200/80 dark:border-slate-800">
                      <div className="grid grid-cols-1 divide-y divide-slate-200/80 sm:grid-cols-2 sm:divide-y-0 dark:divide-slate-800">
                        {exp.taCourses.map((course, cIdx) => (
                          <div
                            key={course.course}
                            className={`flex flex-col justify-between gap-1 bg-slate-50/70 px-4 py-3 dark:bg-[#0B101C]/80 ${
                              cIdx < exp.taCourses!.length - 1
                                ? 'sm:border-b sm:border-slate-200/80 dark:sm:border-slate-800'
                                : ''
                            } ${
                              cIdx % 2 === 0
                                ? 'sm:border-e sm:border-slate-200/80 dark:sm:border-slate-800'
                                : ''
                            }`}
                          >
                            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {course.course}
                            </p>
                            <p className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                              {course.instructor} · {course.period}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Unboxed Monospace Focus Line */}
                  <p
                    dir="ltr"
                    className="mt-4 border-t border-slate-100 pt-3 font-mono text-[11px] text-slate-500 dark:border-slate-800/80 dark:text-slate-400"
                  >
                    {exp.tags.join(' · ')}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
};
