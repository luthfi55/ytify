import { Match, Switch } from "solid-js";
import { playerStore, t } from "@stores";

export default function (props: { id?: string }) {
  return (
    <button
      type="button"
      class="play-button"
      id={props.id ?? "playButton"}
      onclick={() => {
        const { stream, playbackState, audio } = playerStore;
        if (
          stream.id &&
          playbackState === 'playing'
        )
          audio.pause();
        else
          audio.play();
      }}
      aria-label={t('player_play_button')}
    >
      <svg
        class="play-button-icon"
        classList={{ "is-loading": playerStore.playbackState === "loading" }}
        viewBox="0 0 26 26"
        fill="currentColor"
        aria-hidden="true"
      >
        <Switch>
          <Match when={playerStore.playbackState === "playing"}>
            <path d="M7 5h4v16H7zM15 5h4v16h-4z" />
          </Match>
          <Match when={playerStore.playbackState === "none"}>
            <path d="M7 7h12v12H7z" />
          </Match>
          <Match when={playerStore.playbackState === "paused"}>
            <path d="M6 3 20 13 6 23Z" />
          </Match>
          <Match when={playerStore.playbackState === "loading"}>
            <path
              d="M13 4a9 9 0 1 1-9 9"
              fill="none"
              stroke="currentColor"
              stroke-width="2.5"
              stroke-linecap="round"
            />
          </Match>
        </Switch>
      </svg>
    </button>
  );
}
