import { navStore, openSubView, t, getList } from "@stores";
import { drawer } from "@config";
import { fetchCollection } from "@modules/library";

export default function NavBar() {
  return (
    <nav class="app-navbar">
      <button
        type="button"
        class="nav-button"
        classList={{ on: navStore.active === "home" }}
        aria-label={t("nav_home")}
        onclick={() => {
          if (navStore.active === "home") {
            navStore.home.ref?.scrollIntoView({ behavior: "smooth" });
          } else {
            openSubView("home");
          }
        }}
      >
        <i class={"ri-home-5-" + (navStore.active === "home" ? "fill" : "line")}></i>
        <span>{t("nav_home")}</span>
      </button>

      <button
        type="button"
        class="nav-button"
        classList={{ on: navStore.active === "queue" }}
        aria-label={t("nav_queue")}
        onclick={() => {
          if (navStore.active === "queue") {
            navStore.queue.ref?.scrollIntoView({ behavior: "smooth" });
          } else {
            openSubView("queue");
          }
        }}
      >
        <i class="ri-order-play-fill"></i>
        <span>{t("nav_queue")}</span>
      </button>

      <button
        type="button"
        class="nav-button"
        classList={{ on: navStore.active === "search" }}
        aria-label={t("nav_search")}
        onclick={() => {
          if (navStore.active === "search") {
            navStore.search.ref?.scrollIntoView({ behavior: "smooth" });
          } else {
            openSubView("search");
          }
        }}
      >
        <i
          class={
            "ri-search-2-" + (navStore.active === "search" ? "fill" : "line")
          }
        ></i>
        <span>{t("nav_search")}</span>
      </button>

      <button
        type="button"
        class="nav-button"
        classList={{ on: navStore.active === "library" }}
        aria-label={t("nav_library")}
        onclick={() => {
          if (navStore.active === "library") {
            navStore.library.ref?.scrollIntoView({ behavior: "smooth" });
          } else {
            openSubView("library");
          }
        }}
      >
        <i
          class={
            "ri-archive-stack-" +
            (navStore.active === "library" ? "fill" : "line")
          }
        ></i>
        <span>{t("nav_library")}</span>
      </button>

      <button
        type="button"
        class="nav-button nav-list-btn"
        classList={{ on: navStore.active === "list" }}
        aria-label={t("nav_list")}
        onclick={() => {
          if (navStore.active === "list") {
            navStore.list.ref?.scrollIntoView({ behavior: "smooth" });
          } else if (drawer.lastList) {
            const { id, type, shared } = drawer.lastList;
            if (type === "collection") fetchCollection(id, shared);
            else getList(id, type as any);
          } else {
            openSubView("list");
          }
        }}
      >
        <i class="ri-play-list-2-fill"></i>
        <span>{t("nav_list")}</span>
      </button>
    </nav>
  );
}
