import { create } from "zustand";
import { registerSensitiveCleanup } from "../../../shared/lib/sensitiveState";

export interface DownloadAuthState {
  /** Token opaco efímero emitido por vault-access (nunca la contraseña en claro). */
  downloadAuthToken: string | null;
  downloadAuthExpiresAt: number | null;
}

export interface DownloadAuthActions {
  setDownloadAuthToken: (token: string, expiresAt?: string | number) => void;
  getValidToken: () => string | null;
  reset: () => void;
}

export type DownloadAuthStore = DownloadAuthState & DownloadAuthActions;

const INITIAL_STATE: DownloadAuthState = {
  downloadAuthToken: null,
  downloadAuthExpiresAt: null,
};

export const useDownloadAuthStore = create<DownloadAuthStore>()((set, get) => ({
  ...INITIAL_STATE,

  setDownloadAuthToken: (token, expiresAt) => {
    const parsed =
      typeof expiresAt === "number"
        ? expiresAt
        : typeof expiresAt === "string"
          ? Date.parse(expiresAt)
          : Date.now() + 600_000;
    set({
      downloadAuthToken: token,
      downloadAuthExpiresAt: Number.isFinite(parsed) ? parsed : Date.now() + 600_000,
    });
  },

  getValidToken: () => {
    const { downloadAuthToken, downloadAuthExpiresAt } = get();
    if (!downloadAuthToken) return null;
    if (downloadAuthExpiresAt !== null && downloadAuthExpiresAt <= Date.now()) {
      set({ ...INITIAL_STATE });
      return null;
    }
    return downloadAuthToken;
  },

  reset: () => {
    set({ ...INITIAL_STATE });
  },
}));

registerSensitiveCleanup(() => useDownloadAuthStore.getState().reset());
