// 前端互動測試共用 harness：轉譯並載入真正的 src/*.ts（stub 掉 Phaser 與各 import），
// 提供 makePlayer / makeGame 等工具。各功能的測試請放在自己的 tests/<feature>.test.cjs，
// 只在需要新的共用工具時才改這個檔（避免多支 PR 都改同一個檔造成衝突）。
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const vm = require('node:vm')
const http = require('node:http')
const ts = require('typescript')

const root = path.resolve(__dirname, '..', '..')
const logs = []

class PlayerStub {
    constructor(options) {
        Object.assign(this, options)
    }
    createInstance() {}
    addHandCard() {}
    arrangeCards() {}
    setRoleId(roleId) {
        if (roleId) this.roleId = roleId
    }
    setHealthStatus(status) {
        this.healthStatus = status
    }
    isDead() {
        return this.healthStatus === 'DEATH'
    }
}

function loadModule(filename, imports = {}) {
    const source = fs.readFileSync(path.join(root, filename), 'utf8')
    const { outputText, diagnostics } = ts.transpileModule(source, {
        fileName: filename,
        compilerOptions: {
            target: ts.ScriptTarget.ES2020,
            module: ts.ModuleKind.CommonJS,
            esModuleInterop: true,
        },
        reportDiagnostics: true,
    })
    assert.equal(diagnostics.length, 0)
    const exports = {}
    vm.runInNewContext(
        outputText,
        {
            exports,
            console: { log() {}, warn() {}, error() {} },
            setTimeout: (callback, ms) => setTimeout(callback, ms).unref(),
            Error,
            Phaser: { Math: { Vector2: class { constructor(x, y) { this.x = x; this.y = y } } } },
            require(specifier) {
                if (Object.prototype.hasOwnProperty.call(imports, specifier)) {
                    return imports[specifier]
                }
                if (specifier === './index') {
                    return { Player: PlayerStub, MainPlayer: PlayerStub }
                }
                if (specifier.startsWith('~/assets/')) {
                    return JSON.parse(fs.readFileSync(path.join(root, specifier.slice(2)), 'utf8'))
                }
                if (specifier === '~/src/utils/domain') {
                    return {
                        roleMap: {},
                        suits: {
                            spade: { symbol: 'S', color: '#000' },
                            heart: { symbol: 'H', color: '#f00' },
                            diamond: { symbol: 'D', color: '#f00' },
                            club: { symbol: 'C', color: '#000' },
                        },
                        ranks: {},
                    }
                }
                if (specifier === '~/src/utils/seatHealth') {
                    return loadModule('src/utils/seatHealth.ts')
                }
                if (specifier === '~/src/utils/kongCheng') {
                    return loadModule('src/utils/kongCheng.ts')
                }
                if (specifier === '~/src/utils/qianXun') {
                    return loadModule('src/utils/qianXun.ts')
                }
                if (specifier === '~/src/utils/conversionCard') {
                    return loadModule('src/utils/conversionCard.ts')
                }
                if (specifier === '~/src/utils/cardTooltip') {
                    return loadModule('src/utils/cardTooltip.ts', {
                        './cardEffects': loadModule('src/utils/cardEffects.ts'),
                    })
                }
                if (specifier === '~/src/utils/skillTooltip') {
                    return loadModule('src/utils/skillTooltip.ts', {
                        './cardTooltip': loadModule('src/utils/cardTooltip.ts', {
                            './cardEffects': loadModule('src/utils/cardEffects.ts'),
                        }),
                        './skillEffects': loadModule('src/utils/skillEffects.ts'),
                    })
                }
                if (specifier === '../utils/killDebug') {
                    return { killLog: (...args) => logs.push(args) }
                }
                if (specifier === '../utils/drawing') return { atkLine() {} }
                if (specifier === 'axios') return require('axios')
                if (specifier === './Game') return { default: class {} }
                if (specifier === '../events/askSkillEffectEvent') {
                    return { handleAskSkillEffectEvent() {} }
                }
                throw new Error(`Unexpected import: ${specifier}`)
            },
        },
        { filename },
    )
    return exports
}

const MainPlayer = loadModule('src/classes/MainPlayer.ts').default
const Game = loadModule('src/classes/Game.ts').default

function modal() {
    return {
        alpha: 0,
        setAlpha(value) {
            this.alpha = value
            return this
        },
    }
}

function makePlayer(game = {}) {
    if (!game.clearStaleStateAfterResponse) game.clearStaleStateAfterResponse = () => {}
    const player = new MainPlayer({
        id: 'me',
        seats: [],
        game,
        hand: { size: 1, cardIds: ['SDA079'] },
        equipments: [],
    })
    player.mainInstanceMap = {
        confirmModal: modal(),
        selectCardModal: modal(),
        suitModal: modal(),
        checkModal: modal(),
    }
    player.useConfirmModal = (options) => {
        player.confirm = {
            handleConfirm() {},
            handleCancel() {},
            ...options,
        }
        player.mainInstanceMap.confirmModal.setAlpha(1)
    }
    player.useSelectCardModal = (options) => {
        player.selection = options
        player.mainInstanceMap.selectCardModal.setAlpha(1)
    }
    player.closeSelectCardModal = () => player.mainInstanceMap.selectCardModal.setAlpha(0)
    player.notices = []
    player.noticeTimers = []
    player.scene = {
        playCardEffect() {},
        scale: { width: 1400 },
        add: {
            text: (x, y, message, style) => {
                const notice = {
                    x,
                    y,
                    message,
                    style,
                    destroyed: false,
                    setOrigin() {
                        return this
                    },
                    setDepth() {
                        return this
                    },
                    destroy() {
                        this.destroyed = true
                    },
                }
                player.notices.push(notice)
                return notice
            },
        },
        time: {
            delayedCall: (delay, callback) => player.noticeTimers.push({ delay, callback }),
        },
    }
    return player
}

function makeGame() {
    const text = { setOrigin() {} }
    const container = { setPosition() {}, setAlpha() {} }
    return new Game(
        { seats: [], me: { id: 'me', hp: 4, hand: { cardIds: [] } } },
        { add: { text: () => text, container: () => container } },
        {},
    )
}

function deferred() {
    let resolve
    let reject
    const promise = new Promise((yes, no) => {
        resolve = yes
        reject = no
    })
    return { promise, resolve, reject }
}

const flush = () => new Promise((resolve) => setImmediate(resolve))

const cardData = JSON.parse(fs.readFileSync(path.join(root, 'assets/cards.json'), 'utf8'))
const cardIdMatching = (predicate) => Object.keys(cardData).find((id) => predicate(cardData[id]))
const redPeachId = cardIdMatching((card) => card.name === '桃' && card.suit === 'heart')
const redScrollId = cardIdMatching((card) => card.type === 'scroll' && card.suit === 'diamond')
const redWeaponId = cardIdMatching((card) => card.name === '麒麟弓')
const redCrossbowId = cardIdMatching((card) =>
    card.name === '諸葛連弩' && card.suit === 'diamond',
)
const redHorseId = cardIdMatching((card) => card.name === '赤兔')
const blackKillId = cardIdMatching((card) => card.name === '殺' && card.suit === 'spade')

module.exports = {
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
}
