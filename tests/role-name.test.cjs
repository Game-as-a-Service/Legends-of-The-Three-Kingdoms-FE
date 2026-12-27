const { assert, test, fs, path, root } = require('./helpers/harness.cjs')

test('身分名稱用正體字，和訊息紀錄一致（內奸，不是「内奸」）', () => {
    const source = fs.readFileSync(path.join(root, 'src/utils/domain.ts'), 'utf8')
    assert.match(source, /Traitor: '內奸'/)
})
