/**
 * File: src/utils/staleBuild.ts
 * Author: Asifur Rahman
 * Purpose: Recovers from loading an outdated build after a new deploy.
 */

/**
 * Recovering from a deploy while a visitor has the site open.
 *
 * Each build gives page code new file names. A tab opened before a deploy
 * still asks for the old names, which no longer exist, so opening another
 * page fails. Reloading once fetches the new version. A session flag stops a
 * reload loop if something else is wrong; it clears after the page has run
 * for a while, so a later deploy can recover the same way.
 */

const RELOAD_FLAG = 'propsight.reloaded-for-new-version'

const CHUNK_ERROR =
  /dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS/i

export const isStaleBuildError = (error: unknown) =>
  CHUNK_ERROR.test(error instanceof Error ? error.message : String(error ?? ''))

/** Reload once to pick up the new version; false if that was already tried. */
export const reloadForNewVersion = () => {
  if (sessionStorage.getItem(RELOAD_FLAG)) return false

  sessionStorage.setItem(RELOAD_FLAG, String(Date.now()))
  window.location.reload()
  return true
}

export const installStaleBuildRecovery = () => {
  // Vite fires this when a page's code (or its CSS) fails to load.
  window.addEventListener('vite:preloadError', (event) => {
    if (reloadForNewVersion()) event.preventDefault()
  })

  window.setTimeout(() => sessionStorage.removeItem(RELOAD_FLAG), 15_000)
}
