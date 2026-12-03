# API keys

An API key lets a script or service outside this machine use the HTTP API at `<server>/api/v1` with `Authorization: Bearer <key>`. Each key reaches only what it is given:

- **datatables**: datatable projects (`/v1/datatables`).
- **kv**: KV keys (`/v1/kv`). Written `KEY` for the default project and `project/KEY` for others.
- **storage**: storage spaces (`/v1/storage`).

Each scope is either `"all"` (every one, including ones created later) or a list of names. A new key reaches nothing until it is given access.

## Create a key
Use this when another site or service needs to call Agent Hands, for example a website that reads a datatable or uploads files.
1. Work out the smallest access it needs. Give each service its own key, so one can be revoked without breaking the others.
2. Ask the user whether the key may appear in this chat.
3. If yes: `api_key_create(name, datatables?, kv?, storage?, confirm: true)`. The result has `key` (shown only this once) and `baseUrl`. Give the key to the user; never write it into code or a file in the repo. On a host such as Cloudflare Workers or Vercel it belongs in the platform's secrets (e.g. `wrangler secret put AGENTHANDS_API_KEY`). The other service sends `Authorization: Bearer <key>`.
4. If no: call it without `confirm`. Nothing is created, and the error holds the exact `oahctl api_key_create … --confirm` command. Give that command to the user to run in their own terminal, so only they see the key.

Names are unique. Scopes you leave out get no access.

## Tools
- `api_key_list` returns `[{ id, name, keyPrefix, status, lastUsedAt, createdAt, access: { datatables, kv, storage } }]`. `status` is `active` or `revoked`. Key values are never returned.
- `api_key_create`: see above.
- `api_key_update(key, name?, datatables?, kv?, storage?)`. `key` is the key's name or id. Each scope you pass REPLACES that scope: `"all"`, a list of names, or `[]` for no access. Omit a scope to keep it. Every name is checked first; if one is missing nothing changes and the error lists it. Returns the key as `api_key_list` shows it.
- `api_key_revoke(key, confirm: true)` stops the key at once and keeps it listed as revoked.
- `api_key_delete(key, confirm: true)` removes it.

## Rules
- Widening access (especially to `"all"`) exposes data outside this machine. Only do it when the user asked, and say what the key can now reach.
- Ask the user before revoking or deleting a key: scripts using it stop working at once.
- Never ask the user for an existing key's value, and never print a key except the one `api_key_create` just returned with the user's consent.

## HTTP storage API
Paths take the space name; a file key may contain `/`.
- `GET /storage`: the spaces the key can reach, `{ items: [{ name, description, public, fileCount, totalBytes }] }`.
- `GET /storage/:space?prefix=&limit=&offset=`: `{ total, items: [{ key, size, contentType, updatedAt, publicUrl }] }`. `limit` is at most 1000.
- `GET /storage/:space/:key`: the file's bytes.
- `PUT /storage/:space/:key` with the raw bytes as the body and a `Content-Type` header: create or replace the file. Only a key with `storage: "all"` can write to a space that does not exist yet, which creates it.
- `DELETE /storage/:space/:key`.
- Anything outside the key's access returns 403; a revoked or unknown key returns 401.
