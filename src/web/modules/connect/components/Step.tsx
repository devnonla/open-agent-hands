import { Button, Icon } from "devnonla-ui";
import { copyText } from "src/modules/my-mcp-servers/common/copy";

export type CopySource = string | (() => Promise<string | null>);

async function copySource(value: CopySource, toast: string): Promise<void> {
  const text = typeof value === "string" ? value : await value();
  if (text) await copyText(text, toast);
}

export function Step({ n, title, hint, command, value, toast }: { n: number; title: string; hint: string; command: string; value: CopySource; toast: string }) {
  return (
    <div className="flex gap-3 px-4 py-3">
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand/15 text-xs font-medium tabular-nums text-brand">{n}</span>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium text-foreground">{title}</div>
        <div className="text-xs text-muted-foreground">{hint}</div>
        <div className="mt-2 flex min-w-0 items-center gap-1 rounded-lg border border-border bg-muted/40 py-1 pl-3 pr-1">
          <code className="min-w-0 flex-1 truncate font-mono text-xs text-foreground">{command}</code>
          <Button type="text" size="small" icon={<Icon name="copy" size={12} />} onClick={() => void copySource(value, toast)} aria-label={`Copy ${title.toLowerCase()}`} />
        </div>
      </div>
    </div>
  );
}
