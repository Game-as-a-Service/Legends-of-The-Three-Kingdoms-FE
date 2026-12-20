const {
    assert,
    test,
    loadModule,
    makePlayer,
    makeGame,
    modal,
    cardData,
    cardIdMatching,
} = require('./helpers/harness.cjs')

const { handleAskSkillEffectEvent } = loadModule('src/events/askSkillEffectEvent.ts')

// 空城（諸葛亮）：沒有手牌時不能成為殺或決鬥的目標。後端會 400 拒絕，前端要在所有選目標的地方先擋掉。
// 座位：甘寧(我) → 諸葛亮 → 孫權 → 黃蓋；我到諸葛亮、黃蓋距離 1，到孫權距離 2。

const plain = (value) => JSON.parse(JSON.stringify(value))
const ids = (players) => plain(players.map((p) => p.id))
const KILL_ID = cardIdMatching((card) => card.name === '殺')
const DUEL_ID = cardIdMatching((card) => card.name === '決鬥')
const BORROWED_SWORD_ID = cardIdMatching((card) => card.name === '借刀殺人')
const DODGE_ID = cardIdMatching((card) => card.name === '閃')
const PEACH_ID = cardIdMatching((card) => card.name === '桃')
const VIPER_SPEAR_ID = cardIdMatching((card) => card.name === '丈八蛇矛')
const HALBERD_ID = cardIdMatching((card) => card.name === '方天畫戟')
const LONG_WEAPON_ID = cardIdMatching((card) => card.name === '青龍偃月刀')
const KONG_CHENG_HINT = /諸葛亮 空城：沒有手牌時不能成為殺或決鬥的目標/

function makeHandCard(player, id) {
    return {
        id,
        name: cardData[id].name,
        played: false,
        selected: false,
        instance: { ...modal(), alpha: 1, x: 1000, y: 515, setDepth() {}, destroy() {} },
        updateLocation() {},
        playCard() {
            this.played = true
        },
    }
}

function makeSeat(id, generalName, generalId, handSize, equipments = ['', '', '', '']) {
    return {
        id,
        hp: 3,
        generalId,
        general: { name: generalName },
        hand: { size: handSize, cardIds: [] },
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
        updatePlayerData(data) {
            this.hand = data.hand
        },
    }
}

function makeState({ cardIds = [KILL_ID, PEACH_ID], zhugeHand = 0, myEquipments } = {}) {
    const game = makeGame()
    game.gameData.round = { roundPhase: 'Action', currentRoundPlayer: 'me', activePlayer: 'me' }
    const calls = []
    game.api = {
        playCard: async (gameId, params) => calls.push(['playCard', params]),
        useHeavenlyDoubleHalberdKill: async (gameId, params) =>
            calls.push(['useHeavenlyDoubleHalberdKill', params]),
        useBorrowedSwordEffect: async (gameId, params) =>
            calls.push(['useBorrowedSwordEffect', params]),
        useSkillEffect: async (gameId, params) => calls.push(['useSkillEffect', params]),
    }
    game.assertCanAct = () => {}
    const player = makePlayer(game)
    game.me = player
    player.hp = 4
    player.generalId = 'WU002'
    player.general = { name: '甘寧' }
    player.hasHorseSkill = () => false
    player.equipments = myEquipments || ['', '', '', '']
    player.delayScrolls = []
    player.gamePlayCardHandler = game.gamePlayCardHandler
    player.scene.tweens = { add: (tween) => tween.onComplete?.() }
    player.hintInstance = { ...modal(), getAt: () => ({ setText() {} }) }
    player.weaponActionBorder = modal()
    player.showConversionEquipmentOptions = () => {}
    player.clearConversionEquipmentOptions = () => {}
    player.bindWeaponInteraction = () => {}
    player.hand = { size: cardIds.length, cardIds: [...cardIds] }
    player.handCards = cardIds.map((id) => makeHandCard(player, id))

    const zhuge = makeSeat('Zhuge', '諸葛亮', 'SHU004', zhugeHand)
    const sunQuan = makeSeat('SunQuan', '孫權', 'WU001', 2)
    const huangGai = makeSeat('HuangGai', '黃蓋', 'WU004', 2)
    player.seats = game.seats = [zhuge, sunQuan, huangGai]
    return { game, player, calls, zhuge, sunQuan, huangGai }
}

test('空城：沒有手牌的諸葛亮不能被殺；點了提示原因、不選取也不送請求', () => {
    const { game, player, calls, zhuge, huangGai } = makeState()
    const kill = player.handCards[0]
    player.playCardHandler(kill)
    assert.equal(zhuge.isOutofDistance, true, '空城的諸葛亮要顯示為不可選')
    assert.equal(huangGai.isOutofDistance, false)
    assert.equal(game.canAttack(player, zhuge), false)
    assert.equal(player.canAttackWithWuSheng(zhuge), false, '武聖轉化的殺同樣不能選')

    game.handleClickPlayer(zhuge)
    assert.match(player.confirm.message, KONG_CHENG_HINT)
    assert.equal(game.selectTargetPlayers.length, 0)
    assert.equal(zhuge.selected, false)
    player.handleCheckClick()
    assert.deepEqual(calls, [])

    // 改選黃蓋可以正常出殺
    game.handleClickPlayer(huangGai)
    player.handleCheckClick()
    assert.equal(calls.length, 1)
    assert.equal(calls[0][1].targetPlayerId, 'HuangGai')
})

test('空城：諸葛亮有手牌時仍可被殺；手牌數變成 0 後重新選牌就不能選', () => {
    const { game, player, zhuge } = makeState({ zhugeHand: 1 })
    const kill = player.handCards[0]
    player.playCardHandler(kill)
    assert.equal(zhuge.isOutofDistance, false)
    assert.equal(game.canAttack(player, zhuge), true)

    // 取消選牌，諸葛亮打光手牌後再選殺
    player.playCardHandler(kill)
    zhuge.hand.size = 0
    player.playCardHandler(kill)
    assert.equal(zhuge.isOutofDistance, true)
})

test('空城：已選諸葛亮為殺的目標後他才沒手牌 → 按確定時提示，不送請求', () => {
    const { game, player, calls, zhuge } = makeState({ zhugeHand: 1 })
    player.playCardHandler(player.handCards[0])
    game.handleClickPlayer(zhuge)
    assert.deepEqual(ids(game.selectTargetPlayers), ['Zhuge'])
    zhuge.hand.size = 0
    player.handleCheckClick()
    assert.match(player.confirm.message, KONG_CHENG_HINT)
    assert.deepEqual(calls, [])
})

test('空城：沒有手牌的諸葛亮不能成為決鬥的目標', () => {
    const { game, player, calls, zhuge, sunQuan } = makeState({ cardIds: [DUEL_ID, PEACH_ID] })
    player.playCardHandler(player.handCards[0])
    assert.equal(zhuge.isOutofDistance, true)
    assert.equal(sunQuan.isOutofDistance, false, '決鬥不看距離')

    game.handleClickPlayer(zhuge)
    assert.match(player.confirm.message, KONG_CHENG_HINT)
    assert.equal(game.selectTargetPlayers.length, 0)
    player.handleCheckClick()
    assert.ok(!calls.some(([name]) => name === 'playCard'))

    game.handleClickPlayer(sunQuan)
    assert.deepEqual(ids(game.selectTargetPlayers), ['SunQuan'])
})

test('空城：方天畫戟已選目標打光手牌後可取消，保留其他目標並正常出殺', () => {
    const { game, player, calls, zhuge, huangGai } = makeState({
        cardIds: [KILL_ID],
        zhugeHand: 1,
        myEquipments: [HALBERD_ID, '', '', ''],
    })
    const kill = player.handCards[0]
    player.playCardHandler(kill)
    game.handleClickPlayer(zhuge)
    game.handleClickPlayer(huangGai)
    game.updatePlayerData([{ id: zhuge.id, hand: { size: 0, cardIds: [] } }])
    assert.equal(zhuge.isOutofDistance, true)
    player.handleCheckClick()
    assert.deepEqual(calls, [])
    player.confirm.handleConfirm()
    game.handleClickPlayer(zhuge)
    assert.deepEqual(ids(game.selectTargetPlayers), ['HuangGai'])
    assert.equal(zhuge.selected, false)
    assert.equal(player.selectedCard, kill)
    assert.equal(player.heavenlyDoubleHalberdMode, true)
    player.handleCheckClick()
    assert.equal(calls.length, 1)
    assert.deepEqual(plain(calls[0][1].targetPlayerIds), ['HuangGai'])
})

for (const cardId of [KILL_ID, DUEL_ID]) {
    test(`空城：${cardData[cardId].name}選牌後收到手牌可立即選取，失去手牌後仍能取消`, () => {
        const { game, player, calls, zhuge, sunQuan } = makeState({
            cardIds: [cardId, PEACH_ID],
        })
        const card = player.handCards[0]
        player.playCardHandler(card)
        assert.equal(zhuge.isOutofDistance, true)
        game.updatePlayerData([{ id: zhuge.id, hand: { size: 1, cardIds: [] } }])
        assert.equal(zhuge.isOutofDistance, false)
        assert.equal(sunQuan.isOutofDistance, cardId === KILL_ID)
        game.handleClickPlayer(zhuge)
        assert.deepEqual(ids(game.selectTargetPlayers), ['Zhuge'])
        game.updatePlayerData([{ id: zhuge.id, hand: { size: 0, cardIds: [] } }])
        game.handleClickPlayer(zhuge)
        assert.deepEqual(ids(game.selectTargetPlayers), [])
        assert.equal(player.selectedCard, card)
        game.handleClickPlayer(zhuge)
        assert.match(player.confirm.message, KONG_CHENG_HINT)
        assert.deepEqual(calls, [])
    })
}

test('空城：點擊時也重算資格，不依賴選牌時的不可選標記', () => {
    const { game, player, zhuge } = makeState()
    player.playCardHandler(player.handCards[0])
    zhuge.hand.size = 1
    game.handleClickPlayer(zhuge)
    assert.deepEqual(ids(game.selectTargetPlayers), ['Zhuge'])
})

test('空城：丈八蛇矛目標手牌變化後可選取及取消', () => {
    const { game, player, zhuge } = makeState({
        cardIds: [PEACH_ID, DODGE_ID],
        myEquipments: [VIPER_SPEAR_ID, '', '', ''],
    })
    player.handleWeaponClick()
    game.updatePlayerData([{ id: zhuge.id, hand: { size: 1, cardIds: [] } }])
    assert.equal(zhuge.isOutofDistance, false)
    game.handleClickPlayer(zhuge)
    assert.equal(player.viperSpearTarget, zhuge)
    game.updatePlayerData([{ id: zhuge.id, hand: { size: 0, cardIds: [] } }])
    game.handleClickPlayer(zhuge)
    assert.equal(player.viperSpearTarget, null)
    assert.equal(player.viperSpearMode, true)
})

test('空城：借刀殺人 C 恢復可選，取消空城 C 不會移除 B', () => {
    const { game, player, zhuge, sunQuan } = makeState({
        cardIds: [BORROWED_SWORD_ID, PEACH_ID],
    })
    sunQuan.equipments = [LONG_WEAPON_ID, '', '', '']
    player.playCardHandler(player.handCards[0])
    game.handleClickPlayer(sunQuan)
    game.updatePlayerData([{ id: zhuge.id, hand: { size: 1, cardIds: [] } }])
    game.handleClickPlayer(zhuge)
    assert.deepEqual(ids(game.selectTargetPlayers), ['SunQuan', 'Zhuge'])
    game.updatePlayerData([{ id: zhuge.id, hand: { size: 0, cardIds: [] } }])
    game.handleClickPlayer(zhuge)
    assert.deepEqual(ids(game.selectTargetPlayers), ['SunQuan'])
    assert.equal(player.selectedCard.name, '借刀殺人')
})

test('空城：殺的玩家選擇流程重新取得候選，且可取消已選空城目標', () => {
    const { game, player, zhuge } = makeState()
    const getCandidates = () => player.seats.filter((p) => game.canAttack(player, p))
    player.beginPlayerPick({
        message: '激將：請選擇殺的目標',
        candidates: getCandidates(),
        getCandidates,
        targetsKill: true,
        onCancel() {},
    })
    assert.equal(zhuge.isOutofDistance, true)
    game.updatePlayerData([{ id: zhuge.id, hand: { size: 1, cardIds: [] } }])
    assert.equal(zhuge.isOutofDistance, false)
    game.handleClickPlayer(zhuge)
    assert.equal(player.playerPick.selected, zhuge)
    game.updatePlayerData([{ id: zhuge.id, hand: { size: 0, cardIds: [] } }])
    game.handleClickPlayer(zhuge)
    assert.equal(player.playerPick.selected, null)
    assert.equal(player.playerPick.targetsKill, true)
})

test('空城：激將實際流程在選取期間重新計算候選', () => {
    const { game, player, zhuge } = makeState()
    player.generalId = 'SHU001'
    player.general = { name: '劉備' }
    player.roleId = 'Monarch'
    zhuge.general.camp = '蜀'
    player.handleJiJiangButtonClick()
    player.confirm.handleConfirm()
    assert.equal(player.playerPick.targetsKill, true)
    assert.equal(zhuge.isOutofDistance, true)
    game.updatePlayerData([{ id: zhuge.id, hand: { size: 1, cardIds: [] } }])
    game.handleClickPlayer(zhuge)
    assert.equal(player.playerPick.selected, zhuge)
})

test('空城：武聖重新計算資格時仍排除將被消耗的來源裝備', () => {
    const { game, player, zhuge } = makeState()
    const offensiveHorseId = cardIdMatching((card) => card.name === '赤兔')
    const defensiveHorseId = cardIdMatching((card) => card.name === '絕影')
    player.wuShengMode = true
    player.equipments = ['', '', '', offensiveHorseId]
    player.selectedConversionEquipmentId = offensiveHorseId
    zhuge.equipments = ['', '', defensiveHorseId, '']
    game.updatePlayerData([{ id: zhuge.id, hand: { size: 1, cardIds: [] } }])
    assert.equal(game.canAttack(player, zhuge), true)
    assert.equal(zhuge.isOutofDistance, true)
    game.handleClickPlayer(zhuge)
    assert.deepEqual(ids(game.selectTargetPlayers), [])
})

test('空城：龍膽轉化的殺在手牌更新後恢復目標資格', () => {
    const { game, player, zhuge } = makeState({ cardIds: [DODGE_ID, PEACH_ID] })
    player.generalId = 'SHU005'
    player.general = { name: '趙雲' }
    player.longDanMode = true
    player.playCardHandler(player.handCards[0])
    game.updatePlayerData([{ id: zhuge.id, hand: { size: 1, cardIds: [] } }])
    game.handleClickPlayer(zhuge)
    assert.deepEqual(ids(game.selectTargetPlayers), ['Zhuge'])
})

test('空城：非殺的玩家選擇候選不因手牌更新被改寫', () => {
    const { game, player, zhuge, sunQuan } = makeState()
    player.beginPlayerPick({
        message: '選擇玩家',
        candidates: [sunQuan],
        onCancel() {},
    })
    game.updatePlayerData([{ id: zhuge.id, hand: { size: 1, cardIds: [] } }])
    assert.equal(zhuge.isOutofDistance, true)
    assert.equal(sunQuan.isOutofDistance, false)
})

test('空城：龍膽把閃當殺時，諸葛亮也不能選', () => {
    const { game, player, zhuge, huangGai } = makeState({ cardIds: [DODGE_ID, PEACH_ID] })
    player.generalId = 'SHU005'
    player.general = { name: '趙雲' }
    player.longDanMode = true
    player.playCardHandler(player.handCards[0])
    assert.equal(zhuge.isOutofDistance, true)
    assert.equal(huangGai.isOutofDistance, false)
    game.handleClickPlayer(zhuge)
    assert.match(player.confirm.message, KONG_CHENG_HINT)
    assert.equal(game.selectTargetPlayers.length, 0)
})

test('空城：丈八蛇矛選目標時排除諸葛亮', () => {
    const { game, player, zhuge, huangGai } = makeState({
        cardIds: [PEACH_ID, DODGE_ID],
        myEquipments: [VIPER_SPEAR_ID, '', '', ''],
    })
    player.handleWeaponClick()
    assert.equal(player.viperSpearMode, true)
    assert.equal(zhuge.isOutofDistance, true)
    assert.equal(huangGai.isOutofDistance, false)
    game.handleClickPlayer(zhuge)
    assert.match(player.confirm.message, KONG_CHENG_HINT)
    assert.equal(player.viperSpearTarget, null)
})

test('空城：方天畫戟多目標模式不能選諸葛亮', () => {
    const { game, player, zhuge, huangGai } = makeState({
        cardIds: [KILL_ID],
        myEquipments: [HALBERD_ID, '', '', ''],
    })
    player.playCardHandler(player.handCards[0])
    assert.equal(player.heavenlyDoubleHalberdMode, true)
    assert.equal(zhuge.isOutofDistance, true)
    game.handleClickPlayer(zhuge)
    assert.match(player.confirm.message, KONG_CHENG_HINT)
    game.handleClickPlayer(huangGai)
    assert.deepEqual(ids(game.selectTargetPlayers), ['HuangGai'])
})

test('空城：激將的殺目標候選不含諸葛亮', () => {
    const { player, zhuge } = makeState()
    player.generalId = 'SHU001'
    player.general = { name: '劉備' }
    const candidates = player.seats.filter((p) => p.hp > 0 && player.game.canAttack(player, p))
    assert.deepEqual(ids(candidates), ['HuangGai'])
    player.beginPlayerPick({
        message: '激將：請選擇殺的目標',
        candidates,
        targetsKill: true,
        onCancel() {},
    })
    player.game.handleClickPlayer(zhuge)
    assert.match(player.confirm.message, KONG_CHENG_HINT)
    assert.equal(player.playerPick.selected, null)
})

test('借刀殺人：B 範圍內只有空城的諸葛亮 → 不能選 B，提示空城', () => {
    const { game, player, calls, zhuge, sunQuan } = makeState({
        cardIds: [BORROWED_SWORD_ID, PEACH_ID],
    })
    // 孫權（座位 2）拿諸葛連弩範圍 1：只摸得到諸葛亮與黃蓋；黃蓋 +1 馬 → 只剩諸葛亮
    const crossbowId = cardIdMatching((card) => card.name === '諸葛連弩')
    const defensiveHorseId = cardIdMatching((card) => card.name === '絕影')
    sunQuan.equipments = [crossbowId, '', '', '']
    player.seats[2].equipments = ['', '', defensiveHorseId, '']
    player.equipments = ['', '', defensiveHorseId, '']
    assert.deepEqual(ids(game.getBorrowedSwordAttackTargets(sunQuan)), [])
    assert.equal(game.canBeBorrowedSwordTarget(sunQuan), false)

    player.playCardHandler(player.handCards[0])
    game.handleClickPlayer(sunQuan)
    assert.match(player.confirm.message, /無法攻擊/)
    assert.match(player.confirm.message, KONG_CHENG_HINT)
    assert.equal(game.selectTargetPlayers.length, 0)
    player.handleCheckClick()
    assert.deepEqual(calls, [])
    assert.equal(zhuge.selected, false)
})

test('借刀殺人：殺的目標 C 排除空城的諸葛亮，點了提示', () => {
    const { game, player, zhuge, sunQuan, huangGai } = makeState({
        cardIds: [BORROWED_SWORD_ID, PEACH_ID],
    })
    sunQuan.equipments = [LONG_WEAPON_ID, '', '', '']
    assert.deepEqual(ids(game.getBorrowedSwordAttackTargets(sunQuan)).sort(), ['HuangGai', 'me'])

    player.playCardHandler(player.handCards[0])
    game.handleClickPlayer(sunQuan)
    assert.deepEqual(ids(game.selectTargetPlayers), ['SunQuan'])
    assert.equal(zhuge.isOutofDistance, true)
    assert.equal(huangGai.isOutofDistance, false)
    game.handleClickPlayer(zhuge)
    assert.match(player.confirm.message, KONG_CHENG_HINT)
    assert.deepEqual(ids(game.selectTargetPlayers), ['SunQuan'])
    game.handleClickPlayer(huangGai)
    assert.deepEqual(ids(game.selectTargetPlayers), ['SunQuan', 'HuangGai'])
})

test('借刀殺人：我是沒有手牌的諸葛亮 → 不能指定自己為殺的目標', () => {
    const { game, player, sunQuan } = makeState({ cardIds: [BORROWED_SWORD_ID] })
    player.generalId = 'SHU004'
    player.general = { name: '諸葛亮' }
    player.hand = { size: 0, cardIds: [] }
    sunQuan.equipments = [LONG_WEAPON_ID, '', '', '']
    assert.ok(!ids(game.getBorrowedSwordAttackTargets(sunQuan)).includes('me'))
})

test('流離：轉移目標不含沒有手牌的諸葛亮', () => {
    const calls = []
    const zhuge = makeSeat('Zhuge', '諸葛亮', 'SHU004', 0)
    const huangGai = makeSeat('HuangGai', '黃蓋', 'WU004', 2)
    const player = {
        id: 'me',
        hand: { size: 1, cardIds: [PEACH_ID] },
        seats: [zhuge, huangGai],
        event: 'AskSkillEffectEvent',
        eventData: {},
        mainInstanceMap: { confirmModal: modal(), selectCardModal: modal() },
        game: {
            canSnatch: () => true,
            useSkillEffect: (...args) => calls.push(args),
        },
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
        clearPlayerPick() {},
    }
    handleAskSkillEffectEvent(player, {
        event: 'AskSkillEffectEvent',
        data: { skillName: '流離', dataPlayerId: 'Attacker', options: ['ACCEPT', 'SKIP'] },
    })
    player.confirm.handleConfirm()
    player.selection.handleConfirm(PEACH_ID)
    assert.deepEqual(ids(player.pick.candidates), ['HuangGai'])
    assert.equal(player.pick.targetsKill, true)
    zhuge.hand.size = 1
    assert.deepEqual(ids(player.pick.getCandidates()), ['Zhuge', 'HuangGai'])
})
