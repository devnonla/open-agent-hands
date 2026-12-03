import { Card, Tree, type TreeNode } from "devnonla-ui";
import { Folder, Wrench } from "lucide-react";
import { ConnectAgentPanel } from "src/components/ConnectAgentPanel";
import { McpLogo } from "src/modules/my-mcp-servers/components/McpLogo";
import { mcpKeyCommand } from "../common/snippets";
import type { ConnectInfo, CoreToolGroup } from "../common/useConnectInfo";
import type { ConnectionsState } from "../common/useConnections";
import { useSetupCode } from "../common/useSetupCode";
import { ConnectionsCard } from "./ConnectionsCard";
import { Step } from "./Step";

function toolTree(groups: CoreToolGroup[], toolCount: number): TreeNode[] {
  return [
    {
      key: "core",
      icon: <McpLogo size={14} />,
      title: (
        <span className="flex items-center gap-2">
          Core MCP
          <span className="tabular-nums text-xs text-tertiary-foreground">{toolCount}</span>
        </span>
      ),
      children: groupNodes(groups),
    },
  ];
}

function groupNodes(groups: CoreToolGroup[]): TreeNode[] {
  return groups.map(({ group, tools }) => ({
    key: `group:${group}`,
    icon: <Folder size={14} className="text-muted-foreground" />,
    title: (
      <span className="flex items-center gap-2">
        {group}
        <span className="tabular-nums text-xs text-tertiary-foreground">{tools.length}</span>
      </span>
    ),
    children: tools.map((tool) => ({
      key: tool.name,
      icon: <Wrench size={14} className="text-muted-foreground" />,
      title: <code className="font-mono text-xs text-foreground">{tool.name}</code>,
    })),
  }));
}

export function McpTab({ info, connections }: { info: ConnectInfo; connections: ConnectionsState }) {
  const { server, groups, toolCount } = info;
  const endpoint = `${server}/mcp/core`;
  const takeCode = useSetupCode();
  const freshKeyCommand = async () => {
    const code = await takeCode();
    return code ? mcpKeyCommand(server, code, "MCP client") : null;
  };

  return (
    <>
      <ConnectAgentPanel via="mcp" showDetails={false} title="Connect over MCP" description="Paste it into your agent. It adds itself as an MCP server." />

      <Card title="Or set it up yourself">
        <div className="divide-y divide-border">
          <Step n={1} title="Endpoint" hint="Add it to your client as a Streamable HTTP server." command={endpoint} value={endpoint} toast="Endpoint copied" />
          <Step n={2} title="Key" hint="Run this in a terminal. It prints a key for one client; send it as Authorization: Bearer <key>." command={mcpKeyCommand(server, "ah_setup_…", "MCP client")} value={freshKeyCommand} toast="Key command copied" />
        </div>
      </Card>

      <ConnectionsCard connections={connections} clients={["mcp", "other"]} />

      {groups.length > 0 ? (
        <Card title={`Tools (${toolCount})`} caption="The same tools are oahctl commands.">
          <div className="p-2">
            <Tree aria-label="Core MCP tools" selectable={false} defaultExpandAll treeData={toolTree(groups, toolCount)} />
          </div>
        </Card>
      ) : null}
    </>
  );
}
