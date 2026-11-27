import { Show } from "solid-js";
import { navStore, openSubView, searchStore, store, t } from "@stores";
import CloudSyncIcon from "./CloudSyncIcon";
import PlayerToggle from "./PlayerToggle";

function focusSearchInput(attempt = 0) {
  const searchInput = document.querySelector<HTMLInputElement>(".superInput");
  if (searchInput) searchInput.focus();
  else if (attempt < 20)
    requestAnimationFrame(() => focusSearchInput(attempt + 1));
}

/** Wide-shell top bar: global search launcher and status actions. */
export default function TopBar() {
  return (
    <header class="app-top-bar">
      <button
        type="button"
        class="topbar-search truncate"
        aria-label={t("nav_search")}
        onclick={() => {
          openSubView("search");
          focusSearchInput();
        }}
      >
        <i class="ri-search-2-line"></i>
        <span class="truncate">
          <Show when={searchStore.query} fallback={t("search_placeholder")}>
            {searchStore.query}
          </Show>
        </span>
        <kbd>/</kbd>
      </button>

      <div class="topbar-actions">
        <span class="topbar-locale">{store.locale.toUpperCase()}</span>
        <CloudSyncIcon id="syncNowTop" />
        <PlayerToggle />
        <Show when={navStore.active !== "settings"}>
          <i
            class="ri-settings-line"
            aria-label={t("nav_settings")}
            onclick={() => openSubView("settings")}
          ></i>
        </Show>
      </div>
    </header>
  );
}
