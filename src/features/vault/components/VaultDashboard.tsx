import { useOverview } from "../../sharing/useOverview";
import Tools from "../../sharing/Tools";
import { tools } from "../../library/model";
import ServerActivity from "../../activity/ServerActivity";
import { ShieldCheck } from "lucide-react";
import { useAuthStore } from "../../auth/stores/useAuthStore";
import BulkDeleteModal from "./BulkDeleteModal";
import DocumentCard from "./DocumentCard";
import DocumentRow from "./DocumentRow";
import DownloadAuthModal from "./DownloadAuthModal";
import FileUploadModal from "./FileUploadModal";
import { useTransfers } from "./useTransfers";
import Workspace from "../../library/Workspace";
import { useLibrary } from "../../library/useLibrary";
import Security from "../../security/Security";
import Settings from "../../security/Settings";
import Backup from "../../security/Backup";
import type { VaultDocument } from "../../../shared/types";
import type { ReactNode } from "react";

export default function VaultDashboard() {
  const {
    uploadOpen, setUploadOpen, downloadingId, authModalOpen, setupOpen, setSetupOpen,
    passwordStatus, setPasswordStatus, setStatusRefresh, passwordStatusError,
    setupNotice, setSetupNotice, selectedIds, setSelectedIds, bulkDeleteMode,
    setBulkDeleteMode, documents, isLoading, error, requestSetup, handleDownload,
    handleAuthenticated, handleAuthModalClose, handleSignOut, handleToggleSelect,
    docsForBulkDelete,
  } = useTransfers();
  const state = useOverview();
  const { library, save, warning, saving, phase, reload, revision } = useLibrary();
  const blocked = passwordStatus === "loading" || passwordStatus === "error";
  const trashedDocs = documents.filter((d) => Boolean(library.items[d.id]?.trashed));
  const modalDocs = bulkDeleteMode === "trash" ? trashedDocs : docsForBulkDelete;

  const setupControls = (
    <>
      {passwordStatusError && <p role="alert">{passwordStatusError}</p>}
      <button id="setup-password-button" disabled={blocked} onClick={() => { setSetupNotice(null); setSetupOpen(true); }}>
        Crear contraseña de descarga y eliminación
      </button>
      {passwordStatus === "error" && (
        <button onClick={() => { setPasswordStatus("loading"); setStatusRefresh((n) => n + 1); }}>
          Reintentar comprobación
        </button>
      )}
    </>
  );
  const libraryStatus = (
    <>
      {phase === "loading" && <span>Sincronizando biblioteca…</span>}
      {warning && <p role="alert">{warning}</p>}
      {phase === "blocked" && <button onClick={() => void reload()}>Sincronizar biblioteca</button>}
    </>
  );
  function remove(mode: "all" | "selected" | "trash") {
    if (passwordStatus === "missing") requestSetup();
    else setBulkDeleteMode(mode);
  }
  function renderFooter(section: string, _visible: unknown, folder = "") {
    if (section === "Documentos" && !folder && documents.length > 0)
      return <button className="danger-btn" disabled={blocked || isLoading} onClick={() => remove("all")}>Borrar todo</button>;
    if (section === "Papelera" && trashedDocs.length > 0)
      return <button className="danger-btn" disabled={blocked || isLoading} onClick={() => remove("trash")}>Vaciar papelera</button>;
    return null;
  }
  const itemProps = (doc: VaultDocument, itemTools: ReactNode) => ({
    doc,
    tools: itemTools,
    selected: selectedIds.includes(doc.id),
    busy: isLoading || saving,
    authorizationUnavailable: blocked,
    passwordConfigured: passwordStatus === "configured",
    onRequestSetup: requestSetup,
    onToggleSelect: handleToggleSelect,
    downloading: downloadingId,
    onDownload: handleDownload,
  });
  const compactAuth = passwordStatus === "configured" && !setupNotice && phase === "ready" && !warning;
  return (
    <div>
      <Workspace
        pending={state.data?.inbox.length}
        docs={documents}
        library={library}
        save={save}
        disabled={phase !== "ready"}
        footer={renderFooter}
        loading={isLoading && !documents.length}
        selectPage={(ids) =>
          setSelectedIds((prev) => prev.filter((id) => !ids.includes(id)).concat(ids.every((id) => prev.includes(id)) ? [] : ids))
        }
        toolbar={
          <>
            <button onClick={() => useAuthStore.getState().lockVaultInMemory("Bóveda bloqueada. Vuelve a identificarte.")}>Bloquear</button>
            <button onClick={handleSignOut}>Cerrar Sesión</button>
          </>
        }
        actions={
          <>
            {selectedIds.length > 0 && (
              <button disabled={isLoading || blocked} onClick={() => remove("selected")}>
                Eliminar seleccionados ({selectedIds.length})
              </button>
            )}
            <button className="primary" disabled={isLoading} onClick={() => setUploadOpen(true)}>
              Proteger Nuevo Documento
            </button>
          </>
        }
        notice={
          <>
            {compactAuth ? (
              <div className="auth-pill">
                <ShieldCheck size={15} />
                <span>Contraseña de descarga y eliminación configurada.</span>
              </div>
            ) : (
              <section className="panel tools">
                <ShieldCheck size={18} />
                {passwordStatus === "configured" ? <span>Contraseña de descarga y eliminación configurada.</span> : setupControls}
                {setupNotice && <p>{setupNotice}</p>}
                {libraryStatus}
              </section>
            )}
            {error && !uploadOpen && <p role="alert">{error}</p>}
          </>
        }
        extra={(s) =>
          tools.includes(s) ? (
            <Tools section={s} docs={documents} {...{ state, library, save, revision }} />
          ) : s === "Actividad" ? (
            <ServerActivity />
          ) : s === "Seguridad" ? (
            <>
              {phase !== "ready" || warning ? <div className="panel tools">{libraryStatus}</div> : null}
              <Security configured={passwordStatus === "configured"} setupControls={setupControls} notice={setupNotice} />
            </>
          ) : s === "Ajustes" ? (
            <>
              <Settings />
              {phase === "ready" && <Backup library={library} />}
            </>
          ) : null
        }
        row={(doc, itemTools) => <DocumentRow key={doc.id} {...itemProps(doc, itemTools)} />}
        card={(doc, itemTools) => <DocumentCard key={doc.id} {...itemProps(doc, itemTools)} />}
      />
      <FileUploadModal open={uploadOpen} onClose={() => setUploadOpen(false)} />
      <DownloadAuthModal
        intent="create" open={setupOpen}
        onClose={() => { setSetupOpen(false); setStatusRefresh((n) => n + 1); }}
        onCreated={() => {
          setPasswordStatus("configured");
          setSetupOpen(false);
          setSetupNotice("Contraseña creada. Se solicitará al autorizar la primera descarga o eliminación.");
        }}
      />
      <DownloadAuthModal open={authModalOpen} onClose={handleAuthModalClose} onAuthenticated={handleAuthenticated} onRequestSetup={requestSetup} />
      <BulkDeleteModal
        open={bulkDeleteMode !== null} docsToDelete={modalDocs}
        isDeleteAll={bulkDeleteMode === "all"} isEmptyTrash={bulkDeleteMode === "trash"}
        onClose={() => setBulkDeleteMode(null)}
        onDeleted={() => {
          if (bulkDeleteMode === "trash" && phase === "ready") {
            const deleted = new Set(trashedDocs.map((d) => d.id));
            const nextItems = Object.fromEntries(Object.entries(library.items).filter(([id]) => !deleted.has(id)));
            void save({ ...library, items: nextItems });
          }
          setSelectedIds([]);
          setBulkDeleteMode(null);
        }}
      />
    </div>
  );
}
