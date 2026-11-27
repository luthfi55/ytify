import { playNext, queueStore, t } from '@stores';

export default function PlayNextButton() {
  return (
    <button
      type="button"
      aria-label={t('player_play_next')}
      class="bar-next"
      id="playNextButton"
      disabled={!queueStore.list.length}
      onclick={playNext}
    >
      <i class="ri-skip-forward-fill"></i>
    </button>
  );
}
