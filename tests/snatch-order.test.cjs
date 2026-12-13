const {
    assert,
    fs,
    path,
    test,
    vm,
    http,
    ts,
    root,
    logs,
    PlayerStub,
    loadModule,
    MainPlayer,
    Game,
    modal,
    makePlayer,
    makeGame,
    deferred,
    flush,
    cardData,
    cardIdMatching,
    redPeachId,
    redScrollId,
    redWeaponId,
    redCrossbowId,
    redHorseId,
    blackKillId,
} = require('./helpers/harness.cjs')

// ===== 順手牽羊／過河拆橋：先問無懈，生效後（後端 AskChoose*CardEvent）才選牌 =====

for (const cardName of ['順手牽羊', '過河拆橋']) {
    test(`${cardName}: clicking the target only plays the card; no card picker and no effect API yet`, async () => {
        const game = makeGame()
        const calls = []
        game.api = {
            playCard: async (gameId, params) => calls.push(['playCard', params]),
            useSnatchEffect: async () => calls.push(['useSnatchEffect']),
            useDismantleEffect: async () => calls.push(['useDismantleEffect']),
        }
        let asked = 0
        game.me.askReaction = () => asked++
        game.me.isKillLikeCard = () => false
        game.me.selectedCard = { id: 'SS3016', name: cardName, playCard() {} }
        const target = { id: 'target', isOutofDistance: false, setOutOfDistance() {} }

        game.handleClickPlayer(target)
        await flush()

        assert.deepEqual(
            calls.map(([name]) => name),
            ['playCard'],
        )
        assert.equal(calls[0][1].targetPlayerId, 'target')
        assert.equal(calls[0][1].cardId, 'SS3016')
        assert.equal(asked, 0, '錦囊還沒生效，不能先開選牌面板')
    })
}

function makeTargetAreaPlayer(effectCalls, effectResult = () => Promise.resolve({})) {
    const target = {
        id: 'target',
        hand: { size: 5 },
        equipments: ['EH5031', '', '', ''],
        delayScrolls: [{ cardId: 'SH6045', effect: 'CONTENTMENT', effectName: '樂不思蜀' }],
    }
    const player = makePlayer({
        seats: [target],
        useSnatchEffect: (...args) => {
            effectCalls.push(['useSnatchEffect', ...args])
            return effectResult()
        },
        useDismantleEffect: (...args) => {
            effectCalls.push(['useDismantleEffect', ...args])
            return effectResult()
        },
    })
    player.showKillBlockedReason = (message) => player.notices.push({ message })
    return { player, target }
}

test('AskChooseSnatchCardEvent opens the picker from the event (current hand count, no judgement area) and sends the chosen hand index', () => {
    const effectCalls = []
    const { player } = makeTargetAreaPlayer(effectCalls)
    player.processEvent({
        event: 'AskChooseSnatchCardEvent',
        data: {
            playerId: 'me',
            targetPlayerId: 'target',
            cardId: 'SS3016',
            handCardCount: 1,
            equipmentCardIds: ['EH5031'],
            delayScrollCardIds: [],
        },
    })
    assert.equal(player.mainInstanceMap.selectCardModal.alpha, 1)
    assert.equal(player.selection.handCardCount, 1, '用後端給的「當下」手牌數，不是畫面上的舊值')
    assert.deepEqual(player.selection.cardIds, ['EH5031'])
    assert.deepEqual(player.selection.delayScrolls, [])

    player.selection.handleConfirm('handCard-0')

    assert.deepEqual(effectCalls, [['useSnatchEffect', 'target', undefined, 0]])
    assert.equal(player.mainInstanceMap.selectCardModal.alpha, 0)
    assert.equal(player.reactionType, '')
})

test('AskChooseDismantleCardEvent lists judgement-area cards and sends the chosen card id', () => {
    const effectCalls = []
    const { player } = makeTargetAreaPlayer(effectCalls)
    player.processEvent({
        event: 'AskChooseDismantleCardEvent',
        data: {
            playerId: 'me',
            targetPlayerId: 'target',
            cardId: 'SS3003',
            handCardCount: 0,
            equipmentCardIds: [],
            delayScrollCardIds: ['SH6045'],
        },
    })
    assert.deepEqual(
        player.selection.delayScrolls.map((scroll) => scroll.cardId),
        ['SH6045'],
    )
    player.selection.handleConfirm('SH6045')
    assert.deepEqual(effectCalls, [['useDismantleEffect', 'target', 'SH6045', undefined]])
})

test('the effect already resolved: cancelling keeps the picker open; a rejected choice reopens it', async () => {
    const effectCalls = []
    const { player } = makeTargetAreaPlayer(effectCalls, () => Promise.reject(new Error('400')))
    player.processEvent({
        event: 'AskChooseSnatchCardEvent',
        data: {
            playerId: 'me',
            targetPlayerId: 'target',
            handCardCount: 2,
            equipmentCardIds: [],
            delayScrollCardIds: [],
        },
    })
    player.selection.handleCancel()
    assert.equal(player.mainInstanceMap.selectCardModal.alpha, 1, '不能取消，否則卡在等待選牌')
    assert.equal(effectCalls.length, 0)

    player.selection.handleConfirm('handCard-1')
    await flush()

    assert.equal(effectCalls.length, 1)
    assert.equal(player.mainInstanceMap.selectCardModal.alpha, 1, '送出失敗 → 重開面板重選')
    assert.equal(player.reactionType, 'useSnatchEffect')
})
