export function validCrop(crop, center) {
  return (
    Number.isFinite(crop) && Number.isFinite(center) && crop >= 0 && crop <= 12 && Math.abs(center - 50) <= crop / 2
  )
}

export function reviewVariantPhotos(photos) {
  if (!photos.some((photo) => photo.mode?.startsWith('Gemini') || photo.originalJpeg)) return []

  const originals = photos.filter((photo) => photo.originalJpeg)
  const [base] = originals
  if (originals.length !== 1 || !/^[^/\\]+\.jpe?g$/i.test(base.originalJpeg) || base.referenceImages) {
    return ['Provide one originalJpeg filename on the reference variant and referenceImages on the edits.']
  }

  const issues = []
  for (const photo of photos) {
    if (photo !== base && (!Array.isArray(photo.referenceImages) || photo.referenceImages[0] !== base.originalJpeg)) {
      issues.push(`${photo.slug}: use ${base.originalJpeg} as the first reference image.`)
    }
    if (!base.mode?.startsWith('Gemini') || photo.mode !== base.mode) {
      issues.push(`${photo.slug}: use the same Gemini mode for all variants.`)
    }
    if (!validCrop(photo.crop, photo.center) || photo.crop !== base.crop || photo.center !== base.center) {
      issues.push(`${photo.slug}: use the same valid crop and center for all variants.`)
    }
  }
  return issues
}
