export interface DocumentTitleProductInput {
  titleEn: string;
  titleFa: string;
  subtitleEn: string;
  subtitleFa: string;
}

export interface DocumentTitleProjectInput {
  title: string;
  tagline: string;
}

export interface DocumentTitleBlogPostInput {
  titleEn?: string;
  titleFa?: string;
  excerptEn?: string;
  excerptFa?: string;
}

export interface ResolveDocumentTitleInput {
  isRtl: boolean;
  baseTitle: string;
  baseDescription: string;
  profileName: string;
  shopTitle: string;
  shopSubtitle: string;
  viewMode: '3D' | '2D' | 'STORE' | 'BLOG';
  notFoundPath: string | null;
  selectedProduct: DocumentTitleProductInput | null;
  selectedProject: DocumentTitleProjectInput | null;
  selectedBlogSlug: string | null;
  activeBlogPost: DocumentTitleBlogPostInput | null;
  blogPostsLoaded: boolean;
}

export function humanizeBlogSlug(slug: string): string {
  const cleaned = decodeURIComponent(slug || '')
    .trim()
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ');
  return cleaned || slug;
}

export function resolveAppDocumentTitle(input: ResolveDocumentTitleInput): {
  title: string;
  description: string;
} {
  const { isRtl, baseTitle, baseDescription, profileName, shopTitle, shopSubtitle } = input;

  if (input.notFoundPath) {
    return {
      title: isRtl
        ? `۴۰۴ — صفحه پیدا نشد | ${profileName}`
        : `404 — Page Not Found | ${profileName}`,
      description: isRtl
        ? 'صفحه مورد نظر در این وب‌سایت وجود ندارد.'
        : 'The requested page could not be found on this website.',
    };
  }

  if (input.selectedProduct) {
    const prodTitle = isRtl ? input.selectedProduct.titleFa : input.selectedProduct.titleEn;
    const prodSub = isRtl ? input.selectedProduct.subtitleFa : input.selectedProduct.subtitleEn;
    return {
      title: `${prodTitle} | ${shopTitle}`,
      description: prodSub || baseDescription,
    };
  }

  if (input.selectedProject) {
    return {
      title: `${input.selectedProject.title} | ${profileName}`,
      description: input.selectedProject.tagline || baseDescription,
    };
  }

  if (input.viewMode === 'STORE') {
    return {
      title: `${shopTitle} | ${profileName}`,
      description: shopSubtitle || baseDescription,
    };
  }

  if (input.viewMode === 'BLOG') {
    const blogLabel = isRtl ? 'وبلاگ و گپ‌وگفت' : 'Blog & Journal';
    if (input.activeBlogPost) {
      const postTitle = isRtl
        ? input.activeBlogPost.titleFa || input.activeBlogPost.titleEn
        : input.activeBlogPost.titleEn || input.activeBlogPost.titleFa;
      const postExcerpt = isRtl
        ? input.activeBlogPost.excerptFa || input.activeBlogPost.excerptEn
        : input.activeBlogPost.excerptEn || input.activeBlogPost.excerptFa;
      return {
        title: `${postTitle} | ${blogLabel}`,
        description: postExcerpt || baseDescription,
      };
    }
    if (!input.blogPostsLoaded && input.selectedBlogSlug) {
      return {
        title: `${humanizeBlogSlug(input.selectedBlogSlug)} | ${blogLabel}`,
        description: baseDescription,
      };
    }
    return {
      title: `${blogLabel} | ${profileName}`,
      description: isRtl
        ? 'نوشته‌ها، خبرهای تازه، موزیک‌های منتخب و گپ‌وگفت صمیمی در وبلاگ پارسا وکیلی.'
        : 'Personal notes, fresh news, favorite music, and friendly conversations on Parsa Vakili’s blog.',
    };
  }

  return { title: baseTitle, description: baseDescription };
}
