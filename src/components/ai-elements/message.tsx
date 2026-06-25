"use client";

import { cjk } from "@streamdown/cjk";
import { code } from "@streamdown/code";
import { math } from "@streamdown/math";
import { mermaid } from "@streamdown/mermaid";
import type { UIMessage } from "ai";
import { MusicIcon } from "lucide-react";
import type {
  AnchorHTMLAttributes,
  ComponentProps,
  HTMLAttributes,
} from "react";
import { memo } from "react";
import { Streamdown } from "streamdown";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import "streamdown/styles.css";
export type MessageProps = HTMLAttributes<HTMLDivElement> & {
  from: UIMessage["role"];
};

export const Message = ({ className, from, ...props }: MessageProps) => (
  <div
    className={cn(
      "group flex w-full max-w-[95%] flex-col gap-2",
      from === "user" ? "is-user ml-auto justify-end" : "is-assistant",
      className,
    )}
    {...props}
  />
);

export type MessageContentProps = HTMLAttributes<HTMLDivElement>;

export const MessageContent = ({
  children,
  className,
  ...props
}: MessageContentProps) => (
  <div
    className={cn(
      "is-user:dark flex w-fit min-w-0 max-w-full flex-col gap-2 overflow-hidden text-sm",
      "group-[.is-user]:ml-auto group-[.is-user]:rounded-lg group-[.is-user]:bg-secondary group-[.is-user]:px-4 group-[.is-user]:py-3 group-[.is-user]:text-foreground",
      "group-[.is-assistant]:text-foreground",
      className,
    )}
    {...props}
  >
    {children}
  </div>
);

export type MessageActionsProps = ComponentProps<"div">;

// 当前未使用：预留给消息底部操作区，例如复制、重试、点赞等按钮组。
export const MessageActions = ({
  className,
  children,
  ...props
}: MessageActionsProps) => (
  <div className={cn("flex items-center gap-1", className)} {...props}>
    {children}
  </div>
);

export type MessageActionProps = ComponentProps<typeof Button> & {
  tooltip?: string;
  label?: string;
};

// 当前未使用：预留给 MessageActions 内的单个操作按钮。
export const MessageAction = ({
  tooltip,
  children,
  label,
  variant = "ghost",
  size = "icon-sm",
  ...props
}: MessageActionProps) => {
  const button = (
    <Button size={size} type="button" variant={variant} {...props}>
      {children}
      <span className="sr-only">{label || tooltip}</span>
    </Button>
  );

  if (tooltip) {
    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>{button}</TooltipTrigger>
          <TooltipContent>
            <p>{tooltip}</p>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }

  return button;
};

export type MessageResponseProps = ComponentProps<typeof Streamdown>;

const streamdownPlugins = { cjk, code, math, mermaid };

const audioUrlPattern =
  /\.(aac|flac|m4a|mp3|oga|ogg|opus|wav|weba|webm)(\?.*)?$/i;
const videoUrlPattern =
  /\.(mp4|avi|mov|mkv|webm|flv|wmv|mpg|mpeg|mpe|mp2|mp1|mp0|mpg|mp2|mp3)(\?.*)?$/i;
const getTextContent = (
  children: AnchorHTMLAttributes<HTMLAnchorElement>["children"],
) => {
  if (typeof children === "string") return children;
  if (Array.isArray(children)) {
    return children
      .filter((child): child is string => typeof child === "string")
      .join("");
  }

  return "";
};

const isAudioLink = (
  href: string | undefined,
  children: AnchorHTMLAttributes<HTMLAnchorElement>["children"],
) => {
  if (!href) return false;

  const label = getTextContent(children).trim().toLowerCase();
  return audioUrlPattern.test(href) || label === "音频" || label === "audio";
};
const isVideoLink = (
  href: string | undefined,
  children: AnchorHTMLAttributes<HTMLAnchorElement>["children"],
) => {
  if (!href) return false;

  const label = getTextContent(children).trim().toLowerCase();
  return videoUrlPattern.test(href) || label === "视频" || label === "video";
};
const AudioResponse = ({
  href,
  children,
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement>) => {
  if (isAudioLink(href, children)) {
    return (<span className="my-3 flex w-full max-w-xl items-center gap-3 rounded-md border bg-muted px-3 py-2">
      <MusicIcon className="size-5 shrink-0 text-muted-foreground" />
      <audio
        className="h-9 min-w-0 flex-1"
        controls
        preload="metadata"
        src={href}
      >
        <track kind="captions" />
      </audio>
    </span>
    )

  }
  if (isVideoLink(href, children)) {
    return (
      <video src={href} controls></video>
    )
  }
  return (

    <a href={href} {...props}>
      {children}
    </a>

  );
};

type ProductCardProps = HTMLAttributes<HTMLDivElement> & {
  title?: string;
  price?: string;
  url?: string;
};

const ProductCard = ({ title, price, url, ...props }: ProductCardProps) => {
  return (
    <div
      className="my-3 w-full max-w-sm rounded-md border bg-muted p-3"
      {...props}
    >
      <div className="font-medium">{title}</div>
      <div className="text-sm text-muted-foreground">¥{price}</div>
      {url ? (
        <a className="mt-2 inline-flex text-sm underline" target="_blank" href={url}>
          查看
        </a>
      ) : null}
    </div>
  );
};
const markdownComponents = {
  a: AudioResponse,
  "product-card": ProductCard,
};

export const MessageResponse = memo(
  ({ className, ...props }: MessageResponseProps) => (
    <Streamdown
      allowedTags={{ "product-card": ["title", "price", "url"] }}
      className={cn(
        "size-full leading-7",
        "[&>*:first-child]:mt-0 [&>*:last-child]:mb-0",
        "[&>p]:my-2 [&>ul]:my-3 [&>ol]:my-3 [&>li]:my-1",
        "[&_li>p]:my-1 [&_strong]:font-semibold",
        "[&>pre]:my-3 [&>blockquote]:my-3 [&>table]:my-3",
        className,
      )}
      components={markdownComponents}
      plugins={streamdownPlugins}
      {...props}
    />
  ),
  (prevProps, nextProps) =>
    prevProps.children === nextProps.children &&
    nextProps.isAnimating === prevProps.isAnimating,
);

MessageResponse.displayName = "MessageResponse";

export type MessageToolbarProps = ComponentProps<"div">;

// 当前未使用：预留给消息下方工具栏区域。
export const MessageToolbar = ({
  className,
  children,
  ...props
}: MessageToolbarProps) => (
  <div
    className={cn(
      "mt-4 flex w-full items-center justify-between gap-4",
      className,
    )}
    {...props}
  >
    {children}
  </div>
);
