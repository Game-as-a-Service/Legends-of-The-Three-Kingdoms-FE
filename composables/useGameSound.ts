import { ref, watch, type ShallowRef } from 'vue'
import type BattleScene from '~/src/classes/BattleScene'

export const useGameSound = (scene: ShallowRef<BattleScene | null>) => {
    const audioMuted = ref(true)
    watch(
        [scene, audioMuted],
        ([currentScene, muted]) => {
            currentScene?.setAudioMuted(muted)
        },
        { immediate: true, flush: 'sync' },
    )

    const toggleSound = () => {
        audioMuted.value = !audioMuted.value
    }

    return { audioMuted, toggleSound }
}
