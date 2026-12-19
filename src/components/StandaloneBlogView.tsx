import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Box,
  Clock,
  Languages as LanguagesIcon,
  Layers,
  MessageSquare,
  Moon,
  Music,
  Paperclip,
  PenSquare,
  Pin,
  Search,
  ShoppingBag,
  Sparkles,
  Sun,
} from 'lucide-react';
import {
  BLOG_CATEGORIES,
  type BlogCategoryFilter,
  type BlogPost,
} from '../blog/blogTypes';
import {
  BLOG_CATEGORY_META,
  estimateReadingMinutes,
  extractInlineMediaUrlsFromText,
  normalizePastedMediaUrl,
  resolveBlogCoverImageUrl,
  resolveCloudMediaUrl,
} from '../blog/cloudMedia';
import { resolveBlogTheme } from '../blog/blogThemes';
import { usePortfolioI18n } from '../i18n/translations';
import { useBlogStore } from '../store/useBlogStore';
import { useCustomerStore } from '../store/useCustomerStore';
import { useSiteSettingsStore } from '../store/useSiteSettingsStore';
import { useSpaceStore } from '../store/useSpaceStore';
import { BlogCloudMediaPlayer } from './BlogCloudMediaPlayer';
import { BlogDiscussionSection } from './BlogDiscussionSection';
import { BlogMarkdownBody } from './BlogMarkdownBody';
import { CustomerAccountBar } from './CustomerAccountBar';
import { LiquidGlassSurface } from './LiquidGlassSurface';
import { PWAInstallButton } from './PWAInstallButton';
import { splitLabelForLiquidWave } from '../utils/navLiquidWave';

const renderWaveWords = (label: string) => (
  <span className="lg-nav-label">
    {splitLabelForLiquidWave(label).map((word, idx) => (
      <span
        key={`${idx}-${word}`}
        style={{ '--word-idx': idx } as React.CSSProperties}
        className="lg-nav-word"
      >
        {word}
      </span>
    ))}
  </span>
);

const formatBlogDate = (
  post: Pick<BlogPost, 'publishedAt' | 'updatedAt'>,
  isFa: boolean,
  long = false
): string => {
  const raw = post.publishedAt || post.updatedAt;
  const d = raw ? new Date(raw) : new Date(NaN);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(
    isFa ? 'fa-IR' : 'en-GB',
    long ? { year: 'numeric', month: 'long', day: 'numeric' } : undefined
  );
};

interface StandaloneBlogViewProps {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
}

export const StandaloneBlogView: React.FC<StandaloneBlogViewProps> = ({
  theme,
  onToggleTheme,
}) => {
  const { isRtl, t, data, footerCopyright, toggleLanguage } = usePortfolioI18n();
  const isFa = isRtl;
  const webglSupported = useSpaceStore((s) => s.webglSupported);
  const previousPortfolioView = useSpaceStore((s) => s.previousPortfolioView);
  const exitBlogView = useSpaceStore((s) => s.exitBlogView);
  const openStoreView = useSpaceStore((s) => s.openStoreView);
  const openAiChatWithPrompt = useSpaceStore((s) => s.openAiChatWithPrompt);

  const isAdmin = useSiteSettingsStore((s) => s.isAdmin);
  const openAdminModal = useSiteSettingsStore((s) => s.openAdminModal);
  const blogThemeId = useSiteSettingsStore((s) => s.settings.blogTheme);
  const aiEnabled = useSiteSettingsStore((s) => s.settings.aiEnabled);
  const aiShowInBlogArticles = useSiteSettingsStore(
    (s) => s.settings.aiShowInBlogArticles
  );
  const aiAssistantName = useSiteSettingsStore((s) =>
    isFa ? s.settings.aiAssistantNameFa : s.settings.aiAssistantNameEn
  );
  const blogTheme = useMemo(() => resolveBlogTheme(blogThemeId), [blogThemeId]);
  const setCustomerPanelOpen = useCustomerStore((s) => s.setPanelOpen);
  const setCustomerAuthTab = useCustomerStore((s) => s.setAuthTab);

  const posts = useBlogStore((s) => s.posts);
  const postsLoaded = useBlogStore((s) => s.postsLoaded);
  const loadingPosts = useBlogStore((s) => s.loadingPosts);
  const selectedPostSlug = useBlogStore((s) => s.selectedPostSlug);
  const setSelectedPostSlug = useBlogStore((s) => s.setSelectedPostSlug);
  const loadPublicPosts = useBlogStore((s) => s.loadPublicPosts);

  const [categoryFilter, setCategoryFilter] = useState<BlogCategoryFilter>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [brokenCovers, setBrokenCovers] = useState<Record<string, boolean>>({});
  const accountBarAnchorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    void loadPublicPosts();
  }, [loadPublicPosts]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [selectedPostSlug]);

  const BackIcon = isFa ? ArrowRight : ArrowLeft;
  const preferredTarget =
    previousPortfolioView === '3D' && webglSupported ? '3D' : '2D';

  const activePost: BlogPost | null = useMemo(() => {
    if (!selectedPostSlug) return null;
    return (
      posts.find(
        (p) => p.slug === selectedPostSlug || p.id === selectedPostSlug
      ) ?? null
    );
  }, [posts, selectedPostSlug]);

  const activePostMedia = useMemo(() => {
    if (!activePost) return [];
    const attached = Array.isArray(activePost.mediaItems) ? activePost.mediaItems : [];
    const existingUrls = new Set(
      attached.map((m) => normalizePastedMediaUrl(m.url))
    );
    const inlineUrls = extractInlineMediaUrlsFromText(
      `${activePost.contentFa || ''}\n${activePost.contentEn || ''}`
    );
    const extras = inlineUrls
      .filter((u) => !existingUrls.has(normalizePastedMediaUrl(u)))
      .map((url, idx) => {
        const quick = resolveCloudMediaUrl(url);
        let derivedTitle = '';
        try {
          const parsed = new URL(url);
          const candidate =
            parsed.searchParams.get('file') ||
            parsed.pathname.split('/').filter(Boolean).pop() ||
            '';
          const base = decodeURIComponent(candidate.replace(/\+/g, ' '))
            .split('/')
            .pop()
            ?.replace(/\.(mp3|wav|ogg|m4a|flac|aac|opus|mp4|webm|mov)$/i, '')
            .replace(/[_-]+/g, ' ')
            .trim();
          if (base && base.length >= 3 && !/^(view|download|uc|open|embed|file)$/i.test(base)) {
            derivedTitle = base.slice(0, 80);
          }
        } catch {
          derivedTitle = '';
        }
        return {
          id: `inline_${idx}`,
          kind: quick.inferredKind,
          provider: quick.provider,
          titleFa:
            derivedTitle ||
            (quick.inferredKind === 'video'
              ? 'پخش ویدیو'
              : quick.inferredKind === 'audio'
                ? 'پخش فایل صوتی'
                : 'رسانه'),
          titleEn:
            derivedTitle ||
            (quick.inferredKind === 'video'
              ? 'Video Player'
              : quick.inferredKind === 'audio'
                ? 'Audio Player'
                : 'Media Player'),
          url,
        };
      });
    return [...attached, ...extras];
  }, [activePost]);

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return posts.filter((post) => {
      if (categoryFilter !== 'All' && post.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      const hay = [
        post.titleFa,
        post.titleEn,
        post.excerptFa,
        post.excerptEn,
        post.contentFa,
        post.contentEn,
        ...(Array.isArray(post.tags) ? post.tags : []),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [posts, categoryFilter, searchQuery]);

  const handleRequestAuth = (tab: 'login' | 'register') => {
    setCustomerAuthTab(tab);
    setCustomerPanelOpen(true);
    accountBarAnchorRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  };

  const renderCover = (post: BlogPost, large = false) => {
    const coverSrc = resolveBlogCoverImageUrl(post.coverImageUrl);
    const failed = brokenCovers[post.id];
    const title = isFa ? post.titleFa : post.titleEn;

    if (coverSrc && !failed) {
      return (
        <div
          className={`overflow-hidden bg-slate-200/70 dark:bg-slate-900 ${
            large ? 'aspect-[16/8] rounded-2xl' : 'aspect-[16/10] rounded-xl'
          }`}
        >
          <img
            src={coverSrc}
            alt={title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() =>
              setBrokenCovers((prev) => ({ ...prev, [post.id]: true }))
            }
            className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
          />
        </div>
      );
    }

    return (
      <div
        className={`flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-slate-200 via-slate-100 to-emerald-100/60 p-6 text-center dark:from-slate-900 dark:via-slate-900 dark:to-emerald-950/50 ${
          large ? 'aspect-[16/7] rounded-2xl' : 'aspect-[16/10] rounded-xl'
        }`}
      >
        {post.category === 'music' ? (
          <Music className="h-7 w-7 text-emerald-600 dark:text-emerald-400" />
        ) : (
          <BookOpen className="h-7 w-7 text-cyan-600 dark:text-cyan-400" />
        )}
        <span className="max-w-[85%] truncate text-xs font-semibold text-slate-600 dark:text-slate-300">
          {title}
        </span>
      </div>
    );
  };

  return (
    <div
      data-testid="standalone-blog-view"
      data-blog-theme={blogTheme.id}
      className={`relative flex min-h-dvh flex-col text-slate-900 transition-colors duration-300 dark:text-slate-100 ${blogTheme.pageBgClass}`}
    >
      <div
        aria-hidden="true"
        className={`pcb-grid-bg pointer-events-none fixed inset-0 z-0 transition-opacity duration-300 ${blogTheme.gridOverlayClass}`}
      />
      <div aria-hidden="true" className="lg-scroll-meniscus-bar">
        <div className="lg-scroll-meniscus-fill" />
      </div>

      {/* Atmospheric themed backdrop blooms */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <div
          className={`absolute -top-32 start-1/4 h-[28rem] w-[28rem] rounded-full blur-[115px] transition-colors duration-500 ${blogTheme.orbPrimaryClass}`}
        />
        <div
          className={`absolute top-1/3 -end-24 h-[24rem] w-[24rem] rounded-full blur-[120px] transition-colors duration-500 ${blogTheme.orbSecondaryClass}`}
        />
        <div
          className={`absolute bottom-0 start-1/3 h-[22rem] w-[22rem] rounded-full blur-[125px] transition-colors duration-500 ${blogTheme.orbTertiaryClass}`}
        />
      </div>

      <a href="#blog-main-content" className="skip-to-content">
        {isFa ? 'پرش به مطالب وبلاگ' : 'Skip to blog content'}
      </a>

      {/* Sticky Liquid Glass Top Bar */}
      <div className="pwa-nav-safe-top sticky top-0 z-40 px-2.5 sm:px-4">
        <header className="lg-scroll-buoy mx-auto flex max-w-7xl items-center justify-between gap-2">
          {/* Left Capsule: Back & Quick View Switchers */}
          <LiquidGlassSurface
            as="div"
            variant="adaptive"
            bezel={11}
            scale={24}
            className="typo-hud inline-flex h-10 min-w-0 shrink items-center gap-0.5 rounded-full p-1"
          >
            <button
              type="button"
              onClick={() => exitBlogView(preferredTarget)}
              data-testid="blog-back-btn"
              className="lg-item inline-flex h-8 min-w-0 items-center gap-1 whitespace-nowrap px-2.5 text-xs font-semibold sm:px-3"
            >
              <BackIcon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate sm:hidden">
                {isFa ? 'بازگشت' : 'Back'}
              </span>
              <span className="hidden sm:inline">
                {renderWaveWords(
                  preferredTarget === '3D'
                    ? t.shop.backToUniverse
                    : t.shop.backToPortfolio
                )}
              </span>
            </button>

            {webglSupported && preferredTarget !== '3D' && (
              <button
                type="button"
                onClick={() => exitBlogView('3D')}
                title={t.shop.backToUniverse}
                aria-label={t.shop.backToUniverse}
                className="lg-item hidden h-8 shrink-0 items-center gap-1 whitespace-nowrap px-2.5 text-xs font-semibold md:inline-flex"
              >
                <Box className="h-3.5 w-3.5 shrink-0 text-cyan-600 dark:text-cyan-400" />
                {renderWaveWords(t.navbar.view3D)}
              </button>
            )}

            {preferredTarget !== '2D' && (
              <button
                type="button"
                onClick={() => exitBlogView('2D')}
                title={t.shop.backToPortfolio}
                aria-label={t.shop.backToPortfolio}
                className="lg-item hidden h-8 shrink-0 items-center gap-1 whitespace-nowrap px-2.5 text-xs font-semibold md:inline-flex"
              >
                <Layers className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-[#10B981]" />
                {renderWaveWords(t.shop.portfolioShort)}
              </button>
            )}

            <button
              type="button"
              onClick={openStoreView}
              aria-label={isFa ? 'فروشگاه' : 'Shop'}
              title={isFa ? 'فروشگاه' : 'Shop'}
              className="lg-item inline-flex h-8 w-8 shrink-0 items-center justify-center gap-1 whitespace-nowrap text-xs font-semibold sm:w-auto sm:px-2.5"
            >
              <ShoppingBag className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span className="hidden sm:inline">
                {renderWaveWords(isFa ? 'فروشگاه' : 'Shop')}
              </span>
            </button>
          </LiquidGlassSurface>

          {/* Center Capsule: Blog Identity */}
          <LiquidGlassSurface
            as="div"
            variant="adaptive"
            bezel={11}
            scale={22}
            className="hidden h-10 min-w-0 items-center gap-2 rounded-full px-4 lg:inline-flex"
          >
            <p className="typo-display truncate text-sm font-bold text-slate-950 dark:text-white">
              {data.profile.name}
            </p>
            <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">
              ·
            </span>
            <span className={`typo-hud whitespace-nowrap text-xs font-semibold ${blogTheme.navBadgeClass}`}>
              {isFa ? 'وبلاگ و گپ‌وگفت' : 'Blog & Stories'}
            </span>
          </LiquidGlassSurface>

          {/* Right Capsule: Utilities */}
          <LiquidGlassSurface
            as="div"
            variant="adaptive"
            bezel={11}
            scale={24}
            className="typo-hud inline-flex h-10 shrink-0 items-center gap-0.5 rounded-full p-1"
          >
            <button
              type="button"
              onClick={toggleLanguage}
              aria-label={t.switchLangAria}
              title={t.switchLangTitle}
              className="lg-item inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap px-2 text-[11px] font-semibold"
            >
              <LanguagesIcon className="h-3.5 w-3.5 shrink-0" />
              <span>{t.switchLangShort}</span>
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={
                theme === 'dark' ? t.navbar.switchToLight : t.navbar.switchToDark
              }
              title={
                theme === 'dark' ? t.navbar.switchToLight : t.navbar.switchToDark
              }
              className="lg-item inline-flex h-8 w-8 shrink-0 items-center justify-center"
            >
              {theme === 'dark' ? (
                <Sun className="h-3.5 w-3.5" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )}
            </button>

            <PWAInstallButton compact />
          </LiquidGlassSurface>
        </header>
      </div>

      {/* Main Content */}
      <main
        id="blog-main-content"
        tabIndex={-1}
        className="relative z-10 mx-auto w-full max-w-6xl flex-1 px-4 pb-16 pt-6 sm:px-6 focus:outline-none"
      >
        {/* Top Site Member Auth & Account Bar (Shared Verified Membership for Blog + Shop) */}
        <div ref={accountBarAnchorRef}>
          <CustomerAccountBar context="blog" />
        </div>

        {activePost ? (
          /* ===================== FULL ARTICLE / MEDIA READER ===================== */
          <article
            data-testid="blog-article-reader"
            className="mx-auto max-w-4xl space-y-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                data-testid="blog-back-to-list"
                onClick={() => setSelectedPostSlug(null)}
                className="lg-btn--adaptive inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold"
              >
                <BackIcon className="h-4 w-4" />
                <span>{isFa ? 'بازگشت به فهرست مطالب وبلاگ' : 'All Blog Posts'}</span>
              </button>

              {isAdmin && (
                <button
                  type="button"
                  onClick={openAdminModal}
                  className="lg-btn--adaptive inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold text-cyan-700 dark:text-cyan-300"
                >
                  <PenSquare className="h-3.5 w-3.5" />
                  <span>{isFa ? 'مدیریت در پنل ادمین' : 'Manage in Admin'}</span>
                </button>
              )}
            </div>

            <div className={`lg-card--adaptive rounded-3xl border p-5 sm:p-8 ${blogTheme.readerCardClass}`}>
              {/* Quiet unboxed metadata line */}
              <div className="typo-hud flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span
                  className={`font-bold ${
                    (BLOG_CATEGORY_META[activePost.category] ?? BLOG_CATEGORY_META.article).accentClass
                  }`}
                >
                  {isFa
                    ? (BLOG_CATEGORY_META[activePost.category] ?? BLOG_CATEGORY_META.article).labelFa
                    : (BLOG_CATEGORY_META[activePost.category] ?? BLOG_CATEGORY_META.article).labelEn}
                </span>
                {formatBlogDate(activePost, isFa, true) && (
                  <>
                    <span aria-hidden="true">·</span>
                    <time className="font-mono tabular-nums">
                      {formatBlogDate(activePost, isFa, true)}
                    </time>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Clock className="h-3.5 w-3.5" />
                  {isFa
                    ? `${estimateReadingMinutes(
                        activePost.contentFa || activePost.contentEn
                      )} دقیقه مطالعه`
                    : `${estimateReadingMinutes(
                        activePost.contentEn || activePost.contentFa
                      )} min read`}
                </span>
                {activePostMedia.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
                      <Music className="h-3.5 w-3.5" />
                      {isFa
                        ? `${activePostMedia.length} مدیا پلیر`
                        : `${activePostMedia.length} playable`}
                    </span>
                  </>
                )}
              </div>

              <h1 className="typo-display mt-3 text-2xl font-extrabold leading-snug text-slate-950 sm:text-3xl dark:text-white [text-wrap:balance]">
                {isFa ? activePost.titleFa : activePost.titleEn}
              </h1>

              {(isFa ? activePost.excerptFa : activePost.excerptEn) && (
                <p className="typo-editorial mt-3 text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-300">
                  {isFa ? activePost.excerptFa : activePost.excerptEn}
                </p>
              )}

              {aiEnabled && aiShowInBlogArticles && (
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="blog-article-ask-ai"
                    onClick={() => {
                      const title = isFa
                        ? activePost.titleFa || activePost.titleEn
                        : activePost.titleEn || activePost.titleFa;
                      openAiChatWithPrompt(
                        isFa
                          ? `درباره مقاله «${title}» خلاصه و نکات کلیدی رو توضیح بده.`
                          : `Summarize and explain the key takeaways of the article "${title}".`
                      );
                    }}
                    className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-3.5 py-2 text-xs font-semibold text-cyan-800 transition-colors hover:border-cyan-400/60 hover:bg-cyan-500/20 dark:text-cyan-200"
                  >
                    <Sparkles className="h-3.5 w-3.5 shrink-0 text-cyan-600 dark:text-cyan-300" />
                    <span>
                      {isFa
                        ? `پرسش از ${aiAssistantName || 'هوش مصنوعی'} درباره این مقاله`
                        : `Ask ${aiAssistantName || 'AI'} about this article`}
                    </span>
                  </button>
                </div>
              )}

              {activePost.coverImageUrl && (
                <div className="mt-6">{renderCover(activePost, true)}</div>
              )}

              {/* Cloud Drive Media Players (Audio, Video, Photos, Files from Drive/Dropbox/etc.) */}
              {activePostMedia.length > 0 && (
                <div className="mt-6 space-y-4">
                  {activePostMedia.map((media) => (
                    <BlogCloudMediaPlayer
                      key={media.id}
                      item={media}
                      isFa={isFa}
                      themeConfig={blogTheme}
                    />
                  ))}
                </div>
              )}

              {/* Main Editorial Body */}
              {(isFa ? activePost.contentFa : activePost.contentEn) && (
                <BlogMarkdownBody
                  content={isFa ? activePost.contentFa : activePost.contentEn}
                  isRtl={isFa}
                />
              )}

              {/* Tags (clean unboxed text) */}
              {(activePost.tags?.length ?? 0) > 0 && (
                <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-slate-200/70 pt-4 text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
                  {(activePost.tags ?? []).map((tag) => (
                    <span key={tag}>#{tag}</span>
                  ))}
                </div>
              )}

              {/* Threaded Member Discussion & Admin Replies */}
              <BlogDiscussionSection
                postId={activePost.id}
                allowComments={activePost.allowComments}
                isFa={isFa}
                onRequestAuth={handleRequestAuth}
              />
            </div>
          </article>
        ) : postsLoaded && !loadingPosts && selectedPostSlug ? (
          /* ===================== MISSING ARTICLE SLUG ===================== */
          <section
            data-testid="blog-not-found"
            className={`lg-card--adaptive mx-auto max-w-2xl rounded-3xl border border-dashed px-6 py-16 text-center ${blogTheme.emptyStateClass}`}
          >
            <BookOpen className={`mx-auto h-10 w-10 ${blogTheme.accentTextClass}`} />
            <h1 className="typo-display mt-4 text-2xl font-extrabold text-slate-950 dark:text-white">
              {isFa ? 'این نوشته پیدا نشد' : 'Article Not Found'}
            </h1>
            <p className="mx-auto mt-2.5 max-w-md text-sm leading-7 text-slate-600 dark:text-slate-300">
              {isFa
                ? 'ممکن است لینک اشتباه باشد یا این مطلب هنوز منتشر نشده باشد.'
                : 'The link may be incorrect or this post may not be published yet.'}
            </p>
            <p
              dir="ltr"
              className="mx-auto mt-3 inline-block max-w-full truncate rounded-lg bg-slate-200/70 px-3 py-1 font-mono text-xs text-slate-700 dark:bg-white/10 dark:text-slate-300"
            >
              /blog/{selectedPostSlug}
            </p>
            <div className="mt-6">
              <button
                type="button"
                data-testid="blog-not-found-back-btn"
                onClick={() => setSelectedPostSlug(null)}
                className="lg-btn--prominent inline-flex min-h-[42px] items-center gap-2 rounded-full px-5 text-xs font-bold"
              >
                <BackIcon className="h-4 w-4" />
                <span>{isFa ? 'بازگشت به همه مطالب وبلاگ' : 'Back to All Blog Posts'}</span>
              </button>
            </div>
          </section>
        ) : (
          /* ===================== BLOG INDEX & MEDIA FEED ===================== */
          <div className="space-y-7">
            {/* Editorial Intro + Search */}
            <section className={`lg-card--adaptive relative overflow-hidden rounded-3xl border p-5 sm:p-7 transition-colors ${blogTheme.heroCardClass}`}>
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute -end-20 -top-20 h-60 w-60 rounded-full blur-3xl ${blogTheme.heroGlowClass}`}
              />
              <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
                <div className="max-w-2xl space-y-2.5">
                  <p className={`text-xs font-semibold ${blogTheme.eyebrowClass}`}>
                    {isFa ? 'وبلاگ پارسا وکیلی' : "Parsa Vakili's Journal"}
                  </p>
                  <h1 className="typo-display text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl dark:text-white [text-wrap:balance]">
                    {isFa
                      ? 'گوشه دنج نوشته‌ها، موزیک و گپ‌وگفت'
                      : 'Stories, Tunes & Warm Conversations'}
                  </h1>
                  <p className="typo-editorial text-sm leading-7 text-slate-600 dark:text-slate-300">
                    {isFa
                      ? 'اینجا از تجربه‌ها، چیزهای جالب، خبرهای تازه و آهنگ‌هایی که دوست دارم می‌نویسم؛ خوشحال می‌شم نظرت رو بگی و با هم گپ بزنیم.'
                      : 'A cozy corner for personal notes, fresh discoveries, favorite tracks, and friendly conversations—feel free to jump in and say hi.'}
                  </p>
                </div>

                <div className="flex w-full flex-col gap-2 sm:flex-row lg:w-auto">
                  <div className="relative flex-1 lg:w-72">
                    <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="search"
                      aria-label={isFa ? 'جستجو در نوشته‌های وبلاگ' : 'Search blog posts'}
                      data-testid="blog-search-input"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={
                        isFa ? 'جستجو در مطالب، آهنگ‌ها و تگ‌ها...' : 'Search posts, music, tags...'
                      }
                      className={`w-full min-h-[42px] rounded-xl border pe-3 ps-9 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100 ${blogTheme.searchInputClass}`}
                    />
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={openAdminModal}
                      className="lg-btn--prominent inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-bold whitespace-nowrap"
                    >
                      <PenSquare className="h-3.5 w-3.5" />
                      <span>{isFa ? 'ارسال مطلب جدید' : 'New Post'}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Category Filter Bar (Interactive Segmented Buttons — horizontal scroll on mobile so posts show above the fold) */}
              <div
                role="group"
                aria-label={isFa ? 'دسته‌بندی مطالب وبلاگ' : 'Blog categories'}
                className="typo-ui mt-4 flex flex-nowrap items-center gap-1.5 overflow-x-auto scrollbar-none [touch-action:pan-x] border-t border-slate-200/70 pt-3.5 pb-0.5 sm:mt-5 sm:flex-wrap sm:overflow-visible sm:pt-4 dark:border-white/10"
              >
                {BLOG_CATEGORIES.map((cat) => {
                  const active = categoryFilter === cat;
                  const label =
                    cat === 'All'
                      ? isFa
                        ? 'همه مطالب'
                        : 'All Posts'
                      : isFa
                        ? BLOG_CATEGORY_META[cat].labelFa
                        : BLOG_CATEGORY_META[cat].labelEn;
                  return (
                    <button
                      key={cat}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setCategoryFilter(cat)}
                      className={`min-h-[38px] rounded-xl px-3.5 text-xs font-semibold whitespace-nowrap transition ${
                        active
                          ? blogTheme.activeTabClass
                          : blogTheme.inactiveTabClass
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Posts Feed */}
            {loadingPosts && !postsLoaded ? (
              <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="h-72 animate-pulse rounded-2xl border border-slate-200/70 bg-white/60 dark:border-white/10 dark:bg-slate-900/50"
                  />
                ))}
              </div>
            ) : filteredPosts.length === 0 ? (
              <div
                data-testid="blog-empty-state"
                className={`lg-card--adaptive rounded-3xl border border-dashed px-6 py-14 text-center ${blogTheme.emptyStateClass}`}
              >
                <BookOpen className={`mx-auto h-9 w-9 ${blogTheme.accentTextClass}`} />
                <h2 className="typo-heading mt-3 text-base font-bold text-slate-900 dark:text-white">
                  {searchQuery || categoryFilter !== 'All'
                    ? isFa
                      ? 'مطلبی با این جستجو پیدا نشد'
                      : 'No matching stories found'
                    : isFa
                      ? 'اولین نوشته‌ها و موزیک‌ها در راه‌ان!'
                      : 'Fresh stories & music are on the way!'}
                </h2>
                <p className="mx-auto mt-2 max-w-md text-xs leading-6 text-slate-600 dark:text-slate-400">
                  {searchQuery || categoryFilter !== 'All'
                    ? isFa
                      ? 'عبارت یا دسته‌بندی دیگه‌ای رو امتحان کن تا بقیه مطالب رو ببینی.'
                      : 'Try another keyword or category to explore other posts.'
                    : isFa
                      ? 'به‌زودی اینجا پر از نوشته‌های تازه، موزیک‌های خوب و گپ‌وگفت‌های صمیمی می‌شه؛ حتماً دوباره سر بزن.'
                      : 'Check back soon for new notes, favorite tracks, and friendly conversations.'}
                </p>
              </div>
            ) : (
              <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {filteredPosts.map((post) => {
                  const title = isFa ? post.titleFa : post.titleEn;
                  const excerpt =
                    (isFa ? post.excerptFa : post.excerptEn) ||
                    (isFa ? post.contentFa : post.contentEn).slice(0, 140);
                  const catMeta =
                    BLOG_CATEGORY_META[post.category] ?? BLOG_CATEGORY_META.article;
                  const mediaCount =
                    (post.mediaItems?.length ?? 0) +
                    extractInlineMediaUrlsFromText(`${post.contentFa || ''}\n${post.contentEn || ''}`).filter(
                      (u) => !(post.mediaItems ?? []).some((m) => normalizePastedMediaUrl(m.url) === normalizePastedMediaUrl(u))
                    ).length;
                  return (
                    <article
                      key={post.id}
                      data-testid={`blog-card-${post.slug}`}
                      className={`group lg-card--adaptive flex flex-col overflow-hidden rounded-2xl border p-3.5 transition hover:-translate-y-0.5 ${blogTheme.postCardClass}`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedPostSlug(post.slug)}
                        className="flex flex-1 flex-col text-start focus:outline-none"
                      >
                        {renderCover(post)}

                        <div className="typo-hud mt-3.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {post.pinned && (
                            <Pin className="h-3 w-3 text-amber-500" />
                          )}
                          <span className={`font-bold ${catMeta.accentClass}`}>
                            {isFa ? catMeta.labelFa : catMeta.labelEn}
                          </span>
                          {formatBlogDate(post, isFa, false) && (
                            <>
                              <span aria-hidden="true">·</span>
                              <time className="font-mono tabular-nums">
                                {formatBlogDate(post, isFa, false)}
                              </time>
                            </>
                          )}
                          {mediaCount > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
                                {post.category === 'music' ? (
                                  <Music className="h-3 w-3" />
                                ) : (
                                  <Paperclip className="h-3 w-3" />
                                )}
                                {isFa ? `${mediaCount} قابل پخش` : `${mediaCount} media`}
                              </span>
                            </>
                          )}
                        </div>

                        <h2 className={`typo-card mt-1.5 text-base font-extrabold leading-snug text-slate-950 transition dark:text-white ${blogTheme.postCardTitleHoverClass}`}>
                          {title}
                        </h2>

                        {excerpt && (
                          <p className="typo-editorial mt-2 line-clamp-3 flex-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                            {excerpt}
                          </p>
                        )}

                        <div className="mt-4 flex w-full items-center justify-between border-t border-slate-200/70 pt-3 text-[11px] text-slate-500 dark:border-white/10 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <MessageSquare className="h-3.5 w-3.5" />
                            {isFa
                              ? `${post.approvedCommentCount ?? 0} نظر`
                              : `${post.approvedCommentCount ?? 0} comments`}
                          </span>
                          <span className={`font-bold ${blogTheme.accentTextClass}`}>
                            {isFa ? 'مطالعه و گفت‌وگو ←' : 'Read & Discuss →'}
                          </span>
                        </div>
                      </button>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>

      <footer className="relative z-10 border-t border-slate-200/70 px-4 pt-6 pb-[max(5.5rem,calc(env(safe-area-inset-bottom)+4.5rem))] text-center text-xs text-slate-500 lg:pb-16 dark:border-white/10 dark:text-slate-400">
        {footerCopyright}
      </footer>
    </div>
  );
};
