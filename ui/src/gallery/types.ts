import type { ComponentType } from 'react'

/**
 * Contract for one replicated reference poster.
 *
 * Each set lives in `src/gallery/sets/sNN-name/index.tsx`, exports `meta` and a default component.
 * The component renders a stage of exactly `meta.width × meta.height` CSS pixels whose layout mirrors
 * the reference image pixel-for-pixel, so the page can overlay the original on top for comparison.
 */
export type GallerySetMeta = {
  /** `s01` … `s16`; must match the reference file name under `public/gallery/refs/`. */
  id: string
  title: string
  /** Original author / source note. */
  source: string
  /** Reference image URL, e.g. `/gallery/refs/s01.jpg`. */
  ref: string
  width: number
  height: number
  /** Page background behind the stage (should match the poster background). */
  backdrop: string
  /** Short notes about inferred motion, shown in the page sidebar. */
  motion?: string[]
}

export type GallerySetProps = {
  /** Increments when the user presses “重播动效”; sets may use it as a React key to restart entrance motion. */
  replay: number
}

export type GallerySetModule = {
  meta: GallerySetMeta
  default: ComponentType<GallerySetProps>
}
