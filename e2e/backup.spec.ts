import { test,expect } from '@playwright/test'
import { archiveFixture } from '../tests/archive-fixture.ts'

test('Device reads a synthetic backup without Web MIDI, project edits or persistent audio',async({page})=>{
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'requestMIDIAccess',{value:()=>{
      document.body.dataset.requested='yes'
      throw Error('No hardware')
    }})
  })
  await page.goto('/')
  await page.getByRole('button',{name:'Device',exact:true}).click()
  await page.getByLabel('EP backup file').setInputFiles({
    name:'fixture.ppak',mimeType:'application/octet-stream',buffer:archiveFixture(),
  })
  await expect(page.getByText(/captured OS 2.5.1/)).toBeVisible()
  await page.getByRole('button',{name:'P01'}).click()
  await page.getByText('Pad assignments and scenes').click()
  await expect(page.getByText('A7 · 17 Generated')).toBeVisible()
  await expect(page.getByText(/projection adds 10, removes 1/)).toBeVisible()
  await page.getByText('Note changes · projected only').click()
  await expect(page.getByText(/− A7 · tick 0/)).toBeVisible()
  await expect(page.getByText(/Reverse check for a straight Studio grid/)).toContainText('Gate length')
  await page.getByLabel('Inspect backup sound').selectOption('17')
  await expect(page.getByText(/17 · Generated · 48000 Hz/)).toBeVisible()
  await page.getByRole('button',{name:'Close backup'}).click()
  await expect(page.getByText(/captured OS/)).toHaveCount(0)
  expect(await page.evaluate(()=>document.body.dataset.requested)).toBeUndefined()
  await expect(page.getByLabel('Pattern name')).toHaveValue('Classic house')
  expect(await page.evaluate(async()=>(await indexedDB.databases()).map(db=>db.name))).not.toContain('ko-studio-instruments')
})
