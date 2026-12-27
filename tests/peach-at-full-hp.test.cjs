const { assert, test, makePlayer, makeGame, cardIdMatching } = require('./helpers/harness.cjs')

const peachId = cardIdMatching((card) => card.name === '桃')

function setup(hp, roleId = 'Rebel') {
    const game = makeGame()
    game.gameData.round = { roundPhase: 'Action', currentRoundPlayer: 'me', activePlayer: 'me' }
    const player = makePlayer(game)
    game.me = player
    player.general = { name: '黃蓋', hp: 4 }
    player.roleId = roleId
    player.hp = hp
    player.scene.tweens = { add() {} }
    player.blocked = []
    player.showKillBlockedReason = (message) => player.blocked.push(message)
    const card = { id: peachId, name: '桃', instance: { x: 60, y: 515, setAlpha() {} } }
    player.handCards = [card]
    return { player, card }
}

for (const [label, hp, role, allowed] of [
    ['體力已滿', 4, 'Rebel', false],
    ['已受傷', 3, 'Rebel', true],
    ['主公上限多 1 點，4 點體力算受傷', 4, 'Monarch', true],
    ['主公 5 點體力已滿', 5, 'Monarch', false],
]) {
    test(`桃：${label} → ${allowed ? '可以選' : '說明不能用，牌留在手上'}`, () => {
        const { player, card } = setup(hp, role)
        player.playCardHandler(card)
        assert.equal(player.selectedCard, allowed ? card : null)
        assert.equal(player.blocked.length, allowed ? 0 : 1)
    })
}

test('桃：體力已滿仍可以在別人瀕死時出桃', () => {
    const { player, card } = setup(4)
    player.event = 'AskPeachEvent'
    player.playCardHandler(card)
    assert.equal(player.selectedCard, card)
})
