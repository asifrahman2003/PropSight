/**
 * File: src/hooks/useDocumentTitle.ts
 * Author: Asifur Rahman
 * Purpose: Sets the browser tab title for each page.
 */

import { useEffect } from 'react'

export const SITE_TITLE = 'PropSight · U.S. Housing Market Intelligence'

/** Sets the browser tab title for a page: "<title> · PropSight". */
export const useDocumentTitle = (title?: string) => {
  useEffect(() => {
    document.title = title ? `${title} · PropSight` : SITE_TITLE
  }, [title])
}
