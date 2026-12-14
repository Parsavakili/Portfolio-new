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
  resolveBlogCoverImageUrl,
} from '../blog/cloudMedia';
import { usePortfolioI18n } from '../i18n/translations';
import { useBlogStore } from '../store/useBlogStore';
import { useCustomerStore } from '../store/useCustomerStore';
import { useSiteSettingsStore } from '../store/useSiteSettingsStore';
import { useSpaceStore } from '../store/useSpaceStore';
import { BlogCloudMediaPlayer } from './BlogCloudMediaPlayer';
import { BlogDiscussionSection } from './BlogDiscussionSection';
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

  const isAdmin = useSiteSettingsStore((s) => s.isAdmin);
  const openAdminModal = useSiteSettingsStore((s) => s.openAdminModal);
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
      className="pcb-grid-bg relative flex min-h-dvh flex-col bg-[#F8FAFC] text-slate-900 transition-colors duration-200 dark:bg-[#070B14] dark:text-slate-100"
    >
      <div aria-hidden="true" className="lg-scroll-meniscus-bar">
        <div className="lg-scroll-meniscus-fill" />
      </div>

      {/* Subtle optical backdrop blooms */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <div className="absolute -top-32 start-1/4 h-[28rem] w-[28rem] rounded-full bg-cyan-400/12 blur-[110px] dark:bg-cyan-500/12" />
        <div className="absolute top-1/3 -end-24 h-[24rem] w-[24rem] rounded-full bg-emerald-400/10 blur-[120px] dark:bg-emerald-500/10" />
      </div>

      <a href="#blog-main-content" className="skip-to-content">
        {isFa ? 'پرش به مطالب وبلاگ' : 'Skip to blog content'}
      </a>

      {/* Sticky Liquid Glass Top Bar */}
      <div className="pwa-nav-safe-top sticky top-0 z-40 px-2 sm:px-4">
        <header className="lg-scroll-buoy mx-auto flex max-w-6xl items-center justify-between gap-1.5 sm:gap-2">
          {/* Left Capsule: Back & View Switchers */}
          <LiquidGlassSurface
            as="div"
            variant="adaptive"
            bezel={11}
            scale={24}
            className="typo-hud inline-flex h-10 min-w-0 max-w-[54%] items-center gap-0.5 rounded-full p-1 sm:h-9.5 sm:max-w-none"
          >
            <button
              type="button"
              onClick={() => exitBlogView(preferredTarget)}
              data-testid="blog-back-btn"
              className="lg-item inline-flex h-8 min-w-0 items-center gap-1 whitespace-nowrap px-2 text-[11px] font-semibold sm:h-7.5 sm:px-3"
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
                className="lg-item hidden h-7.5 shrink-0 items-center gap-1 whitespace-nowrap px-2.5 text-[11px] font-semibold md:inline-flex"
              >
                <Box className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
                {renderWaveWords(t.navbar.view3D)}
              </button>
            )}

            {preferredTarget !== '2D' && (
              <button
                type="button"
                onClick={() => exitBlogView('2D')}
                className="lg-item hidden h-7.5 shrink-0 items-center gap-1 whitespace-nowrap px-2.5 text-[11px] font-semibold md:inline-flex"
              >
                <Layers className="h-3.5 w-3.5 text-emerald-600 dark:text-[#10B981]" />
                {renderWaveWords(t.shop.portfolioShort)}
              </button>
            )}

            <button
              type="button"
              onClick={openStoreView}
              className="lg-item hidden h-7.5 shrink-0 items-center gap-1 whitespace-nowrap px-2.5 text-[11px] font-semibold sm:inline-flex"
            >
              <ShoppingBag className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              {renderWaveWords(isFa ? 'فروشگاه' : 'Shop')}
            </button>
          </LiquidGlassSurface>

          {/* Center Capsule: Blog Identity */}
          <LiquidGlassSurface
            as="div"
            variant="adaptive"
            bezel={11}
            scale={22}
            className="hidden h-9.5 min-w-0 items-center gap-2 rounded-full px-4 lg:inline-flex"
          >
            <p className="typo-display truncate text-sm font-bold text-slate-950 dark:text-white">
              {data.profile.name}
            </p>
            <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">
              ·
            </span>
            <span className="typo-hud text-[11px] font-semibold text-amber-600 dark:text-amber-300">
              {isFa ? 'وبلاگ و گپ‌وگفت' : 'Blog & Stories'}
            </span>
          </LiquidGlassSurface>

          {/* Right Capsule: Utilities */}
          <LiquidGlassSurface
            as="div"
            variant="adaptive"
            bezel={11}
            scale={24}
            className="typo-hud inline-flex h-10 shrink-0 items-center gap-0.5 rounded-full p-1 sm:h-9.5"
          >
            <button
              type="button"
              onClick={toggleLanguage}
              aria-label={t.switchLangAria}
              className="lg-item inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap px-2 text-[11px] font-semibold sm:h-7.5 sm:px-2.5"
            >
              <LanguagesIcon className="h-3.5 w-3.5 shrink-0 sm:h-3 sm:w-3" />
              <span>{t.switchLangShort}</span>
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={
                theme === 'dark' ? t.navbar.switchToLight : t.navbar.switchToDark
              }
              className="lg-item inline-flex h-8 w-8 shrink-0 items-center justify-center sm:h-7.5 sm:w-7.5"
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

            <div className="lg-card--adaptive rounded-3xl border border-slate-200/80 bg-white/85 p-5 sm:p-8 dark:border-white/10 dark:bg-slate-950/75">
              {/* Quiet unboxed metadata line */}
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span
                  className={`font-bold ${
                    (BLOG_CATEGORY_META[activePost.category] ?? BLOG_CATEGORY_META.article).accentClass
                  }`}
                >
                  {isFa
                    ? (BLOG_CATEGORY_META[activePost.category] ?? BLOG_CATEGORY_META.article).labelFa
                    : (BLOG_CATEGORY_META[activePost.category] ?? BLOG_CATEGORY_META.article).labelEn}
                </span>
                <span aria-hidden="true">·</span>
                <time className="font-mono tabular-nums">
                  {new Date(activePost.publishedAt).toLocaleDateString(
                    isFa ? 'fa-IR' : 'en-GB',
                    { year: 'numeric', month: 'long', day: 'numeric' }
                  )}
                </time>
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
                {(activePost.mediaItems?.length ?? 0) > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
                      <Paperclip className="h-3.5 w-3.5" />
                      {isFa
                        ? `${activePost.mediaItems.length} پیوست`
                        : `${activePost.mediaItems.length} attachments`}
                    </span>
                  </>
                )}
              </div>

              <h1 className="typo-display mt-3 text-2xl font-extrabold leading-snug text-slate-950 sm:text-3xl dark:text-white [text-wrap:balance]">
                {isFa ? activePost.titleFa : activePost.titleEn}
              </h1>

              {(isFa ? activePost.excerptFa : activePost.excerptEn) && (
                <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-300">
                  {isFa ? activePost.excerptFa : activePost.excerptEn}
                </p>
              )}

              {activePost.coverImageUrl && (
                <div className="mt-6">{renderCover(activePost, true)}</div>
              )}

              {/* Cloud Drive Media Players (Audio, Video, Photos, Files from Drive/Dropbox/etc.) */}
              {(activePost.mediaItems?.length ?? 0) > 0 && (
                <div className="mt-6 space-y-4">
                  {(activePost.mediaItems ?? []).map((media) => (
                    <BlogCloudMediaPlayer
                      key={media.id}
                      item={media}
                      isFa={isFa}
                    />
                  ))}
                </div>
              )}

              {/* Main Editorial Body */}
              {(isFa ? activePost.contentFa : activePost.contentEn) && (
                <div className="mt-7 whitespace-pre-wrap text-[15px] leading-[1.85] text-slate-800 dark:text-slate-200">
                  {isFa ? activePost.contentFa : activePost.contentEn}
                </div>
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
        ) : (
          /* ===================== BLOG INDEX & MEDIA FEED ===================== */
          <div className="space-y-7">
            {/* Editorial Intro + Search */}
            <section className="lg-card--adaptive relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white/80 p-5 sm:p-7 dark:border-white/10 dark:bg-slate-950/70">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -end-20 -top-20 h-56 w-56 rounded-full bg-gradient-to-br from-amber-400/15 via-rose-400/10 to-violet-500/15 blur-3xl"
              />
              <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
                <div className="max-w-2xl space-y-2.5">
                  <p className="text-xs font-semibold text-amber-600 dark:text-amber-300">
                    {isFa ? 'وبلاگ پارسا وکیلی' : "Parsa Vakili's Journal"}
                  </p>
                  <h1 className="typo-display text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl dark:text-white [text-wrap:balance]">
                    {isFa
                      ? 'گوشه دنج نوشته‌ها، موزیک و گپ‌وگفت'
                      : 'Stories, Tunes & Warm Conversations'}
                  </h1>
                  <p className="text-sm leading-7 text-slate-600 dark:text-slate-300">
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
                      data-testid="blog-search-input"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={
                        isFa ? 'جستجو در مطالب، آهنگ‌ها و تگ‌ها...' : 'Search posts, music, tags...'
                      }
                      className="w-full min-h-[42px] rounded-xl border border-slate-300/80 bg-white/90 pe-3 ps-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-100"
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

              {/* Category Filter Bar (Interactive Segmented Buttons) */}
              <div
                role="tablist"
                aria-label={isFa ? 'دسته‌بندی مطالب وبلاگ' : 'Blog categories'}
                className="mt-5 flex flex-wrap items-center gap-1.5 border-t border-slate-200/70 pt-4 dark:border-white/10"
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
                      role="tab"
                      aria-selected={active}
                      onClick={() => setCategoryFilter(cat)}
                      className={`min-h-[38px] rounded-xl px-3.5 text-xs font-semibold whitespace-nowrap transition ${
                        active
                          ? 'bg-slate-950 text-white shadow-sm dark:bg-emerald-500 dark:text-slate-950'
                          : 'bg-slate-200/65 text-slate-700 hover:bg-slate-200 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10'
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
                className="lg-card--adaptive rounded-3xl border border-dashed border-slate-300/80 bg-white/60 px-6 py-14 text-center dark:border-slate-700 dark:bg-slate-900/40"
              >
                <BookOpen className="mx-auto h-9 w-9 text-slate-400" />
                <h2 className="mt-3 text-base font-bold text-slate-900 dark:text-white">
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
                  const mediaCount = post.mediaItems?.length ?? 0;
                  return (
                    <article
                      key={post.id}
                      data-testid={`blog-card-${post.slug}`}
                      className="group lg-card--adaptive flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white/85 p-3.5 transition hover:-translate-y-0.5 hover:border-cyan-500/40 dark:border-white/10 dark:bg-slate-950/75"
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedPostSlug(post.slug)}
                        className="flex flex-1 flex-col text-start focus:outline-none"
                      >
                        {renderCover(post)}

                        <div className="mt-3.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {post.pinned && (
                            <Pin className="h-3 w-3 text-amber-500" />
                          )}
                          <span className={`font-bold ${catMeta.accentClass}`}>
                            {isFa ? catMeta.labelFa : catMeta.labelEn}
                          </span>
                          <span aria-hidden="true">·</span>
                          <time className="font-mono tabular-nums">
                            {new Date(post.publishedAt).toLocaleDateString(
                              isFa ? 'fa-IR' : 'en-GB'
                            )}
                          </time>
                          {mediaCount > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
                                <Paperclip className="h-3 w-3" />
                                {mediaCount}
                              </span>
                            </>
                          )}
                        </div>

                        <h2 className="mt-1.5 text-base font-extrabold leading-snug text-slate-950 transition group-hover:text-cyan-700 dark:text-white dark:group-hover:text-cyan-300">
                          {title}
                        </h2>

                        {excerpt && (
                          <p className="mt-2 line-clamp-3 flex-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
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
                          <span className="font-bold text-cyan-700 dark:text-cyan-300">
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

      <footer className="relative z-10 border-t border-slate-200/70 py-6 text-center text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
        {footerCopyright}
      </footer>
    </div>
  );
};
