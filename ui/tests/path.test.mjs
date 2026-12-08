import test from 'node:test'
import assert from 'node:assert/strict'
import { displayDirectoryPath } from '../src/path.ts'

test('strips Windows extended-length prefix from normal drive paths', () => {
  assert.equal(
    displayDirectoryPath('\\\\?\\F:\\ComfyUI-aki-v1.1\\models'),
    'F:\\ComfyUI-aki-v1.1\\models',
  )
  assert.equal(displayDirectoryPath('\\\\?\\C:\\'), 'C:\\')
})

test('strips Windows extended-length UNC prefix', () => {
  assert.equal(
    displayDirectoryPath('\\\\?\\UNC\\server\\share\\models'),
    '\\\\server\\share\\models',
  )
})

test('preserves ordinary paths and special Win32 extended paths', () => {
  assert.equal(displayDirectoryPath('F:\\ComfyUI-aki-v1.1\\models'), 'F:\\ComfyUI-aki-v1.1\\models')
  assert.equal(displayDirectoryPath('/Users/demo/models'), '/Users/demo/models')
  assert.equal(displayDirectoryPath('\\\\?\\F:\\models\\CON'), '\\\\?\\F:\\models\\CON')
  assert.equal(displayDirectoryPath('\\\\?\\F:\\models '), '\\\\?\\F:\\models ')
})
