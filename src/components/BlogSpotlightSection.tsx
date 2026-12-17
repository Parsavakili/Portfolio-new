import React, { useEffect } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Headphones,
  MessageCircle,
  Newspaper,
  Sparkles,
} from 'lucide-react';
import { usePortfolioI18n } from '../i18n/translations';
import { useBlogStore } from '../store/useBlogStore';
import { useSpaceStore } from '../store/useSpaceStore';
import { sanitizeSafeImageSrc } from '../utils/safeUrl';

/**
 * Lightweight 2D Classic Portfolio spotlight for the Blog, Cloud Media &
 * Moderated Community Discussions hub so visitors on Classic view can jump
 * directly to recent articles, music/media posts, or the full blog feed.
 */
export const BlogSpotlightSection: React.FC = () => {
  const { isRtl } = usePortfolioI18n();
  const posts = useBlogStore((s) => s.posts);
  const postsLoaded = useBlogStore((s) => s.postsLoaded);
  const loadPublicPosts = useBlogStore((s) => s.loadPublicPosts);
  const setSelectedPostSlug = useBlogStore((s) => s.setSelectedPostSlug);
  const openBlogView = useSpaceStore((s) => s.openBlogView);

  useEffect(() => {
    if (!postsLoaded) {
      void loadPublicPosts();
    }
  }, [postsLoaded, loadPublicPosts]);

  const featuredPosts = Array.isArray(posts) ? posts.slice(0, 3) : [];
  const ArrowIcon = isRtl ? ArrowLeft : ArrowRight;

  const openSpecificPost = (slug: string) => {
    setSelectedPostSlug(slug);
    openBlogView();
  };

  return (
    <section
      id="blog-spotlight"
      dir={isRtl ? 'rtl' : 'ltr'}
      className="relative mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8"
    >
      <div className="lg-card-2d relative overflow-hidden rounded-3xl border border-violet-500/20 p-6 sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -end-20 -top-20 h-56 w-56 rounded-full bg-violet-500/12 blur-3xl"
        />

        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="typo-ui inline-flex items-center gap-2 text-xs font-semibold text-amber-600 dark:text-amber-300">
              <BookOpen className="h-3.5 w-3.5" />
              {isRtl ? 'وبلاگ و گپ‌وگفت' : 'BLOG & STORIES'}
            </p>
            <h2 className="typo-display mt-2 text-2xl font-extrabold tracking-tight text-slate-950 dark:text-white sm:text-3xl">
              {isRtl
                ? 'تازه‌ترین نوشته‌ها، موزیک‌ها و گپ‌وگفت‌ها'
                : 'Latest Stories, Tunes & Chats'}
            </h2>
            <p className="typo-editorial mt-2 max-w-2xl text-sm leading-7 text-slate-600 dark:text-slate-300">
              {isRtl
                ? 'اینجا از تجربه‌ها، خبرهای جالب، آهنگ‌های محبوب و ایده‌های تازه می‌نویسم؛ بیا سر بزن و توی گفت‌وگوها همراهم باش.'
                : 'Personal notes, fresh news, favorite tracks, and friendly discussions—drop by and join the conversation.'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setSelectedPostSlug(null);
              openBlogView();
            }}
            data-testid="classic-open-blog-btn"
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-2xl border border-violet-500/40 bg-violet-600 px-5 text-sm font-bold text-white shadow-sm transition hover:bg-violet-500"
          >
            <span>{isRtl ? 'ورود به وبلاگ' : 'Explore Blog'}</span>
            <ArrowIcon className="h-4 w-4" />
          </button>
        </div>

        {featuredPosts.length > 0 ? (
          <div className="relative mt-6 grid gap-4 md:grid-cols-3">
            {featuredPosts.map((post) => {
              const title = (isRtl ? post.titleFa : post.titleEn) || post.titleFa || post.titleEn;
              const excerpt =
                (isRtl ? post.excerptFa : post.excerptEn) || post.excerptFa || post.excerptEn;
              const coverSrc = sanitizeSafeImageSrc(post.coverImageUrl);
              const mediaCount = post.mediaItems?.length ?? 0;

              return (
                <button
                  key={post.id}
                  type="button"
                  onClick={() => openSpecificPost(post.slug)}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white/80 text-start transition hover:-translate-y-0.5 hover:border-violet-400/60 hover:shadow-md dark:border-slate-800 dark:bg-slate-900/75"
                >
                  {coverSrc && (
                    <div className="h-36 w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                      <img
                        src={coverSrc}
                        alt={title}
                        loading="lazy"
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      />
                    </div>
                  )}
                  <div className="flex flex-1 flex-col p-4">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-violet-700 dark:text-violet-300">
                      <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/12 px-2.5 py-0.5">
                        {post.category === 'music' ? (
                          <Headphones className="h-3 w-3" />
                        ) : post.category === 'news' ? (
                          <Newspaper className="h-3 w-3" />
                        ) : (
                          <Sparkles className="h-3 w-3" />
                        )}
                        {post.category}
                      </span>
                      {mediaCount > 0 && (
                        <span className="text-slate-500 dark:text-slate-400">
                          {isRtl ? `${mediaCount} پیوست` : `${mediaCount} media`}
                        </span>
                      )}
                    </div>
                    <h3 className="typo-card mt-2 line-clamp-2 text-base font-bold text-slate-900 group-hover:text-violet-600 dark:text-white dark:group-hover:text-violet-300">
                      {title}
                    </h3>
                    {excerpt && (
                      <p className="typo-editorial mt-1.5 line-clamp-2 text-xs leading-6 text-slate-600 dark:text-slate-300">
                        {excerpt}
                      </p>
                    )}
                    <div className="typo-hud mt-auto flex items-center justify-between pt-3 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <MessageCircle className="h-3.5 w-3.5" />
                        {post.approvedCommentCount ?? 0}
                      </span>
                      <span className="font-semibold text-violet-600 dark:text-violet-300">
                        {isRtl ? 'مطالعه و گفتگو' : 'Read & Discuss'}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="relative mt-6 grid gap-3 sm:grid-cols-3">
            {[
              {
                icon: Newspaper,
                titleFa: 'نوشته‌ها، خبرها و تجربه‌ها',
                titleEn: 'Stories, News & Notes',
                descFa: 'داستان پروژه‌ها، یادداشت‌های روزمره و چیزهای جالبی که پیدا می‌کنم.',
                descEn: 'Project stories, everyday notes, and cool things worth sharing.',
              },
              {
                icon: Headphones,
                titleFa: 'موزیک، پادکست و ویدیو',
                titleEn: 'Music, Podcasts & Videos',
                descFa: 'آهنگ‌ها، پادکست‌ها و ویدیوهای منتخب برای شنیدن و دیدن همین‌جا.',
                descEn: 'Curated tracks, podcasts, and videos you can enjoy right here.',
              },
              {
                icon: MessageCircle,
                titleFa: 'گپ‌وگفت صمیمی و دیدگاه‌ها',
                titleEn: 'Friendly Conversations',
                descFa: 'نظرت رو بنویس، با بقیه گپ بزن و مستقیم با هم در ارتباط باشیم.',
                descEn: 'Share your thoughts, chat with fellow readers, and stay in touch.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.titleEn}
                  className="rounded-2xl border border-slate-200/75 bg-white/70 p-4 dark:border-slate-800/80 dark:bg-slate-900/60"
                >
                  <Icon className="h-5 w-5 text-violet-600 dark:text-violet-300" />
                  <h3 className="typo-card mt-2.5 text-sm font-bold text-slate-900 dark:text-white">
                    {isRtl ? item.titleFa : item.titleEn}
                  </h3>
                  <p className="typo-editorial mt-1 text-xs leading-6 text-slate-600 dark:text-slate-300">
                    {isRtl ? item.descFa : item.descEn}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
