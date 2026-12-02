"""Rebuild the guide's loops from the two Polar streams of a cleared ResPyra excerpt."""

import argparse
import json
from pathlib import Path
import subprocess

import neurokit2 as nk
import numpy as np


WARMUP_SECONDS = 360
MAX_CLIP_SECONDS = 60


def load_packets(path, columns, rate, size, dtype):
    with path.open(encoding="utf-8-sig") as source:
        expected = ["lsl_timestamp_s", *columns]
        if source.readline().strip().split(",") != expected:
            raise ValueError(f"{path.name}: expected {expected}")
        table = np.loadtxt(source, delimiter=",", ndmin=2)
    if not len(table) or not np.isfinite(table).all():
        raise ValueError(f"{path.name}: missing or non-finite samples")

    time, values = table[:, 0], table[:, 1:]
    limits = np.iinfo(dtype)
    if np.any(values != np.trunc(values)) or np.any((values < limits.min) | (values > limits.max)):
        raise ValueError(f"{path.name}: sample values must fit {dtype.__name__} exactly")

    # The first ECG packet can be partial. Keep complete packets in acquisition
    # order, even when arrival-based XDF timestamps overlap at their boundary.
    prefix = len(time) % size
    times = time[prefix:].reshape(-1, size)
    ends = times[:, -1]
    if not len(ends) or not np.allclose(np.diff(times, axis=1), 1 / rate, rtol=0, atol=1e-6):
        raise ValueError(f"{path.name}: unexpected sample timing inside packets")
    if np.any(np.diff(ends) <= 0):
        raise ValueError(f"{path.name}: packet endpoints are out of order")
    return ends, values[prefix:].astype(dtype).reshape(-1, size, len(columns))


def excerpt(ends, packets, start, rate):
    first, last = ends.searchsorted([start - WARMUP_SECONDS, start + MAX_CLIP_SECONDS])
    if first < 1 or last == len(ends):
        raise ValueError("Recording must cover the warm-up and the full preview")
    if np.any(np.diff(ends[first - 1:last + 1]) > 1.5 * packets.shape[1] / rate):
        raise ValueError("Choose a preview with uninterrupted Polar packet coverage")
    # Retain relative packet endpoints only. Rust interpolates the sample clock
    # inside each packet, preserving every original value and the packet order.
    offsets = ends[first - 1:last + 1] - start
    return offsets[0], list(zip(offsets[1:].tolist(), packets[first:last + 1].tolist()))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--acc", type=Path, required=True, help="ResPyra Polar Acceleration CSV")
    parser.add_argument("--ecg", type=Path, required=True, help="ResPyra Polar ECG CSV")
    parser.add_argument("--start", type=float, required=True, help="Clip start in seconds after the first complete ECG packet")
    parser.add_argument("--output", type=Path, default=Path("docs/output-previews.js"))
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()

    acc_ends, acc = load_packets(args.acc, ["AccX", "AccY", "AccZ"], 100, 36, np.int16)
    ecg_ends, ecg = load_packets(args.ecg, ["ECG"], 130, 73, np.int32)
    if np.any((ecg < -(2 ** 23)) | (ecg >= 2 ** 23)):
        raise ValueError("Polar ECG samples must fit the signed 24-bit sensor format")
    start = ecg_ends[0] + args.start
    acc_previous, acc_packets = excerpt(acc_ends, acc, start, 100)
    ecg_previous, ecg_packets = excerpt(ecg_ends, ecg[:, :, 0], start, 130)
    voltage = np.concatenate([packet for _, packet in ecg_packets])
    cleaned = nk.ecg_clean(voltage, sampling_rate=130, method="neurokit")
    _, beats = nk.ecg_peaks(cleaned, sampling_rate=130, method="neurokit", correct_artifacts=False)
    replay = {
        "acc_previous": acc_previous,
        "acc": acc_packets,
        "ecg_previous": ecg_previous,
        "ecg": ecg_packets,
        "r_peaks": beats["ECG_R_Peaks"].tolist(),
    }

    command = [
        "cargo", "run", "--release", "--locked", "-p", "polar-h10-metrics",
        "--example", "export_previews", "--", str(args.output),
    ]
    if args.check:
        command.append("--check")
    subprocess.run(command, input=json.dumps(replay), text=True, check=True)


if __name__ == "__main__":
    main()
