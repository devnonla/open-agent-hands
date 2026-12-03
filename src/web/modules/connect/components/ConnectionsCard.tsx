import { Button, Card, Empty, Icon, Popconfirm, Table, Tooltip, message } from "devnonla-ui";
import type { ColumnsType } from "devnonla-ui";
import { formatDateTime, relativeTime } from "src/common/utils/date";
import type { Connection, ConnectionsState } from "../common/useConnections";

export function ConnectionsCard({ connections, clients }: { connections: ConnectionsState; clients: Connection["client"][] }) {
  const { loading, error, remove } = connections;
  const items = connections.items.filter((c) => clients.includes(c.client));

  const revoke = async (row: Connection) => {
    try {
      await remove(row.id);
      message.success(`${row.name} disconnected`);
    } catch (err) {
      message.error(err instanceof Error ? err.message : "Failed to disconnect");
    }
  };

  const columns: ColumnsType<Connection> = [
    {
      title: "Name",
      key: "name",
      render: (_, row) => (
        <div className="min-w-0">
          <div className="truncate text-sm font-medium text-foreground">{row.name}</div>
          <div className="truncate font-mono text-2xs text-tertiary-foreground">{row.keyPrefix}…</div>
        </div>
      ),
    },
    {
      title: "Last used",
      key: "lastUsedAt",
      width: 120,
      render: (_, row) => (
        <Tooltip title={`Connected ${formatDateTime(row.createdAt)}`}>
          <span className="text-xs text-muted-foreground">{row.lastUsedAt ? relativeTime(row.lastUsedAt) : "Never"}</span>
        </Tooltip>
      ),
    },
    {
      title: "",
      key: "actions",
      width: 56,
      align: "right",
      render: (_, row) => (
        <Popconfirm title={`Disconnect ${row.name}?`} description="Its key stops working right away." okText="Disconnect" okType="danger" onConfirm={() => void revoke(row)}>
          <Button type="icon" size="small" icon={<Icon name="trash" />} aria-label={`Disconnect ${row.name}`} />
        </Popconfirm>
      ),
    },
  ];

  return (
    <Card title={`Connected agents (${items.length})`} caption="Each has its own key. Disconnect one without touching the others.">
      <Table
        className="rounded-xl [&_th]:bg-card!"
        rowKey="id"
        columns={columns}
        dataSource={items}
        loading={loading}
        pagination={false}
        locale={{
          emptyText: <Empty bordered={false} icon="monitor" title={error ?? "No connections yet"} description={error ? undefined : "Agents show up here after they use a setup code."} className="py-8" />,
        }}
      />
    </Card>
  );
}
