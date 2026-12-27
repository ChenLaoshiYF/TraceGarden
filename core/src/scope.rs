//! Statistics of uniformly sampled oscilloscope data, in SI units.
//! No zero filling of disconnected probes. A gap invalidates timing estimates.
//! The period is the mean separation of successive rising mid-level crossings
//! validated by a 40/60% hysteresis band. High time uses linear interpolation.
use super::Input;

#[derive(Default)]
struct Accumulator {
    total: f64,
    correction: f64,
}

impl Accumulator {
    fn add(&mut self, x: f64) {
        let v = x - self.correction;
        let sum = self.total + v;
        self.correction = (sum - self.total) - v;
        self.total = sum;
    }
}

/// Output valid count, min, max, mean, total RMS, Vpp, positive edge count,
/// estimated frequency, and fraction of observed time above the mid-level.
/// Missing frequency and duty use -1, never a fabricated 0 Hz or 0%.
fn channel(values: &[f64], hz: f64) -> [f64; 9] {
    let mut valid = 0usize;
    let (mut lo, mut hi) = (f64::INFINITY, f64::NEG_INFINITY);
    let (mut sum, mut squares) = (Accumulator::default(), Accumulator::default());
    for &v in values {
        if v.is_finite() {
            lo = lo.min(v);
            hi = hi.max(v);
            valid += 1;
            sum.add(v);
            squares.add(v * v);
        }
    }
    let mut out = [0., 0., 0., 0., 0., 0., 0., -1., -1.];
    if valid == 0 {
        return out;
    }
    let span = hi - lo;
    out[..6].copy_from_slice(&[
        valid as f64,
        lo,
        hi,
        sum.total / valid as f64,
        (squares.total / valid as f64).sqrt(),
        span,
    ]);
    if valid < values.len() || span <= (lo.abs().max(hi.abs()) * 1e-12).max(1e-15) {
        return out;
    }
    let (low, middle, high) = (lo + 0.4 * span, lo + 0.5 * span, lo + 0.6 * span);
    let mut above = 0.;
    let mut armed = values[0] <= low;
    let mut pending = None;
    let (mut first, mut last, mut edges) = (0., 0., 0usize);
    for (j, pair) in values.windows(2).enumerate() {
        let (a, b) = (pair[0], pair[1]);
        match (a >= middle, b >= middle) {
            (true, true) => above += 1.,
            (true, false) => above += (a - middle) / (a - b),
            (false, true) => {
                let crossing = (middle - a) / (b - a);
                above += 1. - crossing;
                if armed {
                    pending = Some(j as f64 + crossing);
                }
            }
            _ => {}
        }
        if b <= low {
            armed = true;
            pending = None;
        } else if b >= high && armed {
            if let Some(edge) = pending.take() {
                if edges == 0 {
                    first = edge;
                }
                last = edge;
                edges += 1;
                armed = false;
            }
        }
    }
    out[6] = edges as f64;
    if edges >= 2 {
        out[7] = hz * (edges - 1) as f64 / (last - first);
    }
    out[8] = (above / (values.len() - 1) as f64).clamp(0., 1.);
    out
}

/// Task 14. Header [Hz, channel count, ticks] followed by tick-major
/// (is_valid, SI_value) pairs. Values for invalid slots must be zero.
pub(crate) fn measure(input: &mut Input) -> Option<Vec<f64>> {
    record(input, 4096)
}

pub(crate) fn wide(input: &mut Input) -> Option<Vec<f64>> {
    record(input, 32768)
}

fn record(input: &mut Input, limit: usize) -> Option<Vec<f64>> {
    let hz = input.number()?;
    let width = input.index(20)?;
    let count = input.index(limit)?;
    if !(1e-9..=1e12).contains(&hz) || width == 0 || count < 2 || input.0.len() != width * count * 2
    {
        return None;
    }
    let mut data = vec![Vec::with_capacity(count); width];
    for _ in 0..count {
        for series in &mut data {
            let valid = input.index(1)? == 1;
            let v = input.number()?;
            if !v.is_finite() || v.abs() > 1e100 || (!valid && v != 0.) {
                return None;
            }
            series.push(if valid { v } else { f64::NAN });
        }
    }
    let mut out = Vec::with_capacity(9 * width);
    for v in data {
        out.extend(channel(&v, hz));
    }
    Some(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn square_wave_and_sampled_high_time() {
        let v = channel(&[-2., -2., 2., 2., -2., -2., 2., 2., -2.], 8000.);
        assert_eq!(&v[..3], &[9., -2., 2.]);
        assert!((v[3] + 2. / 9.).abs() < 1e-14);
        assert_eq!(&v[4..], &[2., 4., 2., 2000., 0.5]);
    }
    #[test]
    fn sinusoid_rms_frequency_and_offset() {
        let samples: Vec<_> = (0..4096)
            .map(|i| -1. + 2. * (i as f64 * std::f64::consts::TAU / 128.).sin())
            .collect();
        let stats = channel(&samples, 128000.);
        assert!((stats[3] + 1.).abs() < 1e-12);
        assert!((stats[4] - 3f64.sqrt()).abs() < 1e-12);
        assert!((stats[7] - 1000.).abs() < 1e-8);
    }
    #[test]
    fn missing_dc_and_single_edge_have_no_frequency() {
        let v = channel(&[f64::NAN, 1., 2., f64::NAN], 10.);
        assert_eq!(v[0], 2.);
        assert_eq!(&v[7..], &[-1., -1.]);
        assert_eq!(channel(&[f64::NAN; 8], 1.)[0], 0.);
        assert_eq!(&channel(&[5.; 8], 1.)[7..], &[-1., -1.]);
        assert_eq!(channel(&[0., 0., 1., 1.], 2.)[7], -1.);
    }
    #[test]
    fn incomplete_crossing_is_not_counted_twice() {
        let v = channel(&[0., 0.51, 0.49, 1., 0.48, 0.54, 1., 0., 1.], 1000.);
        assert_eq!(v[6], 2.);
        assert!(v[7] > 0.);
    }
    #[test]
    fn check_shape_and_alignment() {
        let mut raw = [1e6, 2., 2., 1., 0., 0., 0., 1., 5., 1., 4.];
        let out = measure(&mut Input(raw.iter())).unwrap();
        assert_eq!(out.len(), 18);
        assert_eq!(out[0], 2.);
        assert_eq!(out[9], 1.);
        assert_eq!(out[10], 4.);
        for (i, v) in [
            (0, 0.),
            (0, f64::NAN),
            (1, 21.),
            (2, 1.),
            (2, 4097.),
            (3, 2.),
            (6, 2.),
            (8, f64::INFINITY),
        ] {
            let old = raw[i];
            raw[i] = v;
            assert!(measure(&mut Input(raw.iter())).is_none());
            raw[i] = old;
        }
        assert!(measure(&mut Input(raw[0..10].iter())).is_none());
    }
}
