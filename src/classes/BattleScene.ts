import type { Audios } from '~/src/types'
import threeKingdomsCards from '~/assets/cards.json'
export default class BattleScene extends Phaser.Scene {
    audioMute: boolean
    audios?: Audios
    constructor() {
        super({ key: 'battleScene' })
        // 添加自己的變數
        this.audioMute = true
        // this.audios = audios
    }
    init(data: { audios: Audios }) {
        // 初始化
        this.audios = data.audios
    }
    preload() {
        // 預加載
        if (!this.audios) return
        // 預加載音樂
        Object.entries(this.audios).forEach(([key, value]) => {
            this.load.audio(key, value)
        })
    }
    setAudioMuted(muted: boolean) {
        this.audioMute = muted
        this.sound.setMute(muted)
        if (muted) this.sound.stopAll()
    }
    playGameStart() {
        if (!this.audioMute) this.sound.play('gameStart')
    }
    playCardEffect(effectName: string) {
        const card = Object.values(threeKingdomsCards).find((card) => card.name === effectName)
        if (!card) {
            console.warn('Unknown card effect sound', effectName)
            return
        }
        if (!this.audioMute && card.audio) this.sound.play(card.audio)
    }
    create() {
        this.setAudioMuted(this.audioMute)
        console.log('BattleScene created', this)
    }
}
