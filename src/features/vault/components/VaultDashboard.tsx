import { useOverview } from "../../sharing/useOverview";
import Tools from "../../sharing/Tools";
import { tools } from "../../library/model";
import ServerActivity from "../../activity/ServerActivity";
import { ShieldCheck } from "lucide-react";
import { useAuthStore } from "../../auth/stores/useAuthStore";
import BulkDeleteModal from "./BulkDeleteModal";
import DocumentRow from "./DocumentRow";
import DownloadAuthModal from "./DownloadAuthModal";
import FileUploadModal from "./FileUploadModal";

import { useTransfers } from "./useTransfers";
import Workspace from "../../library/Workspace";
import { useLibrary } from "../../library/useLibrary";
import Security from "../../security/Security";
import Settings from "../../security/Settings";
import Backup from "../../security/Backup";
export default function VaultDashboard() {
  const {
    uploadOpen,
    setUploadOpen,
    downloadingId,
    authModalOpen,
    setupOpen,
    setSetupOpen,
    passwordStatus,
    setPasswordStatus,
    setStatusRefresh,
    passwordStatusError,
    setupNotice,
    setSetupNotice,
    selectedIds,
    setSelectedIds,
    bulkDeleteMode,
    setBulkDeleteMode,
    documents,
    isLoading,
    error,
    requestSetup,
    handleDownload,
    handleAuthenticated,
    handleAuthModalClose,
    handleSignOut,
    handleToggleSelect,
    docsForBulkDelete,
  } = useTransfers();
  const state = useOverview();
  const { library, save, warning, saving, phase, reload, revision } = useLibrary();
  const blocked = passwordStatus === "loading" || passwordStatus === "error";
  const setupControls = (
    <>
      {passwordStatusError && <p role="alert">{passwordStatusError}</p>}
      <button
        id="setup-password-button"
        disabled={blocked}
        onClick={() => {
          setSetupNotice(null);
          setSetupOpen(true);
        }}
      >
        Crear contraseña de descarga y eliminación
      </button>
      {passwordStatus === "error" && (
        <button
          onClick={() => {
            setPasswordStatus("loading");
            setStatusRefresh((n) => n + 1);
          }}
        >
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
  function remove(mode: "all" | "selected") {
    if (passwordStatus === "missing") requestSetup();
    else setBulkDeleteMode(mode);
  }
  return (
    <div>
      <Workspace pending={state.data?.inbox.length}
        docs={documents}
        library={library}
        save={save}
        disabled={phase !== "ready"}
        footer={
          documents.length > 0 && (
            <footer className="danger">
              <button disabled={blocked || isLoading} onClick={() => remove("all")}>
                Borrar todo
              </button>
            </footer>
          )
        }
        loading={isLoading && !documents.length}
        selectPage={(ids) =>
          setSelectedIds((prev) => prev.filter((id) => !ids.includes(id)).concat(ids.every((id) => prev.includes(id)) ? [] : ids))
        }
        toolbar={
          <>
            <button onClick={() => useAuthStore.getState().lockVaultInMemory("Bóveda bloqueada. Vuelve a identificarte.")}>
              Bloquear
            </button>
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
            <section className="panel tools">
              <ShieldCheck size={18} />
              {passwordStatus === "configured" ? <span>Contraseña de descarga y eliminación configurada.</span> : setupControls}
              {setupNotice && <p>{setupNotice}</p>}
              {libraryStatus}
            </section>
            {error && !uploadOpen && <p role="alert">{error}</p>}
          </>
        }
        extra={(s) => tools.includes(s) ? <Tools section={s} docs={documents} {...{ state, library, save, revision }} /> :
          s === "Actividad" ? (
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
        row={(doc, tools) => (
          <DocumentRow
            key={doc.id}
            doc={doc}
            tools={ tools }
            selected={selectedIds.includes(doc.id)}
            busy={isLoading || saving}
            authorizationUnavailable={blocked}
            passwordConfigured={passwordStatus === "configured"}
            onRequestSetup={requestSetup}
            onToggleSelect={handleToggleSelect}
            downloading={downloadingId}
            onDownload={handleDownload}
          />
        )}
      />

      <FileUploadModal open={uploadOpen} onClose={() => setUploadOpen(false)} />
      <DownloadAuthModal
        intent="create"
        open={setupOpen}
        onClose={() => {
          setSetupOpen(false);
          setStatusRefresh((n) => n + 1);
        }}
        onCreated={() => {
          setPasswordStatus("configured");
          setSetupOpen(false);
          setSetupNotice("Contraseña creada. Se solicitará al autorizar la primera descarga o eliminación.");
        }}
      />
      <DownloadAuthModal open={authModalOpen}
        onClose={handleAuthModalClose}
        onAuthenticated={handleAuthenticated}
        onRequestSetup={requestSetup}
      />
      <BulkDeleteModal
        open={bulkDeleteMode !== null}
        docsToDelete={docsForBulkDelete}
        isDeleteAll={bulkDeleteMode === "all"}
        onClose={() => setBulkDeleteMode(null)}
        onDeleted={() => {
          setSelectedIds([]);
          setBulkDeleteMode(null);
        }}
      />
    </div>
  );
}
