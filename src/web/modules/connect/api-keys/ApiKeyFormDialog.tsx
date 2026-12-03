import { EFormItemType, Modal, SchemaForm, type TFormItemProps } from "devnonla-ui";
import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { apiClient } from "src/common/api";
import type { ApiKey } from "src/common/types";
import type { ApiKeyScopeOptions } from "../common/apiKeyScopeOptions";
import { ScopePicker } from "./ScopePicker";

interface ApiKeyFormDialogProps {
  edit?: ApiKey | null;
  options: ApiKeyScopeOptions;
  onClose: () => void;
  onCreated: (key: ApiKey) => void;
  onUpdated: (key: ApiKey) => void;
}

type ApiKeyValues = Pick<ApiKey, "name" | "datatableProjectIds" | "datatablesUnrestricted" | "kvEntryIds" | "kvUnrestricted" | "storageSpaceIds" | "storageUnrestricted">;

function valuesOf(edit?: ApiKey | null): ApiKeyValues {
  return {
    name: edit?.name ?? "",
    datatableProjectIds: edit?.datatableProjectIds ?? [],
    datatablesUnrestricted: edit?.datatablesUnrestricted ?? false,
    kvEntryIds: edit?.kvEntryIds ?? [],
    kvUnrestricted: edit?.kvUnrestricted ?? false,
    storageSpaceIds: edit?.storageSpaceIds ?? [],
    storageUnrestricted: edit?.storageUnrestricted ?? false,
  };
}

export function ApiKeyFormDialog({ edit, options, onClose, onCreated, onUpdated }: ApiKeyFormDialogProps) {
  const isEdit = !!edit;
  const form = useForm<ApiKeyValues>({ defaultValues: valuesOf(edit), mode: "onSubmit" });
  const [saving, setSaving] = useState(false);
  const rootError = form.formState.errors.root?.message;
  const values = form.watch();
  const { kvProjectNames } = options;

  useEffect(() => {
    form.reset(valuesOf(edit));
  }, [edit, form]);

  const items: TFormItemProps[] = useMemo(
    () => [
      {
        type: EFormItemType.Input,
        name: "name",
        label: "Name",
        colSpan: 12,
        rules: {
          required: "Please enter a name",
          validate: (value) => (typeof value === "string" && value.trim() ? true : "Please enter a name"),
        },
        options: { placeholder: "e.g. Production bot", autoComplete: "off" },
      },
      {
        type: EFormItemType.Custom,
        name: "datatableProjectIds",
        label: "Datatables",
        colSpan: 12,
        render: () => (
          <ScopePicker
            unrestricted={values.datatablesUnrestricted}
            onUnrestrictedChange={(checked) => form.setValue("datatablesUnrestricted", checked)}
            items={options.datatableProjects}
            selectedIds={values.datatableProjectIds}
            onChange={(ids) => form.setValue("datatableProjectIds", ids)}
            getId={(item) => item.id}
            getLabel={(item) => item.name}
            searchPlaceholder="Search projects"
            emptyText="No datatable projects yet"
            unrestrictedHint="This key can read and write every datatable project, including ones created later."
          />
        ),
      },
      {
        type: EFormItemType.Custom,
        name: "kvEntryIds",
        label: "KV store",
        colSpan: 12,
        render: () => (
          <ScopePicker
            unrestricted={values.kvUnrestricted}
            onUnrestrictedChange={(checked) => form.setValue("kvUnrestricted", checked)}
            items={options.kvEntries}
            selectedIds={values.kvEntryIds}
            onChange={(ids) => form.setValue("kvEntryIds", ids)}
            getId={(item) => item.id}
            getLabel={(item) => `${kvProjectNames[item.projectId] ?? "Default"}/${item.key}`}
            searchPlaceholder="Search keys"
            emptyText="No KV entries yet"
            unrestrictedHint="This key can read and write every KV entry, including ones created later."
            renderItem={(item) => (
              <span className="min-w-0 flex-1 truncate font-mono text-xs font-medium text-foreground">
                <span className="text-tertiary-foreground">{kvProjectNames[item.projectId] ?? "Default"}/</span>
                {item.key}
              </span>
            )}
          />
        ),
      },
      {
        type: EFormItemType.Custom,
        name: "storageSpaceIds",
        label: "Storage",
        colSpan: 12,
        render: () => (
          <ScopePicker
            unrestricted={values.storageUnrestricted}
            onUnrestrictedChange={(checked) => form.setValue("storageUnrestricted", checked)}
            items={options.storageSpaces}
            selectedIds={values.storageSpaceIds}
            onChange={(ids) => form.setValue("storageSpaceIds", ids)}
            getId={(item) => item.id}
            getLabel={(item) => item.name}
            searchPlaceholder="Search spaces"
            emptyText="No storage spaces yet"
            unrestrictedHint="This key can read and write files in every space, and create new spaces."
          />
        ),
      },
    ],
    [form, kvProjectNames, options, values.datatableProjectIds, values.datatablesUnrestricted, values.kvEntryIds, values.kvUnrestricted, values.storageSpaceIds, values.storageUnrestricted],
  );

  const onSubmit = form.handleSubmit(async (submitted) => {
    setSaving(true);
    const payload = { ...submitted, name: submitted.name.trim() };
    try {
      if (isEdit && edit) onUpdated(await apiClient.put<ApiKey>(`/api/api-keys/${edit.id}`, payload));
      else onCreated(await apiClient.post<ApiKey>("/api/api-keys", payload));
    } catch (err: unknown) {
      form.setError("root", { message: err instanceof Error ? err.message : "Failed to save" });
    } finally {
      setSaving(false);
    }
  });

  return (
    <Modal open title={isEdit ? "Edit API key" : "New API key"} onCancel={onClose} onOk={() => void onSubmit()} okText={isEdit ? "Save" : "Create"} confirmLoading={saving} destroyOnHidden width={560} styles={{ body: { maxHeight: "70vh", overflowY: "auto" } }}>
      <form onSubmit={onSubmit} className="pt-2">
        <SchemaForm form={form} items={items} />
        {rootError ? <div className="text-xs font-medium text-destructive">{rootError}</div> : null}
      </form>
    </Modal>
  );
}
