import { getCardEffect } from './cardEffects'

export const CARD_TOOLTIP_DELAY = 1000
const controllers = new WeakMap<Phaser.Scene, CardTooltipController>()

interface EffectDescription {
    category: string
    effect: string
}

interface Hover {
    target: Phaser.GameObjects.GameObject
    name: string
    description: EffectDescription
    pointer: Phaser.Input.Pointer
    x: number
    y: number
}

class CardTooltipController {
    private hover?: Hover
    private timer?: Phaser.Time.TimerEvent
    private text?: Phaser.GameObjects.Text

    constructor(private scene: Phaser.Scene) {
        scene.input.on('pointermove', this.move)
        scene.input.on('pointerdown', this.clear)
        scene.events.on('postupdate', this.checkVisibility)
        scene.events.once('shutdown', this.destroy)
        scene.events.once('destroy', this.destroy)
    }

    start(
        target: Phaser.GameObjects.GameObject,
        name: string,
        description: EffectDescription,
        pointer: Phaser.Input.Pointer,
    ) {
        this.clear()
        if (pointer.wasTouch) return
        this.hover = { target, name, description, pointer, x: pointer.x, y: pointer.y }
        this.schedule()
    }

    end(target: Phaser.GameObjects.GameObject) {
        if (this.hover?.target === target) this.clear()
    }

    private isVisible() {
        let object: Phaser.GameObjects.GameObject | null = this.hover?.target || null
        while (object) {
            if (!object.active) return false
            if ('visible' in object && !object.visible) return false
            if ('alpha' in object && object.alpha === 0) return false
            object = object.parentContainer
        }
        return Boolean(this.hover?.target.input?.enabled)
    }

    private hide() {
        this.timer?.remove(false)
        this.timer = undefined
        this.text?.destroy()
        this.text = undefined
    }

    private schedule() {
        this.timer = this.scene.time.delayedCall(CARD_TOOLTIP_DELAY, () => {
            this.timer = undefined
            const hover = this.hover
            if (!hover || !this.isVisible()) {
                this.clear()
                return
            }
            const description = hover.description
            const { width, height } = this.scene.scale
            const padding = 12
            const margin = 8
            const wrapWidth = Math.max(1, Math.min(296, width - margin * 2 - padding * 2))
            this.text = this.scene.add
                .text(0, 0, `${hover.name}｜${description.category}\n${description.effect}`, {
                    fontSize: '18px',
                    color: '#ffffff',
                    backgroundColor: '#1f2937',
                    padding: { x: padding, y: padding },
                    wordWrap: { width: wrapWidth, useAdvancedWrap: true },
                })
                .setOrigin(0)
                .setDepth(10000)
                .setScrollFactor(0)
            const text = this.text
            const x = Math.max(margin, Math.min(hover.x + 16, width - text.width - margin))
            const below = hover.y + 20
            const y = Math.max(
                margin,
                Math.min(
                    below + text.height <= height - margin ? below : hover.y - text.height - 16,
                    height - text.height - margin,
                ),
            )
            text.setPosition(x, y)
        })
    }

    private move = (pointer: Phaser.Input.Pointer) => {
        const hover = this.hover
        if (
            !hover ||
            hover.pointer.id !== pointer.id ||
            (hover.x === pointer.x && hover.y === pointer.y)
        )
            return
        this.hide()
        hover.x = pointer.x
        hover.y = pointer.y
        this.schedule()
    }

    private checkVisibility = () => {
        if (this.hover && !this.isVisible()) this.clear()
    }

    private clear = () => {
        this.hide()
        this.hover = undefined
    }

    private destroy = () => {
        this.clear()
        this.scene.input.off('pointermove', this.move)
        this.scene.input.off('pointerdown', this.clear)
        this.scene.events.off('postupdate', this.checkVisibility)
        this.scene.events.off('shutdown', this.destroy)
        this.scene.events.off('destroy', this.destroy)
        controllers.delete(this.scene)
    }
}

export function bindCardTooltip(
    scene: Phaser.Scene,
    target: Phaser.GameObjects.GameObject,
    name: string,
) {
    const description = getCardEffect(name)
    if (!description) {
        console.warn(`[cardTooltip] 找不到卡牌效果說明：${name}`)
        return () => {}
    }
    return bindEffectTooltip(scene, target, name, description)
}

export function bindEffectTooltip(
    scene: Phaser.Scene,
    target: Phaser.GameObjects.GameObject,
    name: string,
    description: EffectDescription,
) {
    let controller: CardTooltipController | undefined
    const clear = () => controller?.end(target)
    target.on('pointerover', (pointer: Phaser.Input.Pointer) => {
        controller = controllers.get(scene)
        if (!controller) {
            controller = new CardTooltipController(scene)
            controllers.set(scene, controller)
        }
        controller.start(target, name, description, pointer)
    })
    target.on('pointerout', clear)
    target.on('pointerdown', clear)
    target.on('destroy', clear)
    return clear
}
