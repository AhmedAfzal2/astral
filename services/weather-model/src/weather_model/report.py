"""Human-readable report (Markdown + charts) from the metrics dictionary.

Charts need matplotlib (`pip install -e .[report]`); without it only report.md is written.
Colours: fixed categorical order (blue, orange, aqua) validated for colour-blind readers,
grey for the climatology reference. Every chart also has a legend, never colour alone.
"""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Any

log = logging.getLogger(__name__)

BLUE, ORANGE, AQUA, GREY = "#257de0", "#f47230", "#00b894", "#8c8c8c"
TEXT, TEXT_2, GRID = "#191919", "#666666", "#e6e6e6"

NICE = {
    "climatology": "Climatology (usual rate)",
    "model_vote": "Vote of weather models",
    "logistic": "Logistic regression",
    "lightgbm": "LightGBM (calibrated)",
    "lightgbm_uncalibrated": "LightGBM (before calibration)",
    "lightgbm_window": "LightGBM window model",
    "naive_product_of_hours": "Hours multiplied together",
}


def nice(name: str) -> str:
    if name.startswith("raw_"):
        return f"{name[4:]} as-is"
    return NICE.get(name, name)


def _fmt(x: Any, digits: int = 3) -> str:
    return "–" if x is None or x != x else f"{x:.{digits}f}"  # x != x is NaN


def write_markdown(metrics: dict[str, Any], card: dict[str, Any], path: Path) -> Path:
    h = metrics["hourly"]["overall"]
    lines = [
        f"# Cloud model {card['version']}",
        "",
        f"Created {card['created_at']}. Test period: {card['split']['test']['start']} to "
        f"{card['split']['test']['end']} ({card['split']['test']['rows']:,} dark hours), "
        "never seen during training.",
        "",
        "Brier skill: 0 = no better than the usual rate for that site and month, "
        "1 = perfect, below 0 = worse. AUC: 0.5 = guessing, 1 = perfect ranking.",
        "",
        "## Sky class per hour (clear / thin high cloud / blocked)",
        "",
        "| Forecast | Brier | Skill | AUC clear | AUC usable | Accuracy |",
        "|---|---|---|---|---|---|",
    ]
    for name, s in sorted(h.items(), key=lambda kv: kv[1]["brier"]):
        lines.append(f"| {nice(name)} | {_fmt(s['brier'])} | {_fmt(s['brier_skill'])} | "
                     f"{_fmt(s['auc_clear'])} | {_fmt(s['auc_usable'])} | "
                     f"{_fmt(s['accuracy'])} |")

    lines += ["", "### By region (Brier skill)", "", *_slice_table(metrics["hourly"], "region")]
    lines += ["", "### By season (Brier skill)", "", *_slice_table(metrics["hourly"], "season")]

    w = metrics["window"]["overall"]
    lines += [
        "", f"## Usable {card['labels']['window_hours']}-hour window", "",
        "| Forecast | Brier | Skill | AUC | Mean predicted | Observed |",
        "|---|---|---|---|---|---|",
    ]
    for name, s in w.items():
        lines.append(f"| {nice(name)} | {_fmt(s['brier'])} | {_fmt(s['brier_skill'])} | "
                     f"{_fmt(s['auc'])} | {_fmt(s['mean_predicted'])} | "
                     f"{_fmt(s['observed_rate'])} |")

    ab = metrics.get("ablation_without_ecmwf")
    if ab and "scores" in ab:
        s = ab["scores"]["lightgbm_without_ecmwf"]
        lines += ["", "## Without ECMWF inputs", "",
                  f"Dropped: {', '.join(ab['dropped_models'])}. Skill {_fmt(s['brier_skill'])} "
                  f"vs {_fmt(h['lightgbm']['brier_skill'])} with all models. {ab['note']}"]

    loro = metrics.get("leave_one_region_out")
    if loro:
        lines += ["", "## Leave one region out (trained without that region)", "",
                  "| Region | Vote of models | LightGBM |", "|---|---|---|"]
        for region, s in loro.items():
            lines.append(f"| {region} | {_fmt(s['model_vote']['brier_skill'])} | "
                         f"{_fmt(s['lightgbm_trained_without_region']['brier_skill'])} |")

    lines += ["", "## Inputs that matter most (mean |SHAP|)", ""]
    lines += [f"{i + 1}. `{t['feature']}` ({_fmt(t['mean_abs_shap'])})"
              for i, t in enumerate(metrics["top_inputs"][:10])]
    lines += ["", "## Known limitations", "", *[f"- {x}" for x in card["limitations"]], ""]
    path.write_text("\n".join(lines), encoding="utf-8")
    return path


def _slice_table(scores: dict[str, Any], slice_name: str) -> list[str]:
    block = scores.get(f"by_{slice_name}", {})
    if not block:
        return ["(not enough rows)"]
    names = [n for n in next(iter(block.values())) if n != "climatology"]
    out = ["| " + slice_name.title() + " | rows | " + " | ".join(nice(n) for n in names) + " |",
           "|---|---|" + "---|" * len(names)]
    for value, s in block.items():
        n = s["climatology"]["n"]
        out.append(f"| {value} | {n:,} | " +
                   " | ".join(_fmt(s[m]["brier_skill"]) for m in names) + " |")
    return out


def write_figures(metrics: dict[str, Any], directory: Path) -> list[Path]:
    try:
        import matplotlib

        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
    except ImportError:
        log.warning("matplotlib not installed: skipping charts (pip install -e .[report])")
        return []

    plt.rcParams.update({
        "font.size": 11, "axes.edgecolor": GRID, "axes.labelcolor": TEXT_2,
        "xtick.color": TEXT_2, "ytick.color": TEXT_2, "axes.titlecolor": TEXT,
        "axes.spines.top": False, "axes.spines.right": False, "legend.frameon": False,
    })
    directory.mkdir(parents=True, exist_ok=True)
    paths = [_skill_by_region(plt, metrics, directory / "skill_by_region.png")]
    paths.append(_reliability(
        plt, metrics["reliability"]["usable"], directory / "reliability_usable.png",
        "Is the predicted chance of a usable sky honest?", "Predicted P(usable)",
        ["lightgbm", "lightgbm_uncalibrated"] + [k for k in metrics["reliability"]["usable"]
                                                if k.startswith("raw_")],
    ))
    paths.append(_reliability(
        plt, metrics["window"]["reliability"], directory / "reliability_window.png",
        "Usable window: own model vs multiplying hours", "Predicted P(usable window)",
        ["lightgbm_window", "naive_product_of_hours"],
    ))
    return paths


def _skill_by_region(plt, metrics: dict[str, Any], path: Path) -> Path:
    import numpy as np

    by_region = metrics["hourly"].get("by_region", {})
    best = metrics.get("best_raw_model_on_validation")
    series = [(f"raw_{best}", ORANGE)] if best else []
    series += [("logistic", AQUA), ("lightgbm", BLUE)]
    regions = list(by_region) or ["overall"]
    source = by_region or {"overall": metrics["hourly"]["overall"]}

    fig, ax = plt.subplots(figsize=(8, 0.55 * len(regions) * len(series) / 2 + 1.8), dpi=200)
    height = 0.8 / len(series)
    y = np.arange(len(regions))
    for i, (name, colour) in enumerate(series):
        vals = [source[r][name]["brier_skill"] for r in regions]
        ax.barh(y + (i - (len(series) - 1) / 2) * height, vals, height * 0.9,
                color=colour, label=nice(name))
    ax.axvline(0, color=GREY, linewidth=1)
    ax.set_yticks(y, regions)
    ax.invert_yaxis()
    ax.set_xlabel("Brier skill vs climatology (0 = no better than the usual rate)")
    ax.set_title("Cloud forecast skill on the unseen test period, by region", loc="left")
    ax.grid(axis="x", color=GRID, linewidth=0.8)
    ax.set_axisbelow(True)
    ax.legend(loc="upper center", bbox_to_anchor=(0.5, -0.16), ncol=len(series))
    fig.tight_layout()
    fig.savefig(path)
    plt.close(fig)
    return path


MIN_BIN_ROWS = 30  # bins with fewer hours are too noisy to plot


def _reliability(plt, curves: dict[str, Any], path: Path, title: str, xlabel: str,
                 names: list[str]) -> Path:
    colours = [BLUE, ORANGE, AQUA]
    fig, ax = plt.subplots(figsize=(5.5, 5.2), dpi=200)
    ax.plot([0, 1], [0, 1], color=GREY, linestyle="--", linewidth=1, label="Perfectly honest")
    for name, colour in zip([n for n in names if n in curves][:3], colours, strict=False):
        pts = [p for p in curves[name] if p["n"] >= MIN_BIN_ROWS]
        ax.plot([p["mean_predicted"] for p in pts], [p["observed_rate"] for p in pts],
                color=colour, linewidth=2, marker="o", markersize=5, label=nice(name))
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)
    ax.set_xlabel(xlabel)
    ax.set_ylabel("How often it really happened")
    ax.set_title(title, loc="left", fontsize=11)
    ax.grid(color=GRID, linewidth=0.8)
    ax.set_axisbelow(True)
    ax.legend(loc="upper left", fontsize=9)
    fig.text(0.01, 0.01, f"Bins with fewer than {MIN_BIN_ROWS} hours are not drawn.",
             fontsize=8, color=TEXT_2)
    fig.tight_layout(rect=(0, 0.03, 1, 1))
    fig.savefig(path)
    plt.close(fig)
    return path
