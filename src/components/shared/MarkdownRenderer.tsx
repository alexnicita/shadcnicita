import {
  Children,
  isValidElement,
  type ImgHTMLAttributes,
  type ReactNode,
  useMemo,
} from "react";
import { ExternalLink } from "lucide-react";
import ReactMarkdown, { type Components } from "react-markdown";
import rehypeRaw from "rehype-raw";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";

interface MarkdownRendererProps {
  content: string;
  resolveImageSrc?: (src: string) => string | undefined;
}

interface LinkPreviewData {
  href: string;
  label: string;
  title: string;
  description?: string;
}

interface LinkElementProps {
  href?: unknown;
  title?: unknown;
  children?: ReactNode;
}

interface MarkdownImageData {
  src: string;
  alt: string;
  title?: string;
}

function isExternalHref(href: unknown): href is string {
  return typeof href === "string" && /^https?:\/\//i.test(href);
}

function resolveMarkdownImageSrc(
  src: unknown,
  resolveImageSrc?: (src: string) => string | undefined,
): string | undefined {
  if (typeof src !== "string") return undefined;

  return resolveImageSrc?.(src) ?? src;
}

function getDisplayHost(href: string): string {
  try {
    return new URL(href).hostname.replace(/^www\./, "");
  } catch {
    return href;
  }
}

function getTextContent(value: ReactNode): string {
  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }

  if (Array.isArray(value)) {
    return value.map(getTextContent).join("");
  }

  if (isValidElement<{ children?: ReactNode }>(value)) {
    return getTextContent(value.props.children);
  }

  return "";
}

function getNodeProperty(node: unknown, propertyName: string): unknown {
  if (!node || typeof node !== "object" || !("properties" in node)) {
    return undefined;
  }

  const properties = (node as { properties?: Record<string, unknown> })
    .properties;
  return properties?.[propertyName];
}

function getNodeChildren(node: unknown): unknown[] {
  if (!node || typeof node !== "object" || !("children" in node)) {
    return [];
  }

  const children = (node as { children?: unknown }).children;
  return Array.isArray(children) ? children : [];
}

function isWhitespaceTextNode(node: unknown): boolean {
  if (!node || typeof node !== "object") return false;

  const candidate = node as { type?: unknown; value?: unknown };
  return (
    candidate.type === "text" &&
    typeof candidate.value === "string" &&
    candidate.value.trim().length === 0
  );
}

function hasNodeProperty(node: unknown, propertyName: string): boolean {
  return (
    Boolean(getNodeProperty(node, propertyName)) ||
    Boolean(
      getNodeProperty(
        node,
        propertyName.replace(/[A-Z]/g, "-$&").toLowerCase(),
      ),
    )
  );
}

function getStandaloneImageData(node: unknown): MarkdownImageData | null {
  const meaningfulChildren = getNodeChildren(node).filter(
    (child) => !isWhitespaceTextNode(child),
  );

  if (meaningfulChildren.length !== 1) return null;

  const candidate = meaningfulChildren[0];
  if (!candidate || typeof candidate !== "object") return null;

  const imageNode = candidate as { type?: unknown; tagName?: unknown };
  if (imageNode.type !== "element" || imageNode.tagName !== "img") {
    return null;
  }

  const src = getNodeProperty(candidate, "src");
  if (typeof src !== "string" || src.trim().length === 0) return null;

  const alt = getNodeProperty(candidate, "alt");
  const title = getNodeProperty(candidate, "title");

  return {
    src,
    alt: typeof alt === "string" ? alt : "",
    title: typeof title === "string" ? title : undefined,
  };
}

function getStandaloneLinkPreview(children: ReactNode): LinkPreviewData | null {
  const meaningfulChildren = Children.toArray(children).filter((child) => {
    return typeof child !== "string" || child.trim().length > 0;
  });

  if (meaningfulChildren.length !== 1) return null;

  const candidate = meaningfulChildren[0];
  if (!isValidElement<LinkElementProps>(candidate)) return null;

  const { href, title, children: linkChildren } = candidate.props;
  if (!isExternalHref(href)) return null;

  const linkText = getTextContent(linkChildren).trim();
  const description = typeof title === "string" ? title.trim() : "";

  return {
    href,
    label: getDisplayHost(href),
    title: linkText || href,
    description: description || undefined,
  };
}

function MarkdownImage({
  alt,
  className,
  resolveImageSrc,
  src,
  ...props
}: ImgHTMLAttributes<HTMLImageElement> & {
  resolveImageSrc?: (src: string) => string | undefined;
}) {
  return (
    <img
      src={resolveMarkdownImageSrc(src, resolveImageSrc)}
      alt={alt ?? ""}
      loading="lazy"
      decoding="async"
      className={cn(
        "mx-auto my-8 block h-auto max-w-full rounded-md",
        className,
      )}
      {...props}
    />
  );
}

function MarkdownFigure({
  alt,
  resolveImageSrc,
  src,
  title,
}: MarkdownImageData & {
  resolveImageSrc?: (src: string) => string | undefined;
}) {
  const caption = title?.trim();

  return (
    <figure className="not-prose my-8">
      <div className="overflow-hidden rounded-md border border-border bg-muted/20">
        <img
          src={resolveMarkdownImageSrc(src, resolveImageSrc)}
          alt={alt}
          loading="lazy"
          decoding="async"
          className="block h-auto max-h-[70vh] w-full object-contain"
        />
      </div>
      {caption && (
        <figcaption className="mx-auto mt-3 max-w-xl text-center text-sm leading-6 text-muted-foreground">
          {caption}
        </figcaption>
      )}
    </figure>
  );
}

function LinkPreview({
  href,
  label,
  title,
  description,
}: LinkPreviewData) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="not-prose group my-6 block rounded-md border border-border bg-card/40 p-4 text-left no-underline transition-colors hover:border-muted-foreground/60 hover:bg-accent/40 hover:no-underline"
    >
      <span className="mb-2 flex min-w-0 items-center gap-2 text-xs font-medium uppercase tracking-[0.08em] text-muted-foreground">
        <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate">{label}</span>
      </span>
      <span className="block text-base font-semibold leading-snug text-foreground transition-colors group-hover:text-muted-foreground">
        {title}
      </span>
      {description && (
        <span className="mt-2 block text-sm leading-6 text-muted-foreground">
          {description}
        </span>
      )}
    </a>
  );
}

function createMarkdownComponents(
  resolveImageSrc?: (src: string) => string | undefined,
): Components {
  return {
    h1({ node, className, ...props }) {
      void node;
      return (
        <h1
          className={cn("mb-5 mt-8 text-3xl font-bold md:text-4xl", className)}
          {...props}
        />
      );
    },
    h2({ node, className, id, ...props }) {
      void node;
      return (
        <h2
          id={id}
          className={cn(
            id === "footnote-label"
              ? "sr-only"
              : "mb-4 mt-8 text-2xl font-bold",
            className,
          )}
          {...props}
        />
      );
    },
    h3({ node, className, ...props }) {
      void node;
      return (
        <h3
          className={cn("mb-3 mt-6 text-xl font-semibold", className)}
          {...props}
        />
      );
    },
    p({ node, children, className, ...props }) {
      const image = getStandaloneImageData(node);
      if (image) {
        return <MarkdownFigure {...image} resolveImageSrc={resolveImageSrc} />;
      }

      const preview = getStandaloneLinkPreview(children);

      if (preview) {
        return <LinkPreview {...preview} />;
      }

      return (
        <p className={cn("mb-4 leading-7", className)} {...props}>
          {children}
        </p>
      );
    },
    a({ node, className, href, title, ...props }) {
      const isFootnoteRef =
        hasNodeProperty(node, "dataFootnoteRef") ||
        "data-footnote-ref" in props;
      const isFootnoteBackref =
        hasNodeProperty(node, "dataFootnoteBackref") ||
        "data-footnote-backref" in props ||
        (typeof className === "string" &&
          className.split(" ").includes("data-footnote-backref"));
      const isExternal = isExternalHref(href);

      return (
        <a
          className={cn(
            "transition-colors hover:text-foreground",
            isFootnoteRef
              ? "blog-footnote-ref-link no-underline"
              : isFootnoteBackref
                ? "blog-footnote-backref no-underline"
                : "font-medium underline underline-offset-4",
            className,
          )}
          href={href}
          title={title}
          target={isExternal ? "_blank" : undefined}
          rel={isExternal ? "noopener noreferrer" : undefined}
          {...props}
        />
      );
    },
    sup({ node, className, ...props }) {
      void node;
      return (
        <sup className={cn("blog-footnote-ref", className)} {...props} />
      );
    },
    blockquote({ node, className, ...props }) {
      void node;
      return (
        <blockquote
          className={cn(
            "not-prose my-6 border-l-4 border-muted-foreground pl-4 italic text-muted-foreground [&>p:last-child]:mb-0",
            className,
          )}
          {...props}
        />
      );
    },
    ul({ node, className, ...props }) {
      void node;
      return <ul className={cn("mb-4 ml-6 list-disc", className)} {...props} />;
    },
    ol({ node, className, ...props }) {
      void node;
      return (
        <ol className={cn("mb-4 ml-6 list-decimal", className)} {...props} />
      );
    },
    li({ node, className, ...props }) {
      void node;
      return <li className={cn("mb-1", className)} {...props} />;
    },
    figure({ node, className, ...props }) {
      void node;
      return <figure className={cn("not-prose my-8", className)} {...props} />;
    },
    figcaption({ node, className, ...props }) {
      void node;
      return (
        <figcaption
          className={cn(
            "mx-auto mt-3 max-w-xl text-center text-sm leading-6 text-muted-foreground",
            className,
          )}
          {...props}
        />
      );
    },
    img({ node, className, src, alt, ...props }) {
      void node;

      return (
        <MarkdownImage
          src={src}
          alt={alt ?? ""}
          className={className}
          resolveImageSrc={resolveImageSrc}
          {...props}
        />
      );
    },
    section({ node, className, ...props }) {
      const isFootnotes =
        hasNodeProperty(node, "dataFootnotes") ||
        "data-footnotes" in props ||
        (typeof className === "string" &&
          className.split(" ").includes("footnotes"));

      return (
        <section
          className={cn(isFootnotes && "blog-footnotes", className)}
          {...props}
        />
      );
    },
  };
}

export default function MarkdownRenderer({
  content,
  resolveImageSrc,
}: MarkdownRendererProps) {
  const processedContent = useMemo(() => {
    return content
      .replace(/\s?--\s?/g, "—")
      .replace(/\s?–\s?–\s?/g, "—");
  }, [content]);

  const markdownComponents = useMemo(
    () => createMarkdownComponents(resolveImageSrc),
    [resolveImageSrc],
  );

  return (
    <div className="prose prose-lg max-w-none dark:prose-invert">
      <ReactMarkdown
        components={markdownComponents}
        rehypePlugins={[rehypeRaw]}
        remarkPlugins={[remarkGfm]}
      >
        {processedContent}
      </ReactMarkdown>
    </div>
  );
}
