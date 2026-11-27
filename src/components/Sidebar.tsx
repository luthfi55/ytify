import { For } from "solid-js";
import { BRAND } from "@brand";
import { navStore, openSubView, t } from "@stores";
import { handleNavClick } from "./HeaderNav";

const NAV_ITEMS = [
  { key: "home", icon: "ri-home-5", label: "nav_home" },
  { key: "queue", icon: "ri-order-play", label: "nav_queue" },
  { key: "search", icon: "ri-search-2", label: "nav_search" },
  { key: "library", icon: "ri-archive-stack", label: "nav_library" },
] as const;

/**
 * Wide shell navigation rail. Mirrors the header tabs and bottom bar:
 * same features, same handleNavClick routing, active state from navStore.
 */
export default function Sidebar() {
  return (
    <nav class="app-sidebar-nav" aria-label={BRAND.name}>
      <For each={NAV_ITEMS}>
        {(item) => (
          <button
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
      <button
        class="sidebar-item"
        classList={{ active: navStore.active === "list" }}
        aria-label={t("nav_list")}
        onclick={() => handleNavClick("list")}
      >
        <i
          class={
            "ri-play-list-2-" + (navStore.active === "list" ? "fill" : "line")
          }
        ></i>
        <span class="sidebar-item-label">{t("nav_list")}</span>
      </button>
      <div class="sidebar-spacer"></div>
      <button
        class="sidebar-item"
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
    </nav>
  );
}
