const {
    assert,
    test,
    makePlayer,
    makeGame,
    modal,
    deferred,
    flush,
    cardData,
    cardIdMatching,
    PlayerStub,
} = require('./helpers/harness.cjs')

// 重現：奇襲送出後、HTTP 回覆前，WebSocket 先送來手牌更新（來源牌已移出手牌）。
// updatePlayerData 重建的手牌從畫面外（x=1000，畫布寬 800）生成，靠 arrangeCards 移入；
// 但 selectedCard 還指著已移除的來源牌，arrangeCards 直接 return，手牌就一直停在畫面外。

const lightningId = cardIdMatching((card) => card.name === '閃電' && card.suit === 'spade')
const peachIds = Object.keys(cardData)
    .filter((id) => cardData[id].name === '桃')
    .slice(0, 4)
const CANVAS_WIDTH = 800

function makeHandCard(player, id) {
    const instance = {
        ...modal(),
        alpha: 1,
        x: 1000,
        y: 515,
        destroyed: false,
        setDepth() {
            return this
        },
        destroy() {
            this.destroyed = true
        },
    }
    const card = {
        id,
        name: cardData[id].name,
        played: false,
        selected: false,
        instance,
        updateLocation({ x, y }) {
            instance.x = x
            instance.y = y
        },
        playCard() {
            this.played = true
            player.arrangeCards()
        },
    }
    return card
}

function makeHandPlayer(useSkillEffect) {
    const game = makeGame()
    game.gameData.round = {
        roundPhase: 'Action',
        currentRoundPlayer: 'me',
        activePlayer: 'me',
        showKill: true,
    }
    game.useSkillEffect = useSkillEffect
    const player = makePlayer(game)
    game.me = player
    player.hp = 4
    player.generalId = 'WU002'
    player.delayScrolls = []
    player.scene.tweens = { add() {} }
    player.hintInstance = { ...modal(), getAt: () => ({ setText() {} }) }
    player.showConversionEquipmentOptions = () => {}
    player.clearConversionEquipmentOptions = () => {}
    player.bindWeaponInteraction = () => {}
    player.addHandCard = (id) => player.handCards.push(makeHandCard(player, id))
    const cardIds = [lightningId, ...peachIds]
    player.hand = { size: cardIds.length, cardIds: [...cardIds] }
    player.handCards = []
    cardIds.forEach((id) => player.addHandCard(id))
    player.arrangeCards()
    const target = {
        id: 'target',
        hp: 4,
        hand: { size: 2 },
        equipments: [],
        delayScrolls: [],
        instance: { x: 100, y: 100 },
        isDead() {
            return false
        },
        setPlayerSelected(value) {
            this.selected = value
        },
        setOutOfDistance(value) {
            this.isOutofDistance = value
        },
    }
    player.seats = game.seats = [target]
    return { player, game, target }
}

function withSeatUpdateStub(run) {
    const original = PlayerStub.prototype.updatePlayerData
    PlayerStub.prototype.updatePlayerData = function (data) {
        this.equipments = data.equipments
    }
    return Promise.resolve()
        .then(run)
        .finally(() => {
            if (original) PlayerStub.prototype.updatePlayerData = original
            else delete PlayerStub.prototype.updatePlayerData
        })
}

function assertHandVisible(player, expectedIds) {
    assert.deepEqual(
        player.handCards.map((card) => card.id),
        expectedIds,
    )
    player.handCards.forEach((card, index) => {
        assert.equal(card.instance.destroyed, false, `手牌 ${index} 不應被銷毀`)
        assert.equal(card.instance.alpha, 1, `手牌 ${index} 應不透明`)
        assert.ok(card.instance.x < CANVAS_WIDTH, `手牌 ${index} x=${card.instance.x} 跑到畫面外`)
        assert.equal(card.instance.y, 515)
    })
}

for (const order of ['seat update before HTTP reply', 'HTTP reply before dismantle ask']) {
    test(`Qi Xi keeps the remaining hand on screen after dismantling (${order})`, () =>
        withSeatUpdateStub(async () => {
            const pending = deferred()
            const { player, game, target } = makeHandPlayer(() => pending.promise)
            player.handleQiXiButtonClick()
            player.playCardHandler(player.handCards[0])
            game.handleClickPlayer(target)
            const submission = player.submitQiXi()
            const seatUpdate = { hand: { size: 4, cardIds: [...peachIds] }, equipments: [] }
            player.updatePlayerData(seatUpdate)
            if (order === 'HTTP reply before dismantle ask') {
                // 只有其他人被問無懈：手牌更新先到、HTTP 回覆接著到，之後才問拆哪張
                pending.resolve()
                await submission
            }
            player.processEvent({
                event: 'AskChooseDismantleCardEvent',
                data: {
                    playerId: 'me',
                    targetPlayerId: 'target',
                    handCardCount: 2,
                    equipmentCardIds: [],
                    delayScrollCardIds: [],
                },
            })
            pending.resolve()
            await submission
            const effects = []
            game.useDismantleEffect = async (...args) => effects.push(args)
            player.selection.handleConfirm('handCard-0')
            await flush()
            assert.deepEqual(effects, [['target', undefined, 0]])
            player.updatePlayerData(seatUpdate)
            assertHandVisible(player, peachIds)
        }))
}

for (const cardName of ['過河拆橋', '順手牽羊']) {
    test(`plain ${cardName} keeps the remaining hand on screen when seats update before the HTTP reply`, () =>
        withSeatUpdateStub(async () => {
            const scrollId = cardIdMatching((card) => card.name === cardName)
            const { player, game, target } = makeHandPlayer(async () => {})
            player.hand.cardIds[0] = scrollId
            player.handCards[0] = makeHandCard(player, scrollId)
            player.arrangeCards()
            const pending = deferred()
            game.api = { playCard: () => pending.promise }
            game.assertCanAct = () => {}
            game.canSnatch = () => true
            player.selectedCard = player.handCards[0]
            const play = game.playTargetAreaScroll(target.id)
            const seatUpdate = { hand: { size: 4, cardIds: [...peachIds] }, equipments: [] }
            player.updatePlayerData(seatUpdate)
            pending.resolve()
            await play
            player.processEvent({
                event:
                    cardName === '過河拆橋'
                        ? 'AskChooseDismantleCardEvent'
                        : 'AskChooseSnatchCardEvent',
                data: {
                    playerId: 'me',
                    targetPlayerId: 'target',
                    handCardCount: 2,
                    equipmentCardIds: [],
                    delayScrollCardIds: [],
                },
            })
            game.useDismantleEffect = game.useSnatchEffect = async () => {}
            player.selection.handleConfirm('handCard-0')
            await flush()
            player.updatePlayerData(seatUpdate)
            assertHandVisible(player, peachIds)
        }))
}
