import { Card, Tag } from "devnonla-ui";
import { ConnectAgentPanel } from "src/components/ConnectAgentPanel";
import { CLI_INSTALL_COMMAND, cliLoginCommand } from "../common/snippets";
import type { ConnectInfo } from "../common/useConnectInfo";
import type { ConnectionsState } from "../common/useConnections";
import { useSetupCode } from "../common/useSetupCode";
import { ConnectionsCard } from "./ConnectionsCard";
import { Step } from "./Step";

export function CliTab({ info, connections }: { info: ConnectInfo; connections: ConnectionsState }) {
  const takeCode = useSetupCode();
  const loginWith = (code: string) => cliLoginCommand(info.server, code);
  const freshLogin = async () => {
    const code = await takeCode();
    return code ? loginWith(code) : null;
  };

  return (
    <>
      <ConnectAgentPanel
        showDetails={false}
        title={
          <span className="inline-flex flex-wrap items-center justify-center gap-2">
            Connect with the command line
            <Tag color="brand">Recommended</Tag>
          </span>
        }
        description="Paste it into your agent. It sets itself up."
      />

      <Card title="Or set it up yourself">
        <div className="divide-y divide-border">
          <Step n={1} title="Install" hint="Needs Node 18+ or Bun." command={CLI_INSTALL_COMMAND} value={CLI_INSTALL_COMMAND} toast="Install command copied" />
          <Step n={2} title="Connect" hint="Each copy has a new code that works once, for 10 minutes." command={loginWith("ah_setup_…")} value={freshLogin} toast="Connect command copied" />
        </div>
      </Card>

      <ConnectionsCard connections={connections} clients={["cli"]} />
    </>
  );
}
