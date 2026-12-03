import { useEffect, useRef } from "react";
import { apiClient } from "src/common/api";

type SetupCode = { code: string; expiresAt: number };

const MIN_LEFT_SECONDS = 120;

function fetchSetupCode(): Promise<SetupCode | null> {
  return apiClient.post<SetupCode>("/api/core-mcp/setup-code", {}).catch(() => null);
}

function fresh(code: SetupCode | null): code is SetupCode {
  return !!code && code.expiresAt - Date.now() / 1000 > MIN_LEFT_SECONDS;
}

export function useSetupCode(): () => Promise<string | null> {
  const next = useRef<SetupCode | null>(null);

  useEffect(() => {
    let alive = true;
    fetchSetupCode().then((code) => {
      if (alive) next.current = code;
    });
    return () => {
      alive = false;
    };
  }, []);

  return async () => {
    const setup = fresh(next.current) ? next.current : await fetchSetupCode();
    next.current = null;
    void fetchSetupCode().then((code) => {
      next.current = code;
    });
    return setup?.code ?? null;
  };
}
