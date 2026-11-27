import { Show } from "solid-js";
import { BRAND } from "@brand";
import { navStore, openSubView, searchStore, t } from "@stores";
import { handleNavClick } from "./HeaderNav";
import CloudSyncIcon from "./CloudSyncIcon";
import PlayerToggle from "./PlayerToggle";

function focusSearchInput(attempt = 0) {
  const searchInput = document.querySelector<HTMLInputElement>(".superInput");
  if (searchInput) searchInput.focus();
  else if (attempt < 20)
    requestAnimationFrame(() => focusSearchInput(attempt + 1));
}

/**
 * Wide shell top bar: brand, global search launcher and status actions.
 * The launcher routes to the Search view and focuses its input, keeping a
 * single real search surface (suggestions, filters, link capture).
 */
export default function TopBar() {
  return (
    <header class="app-top-bar">
      <button
        class="topbar-brand"
        aria-label={BRAND.name}
        onclick={() => handleNavClick("home")}
      >
        <b>{BRAND.name}</b>
        <small>{BRAND.tagline}</small>
      </button>

      <button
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
      </button>

      <div class="topbar-actions">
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
