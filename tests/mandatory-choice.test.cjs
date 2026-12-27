const { assert, test, makePlayer, loadModule, modal } = require('./helpers/harness.cjs')

const { handleAskSkillEffectEvent } = loadModule('src/events/askSkillEffectEvent.ts')

// 後端在等這名玩家「必須」做出的選擇：前端不能提供只清掉本地狀態、卻不呼叫 API 的取消，
// 否則後端一直等、遊戲卡住。

function makeMandatoryPlayer() {
    const calls = []
    const game = {
        chooseCardFromBountifulHarvest: (cardId) =>
            calls.push(['chooseCardFromBountifulHarvest', cardId]),
        chooseHorseCard: (cardId) => calls.push(['chooseHorseCard', cardId]),
    }
    const player = makePlayer(game)
    const blocked = []
    player.showKillBlockedReason = (reason) => blocked.push(reason)
    return { player, calls, blocked }
}

const mandatoryEvents = [
    {
        name: '五穀豐登',
        event: {
            event: 'BountifulHarvestEvent',
            data: { nextChoosingPlayerId: 'me', assignmentCardIds: ['BH0036', 'SDA079'] },
        },
        api: 'chooseCardFromBountifulHarvest',
        pick: 'BH0036',
    },
    {
        name: '麒麟弓選馬',
        event: {
            event: 'AskChooseMountCardEvent',
            message: '請選擇要棄置的馬',
            data: {
                chooseMountCardPlayerId: 'me',
                targetPlayerId: 'target',
                mountCardIds: ['ES5018', 'EH5044'],
            },
        },
        api: 'chooseHorseCard',
        pick: 'EH5044',
    },
]

for (const { name, event, api, pick } of mandatoryEvents) {
    test(`${name}: no cancel button is offered`, () => {
        const { player } = makeMandatoryPlayer()
        player.processEvent(event)
        assert.equal(player.mainInstanceMap.selectCardModal.alpha, 1)
        assert.equal(player.selection.cancelText, '', '必選的詢問不能顯示「取消」')
    })

    test(`${name}: cancel does not dismiss the prompt or drop the pending event`, () => {
        const { player, calls, blocked } = makeMandatoryPlayer()
        player.processEvent(event)
        player.selection.handleCancel()

        assert.equal(player.mainInstanceMap.selectCardModal.alpha, 1, '選牌框仍要開著')
        assert.equal(player.event, event.event, '後端仍在等待，event 不能被清掉')
        assert.equal(player.eventData, event.data)
        assert.equal(calls.length, 0)
        assert.equal(blocked.length, 1, '提示玩家必須選擇')

        // 之後仍可正常選擇並送出
        player.selection.handleConfirm(pick)
        assert.deepEqual(calls, [[api, pick]])
        assert.equal(player.event, '')
        assert.equal(player.eventData, null)
    })
}

// ===== 掃過其他詢問：可選的詢問按取消／跳過時一定要送出回應 =====

function makeSkillPlayer({ hand = ['SDA079', 'SHA027'], seats } = {}) {
    const calls = []
    const player = {
        id: 'me',
        seats: seats ?? [{ id: 'src', hp: 3, hand: { size: 1 }, general: { name: '來源' } }],
        hand: { cardIds: hand, size: hand.length },
        handCards: hand.map((id) => ({ id, name: '殺' })),
        getCardIdsUsableAsKill: () => hand,
        event: 'AskSkillEffectEvent',
        eventData: {},
        mainInstanceMap: { confirmModal: modal(), selectCardModal: modal(), suitModal: modal() },
        game: { useSkillEffect: (...args) => calls.push(args), canSnatch: () => true },
        formatCardLabel: (id) => `card:${id}`,
        useConfirmModal(options) {
            this.confirm = options
        },
        useSelectCardModal(options) {
            this.selection = options
        },
        closeSelectCardModal() {},
        beginPlayerPick(options) {
            this.pick = options
        },
        clearPlayerPick() {
            this.pick = null
        },
        useSuitModal(options) {
            this.suit = options
        },
    }
    return { player, calls }
}

const plain = (value) => JSON.parse(JSON.stringify(value))

const skillCancelCases = [
    // [技能, data, 取消路徑, 預期送出]
    [
        '反饋',
        { dataPlayerId: 'src', dataCardIds: [] },
        (p) => p.confirm.handleCancel(),
        ['反饋', 'SKIP'],
    ],
    [
        '反饋',
        { dataPlayerId: 'src', dataCardIds: [] },
        (p) => {
            p.confirm.handleConfirm()
            p.selection.handleCancel()
        },
        ['反饋', 'SKIP'],
    ],
    [
        '鬼才',
        { dataPlayerId: 'src', dataCardIds: ['SDA079'] },
        (p) => p.confirm.handleCancel(),
        ['鬼才', 'SKIP'],
    ],
    [
        '鬼才',
        { dataPlayerId: 'src', dataCardIds: ['SDA079'] },
        (p) => {
            p.confirm.handleConfirm()
            p.selection.handleCancel()
        },
        ['鬼才', 'SKIP'],
    ],
    ['護駕', {}, (p) => p.confirm.handleCancel(), ['護駕', 'SKIP']],
    ['洛神', {}, (p) => p.confirm.handleCancel(), ['洛神', 'SKIP']],
    ['裸衣', {}, (p) => p.confirm.handleCancel(), ['裸衣', 'SKIP']],
    ['剛烈', {}, (p) => p.confirm.handleCancel(), ['剛烈', 'SKIP']],
    ['遺計', { options: ['ACCEPT', 'SKIP'] }, (p) => p.confirm.handleCancel(), ['遺計', 'SKIP']],
    ['流離', { dataPlayerId: 'attacker' }, (p) => p.confirm.handleCancel(), ['流離', 'SKIP']],
    [
        '流離',
        { dataPlayerId: 'attacker' },
        (p) => {
            p.confirm.handleConfirm()
            p.selection.handleConfirm('SDA079')
            p.pick.onCancel()
        },
        ['流離', 'SKIP'],
    ],
    ['突襲', {}, (p) => p.confirm.handleCancel(), ['突襲', 'SKIP']],
    [
        '突襲',
        {},
        (p) => {
            p.confirm.handleConfirm()
            p.pick.onCancel()
        },
        ['突襲', 'SKIP'],
    ],
    [
        '觀星',
        { dataCardIds: ['SDA079', 'SHA027'], options: ['ARRANGE', 'SKIP'] },
        (p) => p.selection.handleCancel(),
        ['觀星', 'SKIP'],
    ],
    ['激將', { dataPlayerId: 'src' }, (p) => p.confirm.handleCancel(), ['激將', 'DECLINE']],
    [
        '激將',
        { dataPlayerId: 'src' },
        (p) => {
            p.confirm.handleConfirm()
            p.selection.handleCancel()
        },
        ['激將', 'DECLINE'],
    ],
]

skillCancelCases.forEach(([skillName, data, cancel, expected], index) => {
    test(`${skillName} (#${index}): cancelling sends ${expected[1]} to the backend instead of silently closing`, () => {
        const { player, calls } = makeSkillPlayer()
        handleAskSkillEffectEvent(player, {
            event: 'AskSkillEffectEvent',
            data: { skillName, ...data },
        })
        cancel(player)
        assert.equal(calls.length, 1, `${skillName} 取消後必須回應後端`)
        assert.deepEqual(plain(calls[0]).slice(0, 2), expected)
        assert.equal(player.event, '')
    })
})

test('遺計分配: 「全部交給自己」 still submits the distribution', () => {
    const { player, calls } = makeSkillPlayer()
    handleAskSkillEffectEvent(player, {
        event: 'AskSkillEffectEvent',
        data: { skillName: '遺計', options: ['DISTRIBUTE'], dataCardIds: ['SDA079', 'SHA027'] },
    })
    player.selection.handleCancel()
    assert.equal(calls.length, 1)
    assert.deepEqual(plain(calls[0]).slice(0, 2), ['遺計', 'DISTRIBUTE'])
})

test('反間猜花色: the suit prompt has no cancel and always responds', () => {
    const { player, calls } = makeSkillPlayer()
    handleAskSkillEffectEvent(player, {
        event: 'AskSkillEffectEvent',
        data: { skillName: '反間', dataPlayerId: 'src' },
    })
    assert.equal(player.suit.handleCancel, undefined)
    player.suit.handleConfirm('HEART')
    assert.deepEqual(plain(calls), [['反間', 'HEART']])
})

// ===== MainPlayer.processEvent 的其他可選詢問：跳過／拒絕都要送出回應 =====

const flushAll = () => new Promise((resolve) => setImmediate(resolve))

const equipmentCancelCases = [
    [
        'AskPlayEquipmentEffectEvent',
        { equipmentCardId: 'EH5031', targetPlayerIds: ['target'] },
        'useEquipmentEffect',
        (args) => args[2] === 'equipmentSkip',
    ],
    ['AskActivateYinYangSwordsEvent', {}, 'activateYinYangSwords', (args) => args[0] === 'SKIP'],
    [
        'AskYinYangSwordsEffectEvent',
        { attackerPlayerId: 'attacker' },
        'useYinYangSwordsEffect',
        (args) => args[0] === 'ATTACKER_DRAWS',
    ],
    [
        'AskGreenDragonCrescentBladeEffectEvent',
        {},
        'useGreenDragonCrescentBladeEffect',
        (args) => args[0] === 'SKIP',
    ],
    [
        'AskStonePiercingAxeEffectEvent',
        {},
        'useStonePiercingAxeEffect',
        (args) => args[0] === 'SKIP',
    ],
    ['AskJianXiongEffectEvent', {}, 'useJianXiongEffect', (args) => args[0] === 'SKIP'],
    ['AskHuJiaEffectEvent', {}, 'useHuJiaEffect', (args) => args[0] === 'DECLINE'],
]

for (const [eventName, data, api, matches] of equipmentCancelCases) {
    test(`${eventName}: the cancel/skip button responds to the backend`, async () => {
        const calls = []
        const game = new Proxy(
            {},
            {
                get: (target, prop) =>
                    prop in target
                        ? target[prop]
                        : (...args) => {
                              calls.push([prop, args])
                              return Promise.resolve({})
                          },
            },
        )
        const player = makePlayer(game)
        player.handCards = []
        player.processEvent({ event: eventName, data })
        player.confirm.handleCancel()
        await flushAll()
        const sent = calls.filter(([name]) => name === api)
        assert.equal(sent.length, 1, `${eventName} 跳過時必須呼叫 ${api}`)
        assert.ok(matches(sent[0][1]), JSON.stringify(sent[0][1]))
    })
}

test('BorrowedSwordEvent: 「不出殺」 declines on the backend', () => {
    let declined = 0
    const player = makePlayer({ declineBorrowedSword: () => declined++ })
    player.handCards = []
    player.processEvent({ event: 'BorrowedSwordEvent', data: { targetPlayerId: 'target' } })
    player.confirm.handleCancel()
    assert.equal(declined, 1)
    assert.equal(player.event, '')
})
