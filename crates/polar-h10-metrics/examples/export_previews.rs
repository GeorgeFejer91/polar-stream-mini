//! Offline website traces from a recorded Polar H10 excerpt and the production metric engine.
use std::{
    collections::BTreeMap,
    env, fs,
    io::{self, Read},
};

use polar_h10_core::AccSample;
use polar_h10_metrics::{
    METRIC_CATALOG, MetricDefinition, MetricEngine, MetricSample, MetricSelection, TimedAccBatch,
};
use serde::{Deserialize, Serialize};

const ACC_PERIOD_NS: u64 = 10_000_000;
const ECG_RATE_HZ: f32 = 130.0;

#[derive(Deserialize)]
struct Recording {
    acc_previous: f64,
    acc: Vec<(f64, Vec<[i16; 3]>)>,
    ecg_previous: f64,
    ecg: Vec<(f64, Vec<i32>)>,
    r_peaks: Vec<usize>,
}

#[derive(Serialize)]
struct Trace {
    seconds: f64,
    samples: Vec<(f64, f32)>,
}

type Traces = BTreeMap<&'static str, Trace>;

fn record(traces: &mut Traces, id: &'static str, time: f64, value: f32) {
    let seconds = match id {
        "raw_ecg" | "all_in_one" => 6.0,
        "raw_acc_x" | "raw_acc_y" | "raw_acc_z" | "heart_rate" | "rr_interval" => 24.0,
        _ if id.starts_with("adr_") || id.starts_with("ecg_") => 24.0,
        _ => 60.0,
    };
    if value.is_finite() && (0.0..seconds).contains(&time) {
        traces
            .entry(id)
            .or_insert_with(|| Trace {
                seconds,
                samples: Vec::new(),
            })
            .samples
            .push(((time * 1_000_000.0).round() / 1_000_000.0, value));
    }
}

fn record_metrics(traces: &mut Traces, time: f64, samples: Vec<MetricSample>) {
    if samples
        .iter()
        .any(|sample| !matches!(sample.id, "heart_rate" | "rr_interval"))
    {
        record(traces, "all_in_one", time, 10.0);
    }
    for sample in samples {
        record(traces, sample.id, time, sample.value);
    }
}

fn sample_time(previous_end: f64, end: f64, index: usize, count: usize) -> f64 {
    previous_end + (end - previous_end) * (index + 1) as f64 / count as f64
}

fn replay(input: Recording) -> Traces {
    let mut traces = Traces::new();
    let mut engine = MetricEngine::with_selection(MetricSelection::from_ids(
        METRIC_CATALOG
            .iter()
            .filter(|metric| metric.is_polar_mini_output())
            .map(|metric| metric.id),
    ));

    let mut previous_end = input.ecg_previous;
    let mut previous_peak = None;
    let mut position = 0;
    let mut peaks = input.r_peaks.into_iter().peekable();
    for (end, voltage) in input.ecg {
        for (index, &value) in voltage.iter().enumerate() {
            let time = sample_time(previous_end, end, index, voltage.len());
            record(&mut traces, "raw_ecg", time, value as f32);
            if peaks.next_if_eq(&position).is_some() {
                if let Some(previous) = previous_peak.replace(position) {
                    let rr = (position - previous) as f32 * 1_000.0 / ECG_RATE_HZ;
                    if (250.0..=2_500.0).contains(&rr) {
                        record(&mut traces, "all_in_one", time, 3.0);
                        record_metrics(
                            &mut traces,
                            time,
                            engine.process_heart_rate((60_000.0 / rr).round() as u16, &[rr]),
                        );
                    }
                }
            }
            position += 1;
        }
        // The multiplexed preview shows one representative raw row per packet.
        record(&mut traces, "all_in_one", end, 1.0);
        record_metrics(&mut traces, end, engine.process_ecg(&voltage));
        previous_end = end;
    }
    assert!(
        peaks.next().is_none(),
        "R peaks must be sorted ECG sample indices"
    );

    previous_end = input.acc_previous;
    let mut sensor_time_ns = 0;
    for (end, axes) in input.acc {
        for (index, row) in axes.iter().enumerate() {
            let time = sample_time(previous_end, end, index, axes.len());
            for (id, value) in ["raw_acc_x", "raw_acc_y", "raw_acc_z"].into_iter().zip(row) {
                record(&mut traces, id, time, f32::from(*value));
            }
        }
        let acceleration: Vec<_> = axes
            .into_iter()
            .map(|[x_mg, y_mg, z_mg]| AccSample { x_mg, y_mg, z_mg })
            .collect();
        sensor_time_ns += acceleration.len() as u64 * ACC_PERIOD_NS;
        record(&mut traces, "all_in_one", end, 2.0);
        record_metrics(
            &mut traces,
            end,
            engine.process_accelerometer_timed(
                &acceleration,
                TimedAccBatch {
                    newest_sensor_timestamp_ns: sensor_time_ns,
                    sample_period_ns: ACC_PERIOD_NS,
                    clock_revision: 1,
                    clock_reset: false,
                    gap_before: false,
                },
            ),
        );
        previous_end = end;
    }

    traces.retain(|id, _| {
        *id == "all_in_one"
            || id.starts_with("raw_acc_")
            || MetricDefinition::for_id(id).is_some_and(|metric| metric.is_polar_mini_output())
    });
    traces
        .get_mut("all_in_one")
        .expect("multiplexed preview")
        .samples
        .sort_by(|a, b| a.0.total_cmp(&b.0));
    let metric_ids = METRIC_CATALOG
        .iter()
        .filter(|metric| metric.is_polar_mini_output() && metric.id != "raw_acc")
        .map(|metric| metric.id);
    for id in metric_ids.chain(["raw_acc_x", "raw_acc_y", "raw_acc_z"]) {
        assert!(
            traces
                .get(id)
                .is_some_and(|trace| !trace.samples.is_empty()),
            "recorded clip produced no samples for {id}"
        );
    }
    traces
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let args: Vec<_> = env::args().skip(1).collect();
    assert!(
        !args.is_empty(),
        "usage: export_previews <output.js> [--check] < recording.json"
    );
    let mut input = String::new();
    io::stdin().read_to_string(&mut input)?;
    let traces = replay(serde_json::from_str(&input)?);
    let rendered = format!(
        "// Generated by scripts/export_recorded_previews.py from an approved Polar H10 excerpt.\nexport default {};\n",
        serde_json::to_string(&traces)?
    );
    if args.get(1).is_some_and(|argument| argument == "--check") {
        assert!(
            fs::read_to_string(&args[0])? == rendered,
            "recorded preview asset differs from the expected output"
        );
    } else {
        fs::write(&args[0], rendered)?;
    }
    Ok(())
}
