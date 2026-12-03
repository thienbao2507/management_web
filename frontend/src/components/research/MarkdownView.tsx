import ReactMarkdown from "react-markdown"
import { cn } from "@/lib/utils"

export function MarkdownView({ children, className }: { children: string | null | undefined; className?: string }) {
  if (!children?.trim()) return <p className={cn("text-xs italic text-muted-foreground", className)}>Chưa có nội dung.</p>

  return (
    <div className={cn("space-y-2 break-words text-sm leading-6 text-foreground", className)}>
      <ReactMarkdown
        components={{
          a: (props) => <a {...props} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2" />,
          h1: (props) => <h3 {...props} className="text-base font-bold" />,
          h2: (props) => <h4 {...props} className="text-sm font-bold" />,
          h3: (props) => <h5 {...props} className="text-sm font-semibold" />,
          ul: (props) => <ul {...props} className="list-disc space-y-1 pl-5" />,
          ol: (props) => <ol {...props} className="list-decimal space-y-1 pl-5" />,
          blockquote: (props) => <blockquote {...props} className="border-l-2 border-border pl-3 text-muted-foreground" />,
          code: (props) => <code {...props} className="rounded bg-muted px-1 py-0.5 text-xs" />,
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  )
}
