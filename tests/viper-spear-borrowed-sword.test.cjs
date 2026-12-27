const {
    assert,
    test,
    makePlayer,
    makeGame,
    modal,
    cardData,
    cardIdMatching,
} = require('./helpers/harness.cjs')

// 丈八蛇矛回應借刀殺人：A 對 B（我）借刀，要 B 殺 C。
// BorrowedSwordEvent 只帶 attackTargetPlayerId（C），後端只接受 targetPlayerId 為 C（或留空）。

const VIPER_SPEAR_ID = 'ESQ025'
const handIds = Object.keys(cardData)
    .filter((id) => cardData[id].name === '桃')
    .slice(0, 2)
const redPeachId = cardIdMatching((card) => card.name === '桃' && card.suit === 'heart')
const plain = (value) => JSON.parse(JSON.stringify(value))

function makeHandCard(id) {
    return {
        id,
        name: cardData[id].name,
        played: false,
        selected: false,
        instance: { ...modal(), x: 1000, y: 515 },
        discardCard() {
            this.played = true
        },
    }
}

function makeViperSpearPlayer() {
    const game = makeGame()
    game.gameData.round = {
        roundPhase: 'Action',
        currentRoundPlayer: 'A',
        activePlayer: 'me',
        showKill: false,
    }
    const calls = []
    game.api = {
        useViperSpearKill: async (gameId, params) =>
            calls.push(['useViperSpearKill', plain(params)]),
        useSkillEffect: async (gameId, params) => calls.push(['useSkillEffect', plain(params)]),
    }
    const player = makePlayer(game)
    game.me = player
    player.hp = 4
    player.hasHorseSkill = () => false
    player.scene.tweens = { add() {} }
    player.hintInstance = { getAt: () => ({ setText() {} }), setAlpha() {} }
    player.arrangeCards = () => {}
    player.equipments = [VIPER_SPEAR_ID]
    player.handCards = handIds.map((id) => makeHandCard(id))
    return { player, game, calls }
}

function answerWithViperSpear(player) {
    player.handleWeaponClick()
    assert.equal(player.viperSpearMode, true, '可以發動丈八蛇矛')
    player.startViperSpearDiscard()
    player.handCards.forEach((card) => player.playCardHandler(card))
    assert.equal(player.discardCards.length, 2)
    player.submitViperSpearKill()
}

test('丈八蛇矛回應借刀殺人：targetPlayerId 送借刀指定的攻擊目標 C，而不是自己', () => {
    const { player, calls } = makeViperSpearPlayer()
    player.event = 'BorrowedSwordEvent'
    player.eventData = { borrowedPlayerId: 'me', attackTargetPlayerId: 'C' }
    answerWithViperSpear(player)
    assert.deepEqual(calls, [
        ['useViperSpearKill', { playerId: 'me', targetPlayerId: 'C', discardCardIds: handIds }],
    ])
    assert.equal(player.event, '', '送出後清掉借刀事件')
})

test('丈八蛇矛回應南蠻入侵（AskKillEvent）行為不變', () => {
    const { player, game, calls } = makeViperSpearPlayer()
    game.gameData.round.activePlayer = 'A'
    player.event = 'AskKillEvent'
    player.eventData = {}
    answerWithViperSpear(player)
    assert.deepEqual(calls, [
        ['useViperSpearKill', { playerId: 'me', targetPlayerId: 'A', discardCardIds: handIds }],
    ])
})

test('武聖回應借刀殺人：targetPlayerId 同樣送 attackTargetPlayerId（C）', async () => {
    const { player, game, calls } = makeViperSpearPlayer()
    player.generalId = 'SHU002'
    player.equipments = []
    player.handCards = [makeHandCard(redPeachId)]
    player.handCards[0].playCard = function () {
        this.played = true
    }
    player.showConversionEquipmentOptions = () => {}
    player.clearConversionEquipmentOptions = () => {}
    game.gameData.round.showKill = true
    player.event = 'BorrowedSwordEvent'
    player.eventData = { borrowedPlayerId: 'me', attackTargetPlayerId: 'C' }
    player.handleWuShengButtonClick()
    player.playCardHandler(player.handCards[0])
    await player.submitWuSheng()
    assert.equal(calls.length, 1)
    assert.equal(calls[0][0], 'useSkillEffect')
    assert.equal(calls[0][1].targetPlayerId, 'C')
})

test('丈八蛇矛：這回合已經出過殺 → 一點武器就說明，不會進入選目標；張飛不受限制', () => {
    const { game, player } = makeViperSpearPlayer()
    Object.assign(game.gameData.round, { currentRoundPlayer: 'me', showKill: true })
    player.event = ''
    player.blocked = []
    player.showKillBlockedReason = (message) => player.blocked.push(message)
    player.handleWeaponClick()
    assert.equal(player.viperSpearMode, false)
    assert.match(player.blocked[0] ?? '', /已經出過一張殺/)

    player.general = { name: '張飛' }
    player.seats = []
    player.handleWeaponClick()
    assert.equal(player.viperSpearMode, true)
})

test('丈八蛇矛：選棄牌時再點到目標不會取消目標，殺照樣送給原本的人', () => {
    const { game, player, calls } = makeViperSpearPlayer()
    game.gameData.round.currentRoundPlayer = 'me'
    player.event = ''
    const target = { id: 'C', general: { name: '夏侯惇' }, isOutofDistance: false, instance: { x: 0, y: 0 }, setPlayerSelected() {} }
    player.viperSpearMode = true
    player.viperSpearTarget = null
    player.handleViperSpearTarget(target)
    player.startViperSpearDiscard()
    player.handleViperSpearTarget(target)
    player.handCards.forEach((card) => player.playCardHandler(card))
    player.submitViperSpearKill()
    assert.equal(calls[0][1].targetPlayerId, 'C')
})

test('丈八蛇矛：選棄牌時再點一次武器就取消，牌留在手上', () => {
    const { game, player, calls } = makeViperSpearPlayer()
    game.gameData.round.currentRoundPlayer = 'me'
    player.event = ''
    player.viperSpearMode = true
    player.viperSpearTarget = { id: 'C', general: { name: '夏侯惇' }, setPlayerSelected() {} }
    player.startViperSpearDiscard()
    player.playCardHandler(player.handCards[0])
    player.handleWeaponClick()
    assert.equal(player.viperSpearMode, false)
    assert.equal(player.discardMode, false)
    assert.equal(player.discardCards.length, 0)
    assert.equal(player.handCards.some((card) => card.selected || card.played), false)
    assert.equal(calls.length, 0)
})
