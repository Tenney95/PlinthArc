export function displayDirectoryPath(path: string): string {
  const unc = /^\\\\\?\\UNC\\(.*)$/i.exec(path)?.[1]
  if (unc) {
    const ordinaryUnc = `\\\\${unc}`
    return ordinaryUnc.length < 260 ? ordinaryUnc : path
  }

  const ordinary = /^\\\\\?\\([A-Za-z]:\\.*)$/.exec(path)?.[1]
  if (!ordinary || ordinary.length >= 260) return path

  // Preserve extended paths whose components may be interpreted differently by Win32.
  const special = /^ |[. ]$|[<>:"/|?*\x00-\x1f]|^(?:CON(?:IN\$|OUT\$)?|PRN|AUX|NUL|COM[0-9¹²³]|LPT[0-9¹²³])(?:[. ]|$)/i
  return ordinary.slice(3).split('\\').some((part) => special.test(part)) ? path : ordinary
}
