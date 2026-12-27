const { assert, test, makePlayer, makeGame } = require('./helpers/harness.cjs')

// 無懈可擊詢問的提示文字：延時錦囊判定（樂不思蜀／閃電）沒有使用者，後端 wardTriggerPlayerId 為 null，
// 原本會顯示「(null對諸葛亮)」。
function playerWithHint() {
    const player = makePlayer()
    player.general = { name: '劉備' }
    player.seats = [
        { id: 'zhuge', general: { name: '諸葛亮' } },
        { id: 'dino', general: { name: '甘寧' } },
    ]
    player.hintInstance = {
        getAt: () => ({ setText: (text) => (player.hint = text) }),
        setAlpha() {},
    }
    return player
}

const ask = (data) => ({ event: 'AskPlayWardEvent', data, message: '請選擇是否要出無懈可擊' })

test('延時錦囊判定的無懈詢問：不顯示 null，改寫成「諸葛亮 的 樂不思蜀 判定」', () => {
    const player = playerWithHint()
    player.processEvent(
        ask({ wardTriggerPlayerId: null, wardTriggerCardId: 'SS6006', targetPlayerIds: ['zhuge'] }),
    )
    assert.equal(player.hint, '是否要出無懈可擊？（諸葛亮 的 樂不思蜀 判定）')
    assert.ok(!player.hint.includes('null'))
})

test('有使用者的錦囊：顯示「使用者 對 目標 使用 牌名」', () => {
    const player = playerWithHint()
    player.processEvent(
        ask({
            wardTriggerPlayerId: 'dino',
            wardTriggerCardId: 'SS6006',
            targetPlayerIds: ['zhuge'],
        }),
    )
    assert.equal(player.hint, '是否要出無懈可擊？（甘寧 對 諸葛亮 使用 樂不思蜀）')
})

test('全體目標的錦囊（南蠻入侵）：目標顯示「全體」', () => {
    const player = playerWithHint()
    player.processEvent(
        ask({
            wardTriggerPlayerId: 'dino',
            wardTriggerCardId: 'SS7007',
            targetPlayerIds: ['zhuge', 'me'],
        }),
    )
    assert.equal(player.hint, '是否要出無懈可擊？（甘寧 對 全體 使用 南蠻入侵）')
})

// 兩個人同時出無懈可擊：自己的那張送出途中又收到詢問，接著後端就結算了。詢問還留著的話，按下去會被拒絕
function askedDuringSubmit() {
    const game = makeGame()
    const player = playerWithHint()
    game.me = player
    player.checkAlpha = 1
    player.mainInstanceMap = { checkModal: { setAlpha: (alpha) => (player.checkAlpha = alpha) } }
    player.handCards = []
    player.processEvent(
        ask({ wardTriggerPlayerId: 'dino', wardTriggerCardId: 'SCK078', targetPlayerIds: ['zhuge'] }),
    )
    assert.equal(player.event, 'AskPlayWardEvent')
    assert.equal(player.checkAlpha, 1)
    return { game, player }
}

test('無懈可擊結算後，還開著的詢問要收掉', () => {
    const { game, player } = askedDuringSubmit()
    game.trackWardWaiting([
        { event: 'PlayCardEvent' },
        { event: 'PlayWardCardEvent' },
        { event: 'AskKillEvent' },
    ])
    assert.equal(player.event, '')
    assert.equal(player.checkAlpha, 0)
})

test('只是別人放棄無懈可擊、或又問了一次時，詢問要留著', () => {
    const { game, player } = askedDuringSubmit()
    game.trackWardWaiting([{ event: 'SkipWardEvent' }])
    game.trackWardWaiting([{ event: 'PlayCardEvent' }, { event: 'AskPlayWardEvent' }])
    assert.equal(player.event, 'AskPlayWardEvent')
    assert.equal(player.checkAlpha, 1)
})
