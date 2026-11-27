import {
  createEffect,
  createMemo,
  createSignal,
  For,
  lazy,
  on,
  onMount,
  Show,
} from "solid-js";
import "./Home.css";
import { BRAND } from "@brand";
import StreamItem from "@components/StreamItem";
import { config } from "@config";
import { getCollection, getCollectionItems } from "@modules/library";
import { MediaDetails, PlayButton } from "@components/MediaPartials";
import {
  getHomeFeed,
  isHomeFeedFresh,
  loadMoreHomeFeed,
  refreshHomeFeed,
} from "@modules/homeFeed";
import {
  HOME_FEED_MAX,
  HOME_PAGE_SIZE,
  type HomeFeedCache,
} from "@modules/homeFeedRanking";
import {
  filterFeedback,
  homeFeedbackVersion,
} from "@modules/homeFeedback";
import {
  openSubView,
  playerStore,
  queueStore,
  setNavStore,
  setQueueStore,
  setStore,
  store,
  t,
} from "@stores";

type HomeState = "loading" | "ready" | "empty" | "off" | "error";

/** Time-of-day greeting shown in the overview hero. */
function greetingKey(): TranslationKeys {
  const hour = new Date().getHours();
  if (hour < 12) return "home_greeting_morning";
  if (hour < 18) return "home_greeting_afternoon";
  return "home_greeting_evening";
}

const MediaArtwork = lazy(
  () => import("@components/MediaPartials/MediaArtwork"),
);

export default function () {
  let homeSection!: HTMLElement;
  const [state, setState] = createSignal<HomeState>("loading");
  const [pool, setPool] = createSignal<YTItem[]>([]);
  const [visible, setVisible] = createSignal(HOME_PAGE_SIZE);
  const [exhausted, setExhausted] = createSignal(false);
  const [refreshing, setRefreshing] = createSignal(false);
  const [loadingMore, setLoadingMore] = createSignal(false);

  function applyCache(cache: HomeFeedCache): YTItem[] {
    const next = filterFeedback(cache.pool);
    setPool(next);
    setExhausted(cache.exhausted);
    setVisible(Math.min(HOME_PAGE_SIZE, next.length));
    return next;
  }

  async function refresh() {
    if (refreshing()) return;
    setRefreshing(true);
    try {
      const previousVisible = visible();
      const next = applyCache(await refreshHomeFeed());
      setVisible(
        Math.min(Math.max(previousVisible, HOME_PAGE_SIZE), next.length),
      );
      setState(next.length ? "ready" : "empty");
    } catch {
      if (pool().length) setStore("snackbar", t("home_error"));
      else setState("error");
    } finally {
      setRefreshing(false);
    }
  }

  function load() {
    if (!config.history) {
      setState("off");
      return;
    }

    const historyIds = getCollection("history");
    if (!historyIds.length) {
      setState("empty");
      return;
    }

    const cache = getHomeFeed();
    if (cache) {
      const next = applyCache(cache);
      if (next.length) {
        setState("ready");
        if (!isHomeFeedFresh(cache, historyIds)) void refresh();
        return;
      }
    }

    setState("loading");
    void refresh();
  }

  onMount(() => {
    setNavStore("home", "ref", homeSection);
    homeSection.scrollIntoView();
    load();
  });

  createEffect(
    on(
      homeFeedbackVersion,
      () => {
        const cache = getHomeFeed();
        if (!cache) return;
        const next = filterFeedback(cache.pool);
        setPool(next);
        setExhausted(cache.exhausted);
        if (next.length < HOME_PAGE_SIZE / 2 && next.length < HOME_FEED_MAX) {
          void refresh();
        }
      },
      { defer: true },
    ),
  );

  const visibleItems = createMemo(() => {
    homeFeedbackVersion();
    return filterFeedback(pool()).slice(0, visible());
  });

  /* Latest plays from the on-device history collection */
  const recentItems = createMemo(() => {
    store.libraryUpdated;
    return getCollectionItems("history").slice(0, 8);
  });

  const hasMore = createMemo(
    () =>
      visible() < pool().length ||
      (!exhausted() && pool().length < HOME_FEED_MAX),
  );

  function handlePlay(item: YTItem) {
    if (queueStore.list.length && !queueStore.homeSession) return;
    const cache = getHomeFeed();
    if (!cache) return;

    const source = filterFeedback(cache.pool);
    const index = source.findIndex((candidate) => candidate.id === item.id);
    if (index === -1) return;

    setQueueStore("list", source.slice(index + 1));
    setQueueStore("homeSession", true);
  }

  async function handleLoadMore() {
    const nextVisible = Math.min(visible() + HOME_PAGE_SIZE, HOME_FEED_MAX);
    if (nextVisible <= visible() || loadingMore()) return;

    const cache = getHomeFeed();
    if (!cache) return;

    const filtered = filterFeedback(cache.pool);
    if (filtered.length >= nextVisible || cache.exhausted) {
      setVisible(Math.min(nextVisible, filtered.length));
      return;
    }

    setLoadingMore(true);
    try {
      const updated = await loadMoreHomeFeed(nextVisible);
      const next = filterFeedback(updated.pool);
      setPool(next);
      setExhausted(updated.exhausted);
      setVisible(Math.min(nextVisible, next.length));
    } catch {
      setStore("snackbar", t("home_error"));
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <section class="homeSection" ref={homeSection}>
      <div class="home-overview-head">
        <div class="home-heading">
          <div class="eyebrow">
            {BRAND.name} / {t("nav_home")}
          </div>
          <h1>{t(greetingKey())}</h1>
          <p>{t("home_subtitle")}</p>
        </div>
        <div class="home-head-actions">
          <button
            type="button"
            class="home-refresh"
            aria-label={t("home_refresh")}
            onclick={() => void refresh()}
            disabled={refreshing()}
          >
            <i
              class={
                refreshing()
                  ? "ri-loader-3-line loading-spinner"
                  : "ri-refresh-line"
              }
            ></i>
          </button>
          <button
            type="button"
            class="home-refresh"
            aria-label={t("nav_settings")}
            onclick={() => openSubView("settings")}
          >
            <i class="ri-settings-line"></i>
          </button>
        </div>
      </div>

      <Show when={playerStore.stream.id}>
        <div class="home-continue">
          <Show when={config.loadImage}>
            <MediaArtwork />
          </Show>
          <div class="home-continue-details">
            <p class="home-continue-label">{t("home_continue")}</p>
            <MediaDetails idPrefix="continue" />
          </div>
          <PlayButton id="homePlayButton" />
          <progress
            class="home-continue-progress"
            value={(playerStore.currentTime / playerStore.fullDuration) || 0}
          ></progress>
        </div>
      </Show>

      <Show when={state() === "loading"}>
        <div class="home-section-head">
          <h2>{t("home_title")}</h2>
        </div>
        <div class="home-skeleton-grid" aria-label={t("home_loading")}>
          <div class="home-skeleton-card"><i></i><span></span><small></small></div>
          <div class="home-skeleton-card"><i></i><span></span><small></small></div>
          <div class="home-skeleton-card"><i></i><span></span><small></small></div>
        </div>
      </Show>

      <Show when={state() === "ready"}>
        <div class="home-section-head">
          <h2>{t("home_title")}</h2>
        </div>
        <div class="home-feed">
          <For each={visibleItems()}>
            {(item) => (
              <StreamItem
                {...item}
                context={item.context}
                onPlay={handlePlay}
              />
            )}
          </For>
        </div>
        <Show when={hasMore()}>
          <button
            type="button"
            class="home-more"
            onclick={() => void handleLoadMore()}
            disabled={loadingMore()}
          >
            {loadingMore() ? t("home_loading") : t("home_load_more")}
          </button>
        </Show>
      </Show>

      <Show when={recentItems().length}>
        <div class="home-section-head">
          <h2>{t("library_history")}</h2>
        </div>
        <div class="home-recent">
          <For each={recentItems()}>
            {(item) => <StreamItem {...item} />}
          </For>
        </div>
      </Show>

      <Show when={state() === "empty" || state() === "off"}>
        <div class="home-empty-card">
          <div class="home-empty-icon" aria-hidden="true">
            <i class="ri-search-2-line"></i>
          </div>
          <h2>{t("home_empty_title")}</h2>
          <p>
            {state() === "off"
              ? t("home_history_off")
              : t("home_empty_body")}
          </p>
          <div class="home-empty-actions">
            <button
              type="button"
              class="home-cta home-cta-primary"
              onclick={() => openSubView("search")}
            >
              {t("home_empty_cta")}
            </button>
            <Show when={state() === "off"}>
              <button
                type="button"
                class="home-cta"
                onclick={() => openSubView("settings")}
              >
                {t("home_settings_link")}
              </button>
            </Show>
          </div>
        </div>
      </Show>

      <Show when={state() === "error"}>
        <div class="home-error-card">
          <p>{t("home_error")}</p>
          <button
            type="button"
            class="home-cta"
            onclick={() => void refresh()}
          >
            {t("home_retry")}
          </button>
        </div>
      </Show>
    </section>
  );
}
