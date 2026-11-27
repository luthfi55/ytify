import { Show } from "solid-js";
import { store } from "@stores";
import { config } from "@config";

/**
 * CloudSync status icon shared by view headers and the wide shell top bar.
 * Runs a sync round on click when a sync account is configured.
 */
export default function CloudSyncIcon(props: { id?: string }) {
  return (
    <Show when={config.dbsync}>
      <i
        id={props.id ?? "syncNow"}
        classList={{
          "ri-cloud-fill": store.syncState === "synced",
          "ri-loader-3-line loading-spinner": store.syncState === "syncing",
          "ri-cloud-off-fill": store.syncState === "dirty" || store.syncState === "error",
          error: store.syncState === "error",
        }}
        aria-label={
          store.syncState === "dirty" || store.syncState === "error"
            ? "Save to Cloud"
            : store.syncState === "synced"
              ? "Import from Cloud"
              : "Syncing"
        }
        onclick={() => {
          import("@modules/cloudSync").then(({ runSync }) => {
            runSync(config.dbsync);
          });
        }}
      ></i>
    </Show>
  );
}
