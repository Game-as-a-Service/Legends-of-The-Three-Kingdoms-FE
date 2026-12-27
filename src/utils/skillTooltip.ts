import { bindEffectTooltip } from './cardTooltip'
import { getGeneralSkillEffect, getSkillEffect } from './skillEffects'

export function bindSkillTooltip(
    scene: Phaser.Scene,
    target: Phaser.GameObjects.GameObject,
    name: string,
) {
    const description = getSkillEffect(name)
    if (!description) {
        console.warn(`[skillTooltip] 找不到武將技能說明：${name}`)
        return () => {}
    }
    return bindEffectTooltip(scene, target, name, description)
}

export function bindGeneralSkillTooltip(
    scene: Phaser.Scene,
    target: Phaser.GameObjects.GameObject,
    generalId: string,
    name: string,
) {
    const description = getGeneralSkillEffect(generalId)
    if (!description) {
        console.warn(`[skillTooltip] 找不到武將技能對照：${generalId}`)
        return () => {}
    }
    return bindEffectTooltip(scene, target, name, description)
}
