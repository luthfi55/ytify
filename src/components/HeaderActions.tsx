import { Show } from "solid-js";
import { navStore, t, openSubView } from "@stores";
import CloudSyncIcon from "@components/CloudSyncIcon";
import Dropdown from "@features/Library/Dropdown";
import PlayerToggle from "@components/PlayerToggle";

export default function HeaderActions() {
  return (
    <>
      <div class="right-group">
        <CloudSyncIcon />
        <PlayerToggle />
        <Show when={navStore.active !== "settings"}>
          <i
            class="ri-settings-line"
            aria-label={t("nav_settings")}
            onclick={() => openSubView("settings")}
          ></i>
        </Show>
      </div>

      <Dropdown />
    </>
  );
}