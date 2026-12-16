# An Empirical Study of Harness Design for Coding Agents

[**Project page**](https://rzfan525.github.io/coding-harness-design/) · [**Paper (arXiv:2609.20804)**](https://arxiv.org/abs/2609.20804) · [PDF](https://arxiv.org/pdf/2609.20804)

[Run-Ze Fan](https://rzfan525.github.io/)<sup>1,\*,†</sup>, [Zihao Zhang](https://zihaozhang0817.github.io/)<sup>3,\*,†</sup>, [Simin Ma](https://scholar.google.com/citations?user=FkBB5McAAAAJ)<sup>2</sup>, [Yebowen Hu](https://yebowenhu.github.io/)<sup>2</sup>, [Shouju Wang](https://scholar.google.com/citations?user=ut74MgsAAAAJ)<sup>4,†</sup>, [Kaiqiang Song](https://i2u.world/)<sup>2</sup>, [Fei Liu](https://www.cs.emory.edu/~fliu40/)<sup>3</sup>, [Hamed Zamani](https://groups.cs.umass.edu/zamani/)<sup>1</sup>, [Xiaoyang Wang](https://xyang0.github.io/)<sup>2</sup>

<sup>1</sup>University of Massachusetts Amherst · <sup>2</sup>Zoom Video Communications · <sup>3</sup>Emory University · <sup>4</sup>University of North Carolina at Charlotte

<sub>\* Equal contribution. † Work completed during internships at Zoom Video Communications.</sub>

<sub>Contact: runzefan@cs.umass.edu, zihao.zhang@emory.edu, Xiaoyang.W@zoom.us</sub>

Coding agents are usually compared as whole systems, which hides what each part of the harness contributes. We hold the execution loop of a lightweight coding harness fixed and ablate three components (context management, planning, and the action space) across 176 matched settings: for each of four models on two benchmarks (SWE-Bench Verified and Terminal-Bench 2.1), five context-management strategies under four context-window budgets, plus one planning ablation and one action-space ablation.

## Findings

1. **Context management matters most when the context window is tight.** Most of its benefit comes from preventing context-overflow failures, and the benefit fades as the window grows.
2. **Staging rule-based elision before LLM summarization is the most efficient strategy.** Making elided content recoverable adds machinery that models rarely use and yields no accuracy gain.
3. **Planning shifts from an accuracy scaffold for weaker models to a cost saver for stronger ones.**
4. **Predefined tools help models with weaker bash proficiency, while bash-capable models work well with a bash-only interface at much lower cost,** especially on command-line-centric tasks.

The [project page](https://rzfan525.github.io/coding-harness-design/) walks through the evidence and lets you explore all 176 settings.

## Project page

The page in [`docs/`](docs/) is plain HTML, CSS, and JavaScript with no build step. GitHub Pages serves it from the `main` branch, `/docs` folder.

```bash
python3 -m http.server --directory docs 8000   # preview at http://localhost:8000
```

Two scripts regenerate everything on the page that is derived from the paper sources:

```bash
# Results explorer data, the downloadable CSV, and the static result tables in index.html,
# all parsed from the paper's LaTeX tables
python3 tools/build_data.py /path/to/paper/tables

# Figures: PDF to SVG or lossless WebP (needs poppler, ImageMagick, cwebp)
tools/build_figures.sh /path/to/paper/figures
```

The narrative text and the remaining small tables in `index.html` are written by hand. The link-preview image, `docs/assets/img/og.png`, is a 1200 × 630 screenshot of [`tools/og.html`](tools/og.html), taken with the repository served over HTTP so that the web fonts load. The affiliation logos in `docs/assets/img/logos/` are the ones on the paper's title page, downscaled.

The numbers on the page follow the latest revision of the paper. Where they differ from arXiv v1, the page says so in a version note under the results table.

## Citation

```bibtex
@article{fan2026harness,
  title         = {An Empirical Study of Harness Design for Coding Agents},
  author        = {Fan, Run-Ze and Zhang, Zihao and Ma, Simin and
                   Hu, Yebowen and Wang, Shouju and Song, Kaiqiang and
                   Liu, Fei and Zamani, Hamed and Wang, Xiaoyang},
  journal       = {arXiv preprint arXiv:2609.20804},
  year          = {2026},
  eprint        = {2609.20804},
  archivePrefix = {arXiv},
  primaryClass  = {cs.AI},
  url           = {https://arxiv.org/abs/2609.20804}
}
```

## License

Code in this repository is released under the [Apache License 2.0](LICENSE). The fonts bundled with the project page (Roboto, JetBrains Mono) are licensed under the SIL Open Font License 1.1; see [`docs/assets/fonts/LICENSES.txt`](docs/assets/fonts/LICENSES.txt). The affiliation logos are trademarks of their respective institutions, appear only to identify the authors' affiliations, and are not covered by the Apache license.
