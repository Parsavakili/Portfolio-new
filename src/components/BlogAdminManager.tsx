import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Cloud,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  Film,
  Image as ImageIcon,
  Link2,
  MessageSquare,
  Music,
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
  BLOG_CATEGORY_META,
  isSafeExternalMediaUrl,
  resolveCloudMediaUrl,
} from '../blog/cloudMedia';
import {
  useBlogStore,
  type AdminBlogCommentItem,
  type AdminBlogPostItem,
} from '../store/useBlogStore';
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

  const [subTab, setSubTab] = useState<'posts' | 'comments'>('posts');
  const [commentFilter, setCommentFilter] = useState<BlogCommentStatus | 'all'>('pending');
  const [toast, setToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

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
    setEditorOpen(true);
    setErrorMsg(null);
  };

  const handleAddMediaAttachment = () => {
    const url = newMediaUrl.trim();
    if (!url || !isSafeExternalMediaUrl(url)) {
      setErrorMsg(
        isFa
          ? 'لطفاً یک لینک معتبر https از گوگل درایو، دراپ‌باکس، وان‌درایو، ساندکلود، یوتیوب یا فایل مستقیم وارد کنید.'
          : 'Enter a valid https:// URL from Google Drive, Dropbox, OneDrive, SoundCloud, YouTube, or direct CDN.'
      );
      return;
    }
    const resolved = resolveCloudMediaUrl(url, newMediaKind);
    const attachment: BlogMediaAttachment = {
      id: `med_${Date.now().toString(36)}`,
      kind: newMediaKind,
      provider: resolved.provider,
      titleFa:
        newMediaTitleFa.trim() ||
        newMediaTitleEn.trim() ||
        (newMediaKind === 'audio' ? 'فایل صوتی ابری' : 'رسانه ابری'),
      titleEn:
        newMediaTitleEn.trim() ||
        newMediaTitleFa.trim() ||
        (newMediaKind === 'audio' ? 'Cloud Audio Track' : 'Cloud Media'),
      url,
      duration: newMediaDuration.trim() || undefined,
      captionFa: newMediaCaptionFa.trim() || undefined,
      captionEn: newMediaCaptionFa.trim() || undefined,
    };
    setMediaItems((prev) => [...prev, attachment]);
    setNewMediaUrl('');
    setNewMediaTitleFa('');
    setNewMediaTitleEn('');
    setNewMediaDuration('');
    setNewMediaCaptionFa('');
    setErrorMsg(null);
  };

  const handleSavePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleFa.trim() && !titleEn.trim()) {
      setErrorMsg(isFa ? 'عنوان مطلب الزامی است.' : 'Post title is required.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    const tags = tagsInput
      .split(/[,،]+/)
      .map((t) => t.trim())
      .filter(Boolean);

    const payload: Partial<BlogPost> = {
      id: editingId ?? undefined,
      slug: slug.trim() || undefined,
      category,
      titleFa: titleFa.trim() || titleEn.trim(),
      titleEn: titleEn.trim() || titleFa.trim(),
      excerptFa: excerptFa.trim(),
      excerptEn: excerptEn.trim(),
      contentFa: contentFa.trim(),
      contentEn: contentEn.trim(),
      coverImageUrl: coverImageUrl.trim(),
      tags,
      mediaItems,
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
                      type="url"
                      dir="ltr"
                      data-testid="admin-blog-media-url"
                      value={newMediaUrl}
                      onChange={(e) => setNewMediaUrl(e.target.value)}
                      placeholder="https://drive.google.com/file/d/.../view  |  Dropbox  |  OneDrive  |  SoundCloud  |  .mp3"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <select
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
                    type="text"
                    data-testid="admin-blog-media-title"
                    value={newMediaTitleFa}
                    onChange={(e) => setNewMediaTitleFa(e.target.value)}
                    placeholder={isFa ? 'عنوان آهنگ یا فایل (فارسی)' : 'Track / File Title (FA)'}
                    className={INPUT_CLASS}
                  />
                  <input
                    type="text"
                    dir="ltr"
                    value={newMediaTitleEn}
                    onChange={(e) => setNewMediaTitleEn(e.target.value)}
                    placeholder={isFa ? 'عنوان انگلیسی (اختیاری)' : 'English Title (optional)'}
                    className={INPUT_CLASS}
                  />
                  <input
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
                          ? isFa
                            ? `سرویس شناسایی‌شده: ${detectedDraftMedia.providerLabelFa}`
                            : `Detected provider: ${detectedDraftMedia.providerLabelEn}`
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
                        <div className="flex items-center justify-between gap-2 text-xs">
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
                      <input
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
