import { lazy, Show } from "solid-js";
import { config } from "@config";
import { MediaDetails } from "./MediaPartials";
import { setNavStore } from "@stores";

const MediaArtwork = lazy(
  () => import("@components/MediaPartials/MediaArtwork"),
);

export default function () {
  return (
    <div
      class="miniplayer"
      onclick={() => {
        setNavStore("player", "state", true);
        requestAnimationFrame(() => {
          const leftPanel = document.querySelector(".left-panel");
          leftPanel?.scrollIntoView({ behavior: "smooth" });
        });
      }}
    >
      <Show when={config.loadImage}>
        <MediaArtwork />
      </Show>
      <MediaDetails />
    </div>
  );
}
