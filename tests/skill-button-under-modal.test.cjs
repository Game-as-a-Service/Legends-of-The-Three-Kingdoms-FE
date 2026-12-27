const { assert, test, makePlayer, makeGame, modal } = require('./helpers/harness.cjs')

// 只記下按鈕底色收到的 pointerdown，由測試觸發
function sceneWithButtons(clicks) {
    const object = () => ({
        setInteractive() { return this }, setOrigin() { return this }, setDepth() { return this },
        on(name, fn) { if (name === 'pointerdown') clicks.push(fn); return this },
    })
    return { add: { rectangle: object, text: object, container: object }, input: { on() {}, off() {} }, events: { once() {}, on() {}, off() {} }, time: { delayedCall() {} } }
}

function setup() {
    const game = makeGame()
    game.gameData.round = { roundPhase: 'Action', currentRoundPlayer: 'me', activePlayer: 'me', showKill: false }
    const player = makePlayer(game)
    game.me = player
    player.instance = { add() {} }
    player.hintInstance = { ...modal(), getAt: () => ({ setText() {} }) }
    const clicks = [], used = []
    player.createSkillButton(sceneWithButtons(clicks), '武聖', 0, () => used.push('武聖'))
    return { player, used, press: () => clicks.forEach((click) => click()) }
}

test('詢問視窗或選牌框開著時，按技能沒有作用；關掉後照常可以按', () => {
    for (const name of ['confirmModal', 'selectCardModal']) {
        const { player, used, press } = setup()
        player.mainInstanceMap[name].alpha = 1
        press()
        assert.deepEqual(used, [], name)
        player.mainInstanceMap[name].alpha = 0
        press()
        assert.deepEqual(used, ['武聖'], name)
    }
})

test('詢問視窗開著時，點丈八蛇矛也不會進入出殺模式', () => {
    const { player } = setup()
    player.canTriggerViperSpear = () => true
    player.equipments = ['ESQ025', '', '', '']
    player.seats = []
    player.mainInstanceMap.confirmModal.alpha = 1
    player.handleWeaponClick()
    assert.equal(!!player.viperSpearMode, false)
})
