import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Cloud,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Film,
  Image as ImageIcon,
  Link2,
  MessageSquare,
  Music,
  Palette,
  Pin,
  Plus,
  RefreshCw,
  Reply,
  Save,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import type {
  BlogCategoryId,
  BlogCommentStatus,
  BlogMediaAttachment,
  BlogMediaKind,
  BlogPost,
} from '../blog/blogTypes';
import {
  BLOG_THEME_LIST,
  resolveBlogTheme,
  type BlogThemeId,
} from '../blog/blogThemes';
import {
  BLOG_CATEGORY_META,
  isSafeExternalMediaUrl,
  normalizePastedMediaUrl,
  resolveCloudMediaUrl,
} from '../blog/cloudMedia';
import {
  useBlogStore,
  type AdminBlogCommentItem,
  type AdminBlogPostItem,
} from '../store/useBlogStore';
import { useSiteSettingsStore } from '../store/useSiteSettingsStore';
import { useSpaceStore } from '../store/useSpaceStore';
import { BlogCloudMediaPlayer } from './BlogCloudMediaPlayer';

interface BlogAdminManagerProps {
  isFa: boolean;
}

const INPUT_CLASS =
  'lg-input w-full px-3 py-2 text-base text-slate-100 placeholder:text-slate-400/75 sm:text-xs';

const BUILTIN_COVER_GALLERY: Array<{ label: string; url: string }> = [
  { label: 'CAN Bus Analyzer', url: '/assets/aistudio/can-bus-analyzer.jpg' },
  { label: 'BMS Active Balancer', url: '/assets/aistudio/bms-active-balancer.jpg' },
  { label: 'Robotic Kinematics', url: '/assets/aistudio/robotic-arm-kinematics.jpg' },
  { label: 'STM32 Telemetry Hub', url: '/assets/aistudio/stm32-telemetry-hub.jpg' },
  { label: 'Lab Workbench', url: '/assets/aistudio/lab-workbench-dark.jpg' },
];

export const BlogAdminManager: React.FC<BlogAdminManagerProps> = ({ isFa }) => {
  const adminPosts = useBlogStore((s) => s.adminPosts);
  const adminComments = useBlogStore((s) => s.adminComments);
  const adminLoading = useBlogStore((s) => s.adminLoading);
  const loadAdminPosts = useBlogStore((s) => s.loadAdminPosts);
  const saveAdminPost = useBlogStore((s) => s.saveAdminPost);
  const deleteAdminPost = useBlogStore((s) => s.deleteAdminPost);
  const loadAdminComments = useBlogStore((s) => s.loadAdminComments);
  const moderateComment = useBlogStore((s) => s.moderateComment);
  const submitAdminReply = useBlogStore((s) => s.submitAdminReply);
  const deleteAdminComment = useBlogStore((s) => s.deleteAdminComment);

  const siteSettings = useSiteSettingsStore((s) => s.settings);
  const saveSiteSettings = useSiteSettingsStore((s) => s.saveSettings);
  const closeAdminModal = useSiteSettingsStore((s) => s.closeAdminModal);
  const openBlogView = useSpaceStore((s) => s.openBlogView);

  const [subTab, setSubTab] = useState<'posts' | 'comments' | 'themes'>('posts');
  const [commentFilter, setCommentFilter] = useState<BlogCommentStatus | 'all'>('pending');
  const [toast, setToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savingThemeId, setSavingThemeId] = useState<BlogThemeId | null>(null);

  const activeBlogTheme = useMemo(
    () => resolveBlogTheme(siteSettings.blogTheme),
    [siteSettings.blogTheme]
  );

  // Post Editor state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [category, setCategory] = useState<BlogCategoryId>('article');
  const [slug, setSlug] = useState('');
  const [titleFa, setTitleFa] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [excerptFa, setExcerptFa] = useState('');
  const [excerptEn, setExcerptEn] = useState('');
  const [contentFa, setContentFa] = useState('');
  const [contentEn, setContentEn] = useState('');
  const [coverImageUrl, setCoverImageUrl] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [pinned, setPinned] = useState(false);
  const [allowComments, setAllowComments] = useState(true);
  const [mediaItems, setMediaItems] = useState<BlogMediaAttachment[]>([]);
  const [showGalleryPicker, setShowGalleryPicker] = useState(false);

  // New Cloud Media Attachment draft
  const [newMediaUrl, setNewMediaUrl] = useState('');
  const [newMediaKind, setNewMediaKind] = useState<BlogMediaKind>('audio');
  const [newMediaTitleFa, setNewMediaTitleFa] = useState('');
  const [newMediaTitleEn, setNewMediaTitleEn] = useState('');
  const [newMediaDuration, setNewMediaDuration] = useState('');
  const [newMediaCaptionFa, setNewMediaCaptionFa] = useState('');
  const [probingDraftUrl, setProbingDraftUrl] = useState(false);
  const [probedDraftKind, setProbedDraftKind] = useState<BlogMediaKind | null>(null);

  // Admin inline reply state inside moderation tab
  const [replyTargetId, setReplyTargetId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');

  useEffect(() => {
    void loadAdminPosts();
    void loadAdminComments('all');
  }, [loadAdminPosts, loadAdminComments]);

  const showToast = (msg: string) => {
    setToast(msg);
    setErrorMsg(null);
    window.setTimeout(() => setToast(null), 3200);
  };

  const pendingCommentsCount = useMemo(
    () => adminComments.filter((c) => c.status === 'pending').length,
    [adminComments]
  );

  const visibleComments = useMemo(() => {
    if (commentFilter === 'all') return adminComments;
    return adminComments.filter((c) => c.status === commentFilter);
  }, [adminComments, commentFilter]);

  const detectedDraftMedia = useMemo(() => {
    if (!newMediaUrl.trim()) return null;
    return resolveCloudMediaUrl(newMediaUrl, newMediaKind);
  }, [newMediaUrl, newMediaKind]);

  useEffect(() => {
    const cleaned = normalizePastedMediaUrl(newMediaUrl);
    if (!cleaned || !isSafeExternalMediaUrl(cleaned)) {
      setProbingDraftUrl(false);
      setProbedDraftKind(null);
      return;
    }
    const quick = resolveCloudMediaUrl(cleaned);
    if (!quick.needsMediaProbe) {
      setProbingDraftUrl(false);
      setProbedDraftKind(quick.inferredKind);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setProbingDraftUrl(true);
      fetch(`/api/blog/media/inspect?url=${encodeURIComponent(cleaned)}`, {
        signal: controller.signal,
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!data || !data.ok) return;
          const k = data.kind as BlogMediaKind;
          if (k === 'audio' || k === 'video' || k === 'image' || k === 'document') {
            setNewMediaKind(k);
            setProbedDraftKind(k);
          }
          if (typeof data.filename === 'string' && data.filename.trim()) {
            const niceTitle = data.filename
              .replace(/\.[a-z0-9]{2,5}$/i, '')
              .replace(/[_+]+/g, ' ')
              .trim();
            if (niceTitle) {
              setNewMediaTitleFa((prev) => (prev.trim() ? prev : niceTitle));
            }
          }
        })
        .catch(() => {})
        .finally(() => {
          if (!controller.signal.aborted) setProbingDraftUrl(false);
        });
    }, 220);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [newMediaUrl]);

  const resetEditor = () => {
    setEditingId(null);
    setCategory('article');
    setSlug('');
    setTitleFa('');
    setTitleEn('');
    setExcerptFa('');
    setExcerptEn('');
    setContentFa('');
    setContentEn('');
    setCoverImageUrl('');
    setTagsInput('');
    setIsPublic(true);
    setPinned(false);
    setAllowComments(true);
    setMediaItems([]);
    setNewMediaUrl('');
    setNewMediaTitleFa('');
    setNewMediaTitleEn('');
    setNewMediaDuration('');
    setNewMediaCaptionFa('');
    setErrorMsg(null);
  };

  const startEditPost = (post: AdminBlogPostItem) => {
    setEditingId(post.id);
    setCategory(post.category);
    setSlug(post.slug);
    setTitleFa(post.titleFa);
    setTitleEn(post.titleEn);
    setExcerptFa(post.excerptFa);
    setExcerptEn(post.excerptEn);
    setContentFa(post.contentFa);
    setContentEn(post.contentEn);
    setCoverImageUrl(post.coverImageUrl);
    setTagsInput(post.tags.join(', '));
    setIsPublic(post.isPublic);
    setPinned(post.pinned);
    setAllowComments(post.allowComments);
    setMediaItems(Array.isArray(post.mediaItems) ? post.mediaItems : []);
    setNewMediaUrl('');
    setNewMediaTitleFa('');
    setNewMediaTitleEn('');
    setNewMediaDuration('');
    setNewMediaCaptionFa('');
    setEditorOpen(true);
    setErrorMsg(null);
  };

  const buildDraftAttachment = (): BlogMediaAttachment | null => {
    const url = normalizePastedMediaUrl(newMediaUrl);
    if (!url) return null;
    if (!isSafeExternalMediaUrl(url)) return null;
    const resolved = resolveCloudMediaUrl(url, newMediaKind);
    const attachment: BlogMediaAttachment = {
      id: `med_${Date.now().toString(36)}`,
      kind: newMediaKind,
      provider: resolved.provider,
      titleFa:
        newMediaTitleFa.trim() ||
        newMediaTitleEn.trim() ||
        (newMediaKind === 'audio' ? 'فایل صوتی' : 'رسانه پیوست'),
      titleEn:
        newMediaTitleEn.trim() ||
        newMediaTitleFa.trim() ||
        (newMediaKind === 'audio' ? 'Audio Track' : 'Attached Media'),
      url,
    };
    const trimmedDuration = newMediaDuration.trim();
    const trimmedCaption = newMediaCaptionFa.trim();
    if (trimmedDuration) attachment.duration = trimmedDuration;
    if (trimmedCaption) {
      attachment.captionFa = trimmedCaption;
      attachment.captionEn = trimmedCaption;
    }
    return attachment;
  };

  const handleAddMediaAttachment = () => {
    const url = normalizePastedMediaUrl(newMediaUrl);
    if (!url || !isSafeExternalMediaUrl(url)) {
      setErrorMsg(
        isFa
          ? 'لطفاً یک لینک معتبر https یا http (گوگل درایو، دراپ‌باکس، ساندکلود، یوتیوب یا لینک مستقیم فایل) وارد کنید.'
          : 'Enter a valid https:// or http:// URL (Google Drive, Dropbox, SoundCloud, YouTube, or direct file link).'
      );
      return;
    }
    const attachment = buildDraftAttachment();
    if (!attachment) return;
    setMediaItems((prev) => [...prev, attachment]);
    setNewMediaUrl('');
    setNewMediaTitleFa('');
    setNewMediaTitleEn('');
    setNewMediaDuration('');
    setNewMediaCaptionFa('');
    setErrorMsg(null);
  };

  const handleSelectBlogTheme = async (themeId: BlogThemeId) => {
    if (savingThemeId) return;
    setSavingThemeId(themeId);
    setErrorMsg(null);
    const ok = await saveSiteSettings({
      ...siteSettings,
      blogTheme: themeId,
    });
    setSavingThemeId(null);
    if (!ok) {
      setErrorMsg(
        isFa
          ? 'ذخیره تم وبلاگ انجام نشد. دوباره تلاش کنید.'
          : 'Could not save blog theme. Please try again.'
      );
      return;
    }
    const picked = resolveBlogTheme(themeId);
    showToast(
      isFa
        ? `تم «${picked.nameFa}» با موفقیت برای وبلاگ فعال و ذخیره شد.`
        : `"${picked.nameEn}" blog theme applied and saved.`
    );
  };

  const handleSavePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleFa.trim() && !titleEn.trim()) {
      setErrorMsg(isFa ? 'عنوان مطلب الزامی است.' : 'Post title is required.');
      return;
    }

    // Auto-include a pasted media URL even if the admin clicked Save directly
    // without pressing "Add Cloud Media" first.
    let finalMediaItems = [...mediaItems];
    const pendingUrl = normalizePastedMediaUrl(newMediaUrl);
    if (pendingUrl) {
      if (!isSafeExternalMediaUrl(pendingUrl)) {
        setErrorMsg(
          isFa
            ? 'لینک واردشده در بخش رسانه معتبر نیست (باید با https:// یا http:// شروع شود).'
            : 'The pasted media URL is invalid (must start with https:// or http://).'
        );
        return;
      }
      const alreadyAttached = finalMediaItems.some((m) => m.url.trim() === pendingUrl);
      if (!alreadyAttached) {
        const draftAttachment = buildDraftAttachment();
        if (draftAttachment) {
          finalMediaItems = [...finalMediaItems, draftAttachment];
          setMediaItems(finalMediaItems);
        }
      }
    }

    setSaving(true);
    setErrorMsg(null);
    const tags = tagsInput
      .split(/[,،]+/)
      .map((t) => t.trim())
      .filter(Boolean);

    const payload: Partial<BlogPost> = {
      ...(editingId ? { id: editingId } : {}),
      ...(slug.trim() ? { slug: slug.trim() } : {}),
      category,
      titleFa: titleFa.trim() || titleEn.trim(),
      titleEn: titleEn.trim() || titleFa.trim(),
      excerptFa: excerptFa.trim(),
      excerptEn: excerptEn.trim(),
      contentFa: contentFa.trim(),
      contentEn: contentEn.trim(),
      coverImageUrl: normalizePastedMediaUrl(coverImageUrl),
      tags,
      mediaItems: finalMediaItems,
      isPublic,
      pinned,
      allowComments,
    };

    const res = await saveAdminPost(payload);
    setSaving(false);
    if (!res.ok) {
      setErrorMsg(res.error ?? (isFa ? 'ذخیره مطلب انجام نشد.' : 'Could not save post.'));
      return;
    }
    showToast(
      editingId
        ? isFa
          ? 'مطلب وبلاگ به‌روزرسانی شد.'
          : 'Blog post updated.'
        : isFa
          ? 'مطلب جدید با موفقیت منتشر شد.'
          : 'New blog post published.'
    );
    resetEditor();
    setEditorOpen(false);
  };

  const handleSendAdminReply = async (comment: AdminBlogCommentItem) => {
    const trimmed = replyText.trim();
    if (trimmed.length < 2) return;
    setSaving(true);
    const res = await submitAdminReply({
      postId: comment.postId,
      body: trimmed,
      parentId: comment.id,
      autoApproveParent: true,
    });
    setSaving(false);
    if (!res.ok) {
      setErrorMsg(res.error ?? (isFa ? 'ارسال پاسخ انجام نشد.' : 'Could not send reply.'));
      return;
    }
    setReplyTargetId(null);
    setReplyText('');
    showToast(
      isFa
        ? 'پاسخ ادمین ثبت و نظر کاربر نیز تأیید شد.'
        : 'Admin reply posted and member comment approved.'
    );
  };

  return (
    <div data-testid="blog-admin-manager" className="space-y-5">
      {/* Header & Sub-tab Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#050914] p-4">
        <div>
          <h3 className="text-sm font-bold text-white">
            {isFa
              ? 'مدیریت وبلاگ، محتوای ابری و گفت‌وگوی اعضا'
              : 'Blog, Cloud Drive Media & Discussion Moderation'}
          </h3>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {isFa
              ? 'مطالب، اخبار و آهنگ‌ها را با لینک گوگل درایو و درایوهای ابری منتشر کنید تا سایت سبک بماند؛ نظرات اعضای احراز هویت‌شده را تأیید یا پاسخ دهید.'
              : 'Publish articles, news, and music using Google Drive & cloud links to keep the site lightweight; moderate verified member discussions.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="admin-blog-subtab-posts"
            onClick={() => setSubTab('posts')}
            className={`min-h-[38px] rounded-xl px-3.5 text-xs font-semibold transition ${
              subTab === 'posts'
                ? 'bg-cyan-500 text-slate-950'
                : 'border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            {isFa ? `مطالب وبلاگ (${adminPosts.length})` : `Posts (${adminPosts.length})`}
          </button>
          <button
            type="button"
            data-testid="admin-blog-subtab-comments"
            onClick={() => setSubTab('comments')}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition ${
              subTab === 'comments'
                ? 'bg-emerald-500 text-slate-950'
                : 'border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>
              {isFa
                ? `نظرات و گفت‌وگو (${pendingCommentsCount} در انتظار)`
                : `Discussions (${pendingCommentsCount} pending)`}
            </span>
          </button>
          <button
            type="button"
            data-testid="admin-blog-subtab-themes"
            onClick={() => setSubTab('themes')}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition ${
              subTab === 'themes'
                ? 'bg-amber-400 text-slate-950'
                : 'border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Palette className="h-3.5 w-3.5" />
            <span>
              {isFa
                ? `تم وبلاگ (${BLOG_THEME_LIST.length})`
                : `Themes (${BLOG_THEME_LIST.length})`}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              void loadAdminPosts();
              void loadAdminComments('all');
            }}
            aria-label={isFa ? 'به‌روزرسانی' : 'Refresh'}
            className="inline-flex min-h-[38px] items-center justify-center rounded-xl border border-slate-700 bg-slate-900 px-3 text-slate-300 hover:bg-slate-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${adminLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {toast && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2.5 text-xs font-semibold text-emerald-200">
          {toast}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-xs font-semibold text-rose-200">
          {errorMsg}
        </div>
      )}

      {subTab === 'posts' ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-slate-400">
              {isFa
                ? 'لینک اشتراک‌گذاری گوگل درایو، دراپ‌باکس، وان‌درایو، یوتیوب، آپارات، ساندکلود یا فایل مستقیم را پیوست کنید.'
                : 'Attach Google Drive, Dropbox, OneDrive, YouTube, Aparat, SoundCloud, or direct file URLs.'}
            </p>
            <button
              type="button"
              data-testid="admin-blog-new-post-btn"
              onClick={() => {
                if (editorOpen && !editingId) {
                  setEditorOpen(false);
                } else {
                  resetEditor();
                  setEditorOpen(true);
                }
              }}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-500 px-4 text-xs font-bold text-slate-950 hover:bg-emerald-400"
            >
              {editorOpen && !editingId ? (
                <>
                  <X className="h-4 w-4" />
                  <span>{isFa ? 'بستن فرم' : 'Close'}</span>
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  <span>{isFa ? 'مطلب / آهنگ جدید' : 'New Post / Track'}</span>
                </>
              )}
            </button>
          </div>

          {/* Post Editor Form */}
          {editorOpen && (
            <form
              noValidate
              onSubmit={handleSavePost}
              data-testid="admin-blog-post-form"
              className="space-y-4 rounded-2xl border border-cyan-500/35 bg-[#060c1a] p-4 sm:p-5"
            >
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h4 className="text-xs font-bold text-cyan-300">
                  {editingId
                    ? isFa
                      ? 'ویرایش مطلب وبلاگ'
                      : 'Edit Blog Post'
                    : isFa
                      ? 'انتشار مطلب، خبر یا آهنگ جدید'
                      : 'Publish New Post, News, or Track'}
                </h4>
                <button
                  type="button"
                  onClick={() => {
                    resetEditor();
                    setEditorOpen(false);
                  }}
                  className="text-xs text-slate-400 hover:text-white"
                >
                  {isFa ? 'انصراف' : 'Cancel'}
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                    {isFa ? 'دسته‌بندی' : 'Category'}
                  </label>
                  <select
                    aria-label={isFa ? 'دسته‌بندی نوشته' : 'Post category'}
                    value={category}
                    onChange={(e) => setCategory(e.target.value as BlogCategoryId)}
                    className={INPUT_CLASS}
                  >
                    {(Object.keys(BLOG_CATEGORY_META) as BlogCategoryId[]).map((cat) => (
                      <option key={cat} value={cat} className="bg-slate-900 text-white">
                        {isFa ? BLOG_CATEGORY_META[cat].labelFa : BLOG_CATEGORY_META[cat].labelEn}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                    {isFa ? 'نامک لینک (Slug انگلیسی اختیاری)' : 'URL Slug (optional)'}
                  </label>
                  <input
                    aria-label={isFa ? 'نامک پیوند نوشته' : 'Post URL slug'}
                    type="text"
                    dir="ltr"
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    placeholder="my-new-track-or-post"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                    {isFa ? 'برچسب‌ها (با ویرگول جدا کنید)' : 'Tags (comma separated)'}
                  </label>
                  <input
                    aria-label={isFa ? 'برچسب‌های نوشته' : 'Post tags'}
                    type="text"
                    value={tagsInput}
                    onChange={(e) => setTagsInput(e.target.value)}
                    placeholder={isFa ? 'آهنگ, الکترونیک, خبر' : 'music, hardware, news'}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                    {isFa ? 'عنوان فارسی *' : 'Persian Title *'}
                  </label>
                  <input
                    aria-label={isFa ? 'عنوان فارسی' : 'Persian title'}
                    type="text"
                    data-testid="admin-blog-title-fa"
                    value={titleFa}
                    onChange={(e) => setTitleFa(e.target.value)}
                    placeholder="مثلاً: معرفی پلی‌لیست شبانه و اخبار جدید آزمایشگاه"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                    {isFa ? 'عنوان انگلیسی' : 'English Title'}
                  </label>
                  <input
                    aria-label={isFa ? 'عنوان انگلیسی' : 'English title'}
                    type="text"
                    dir="ltr"
                    data-testid="admin-blog-title-en"
                    value={titleEn}
                    onChange={(e) => setTitleEn(e.target.value)}
                    placeholder="e.g. Late Night Lab Playlist & Updates"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                    {isFa ? 'خلاصه کوتاه (فارسی)' : 'Short Excerpt (FA)'}
                  </label>
                  <input
                    aria-label={isFa ? 'خلاصه کوتاه فارسی' : 'Short excerpt in Persian'}
                    type="text"
                    value={excerptFa}
                    onChange={(e) => setExcerptFa(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                    {isFa ? 'خلاصه کوتاه (انگلیسی)' : 'Short Excerpt (EN)'}
                  </label>
                  <input
                    aria-label={isFa ? 'خلاصه کوتاه انگلیسی' : 'Short excerpt in English'}
                    type="text"
                    dir="ltr"
                    value={excerptEn}
                    onChange={(e) => setExcerptEn(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                    {isFa ? 'متن کامل مطلب (فارسی)' : 'Full Body (FA)'}
                  </label>
                  <textarea
                    aria-label={isFa ? 'متن کامل فارسی' : 'Full post text in Persian'}
                    rows={5}
                    data-testid="admin-blog-content-fa"
                    value={contentFa}
                    onChange={(e) => setContentFa(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                    {isFa ? 'متن کامل مطلب (انگلیسی)' : 'Full Body (EN)'}
                  </label>
                  <textarea
                    aria-label={isFa ? 'متن کامل انگلیسی' : 'Full post text in English'}
                    rows={5}
                    dir="ltr"
                    value={contentEn}
                    onChange={(e) => setContentEn(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              {/* Cover Image (Google Drive / Cloud URL or Built-in Gallery) */}
              <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-[11px] font-bold text-slate-200">
                    {isFa
                      ? 'تصویر کاور (لینک گوگل درایو / دراپ‌باکس / مستقیم یا گالری داخلی)'
                      : 'Cover Image (Google Drive / Dropbox / Direct URL or Gallery)'}
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowGalleryPicker((v) => !v)}
                    className="text-[11px] font-semibold text-cyan-400 hover:underline"
                  >
                    {showGalleryPicker
                      ? isFa
                        ? 'بستن گالری آماده'
                        : 'Hide Gallery'
                      : isFa
                        ? 'انتخاب از تصاویر آماده'
                        : 'Pick Built-in Image'}
                  </button>
                </div>
                <input
                  aria-label={isFa ? 'نشانی تصویر کاور' : 'Cover image URL'}
                  type="text"
                  dir="ltr"
                  value={coverImageUrl}
                  onChange={(e) => setCoverImageUrl(e.target.value)}
                  placeholder="https://drive.google.com/file/d/.../view"
                  className={INPUT_CLASS}
                />
                {showGalleryPicker && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {BUILTIN_COVER_GALLERY.map((asset) => (
                      <button
                        key={asset.url}
                        type="button"
                        onClick={() => {
                          setCoverImageUrl(asset.url);
                          setShowGalleryPicker(false);
                        }}
                        className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-200 hover:border-cyan-400"
                      >
                        {asset.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Cloud Drive Media Attachments Builder */}
              <div className="space-y-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3.5">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
                  <Cloud className="h-4 w-4" />
                  <span>
                    {isFa
                      ? 'پیوست محتوا از گوگل درایو و درایوهای ابری (آهنگ، ویدیو، عکس، PDF — بدون سنگین شدن سایت)'
                      : 'Attach Cloud Drive Media (Google Drive, Dropbox, OneDrive, SoundCloud, YouTube, Aparat)'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">
                  {isFa
                    ? 'در گوگل درایو دسترسی فایل را روی «Anyone with the link» بگذارید و لینک اشتراک‌گذاری را اینجا جای‌گذاری کنید. پخش‌کننده صوت/ویدیو/فایل به‌صورت خودکار و سبک ساخته می‌شود.'
                    : 'Set Google Drive sharing to "Anyone with the link" and paste the share link here. The lightweight player or download card is built automatically.'}
                </p>

                <div className="grid gap-2.5 sm:grid-cols-4">
                  <div className="sm:col-span-3">
                    <input
                      aria-label={isFa ? 'نشانی رسانه پیوست' : 'Attached media URL'}
                      type="text"
                      inputMode="url"
                      dir="ltr"
                      data-testid="admin-blog-media-url"
                      value={newMediaUrl}
                      onChange={(e) => {
                        const val = e.target.value;
                        setNewMediaUrl(val);
                        const cleaned = normalizePastedMediaUrl(val);
                        if (cleaned && isSafeExternalMediaUrl(cleaned)) {
                          const guessed = resolveCloudMediaUrl(cleaned);
                          if (
                            guessed.inferredKind === 'audio' ||
                            guessed.inferredKind === 'video' ||
                            guessed.inferredKind === 'image'
                          ) {
                            setNewMediaKind(guessed.inferredKind);
                          }
                        }
                      }}
                      placeholder="https://drive.google.com/file/d/.../view  |  Dropbox  |  SoundCloud  |  لینک مستقیم .mp3"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <select
                      aria-label={isFa ? 'نوع رسانه پیوست' : 'Attached media type'}
                      value={newMediaKind}
                      onChange={(e) => setNewMediaKind(e.target.value as BlogMediaKind)}
                      className={INPUT_CLASS}
                    >
                      <option value="audio" className="bg-slate-900">
                        {isFa ? 'آهنگ / صوت' : 'Audio / Music'}
                      </option>
                      <option value="video" className="bg-slate-900">
                        {isFa ? 'ویدیو' : 'Video'}
                      </option>
                      <option value="image" className="bg-slate-900">
                        {isFa ? 'تصویر' : 'Image'}
                      </option>
                      <option value="document" className="bg-slate-900">
                        {isFa ? 'فایل / PDF' : 'Document / PDF'}
                      </option>
                      <option value="link" className="bg-slate-900">
                        {isFa ? 'لینک ابری' : 'Cloud Link'}
                      </option>
                    </select>
                  </div>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-3">
                  <input
                    aria-label={isFa ? 'عنوان رسانه به فارسی' : 'Media title in Persian'}
                    type="text"
                    data-testid="admin-blog-media-title"
                    value={newMediaTitleFa}
                    onChange={(e) => setNewMediaTitleFa(e.target.value)}
                    placeholder={isFa ? 'عنوان آهنگ یا فایل (فارسی)' : 'Track / File Title (FA)'}
                    className={INPUT_CLASS}
                  />
                  <input
                    aria-label={isFa ? 'عنوان رسانه به انگلیسی' : 'Media title in English'}
                    type="text"
                    dir="ltr"
                    value={newMediaTitleEn}
                    onChange={(e) => setNewMediaTitleEn(e.target.value)}
                    placeholder={isFa ? 'عنوان انگلیسی (اختیاری)' : 'English Title (optional)'}
                    className={INPUT_CLASS}
                  />
                  <input
                    aria-label={isFa ? 'مدت زمان رسانه' : 'Media duration'}
                    type="text"
                    dir="ltr"
                    value={newMediaDuration}
                    onChange={(e) => setNewMediaDuration(e.target.value)}
                    placeholder={isFa ? 'مدت زمان (مثلاً 03:45)' : 'Duration (e.g. 03:45)'}
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] text-slate-300">
                    {detectedDraftMedia && (
                      <span
                        className={
                          detectedDraftMedia.safe ? 'text-emerald-300' : 'text-rose-300'
                        }
                      >
                        {detectedDraftMedia.safe
                          ? probingDraftUrl
                            ? isFa
                              ? `سرویس ${detectedDraftMedia.providerLabelFa} · در حال بررسی خودکار نوع فایل برای پخش داخل سایت...`
                              : `${detectedDraftMedia.providerLabelEn} · Inspecting media format for on-site player...`
                            : isFa
                              ? `${detectedDraftMedia.providerLabelFa}${
                                  probedDraftKind === 'audio'
                                    ? ' · فایل صوتی شناسایی شد (آماده پخش در مدیا پلیر)'
                                    : probedDraftKind === 'video'
                                      ? ' · ویدیو شناسایی شد (آماده پخش در مدیا پلیر)'
                                      : probedDraftKind === 'image'
                                        ? ' · تصویر شناسایی شد'
                                        : probedDraftKind === 'document'
                                          ? ' · فایل پیش‌نمایش‌دار شناسایی شد'
                                          : ''
                                } · با زدن «افزودن» یا «ذخیره مطلب» پیوست می‌شود`
                              : `Detected: ${detectedDraftMedia.providerLabelEn} (${probedDraftKind ?? newMediaKind}) · attaches on Add or Save`
                          : isFa
                            ? 'لینک معتبر https نیست'
                            : 'Invalid https URL'}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    data-testid="admin-blog-add-media-btn"
                    onClick={handleAddMediaAttachment}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-3.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/30"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{isFa ? 'افزودن به پیوست‌های مطلب' : 'Add Cloud Media'}</span>
                  </button>
                </div>

                {mediaItems.length > 0 && (
                  <div className="space-y-2.5 border-t border-slate-800 pt-3">
                    {mediaItems.map((m) => (
                      <div key={m.id} className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="flex items-center gap-1.5 font-semibold text-white">
                            {m.kind === 'audio' ? (
                              <Music className="h-3.5 w-3.5 text-emerald-400" />
                            ) : m.kind === 'video' ? (
                              <Film className="h-3.5 w-3.5 text-cyan-400" />
                            ) : m.kind === 'image' ? (
                              <ImageIcon className="h-3.5 w-3.5 text-sky-400" />
                            ) : m.kind === 'document' ? (
                              <FileText className="h-3.5 w-3.5 text-amber-400" />
                            ) : (
                              <Link2 className="h-3.5 w-3.5 text-slate-400" />
                            )}
                            <span>{isFa ? m.titleFa : m.titleEn}</span>
                            <span className="text-[10px] text-slate-400">({m.provider})</span>
                          </span>
                          <div className="flex items-center gap-1.5">
                            <select
                              aria-label={isFa ? 'نوع پخش‌کننده' : 'Player type'}
                              value={m.kind}
                              onChange={(e) => {
                                const nextKind = e.target.value as BlogMediaKind;
                                setMediaItems((prev) =>
                                  prev.map((x) => (x.id === m.id ? { ...x, kind: nextKind } : x))
                                );
                              }}
                              className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-200"
                            >
                              <option value="audio">{isFa ? 'صوت / آهنگ' : 'Audio'}</option>
                              <option value="video">{isFa ? 'ویدیو' : 'Video'}</option>
                              <option value="image">{isFa ? 'تصویر' : 'Image'}</option>
                              <option value="document">{isFa ? 'پیش‌نمایش فایل' : 'Document'}</option>
                              <option value="link">{isFa ? 'لینک' : 'Link'}</option>
                            </select>
                            <button
                              type="button"
                              onClick={() =>
                                setMediaItems((prev) => prev.filter((x) => x.id !== m.id))
                              }
                              className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-500/15"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                        <BlogCloudMediaPlayer item={m} isFa={isFa} />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Visibility & Discussion Toggles */}
              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-200">
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={isPublic}
                    onChange={(e) => setIsPublic(e.target.checked)}
                    className="h-4 w-4 accent-emerald-500"
                  />
                  <span>{isFa ? 'انتشار عمومی در وبلاگ' : 'Published publicly'}</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={pinned}
                    onChange={(e) => setPinned(e.target.checked)}
                    className="h-4 w-4 accent-amber-400"
                  />
                  <span>{isFa ? 'پین در بالای وبلاگ' : 'Pinned at top'}</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={allowComments}
                    onChange={(e) => setAllowComments(e.target.checked)}
                    className="h-4 w-4 accent-cyan-400"
                  />
                  <span>
                    {isFa ? 'فعال بودن نظرات و گفت‌وگو (با تأیید ادمین)' : 'Allow moderated comments'}
                  </span>
                </label>
              </div>

              {errorMsg && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-xs font-semibold text-rose-200">
                  {errorMsg}
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-slate-800 pt-3">
                <button
                  type="submit"
                  disabled={saving}
                  data-testid="admin-blog-save-post-btn"
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-emerald-500 px-5 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  <span>
                    {saving
                      ? isFa
                        ? 'در حال ذخیره...'
                        : 'Saving...'
                      : editingId
                        ? isFa
                          ? 'ذخیره تغییرات مطلب'
                          : 'Save Changes'
                        : isFa
                          ? 'انتشار مطلب در وبلاگ'
                          : 'Publish Post'}
                  </span>
                </button>
              </div>
            </form>
          )}

          {/* Existing Posts List */}
          {adminPosts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 py-10 text-center text-xs text-slate-400">
              {isFa
                ? 'هنوز مطلبی ثبت نکرده‌اید. روی «مطلب / آهنگ جدید» کلیک کنید.'
                : 'No blog posts yet. Click "New Post / Track" to publish your first entry.'}
            </div>
          ) : (
            <div className="space-y-2.5">
              {adminPosts.map((post) => (
                <div
                  key={post.id}
                  className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-[#050914] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                      {post.pinned && <Pin className="h-3 w-3 text-amber-400" />}
                      <span className="font-semibold text-cyan-300">
                        {isFa
                          ? BLOG_CATEGORY_META[post.category].labelFa
                          : BLOG_CATEGORY_META[post.category].labelEn}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          post.isPublic ? 'text-emerald-400' : 'text-amber-400'
                        }
                      >
                        {post.isPublic
                          ? isFa
                            ? 'منتشرشده'
                            : 'Published'
                          : isFa
                            ? 'پیش‌نویس'
                            : 'Draft'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {isFa
                          ? `${post.mediaItems.length} رسانه ابری`
                          : `${post.mediaItems.length} cloud media`}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {isFa
                          ? `${post.approvedCommentCount ?? 0} تأییدشده / ${post.pendingCommentCount ?? 0} در انتظار`
                          : `${post.approvedCommentCount ?? 0} approved / ${post.pendingCommentCount ?? 0} pending`}
                      </span>
                    </div>
                    <h4 className="truncate text-sm font-bold text-white">
                      {isFa ? post.titleFa : post.titleEn}
                    </h4>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => startEditPost(post)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-3 text-xs font-semibold text-slate-200 hover:bg-slate-800"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>{isFa ? 'ویرایش' : 'Edit'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await saveAdminPost({ ...post, isPublic: !post.isPublic });
                        showToast(
                          post.isPublic
                            ? isFa
                              ? 'مطلب به پیش‌نویس منتقل شد.'
                              : 'Moved to draft.'
                            : isFa
                              ? 'مطلب منتشر شد.'
                              : 'Post published.'
                        );
                      }}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-xs text-slate-300 hover:bg-slate-800"
                      title={post.isPublic ? 'Hide' : 'Publish'}
                    >
                      {post.isPublic ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await deleteAdminPost(post.id);
                        if (ok) {
                          showToast(isFa ? 'مطلب حذف شد.' : 'Post deleted.');
                        }
                      }}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 text-xs text-rose-300 hover:bg-rose-500/20"
                      title={isFa ? 'حذف' : 'Delete'}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : subTab === 'themes' ? (
        /* ===================== BLOG THEME STUDIO (8 THEMES) ===================== */
        <div data-testid="admin-blog-themes-panel" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/25 bg-[#060c1a] p-4">
            <div>
              <h4 className="text-xs font-bold text-amber-300">
                {isFa
                  ? `تم فعال فعلی: ${activeBlogTheme.nameFa}`
                  : `Active Blog Theme: ${activeBlogTheme.nameEn}`}
              </h4>
              <p className="mt-1 text-[11px] text-slate-400">
                {isFa
                  ? 'یکی از ۸ تم اختصاصی زیر را انتخاب کنید تا ظاهر، رنگ‌بندی، کارت‌ها و پلیر موزیک وبلاگ به‌صورت آنی برای همه بازدیدکنندگان تغییر کند.'
                  : 'Pick any of the 8 curated themes below to instantly update the blog mood, cards, backdrop glow, and audio player for every visitor.'}
              </p>
            </div>
            <button
              type="button"
              data-testid="admin-blog-preview-theme-btn"
              onClick={() => {
                closeAdminModal();
                openBlogView();
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>{isFa ? 'مشاهده وبلاگ با این تم' : 'Preview Blog'}</span>
            </button>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            {BLOG_THEME_LIST.map((themeItem) => {
              const isSelected = activeBlogTheme.id === themeItem.id;
              const isBusy = savingThemeId === themeItem.id;
              const [c1, c2] = themeItem.previewSwatches;
              return (
                <button
                  key={themeItem.id}
                  type="button"
                  disabled={Boolean(savingThemeId)}
                  data-testid={`admin-blog-theme-card-${themeItem.id}`}
                  aria-pressed={isSelected}
                  onClick={() => void handleSelectBlogTheme(themeItem.id)}
                  className={`group flex flex-col overflow-hidden rounded-2xl border text-start transition-all ${
                    isSelected
                      ? 'border-amber-400 bg-amber-500/10 ring-2 ring-amber-400/35'
                      : 'border-slate-800 bg-[#050914] hover:border-slate-600 hover:bg-[#091124]'
                  } disabled:opacity-70`}
                >
                  {/* Live Miniature Blog UI Mockup */}
                  <div
                    className="relative h-32 w-full overflow-hidden border-b border-white/10 p-3"
                    style={{ backgroundColor: themeItem.previewBg }}
                  >
                    {/* Ambient glow blobs matching the theme */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-6 end-4 h-20 w-20 rounded-full opacity-35 blur-2xl"
                      style={{ backgroundColor: c1 }}
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -bottom-6 start-4 h-20 w-20 rounded-full opacity-30 blur-2xl"
                      style={{ backgroundColor: c2 }}
                    />

                    {/* Mini header strip */}
                    <div className="relative z-10 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: c1 }}
                        />
                        <span
                          className="h-2 w-14 rounded-full opacity-80"
                          style={{ backgroundColor: c2 }}
                        />
                      </div>
                      <div className="flex items-center gap-1">
                        {themeItem.previewSwatches.map((swatch, idx) => (
                          <span
                            key={`${themeItem.id}-sw-${idx}`}
                            className="h-3 w-3 rounded-full border border-white/25 shadow-sm"
                            style={{ backgroundColor: swatch }}
                          />
                        ))}
                      </div>
                    </div>

                    {/* Mini Hero + Audio Strip + Cards */}
                    <div className="relative z-10 mt-2.5 grid grid-cols-3 gap-2">
                      <div
                        className="col-span-2 rounded-lg border border-white/10 p-2 shadow-sm"
                        style={{ backgroundColor: themeItem.previewCard }}
                      >
                        <div
                          className="h-2 w-3/4 rounded-full"
                          style={{ backgroundColor: c1 }}
                        />
                        <div className="mt-1.5 h-1.5 w-full rounded-full bg-white/20" />
                        <div className="mt-1 h-1.5 w-2/3 rounded-full bg-white/15" />
                        {/* Mini audio player bar */}
                        <div className="mt-2 flex items-center gap-1.5 rounded-md bg-black/25 px-1.5 py-1">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: c1 }}
                          />
                          <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/15">
                            <div
                              className="h-full w-3/5 rounded-full"
                              style={{ backgroundColor: c2 }}
                            />
                          </div>
                        </div>
                      </div>
                      <div
                        className="flex flex-col justify-between rounded-lg border border-white/10 p-2"
                        style={{ backgroundColor: themeItem.previewCard }}
                      >
                        <div
                          className="h-8 w-full rounded-md opacity-75"
                          style={{
                            background: `linear-gradient(135deg, ${c1}, ${c2})`,
                          }}
                        />
                        <div className="h-1.5 w-4/5 rounded-full bg-white/25" />
                        <div className="h-1.5 w-1/2 rounded-full bg-white/15" />
                      </div>
                    </div>
                  </div>

                  {/* Theme Meta & Status */}
                  <div className="flex flex-1 items-start justify-between gap-2 p-3.5">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-white">
                          {isFa ? themeItem.nameFa : themeItem.nameEn}
                        </span>
                        <span className="text-[10px] font-medium text-slate-400">
                          {isFa ? themeItem.nameEn : themeItem.nameFa}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] leading-5 text-slate-400">
                        {isFa ? themeItem.taglineFa : themeItem.taglineEn}
                      </p>
                    </div>

                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                        isSelected
                          ? 'bg-amber-400 text-slate-950'
                          : 'border border-slate-700 bg-slate-900 text-slate-300 group-hover:border-slate-500'
                      }`}
                    >
                      {isBusy ? (
                        <RefreshCw className="h-3 w-3 animate-spin" />
                      ) : isSelected ? (
                        <Check className="h-3 w-3" />
                      ) : null}
                      <span>
                        {isBusy
                          ? isFa
                            ? 'ذخیره...'
                            : 'Saving...'
                          : isSelected
                            ? isFa
                              ? 'فعال'
                              : 'Active'
                            : isFa
                              ? 'انتخاب'
                              : 'Apply'}
                      </span>
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        /* ===================== COMMENTS MODERATION & ADMIN REPLIES ===================== */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {(['pending', 'approved', 'rejected', 'all'] as const).map((st) => {
              const count =
                st === 'all'
                  ? adminComments.length
                  : adminComments.filter((c) => c.status === st).length;
              const label =
                st === 'pending'
                  ? isFa
                    ? `در انتظار تأیید (${count})`
                    : `Pending (${count})`
                  : st === 'approved'
                    ? isFa
                      ? `تأییدشده (${count})`
                      : `Approved (${count})`
                    : st === 'rejected'
                      ? isFa
                        ? `ردشده (${count})`
                        : `Rejected (${count})`
                      : isFa
                        ? `همه (${count})`
                        : `All (${count})`;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setCommentFilter(st)}
                  className={`min-h-[36px] rounded-xl px-3 text-xs font-semibold transition ${
                    commentFilter === st
                      ? 'bg-emerald-500 text-slate-950'
                      : 'border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {visibleComments.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 py-10 text-center text-xs text-slate-400">
              {isFa
                ? 'نظری در این فیلتر وجود ندارد.'
                : 'No comments in this filter.'}
            </div>
          ) : (
            <div className="space-y-3">
              {visibleComments.map((comment) => (
                <div
                  key={comment.id}
                  data-testid={`admin-blog-comment-${comment.id}`}
                  className="space-y-3 rounded-xl border border-slate-800 bg-[#050914] p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-white">{comment.authorName}</span>
                      {comment.authorEmail && (
                        <>
                          <span className="text-slate-600">·</span>
                          <span dir="ltr" className="font-mono text-[11px] text-slate-400">
                            {comment.authorEmail}
                          </span>
                        </>
                      )}
                      <span className="text-slate-600">·</span>
                      <span
                        className={`font-semibold ${
                          comment.authorRole === 'admin'
                            ? 'text-cyan-300'
                            : comment.status === 'approved'
                              ? 'text-emerald-400'
                              : comment.status === 'rejected'
                                ? 'text-rose-400'
                                : 'text-amber-300'
                        }`}
                      >
                        {comment.authorRole === 'admin'
                          ? isFa
                            ? 'مدیر سایت'
                            : 'Admin'
                          : comment.status === 'approved'
                            ? isFa
                              ? 'تأییدشده'
                              : 'Approved'
                            : comment.status === 'rejected'
                              ? isFa
                                ? 'ردشده'
                                : 'Rejected'
                              : isFa
                                ? 'در انتظار تأیید'
                                : 'Pending'}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] tabular-nums text-slate-500">
                      {new Date(comment.createdAt).toLocaleString(isFa ? 'fa-IR' : 'en-GB')}
                    </span>
                  </div>

                  <p className="text-[11px] text-cyan-300/85">
                    {isFa ? 'مطلب: ' : 'Post: '}
                    {isFa
                      ? comment.postTitleFa || comment.postTitleEn
                      : comment.postTitleEn || comment.postTitleFa}
                    {comment.parentId && (
                      <span className="ms-2 text-slate-400">
                        ({isFa ? 'پاسخ در گفتگو' : 'Threaded reply'})
                      </span>
                    )}
                  </p>

                  <p className="whitespace-pre-wrap rounded-xl border border-slate-800/80 bg-slate-950/70 p-3 text-xs leading-relaxed text-slate-200">
                    {comment.body}
                  </p>

                  <div className="flex flex-wrap items-center gap-2">
                    {comment.status !== 'approved' && (
                      <button
                        type="button"
                        data-testid={`admin-approve-comment-${comment.id}`}
                        onClick={async () => {
                          const ok = await moderateComment(comment.id, 'approved');
                          if (ok) {
                            showToast(isFa ? 'نظر تأیید و منتشر شد.' : 'Comment approved.');
                          }
                        }}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-emerald-500 px-3 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>{isFa ? 'تأیید انتشار' : 'Approve'}</span>
                      </button>
                    )}

                    {comment.status !== 'rejected' && comment.authorRole !== 'admin' && (
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await moderateComment(comment.id, 'rejected');
                          if (ok) {
                            showToast(isFa ? 'نظر رد شد.' : 'Comment rejected.');
                          }
                        }}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 text-xs font-semibold text-amber-300 hover:bg-amber-500/20"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>{isFa ? 'رد کردن' : 'Reject'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      data-testid={`admin-reply-toggle-${comment.id}`}
                      onClick={() => {
                        setReplyTargetId((cur) => (cur === comment.id ? null : comment.id));
                        setReplyText('');
                      }}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/20"
                    >
                      <Reply className="h-3.5 w-3.5" />
                      <span>{isFa ? 'پاسخ و گفت‌وگو به عنوان ادمین' : 'Reply as Admin'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await deleteAdminComment(comment.id);
                        if (ok) {
                          showToast(isFa ? 'نظر حذف شد.' : 'Comment deleted.');
                        }
                      }}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{isFa ? 'حذف' : 'Delete'}</span>
                    </button>
                  </div>

                  {replyTargetId === comment.id && (
                    <div className="flex flex-col gap-2 border-t border-slate-800 pt-3 sm:flex-row">
                      <label className="sr-only" htmlFor={`admin-reply-input-${comment.id}`}>
                        {isFa ? `پاسخ به ${comment.authorName}` : `Reply to ${comment.authorName}`}
                      </label>
                      <input
                        id={`admin-reply-input-${comment.id}`}
                        type="text"
                        data-testid={`admin-reply-input-${comment.id}`}
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder={
                          isFa
                            ? `پاسخ رسمی ادمین به ${comment.authorName}...`
                            : `Official admin reply to ${comment.authorName}...`
                        }
                        className={`${INPUT_CLASS} flex-1`}
                      />
                      <button
                        type="button"
                        disabled={saving || replyText.trim().length < 2}
                        data-testid={`admin-reply-submit-${comment.id}`}
                        onClick={() => void handleSendAdminReply(comment)}
                        className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-cyan-500 px-4 text-xs font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>
                          {isFa ? 'ارسال پاسخ و تأیید' : 'Send & Approve'}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
