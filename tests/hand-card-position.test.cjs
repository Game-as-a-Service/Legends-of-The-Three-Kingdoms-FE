const { assert, test, makePlayer, cardData, cardIdMatching } = require('./helpers/harness.cjs')

const HOME = 515
const RAISED = 495
const peachIds = Object.keys(cardData).filter((id) => cardData[id].name === '桃').slice(0, 2)
const dodgeIds = Object.keys(cardData).filter((id) => cardData[id].name === '閃').slice(0, 2)
const swordId = cardIdMatching((card) => card.name === '借刀殺人')

// 動畫走到一半（step）就再點一次；settle 是動畫全部跑完
function setup(cardIds) {
    const player = makePlayer({
        getActivePlayer: () => 'me',
        gameData: { round: { roundPhase: 'Action', currentRoundPlayer: 'me' } },
        selectTargetPlayers: [],
        clearBorrowedSwordSelection() {},
        markBorrowedSwordCandidates: () => true,
    })
    const tweens = []
    player.scene = { tweens: { add: (tween) => tweens.push(tween) } }
    player.handCards = cardIds.map((id, index) => ({
        id,
        name: cardData[id].name,
        selected: false,
        played: false,
        instance: { x: 60 + index * 101, y: HOME, setAlpha() {} },
    }))
    const run = (progress) =>
        tweens.forEach(({ targets, y }) => { targets.y += (y - targets.y) * progress })
    return {
        player,
        cards: player.handCards,
        step: () => { run(0.3) },
        settle: () => { run(1); tweens.length = 0 },
    }
}

test('連點同一張手牌：動畫沒跑完也會回到原本的高度', () => {
    const { player, cards, step, settle } = setup([peachIds[0]])
    for (let i = 0; i < 6; i++) {
        player.playCardHandler(cards[0])
        step()
    }
    settle()
    assert.equal(player.selectedCard, null)
    assert.equal(cards[0].instance.y, HOME)
    player.playCardHandler(cards[0])
    settle()
    assert.equal(cards[0].instance.y, RAISED)
})

test('棄牌時連點同一張手牌：高度不會越來越偏', () => {
    const { player, cards, step, settle } = setup([peachIds[0]])
    player.discardMode = true
    player.discardCount = 1
    for (let i = 0; i < 5; i++) {
        player.playCardHandler(cards[0])
        step()
    }
    settle()
    assert.equal(cards[0].selected, true)
    assert.equal(cards[0].instance.y, RAISED)
})

test('要求出閃時改選另一張：原本那張會放下', () => {
    const { player, cards, settle } = setup(dodgeIds)
    player.event = 'AskDodgeEvent'
    player.playCardHandler(cards[0])
    settle()
    player.playCardHandler(cards[1])
    settle()
    assert.equal(player.selectedCard, cards[1])
    assert.equal(cards[0].instance.y, HOME)
    assert.equal(cards[1].instance.y, RAISED)
})

test('選了桃再改選借刀殺人：桃會放下', () => {
    const { player, cards, settle } = setup([peachIds[0], swordId])
    player.playCardHandler(cards[0])
    settle()
    player.playCardHandler(cards[1])
    settle()
    assert.equal(cards[0].instance.y, HOME)
    assert.equal(cards[1].instance.y, RAISED)
})
