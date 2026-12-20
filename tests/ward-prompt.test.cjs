const { assert, test, makePlayer } = require('./helpers/harness.cjs')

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
