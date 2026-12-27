const { assert, test, makePlayer, makeGame, modal, cardData, cardIdMatching } = require('./helpers/harness.cjs')

const SNATCH = cardIdMatching((card) => card.name === '順手牽羊')
const CONTENTMENT = cardIdMatching((card) => card.name === '樂不思蜀')
const DISMANTLE = cardIdMatching((card) => card.name === '過河拆橋')
const DIAMOND = cardIdMatching((card) => card.suit === 'diamond' && card.type === 'basic')
const contentmentScroll = { cardId: 'SC6071', effectName: '樂不思蜀' }
const lightningScroll = { cardId: 'SSA014', effectName: '閃電' }

function setup(cardId, seat) {
    const game = makeGame()
    game.gameData.round = { roundPhase: 'Action', currentRoundPlayer: 'me', activePlayer: 'me' }
    const sent = []
    game.api = { playCard: async (_id, params) => sent.push(params) }
    const player = makePlayer(game)
    game.me = player
    player.hp = 4
    player.hasHorseSkill = () => false
    player.scene.tweens = { add: (tween) => tween.onComplete?.() }
    player.hintInstance = { ...modal(), getAt: () => ({ setText() {} }) }
    player.blocked = []
    player.showKillBlockedReason = (message) => player.blocked.push(message)
    const card = {
        id: cardId, name: cardData[cardId].name, played: false,
        instance: { ...modal(), x: 60, y: 515 },
        playCard() { this.played = true },
    }
    player.handCards = [card]
    const target = {
        id: 'b', generalId: 'WU004', general: { name: '黃蓋' }, hp: 3, hand: { size: 0 },
        equipments: ['', '', '', ''], delayScrolls: [], instance: { x: 100, y: 100 }, isOutofDistance: false,
        isDead: () => false, hasHorseSkill: () => false,
        setPlayerSelected(value) { this.selected = value },
        setOutOfDistance(value) { this.isOutofDistance = value },
        ...seat,
    }
    player.seats = game.seats = [target]
    return { game, player, card, target, sent }
}

const rejected = [
    ['順手牽羊', '沒有任何牌的人', SNATCH, {}, /沒有任何牌/],
    ['過河拆橋', '沒有任何牌的人', DISMANTLE, {}, /沒有任何牌/],
    ['樂不思蜀', '判定區已經有樂不思蜀的人', CONTENTMENT, { hand: { size: 2 }, delayScrolls: [contentmentScroll] }, /已經有樂不思蜀/],
]
for (const [name, label, cardId, seat, reason] of rejected) {
    test(`${name}：點${label}會說明原因，牌留在手上`, async () => {
        const { game, player, card, target, sent } = setup(cardId, seat)
        player.playCardHandler(card)
        await game.handleClickPlayer(target)
        assert.match(player.blocked.at(-1) ?? '', reason)
        assert.equal(sent.length, 0)
        assert.equal(card.played, false)
        assert.equal(player.selectedCard, card, '可以直接改點別人')
    })
}

const allowed = [
    ['順手牽羊', SNATCH, { hand: { size: 1 } }],
    ['順手牽羊（只有判定區有牌）', SNATCH, { delayScrolls: [lightningScroll] }],
    ['過河拆橋', DISMANTLE, { delayScrolls: [lightningScroll] }],
    ['樂不思蜀', CONTENTMENT, { delayScrolls: [lightningScroll] }],
]
for (const [name, cardId, seat] of allowed) {
    test(`${name}：合法的目標照常可以選`, async () => {
        const { game, player, card, target } = setup(cardId, seat)
        player.playCardHandler(card)
        await game.handleClickPlayer(target)
        assert.equal(player.blocked.length, 0)
    })
}

test('國色：判定區已經有樂不思蜀的人不能選', async () => {
    const { game, player, card, target } = setup(DIAMOND, { hand: { size: 2 }, delayScrolls: [contentmentScroll] })
    player.guoSeMode = true
    player.selectedCard = card
    await game.handleClickPlayer(target)
    assert.match(player.blocked.at(-1) ?? '', /已經有樂不思蜀/)
    assert.equal(target.isOutofDistance, true)
})
