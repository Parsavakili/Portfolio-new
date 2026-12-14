export const BLOG_CATEGORIES = [
  'All',
  'article',
  'news',
  'music',
  'interesting',
  'tutorial',
] as const;

export type BlogCategoryFilter = (typeof BLOG_CATEGORIES)[number];
export type BlogCategoryId = Exclude<BlogCategoryFilter, 'All'>;

export type CloudDriveProvider =
  | 'google-drive'
  | 'dropbox'
  | 'onedrive'
  | 'youtube'
  | 'aparat'
  | 'soundcloud'
  | 'spotify'
  | 'mega'
  | 'direct';

export type BlogMediaKind = 'audio' | 'video' | 'image' | 'document' | 'link';

export interface BlogMediaAttachment {
  id: string;
  kind: BlogMediaKind;
  provider: CloudDriveProvider;
  titleEn: string;
  titleFa: string;
  url: string;
  captionEn?: string;
  captionFa?: string;
  duration?: string;
}

export interface BlogPost {
  id: string;
  slug: string;
  category: BlogCategoryId;
  titleEn: string;
  titleFa: string;
  excerptEn: string;
  excerptFa: string;
  contentEn: string;
  contentFa: string;
  coverImageUrl: string;
  tags: string[];
  mediaItems: BlogMediaAttachment[];
  allowComments: boolean;
  isPublic: boolean;
  pinned: boolean;
  publishedAt: string;
  createdAt: string;
  updatedAt: string;
  approvedCommentCount?: number;
}

export type BlogCommentStatus = 'pending' | 'approved' | 'rejected';

export interface BlogComment {
  id: string;
  postId: string;
  parentId: string | null;
  authorId: string;
  authorName: string;
  authorEmail?: string;
  authorRole: 'member' | 'admin';
  authorVerified: boolean;
  body: string;
  status: BlogCommentStatus;
  moderationNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BlogCommentNode extends BlogComment {
  replies: BlogCommentNode[];
  depth: number;
}
