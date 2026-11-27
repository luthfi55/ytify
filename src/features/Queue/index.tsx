import { onMount, Show } from "solid-js";
import "./Queue.css";
import {
  queueStore,
  setNavStore,
  t,
  setQueueStore,
  totalQueueDuration,
  markQueueEdited,
  openSubView,
} from "@stores";
import List from "./List";
import Dropdown from "./Dropdown";

export default function () {
  let queueSection!: HTMLDivElement;

  onMount(() => {
    setNavStore("queue", "ref", queueSection);
  });

  function shuffleQueue() {
    setQueueStore("list", (list) => {
      const shuffled = [...list];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      return shuffled;
    });
    markQueueEdited();
  }

  return (
    <section class="queueSection" ref={queueSection}>
      <div class="queue-page-head">
        <div class="queue-heading">
          <h1>{t("nav_queue")}</h1>
          <p>
            {t("list_streams_count", queueStore.list.length.toString())}
            <Show when={queueStore.list.length}>
              {" · "}
              {totalQueueDuration(queueStore.list)}
            </Show>
          </p>
        </div>

        <div class="queue-head-actions">
          <button
            type="button"
            class="queue-action"
            aria-label={t("queue_shuffle")}
            disabled={!queueStore.list.length}
            onclick={shuffleQueue}
          >
            <i class="ri-shuffle-line"></i>
            <span>{t("queue_shuffle")}</span>
          </button>
          <button
            type="button"
            class="queue-action"
            classList={{ on: queueStore.removeMode }}
            aria-label={t("queue_remove_mode")}
            disabled={!queueStore.list.length}
            onclick={() => {
              setQueueStore("removeMode", !queueStore.removeMode);
            }}
          >
            <i class="ri-indeterminate-circle-line"></i>
            <span>{t("queue_remove_mode")}</span>
          </button>
          <Dropdown />
        </div>
      </div>

      <Show
        when={!queueStore.isLoading}
        fallback={
          <div class="queue-loading" role="status" aria-label={t("loading")}>
            <div class="queue-skeleton-row"><i></i><span></span><small></small></div>
            <div class="queue-skeleton-row"><i></i><span></span><small></small></div>
            <div class="queue-skeleton-row"><i></i><span></span><small></small></div>
            <div class="queue-skeleton-row"><i></i><span></span><small></small></div>
          </div>
        }
      >
        <Show
          when={queueStore.list.length}
          fallback={
            <div class="queue-empty-card">
              <div class="queue-empty-icon" aria-hidden="true">
                <i class="ri-order-play-line"></i>
              </div>
              <h2>{t("queue_empty")}</h2>
              <p>{t("home_empty_body")}</p>
              <button
                type="button"
                class="queue-empty-cta"
                onclick={() => openSubView("search")}
              >
                {t("home_empty_cta")}
              </button>
            </div>
          }
        >
          <List />
        </Show>
      </Show>
    </section>
  );
}
