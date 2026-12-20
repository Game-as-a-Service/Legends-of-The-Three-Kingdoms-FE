const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')

const root = path.resolve(__dirname, '..')
const cards = JSON.parse(fs.readFileSync(path.join(root, 'assets/cards.json'), 'utf8'))

test('all six Dismantle cards use the existing sound effect', () => {
    const dismantleCards = Object.values(cards).filter((card) => card.name === '過河拆橋')
    assert.equal(dismantleCards.length, 6)
    for (const card of dismantleCards) {
        assert.equal(card.audio, 'dismantle', card.id)
    }
    assert.ok(fs.existsSync(path.join(root, 'assets/dismantle.mp3')))
})

test('card names with an audio mapping have no unmapped or inconsistent copies', () => {
    const audioByName = new Map()
    for (const card of Object.values(cards)) {
        if (!card.audio) continue
        if (audioByName.has(card.name)) {
            assert.equal(card.audio, audioByName.get(card.name), card.id)
        } else {
            audioByName.set(card.name, card.audio)
        }
    }
    for (const card of Object.values(cards)) {
        if (audioByName.has(card.name)) {
            assert.equal(card.audio, audioByName.get(card.name), card.id)
        }
    }
})

test('all newly supplied card sounds are mapped to every matching card', () => {
    const expected = {
        決鬥: ['duel', 3],
        雌雄雙股劍: ['yinYangSwords', 1],
        青龍偃月刀: ['greenDragonCrescentBlade', 1],
        樂不思蜀: ['contentment', 3],
        無懈可擊: ['ward', 3],
        閃電: ['lightning', 1],
        順手牽羊: ['snatch', 5],
        丈八蛇矛: ['serpentSpear', 1],
        桃園結義: ['peachGardenOath', 1],
        五穀豐登: ['bountifulHarvest', 2],
        借刀殺人: ['borrowedSword', 2],
        貫石斧: ['stonePiercingAxe', 1],
        大宛: ['dayuan', 1],
        爪黃飛電: ['yellowFlyingLightning', 1],
        的盧: ['hexMark', 1],
    }
    for (const [name, [audio, count]] of Object.entries(expected)) {
        const matching = Object.values(cards).filter((card) => card.name === name)
        assert.equal(matching.length, count, name)
        for (const card of matching) assert.equal(card.audio, audio, card.id)
        assert.equal(fs.existsSync(path.join(root, `assets/${name}.mp3`)), false, name)
    }
})

test('every card audio key is registered with an imported, nonempty English-named asset', () => {
    const source = fs.readFileSync(path.join(root, 'components/PhaserGame.vue'), 'utf8')
    const imports = new Map(
        [...source.matchAll(/import (\w+) from '~\/(assets\/[^']+\.mp3)'/g)]
            .map((match) => [match[1], match[2]]),
    )
    const block = source.match(/const audios = \{([\s\S]*?)\n        \}/)
    assert.ok(block, 'Missing audio registration')
    const registered = new Map(
        [...block[1].matchAll(/(\w+): (\w+)/g)].map((match) => [match[1], match[2]]),
    )
    for (const key of new Set(Object.values(cards).map((card) => card.audio).filter(Boolean))) {
        assert.ok(registered.has(key), `Unregistered audio: ${key}`)
        const asset = imports.get(registered.get(key))
        assert.equal(asset, `assets/${key}.mp3`, key)
        assert.match(key, /^[a-z][a-zA-Z]*$/)
        assert.ok(fs.statSync(path.join(root, asset)).size > 0, key)
    }
})
