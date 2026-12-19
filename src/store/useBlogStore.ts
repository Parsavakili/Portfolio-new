import { create } from 'zustand';
import type {
  BlogComment,
  BlogCommentStatus,
  BlogPost,
} from '../blog/blogTypes';
import { parseAppRoute } from '../utils/routing';
import { useSiteSettingsStore } from './useSiteSettingsStore';

const BLOG_POSTS_CACHE_KEY = 'pv_public_blog_posts_v1';

function readCachedBlogPosts(): BlogPost[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.sessionStorage.getItem(BLOG_POSTS_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as BlogPost[]) : [];
  } catch {
    return [];
  }
}

function writeCachedBlogPosts(posts: BlogPost[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(BLOG_POSTS_CACHE_KEY, JSON.stringify(posts));
  } catch {
    // Ignore storage quota/privacy errors
  }
}

function getInitialSelectedBlogSlug(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return parseAppRoute(
      window.location.pathname,
      window.location.search,
      window.location.hash
    ).blogSlug;
  } catch {
    return null;
  }
}

export interface AdminBlogPostItem extends BlogPost {
  pendingCommentCount?: number;
}

export interface AdminBlogCommentItem extends BlogComment {
  postTitleFa?: string;
  postTitleEn?: string;
}

interface BlogStoreState {
  posts: BlogPost[];
  postsLoaded: boolean;
  loadingPosts: boolean;
  selectedPostSlug: string | null;
  commentsByPost: Record<string, BlogComment[]>;
  loadingComments: boolean;
  adminPosts: AdminBlogPostItem[];
  adminComments: AdminBlogCommentItem[];
  adminLoading: boolean;
  error: string | null;

  setSelectedPostSlug: (slug: string | null) => void;
  loadPublicPosts: () => Promise<void>;
  loadPostComments: (postId: string, customerToken?: string | null) => Promise<void>;
  submitMemberComment: (input: {
    postId: string;
    body: string;
    parentId?: string | null;
    customerToken: string;
    isFa?: boolean;
  }) => Promise<{ ok: boolean; error?: string; comment?: BlogComment }>;

  loadAdminPosts: () => Promise<void>;
  saveAdminPost: (
    draft: Partial<BlogPost>
  ) => Promise<{ ok: boolean; error?: string; post?: BlogPost }>;
  deleteAdminPost: (id: string) => Promise<boolean>;
  loadAdminComments: (status?: BlogCommentStatus | 'all') => Promise<void>;
  moderateComment: (
    id: string,
    status: BlogCommentStatus,
    moderationNote?: string
  ) => Promise<boolean>;
  submitAdminReply: (input: {
    postId: string;
    body: string;
    parentId?: string | null;
    autoApproveParent?: boolean;
  }) => Promise<{ ok: boolean; error?: string; comment?: BlogComment }>;
  deleteAdminComment: (id: string) => Promise<boolean>;
}

async function parseJsonSafe<T>(res: Response): Promise<T | null> {
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

function adminBlogHeaders(withJson = false): Record<string, string> {
  const headers: Record<string, string> = {};
  if (withJson) headers['Content-Type'] = 'application/json';
  const token = useSiteSettingsStore.getState().sessionToken;
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

const initialCachedPosts = readCachedBlogPosts();

export const useBlogStore = create<BlogStoreState>((set, get) => ({
  posts: initialCachedPosts,
  postsLoaded: initialCachedPosts.length > 0,
  loadingPosts: false,
  selectedPostSlug: getInitialSelectedBlogSlug(),
  commentsByPost: {},
  loadingComments: false,
  adminPosts: [],
  adminComments: [],
  adminLoading: false,
  error: null,

  setSelectedPostSlug: (slug) => set({ selectedPostSlug: slug }),

  loadPublicPosts: async () => {
    set({ loadingPosts: true, error: null });
    try {
      const res = await fetch('/api/blog/posts', { cache: 'no-store' });
      const data = await parseJsonSafe<{ posts?: BlogPost[]; error?: string }>(res);
      if (!res.ok) {
        set({
          loadingPosts: false,
          postsLoaded: true,
          error: data?.error ?? 'Could not load blog posts.',
        });
        return;
      }
      const nextPosts = Array.isArray(data?.posts) ? data.posts : [];
      writeCachedBlogPosts(nextPosts);
      set({
        posts: nextPosts,
        postsLoaded: true,
        loadingPosts: false,
      });
    } catch {
      set({
        loadingPosts: false,
        postsLoaded: true,
        error: 'Network error loading blog posts.',
      });
    }
  },

  loadPostComments: async (postId, customerToken) => {
    set({ loadingComments: true });
    try {
      const headers: Record<string, string> = {};
      if (customerToken) {
        headers.Authorization = `Bearer ${customerToken}`;
      }
      const res = await fetch(
        `/api/blog/posts/${encodeURIComponent(postId)}/comments`,
        { headers, cache: 'no-store' }
      );
      const data = await parseJsonSafe<{
        postId?: string;
        comments?: BlogComment[];
      }>(res);
      if (!res.ok || !Array.isArray(data?.comments)) {
        set({ loadingComments: false });
        return;
      }
      set((state) => ({
        loadingComments: false,
        commentsByPost: {
          ...state.commentsByPost,
          [data.postId ?? postId]: data.comments!,
        },
      }));
    } catch {
      set({ loadingComments: false });
    }
  },

  submitMemberComment: async ({ postId, body, parentId, customerToken, isFa }) => {
    try {
      const res = await fetch(
        `/api/blog/posts/${encodeURIComponent(postId)}/comments`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${customerToken}`,
          },
          body: JSON.stringify({
            body: body.trim(),
            parentId: parentId || null,
          }),
        }
      );
      const data = await parseJsonSafe<{
        comment?: BlogComment;
        error?: string;
      }>(res);
      if (!res.ok || !data?.comment) {
        return {
          ok: false,
          error:
            data?.error ??
            (isFa ? 'ارسال نظر انجام نشد.' : 'Could not submit comment.'),
        };
      }
      const created = data.comment;
      set((state) => ({
        commentsByPost: {
          ...state.commentsByPost,
          [created.postId]: [...(state.commentsByPost[created.postId] ?? []), created],
        },
      }));
      return { ok: true, comment: created };
    } catch {
      return {
        ok: false,
        error: isFa ? 'خطای شبکه هنگام ارسال نظر.' : 'Network error submitting comment.',
      };
    }
  },

  loadAdminPosts: async () => {
    set({ adminLoading: true });
    try {
      const res = await fetch('/api/blog/admin/posts', {
        credentials: 'include',
        headers: adminBlogHeaders(),
        cache: 'no-store',
      });
      const data = await parseJsonSafe<{ posts?: AdminBlogPostItem[] }>(res);
      set({
        adminPosts: res.ok && Array.isArray(data?.posts) ? data.posts : get().adminPosts,
        adminLoading: false,
      });
    } catch {
      set({ adminLoading: false });
    }
  },

  saveAdminPost: async (draft) => {
    try {
      const res = await fetch('/api/blog/admin/posts', {
        method: 'POST',
        credentials: 'include',
        headers: adminBlogHeaders(true),
        body: JSON.stringify(draft),
      });
      const data = await parseJsonSafe<{
        post?: BlogPost;
        error?: string;
        detail?: string[];
      }>(res);
      if (!res.ok || !data?.post) {
        const detailSuffix =
          Array.isArray(data?.detail) && data.detail[0] ? ` (${data.detail[0]})` : '';
        return {
          ok: false,
          error: `${data?.error ?? 'Could not save post.'}${detailSuffix}`,
        };
      }
      await Promise.all([get().loadAdminPosts(), get().loadPublicPosts()]);
      return { ok: true, post: data.post };
    } catch {
      return { ok: false, error: 'Network error saving post.' };
    }
  },

  deleteAdminPost: async (id) => {
    try {
      const res = await fetch(`/api/blog/admin/posts/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: adminBlogHeaders(),
      });
      if (!res.ok) return false;
      await Promise.all([get().loadAdminPosts(), get().loadPublicPosts()]);
      return true;
    } catch {
      return false;
    }
  },

  loadAdminComments: async (status = 'all') => {
    set({ adminLoading: true });
    try {
      const query = status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
      const res = await fetch(`/api/blog/admin/comments${query}`, {
        credentials: 'include',
        headers: adminBlogHeaders(),
        cache: 'no-store',
      });
      const data = await parseJsonSafe<{ comments?: AdminBlogCommentItem[] }>(res);
      set({
        adminComments:
          res.ok && Array.isArray(data?.comments) ? data.comments : get().adminComments,
        adminLoading: false,
      });
    } catch {
      set({ adminLoading: false });
    }
  },

  moderateComment: async (id, status, moderationNote) => {
    try {
      const res = await fetch(`/api/blog/admin/comments/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: adminBlogHeaders(true),
        body: JSON.stringify({ status, moderationNote }),
      });
      if (!res.ok) return false;
      set((state) => ({
        adminComments: state.adminComments.map((c) =>
          c.id === id ? { ...c, status, moderationNote } : c
        ),
      }));
      void get().loadPublicPosts();
      void get().loadAdminPosts();
      return true;
    } catch {
      return false;
    }
  },

  submitAdminReply: async ({ postId, body, parentId, autoApproveParent = true }) => {
    try {
      const res = await fetch(
        `/api/blog/admin/posts/${encodeURIComponent(postId)}/comments`,
        {
          method: 'POST',
          credentials: 'include',
          headers: adminBlogHeaders(true),
          body: JSON.stringify({
            body: body.trim(),
            parentId: parentId || null,
            autoApproveParent,
          }),
        }
      );
      const data = await parseJsonSafe<{
        comment?: BlogComment;
        error?: string;
      }>(res);
      if (!res.ok || !data?.comment) {
        return { ok: false, error: data?.error ?? 'Could not post reply.' };
      }
      const created = data.comment;
      set((state) => ({
        commentsByPost: {
          ...state.commentsByPost,
          [created.postId]: [...(state.commentsByPost[created.postId] ?? []), created],
        },
      }));
      void get().loadAdminComments();
      void get().loadPublicPosts();
      return { ok: true, comment: created };
    } catch {
      return { ok: false, error: 'Network error posting reply.' };
    }
  },

  deleteAdminComment: async (id) => {
    try {
      const res = await fetch(`/api/blog/admin/comments/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: adminBlogHeaders(),
      });
      if (!res.ok) return false;
      set((state) => ({
        adminComments: state.adminComments.filter((c) => c.id !== id),
      }));
      void get().loadPublicPosts();
      void get().loadAdminPosts();
      return true;
    } catch {
      return false;
    }
  },
}));
