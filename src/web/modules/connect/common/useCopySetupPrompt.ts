import { useState } from "react";
import { usePublicUrl } from "src/common/hooks/usePublicUrl";
import { copyText } from "src/modules/my-mcp-servers/common/copy";
import { cliAgentPrompt, coreMcpAgentPrompt } from "./snippets";
import { useSetupCode } from "./useSetupCode";

export function useCopySetupPrompt(via: "cli" | "mcp" = "cli") {
  const publicUrl = usePublicUrl();
  const takeCode = useSetupCode();
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    const code = await takeCode();
    if (!code) return;
    const server = publicUrl?.effective || window.location.origin;
    const prompt = via === "mcp" ? coreMcpAgentPrompt(server, code) : cliAgentPrompt(server, code);
    if (!(await copyText(prompt, "Setup prompt copied. Its code works once, for 10 minutes."))) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  return { copy, copied };
}
