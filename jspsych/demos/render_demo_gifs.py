"""Render disc-arena demo trial GIFs from simulated trajectories.

Reads ``demo-trials.json`` (produced by ``simulate-demo-trials.mjs``, which
runs the production JS physics) and writes one GIF per trial type to
``gifs/``, plus a companion ``gifs/captions.txt`` with provenance and the
result numbers.

Each GIF animates the displayed (PV) trajectory of both balls inside the
arena rim, overlays the physics-aligned (PA, egress=0) reference path as a
dashed ghost, and marks both exit endpoints on the rim. The moving-ball
trail switches to dotted at occlusion onset (the epoch hidden from the
participant).

Usage
-----
    python jspsych/demos/render_demo_gifs.py
"""

from __future__ import annotations

import json
from pathlib import Path

import matplotlib.pyplot as plt
import numpy as np
from matplotlib.animation import FuncAnimation, PillowWriter

HERE = Path(__file__).resolve().parent
DATA_PATH = HERE / "demo-trials.json"
OUT_DIR = HERE / "gifs"

# Colorblind-safe (Okabe-Ito) endpoint colours on the black task background.
C_MOVING = "#4488ff"  # matches CONFIG.DISC.moving_ball_color
C_CENTER = "#dddddd"
C_DISTRACTOR = "#888888"  # matches CONFIG.MULTI_OBJECT.distractor_color
C_PA = "#009E73"  # bluish green — physics-aligned endpoint
C_PV = "#D55E00"  # vermillion — displayed / physics-violating endpoint
C_RIM_WAIT = "#cc0000"
C_RIM_GO = "#00cc00"

FRAME_STRIDE = 2  # sim runs at 60 fps; render every 2nd frame at 30 fps
GO_CUE_LAG_FRAMES = 15  # rim flips red->green shortly after the true exit

TITLES = {
    "collision_near_headon": "Near-head-on collision",
    "collision_glancing_up": "Glancing collision (+α)",
    "collision_glancing_dn": "Glancing collision (−α)",
    "false_egress_plus25": "False egress (+25°)",
    "false_egress_minus25": "False egress (−25°)",
    "miss_excluded": "Miss (excluded by collision_only)",
}


def norm_xy(frames: list[dict], mkey: str, ckey: str) -> np.ndarray:
    """Return an (n, 2) array of norm-centred coords from engine coords."""
    return np.array([[f[mkey] - 0.5, f[ckey] - 0.5] for f in frames])


def render_trial(trial: dict, meta: dict) -> Path:
    """Render one trial type to a GIF; return the output path."""
    r_arena = meta["arena_radius"]
    ball_r = meta["ball_diameter"] / 2
    occl = meta["occlusion_frame"]

    pv = norm_xy(trial["pv"]["frames"], "mx", "my")
    pv_c = norm_xy(trial["pv"]["frames"], "cx", "cy")
    # PA reference is the STRUCK CENTER BALL's path in the egress-0 run —
    # the trial endpoint is its rim exit (Michotte launching semantics).
    pa = norm_xy(trial["pa"]["frames"], "cx", "cy")

    coll_f = trial["pv"]["collision_frame"]
    exit_f = trial["pv"]["exit_frame"]
    pa_ang = trial["pa_exit_angle"]
    pv_ang = trial["pv_exit_angle"]

    fig, ax = plt.subplots(figsize=(5.4, 5.4), constrained_layout=True)
    fig.patch.set_facecolor("black")
    ax.set_facecolor("black")
    ax.set_aspect("equal")
    lim = r_arena * 1.28
    ax.set_xlim(-lim, lim)
    ax.set_ylim(-lim, lim)
    ax.set_xlabel("x (height units)", color="white")
    ax.set_ylabel("y (height units)", color="white")
    ax.tick_params(colors="white")
    for spine in ax.spines.values():
        spine.set_color("0.4")

    alpha_deg = trial["alpha_deg"]
    egress_deg = trial["egress_deg"]
    ax.set_title(
        f"{TITLES[trial['name']]} — α = {alpha_deg}°, egress = {egress_deg}°",
        color="white",
        loc="left",
    )

    # Static: arena rim (red until the go-cue frame; swapped during animation)
    theta = np.linspace(0, 2 * np.pi, 256)
    (rim_line,) = ax.plot(
        r_arena * np.cos(theta), r_arena * np.sin(theta),
        color=C_RIM_WAIT, lw=2, label="arena rim (red→green go-cue)",
    )

    # Static: PA reference path (dashed ghost) + endpoints on the rim.
    ax.plot(pa[:, 0], pa[:, 1], ls="--", lw=1.2, color=C_PA, alpha=0.8,
            label="struck-ball physics-aligned path (egress 0)")
    if pa_ang is not None:
        pa_pt = (r_arena * np.cos(pa_ang), r_arena * np.sin(pa_ang))
        ax.plot(*pa_pt, marker="o", ms=13, mfc="none", mec=C_PA, mew=2.5, ls="none",
                label="PA endpoint (physics-aligned)")
        ax.annotate(f"{np.degrees(pa_ang):.1f}°", xy=pa_pt,
                    xytext=(pa_pt[0] * 1.14, pa_pt[1] * 1.14),
                    color=C_PA, fontsize=9, ha="center", va="center")
    if pv_ang is not None:
        pv_pt = (r_arena * np.cos(pv_ang), r_arena * np.sin(pv_ang))
        ax.plot(*pv_pt, marker="X", ms=12, color=C_PV, ls="none",
                label="PV endpoint (displayed)")
        offset = 1.14 if pa_ang is None or abs(pv_ang - pa_ang) > 0.12 else 1.24
        ax.annotate(f"{np.degrees(pv_ang):.1f}°", xy=pv_pt,
                    xytext=(pv_pt[0] * offset, pv_pt[1] * offset),
                    color=C_PV, fontsize=9, ha="center", va="center")

    # Static: collision point marker (data-anchored).
    if coll_f is not None:
        ax.plot(pv[coll_f, 0], pv[coll_f, 1], marker="*", ms=11, color="gold",
                ls="none", label="collision")

    # Animated artists: trails (visible / occluded epochs) + balls.
    (trail_vis,) = ax.plot([], [], color=C_MOVING, lw=1.5,
                           label="moving ball (visible epoch)")
    (trail_occ,) = ax.plot([], [], color=C_MOVING, lw=1.2, ls=":", alpha=0.6,
                           label="moving ball (occluded epoch)")
    (trail_cen,) = ax.plot([], [], color=C_CENTER, lw=1.0, alpha=0.6)
    moving_dot = plt.Circle((pv[0, 0], pv[0, 1]), ball_r, color=C_MOVING)
    center_dot = plt.Circle((pv_c[0, 0], pv_c[0, 1]), ball_r, color=C_CENTER)
    ax.add_patch(moving_dot)
    ax.add_patch(center_dot)

    # Distractors: grey passthrough balls (frames carry engine coords in "d").
    dist_frames = [f.get("d", []) for f in trial["pv"]["frames"]]
    n_dist = len(dist_frames[0]) if dist_frames and dist_frames[0] else 0
    dist_dots = []
    for k in range(n_dist):
        x0, y0 = dist_frames[0][k]
        dot = plt.Circle((x0 - 0.5, y0 - 0.5), ball_r, color=C_DISTRACTOR,
                         zorder=1.5,
                         label="distractor (task-irrelevant)" if k == 0 else None)
        ax.add_patch(dot)
        dist_dots.append(dot)

    leg = ax.legend(loc="upper right", fontsize=7, frameon=True, facecolor="black",
                    edgecolor="0.4", labelcolor="white")
    leg.set_zorder(10)

    go_frame = (exit_f + GO_CUE_LAG_FRAMES) if exit_f is not None else None
    frame_idx = list(range(0, len(pv), FRAME_STRIDE))

    def update(i: int) -> tuple:
        vis_end = min(i, occl)
        trail_vis.set_data(pv[: vis_end + 1, 0], pv[: vis_end + 1, 1])
        if i > occl:
            trail_occ.set_data(pv[occl : i + 1, 0], pv[occl : i + 1, 1])
        trail_cen.set_data(pv_c[: i + 1, 0], pv_c[: i + 1, 1])
        moving_dot.center = (pv[i, 0], pv[i, 1])
        center_dot.center = (pv_c[i, 0], pv_c[i, 1])
        # Distractors stay visible like the task-ball dots — the GIF is an
        # experimenter's view (in the task they occlude with the balls).
        for k, dot in enumerate(dist_dots):
            dx, dy = dist_frames[i][k]
            dot.center = (dx - 0.5, dy - 0.5)
        rim_line.set_color(C_RIM_GO if (go_frame is not None and i >= go_frame) else C_RIM_WAIT)
        return trail_vis, trail_occ, trail_cen, moving_dot, center_dot, rim_line, *dist_dots

    anim = FuncAnimation(fig, update, frames=frame_idx, blit=False)
    out_path = OUT_DIR / f"{trial['name']}.gif"
    anim.save(out_path, writer=PillowWriter(fps=30), dpi=100)
    plt.close(fig)
    return out_path


def main() -> None:
    """Render every trial type and write the companion caption file."""
    data = json.loads(DATA_PATH.read_text())
    meta = data["meta"]
    OUT_DIR.mkdir(exist_ok=True)

    captions: list[str] = [
        "Disc-arena demo trial GIFs — provenance and results",
        f"Simulated by {meta['generated_by']}",
        f"Arena radius {meta['arena_radius']} height units; both balls diameter "
        f"{meta['ball_diameter']} (equal size, k = 1); speed {meta['ball_speed']}/frame.",
        f"Spawn at {meta['spawn_angle_deg']} deg for every type (endpoints comparable). "
        f"Collision threshold |alpha| <= {meta['alpha_threshold_deg']:.1f} deg.",
        f"Occlusion onset at frame {meta['occlusion_frame']} (trail turns dotted — "
        "hidden from the participant). Rim flips red->green shortly after the true "
        "exit, mimicking the go-cue.",
        "Endpoints are the STRUCK CENTER BALL's rim exits (Michotte launching: the "
        "launcher knocks it to the rim; participants predict ITS exit). PA endpoint: "
        "exit of the egress-0 (un-manipulated) run. PV endpoint: exit of the displayed "
        "run (egress rotates the struck ball's launch direction). They coincide unless "
        "egress != 0. Miss trials have no struck-ball exit and are excluded by "
        "collision_only; glancing hits that leave the struck ball too slow to exit "
        "within CONFIG.DISC.max_exit_frames are resampled at generation.",
        "",
    ]
    for trial in data["trials"]:
        path = render_trial(trial, meta)
        pa = trial["pa_exit_angle"]
        pv = trial["pv_exit_angle"]
        pa_s = "none (no exit)" if pa is None else f"{np.degrees(pa):.1f} deg"
        pv_s = "none (no exit)" if pv is None else f"{np.degrees(pv):.1f} deg"
        coll = trial["pv"]["collision_frame"]
        captions.append(
            f"{path.name}: alpha={trial['alpha_deg']} deg, egress={trial['egress_deg']} deg, "
            f"collision frame={coll if coll is not None else 'none'}, "
            f"PA exit={pa_s}, PV exit={pv_s}"
        )
        print(f"wrote {path}")

    (OUT_DIR / "captions.txt").write_text("\n".join(captions))
    print(f"wrote {OUT_DIR / 'captions.txt'}")


if __name__ == "__main__":
    main()
