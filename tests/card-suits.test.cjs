const { assert, test, cardData } = require('./helpers/harness.cjs')

// 標準版花色，與後端 PlayCard.java 一致。花色標錯時，前端會讓玩家發動奇襲、國色、武聖，再被後端拒絕。
test('黑桃 8 的殺（BS8008）是黑桃', () => {
    assert.equal(cardData.BS8008.suit, 'spade')
})

test('紅心 6 的樂不思蜀（SH6045）是紅心', () => {
    assert.equal(cardData.SH6045.suit, 'heart')
})

test('四種花色各 26 張', () => {
    const count = {}
    for (const card of Object.values(cardData)) count[card.suit] = (count[card.suit] ?? 0) + 1
    assert.equal([count.spade, count.heart, count.club, count.diamond].join(), '26,26,26,26')
})
