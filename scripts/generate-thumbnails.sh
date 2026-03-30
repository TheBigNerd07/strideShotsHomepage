#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PHOTOS_DIR="${ROOT_DIR}/assets/photos"
GRAPHICS_DIR="${ROOT_DIR}/assets/graphics"
PHOTO_THUMBS_DIR="${ROOT_DIR}/assets/photo-thumbs"
GRAPHICS_THUMBS_DIR="${ROOT_DIR}/assets/graphics-thumbs"

PHOTO_MAX="${PHOTO_MAX:-720}"
PHOTO_QUALITY="${PHOTO_QUALITY:-55}"
GRAPHIC_MAX="${GRAPHIC_MAX:-900}"
GRAPHIC_QUALITY="${GRAPHIC_QUALITY:-62}"

if ! command -v sips >/dev/null 2>&1; then
  echo "Error: sips is required to generate thumbnails (macOS)." >&2
  exit 1
fi

mkdir -p "${PHOTO_THUMBS_DIR}/Track" "${PHOTO_THUMBS_DIR}/XC" "${GRAPHICS_THUMBS_DIR}"

convert_folder() {
  local src_dir="$1"
  local out_dir="$2"
  local max_size="$3"
  local quality="$4"
  local count=0

  shopt -s nullglob nocaseglob
  for src in "${src_dir}"/*.jpg "${src_dir}"/*.jpeg "${src_dir}"/*.png; do
    [[ -f "${src}" ]] || continue
    local base_name
    base_name="$(basename "${src}")"
    local stem="${base_name%.*}"
    local out="${out_dir}/${stem}.jpg"
    sips -s format jpeg -s formatOptions "${quality}" -Z "${max_size}" "${src}" --out "${out}" >/dev/null
    count=$((count + 1))
  done
  shopt -u nullglob nocaseglob

  echo "${count}"
}

track_count="$(convert_folder "${PHOTOS_DIR}/Track" "${PHOTO_THUMBS_DIR}/Track" "${PHOTO_MAX}" "${PHOTO_QUALITY}")"
xc_count="$(convert_folder "${PHOTOS_DIR}/XC" "${PHOTO_THUMBS_DIR}/XC" "${PHOTO_MAX}" "${PHOTO_QUALITY}")"
graphics_count="$(convert_folder "${GRAPHICS_DIR}" "${GRAPHICS_THUMBS_DIR}" "${GRAPHIC_MAX}" "${GRAPHIC_QUALITY}")"

echo "Generated thumbnails:"
echo "  Track: ${track_count}"
echo "  XC: ${xc_count}"
echo "  Graphics: ${graphics_count}"
