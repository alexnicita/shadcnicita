import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import BaseLayout from "./shared/BaseLayout";
import MarkdownRenderer from "./shared/MarkdownRenderer";
import BlogPostNavigation from "./BlogPostNavigation";
import { getBlogPostBySlug } from "../data/blogPosts";
import { useSeo } from "../lib/seo";

interface PostData {
  title: string;
  date: string;
  description: string;
  content: string;
  assetBasePath: string;
}

interface PostMetadata {
  title?: string;
  date?: string;
  description?: string;
}

const publishedBlogImages = import.meta.glob(
  "../blog/published/**/*.{avif,gif,jpeg,jpg,png,svg,webp}",
  { eager: true, query: "?url", import: "default" },
) as Record<string, string>;

const draftBlogImages = import.meta.env.DEV
  ? (import.meta.glob(
      "../blog/drafts/**/*.{avif,gif,jpeg,jpg,png,svg,webp}",
      { eager: true, query: "?url", import: "default" },
    ) as Record<string, string>)
  : {};

const blogImages = {
  ...publishedBlogImages,
  ...draftBlogImages,
};

function isAbsoluteImageSrc(src: string): boolean {
  return /^(?:[a-z][a-z0-9+.-]*:|\/|#)/i.test(src);
}

function resolveBlogImageSrc(assetBasePath: string, src: string): string {
  if (isAbsoluteImageSrc(src)) return src;

  const normalizedSrc = src.replace(/^\.\//, "");
  return blogImages[`${assetBasePath}/${normalizedSrc}`] ?? src;
}

function parseMarkdown(text: string): PostData {
  const frontmatterRegex = /^---\s*\n([\s\S]*?)\n---\s*\n([\s\S]*)$/;
  const match = text.match(frontmatterRegex);

  if (!match) {
    return {
      title: "Untitled",
      date: "",
      description: "",
      content: text,
      assetBasePath: "",
    };
  }

  const [, frontmatter, content] = match;
  const metadata: PostMetadata = {};

  frontmatter.split("\n").forEach((line) => {
    const [key, ...value] = line.split(":");
    if (key && value.length) {
      const cleanKey = key.trim() as keyof PostMetadata;
      const cleanValue = value
        .join(":")
        .trim()
        .replace(/^["']|["']$/g, "");
      metadata[cleanKey] = cleanValue;
    }
  });

  return {
    title: metadata.title || "Untitled",
    date: metadata.date || "",
    description: metadata.description || "",
    content: content.trim(),
    assetBasePath: "",
  };
}

export default function BlogPost() {
  const { slug } = useParams<{ slug: string }>();
  const [post, setPost] = useState<PostData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useSeo({
    title: post?.title || "Blog Post",
    description: post?.description || "Read the latest post.",
    path: slug ? `/blog/${slug}` : "/blog",
    type: "article",
    publishedTime: post?.date ? `${post.date}T00:00:00.000Z` : undefined,
    modifiedTime: post?.date ? `${post.date}T00:00:00.000Z` : undefined,
    jsonLd:
      slug && post
        ? {
            "@context": "https://schema.org",
            "@type": "BlogPosting",
            headline: post.title,
            description: post.description,
            datePublished: `${post.date}T00:00:00.000Z`,
            dateModified: `${post.date}T00:00:00.000Z`,
            author: {
              "@type": "Person",
              name: "Alexander Nicita",
            },
            publisher: {
              "@type": "Person",
              name: "Alexander Nicita",
            },
            mainEntityOfPage: {
              "@type": "WebPage",
              "@id": `${window.location.origin}/blog/${slug}`,
            },
          }
        : undefined,
  });

  useEffect(() => {
    if (!slug) return;
    window.scrollTo(0, 0);
    const container = document.querySelector(".site-contained-scroll");
    if (container instanceof HTMLElement) {
      container.scrollTo({ top: 0, behavior: "auto" });
    }
  }, [slug]);

  useEffect(() => {
    if (!slug) return;

    const loadPost = async () => {
      try {
        // Find the blog post data from our array
        const blogPostData = getBlogPostBySlug(slug);
        if (!blogPostData) {
          setError("Post not found");
          return;
        }

        // SECURITY: Block draft access in production
        if (
          blogPostData.status === "draft" &&
          import.meta.env.MODE === "production"
        ) {
          setError("Post not found");
          return;
        }

        const folder =
          blogPostData.status === "published" ? "published" : "drafts";

        // Mobile-compatible markdown loading
        let markdownText = "";
        try {
          // SECURITY: Additional check - only load drafts in development
          if (folder === "drafts" && import.meta.env.MODE === "production") {
            throw new Error("Draft access blocked in production");
          }

          const module = await import(`../blog/${folder}/${slug}/index.md?raw`);
          markdownText = module.default;
        } catch (importError) {
          console.warn("Failed to load markdown, using fallback");
          markdownText = `# ${blogPostData.title}\n\n${blogPostData.description}`;
        }
        const parsedData = parseMarkdown(markdownText);
        const assetBasePath = `../blog/${folder}/${slug}`;

        // Use the title and date from blogPosts array, content from markdown
        const postData: PostData = {
          title: blogPostData.title,
          date: blogPostData.date || "",
          description: blogPostData.description,
          content: parsedData.content,
          assetBasePath,
        };

        setPost(postData);
      } catch (err) {
        console.error("Error loading post:", err);
        setError("Post not found");
      }
    };

    loadPost();
  }, [slug]);

  if (error || !post) {
    return (
      <BaseLayout
        className="site-contained-scroll site-frame-clipped-scroll site-blog-post-scroll p-8 md:px-16 md:pt-16 md:pb-8"
        stickyMobileFooter
        showUIElements={false}
      >
        <div className="max-w-2xl mx-auto">
          <h1 className="text-4xl font-bold mb-8">Post Not Found</h1>
          <p className="text-muted-foreground mb-8">
            The blog post you're looking for doesn't exist.
          </p>
        </div>
      </BaseLayout>
    );
  }

  return (
    <BaseLayout
      className="site-contained-scroll site-frame-clipped-scroll site-blog-post-scroll p-8 md:px-16 md:pt-16 md:pb-8"
      stickyMobileFooter
      showUIElements={false}
    >
      <div className="max-w-2xl mx-auto">
        <article>
          <header className="mb-8">
            <h1 className="text-4xl md:text-5xl font-bold mb-4">
              {post.title}
            </h1>
            {post.date && post.date.trim() !== "" && (
              <p className="text-muted-foreground text-sm">
                {new Date(post.date + "T00:00:00").toLocaleDateString("en-US", {
                  year: "numeric",
                  month: "long",
                  day: "numeric",
                })}
              </p>
            )}
          </header>

          <MarkdownRenderer
            content={post.content}
            resolveImageSrc={(src) =>
              resolveBlogImageSrc(post.assetBasePath, src)
            }
          />
          {slug && <BlogPostNavigation currentSlug={slug} />}
        </article>
      </div>
    </BaseLayout>
  );
}
