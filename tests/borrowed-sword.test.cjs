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

// 借刀殺人選目標（實戰局面）：座位 甘寧 → 甄姬(我) → 黃蓋 → 大喬，甄姬的回合。
// 黃蓋：諸葛連弩(範圍 1) + 爪黃飛電(+1)；甄姬：八卦陣 + 赤兔(-1)；大喬：青龍偃月刀 + 的盧(+1)。
// 黃蓋到甄姬 1、到大喬 1+1=2、到甘寧 2 → 唯一能被殺的就是借刀者甄姬自己（標準版允許）。

const BORROWED_SWORD_ID = 'SCQ064'
const peachIds = Object.keys(cardData)
    .filter((id) => cardData[id].name === '桃')
    .slice(0, 3)
const CANVAS_WIDTH = 800
// Game.ts 在 vm 裡執行，回傳的陣列／物件來自另一個 realm，比對前轉成一般值
const plain = (value) => JSON.parse(JSON.stringify(value))
const ids = (players) => plain(players.map((p) => p.id))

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
    return {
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
}

function makeSeat(id, generalName, equipments) {
    return {
        id,
        hp: 4,
        general: { name: generalName },
        hand: { size: 0 },
        equipments,
        delayScrolls: [],
        instance: { x: 100, y: 100 },
        isOutofDistance: false,
        selected: false,
        isDead() {
            return false
        },
        hasHorseSkill() {
            return false
        },
        setPlayerSelected(value, type) {
            this.selected = value ? type : false
        },
        setOutOfDistance(value) {
            this.isOutofDistance = value
        },
    }
}

// dinoHasDefensiveHorse：甄姬把赤兔換成 +1 馬（絕影）→ 黃蓋攻擊範圍內沒有任何人
function makeLiveState({ dinoHasDefensiveHorse = false } = {}) {
    const game = makeGame()
    game.gameData.round = {
        roundPhase: 'Action',
        currentRoundPlayer: 'me',
        activePlayer: 'me',
    }
    const calls = []
    const playCardReply = deferred()
    game.api = {
        playCard: (gameId, params) => {
            calls.push(['playCard', params])
            return playCardReply.promise
        },
        useBorrowedSwordEffect: async (gameId, params) =>
            calls.push(['useBorrowedSwordEffect', params]),
    }
    game.assertCanAct = () => {}
    const player = makePlayer(game)
    game.me = player
    player.hp = 3
    player.generalId = 'WEI007'
    player.general = { name: '甄姬' }
    player.equipments = dinoHasDefensiveHorse
        ? ['', 'EC2067', 'ES5018', '']
        : ['', 'EC2067', '', 'EH5044']
    player.delayScrolls = []
    player.gamePlayCardHandler = game.gamePlayCardHandler
    player.scene.tweens = { add() {} }
    player.hintInstance = { ...modal(), getAt: () => ({ setText() {} }) }
    player.showConversionEquipmentOptions = () => {}
    player.clearConversionEquipmentOptions = () => {}
    player.bindWeaponInteraction = () => {}
    player.addHandCard = (id) => player.handCards.push(makeHandCard(player, id))
    const cardIds = [BORROWED_SWORD_ID, ...peachIds]
    player.hand = { size: cardIds.length, cardIds: [...cardIds] }
    player.handCards = []
    cardIds.forEach((id) => player.addHandCard(id))
    player.arrangeCards()

    // seats 為「我之後」的座位順序：黃蓋、大喬、甘寧（getAliveSeats 會把自己接在最後）
    const yangJun = makeSeat('YangJun', '黃蓋', ['ECA066', '', 'EHK052', ''])
    const tux = makeSeat('Tux', '大喬', ['ES5005', '', 'EC5070', ''])
    const scolley = makeSeat('Scolley', '甘寧', ['', '', '', ''])
    scolley.hp = 1
    player.seats = game.seats = [yangJun, tux, scolley]
    return { game, player, calls, playCardReply, yangJun, tux, scolley }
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
    })
}

test('借刀殺人：殺目標候選含借刀者自己；實戰局面黃蓋只能殺到甄姬', () => {
    const { game, player, yangJun, tux, scolley } = makeLiveState()
    assert.deepEqual(ids(game.getBorrowedSwordAttackTargets(yangJun)), [player.id])
    assert.equal(game.canBeBorrowedSwordTarget(yangJun), true)
    // 大喬（青龍偃月刀範圍 3）可以殺到黃蓋、甄姬、甘寧
    assert.deepEqual(
        ids(game.getBorrowedSwordAttackTargets(tux)).sort(),
        [player.id, scolley.id, yangJun.id].sort(),
    )
})

test('借刀殺人：選黃蓋後不自動選目標、可選自己為殺的目標，送出 C = 自己；WS 先於 HTTP 回覆時手牌仍在畫面上', () =>
    withSeatUpdateStub(async () => {
        const { game, player, calls, playCardReply, yangJun, tux, scolley } = makeLiveState()
        const borrowedSword = player.handCards[0]

        player.playCardHandler(borrowedSword)
        assert.equal(player.selectedCard, borrowedSword)
        // 有武器的其他角色可點（黃蓋、大喬），甘寧沒有武器
        assert.equal(yangJun.isOutofDistance, false)
        assert.equal(tux.isOutofDistance, false)
        assert.equal(scolley.isOutofDistance, true)

        game.handleClickPlayer(yangJun)
        assert.deepEqual(
            ids(game.selectTargetPlayers),
            ['YangJun'],
            '選了 B 之後不能自動幫玩家選 C',
        )
        assert.equal(yangJun.selected, 'from')
        assert.ok(
            !/無法攻擊/.test(player.confirm.message),
            '有合法目標（自己）時不可出現「無法攻擊」',
        )
        assert.match(player.confirm.message, /指定自己/)
        assert.equal(player.confirm.confirmText, '指定自己')
        // 大喬、甘寧不在黃蓋攻擊範圍內 → 不能被選為 C
        assert.equal(tux.isOutofDistance, true)
        assert.equal(scolley.isOutofDistance, true)
        game.handleClickPlayer(tux)
        assert.deepEqual(ids(game.selectTargetPlayers), ['YangJun'])
        assert.deepEqual(calls, [], '選目標期間不送任何請求')

        player.confirm.handleConfirm()
        assert.deepEqual(ids(game.selectTargetPlayers), ['YangJun', player.id])

        player.handleCheckClick()
        assert.deepEqual(plain(calls), [
            [
                'playCard',
                {
                    playerId: player.id,
                    targetPlayerId: 'YangJun',
                    cardId: BORROWED_SWORD_ID,
                    playType: 'active',
                },
            ],
        ])

        // WebSocket 先到：手牌更新（借刀殺人已移出）＋ PlayCardEvent，HTTP 回覆還沒回來
        player.updatePlayerData({
            hand: { size: peachIds.length, cardIds: [...peachIds] },
            equipments: player.equipments,
        })
        await game.eventHandler({
            event: 'PlayCardEvent',
            data: {
                playerId: player.id,
                targetPlayerId: 'YangJun',
                cardId: BORROWED_SWORD_ID,
                playType: 'active',
            },
        })
        assert.deepEqual(plain(calls[1]), [
            'useBorrowedSwordEffect',
            {
                currentPlayerId: player.id,
                borrowedPlayerId: 'YangJun',
                attackTargetPlayerId: player.id,
            },
        ])
        assert.equal(game.selectTargetPlayers.length, 0)
        playCardReply.resolve({})
        await flush()
        assert.equal(player.selectedCard, null)
        assertHandVisible(player, peachIds)
    }))

test('借刀殺人：黃蓋攻擊範圍內沒人 → 選黃蓋時提示「無法攻擊」，不送請求、牌留在手上', () =>
    withSeatUpdateStub(async () => {
        const { game, player, calls, yangJun, tux } = makeLiveState({ dinoHasDefensiveHorse: true })
        const borrowedSword = player.handCards[0]

        assert.equal(game.getBorrowedSwordAttackTargets(yangJun).length, 0)
        player.playCardHandler(borrowedSword)
        // B 仍可點選（點了才提示）
        assert.equal(yangJun.isOutofDistance, false)

        game.handleClickPlayer(yangJun)
        assert.match(player.confirm.message, /黃蓋 攻擊範圍內沒有可以攻擊的角色，無法攻擊/)
        assert.equal(game.selectTargetPlayers.length, 0, '沒有合法 C 的 B 不會被選上')
        assert.equal(yangJun.selected, false)
        player.confirm.handleConfirm()
        player.handleCheckClick()
        assert.deepEqual(calls, [], '不送 playCard，借刀殺人不會被消耗')
        assert.equal(borrowedSword.played, false)
        assert.ok(player.handCards.includes(borrowedSword))

        // 改借大喬的刀仍可正常選目標
        game.handleClickPlayer(tux)
        assert.deepEqual(ids(game.selectTargetPlayers), ['Tux'])
        assertHandVisible(player, [BORROWED_SWORD_ID, ...peachIds])
    }))

test('借刀殺人：再點一次取消選牌，「確定」和提示一起收掉', () => {
    const { player } = makeLiveState()
    const borrowedSword = player.handCards[0]
    player.playCardHandler(borrowedSword)
    assert.equal(player.mainInstanceMap.checkModal.alpha, 1)
    player.playCardHandler(borrowedSword)
    assert.equal(player.selectedCard, null)
    assert.equal(player.mainInstanceMap.checkModal.alpha, 0)
    assert.equal(player.hintInstance.alpha, 0)
})

test('借刀殺人：諸葛亮用最後一張手牌出時，打出後就空城，不能指定自己', () => {
    const { game, player, yangJun, tux } = makeLiveState()
    player.general = { name: '諸葛亮' }
    assert.equal(game.getBorrowedSwordAttackTargets(yangJun).length, 1)
    player.handCards = [player.handCards[0]]
    assert.equal(game.getBorrowedSwordAttackTargets(yangJun).length, 0)
    assert.equal(game.getBorrowedSwordAttackTargets(tux).some((target) => target.id === player.id), false)
})
