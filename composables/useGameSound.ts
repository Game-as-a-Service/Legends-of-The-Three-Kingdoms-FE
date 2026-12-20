import { onMounted, ref, watch, type ShallowRef } from 'vue'
import type BattleScene from '~/src/classes/BattleScene'

const storageKey = 'three-kingdoms.audioMuted'

export const useGameSound = (scene: ShallowRef<BattleScene | null>) => {
    const audioMuted = ref(true)
    onMounted(() => {
        try {
            const saved = window.localStorage.getItem(storageKey)
            if (saved === 'true' || saved === 'false') {
                audioMuted.value = saved === 'true'
            } else if (saved !== null) {
                console.warn('Invalid saved game sound preference:', saved)
            }
        } catch (error) {
            console.warn('Unable to restore game sound preference:', error)
        }
        watch(
            audioMuted,
            (muted) => {
                try {
                    window.localStorage.setItem(storageKey, String(muted))
                } catch (error) {
                    console.warn('Unable to save game sound preference:', error)
                }
            },
            { flush: 'sync' },
        )
    })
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
