#!/usr/bin/env bash
# Convert the paper's figure PDFs into the web images used by the project page.
#
#   tools/build_figures.sh /path/to/paper/figures [docs/assets/img]
#
# Simple charts become SVG (crisp at any zoom). Dense stacked-area figures and
# the harness diagram become lossless WebP, trimmed of their white margins.
# Requires: pdftocairo and pdftoppm (poppler), magick (ImageMagick), cwebp.
set -euo pipefail

src="${1:?usage: tools/build_figures.sh <paper figures dir> [output dir]}"
out="${2:-docs/assets/img}"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$out"

vector() {  # <pdf basename> <output basename>
  pdftocairo -svg "$src/$1.pdf" "$out/$2.svg"
}

raster() {  # <pdf basename> <output basename> <dpi>
  pdftoppm -png -r "$3" -singlefile "$src/$1.pdf" "$tmp/$2"
  magick "$tmp/$2.png" -fuzz 1% -trim +repage -bordercolor white -border 28 "$tmp/$2-trim.png"
  cwebp -quiet -lossless -z 9 "$tmp/$2-trim.png" -o "$out/$2.webp"
}

vector fig_window_overflow  fig-window-overflow
vector fig_tier_cost        fig-tier-cost
vector fig_tier_mechanism   fig-tier-mechanism
vector fig_planning_effect  fig-planning-effect
vector fig_tool_effect      fig-tool-effect

raster fig_harness_overview_v2 harness-overview        170
raster swe_behavior_flow_all   behavior-swe-components 170
raster tb_behavior_flow_all    behavior-tb-components  170
for w in 32k 64k 96k 128k; do
  raster "swe_behavior_flow_ctx${w}_tiers" "behavior-swe-tiers-$w" 150
  raster "tb_behavior_flow_ctx${w}_tiers"  "behavior-tb-tiers-$w"  150
done

# The graphical abstract is a painted image, so it is stored as lossy WebP.
cwebp -quiet -q 86 -resize 2400 0 "$src/fig_graphical_abstract.png" -o "$out/teaser.webp"

echo "wrote figures to $out"
