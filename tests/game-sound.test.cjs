const { assert, fs, path, test, vm, root, loadModule } = require('./helpers/harness.cjs')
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
    { exports: sceneExports, Phaser: { Scene: class {} }, console: { log() {} } },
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
