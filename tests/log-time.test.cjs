const { assert, fs, path, test, vm, root } = require('./helpers/harness.cjs')

// 取出元件裡真正的 getTimeString，用固定時間執行
function timeStringAt(hours, minutes, seconds) {
    const source = fs.readFileSync(path.join(root, 'components/PhaserGame.vue'), 'utf8')
    const match = source.match(/^const getTimeString = [\s\S]+?^}$/m)
    assert.ok(match, 'Missing getTimeString')
    class FixedDate extends Date {
        constructor() {
            super(2026, 11, 27, hours, minutes, seconds)
        }
    }
    return vm.runInNewContext(`${match[0]}\ngetTimeString()`, { Date: FixedDate })
}

test('紀錄時間：時、分、秒都補成兩位數', () => {
    assert.equal(timeStringAt(22, 17, 1), '22:17:01')
    assert.equal(timeStringAt(9, 5, 0), '09:05:00')
    assert.equal(timeStringAt(22, 17, 45), '22:17:45')
})
