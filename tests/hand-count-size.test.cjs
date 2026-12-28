const { assert, test, loadModule } = require('./helpers/harness.cjs')

const Player = loadModule('src/classes/Player.ts', {
    '~/src/utils/cardTooltip': { bindCardTooltip() {} },
    '~/src/utils/skillTooltip': { bindGeneralSkillTooltip() {} },
}).default

// 和 Phaser 一樣：動畫從「當下的大小」開始，放大後再縮回開始時的大小；被停掉的動畫不會再改大小
function tweens() {
    let running = []
    return {
        add: ({ targets, scale }) => running.push({ target: targets, start: targets.scale, scale }),
        killTweensOf: (target) => (running = running.filter((tween) => tween.target !== target)),
        half: () => running.forEach((tween) => (tween.target.scale = (tween.start + tween.scale) / 2)),
        finish: () => {
            running.forEach((tween) => (tween.target.scale = tween.start))
            running = []
        },
    }
}

function seat() {
    const player = Object.create(Player.prototype)
    const manager = tweens()
    Object.assign(player, {
        hand: { size: 4 }, equipments: ['', '', '', ''], delayScrolls: [], hp: 3, scene: { tweens: manager },
        handText: { text: '手牌: 4', scale: 1, setText(text) { this.text = text }, setScale(scale) { this.scale = scale } },
    })
    const update = (size) => player.updatePlayerData({ hand: { size }, equipments: ['', '', '', ''], delayScrolls: [], hp: 3 })
    return { player, manager, update }
}

test('手牌數變動一次：放大後縮回原本的大小', () => {
    const { player, manager, update } = seat()
    update(3)
    manager.half()
    assert.ok(player.handText.scale > 1)
    manager.finish()
    assert.equal(player.handText.scale, 1)
    assert.equal(player.handText.text, '手牌: 3')
})

test('動畫播到一半手牌數又變了：播完仍是原本的大小，不會一直停在放大的樣子', () => {
    const { player, manager, update } = seat()
    update(3)
    manager.half()
    update(5)
    manager.finish()
    assert.equal(player.handText.scale, 1)
    assert.equal(player.handText.text, '手牌: 5')
})
