const { assert, fs, path, test, vm, root, loadModule, makePlayer, makeGame, cardData, cardIdMatching } = require('./helpers/harness.cjs')
const ts = require('typescript')
const { ref, watch, shallowRef, effectScope } = require('vue')
const { parse, compileTemplate } = require('@vue/compiler-sfc')

const { useGameSound } = loadModule('composables/useGameSound.ts', {
    vue: { ref, watch, onMounted() {} },
})
const sceneSource = fs.readFileSync(path.join(root, 'src/classes/BattleScene.ts'), 'utf8')
const sceneExports = {}
vm.runInNewContext(
    ts.transpileModule(sceneSource, {
        compilerOptions: {
            target: ts.ScriptTarget.ES2020,
            module: ts.ModuleKind.CommonJS,
        },
    }).outputText,
    {
        exports: sceneExports,
        Phaser: { Scene: class {} },
        console: { log() {}, warn() {} },
        require: () => ({ default: cardData }),
    },
)
const BattleScene = sceneExports.default

function makeScene() {
    const scene = new BattleScene()
    scene.sound = {
        mute: false,
        playing: false,
        stopCount: 0,
        playedKeys: [],
        play(key) { this.playedKeys.push(key) },
        setMute(muted) { this.mute = muted },
        stopAll() { this.playing = false; this.stopCount++ },
    }
    scene.create()
    return scene
}

test('scene starts muted and disabling sound immediately stops active effects', () => {
    const scene = makeScene()
    assert.equal(scene.audioMute, true)
    assert.equal(scene.sound.mute, true)
    scene.setAudioMuted(false)
    assert.equal(scene.audioMute, false)
    assert.equal(scene.sound.mute, false)
    scene.sound.playing = true
    scene.setAudioMuted(true)
    assert.equal(scene.sound.playing, false)
    assert.equal(scene.sound.mute, true)
    assert.equal(scene.audioMute, true)
})

test('game start playback respects the sound switch and is not deferred when muted', () => {
    const scene = makeScene()
    scene.playGameStart()
    assert.deepEqual(scene.sound.playedKeys, [])
    scene.setAudioMuted(false)
    assert.deepEqual(scene.sound.playedKeys, [])
    scene.playGameStart()
    assert.deepEqual(scene.sound.playedKeys, ['gameStart'])
    scene.setAudioMuted(true)
    scene.playGameStart()
    assert.deepEqual(scene.sound.playedKeys, ['gameStart'])
})

test('entering the game after general selection plays once, not on duplicate start events', () => {
    const source = fs.readFileSync(path.join(root, 'components/PhaserGame.vue'), 'utf8')
    const branch = source.match(/else if \(res\.event === 'InitialEndEvent'\) \{([\s\S]*?)\n                    \} else \{/)
    assert.ok(branch, 'Missing InitialEndEvent handler')
    const scene = makeScene()
    scene.setAudioMuted(false)
    const players = { value: [] }
    let selectionUpdates = 0
    const context = {
        res: { data: { seats: [{ id: 'me' }, { id: 'other' }] } },
        playerId: { value: 'me' },
        myGame: { value: null },
        myScene: { value: scene },
        Game: class { constructor(data) { this.data = data } },
        api: {},
        players,
        seats: { value: [] },
        syncSelectedPlayersFromGameData() { selectionUpdates++ },
    }
    const enterGame = () => vm.runInNewContext(`{${branch[1]}\n}`, context)
    assert.deepEqual(scene.sound.playedKeys, [])
    enterGame()
    assert.equal(context.myGame.value.data.me.id, 'me')
    assert.equal(players.value.length, 2)
    assert.equal(selectionUpdates, 1)
    assert.deepEqual(scene.sound.playedKeys, ['gameStart'])
    enterGame()
    assert.deepEqual(scene.sound.playedKeys, ['gameStart'])
})

test('game start sound is registered with its English-named asset', () => {
    const source = fs.readFileSync(path.join(root, 'components/PhaserGame.vue'), 'utf8')
    assert.match(source, /import gameStartAudio from '~\/assets\/gameStart\.mp3'/)
    assert.match(source, /gameStart: gameStartAudio,/)
    assert.ok(fs.statSync(path.join(root, 'assets/gameStart.mp3')).size > 0)
    assert.equal(fs.existsSync(path.join(root, 'assets/開始囉.mp3')), false)
})

test('switch synchronizes before scene readiness, on toggles, and on scene replacement', () => {
    const scope = effectScope()
    try {
        scope.run(() => {
            const scene = shallowRef(null)
            const { audioMuted, toggleSound } = useGameSound(scene)
            assert.equal(audioMuted.value, true)
            toggleSound()
            assert.equal(audioMuted.value, false)
            scene.value = makeScene()
            assert.equal(scene.value.audioMute, false)
            assert.equal(scene.value.sound.mute, false)
            scene.value.sound.playing = true
            toggleSound()
            assert.equal(audioMuted.value, true)
            assert.equal(scene.value.audioMute, true)
            assert.equal(scene.value.sound.playing, false)
            toggleSound()
            const replacement = makeScene()
            scene.value = replacement
            assert.equal(replacement.audioMute, false)
            assert.equal(replacement.sound.mute, false)
            scene.value = null
            assert.doesNotThrow(toggleSound)
        })
    } finally {
        scope.stop()
    }
})

test('SSR defaults to muted without accessing browser storage', () => {
    const scope = effectScope()
    try {
        scope.run(() => {
            const scene = shallowRef(makeScene())
            const { audioMuted } = useGameSound(scene)
            assert.equal(audioMuted.value, true)
            assert.equal(scene.value.sound.mute, true)
        })
    } finally {
        scope.stop()
    }
})

function persistedSound(storage, warnings = []) {
    const source = fs.readFileSync(path.join(root, 'composables/useGameSound.ts'), 'utf8')
    const exports = {}
    let mount
    vm.runInNewContext(
        ts.transpileModule(source, {
            compilerOptions: {
                target: ts.ScriptTarget.ES2020,
                module: ts.ModuleKind.CommonJS,
            },
        }).outputText,
        {
            exports,
            window: { localStorage: storage },
            console: { warn: (...args) => warnings.push(args) },
            require: () => ({ ref, watch, onMounted(callback) { mount = callback } }),
        },
    )
    const scene = shallowRef(null)
    const sound = exports.useGameSound(scene)
    return { ...sound, scene, mount: () => mount() }
}

test('localStorage retains both switch states across page reloads and scene replacements', () => {
    const scope = effectScope()
    try {
        scope.run(() => {
            const saved = new Map()
            const storage = {
                getItem: (key) => saved.get(key) ?? null,
                setItem: (key, value) => saved.set(key, value),
            }
            const first = persistedSound(storage)
            first.mount()
            assert.equal(first.audioMuted.value, true)
            assert.equal(saved.size, 0)
            first.toggleSound()
            assert.equal(saved.get('three-kingdoms.audioMuted'), 'false')

            const reloaded = persistedSound(storage)
            assert.equal(reloaded.audioMuted.value, true)
            reloaded.mount()
            assert.equal(reloaded.audioMuted.value, false)
            reloaded.scene.value = makeScene()
            assert.equal(reloaded.scene.value.sound.mute, false)
            reloaded.scene.value = makeScene()
            assert.equal(reloaded.scene.value.audioMute, false)
            reloaded.toggleSound()
            assert.equal(saved.get('three-kingdoms.audioMuted'), 'true')

            const mutedReload = persistedSound(storage)
            mutedReload.scene.value = makeScene()
            mutedReload.mount()
            assert.equal(mutedReload.audioMuted.value, true)
            assert.equal(mutedReload.scene.value.sound.mute, true)
        })
    } finally {
        scope.stop()
    }
})

test('invalid stored preferences remain muted and emit a warning', () => {
    const scope = effectScope()
    try {
        scope.run(() => {
            const warnings = []
            const sound = persistedSound({
                getItem: () => 'invalid',
                setItem() {},
            }, warnings)
            sound.mount()
            assert.equal(sound.audioMuted.value, true)
            assert.equal(warnings.length, 1)
            sound.toggleSound()
            assert.equal(sound.audioMuted.value, false)
        })
    } finally {
        scope.stop()
    }
})

test('blocked browser storage logs read/write failures without breaking the switch', () => {
    const scope = effectScope()
    try {
        scope.run(() => {
            const warnings = []
            const sound = persistedSound({
                getItem() { throw new Error('Storage blocked') },
                setItem() { throw new Error('Storage blocked') },
            }, warnings)
            sound.mount()
            assert.equal(sound.audioMuted.value, true)
            sound.scene.value = makeScene()
            sound.toggleSound()
            assert.equal(sound.scene.value.sound.mute, false)
            sound.toggleSound()
            assert.equal(sound.scene.value.sound.mute, true)
            assert.equal(warnings.length, 3)
            assert.match(warnings[0][0], /restore/)
            assert.match(warnings[1][0], /save/)
        })
    } finally {
        scope.stop()
    }
})

test('card playback respects the scene mute flag without affecting animations', () => {
    const Card = loadModule('src/classes/Card.ts').default
    const scene = makeScene()
    let plays = 0
    let animations = 0
    let clearedHints = 0
    scene.tweens = { add() { animations++ } }
    const card = Object.create(Card.prototype)
    Object.assign(card, {
        scene,
        instance: {},
        audio: { play() { plays++ } },
        arrangeCards() {},
        clearTooltip() { clearedHints++ },
    })
    card.playCard()
    assert.equal(plays, 0)
    scene.setAudioMuted(false)
    card.playCard()
    assert.equal(plays, 1)
    scene.setAudioMuted(true)
    card.playCard()
    assert.equal(plays, 1)
    assert.equal(animations, 3)
    assert.equal(clearedHints, 3)
})

const Card = loadModule('src/classes/Card.ts').default
const { playedCardEffectName } = loadModule('src/utils/conversionCard.ts')
const killId = cardIdMatching((card) => card.name === '殺' && card.suit === 'spade')
const dodgeId = cardIdMatching((card) => card.name === '閃')
const peachId = cardIdMatching((card) => card.name === '桃' && card.suit === 'heart')

function soundCard(scene, id) {
    const card = Object.create(Card.prototype)
    Object.assign(card, {
        id, name: cardData[id].name, scene, played: false,
        instance: { setAlpha() {}, destroy() {} },
        audio: { play() { scene.sound.play(cardData[id].audio) } },
        arrangeCards() {},
        clearTooltip() {},
    })
    scene.tweens = { add() {} }
    return card
}

function soundPlayer(scene, id) {
    const game = makeGame()
    game.useSkillEffect = async () => {}
    const player = makePlayer(game)
    game.me = player
    player.scene = scene
    player.hp = 4
    player.hintInstance = { setAlpha() {}, getAt: () => ({ setText() {} }) }
    const card = soundCard(scene, id)
    player.handCards = [card]
    player.selectedCard = card
    player.gamePlayCardHandler = () => {}
    return { player, game, card }
}

test('converted card sound replaces source audio, preserves animation and obeys mute', () => {
    const scene = makeScene()
    const card = soundCard(scene, killId)
    let animations = 0
    scene.tweens.add = () => { animations++ }
    card.playCard({ effectName: '閃' })
    assert.deepEqual(scene.sound.playedKeys, [])
    scene.setAudioMuted(false)
    assert.deepEqual(scene.sound.playedKeys, [])
    card.playCard({ effectName: '閃' })
    assert.deepEqual(scene.sound.playedKeys, ['dodge'])
    card.playCard()
    assert.deepEqual(scene.sound.playedKeys, ['dodge', 'kill'])
    scene.setAudioMuted(true)
    card.playCard({ effectName: '閃' })
    assert.deepEqual(scene.sound.playedKeys, ['dodge', 'kill'])
    assert.equal(animations, 4)
})

test('Qing Guo black kills and black scrolls respond with dodge audio only', () => {
    const blackScrollId = cardIdMatching((card) => card.type === 'scroll' && card.suit === 'club')
    for (const id of [killId, blackScrollId]) {
        const scene = makeScene()
        scene.setAudioMuted(false)
        const { player } = soundPlayer(scene, id)
        player.generalId = 'WEI007'
        player.event = 'AskDodgeEvent'
        player.handleCheckClick()
        assert.deepEqual(scene.sound.playedKeys, ['dodge'])
    }
})

test('Long Dan plays the requested effect for both conversion directions', async () => {
    for (const [id, event, audio] of [
        [killId, 'AskDodgeEvent', 'dodge'],
        [dodgeId, 'AskKillEvent', 'kill'],
    ]) {
        const scene = makeScene()
        scene.setAudioMuted(false)
        const { player } = soundPlayer(scene, id)
        player.generalId = 'SHU005'
        player.longDanMode = true
        player.event = event
        await player.submitLongDan()
        assert.deepEqual(scene.sound.playedKeys, [audio])
    }
})

test('Wu Sheng plays kill audio for red hand cards and equipment sources', async () => {
    const equipmentId = cardIdMatching((card) => card.name === '麒麟弓')
    for (const useEquipment of [false, true]) {
        const scene = makeScene()
        scene.setAudioMuted(false)
        const { player } = soundPlayer(scene, peachId)
        player.generalId = 'SHU002'
        player.event = 'AskKillEvent'
        player.wuShengMode = true
        if (useEquipment) {
            player.selectedCard = null
            player.selectedConversionEquipmentId = equipmentId
            player.equipments = [equipmentId]
        }
        await player.submitWuSheng()
        assert.deepEqual(scene.sound.playedKeys, ['kill'])
    }
})

test('Qi Xi and Guo Se use their scroll effects for hand and equipment sources', async () => {
    for (const [method, id, mode, generalId, audio] of [
        ['submitQiXi', killId, 'qiXiMode', 'WU002', 'dismantle'],
        ['submitGuoSe', dodgeId, 'guoSeMode', 'WU004', 'contentment'],
    ]) {
        for (const useEquipment of [false, true]) {
            const scene = makeScene()
            scene.setAudioMuted(false)
            const { player, game } = soundPlayer(scene, id)
            player.generalId = generalId
            player[mode] = true
            game.gameData.round = {
                roundPhase: 'Action', currentRoundPlayer: 'me', activePlayer: 'me',
            }
            const target = {
                id: 'other', hp: 4, hand: { size: 1 }, equipments: [],
                instance: { x: 0, y: 0 }, setPlayerSelected() {}, setOutOfDistance() {},
                isDead() { return false },
            }
            game.seats = player.seats = [target]
            game.selectTargetPlayers = [target]
            if (useEquipment) {
                const equipmentId = cardIdMatching((card) =>
                    method === 'submitQiXi'
                        ? card.name === '諸葛連弩' && card.suit === 'club'
                        : card.name === '諸葛連弩' && card.suit === 'diamond',
                )
                assert.ok(equipmentId)
                player.selectedCard = null
                player.selectedConversionEquipmentId = equipmentId
                player.equipments = [equipmentId]
            }
            await player[method]()
            assert.deepEqual(scene.sound.playedKeys, [audio], `${method}, equipment=${useEquipment}`)
        }
    }
})

test('other players use batch conversion effects and do not replay local or skipped cards', async () => {
    const GameWithCards = loadModule('src/classes/Game.ts', {
        './index': {
            Card: class { constructor({ scene, cardId }) { return soundCard(scene, cardId) } },
        },
    }).default
    for (const [skillName, id, audio] of [
        ['龍膽', killId, 'dodge'],
        ['龍膽', dodgeId, 'kill'],
        ['傾國', killId, 'dodge'],
        ['武聖', peachId, 'kill'],
        ['奇襲', killId, 'dismantle'],
        ['國色', dodgeId, 'contentment'],
    ]) {
        const scene = makeScene()
        scene.setAudioMuted(false)
        const game = makeGame()
        game.scene = scene
        game.seats = [{ id: 'other', instance: { x: 0, y: 0 } }]
        const event = {
            event: 'PlayCardEvent',
            data: { playerId: 'other', cardId: id, playType: 'inactive', targetPlayerId: '' },
        }
        const conversion = {
            event: 'SkillEffectEvent',
            data: { skillName, playerId: 'other', accepted: true, dataCardIds: [id] },
        }
        await GameWithCards.prototype.eventHandler.call(game, event, [event, conversion])
        assert.deepEqual(scene.sound.playedKeys, [audio])
        await GameWithCards.prototype.eventHandler.call(game, {
            ...event, data: { ...event.data, playerId: 'me' },
        }, [conversion])
        await GameWithCards.prototype.eventHandler.call(game, {
            ...event, data: { ...event.data, playType: 'skip' },
        }, [conversion])
        assert.deepEqual(scene.sound.playedKeys, [audio])
        scene.setAudioMuted(true)
        await GameWithCards.prototype.eventHandler.call(game, event, [conversion])
        assert.deepEqual(scene.sound.playedKeys, [audio])
    }
    const source = fs.readFileSync(path.join(root, 'components/PhaserGame.vue'), 'utf8')
    assert.match(source, /await myGame\.value\.eventHandler\(event, res\.events\)/)
})

test('unrelated, declined or missing conversion events retain the original effect', () => {
    const conversion = {
        event: 'SkillEffectEvent',
        data: { skillName: '龍膽', playerId: 'other', dataCardIds: [killId], accepted: true },
    }
    for (const events of [
        [],
        [{ ...conversion, data: { ...conversion.data, accepted: false } }],
        [{ ...conversion, data: { ...conversion.data, playerId: 'me' } }],
        [{ ...conversion, data: { ...conversion.data, dataCardIds: [dodgeId] } }],
        [{ ...conversion, data: { ...conversion.data, skillName: '制衡' } }],
    ]) {
        assert.equal(playedCardEffectName(events, 'other', killId, '殺'), '殺')
    }
})

test('sound switch renders accessible state and is outside lobby/demo conditions', () => {
    const source = fs.readFileSync(path.join(root, 'components/PhaserGame.vue'), 'utf8')
    const { descriptor } = parse(source)
    const result = compileTemplate({
        source: descriptor.template.content,
        filename: 'PhaserGame.vue',
        id: 'game-sound-test',
    })
    assert.deepEqual(result.errors, [])
    assert.match(descriptor.template.content, /role="switch"/)
    assert.match(descriptor.template.content, /:aria-checked="!audioMuted"/)
    assert.match(descriptor.template.content, /aria-label="遊戲音效"/)
    assert.match(descriptor.template.content, /@click="toggleSound"/)
    assert.ok(
        descriptor.template.content.indexOf('role="switch"') <
        descriptor.template.content.indexOf('v-if="!demo"'),
    )
})
