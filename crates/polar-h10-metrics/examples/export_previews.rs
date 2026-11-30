//! Offline website traces from synthetic inputs and the production metric engine.
use std::{collections::BTreeMap, env, fs};

use polar_h10_core::AccSample;
use polar_h10_metrics::{
    METRIC_CATALOG, MetricEngine, MetricSample, MetricSelection, TimedAccBatch,
};
use serde::Serialize;

#[derive(Serialize)]
struct Trace {
    seconds: f64,
    samples: Vec<(f64, f32)>,
}

type Traces = BTreeMap<&'static str, Trace>;

fn record(traces: &mut Traces, id: &'static str, time: f64, value: f32) {
    let (start, end, step) = match id {
        "raw_ecg" => (300.0, 306.0, 0.0),
        "raw_acc_x" | "raw_acc_y" | "raw_acc_z" | "acc_magnitude" => (300.0, 320.0, 0.049),
        "heart_rate" | "rr_interval" => (300.0, 324.0, 0.0),
        "adr_pca_calibration"
        | "adr_pca_valid"
        | "adr_axis_difference_valid"
        | "adr_moving_average_valid" => (0.0, 24.0, 0.049),
        "adr_axis_difference_event" | "adr_axis_difference_rate" => (270.0, 350.0, 0.0),
        "adr_dynamics_quality" => (55.0, 350.0, 0.0),
        _ if id.starts_with("adr_interval_")
            || id.starts_with("adr_amplitude_")
            || id == "adr_pca_rate" =>
        {
            (200.0, 350.0, 0.0)
        }
        _ if id.starts_with("adr_") => (300.0, 320.0, 0.049),
        _ if id.starts_with("ecg_") => (300.0, 324.0, 0.049),
        _ => (210.0, 350.0, 0.0),
    };
    if !value.is_finite() || !(start..=end).contains(&time) {
        return;
    }
    let trace = traces.entry(id).or_insert_with(|| Trace {
        seconds: end - start,
        samples: Vec::new(),
    });
    // This outlet repeats a rolling count every batch. The step chart
    // only needs the timestamps at which that count changes.
    if id == "adr_axis_difference_rate"
        && trace
            .samples
            .last()
            .is_some_and(|(_, previous)| *previous == value)
    {
        return;
    }
    let relative = time - start;
    if trace
        .samples
        .last()
        .is_none_or(|(previous, _)| relative - previous >= step)
    {
        trace
            .samples
            .push(((relative * 1_000.0).round() / 1_000.0, value));
    }
}

fn record_metrics(traces: &mut Traces, time: f64, samples: Vec<MetricSample>) {
    for sample in samples {
        record(traces, sample.id, time, sample.value);
    }
}

fn acceleration(time: f64) -> AccSample {
    let phase = time * 1.38 + 0.83 * (time * 0.106).sin() + 0.31 * (time * 0.33).sin();
    let breath = phase.sin() * (0.72 + 0.16 * (time * 0.07).sin() + 0.1 * (time * 0.21).sin());
    AccSample {
        x_mg: (24.0 * breath + 2.5 * (time * 0.72).sin()).round() as i16,
        y_mg: (17.0 * breath + 1.5 * (time * 0.53).cos()).round() as i16,
        z_mg: (1_000.0 + 44.0 * breath + 2.0 * (time * 0.8).cos()).round() as i16,
    }
}

fn main() {
    let arguments: Vec<_> = env::args().skip(1).collect();
    assert!(
        !arguments.is_empty(),
        "usage: export_previews <output.js> [--check]"
    );
    let ecg: Vec<_> =
        include_bytes!("../../../apps/polar-stream-mini/resources/mock-ecg-60m.i16le")
            .chunks_exact(2)
            .map(|chunk| i32::from(i16::from_le_bytes([chunk[0], chunk[1]])))
            .collect();
    let mut traces = Traces::new();
    let mut engine = MetricEngine::with_selection(MetricSelection::from_ids(
        METRIC_CATALOG.iter().map(|metric| metric.id),
    ));
    let mut next_beat = 0.0;
    for tick in 0..35_001_u64 {
        let time = tick as f64 / 100.0;
        let first_ecg = (tick * 13 / 10) as usize;
        let end_ecg = ((tick + 1) * 13 / 10) as usize;
        let voltage = &ecg[first_ecg..end_ecg];
        for (index, &value) in voltage.iter().enumerate() {
            record(
                &mut traces,
                "raw_ecg",
                (first_ecg + index) as f64 / 130.0,
                value as f32,
            );
        }
        record_metrics(&mut traces, time, engine.process_ecg(voltage));

        let acceleration = [acceleration(time - 0.005), acceleration(time)];
        let newest = acceleration[1];
        record(&mut traces, "raw_acc_x", time, f32::from(newest.x_mg));
        record(&mut traces, "raw_acc_y", time, f32::from(newest.y_mg));
        record(&mut traces, "raw_acc_z", time, f32::from(newest.z_mg));
        record_metrics(
            &mut traces,
            time,
            engine.process_accelerometer_timed(
                &acceleration,
                TimedAccBatch {
                    newest_sensor_timestamp_ns: 1_000_000_000 + tick * 10_000_000,
                    sample_period_ns: 5_000_000,
                    clock_revision: 1,
                    clock_reset: false,
                    gap_before: false,
                },
            ),
        );

        if time >= next_beat {
            // Independent synthetic heart-service stream with vagal-like oscillation
            // and changing variability. The ECG clip has its own simulated beat clock.
            let rr = 830.0
                + (38.0 + 25.0 * (time * 0.035).sin()) * (time * 0.64).sin()
                + 20.0 * (time * 1.83).sin()
                + 25.0 * (time * 0.055).sin();
            record_metrics(
                &mut traces,
                time,
                engine.process_heart_rate((60_000.0 / rr).round() as u16, &[rr as f32]),
            );
            next_beat += rr / 1_000.0;
        }
    }

    for metric in METRIC_CATALOG.iter().filter(|metric| {
        !matches!(metric.id, "raw_acc" | "raw_force")
            && !matches!(metric.category, "Pedometer" | "Vernier")
    }) {
        assert!(
            traces
                .get(metric.id)
                .is_some_and(|trace| !trace.samples.is_empty()),
            "simulation produced no samples for {}",
            metric.id
        );
    }
    // These examples describe the stream envelope. They are independent of the
    // physiology replay and show codes from the actual outlet schema.
    traces.insert(
        "signal_status",
        Trace {
            seconds: 12.0,
            samples: vec![(3.0, 1.0), (7.0, 2.0)],
        },
    );
    traces.insert(
        "all_in_one",
        Trace {
            seconds: 8.0,
            samples: vec![
                (0.2, 1.0),
                (0.45, 2.0),
                (0.65, 10.0),
                (1.15, 3.0),
                (1.4, 1.0),
                (1.65, 2.0),
                (1.85, 10.0),
                (2.35, 20.0),
                (4.3, 21.0),
                (4.6, 1.0),
                (4.85, 2.0),
                (5.1, 10.0),
                (5.7, 3.0),
                (6.2, 1.0),
                (6.5, 2.0),
                (6.8, 10.0),
            ],
        },
    );
    let rendered = format!(
        "// Generated by the polar-h10-metrics export_previews example.\nexport default {};\n",
        serde_json::to_string(&traces).expect("serialize synthetic traces")
    );
    if arguments
        .get(1)
        .is_some_and(|argument| argument == "--check")
    {
        assert_eq!(
            fs::read_to_string(&arguments[0]).expect("read preview fixture"),
            rendered
        );
    } else {
        fs::write(&arguments[0], rendered).expect("write preview fixture");
    }
}
