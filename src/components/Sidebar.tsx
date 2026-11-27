import { For } from "solid-js";
import { BRAND } from "@brand";
import { navStore, openSubView, t } from "@stores";
import { fetchCollection } from "@modules/library";
import { handleNavClick } from "./HeaderNav";

const NAV_ITEMS = [
  { key: "home", icon: "ri-home-5", label: "nav_home" },
  { key: "queue", icon: "ri-order-play", label: "nav_queue" },
  { key: "search", icon: "ri-search-2", label: "nav_search" },
  { key: "library", icon: "ri-archive-stack", label: "nav_library" },
  { key: "list", icon: "ri-play-list-2", label: "nav_list" },
] as const;

const COLLECTIONS = [
  { id: "history", label: "library_history" },
  { id: "favorites", label: "library_favorites" },
  { id: "listenLater", label: "library_listen_later" },
] as const;

/** Wide-shell navigation with real routes and reserved collection shortcuts. */
export default function Sidebar() {
  return (
    <div class="sidebar-content">
      <div class="sidebar-brand">
        <span class="sidebar-brand-mark" aria-hidden="true"></span>
        <div class="sidebar-brand-copy">
          <strong>{BRAND.name}</strong>
          <span>{BRAND.tagline}</span>
        </div>
      </div>

      <nav class="app-sidebar-nav" aria-label={BRAND.name}>
        <For each={NAV_ITEMS}>
          {(item) => (
            <button
              type="button"
              class="sidebar-item"
              classList={{ active: navStore.active === item.key }}
              aria-label={t(item.label)}
              onclick={() => handleNavClick(item.key)}
            >
              <i
                class={
                  item.icon +
                  (navStore.active === item.key ? "-fill" : "-line")
                }
              ></i>
              <span class="sidebar-item-label">{t(item.label)}</span>
            </button>
          )}
        </For>
      </nav>

      <div class="sidebar-collections">
        <p>Collections</p>
        <For each={COLLECTIONS}>
          {(item) => (
            <button
              type="button"
              class="sidebar-collection"
              onclick={() => fetchCollection(item.id)}
            >
              <i></i>
              <span>{t(item.label)}</span>
            </button>
          )}
        </For>
      </div>

      <div class="sidebar-spacer"></div>

      <button
        type="button"
        class="sidebar-item sidebar-settings"
        classList={{ active: navStore.active === "settings" }}
        aria-label={t("nav_settings")}
        onclick={() => openSubView("settings")}
      >
        <i
          class={
            "ri-settings-" + (navStore.active === "settings" ? "fill" : "line")
          }
        ></i>
        <span class="sidebar-item-label">{t("nav_settings")}</span>
      </button>
    </div>
  );
}
