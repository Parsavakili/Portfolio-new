import React from 'react';
import { usePortfolioI18n } from '../i18n/translations';

export const EducationSkillsSection: React.FC = () => {
  const { t, data } = usePortfolioI18n();

  return (
    <section
      id="skills"
      className="border-b border-slate-200/80 bg-slate-50/55 py-20 dark:border-slate-800/80 dark:bg-[#0D1321]/45"
    >
      <div className="mx-auto max-w-6xl space-y-16 px-4 sm:px-6 lg:px-8">
        {/* Technical Skills */}
        <div>
          <div className="max-w-2xl">
            <p className="font-mono text-xs font-medium text-cyan-700 dark:text-[#00E5FF]">
              {t.skillsEdu.skillsKicker}
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl dark:text-white">
              {t.skillsEdu.skillsTitle}
            </h2>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
            {data.skillGroups.map((group) => (
              <div
                key={group.id}
                className="flex flex-col rounded-2xl border border-slate-200/90 bg-white p-6 dark:border-slate-800/90 dark:bg-[#0F1626]"
              >
                <h3 className="text-base font-bold text-slate-950 dark:text-white">
                  {group.title}
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {group.subtitle}
                </p>

                <ul
                  dir="ltr"
                  className="mt-5 divide-y divide-slate-100 border-t border-slate-100 pt-2 dark:divide-slate-800/70 dark:border-slate-800/80"
                >
                  {group.skills.map((skill, idx) => (
                    <li
                      key={skill}
                      className="flex items-baseline justify-between gap-3 py-2 font-mono text-xs text-slate-800 transition-colors hover:text-cyan-700 dark:text-slate-200 dark:hover:text-[#00E5FF]"
                    >
                      <span>{skill}</span>
                      <span
                        aria-hidden="true"
                        className="text-[10px] tabular-nums text-slate-400 dark:text-slate-600"
                      >
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        {/* Education & Languages Split */}
        <div className="grid grid-cols-1 gap-10 border-t border-slate-200/80 pt-14 lg:grid-cols-12 dark:border-slate-800/80">
          {/* Education */}
          <div className="lg:col-span-7">
            <p className="font-mono text-xs font-medium text-cyan-700 dark:text-[#00E5FF]">
              {t.skillsEdu.eduKicker}
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl dark:text-white">
              {t.skillsEdu.eduTitle}
            </h2>

            <div className="mt-6 space-y-4">
              {data.education.map((edu) => (
                <div
                  key={edu.institution}
                  className="rounded-2xl border border-slate-200/90 bg-white p-6 dark:border-slate-800/90 dark:bg-[#0F1626]"
                >
                  <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-baseline">
                    <h3 className="text-base font-bold text-slate-950 dark:text-white">
                      {edu.institution}
                    </h3>
                    <span className="shrink-0 font-mono text-xs font-medium tabular-nums text-emerald-700 dark:text-[#10B981]">
                      {edu.timeline}
                    </span>
                  </div>
                  {edu.subInstitution && (
                    <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                      {edu.subInstitution}
                    </p>
                  )}
                  <p className="mt-2 text-sm font-medium text-cyan-700 dark:text-[#00E5FF]">
                    {edu.degree}
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {edu.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Languages */}
          <div className="lg:col-span-5">
            <p className="font-mono text-xs font-medium text-emerald-700 dark:text-[#10B981]">
              {t.skillsEdu.langKicker}
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl dark:text-white">
              {t.skillsEdu.langTitle}
            </h2>

            <div className="mt-6 rounded-2xl border border-slate-200/90 bg-white p-6 dark:border-slate-800/90 dark:bg-[#0F1626]">
              <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {data.languages.map((lang) => (
                  <li
                    key={lang.name}
                    className="flex items-center justify-between gap-4 py-3.5 first:pt-0 last:pb-0"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-950 dark:text-white">
                        {lang.name}
                      </p>
                      <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                        {lang.proficiency}
                      </p>
                    </div>
                    <div
                      aria-label={`${lang.name}: ${lang.proficiency}`}
                      className="flex shrink-0 items-center gap-1"
                    >
                      {[1, 2, 3, 4, 5].map((step) => (
                        <span
                          key={step}
                          className={`h-1.5 w-4 rounded-xs ${
                            step <= lang.level
                              ? 'bg-cyan-600 dark:bg-[#00E5FF]'
                              : 'bg-slate-200 dark:bg-slate-800'
                          }`}
                        />
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
